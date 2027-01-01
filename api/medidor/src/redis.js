'use strict';

// Le o Redis pelo protocolo dele, com uma conexao so. Nunca grava e nunca devolve chave nem valor: as chaves trazem
// sessoes, codigos e e-mails, entao so sai daqui quantas ha de cada tipo, pelo comeco do nome.

const net = require('node:net');

const ESPERA = 4000;
const TIPOS = [
  // as listas que o cache do Framework mantem sobre as proprias chaves (sem o prefixo do sistema)
  [/^__fwkcache:/, 'controle'],
  [/^auth:session:/, 'sessoes'],
  [/^(rl:block:|auth:loginfail:|auth:lockouttier:|tramo:lock:)/, 'bloqueios'],
  [/^rl:/, 'limites'],
  [/^auth:/, 'contas'],
];
const MAIS_CHAVES = 20000;

/** Um valor completo a partir de `i`: [valor, proximo], ou null se ainda falta chegar. */
function decifrar(b, i) {
  const fim = b.indexOf('\r\n', i);
  if (fim < 0) return null;
  const linha = b.toString('latin1', i + 1, fim);
  const depois = fim + 2;
  switch (b[i]) {
    case 0x2b: return [linha, depois];
    case 0x2d: return [new Error(linha.slice(0, 120)), depois];
    case 0x3a: return [Number(linha), depois];
    case 0x24: {
      const n = Number(linha);
      if (n < 0) return [null, depois];
      return b.length < depois + n + 2 ? null : [b.toString('latin1', depois, depois + n), depois + n + 2];
    }
    case 0x2a: {
      const lista = [];
      let p = depois;
      for (let k = Number(linha); k > 0; k--) {
        const r = decifrar(b, p);
        if (!r) return null;
        lista.push(r[0]);
        p = r[1];
      }
      return [lista, p];
    }
    default: throw new Error('resposta que nao e do Redis');
  }
}

class Conexao {
  constructor(cfg) { this.cfg = cfg; this.s = null; this.fila = []; }

  async abrir() {
    if (this.s) return;
    const s = net.connect({ host: this.cfg.host, port: this.cfg.porta });
    let b = Buffer.alloc(0);
    const cair = (e) => {
      if (this.s === s) this.s = null;
      s.destroy();
      for (const p of this.fila.splice(0)) p.nao(e);
    };
    this.s = s;
    s.setKeepAlive(true);
    s.on('data', (d) => {
      b = Buffer.concat([b, d]);
      try {
        for (let r; this.fila.length && b.length && (r = decifrar(b, 0)); ) {
          b = b.subarray(r[1]);
          const p = this.fila.shift();
          if (r[0] instanceof Error) p.nao(r[0]); else p.sim(r[0]);
        }
      } catch (e) { cair(e); }
    });
    s.on('error', cair);
    s.on('close', () => cair(new Error('conexao encerrada')));
    this.cair = cair;
    if (this.cfg.senha) await this.comando('AUTH', this.cfg.senha);
  }

  comando(...partes) {
    return new Promise((sim, nao) => {
      const s = this.s;
      if (!s) return nao(new Error('sem conexao'));
      const limite = setTimeout(() => this.cair(new Error('o Redis nao respondeu a tempo')), ESPERA);
      const p = { sim: (v) => { clearTimeout(limite); sim(v); }, nao: (e) => { clearTimeout(limite); nao(e); } };
      this.fila.push(p);
      s.write(`*${partes.length}\r\n` + partes.map((x) => `$${Buffer.byteLength(String(x))}\r\n${x}\r\n`).join(''));
    });
  }
}

const numero = (v) => { const n = Number(v); return v === undefined || v === '' || !Number.isFinite(n) ? null : n; };

class Redis {
  constructor(cfg) {
    this.cfg = cfg;
    this.con = new Conexao(cfg);
    this.antes = null;
    this.tipos = null;
    this.tiposEm = 0;
  }

  /** Quantas chaves ha de cada tipo, com SCAN aos poucos (nao prende o Redis). Uma vez a cada 5 minutos. */
  async contarTipos(agora) {
    if (this.tipos && agora - this.tiposEm < 300) return;
    const conta = { sessoes: 0, bloqueios: 0, limites: 0, contas: 0, controle: 0, outros: 0 };
    let cursor = '0';
    let vistas = 0;
    do {
      const [proximo, chaves] = await this.con.comando('SCAN', cursor, 'COUNT', 200);
      for (const c of chaves) {
        const nome = c.startsWith(this.cfg.prefixo) ? c.slice(this.cfg.prefixo.length) : c;
        conta[(TIPOS.find(([re]) => re.test(nome)) || [0, 'outros'])[1]]++;
      }
      vistas += chaves.length;
      cursor = proximo;
    } while (cursor !== '0' && vistas < MAIS_CHAVES);
    this.tipos = { ...conta, completo: cursor === '0' };
    this.tiposEm = agora;
  }

  async ler(agora) {
    try {
      await this.con.abrir();
      const inicio = performance.now();
      await this.con.comando('PING');
      const resposta = performance.now() - inicio;
      const info = {};
      for (const l of (await this.con.comando('INFO', 'all')).split('\r\n')) {
        const i = l.indexOf(':');
        if (i > 0 && l[0] !== '#') info[l.slice(0, i)] = l.slice(i + 1);
      }
      const lentos = (await this.con.comando('SLOWLOG', 'GET', 10)).map((e) => ({ em: e[1], ms: e[2] / 1000, comando: String(e[3][0]).toUpperCase().slice(0, 20) }));
      await this.contarTipos(agora);
      return this.montar(agora, resposta, info, lentos);
    } catch (e) {
      this.antes = null;
      return { resposta: null, falha: /NOAUTH|WRONGPASS|invalid password/i.test(e.message) ? 'senha' : 'fora' };
    }
  }

  montar(agora, resposta, info, lentos) {
    const n = (k) => numero(info[k]);
    let chaves = 0;
    for (const k of Object.keys(info)) if (/^db\d+$/.test(k)) chaves += Number(/keys=(\d+)/.exec(info[k])?.[1] || 0);
    const comandos = Object.keys(info).filter((k) => k.startsWith('cmdstat_')).map((k) => {
      const m = /calls=(\d+),usec=(\d+)/.exec(info[k]) || [0, 0, 0];
      return { comando: k.slice(8).toUpperCase(), vezes: Number(m[1]), us: Number(m[1]) ? Math.round(Number(m[2]) / Number(m[1])) : 0 };
    }).sort((a, b) => b.vezes - a.vezes);

    const soma = { em: agora, desde: n('uptime_in_seconds'), achou: n('keyspace_hits'), faltou: n('keyspace_misses'), comandos: n('total_commands_processed'), entrou: n('total_net_input_bytes'), saiu: n('total_net_output_bytes') };
    const a = this.antes;
    const r = { por_segundo: null, aproveitamento: null, entrada: null, saida: null };
    // reiniciou no meio: as contas dele recomecaram
    if (a && agora > a.em && soma.desde >= a.desde) {
      const dt = agora - a.em;
      r.por_segundo = (soma.comandos - a.comandos) / dt;
      r.entrada = (soma.entrou - a.entrou) / 1024 / dt;
      r.saida = (soma.saiu - a.saiu) / 1024 / dt;
      const buscas = soma.achou + soma.faltou - a.achou - a.faltou;
      if (buscas > 0) r.aproveitamento = (100 * (soma.achou - a.achou)) / buscas;
    }
    this.antes = soma;
    const buscas = soma.achou + soma.faltou;
    return {
      resposta, falha: null, versao: info.redis_version || null, ligado_ha: soma.desde,
      memoria: n('used_memory'), memoria_maior: n('used_memory_peak'), memoria_limite: n('maxmemory') || null, memoria_servidor: n('used_memory_rss'),
      politica: info.maxmemory_policy || null,
      conexoes: n('connected_clients'), esperando: n('blocked_clients'), recusadas: n('rejected_connections'),
      chaves, tipos: this.tipos, vencidas: n('expired_keys'), descartadas: n('evicted_keys'),
      ...r, aproveitamento_total: buscas ? (100 * soma.achou) / buscas : null,
      grava_em_disco: n('aof_enabled') === 1, gravacao_ok: info.aof_last_write_status === undefined ? null : info.aof_last_write_status === 'ok' && info.aof_last_bgrewrite_status !== 'err',
      tamanho_em_disco: n('aof_current_size'),
      comandos: comandos.slice(0, 6), lentos,
    };
  }
}

module.exports = { Redis, decifrar };
