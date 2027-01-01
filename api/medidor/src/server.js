'use strict';

// Medidor de desempenho do Tramo: mede a cada 10 segundos e responde as abas Desempenho e Redis do painel.
//
//   GET /medidor/health                              sem senha: o programa esta no ar e medindo
//   GET /medidor/v1/desempenho?periodo=1h&de=servidor  tudo de agora + o historico de um item (servidor ou um programa)
//   GET /medidor/v1/redis?periodo=1h                 o Redis de agora + o historico dele
//
// Separado da tramo-admin de proposito: nao usa o banco nem a API dela. Quem abre a tela traz um passe assinado que a
// tramo-admin entregou no login (HMAC, com prazo); daqui em diante a consulta nao depende mais dela. Consultar tambem nao
// mede nada: a resposta sai da memoria, entao dez telas abertas pesam o mesmo que nenhuma.

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { Historico, PERIODOS } = require('./historico');
const { Sistema } = require('./sistema');
const { medir } = require('./programas');
const { Acessos } = require('./acessos');
const { Redis } = require('./redis');

const env = (nome, padrao) => process.env[nome] || padrao;
const cfg = {
  porta: Number(env('PORT', 9500)),
  segredo: env('MEDIDOR_SECRET', ''),
  origens: env('MEDIDOR_CORS_ORIGINS', '').split(',').map((s) => s.trim()).filter(Boolean),
  dados: env('MEDIDOR_DADOS', '/data'),
  proc: env('MEDIDOR_PROC', '/proc'),
  cgroup: env('MEDIDOR_CGROUP', '/host/cgroup'),
  mapa: env('MEDIDOR_MAPA', '/host/medidor/programas'),
  log: env('MEDIDOR_LOG_API', '/var/log/tramo/api.jsonl'),
  redis: { host: env('REDIS_HOST', 'redis'), porta: Number(env('REDIS_PORT', 6379)), senha: env('REDIS_PASSWORD', ''), prefixo: env('REDIS_PREFIXO', 'tramo:') },
};
const INTERVALO = Number(env('MEDIDOR_INTERVALO', 10)); // segundos
const GUARDAR_A_CADA = 300;
const ARQUIVO = path.join(cfg.dados, 'historico.json');

// servico=host:porta/caminho; a variavel existe para os testes trocarem os enderecos
const ALVOS = Object.fromEntries(env('MEDIDOR_ALVOS', [
  'api=api:9100/api/health', 'admin=admin:9300/admin-api/health', 'web=web:8080/index.html', 'sendmail=sendmail:8025/health',
  'audit=audit:9200/auditoria/api/health', 'postgres=postgres:5432',
  ...(env('COMPOSE_PROFILES', '').split(',').includes('mailpit') ? ['mailpit=mailpit:8025/mailpit/livez'] : []),
].join(' ')).split(/\s+/).map((x) => {
  const [, nome, host, porta, caminho] = /^(\w+)=([^:]+):(\d+)(\/.*)?$/.exec(x);
  return [nome, { host, porta: Number(porta), caminho, tipo: caminho ? 'http' : 'postgres' }];
}));
const ORDEM = ['api', 'admin', 'web', 'postgres', 'redis', 'sendmail', 'audit', 'mailpit', 'medidor'];
const PROGRAMAS = ORDEM.filter((n) => n in ALVOS || n === 'redis' || n === 'medidor');

const diz = (nivel, mensagem) => console.log(JSON.stringify({ timestamp: new Date().toISOString(), level: nivel, service: 'tramo-medidor', message: mensagem }));

const historico = new Historico();
const sistema = new Sistema(cfg);
const acessos = new Acessos(cfg.log);
const redis = new Redis(cfg.redis);
const falhas = {};       // programa -> conferencias seguidas sem resposta
let ultima = null;       // a leitura mais nova

async function leitura(t) {
  const { programas: mapa, velho } = sistema.mapa();
  const nomes = Object.keys(ALVOS);
  const [doRedis, ...respostas] = await Promise.all([redis.ler(t), ...nomes.map((n) => medir(ALVOS[n]))]);
  const resposta = Object.fromEntries(nomes.map((n, i) => [n, respostas[i]]));
  resposta.redis = doRedis.resposta;
  const agora = Date.now() / 1000;
  const servidor = sistema.servidor(agora);
  acessos.ler(agora);
  const api = acessos.resumo(agora);

  const valores = { 'servidor.cpu': servidor.cpu, 'servidor.memoria': servidor.memoria, 'servidor.disco': servidor.disco, 'servidor.leitura': servidor.leitura, 'servidor.gravacao': servidor.gravacao };
  const programas = PROGRAMAS.map((nome) => {
    const visto = mapa.get(nome);
    const uso = visto ? sistema.programa(visto.id, agora) : { cpu: null, memoria: null, limite: null };
    const ms = nome === 'medidor' ? null : resposta[nome];
    falhas[nome] = nome === 'medidor' || ms !== null ? 0 : (falhas[nome] || 0) + 1;
    valores[`${nome}.cpu`] = uso.cpu;
    valores[`${nome}.memoria`] = uso.memoria === null ? null : uso.memoria / 1048576;
    valores[`${nome}.resposta`] = ms;
    if (nome !== 'medidor') valores[`${nome}.no_ar`] = ms === null ? 0 : 100;
    return {
      nome,
      // uma falha isolada acontece (o programa pode estar sendo trocado); duas seguidas, esta fora
      estado: falhas[nome] >= 2 ? 'fora' : falhas[nome] === 1 || ms > 1000 ? 'lento' : 'ok',
      resposta: ms, ...uso, desde: visto ? visto.desde : null, reinicios: visto ? visto.reinicios : null,
    };
  });
  sistema.esquecer(new Set([...mapa.values()].map((m) => m.id)));
  if (api) Object.assign(valores, { 'api.por_minuto': api.por_minuto, 'api.media': api.media, 'api.p95': api.p95, 'api.erros': api.erros_minuto, 'redis.por_pedido': api.redis_por_pedido });
  if (!doRedis.falha) {
    Object.assign(valores, {
      'redis.usada': doRedis.memoria / 1048576, 'redis.chaves': doRedis.chaves, 'redis.aproveitamento': doRedis.aproveitamento,
      'redis.por_segundo': doRedis.por_segundo, 'redis.conexoes': doRedis.conexoes, 'redis.entrada': doRedis.entrada, 'redis.saida': doRedis.saida,
    });
  }
  historico.amostra(t, valores);
  ultima = { em: new Date(t * 1000).toISOString(), intervalo: INTERVALO, servidor, programas, api, redis: doRedis, uso_medido: !velho && programas.some((p) => p.memoria !== null) };
}

function guardar() {
  try {
    fs.writeFileSync(ARQUIVO + '.novo', JSON.stringify(historico.guardar()));
    fs.renameSync(ARQUIVO + '.novo', ARQUIVO);
  } catch (e) { diz('warn', 'o historico nao foi gravado: ' + e.message); }
}

/** As fatias sao alinhadas ao relogio (:00, :10, :20...): uma leitura por fatia, sem buraco no grafico. */
function agendar(feita) {
  const t = (Math.floor(Date.now() / 1000 / INTERVALO) + 1) * INTERVALO;
  setTimeout(async () => {
    try { await leitura(t); } catch (e) { diz('error', 'leitura: ' + e.message); }
    if (t - feita >= GUARDAR_A_CADA) { guardar(); feita = t; }
    agendar(feita);
  }, t * 1000 - Date.now());
}

// ---- o passe: "<validade em segundos>.<HMAC-SHA256 de medidor.validade>"
function passeValido(req) {
  const m = /^Bearer (\d{10})\.([0-9a-f]{64})$/.exec(req.headers.authorization || '');
  if (!m || Number(m[1]) < Date.now() / 1000) return false;
  const certo = crypto.createHmac('sha256', cfg.segredo).update('medidor.' + m[1]).digest();
  return crypto.timingSafeEqual(certo, Buffer.from(m[2], 'hex'));
}

const SERIES = {
  servidor: ['cpu', 'memoria', 'disco', 'leitura', 'gravacao'],
  api: ['cpu', 'memoria', 'resposta', 'no_ar', 'por_minuto', 'media', 'p95', 'erros'],
  programa: ['cpu', 'memoria', 'resposta', 'no_ar'],
  redis: ['usada', 'chaves', 'aproveitamento', 'por_segundo', 'conexoes', 'resposta', 'entrada', 'saida', 'por_pedido'],
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const cab = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
  if (cfg.origens.includes(req.headers.origin)) cab['Access-Control-Allow-Origin'] = req.headers.origin;
  const responder = (status, corpo) => { res.writeHead(status, cab); res.end(JSON.stringify(corpo)); };
  const recusar = (status, code, error) => responder(status, { success: false, code, error });
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { ...cab, 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Allow-Headers': 'Authorization', 'Access-Control-Max-Age': '600' });
    return res.end();
  }
  if (req.method !== 'GET') return recusar(405, 'METHOD', 'Só consulta.');
  if (url.pathname === '/medidor/health') {
    const atraso = ultima ? Date.now() - Date.parse(ultima.em) : process.uptime() * 1000;
    return responder(atraso < INTERVALO * 6000 ? 200 : 503, { success: true, medindo: !!ultima });
  }
  const tela = { '/medidor/v1/desempenho': 'desempenho', '/medidor/v1/redis': 'redis' }[url.pathname];
  if (!tela) return recusar(404, 'NOT-FOUND', 'Não encontrado.');
  if (!passeValido(req)) return recusar(401, 'PASS', 'O passe do medidor venceu. Atualize a página.');
  const periodo = url.searchParams.get('periodo') || '1h';
  const de = tela === 'redis' ? 'redis' : url.searchParams.get('de') || 'servidor';
  if (!Object.hasOwn(PERIODOS, periodo) || (de !== 'servidor' && !PROGRAMAS.includes(de))) return recusar(422, 'VAL', 'Período ou programa desconhecido.');
  if (!ultima) return recusar(503, 'WARMING', 'O medidor acabou de ligar. A primeira leitura sai em alguns segundos.');
  const quais = tela === 'redis' ? SERIES.redis : SERIES[de] && de !== 'redis' ? SERIES[de] : SERIES.programa;
  const h = historico.ler(periodo, Date.parse(ultima.em) / 1000, quais.map((s) => `${de}.${s}`));
  h.series = Object.fromEntries(Object.entries(h.series).map(([k, v]) => [k.slice(de.length + 1), v]));
  const { redis: r, ...resto } = ultima;
  responder(200, { success: true, data: tela === 'redis' ? { em: ultima.em, redis: r, historico: h } : { ...resto, historico: h } });
});
server.headersTimeout = 10000;
server.requestTimeout = 10000;

if (cfg.segredo.length < 32) { diz('error', 'MEDIDOR_SECRET ausente ou curto (32 caracteres ou mais)'); process.exit(1); }
try { historico.carregar(JSON.parse(fs.readFileSync(ARQUIVO, 'utf8')), Date.now() / 1000); } catch (e) { if (e.code !== 'ENOENT') diz('warn', 'historico ilegivel, comecando do zero'); }
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { guardar(); process.exit(0); });
server.listen(cfg.porta, () => diz('info', `medidor no ar, porta ${cfg.porta}, a cada ${INTERVALO} s`));
leitura(Math.floor(Date.now() / 1000 / INTERVALO) * INTERVALO).catch((e) => diz('error', 'leitura: ' + e.message)).finally(() => agendar(Math.floor(Date.now() / 1000)));
