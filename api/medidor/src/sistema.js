'use strict';

// Os numeros do servidor (/proc) e de cada programa (cgroup v2 do Linux, montado so para leitura). Sem acesso ao Docker: o
// socket dele daria o controle do servidor inteiro. Quem diz qual cgroup e de qual programa e o deploy/servidor/medidor.sh,
// que grava um arquivo de texto por minuto. O que nao der para ler fica null: a tela diz "nao medido".

const fs = require('node:fs');
const path = require('node:path');

const le = (arquivo) => { try { return fs.readFileSync(arquivo, 'utf8'); } catch { return null; } };
const campo = (texto, nome) => {
  const m = texto && new RegExp(`^${nome}:?\\s+(\\d+)`, 'm').exec(texto);
  return m ? Number(m[1]) : null;
};
const SETOR = 512;
const DISCO = /^(sd[a-z]+|vd[a-z]+|xvd[a-z]+|nvme\d+n\d+)$/;

class Sistema {
  constructor(cfg) {
    this.cfg = cfg;
    this.antes = null;              // leitura anterior do servidor
    this.antesDe = new Map();       // id do container -> { uso, em }
    this.nucleos = 1;
  }

  /** Programas vistos pelo Docker: Map servico -> { id, estado, saude, desde, reinicios }. `velho` = o arquivo parou de ser gravado. */
  mapa() {
    const programas = new Map();
    const texto = le(this.cfg.mapa);
    if (!texto) return { programas, velho: true };
    let gravado = 0;
    for (const linha of texto.split('\n')) {
      if (linha.startsWith('#')) { gravado = Number(linha.slice(1)) || 0; continue; }
      const [servico, id, estado, saude, desde, reinicios] = linha.trim().split('|');
      if (/^[a-z]{1,30}$/.test(servico || '') && /^[0-9a-f]{64}$/.test(id || '')) {
        programas.set(servico, { id, estado, saude, desde: /^\d{4}-/.test(desde) ? desde : null, reinicios: Number(reinicios) || 0 });
      }
    }
    return { programas, velho: Date.now() / 1000 - gravado > 300 };
  }

  servidor(agora) {
    const stat = le(path.join(this.cfg.proc, 'stat'));
    const mem = le(path.join(this.cfg.proc, 'meminfo'));
    const discos = le(path.join(this.cfg.proc, 'diskstats'));
    const r = { cpu: null, memoria: null, memoria_total: null, memoria_usada: null, disco: null, disco_total: null, disco_livre: null, leitura: null, gravacao: null, nucleos: null, ligado_ha: null };
    const novo = { em: agora };
    if (stat) {
      this.nucleos = Math.max(1, (stat.match(/^cpu\d+ /gm) || []).length);
      r.nucleos = this.nucleos;
      const v = stat.slice(0, stat.indexOf('\n')).trim().split(/\s+/).slice(1, 9).map(Number);
      novo.total = v.reduce((a, b) => a + b, 0);
      novo.parado = v[3] + (v[4] || 0);
    }
    if (discos) {
      novo.lidos = novo.gravados = 0;
      for (const l of discos.split('\n')) {
        const c = l.trim().split(/\s+/);
        if (DISCO.test(c[2] || '')) { novo.lidos += Number(c[5]); novo.gravados += Number(c[9]); }
      }
    }
    const a = this.antes;
    if (a && agora > a.em) {
      if (novo.total > a.total) r.cpu = Math.min(100, Math.max(0, 100 * (1 - (novo.parado - a.parado) / (novo.total - a.total))));
      const mbs = (d) => (d >= 0 ? (d * SETOR) / 1048576 / (agora - a.em) : null);
      if (novo.lidos !== undefined && a.lidos !== undefined) { r.leitura = mbs(novo.lidos - a.lidos); r.gravacao = mbs(novo.gravados - a.gravados); }
    }
    this.antes = novo;
    const total = campo(mem, 'MemTotal');
    const livre = campo(mem, 'MemAvailable');
    if (total && livre !== null) {
      r.memoria_total = total * 1024;
      r.memoria_usada = (total - livre) * 1024;
      r.memoria = (100 * (total - livre)) / total;
    }
    try {
      // o volume fica no disco do servidor: o mesmo calculo do comando df
      const d = fs.statfsSync(this.cfg.dados);
      const usado = d.blocks - d.bfree;
      r.disco_total = d.blocks * d.bsize;
      r.disco_livre = d.bavail * d.bsize;
      r.disco = (100 * usado) / (usado + d.bavail);
    } catch { /* fica null */ }
    const ligado = parseFloat(le(path.join(this.cfg.proc, 'uptime')));
    if (ligado) r.ligado_ha = Math.round(ligado);
    return r;
  }

  /** Processador (% do servidor inteiro) e memoria de um programa, como o "docker stats" conta. */
  programa(id, agora) {
    const r = { cpu: null, memoria: null, limite: null };
    const base = [`system.slice/docker-${id}.scope`, `docker/${id}`].map((p) => path.join(this.cfg.cgroup, p)).find((p) => fs.existsSync(p));
    if (!base) { this.antesDe.delete(id); return r; }
    const uso = campo(le(path.join(base, 'cpu.stat')), 'usage_usec');
    const a = this.antesDe.get(id);
    if (uso !== null) {
      if (a && agora > a.em && uso >= a.uso) r.cpu = (100 * (uso - a.uso)) / 1e6 / (agora - a.em) / this.nucleos;
      this.antesDe.set(id, { uso, em: agora });
    }
    const memoria = parseInt(le(path.join(base, 'memory.current')), 10);
    if (Number.isFinite(memoria)) r.memoria = Math.max(0, memoria - (campo(le(path.join(base, 'memory.stat')), 'inactive_file') || 0));
    const limite = parseInt(le(path.join(base, 'memory.max')), 10); // "max" = sem limite
    if (Number.isFinite(limite)) r.limite = limite;
    return r;
  }

  esquecer(ids) { for (const id of this.antesDe.keys()) if (!ids.has(id)) this.antesDe.delete(id); }
}

module.exports = { Sistema };
