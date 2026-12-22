'use strict';
// Os dois ambientes em que o app pode rodar e a trava que impede qualquer outro (decisao do Ralph, 21/11/2026:
// so desenvolvimento e simulacao, nunca o endereco oficial).
const { execFileSync } = require('child_process');

const ALVOS = {
  dev: { api: 'http://127.0.0.1:9100', pg: 'tramo-api-postgres', apiContainer: 'tramo-api', mailpit: 'http://127.0.0.1:8026' },
  sim: { api: 'http://127.0.0.1:9101', pg: 'tramo-sim-postgres', apiContainer: 'tramo-sim-api', mailpit: 'http://127.0.0.1:8036' },
};
const PG_CONHECIDOS = new Set(['tramo-api-postgres', 'tramo-sim-postgres']);
const API_CONHECIDOS = new Set(['tramo-api', 'tramo-sim-api']);

function resolver(nome) {
  const base = ALVOS[nome];
  if (!base) throw new Error(`alvo "${nome}" desconhecido: use dev ou sim`);
  const alvo = {
    nome,
    api: process.env.API_URL || base.api,
    pg: process.env.PG_CONTAINER || base.pg,
    apiContainer: process.env.API_CONTAINER || base.apiContainer,
    mailpit: process.env.MAILPIT_URL || base.mailpit,
  };
  travar(alvo);
  return alvo;
}

// Para antes de qualquer chamada se o alvo nao for uma pilha local conhecida.
function travar(alvo) {
  for (const [rotulo, url] of [['API', alvo.api], ['Mailpit', alvo.mailpit]]) {
    let host;
    try { host = new URL(url).hostname; } catch (e) { throw new Error(`${rotulo} com endereco invalido: ${url}`); }
    if (host !== '127.0.0.1' && host !== 'localhost') {
      throw new Error(`TRAVA: ${rotulo} em ${host}. Este app so roda contra a pilha local (127.0.0.1 ou localhost).`);
    }
  }
  if (!PG_CONHECIDOS.has(alvo.pg)) throw new Error(`TRAVA: container do banco "${alvo.pg}" nao e um dos conhecidos (${[...PG_CONHECIDOS].join(', ')}).`);
  if (!API_CONHECIDOS.has(alvo.apiContainer)) throw new Error(`TRAVA: container da API "${alvo.apiContainer}" nao e um dos conhecidos.`);
}

// O limite por IP da API (AUTH_IP_LIMIT). Sem a variavel, vale o padrao do servidor (30).
function limiteIp(alvo) {
  try {
    // o compose passa AUTH_IP_LIMIT para o container como APP_TRAMO__AUTH_IP_LIMIT
    const v = execFileSync('docker', ['exec', alvo.apiContainer, 'printenv', 'APP_TRAMO__AUTH_IP_LIMIT'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return v === '' ? 30 : Number(v);
  } catch (e) { return 30; }
}

module.exports = { resolver, limiteIp, ALVOS };
