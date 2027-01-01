'use strict';

// Historico em memoria, em quatro niveis: quanto mais longo o periodo, mais larga a fatia. Cada fatia guarda a media e o
// maior valor (a media de meia hora esconderia um pico de um minuto). Tamanho fixo: nao cresce com o tempo.

const PERIODOS = {
  '1h': { passo: 10, n: 360 },
  '6h': { passo: 60, n: 360 },
  '24h': { passo: 300, n: 288 },
  '7d': { passo: 1800, n: 336 },
};

const arredonda = (v) => Math.round(v * 100) / 100;

class Nivel {
  constructor({ passo, n }) {
    this.passo = passo;
    this.n = n;
    this.atual = null;          // numero da fatia mais nova
    this.series = new Map();    // nome -> { m: medias, x: maiores }
    this.parcial = new Map();   // nome -> { s: soma, c: quantos } da fatia atual
  }

  avancar(fatia) {
    if (this.atual === null || fatia - this.atual >= this.n) {
      for (const s of this.series.values()) { s.m.fill(null); s.x.fill(null); }
    } else {
      for (let k = this.atual + 1; k <= fatia; k++) for (const s of this.series.values()) s.m[k % this.n] = s.x[k % this.n] = null;
    }
    this.atual = fatia;
    this.parcial.clear();
  }

  amostra(t, valores) {
    const fatia = Math.floor(t / this.passo);
    if (this.atual === null || fatia > this.atual) this.avancar(fatia);
    else if (fatia < this.atual) return; // o relogio do servidor voltou: espera alcancar
    const i = fatia % this.n;
    for (const [nome, v] of Object.entries(valores)) {
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      let s = this.series.get(nome);
      if (!s) this.series.set(nome, (s = { m: Array(this.n).fill(null), x: Array(this.n).fill(null) }));
      let p = this.parcial.get(nome);
      if (!p) this.parcial.set(nome, (p = { s: 0, c: 0 }));
      p.s += v;
      p.c += 1;
      s.m[i] = arredonda(p.s / p.c);
      s.x[i] = s.x[i] === null ? arredonda(v) : Math.max(s.x[i], arredonda(v));
    }
  }

  ler(t, nomes) {
    const fim = Math.floor(t / this.passo);
    const inicio = fim - this.n + 1;
    const series = {};
    for (const nome of nomes) {
      const s = this.series.get(nome);
      const media = Array(this.n).fill(null);
      const maior = Array(this.n).fill(null);
      if (s && this.atual !== null) {
        for (let k = Math.max(inicio, this.atual - this.n + 1); k <= Math.min(fim, this.atual); k++) {
          media[k - inicio] = s.m[k % this.n];
          maior[k - inicio] = s.x[k % this.n];
        }
      }
      series[nome] = { media, maior };
    }
    return { passo: this.passo, inicio: inicio * this.passo, series };
  }
}

class Historico {
  constructor() {
    this.niveis = Object.fromEntries(Object.entries(PERIODOS).map(([k, v]) => [k, new Nivel(v)]));
  }

  amostra(t, valores) { for (const n of Object.values(this.niveis)) n.amostra(t, valores); }

  ler(periodo, t, nomes) { return this.niveis[periodo].ler(t, nomes); }

  /** O que vai para o disco. Serie vazia (programa que deixou de existir) fica de fora. */
  guardar() {
    const fora = {};
    for (const [k, n] of Object.entries(this.niveis)) {
      const series = {};
      for (const [nome, s] of n.series) if (s.m.some((v) => v !== null)) series[nome] = [s.m, s.x];
      fora[k] = { atual: n.atual, series };
    }
    return { v: 1, niveis: fora };
  }

  carregar(dados, t) {
    if (!dados || dados.v !== 1) return false;
    for (const [k, n] of Object.entries(this.niveis)) {
      const d = dados.niveis && dados.niveis[k];
      // fatia no futuro: relogio trocado; comeca do zero
      if (!d || !Number.isInteger(d.atual) || d.atual > Math.floor(t / n.passo)) continue;
      n.atual = d.atual;
      for (const [nome, s] of Object.entries(d.series || {})) {
        if (Array.isArray(s) && s.length === 2 && s.every((x) => Array.isArray(x) && x.length === n.n)) n.series.set(nome, { m: s[0], x: s[1] });
      }
    }
    return true;
  }
}

module.exports = { Historico, PERIODOS };
