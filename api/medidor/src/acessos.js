'use strict';

// O movimento da API do Tramo, lido do log de acesso que ela ja grava (so leitura). Guarda a ultima hora de pedidos, e so
// numeros e o nome da rota: nada de usuario, endereco ou conteudo.

const fs = require('node:fs');

const HORA = 3600;
const MAIS_POR_VEZ = 4 * 1048576;
const MAIS_PEDIDOS = 50000;

const percentil = (ordenados, p) => (ordenados.length ? ordenados[Math.min(ordenados.length - 1, Math.ceil((p / 100) * ordenados.length) - 1)] : null);
const media = (lista) => (lista.length ? lista.reduce((a, b) => a + b, 0) / lista.length : null);

class Acessos {
  constructor(arquivo) {
    this.arquivo = arquivo;
    this.pos = null;       // onde parou; null = ainda nao leu
    this.ino = null;
    this.resto = '';
    this.pedidos = [];     // { t, ms, status, rota, banco, redis }, do mais velho para o mais novo
    this.legivel = false;
  }

  ler(agora) {
    let fd;
    try {
      fd = fs.openSync(this.arquivo, 'r');
      const s = fs.fstatSync(fd);
      // o arquivo girou (ou recomecou): a parte nova comeca do zero
      if (this.pos === null) this.pos = Math.max(0, s.size - MAIS_POR_VEZ);
      else if (s.ino !== this.ino || s.size < this.pos) { this.pos = 0; this.resto = ''; }
      this.ino = s.ino;
      if (s.size - this.pos > MAIS_POR_VEZ) { this.pos = s.size - MAIS_POR_VEZ; this.resto = ''; }
      const b = Buffer.alloc(s.size - this.pos);
      const lidos = b.length ? fs.readSync(fd, b, 0, b.length, this.pos) : 0;
      this.pos += lidos;
      const linhas = (this.resto + b.toString('latin1', 0, lidos)).split('\n');
      this.resto = linhas.pop().slice(-65536);
      for (const l of linhas) this.linha(l);
      this.legivel = true;
    } catch {
      this.legivel = false;
    } finally {
      if (fd !== undefined) fs.closeSync(fd);
    }
    let velhos = Math.max(0, this.pedidos.length - MAIS_PEDIDOS);
    while (velhos < this.pedidos.length && this.pedidos[velhos].t < agora - HORA) velhos++;
    if (velhos) this.pedidos.splice(0, velhos);
  }

  linha(l) {
    if (!l.includes('"kind":"access"')) return;
    let j;
    try { j = JSON.parse(l); } catch { return; }
    const t = Date.parse(j.timestamp) / 1000;
    if (j.kind !== 'access' || !Number.isFinite(t) || !Number.isFinite(j.duration_ms)) return;
    this.pedidos.push({ t, ms: j.duration_ms, status: j.status, rota: j.route ? `${j.method} ${j.route}` : null, banco: j.db_ms || 0, redis: j.redis_ms || 0, usos: j.redis_ops || 0 });
  }

  /** O ultimo minuto (para o grafico) e a ultima hora (para a tabela). Sem pedido, o tempo e null: zero seria mentira. */
  resumo(agora) {
    if (!this.legivel) return null;
    const erro = (p) => p.status === 500 || p.status === 502 || p.status === 504; // 503 e resposta prevista (ex.: cobranca desligada)
    const minuto = this.pedidos.filter((p) => p.t > agora - 60);
    const tempos = minuto.map((p) => p.ms).sort((a, b) => a - b);
    const comRedis = minuto.filter((p) => p.usos > 0).map((p) => p.redis);
    const rotas = new Map();
    for (const p of this.pedidos) {
      if (!p.rota) continue;
      const r = rotas.get(p.rota) || { rota: p.rota, pedidos: 0, soma: 0, banco: 0, maior: 0 };
      r.pedidos++; r.soma += p.ms; r.banco += p.banco; r.maior = Math.max(r.maior, p.ms);
      rotas.set(p.rota, r);
    }
    return {
      por_minuto: minuto.length,
      media: media(tempos),
      p95: percentil(tempos, 95),
      erros_minuto: minuto.filter(erro).length,
      redis_por_pedido: media(comRedis),
      pedidos_hora: this.pedidos.length,
      erros_hora: this.pedidos.filter(erro).length,
      rotas: [...rotas.values()].map((r) => ({ rota: r.rota, pedidos: r.pedidos, media: Math.round(r.soma / r.pedidos), banco: Math.round(r.banco / r.pedidos), maior: r.maior }))
        .sort((a, b) => b.media - a.media).slice(0, 5),
    };
  }
}

module.exports = { Acessos };
