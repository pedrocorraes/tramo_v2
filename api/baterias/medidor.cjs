#!/usr/bin/env node
'use strict';
/*
 * Medidor de desempenho (api/medidor): o passe assinado, os numeros do servidor e de cada programa, o log da API, o Redis, o
 * historico e, principalmente, que ele continua respondendo com a API do painel fora do ar. Nao usa banco nem Docker: a
 * bateria faz os programas, o Redis e os arquivos do Linux de mentira. Leva uns 30 segundos.
 *
 *   node C:\GitdigitallTI\tramo_v2\api\baterias\medidor.cjs
 *   REDIS_EXE=C:\caminho\redis-server.exe  (opcional) confere tambem contra um Redis de verdade, aberto so para isso
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'medidor', 'src');
const { Historico } = require(path.join(SRC, 'historico.js'));
const { decifrar } = require(path.join(SRC, 'redis.js'));
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'medidor-bat-'));
const SEGREDO = crypto.randomBytes(24).toString('hex');
const SENHA = 'redis-' + crypto.randomBytes(6).toString('hex');
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));

let passed = 0, failed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  OK     ' + name); }
  else { failed++; console.log('  FALHA  ' + name + (detail !== undefined ? '  -> ' + JSON.stringify(detail).slice(0, 700) : '')); }
}
const section = (t) => console.log('\n== ' + t);
const perto = (v, alvo, folga) => typeof v === 'number' && Math.abs(v - alvo) <= folga;

// ---- programas de mentira
const ouvir = (s, porta = 0) => new Promise((r) => s.listen(porta, '127.0.0.1', () => r(s.address().port)));
function programa(status = 200, atraso = 0) {
  const s = http.createServer((q, r) => setTimeout(() => { r.writeHead(status); r.end('{}'); }, s.atraso));
  s.atraso = atraso;
  s.keepAliveTimeout = 1;
  return s;
}
const ssl = () => net.createServer((c) => { c.on('error', () => {}); c.on('data', () => c.end('N')); });

// ---- Redis de mentira: so os comandos que o medidor pode usar; qualquer outro fica anotado e recebe erro
const CHAVES = ['tramo:auth:session:ana@exemplo.test', 'tramo:auth:session:bia', 'tramo:rl:ip:1', 'tramo:rl:block:9', 'tramo:auth:reset:segredo-da-ana', '__fwkcache:keytags:tramo:auth:session:bia', '__fwkcache:index', 'outra'];
const rd = { achou: 90, faltou: 10, comandos: 1000, estranhos: [], conexoes: 0, cheio: '100000000' };
const bulk = (s) => `$${Buffer.byteLength(s)}\r\n${s}\r\n`;
function redisFalso() {
  return net.createServer((c) => {
    rd.conexoes++;
    let dentro = false;
    let b = Buffer.alloc(0);
    c.on('error', () => {});
    c.on('data', (d) => {
      b = Buffer.concat([b, d]);
      for (let r; b.length && (r = decifrar(b, 0)); ) {
        b = b.subarray(r[1]);
        const [cmd, ...a] = r[0];
        if (cmd === 'AUTH') { dentro = a[0] === SENHA; c.write(dentro ? '+OK\r\n' : '-WRONGPASS invalid username-password pair\r\n'); continue; }
        if (!dentro) { c.write('-NOAUTH Authentication required.\r\n'); continue; }
        if (cmd === 'PING') c.write('+PONG\r\n');
        else if (cmd === 'INFO') {
          rd.achou += 30; rd.faltou += 10; rd.comandos += 50;
          const t = ['# Server', 'redis_version:7.4.1', 'uptime_in_seconds:' + Math.floor(process.uptime() + 5000), 'used_memory:20971520', 'used_memory_peak:31457280', 'used_memory_rss:30000000', `maxmemory:${rd.cheio}`,
            'maxmemory_policy:noeviction', 'connected_clients:4', 'blocked_clients:0', 'rejected_connections:0', `keyspace_hits:${rd.achou}`, `keyspace_misses:${rd.faltou}`, `total_commands_processed:${rd.comandos}`,
            'total_net_input_bytes:1000', 'total_net_output_bytes:2000', 'expired_keys:7', 'evicted_keys:0', 'aof_enabled:1', 'aof_last_write_status:ok', 'aof_last_bgrewrite_status:ok', 'aof_current_size:4096',
            '# Commandstats', 'cmdstat_get:calls=800,usec=1600,usec_per_call=2.00', 'cmdstat_set:calls=200,usec=1000,usec_per_call=5.00', '# Keyspace', `db0:keys=${CHAVES.length},expires=3,avg_ttl=0`, ''].join('\r\n');
          c.write(bulk(t));
        } else if (cmd === 'SLOWLOG') c.write(`*1\r\n*6\r\n:1\r\n:1767225600\r\n:15000\r\n*2\r\n${bulk('get')}${bulk('tramo:auth:reset:segredo-da-ana')}${bulk('10.0.0.9:5000')}${bulk('ana')}`);
        else if (cmd === 'SCAN') {
          const i = Number(a[0]); // duas voltas, para provar que ele segue o cursor
          c.write(`*2\r\n${bulk(i ? '0' : '4')}*4\r\n${CHAVES.slice(i, i + 4).map(bulk).join('')}`);
        } else { rd.estranhos.push(cmd); c.write('-ERR nao\r\n'); }
      }
    });
  });
}

// ---- os arquivos do Linux
const ID = (n) => crypto.createHash('sha256').update(n).digest('hex');
const grava = (p, t) => { const f = path.join(DIR, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };
const inicio = Date.now();
function linux() {
  const s = (Date.now() - inicio) / 1000; // 2 nucleos, 25% de uso; disco lendo 2 MB/s
  const total = Math.round(s * 200);
  grava('proc/stat', `cpu  ${1000 + Math.round(total * 0.25)} 0 0 ${9000 + Math.round(total * 0.75)} 0 0 0 0 0 0\ncpu0 1 0 0 1 0 0 0 0 0 0\ncpu1 1 0 0 1 0 0 0 0 0 0\nintr 1\n`);
  grava('proc/meminfo', 'MemTotal:        8000000 kB\nMemFree:          100000 kB\nMemAvailable:    2000000 kB\n');
  grava('proc/diskstats', `   8       0 sda 1 0 ${Math.round(s * 4096)} 0 1 0 0 0 0 0 0\n   8       1 sda1 1 0 ${Math.round(s * 4096)} 0 1 0 0 0 0 0 0\n`);
  grava('proc/uptime', '86400.50 1.0\n');
  // a API usa meio nucleo = 25% do servidor de 2 nucleos
  const base = `cgroup/system.slice/docker-${ID('api')}.scope/`;
  grava(base + 'cpu.stat', `usage_usec ${Math.round(s * 500000)}\nuser_usec 1\n`);
  grava(base + 'memory.current', String(300 * 1048576));
  grava(base + 'memory.stat', `anon 1\ninactive_file ${100 * 1048576}\n`);
  grava(base + 'memory.max', String(1536 * 1048576));
  grava(`cgroup/docker/${ID('admin')}/memory.current`, String(50 * 1048576));
  grava(`cgroup/docker/${ID('admin')}/memory.max`, 'max\n');
}
const mapa = (epoca = Math.floor(Date.now() / 1000)) => grava('mapa', `#${epoca}\n` +
  ['api', 'admin'].map((n) => `${n}|${ID(n)}|running|healthy|2026-12-31T10:00:00Z|${n === 'api' ? 3 : 0}`).join('\n') + '\n../../x|abc|running|||0\n');
const acesso = (o) => JSON.stringify({ timestamp: new Date().toISOString(), kind: 'access', method: 'GET', route: '/api/v1/projects', status: 200, duration_ms: 20, db_ms: 5, redis_ms: 1, redis_ops: 2, user: 'ana@exemplo.test', ip: '203.0.113.9', ...o }) + '\n';

// ---- o medidor
const ORIGEM = 'https://homolog.exemplo.test';
function ligar(extra = {}) {
  const p = spawn(process.execPath, [path.join(SRC, 'server.js')], { env: { SystemRoot: process.env.SystemRoot, PATH: process.env.PATH, ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
  p.saida = '';
  p.stdout.on('data', (d) => { p.saida += d; });
  p.stderr.on('data', (d) => { p.saida += d; });
  p.fim = new Promise((r) => p.on('exit', r));
  return p;
}
const passe = (segundos = 3600, segredo = SEGREDO) => { const t = Math.floor(Date.now() / 1000) + segundos; return `${t}.${crypto.createHmac('sha256', segredo).update('medidor.' + t).digest('hex')}`; };
let URL_;
async function pedir(caminho, { p = passe(), method = 'GET', origem, cab = {} } = {}) {
  const r = await fetch(URL_ + caminho, { method, headers: { ...(p ? { Authorization: 'Bearer ' + p } : {}), ...(origem ? { Origin: origem } : {}), ...cab } });
  const texto = await r.text();
  let j = null;
  try { j = JSON.parse(texto); } catch { /* vazio */ }
  return { status: r.status, j, d: j && j.data, texto, h: r.headers };
}
const desempenho = (q = '') => pedir('/medidor/v1/desempenho' + q);
const ate = async (f, ms = 8000) => { const fim = Date.now() + ms; let r; do { r = await f(); if (r) return r; await dorme(250); } while (Date.now() < fim); return r; };
const prog = (r, n) => r.d.programas.find((x) => x.nome === n);

(async () => {
  const abertos = [];
  const novo = async (s, porta) => { abertos.push(s); return ouvir(s, porta); };
  const livre = async () => { const s = net.createServer(); const p = await ouvir(s); await new Promise((r) => s.close(r)); return p; };
  const api = programa(), admin = programa(), web = programa(404), mail = programa(), auditoria = programa(503);
  const P = { api: await novo(api), admin: await novo(admin), web: await novo(web), sendmail: await novo(mail), audit: await novo(auditoria), postgres: await novo(ssl()), redis: await novo(redisFalso()) };
  linux(); mapa();
  const relogio = setInterval(linux, 200);
  grava('api.jsonl', acesso({ duration_ms: 900, route: '/api/v1/antiga' }) + 'linha quebrada\n' + acesso({ kind: 'app', duration_ms: 5 }));

  section('historico');
  const t0 = 1800000000;
  let h = new Historico();
  for (let i = 0; i < 400; i++) h.amostra(t0 + i * 10, { x: i, y: NaN });
  let l = h.ler('1h', t0 + 3990, ['x', 'y', 'nunca']);
  check('uma hora: 360 pontos, do mais velho ao mais novo, sem passar disso', l.series.x.media.length === 360 && l.series.x.media[359] === 399 && l.series.x.media[0] === 40 && l.inicio === t0 + 400, l.series.x.media.slice(0, 3));
  check('o que nao e numero, ou nunca existiu, fica vazio', l.series.y.media.every((v) => v === null) && l.series.nunca.media.every((v) => v === null));
  l = h.ler('6h', t0 + 3990, ['x']);
  check('seis horas: media do minuto e o maior valor dele', l.series.x.media[359] === 397.5 && l.series.x.maior[359] === 399, l.series.x.media.slice(-3));
  const copia = new Historico();
  check('grava e volta igual', copia.carregar(JSON.parse(JSON.stringify(h.guardar())), t0 + 4000) && JSON.stringify(copia.ler('24h', t0 + 3990, ['x'])) === JSON.stringify(h.ler('24h', t0 + 3990, ['x'])));
  copia.amostra(t0 + 3990 + 1200, { x: 7 });
  l = copia.ler('1h', t0 + 3990 + 1200, ['x']);
  check('tempo desligado vira buraco no grafico, nao linha reta', l.series.x.media[359] === 7 && l.series.x.media.slice(240, 359).every((v) => v === null) && l.series.x.media[239] === 399, l.series.x.media.slice(236, 244));
  check('arquivo estranho nao entra', new Historico().carregar({ v: 9 }, t0) === false && new Historico().carregar(null, t0) === false);

  section('segredo');
  const sem = ligar({ MEDIDOR_SECRET: 'curto', PORT: '0', MEDIDOR_DADOS: DIR });
  check('sem segredo de 32 caracteres ele nem liga', (await sem.fim) === 1 && /MEDIDOR_SECRET/.test(sem.saida), sem.saida);

  // um historico de ontem, para provar que ele volta depois de reiniciar
  h = new Historico();
  const ontem = Math.floor(Date.now() / 1000) - 7200;
  h.amostra(ontem, { 'servidor.cpu': 77 });
  grava('dados/historico.json', JSON.stringify(h.guardar()));
  const porta = await livre();
  URL_ = 'http://127.0.0.1:' + porta;
  const env = {
    PORT: String(porta), MEDIDOR_SECRET: SEGREDO, MEDIDOR_CORS_ORIGINS: ORIGEM, MEDIDOR_DADOS: path.join(DIR, 'dados'), MEDIDOR_PROC: path.join(DIR, 'proc'), MEDIDOR_CGROUP: path.join(DIR, 'cgroup'),
    MEDIDOR_MAPA: path.join(DIR, 'mapa'), MEDIDOR_LOG_API: path.join(DIR, 'api.jsonl'), MEDIDOR_INTERVALO: '1', REDIS_HOST: '127.0.0.1', REDIS_PORT: String(P.redis), REDIS_PASSWORD: SENHA,
    MEDIDOR_ALVOS: ['api', 'admin', 'web', 'sendmail', 'audit'].map((n) => `${n}=127.0.0.1:${P[n]}/saude`).join(' ') + ` postgres=127.0.0.1:${P.postgres}`,
  };
  const m = ligar(env);
  await ate(() => fetch(URL_ + '/medidor/health').then((r) => r.ok).catch(() => false));

  section('quem pode consultar');
  check('saude: sem passe, e so diz que esta medindo', JSON.stringify((await pedir('/medidor/health', { p: null })).j) === '{"success":true,"medindo":true}');
  for (const [nome, p] of [['sem passe', null], ['passe vencido', passe(-5)], ['assinado com outro segredo', passe(3600, 'x'.repeat(48))], ['com a validade esticada', passe().replace(/^\d+/, (x) => String(Number(x) + 99999))], ['token do painel no lugar do passe', 'a'.repeat(64)]]) {
    const r = await pedir('/medidor/v1/desempenho', { p });
    check(`${nome}: 401`, r.status === 401 && r.j.code === 'PASS', r.texto);
  }
  check('passe certo: 200', (await desempenho()).status === 200);
  check('so consulta: POST e DELETE recusados', (await pedir('/medidor/v1/redis', { method: 'POST' })).status === 405 && (await pedir('/medidor/v1/redis', { method: 'DELETE' })).status === 405);
  check('endereco desconhecido: 404', (await pedir('/medidor/v1/segredos')).status === 404 && (await pedir('/')).status === 404);
  for (const q of ['?periodo=1ano', '?periodo=__proto__', '?periodo=constructor', '?de=constructor', '?de=../../etc']) check('recusa ' + q, (await desempenho(q)).status === 422);
  let r = await pedir('/medidor/v1/desempenho', { origem: ORIGEM });
  check('o painel, de outro endereco, pode ler (CORS)', r.h.get('access-control-allow-origin') === ORIGEM);
  check('outro site nao', (await pedir('/medidor/v1/desempenho', { origem: 'https://mau.test' })).h.get('access-control-allow-origin') === null);
  r = await pedir('/medidor/v1/desempenho', { method: 'OPTIONS', p: null, origem: ORIGEM });
  check('a pergunta previa do navegador e respondida sem passe', r.status === 204 && /authorization/i.test(r.h.get('access-control-allow-headers') || ''));

  section('servidor e programas');
  await dorme(3500);
  r = await desempenho();
  const s = r.d.servidor;
  check('processador 25%, 2 nucleos', perto(s.cpu, 25, 5) && s.nucleos === 2, s);
  check('memoria 75% (o que o Linux pode devolver conta como livre)', perto(s.memoria, 75, 0.1) && s.memoria_total === 8000000 * 1024, s);
  check('disco: uso, total, livre, e leitura de 2 MB/s sem contar a particao em dobro', s.disco > 0 && s.disco < 100 && s.disco_total > s.disco_livre && perto(s.leitura, 2, 0.5) && perto(s.gravacao, 0, 0.01), s);
  check('ligado ha um dia', s.ligado_ha === 86401 || s.ligado_ha === 86400, s.ligado_ha);
  const a = prog(r, 'api');
  check('API: 25% do servidor, 200 MB (sem o cache de arquivo), teto de 1,5 GB, 3 reinicios', perto(a.cpu, 25, 6) && a.memoria === 200 * 1048576 && a.limite === 1536 * 1048576 && a.reinicios === 3 && a.desde === '2026-12-31T10:00:00Z', a);
  check('sem teto de memoria: limite vazio', prog(r, 'admin').limite === null && prog(r, 'admin').memoria === 50 * 1048576, prog(r, 'admin'));
  check('todos no ar, com o tempo de resposta; 404 conta como atendendo', ['api', 'admin', 'web', 'sendmail', 'postgres', 'redis'].every((n) => prog(r, n).estado === 'ok' && prog(r, n).resposta >= 0), r.d.programas);
  check('o que responde 503 esta fora', prog(r, 'audit').estado === 'fora' && prog(r, 'audit').resposta === null, prog(r, 'audit'));
  check('programa sem container conhecido: no ar, com uso "nao medido"', prog(r, 'web').cpu === null && prog(r, 'web').memoria === null);
  check('diz que o uso esta medido', r.d.uso_medido === true);
  mapa(Math.floor(Date.now() / 1000) - 900);
  check('sem noticia do servidor ha 15 minutos, avisa', await ate(async () => (await desempenho()).d.uso_medido === false));
  mapa();

  section('graficos');
  r = await desempenho('?periodo=1h&de=servidor');
  check('uma hora de pontos de 10 segundos, com o de agora', r.d.historico.passo === 10 && r.d.historico.series.cpu.media.length === 360 && r.d.historico.series.cpu.media.slice(-2).some((v) => v !== null), r.d.historico.series.cpu.media.slice(-3));
  r = await desempenho('?periodo=24h&de=servidor');
  check('o que foi medido antes de reiniciar continua la', r.d.historico.series.cpu.media.includes(77));
  r = await desempenho('?de=api');
  check('da API: pedidos, media e erros junto do uso', ['cpu', 'memoria', 'resposta', 'no_ar', 'por_minuto', 'media', 'p95', 'erros'].every((k) => k in r.d.historico.series));
  check('do banco: so o que se mede dele', Object.keys((await desempenho('?de=postgres')).d.historico.series).join() === 'cpu,memoria,resposta,no_ar');

  section('movimento da API, pelo log dela');
  fs.appendFileSync(path.join(DIR, 'api.jsonl'), Array.from({ length: 18 }, () => acesso()).join('') + acesso({ status: 500, duration_ms: 400 }) + acesso({ status: 503 }) + acesso({ status: 401, route: undefined }).slice(0, 40));
  r = await ate(async () => { const x = await desempenho(); return x.d.api.pedidos_hora === 21 && x; });
  check('21 pedidos, 1 erro (503 e resposta prevista), linha pela metade esperando o resto', r && r.d.api.erros_hora === 1 && r.d.api.por_minuto === 21, r && r.d.api);
  check('a rota mais lenta primeiro, com a parte do banco', r && r.d.api.rotas[0].rota === 'GET /api/v1/antiga' && r.d.api.rotas[0].media === 900 && r.d.api.rotas[1].banco === 5, r && r.d.api.rotas);
  check('nada de quem fez o pedido', r && !/ana@|203\.0\.113/.test(r.texto));
  fs.renameSync(path.join(DIR, 'api.jsonl'), path.join(DIR, 'api.1.jsonl'));
  grava('api.jsonl', acesso({ duration_ms: 50 }));
  check('o log girou: continua contando', await ate(async () => (await desempenho()).d.api.pedidos_hora === 22));
  fs.rmSync(path.join(DIR, 'api.jsonl'));
  check('sem o log: "nao medido", e o resto segue', await ate(async () => { const x = await desempenho(); return x.status === 200 && x.d.api === null; }));

  section('Redis');
  r = await pedir('/medidor/v1/redis');
  const q = r.d.redis;
  check('memoria, limite, versao e conexoes', q.memoria === 20971520 && q.memoria_limite === 100000000 && q.versao === '7.4.1' && q.conexoes === 4 && q.grava_em_disco && q.gravacao_ok === true, q);
  check('conta por tipo, seguindo o cursor ate o fim', JSON.stringify(q.tipos) === JSON.stringify({ sessoes: 2, bloqueios: 1, limites: 1, contas: 1, controle: 2, outros: 1, completo: true }), q.tipos);
  check('aproveitamento: o de agora (75%), nao o da vida toda', perto(q.aproveitamento, 75, 0.1) && q.aproveitamento_total > 75, [q.aproveitamento, q.aproveitamento_total]);
  check('comandos por segundo', perto(q.por_segundo, 50, 1), q.por_segundo);
  check('comandos mais usados e demorados, so o nome', q.comandos[0].comando === 'GET' && q.comandos[0].us === 2 && q.lentos[0].comando === 'GET' && q.lentos[0].ms === 15, [q.comandos, q.lentos]);
  check('nenhuma chave, e-mail, endereco nem senha na resposta', !/segredo|ana|auth:|10\.0\.0\.9/.test(r.texto) && !r.texto.includes(SENHA), r.texto.slice(0, 300));
  check('uma conexao so, e so comandos de leitura', rd.conexoes === 1 && rd.estranhos.length === 0, rd);
  check('graficos do Redis', ['usada', 'chaves', 'aproveitamento', 'por_segundo', 'conexoes', 'resposta', 'entrada', 'saida', 'por_pedido'].every((k) => k in r.d.historico.series) && r.d.historico.series.usada.media.includes(20));

  section('um programa de cada vez fora do ar: o medidor continua');
  admin.closeAllConnections(); await new Promise((x) => admin.close(x));
  r = await ate(async () => { const x = await desempenho(); return prog(x, 'admin').estado === 'fora' && x; });
  check('API do painel fora: o medidor mostra isso e responde com o mesmo passe', !!r && r.status === 200 && prog(r, 'api').estado === 'ok', r && r.d.programas);
  check('e ninguem perguntou nada a API do painel para isso', (await pedir('/medidor/v1/redis')).status === 200);
  await novo(programa(), P.admin);
  check('ela voltou: volta a ficar no ar', await ate(async () => prog(await desempenho(), 'admin').estado === 'ok'));
  api.atraso = 1300;
  check('API respondendo em mais de um segundo: lenta', await ate(async () => prog(await desempenho(), 'api').estado === 'lento'));
  api.atraso = 9000;
  check('API travada (aceita e nao responde): fora, sem segurar o medidor', await ate(async () => prog(await desempenho(), 'api').estado === 'fora', 14000));
  let maior = 0;
  for (let i = 0; i < 20; i++) { const t = performance.now(); await desempenho(); maior = Math.max(maior, performance.now() - t); }
  check('com a API travada, a consulta sai na hora (menos de 200 ms)', maior < 200, maior);
  api.atraso = 0;
  m.kill(); await m.fim;

  section('Redis com problema');
  const m2 = ligar({ ...env, REDIS_PASSWORD: 'errada' });
  r = await ate(async () => { const x = await pedir('/medidor/v1/redis').catch(() => null); return x && x.status === 200 && x; });
  check('senha errada: diz que e a senha', r && r.d.redis.falha === 'senha' && !r.texto.includes('errada'), r && r.d.redis);
  check('e o programa Redis aparece com problema', await ate(async () => prog(await desempenho(), 'redis').estado === 'fora'));
  m2.kill(); await m2.fim;
  const m3 = ligar({ ...env, REDIS_PORT: String(await livre()) });
  r = await ate(async () => { const x = await pedir('/medidor/v1/redis').catch(() => null); return x && x.status === 200 && x; });
  check('Redis fora: diz que esta fora, e o desempenho segue', r && r.d.redis.falha === 'fora' && (await desempenho()).status === 200, r && r.d.redis);
  m3.kill(); await m3.fim;
  check('o log do medidor nao tem senha nem segredo', ![m, m2, m3].some((x) => x.saida.includes(SENHA) || x.saida.includes(SEGREDO)));

  if (process.env.REDIS_EXE) {
    section('Redis de verdade');
    const pr = await livre();
    fs.mkdirSync(path.join(DIR, 'redis'));
    const red = spawn(process.env.REDIS_EXE, ['--port', String(pr), '--requirepass', SENHA, '--bind', '127.0.0.1'], { cwd: path.join(DIR, 'redis'), stdio: 'ignore' });
    const con = net.connect({ port: pr, host: '127.0.0.1' });
    con.on('error', () => {});
    await dorme(700);
    const c2 = net.connect({ port: pr, host: '127.0.0.1' }); c2.on('error', () => {}); c2.resume();
    c2.write(`AUTH ${SENHA}\r\nSET tramo:auth:session:z 1\r\nSET tramo:rl:a 1\r\nSET tramo:x acentu\u00e7\u00e3o\r\n` + Array.from({ length: 500 }, (_, i) => `SET tramo:rl:n${i} 1\r\n`).join('') + 'GET tramo:x\r\nGET nada\r\n');
    await dorme(300);
    const m4 = ligar({ ...env, REDIS_PORT: String(pr) });
    r = await ate(async () => { const x = await pedir('/medidor/v1/redis').catch(() => null); return x && x.status === 200 && x.d.redis.por_segundo !== null && x; });
    check('le o de verdade: 503 chaves, 501 limites e 1 sessao', r && r.d.redis.falha === null && r.d.redis.chaves === 503 && r.d.redis.tipos.limites === 501 && r.d.redis.tipos.sessoes === 1 && r.d.redis.memoria > 0, r && r.d.redis);
    m4.kill(); await m4.fim; con.destroy(); c2.destroy();
    red.kill(); await new Promise((x) => red.on('exit', x));
  }

  clearInterval(relogio);
  for (const x of abertos) { if (x.closeAllConnections) x.closeAllConnections(); x.close(); }
  await dorme(200);
  fs.rmSync(DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  console.log(`\n${passed} OK, ${failed} falha(s)`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
