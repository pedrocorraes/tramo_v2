#!/usr/bin/env node
'use strict';
/*
 * A API administrativa (tramo-admin, Etapas 1 e 2 da cobranca): acesso, catalogo de planos versionados, precos,
 * parcelamento, configuracoes, dados da empresa e simulacoes das contas. Roda contra o servico no ar.
 *
 *   ADMIN_USER=teste ADMIN_PASS=... node C:\GitdigitallTI\tramo_v2\api\baterias\admin.cjs      # esperado: TUDO OK
 *
 * Variaveis:
 *   ADMIN_URL      http://127.0.0.1:9300
 *   ADMIN_USER     usuario do painel (criado com TramoAdmin --create-user); obrigatorio
 *   ADMIN_PASS     a senha dele; obrigatorio. A bateria troca a senha e volta a mesma (precisa ser forte, como manda a regra)
 *   PG_CONTAINER   tramo-api-postgres (o container do Postgres; as provas do banco usam "docker exec ... psql -U tramo")
 *   ADMIN_DB       tramo_admin
 *   SEM_BANCO=1    pula as provas direto no banco (quando nao ha docker)
 *
 * So para o ambiente de desenvolvimento: ela cria planos de teste (bt-<execucao>-...) que NAO se apagam (versao
 * publicada e imutavel de proposito) e uma regra de parcelamento de 2099 igual a vigente. Tudo o que e configuracao
 * (parametros, dados da empresa, regra de parcelas, plano do teste gratis) volta ao que estava no fim.
 * Precisa de Swagger ligado (admin.swagger_enabled) para as provas da documentacao, e de
 * APP_ADMIN__CORS_ORIGINS=http://localhost:5173 (ou com mais origens) para a prova do CORS (o padrao do servico e nenhuma).
 */
const { execFileSync } = require('child_process');

const BASE = process.env.ADMIN_URL || 'http://127.0.0.1:9300';
const API = BASE + '/admin-api';
const V1 = '/admin-api/v1';
const USER = process.env.ADMIN_USER || '';
const PASS = process.env.ADMIN_PASS || '';
const PG = process.env.PG_CONTAINER || 'tramo-api-postgres';
const DB = process.env.ADMIN_DB || 'tramo_admin';
const RUN = Date.now().toString(36);

if (!USER || !PASS) {
  console.error('Informe ADMIN_USER e ADMIN_PASS (o usuario do painel, criado com TramoAdmin --create-user).');
  process.exit(2);
}

let passed = 0, failed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  OK     ' + name); }
  else { failed++; failures.push(name); console.log('  FALHA  ' + name + (detail !== undefined ? '  -> ' + JSON.stringify(detail).slice(0, 400) : '')); }
}
const section = (t) => console.log('\n== ' + t);

// ---- HTTP -----------------------------------------------------------------------------------------------------------
let ipSeq = (Date.now() % 180) + 20;
const nextIp = () => `198.51.100.${(ipSeq++ % 230) + 10}`;   // cada login vem de um IP de teste (o limite e por IP)

async function raw(method, path, { body, token, headers, ip } = {}) {
  const h = { ...(headers || {}) };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = 'Bearer ' + token;
  if (ip) h['X-Forwarded-For'] = ip;
  const res = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* corpo nao-JSON */ }
  return { status: res.status, json, text, headers: res.headers };
}

let TOKEN = '';
const call = (method, path, body) => raw(method, V1 + path, { body, token: TOKEN });
const ok = (r) => r.status >= 200 && r.status < 300 && r.json && r.json.success === true;
const failed4 = (r, status, code) => r.status === status && r.json && r.json.success === false && r.json.code === code;

async function login(password = PASS, user = USER) {
  return raw('POST', V1 + '/auth/login', { body: { username: user, password }, ip: nextIp() });
}

function psql(query) {
  try {
    const out = execFileSync('docker', ['exec', PG, 'psql', '-U', 'tramo', '-d', DB, '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-c', query], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { ok: true, out: out.trim(), err: '' };
  } catch (e) {
    return { ok: false, out: '', err: String(e.stderr || e.message) };
  }
}

const cents = (r) => `R$ ${(r / 100).toFixed(2).replace('.', ',')}`;
const byKey = (arr, k) => (arr || []).find((x) => x.key === k);

(async () => {
  // =====================================================================================================================
  section('saude, cabecalhos e rotas desconhecidas');
  let r = await raw('GET', '/admin-api/health');
  check('GET /admin-api/health: 200 e o banco responde', r.status === 200 && r.json && r.json.success === true, r.json);
  check('...e diz em qual servidor se esta (a faixa do painel)', ['hml', 'prd', 'dev'].includes(r.json && r.json.data && r.json.data.environment), r.json);
  check('...e a publicacao no ar (vazia fora do servidor; APP_APP__RELEASE no teste)',
    r.json && r.json.data && r.json.data.release === (process.env.APP_APP__RELEASE || ''), r.json);
  check('cabecalho X-Request-Id no pedido (16 hex)', /^[0-9a-f]{16}$/.test(r.headers.get('x-request-id') || ''), r.headers.get('x-request-id'));
  check('cabecalhos de seguranca (nosniff, DENY, no-referrer, no-store)',
    r.headers.get('x-content-type-options') === 'nosniff' && r.headers.get('x-frame-options') === 'DENY' &&
    r.headers.get('referrer-policy') === 'no-referrer' && /no-store/.test(r.headers.get('cache-control') || ''));
  check('CSP restritiva na API (default-src none)', /default-src 'none'/.test(r.headers.get('content-security-policy') || ''), r.headers.get('content-security-policy'));
  r = await raw('GET', '/');
  check('GET / (fora de /admin-api): 404 com o envelope', r.status === 404 && r.json && r.json.success === false, r);
  r = await raw('GET', V1 + '/nada');
  check('rota desconhecida em /admin-api/v1: 404 com o envelope', r.status === 404 && r.json && r.json.success === false, r.json || r.text);
  r = await raw('GET', V1 + '/plans', { headers: { 'X-Request-Id': 'abc' } });
  check('o X-Request-Id de fora nao e aceito como esta (sempre o do servidor)', /^[0-9a-f]{16}$/.test(r.headers.get('x-request-id') || ''));

  section('CORS: so as origens da lista');
  r = await raw('OPTIONS', V1 + '/plans', { headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization,content-type' } });
  check('preflight da origem permitida: 2xx com Allow-Origin igual a origem', r.status < 300 && r.headers.get('access-control-allow-origin') === 'http://localhost:5173', { s: r.status, h: r.headers.get('access-control-allow-origin') });
  check('o Authorization e liberado no preflight', /authorization/i.test(r.headers.get('access-control-allow-headers') || ''), r.headers.get('access-control-allow-headers'));
  r = await raw('OPTIONS', V1 + '/plans', { headers: { Origin: 'https://sitemau.example', 'Access-Control-Request-Method': 'GET' } });
  check('origem de fora: sem Allow-Origin', !r.headers.get('access-control-allow-origin'), r.headers.get('access-control-allow-origin'));

  // =====================================================================================================================
  section('acesso sem login');
  for (const [m, p] of [['GET', '/plans'], ['GET', '/resources'], ['GET', '/settings'], ['GET', '/company'], ['GET', '/audit'], ['GET', '/publications'],
    ['GET', '/installment-rules'], ['POST', '/plans'], ['POST', '/simulacoes/parcelas'], ['GET', '/auth/me']]) {
    r = await raw(m, V1 + p, { body: m === 'POST' ? {} : undefined });
    check(`${m} ${p} sem token: 401 SESSION`, failed4(r, 401, 'SESSION'), r.json);
  }
  r = await raw('GET', V1 + '/plans', { token: 'x'.repeat(64) });
  check('token no formato certo mas que nao existe: 401', failed4(r, 401, 'SESSION'), r.json);
  r = await raw('GET', V1 + '/plans', { token: 'lixo' });
  check('token fora do formato: 401', failed4(r, 401, 'SESSION'), r.json);
  r = await raw('GET', V1 + '/plans', { headers: { Authorization: 'Basic abc' } });
  check('esquema que nao e Bearer: 401', failed4(r, 401, 'SESSION'), r.json);

  section('login, sessao e senha');
  r = await login('senha-errada-Qz9!');
  check('senha errada: 401 LOGIN-INVALID', failed4(r, 401, 'LOGIN-INVALID'), r.json);
  const msgWrong = r.json && r.json.error;
  r = await login('Qualquer#Senha123', 'ninguem-' + RUN);
  check('usuario que nao existe: a MESMA resposta (nao revela quem existe)', failed4(r, 401, 'LOGIN-INVALID') && r.json.error === msgWrong, r.json);
  r = await raw('POST', V1 + '/auth/login', { body: {}, ip: nextIp() });
  check('login sem usuario e senha: 400 VAL-LOGIN', failed4(r, 400, 'VAL-LOGIN'), r.json);
  r = await raw('POST', V1 + '/auth/login', { body: 'isto nao e json', ip: nextIp() });
  check('corpo que nao e JSON: 400', r.status === 400 && r.json && r.json.success === false, r.json);
  r = await login();
  check('login certo: token de 64 hex, usuario e validade', r.status === 200 && ok(r) && /^[0-9a-f]{64}$/.test(r.json.data.token) && r.json.data.user && r.json.data.user.username === USER.toLowerCase() && !!r.json.data.expires_at, r.json);
  TOKEN = r.json.data.token;
  check('o login mostra o tipo Bearer e o prazo de ociosidade', r.json.data.token_type === 'Bearer' && r.json.data.idle_timeout_minutes > 0, r.json.data);
  r = await call('GET', '/auth/me');
  check('GET /auth/me: quem sou eu', ok(r) && r.json.data.username === USER.toLowerCase(), r.json);
  const t2 = (await login()).json.data.token;
  r = await raw('POST', V1 + '/auth/logout', { token: t2 });
  check('logout: 200', ok(r), r.json);
  r = await raw('GET', V1 + '/auth/me', { token: t2 });
  check('o token depois do logout nao serve mais', failed4(r, 401, 'SESSION'), r.json);
  r = await call('GET', '/auth/me');
  check('o outro token (outra sessao) continua valendo', ok(r), r.json);

  // trocar a senha: erra, fraca, igual, boa; e volta a original. A sessao atual continua, as outras caem.
  r = await call('POST', '/auth/password', { current_password: 'errada-Qz9!-errada', new_password: 'Nova#Senha-2026-Xk' });
  check('trocar senha com a atual errada: 422 WRONG-PASSWORD', failed4(r, 422, 'WRONG-PASSWORD'), r.json);
  r = await call('POST', '/auth/password', { current_password: PASS, new_password: 'curta' });
  check('senha nova curta: 422 WEAK-PASSWORD', failed4(r, 422, 'WEAK-PASSWORD'), r.json);
  r = await call('POST', '/auth/password', { current_password: PASS, new_password: 'senhasemnumero!' });
  check('senha nova sem maiuscula/numero: 422 WEAK-PASSWORD', failed4(r, 422, 'WEAK-PASSWORD'), r.json);
  r = await call('POST', '/auth/password', { current_password: PASS, new_password: PASS });
  check('senha nova igual a atual: 422 WEAK-PASSWORD', failed4(r, 422, 'WEAK-PASSWORD'), r.json);
  r = await call('POST', '/auth/password', { current_password: PASS });
  check('sem a senha nova: 400 VAL-PASSWORD', failed4(r, 400, 'VAL-PASSWORD'), r.json);
  const outro = (await login()).json.data.token;
  const NOVA = 'Zx!' + RUN.toUpperCase().slice(0, 4) + 'm-' + Math.random().toString(36).slice(2, 8) + 'Q7r';
  r = await call('POST', '/auth/password', { current_password: PASS, new_password: NOVA });
  check('trocar a senha de verdade: 200', ok(r), r.json);
  r = await raw('GET', V1 + '/auth/me', { token: outro });
  check('a outra sessao cai ao trocar a senha', failed4(r, 401, 'SESSION'), r.json);
  r = await call('GET', '/auth/me');
  check('a sessao que trocou continua', ok(r), r.json);
  r = await login(PASS);
  check('a senha antiga nao entra mais', failed4(r, 401, 'LOGIN-INVALID'), r.json);
  r = await login(NOVA);
  check('a senha nova entra', ok(r), r.json);
  r = await call('POST', '/auth/password', { current_password: NOVA, new_password: PASS });
  check('volta a senha original (a bateria nao deixa rastro)', ok(r), r.json);
  r = await login(PASS);
  check('a senha original entra de novo', ok(r), r.json);
  TOKEN = r.json.data.token;

  // =====================================================================================================================
  section('recursos e planos de partida (carga inicial)');
  r = await call('GET', '/resources');
  const resources = ok(r) ? r.json.data : [];
  check('30 recursos: 26 funcoes e 4 limites', resources.length >= 30 && resources.filter((x) => x.kind === 'feature').length >= 26 && resources.filter((x) => x.kind === 'limit').length >= 4, resources.length);
  check('os limites: usuarios, convidados (cliente e construtor) e armazenamento', ['max_users', 'max_guests_client', 'max_guests_builder', 'storage_gb'].every((k) => (byKey(resources, k) || {}).kind === 'limit'));
  const dre = byKey(resources, 'finance_dre');
  r = await call('PATCH', '/resources/finance_dre', { label: 'DRE (bateria)' });
  check('mudar so o nome de uma funcao: a descricao fica', ok(r) && r.json.data.label === 'DRE (bateria)' && r.json.data.description === dre.description, r.json);
  r = await call('PATCH', '/resources/finance_dre', { label: ' ' });
  check('nome de funcao vazio: 422 VAL-RESOURCE', r.status === 422 && r.json.code === 'VAL-RESOURCE', r.json);
  const ciclo = byKey(resources, 'project_lifecycle');
  check('as 19 que estao em todos os planos vem como fixed, com texto', resources.filter((x) => x.kind === 'fixed' && x.label && x.description).length === 19 && !!ciclo, ciclo);
  r = await call('PATCH', '/resources/project_lifecycle', { description: 'Texto (bateria)' });
  check('mudar o texto de uma fixa: o nome e o kind ficam', ok(r) && r.json.data.description === 'Texto (bateria)' && r.json.data.label === ciclo.label && r.json.data.kind === 'fixed', r.json);
  r = await call('PATCH', '/resources/project_lifecycle', { description: ciclo.description });
  check('o texto da fixa volta', ok(r) && r.json.data.description === ciclo.description, r.json);
  r = await call('PATCH', '/resources/max_users', { label: 'x' });
  check('limite nao tem o texto editado: 404 RESOURCE-NOT-FOUND', r.status === 404 && r.json.code === 'RESOURCE-NOT-FOUND', r.json);
  r = await call('PATCH', '/resources/finance_dre', { label: dre.label, description: dre.description });
  check('os textos da funcao voltam', ok(r) && r.json.data.label === dre.label, r.json);
  r = await call('GET', '/plans');
  const plans0 = ok(r) ? r.json.data : [];
  check('os cinco da carga inicial existem: basic, pro, premium e os dois pacotes', ['basic', 'pro', 'premium', 'pacote-usuarios-pro', 'pacote-usuarios-premium'].every((c) => plans0.some((p) => p.code === c)), plans0.map((p) => p.code));
  check('so um plano e o do teste gratis', plans0.filter((p) => p.is_trial_plan).length === 1, plans0.filter((p) => p.is_trial_plan).map((p) => p.code));
  const trial0 = (plans0.find((p) => p.is_trial_plan) || {}).code;
  r = await call('GET', '/plans?kind=pack');
  check('GET /plans?kind=pack lista so pacotes', ok(r) && r.json.data.length >= 2 && r.json.data.every((p) => p.kind === 'pack'), r.json);
  r = await call('GET', '/plans?kind=xx');
  check('kind invalido: 400 VAL-KIND', failed4(r, 400, 'VAL-KIND'), r.json);
  r = await call('GET', '/plans/nao-existe-' + RUN);
  check('plano que nao existe: 404 PLAN-NOT-FOUND', failed4(r, 404, 'PLAN-NOT-FOUND'), r.json);
  r = await call('GET', '/plans/Co%20digo!');
  check('codigo com caracteres invalidos: 400 VAL-CODE', failed4(r, 400, 'VAL-CODE'), r.json);

  // =====================================================================================================================
  section('plano novo: criar e validar');
  const L = `bt-${RUN}-low`, H = `bt-${RUN}-high`, K = `bt-${RUN}-pack`, K2 = `bt-${RUN}-pack2`;
  r = await call('POST', '/plans', { code: 'a', name: 'Curto' });
  check('codigo curto demais: 422 VAL-PLAN', failed4(r, 422, 'VAL-PLAN'), r.json);
  r = await call('POST', '/plans', { code: 'com espaco', name: 'X' });
  check('codigo com espaco: 422 VAL-PLAN', failed4(r, 422, 'VAL-PLAN'), r.json);
  r = await call('POST', '/plans', { code: L });
  check('sem nome: 422 VAL-PLAN', failed4(r, 422, 'VAL-PLAN'), r.json);
  r = await call('POST', '/plans', { code: L, name: 'X', kind: 'combo' });
  check('kind invalido: 422 VAL-PLAN', failed4(r, 422, 'VAL-PLAN'), r.json);
  r = await call('POST', '/plans', { code: L, name: 'X', targets: ['basic'] });
  check('so pacote tem destinos: 422 VAL-PLAN', failed4(r, 422, 'VAL-PLAN'), r.json);
  r = await call('POST', '/plans', { code: L, name: 'Teste Baixo', sort: 9001 });
  check('criar o plano de teste "baixo": 201, nasce com rascunho 1 e sem publicada', r.status === 201 && ok(r) && r.json.data.draft && r.json.data.draft.number === 1 && r.json.data.published === null && r.json.data.kind === 'plan' && r.json.data.sellable === false, r.json);
  r = await call('POST', '/plans', { code: L, name: 'Repetido' });
  check('mesmo codigo de novo: 409 DUP-PLAN', failed4(r, 409, 'DUP-PLAN'), r.json);
  r = await call('POST', '/plans', { code: 'BT-' + RUN.toUpperCase() + '-up', name: 'Maiuscula' });
  check('o codigo e gravado em minusculas', r.status === 201 && r.json.data.code === `bt-${RUN}-up`, r.json);
  r = await call('PATCH', `/plans/${L}`, { name: 'Teste Baixo (renomeado)', sort: 9001, on_sale: false });
  check('PATCH do plano: nome, ordem e a venda', ok(r) && r.json.data.name === 'Teste Baixo (renomeado)' && r.json.data.on_sale === false, r.json);
  r = await call('PATCH', `/plans/${L}`, { on_sale: true, name: 'Teste Baixo' });
  check('reabrir a venda e voltar o nome', ok(r) && r.json.data.on_sale === true && r.json.data.name === 'Teste Baixo', r.json);
  r = await call('PATCH', `/plans/${L}`, {});
  check('PATCH vazio: 422 VAL-PLAN', failed4(r, 422, 'VAL-PLAN'), r.json);
  r = await call('PATCH', `/plans/${L}`, { sort: -1 });
  check('ordem negativa: 422 VAL-PLAN', failed4(r, 422, 'VAL-PLAN'), r.json);
  r = await call('PATCH', `/plans/${L}`, { on_sale: 'sim' });
  check('on_sale que nao e verdadeiro/falso: 422 VAL-PLAN', failed4(r, 422, 'VAL-PLAN'), r.json);
  r = await call('PATCH', `/plans/nao-existe-${RUN}`, { name: 'X' });
  check('PATCH em plano que nao existe: 404', failed4(r, 404, 'PLAN-NOT-FOUND'), r.json);

  section('SKUs do Bling por ciclo: o servico la, para a nota fiscal (o Bling e consultado antes de gravar)');
  // O Bling simulado conhece todo SKU que comeca com SIM- ; o resto "nao existe la".
  const S1 = `bt-${RUN}-sku1`, S2 = `bt-${RUN}-sku2`;
  const U = RUN.toUpperCase();
  const SKU1 = `SIM-BT-${U}-PRO.M/1`, SKU1A = `SIM-BT-${U}-PRO.A`, SKU2 = `SIM-BT-${U}-OUTRO`, SKU2A = `SIM-BT-${U}-OUTRO.A`;
  const sk = (p, c) => (p && p.bling_skus && p.bling_skus[c]) || null;
  const skus = async (code) => { const x = await call('GET', `/plans/${code}`); return ok(x) ? x.json.data.bling_skus : null; };
  r = await call('GET', `/plans/${L}`);
  check('plano sem SKU: bling_skus traz monthly e annual nulos (nao e obrigatorio)', ok(r) && r.json.data.bling_skus && r.json.data.bling_skus.monthly === null && r.json.data.bling_skus.annual === null && !('bling_sku' in r.json.data), r.json);
  r = await call('POST', '/plans', { code: S1, name: 'Teste SKU 1', sort: 9002, bling_skus: { monthly: '  ' + SKU1 + '  ', annual: SKU1A } });
  check('criar com os 2 SKUs: 201, voltam sem os espacos das pontas e com a caixa original', r.status === 201 && ok(r) && sk(r.json.data, 'monthly') && sk(r.json.data, 'monthly').sku === SKU1 && sk(r.json.data, 'annual') && sk(r.json.data, 'annual').sku === SKU1A, r.json);
  const m1 = ok(r) ? sk(r.json.data, 'monthly') : null;
  check('cada SKU guarda o que o Bling respondeu (nome do servico, id) e quando foi conferido', !!m1 && m1.name.includes(SKU1) && !!m1.bling_id && /^\d{4}-\d\d-\d\dT/.test(m1.verified_at), m1);
  r = await call('POST', '/plans', { code: S2, name: 'Teste SKU 2', sort: 9003, bling_skus: { monthly: SKU1.toLowerCase() } });
  check('o mesmo SKU em outro item (mesmo em minusculas): 409 DUP-SKU, e o plano nao e criado', failed4(r, 409, 'DUP-SKU') && failed4(await call('GET', `/plans/${S2}`), 404, 'PLAN-NOT-FOUND'), r.json);
  r = await call('POST', '/plans', { code: S2, name: 'Teste SKU 2', sort: 9003, bling_skus: { monthly: SKU2, annual: SKU2.toLowerCase() } });
  check('o mesmo SKU nos dois ciclos do mesmo item: 409 DUP-SKU, e o plano nao e criado', failed4(r, 409, 'DUP-SKU') && failed4(await call('GET', `/plans/${S2}`), 404, 'PLAN-NOT-FOUND'), r.json);
  r = await call('POST', '/plans', { code: S2, name: 'Teste SKU 2', sort: 9003, bling_skus: { monthly: `NAO-EXISTE-${U}` } });
  check('SKU que nao existe no Bling: 422 BLING-SKU-NOT-FOUND, e o plano nao e criado', failed4(r, 422, 'BLING-SKU-NOT-FOUND') && failed4(await call('GET', `/plans/${S2}`), 404, 'PLAN-NOT-FOUND'), r.json);
  r = await call('POST', '/plans', { code: S2, name: 'Teste SKU 2', sort: 9003, bling_skus: { monthly: '', annual: null } });
  check('SKU vazio ou null ao criar = sem SKU', r.status === 201 && sk(r.json.data, 'monthly') === null && sk(r.json.data, 'annual') === null, r.json);
  r = await call('PATCH', `/plans/${S2}`, { bling_skus: { monthly: SKU1 } });
  check('PATCH com o SKU de outro item: 409 DUP-SKU', failed4(r, 409, 'DUP-SKU'), r.json);
  r = await call('PATCH', `/plans/${S2}`, { bling_skus: { annual: SKU1A.toLowerCase() } });
  check('...nem o SKU anual de outro item, em outra caixa: 409 DUP-SKU', failed4(r, 409, 'DUP-SKU'), r.json);
  check('...e o plano continua sem SKU (a recusa desfez tudo)', (await skus(S2)).monthly === null && (await skus(S2)).annual === null, await skus(S2));
  r = await call('PATCH', `/plans/${S2}`, { bling_skus: { monthly: SKU2 } });
  check('PATCH so com bling_skus.monthly: 200, o anual e o nome e a ordem nao mudam', ok(r) && sk(r.json.data, 'monthly').sku === SKU2 && sk(r.json.data, 'annual') === null && r.json.data.name === 'Teste SKU 2' && r.json.data.sort === 9003, r.json);
  r = await call('PATCH', `/plans/${S2}`, { bling_skus: { monthly: SKU2 } });
  check('mandar o mesmo SKU de novo nao e erro', ok(r) && sk(r.json.data, 'monthly').sku === SKU2, r.json);
  r = await call('PATCH', `/plans/${S2}`, { bling_skus: { monthly: SKU2.toLowerCase() } });
  check('...nem o mesmo SKU em outra caixa (o proprio item nao conta como repetido)', ok(r), r.json);
  r = await call('PATCH', `/plans/${S2}`, { bling_skus: { monthly: SKU2, annual: SKU2A } });
  check('os dois ciclos de uma vez', ok(r) && sk(r.json.data, 'monthly').sku === SKU2 && sk(r.json.data, 'annual').sku === SKU2A, r.json);
  r = await call('PATCH', `/plans/${S2}`, { bling_skus: { monthly: SKU2A } });
  check('o SKU do outro ciclo do mesmo item tambem e recusado (cada ciclo tem o seu servico): 409 DUP-SKU', failed4(r, 409, 'DUP-SKU'), r.json);
  r = await call('GET', '/plans');
  const sk1 = ok(r) ? r.json.data.find((p) => p.code === S1) : null;
  check('a lista de planos traz os bling_skus de cada um', !!sk1 && sk(sk1, 'monthly').sku === SKU1 && r.json.data.every((p) => p.bling_skus && 'monthly' in p.bling_skus && 'annual' in p.bling_skus), sk1);
  for (const [nome, valor] of [['com acento', 'A\u00e7\u00e3o'], ['come\u00e7ando por hifen', '-ABC'], ['com simbolo ($)', 'ABC$1'], ['com 61 caracteres', 'A'.repeat(61)], ['que nao e texto', 12345], ['que e objeto', { a: 1 }]]) {
    r = await call('PATCH', `/plans/${S2}`, { bling_skus: { monthly: valor } });
    check(`SKU ${nome}: 422 VAL-PLAN`, failed4(r, 422, 'VAL-PLAN'), r.json);
  }
  r = await call('PATCH', `/plans/${S2}`, { bling_skus: 'SIM-X' });
  check('bling_skus que nao e objeto: 422 VAL-PLAN', failed4(r, 422, 'VAL-PLAN'), r.json);
  r = await call('PATCH', `/plans/${S2}`, { bling_skus: { weekly: 'SIM-X' } });
  check('ciclo que nao existe (weekly): 422 VAL-PLAN', failed4(r, 422, 'VAL-PLAN'), r.json);
  r = await call('PATCH', `/plans/${S2}`, { bling_skus: {} });
  check('bling_skus vazio: 200, nada muda', ok(r) && sk(r.json.data, 'monthly').sku === SKU2 && sk(r.json.data, 'annual').sku === SKU2A, r.json);
  r = await call('PATCH', `/plans/${S2}`, { bling_skus: { monthly: `NAO-EXISTE-${U}` } });
  check('trocar por um SKU que nao existe no Bling: 422 BLING-SKU-NOT-FOUND, e o SKU antigo fica', failed4(r, 422, 'BLING-SKU-NOT-FOUND') && sk({ bling_skus: await skus(S2) }, 'monthly').sku === SKU2, r.json);
  r = await call('PATCH', `/plans/nao-existe-${RUN}`, { bling_skus: { monthly: SKU2 } });
  check('SKU em plano que nao existe: 404 PLAN-NOT-FOUND (antes de consultar o Bling)', failed4(r, 404, 'PLAN-NOT-FOUND'), r.json);
  // o Bling fora do ar: nunca vira "encontrado"
  await call('POST', '/sim/mode', { provider: 'bling_lookup', mode: 'fail', uses: 1 });
  r = await call('PATCH', `/plans/${S2}`, { bling_skus: { monthly: SKU2.replace('OUTRO', 'OUTRO2') } });
  check('Bling fora do ar ao trocar o SKU: 503 BLING-UNAVAILABLE (falha fechada)', failed4(r, 503, 'BLING-UNAVAILABLE'), r.json);
  r = await call('PATCH', `/plans/${S2}`, { bling_skus: { monthly: SKU2.replace('OUTRO', 'OUTRO2') } });
  check('...e na chamada seguinte (o Bling voltou) o mesmo pedido vale', ok(r) && sk(r.json.data, 'monthly').sku === SKU2.replace('OUTRO', 'OUTRO2'), r.json);
  await call('POST', '/sim/mode', { provider: 'bling_lookup', mode: 'fail', uses: 3 });
  r = await call('PATCH', `/plans/${S2}`, { bling_skus: { monthly: SKU2.replace('OUTRO', 'OUTRO2') } });
  check('o mesmo SKU que o plano ja tem nao consulta o Bling (nada a conferir)', ok(r), r.json);
  r = await call('PATCH', `/plans/${S2}`, { bling_skus: { monthly: null } });
  check('tirar o SKU tambem nao consulta o Bling', ok(r) && sk(r.json.data, 'monthly') === null && sk(r.json.data, 'annual').sku === SKU2A, r.json);
  r = await call('POST', '/bling/skus/check', { sku: SKU2 });
  check('a consulta de SKU para a tela tambem falha fechada: 503 BLING-UNAVAILABLE', failed4(r, 503, 'BLING-UNAVAILABLE'), r.json);
  await call('POST', '/sim/mode', { provider: 'bling_lookup', mode: '' });
  r = await call('PATCH', `/plans/${S2}`, { bling_skus: { monthly: SKU2 } });
  check('(volta o SKU mensal 2 para a prova do historico)', ok(r) && sk(r.json.data, 'monthly').sku === SKU2, r.json);

  section('consulta de SKU para a tela do cadastro (so le, nao grava)');
  r = await call('POST', '/bling/skus/check', { sku: `SIM-BT-${U}-LIVRE` });
  check('SKU que existe no Bling e ninguem usa: found, e servico, usable', ok(r) && r.json.data.found === true && r.json.data.kind === 'S' && r.json.data.taken_by === null && r.json.data.usable === true && r.json.data.name.length > 0 && r.json.data.service_list === '01.05', r.json);
  r = await call('POST', '/bling/skus/check', { sku: `NAO-EXISTE-${U}` });
  check('SKU que nao existe no Bling: found false, usable false (a tela nao avanca)', ok(r) && r.json.data.found === false && r.json.data.usable === false, r.json);
  r = await call('POST', '/bling/skus/check', { sku: SKU1 });
  check('SKU que outro item usa: taken_by diz quem (plano e ciclo), usable false', ok(r) && r.json.data.taken_by && r.json.data.taken_by.plan === S1 && r.json.data.taken_by.cycle === 'monthly' && r.json.data.usable === false, r.json);
  r = await call('POST', '/bling/skus/check', { sku: SKU1.toLowerCase(), plan: S1 });
  check('o SKU do proprio plano que consulta nao conta como ocupado (editar um plano)', ok(r) && r.json.data.taken_by === null && r.json.data.usable === true, r.json);
  r = await call('POST', '/bling/skus/check', { sku: `SIM-BT-${U}-P8900` });
  check('o preco cadastrado no Bling vem na consulta (centavos)', ok(r) && r.json.data.price_cents === 8900, r.json);
  r = await call('POST', '/bling/skus/check', { sku: `SIM-BT-${U}-LIVRE` });
  check('servico sem preco no Bling: price_cents 0', ok(r) && r.json.data.price_cents === 0, r.json);
  r = await call('POST', '/bling/skus/check', { sku: 'A#B' });
  check('formato invalido: 422 VAL-PLAN', failed4(r, 422, 'VAL-PLAN'), r.json);
  r = await call('POST', '/bling/skus/check', {});
  check('sem sku: 422 VAL-PLAN', failed4(r, 422, 'VAL-PLAN'), r.json);
  r = await call('POST', '/bling/skus/check', { sku: 12345 });
  check('sku que nao e texto: 422 VAL-PLAN', failed4(r, 422, 'VAL-PLAN'), r.json);
  check('a consulta nao grava nada (o SKU livre continua livre)', (await call('POST', '/bling/skus/check', { sku: `SIM-BT-${U}-LIVRE` })).json.data.taken_by === null);

  section('aviso de SKU faltando (nao impede publicar)');
  r = await call('PATCH', `/plans/${S1}/draft`, { prices: { monthly: 1000, annual: 10000 } });
  r = await call('GET', `/plans/${S1}/draft/impact`);
  check('os dois ciclos com preco e com SKU: sem aviso BLING_SKU_MISSING', ok(r) && !r.json.data.warnings.some((w) => w.code === 'BLING_SKU_MISSING'), ok(r) && r.json.data.warnings);
  await call('PATCH', `/plans/${S1}`, { bling_skus: { annual: null } });
  r = await call('GET', `/plans/${S1}/draft/impact`);
  check('ciclo anual com preco e sem SKU: aviso BLING_SKU_MISSING (cycle annual) (o aviso nao impede: e so aviso)', ok(r) && r.json.data.warnings.some((w) => w.code === 'BLING_SKU_MISSING' && w.cycle === 'annual') && !r.json.data.warnings.some((w) => w.code === 'BLING_SKU_MISSING' && w.cycle === 'monthly') && !r.json.data.blocking.some((b) => b.code === 'BLING_SKU_MISSING'), ok(r) && r.json.data.warnings);
  r = await call('PATCH', `/plans/${S1}`, { bling_skus: { annual: SKU1A } });
  check('(volta o SKU anual do plano 1)', ok(r) && sk(r.json.data, 'annual').sku === SKU1A, r.json);

  section('rascunho do plano novo: o que falta para publicar');
  r = await call('GET', `/plans/${L}/draft`);
  let draft = ok(r) ? r.json.data : null;
  check('o que esta em todos os planos nao entra na versao do plano', draft && !draft.resources.some((x) => x.kind === 'fixed' || x.key === 'project_lifecycle'));
  check('o rascunho 1 traz todos os recursos; funcoes desligadas; limites sem definir', draft && draft.number === 1 && draft.status === 'draft' && draft.resources.length >= 30 &&
    draft.resources.filter((x) => x.kind === 'feature').every((x) => x.enabled === false) && draft.resources.filter((x) => x.kind === 'limit').every((x) => x.defined === false), draft && draft.status);
  check('sem precos ainda', draft && draft.prices.monthly === null && draft.prices.annual === null, draft && draft.prices);
  r = await call('GET', `/plans/${L}/draft/impact`);
  check('impacto: bloqueado por NO_PRICE e por LIMIT_UNDEFINED (os 4 limites)', ok(r) && r.json.data.can_publish === false && r.json.data.blocking.some((b) => b.code === 'NO_PRICE') &&
    r.json.data.blocking.some((b) => b.code === 'LIMIT_UNDEFINED' && b.resources.length === 4), r.json);
  check('primeira publicacao: sem comparacao, sem aviso, nenhuma assinatura afetada', ok(r) && r.json.data.first_publication === true && r.json.data.changes.length === 0 && r.json.data.requires_notice === false && r.json.data.subscriptions_tracked === true && r.json.data.affected_subscriptions === 0, r.json);
  r = await call('POST', `/plans/${L}/draft/publish`, {});
  check('publicar bloqueado: 422 PUBLISH-BLOCKED', failed4(r, 422, 'PUBLISH-BLOCKED'), r.json);

  r = await call('PATCH', `/plans/${L}/draft`, {});
  check('PATCH do rascunho vazio: 422 VAL-DRAFT', failed4(r, 422, 'VAL-DRAFT'), r.json);
  r = await call('PATCH', `/plans/${L}/draft`, { prices: { monthly: 0 } });
  check('preco zero: 422 VAL-DRAFT', failed4(r, 422, 'VAL-DRAFT'), r.json);
  r = await call('PATCH', `/plans/${L}/draft`, { prices: { monthly: '50,00' } });
  check('preco em texto: 422 VAL-DRAFT', failed4(r, 422, 'VAL-DRAFT'), r.json);
  r = await call('PATCH', `/plans/${L}/draft`, { prices: { monthly: 50.5 } });
  check('preco com centavos quebrados (50.5): 422 VAL-DRAFT', failed4(r, 422, 'VAL-DRAFT'), r.json);
  r = await call('PATCH', `/plans/${L}/draft`, { prices: { weekly: 100 } });
  check('ciclo que nao existe (weekly): 422 VAL-DRAFT', failed4(r, 422, 'VAL-DRAFT'), r.json);
  r = await call('PATCH', `/plans/${L}/draft`, { resources: [{ key: 'recurso_que_nao_existe', enabled: true }] });
  check('recurso desconhecido: 422 VAL-DRAFT', failed4(r, 422, 'VAL-DRAFT'), r.json);
  r = await call('PATCH', `/plans/${L}/draft`, { resources: [{ key: 'time_tracking' }] });
  check('funcao sem "enabled": 422 VAL-DRAFT', failed4(r, 422, 'VAL-DRAFT'), r.json);
  r = await call('PATCH', `/plans/${L}/draft`, { resources: [{ key: 'max_users' }] });
  check('limite sem "value" nem "unlimited": 422 VAL-DRAFT', failed4(r, 422, 'VAL-DRAFT'), r.json);
  r = await call('PATCH', `/plans/${L}/draft`, { resources: [{ key: 'max_users', value: -1 }] });
  check('limite negativo: 422 VAL-DRAFT', failed4(r, 422, 'VAL-DRAFT'), r.json);
  r = await call('PATCH', `/plans/${L}/draft`, { prices: { monthly: 5000 }, resources: [{ key: 'max_users', value: 'muitos' }] });
  check('tudo-ou-nada: uma parte errada derruba o pedido inteiro', failed4(r, 422, 'VAL-DRAFT'), r.json);
  r = await call('GET', `/plans/${L}/draft`);
  check('...e o preco de 50,00 desse pedido nao ficou gravado', ok(r) && r.json.data.prices.monthly === null, r.json && r.json.data && r.json.data.prices);

  r = await call('PATCH', `/plans/${L}/draft`, {
    note: 'Primeira versao do plano de teste',
    prices: { monthly: 5000, annual: 50000 },
    resources: [{ key: 'time_tracking', enabled: true }, { key: 'project_gantt', enabled: true },
      { key: 'max_users', value: 3 }, { key: 'max_guests_client', value: 1 }, { key: 'max_guests_builder', value: 0 }, { key: 'storage_gb', value: 5 }]
  });
  draft = ok(r) ? r.json.data : null;
  check('rascunho preenchido: precos, funcoes e os 4 limites', draft && draft.prices.monthly === 5000 && draft.prices.annual === 50000 && draft.note === 'Primeira versao do plano de teste' &&
    byKey(draft.resources, 'time_tracking').enabled === true && byKey(draft.resources, 'max_users').value === 3 && byKey(draft.resources, 'storage_gb').defined === true, r.json);
  r = await call('GET', `/plans/${L}/draft/impact`);
  check('agora pode publicar', ok(r) && r.json.data.can_publish === true && r.json.data.blocking.length === 0, r.json);
  r = await call('POST', `/plans/${L}/draft/publish`, { policy: 'renewal', notice_days: 10 });
  check('aviso de 10 dias: 422 (o minimo dos Termos e 15)', failed4(r, 422, 'VAL-PUBLISH'), r.json);
  r = await call('POST', `/plans/${L}/draft/publish`, { notice_days: 400 });
  check('aviso de 400 dias: 422 (o maximo e 365)', failed4(r, 422, 'VAL-PUBLISH'), r.json);
  r = await call('POST', `/plans/${L}/draft/publish`, { notice_days: 'trinta' });
  check('aviso em texto: 422', failed4(r, 422, 'VAL-PUBLISH'), r.json);
  r = await call('POST', `/plans/${L}/draft/publish`, { policy: 'talvez' });
  check('politica que nao existe: 422', failed4(r, 422, 'VAL-PUBLISH'), r.json);

  // o aviso e a politica "padrao" vem das configuracoes
  r = await call('GET', '/settings');
  const settings0 = ok(r) ? r.json.data : [];
  check('18 parametros de cobranca', settings0.length === 18 && ['tax_auto_issue', 'notice_days_default', 'reminder_days', 'keep_existing_default', 'late_fee_bps', 'late_interest_monthly_bps', 'annual_cancel_fee_bps', 'first_purchase_refund_days', 'renewal_charge_days_before', 'prorata_min_cents', 'checkout_expire_days', 'rescission_days_late', 'export_days', 'tax_cancel_window_days', 'pay_card', 'pay_pix', 'pay_boleto', 'reconcile_hours'].every((k) => byKey(settings0, k)), settings0.map((s) => s.key));
  const restoreBody = (keys) => Object.fromEntries(keys.map((k) => { const s = byKey(settings0, k); return [k, s.is_default ? null : s.value]; }));
  r = await call('PATCH', '/settings', { notice_days_default: 20 });
  check('mudar o aviso padrao para 20', ok(r) && byKey(r.json.data, 'notice_days_default').value === 20 && byKey(r.json.data, 'notice_days_default').is_default === false, r.json);
  r = await call('POST', `/plans/${L}/draft/publish`, { note: 'estreia' });
  const pub1 = ok(r) ? r.json.data : null;
  check('publicar o plano de teste (primeira vez): numero 1, sem anterior, aviso = o padrao (20)', pub1 && pub1.number === 1 && pub1.previous_number === null && pub1.notice_days === 20 && pub1.policy === 'renewal', r.json);
  await call('PATCH', '/settings', restoreBody(['notice_days_default']));

  r = await call('GET', `/plans/${L}`);
  check('o plano agora tem a versao 1 publicada com os precos, sem rascunho, e vende', ok(r) && r.json.data.published.number === 1 && r.json.data.published.prices.monthly === 5000 && r.json.data.draft === null && r.json.data.sellable === true, r.json);
  r = await call('GET', `/plans/${L}/draft`);
  check('sem rascunho: 404 NO-DRAFT', failed4(r, 404, 'NO-DRAFT'), r.json);
  r = await call('PATCH', `/plans/${L}/draft`, { note: 'x' });
  check('editar a versao publicada pela API nao existe: 404 NO-DRAFT', failed4(r, 404, 'NO-DRAFT'), r.json);
  r = await call('POST', `/plans/${L}/draft/publish`, {});
  check('publicar sem rascunho: 404 NO-DRAFT', failed4(r, 404, 'NO-DRAFT'), r.json);
  r = await call('GET', '/publications');
  check('a publicacao ficou registrada (com o impacto do momento)', ok(r) && r.json.data.some((p) => p.plan.code === L && p.number === 1 && p.policy === 'renewal' && p.notice_days === 20 && p.impact && p.impact.first_publication === true), r.json && r.json.data && r.json.data[0]);

  // =====================================================================================================================
  section('um plano mais alto com menos que o mais baixo: so um aviso');
  r = await call('POST', '/plans', { code: H, name: 'Teste Alto', sort: 9002 });
  check('criar o plano "alto"', r.status === 201, r.json);
  r = await call('PATCH', `/plans/${H}/draft`, { prices: { monthly: 9000, annual: 90000 }, resources: [{ key: 'max_users', value: 5 }, { key: 'max_guests_client', value: 2 }, { key: 'max_guests_builder', value: 1 }, { key: 'storage_gb', value: 20 }] });
  check('rascunho do alto: sem as funcoes do baixo', ok(r), r.json);
  r = await call('GET', `/plans/${H}/draft/impact`);
  const lw = ok(r) ? r.json.data.warnings.find((w) => w.code === 'LOWER_PLAN_HAS' && w.plan === L) : null;
  check('aviso LOWER_PLAN_HAS: o plano baixo tem as funcoes que este nao tem (nao impede)', !!lw && lw.resources.includes('time_tracking') && r.json.data.can_publish === true, r.json && r.json.data && r.json.data.warnings);
  r = await call('POST', `/plans/${H}/draft/publish`, {});
  check('publica mesmo assim', ok(r) && r.json.data.number === 1, r.json);

  // =====================================================================================================================
  section('versao nova: o que muda para quem ja assina (o efeito de cada mudanca)');
  r = await call('POST', `/plans/${L}/draft`, {});
  draft = ok(r) ? r.json.data : null;
  check('abrir rascunho: 201, e a versao 2 e uma copia da publicada', r.status === 201 && draft && draft.number === 2 && draft.prices.monthly === 5000 && byKey(draft.resources, 'max_users').value === 3 && byKey(draft.resources, 'project_gantt').enabled === true, r.json);
  r = await call('POST', `/plans/${L}/draft`, {});
  check('um segundo rascunho: 409 DRAFT-EXISTS', failed4(r, 409, 'DRAFT-EXISTS'), r.json);
  r = await call('GET', `/plans/${L}/draft/impact`);
  check('rascunho igual a publicada: NO_CHANGES bloqueia', ok(r) && r.json.data.can_publish === false && r.json.data.blocking.some((b) => b.code === 'NO_CHANGES') && r.json.data.changes.length === 0, r.json);
  r = await call('POST', `/plans/${L}/draft/publish`, {});
  check('...e publicar sem mudar nada: 422 PUBLISH-BLOCKED', failed4(r, 422, 'PUBLISH-BLOCKED'), r.json);

  r = await call('PATCH', `/plans/${L}/draft`, {
    prices: { monthly: 6000, annual: null },
    resources: [{ key: 'project_gantt', enabled: false }, { key: 'finance_basic', enabled: true },
      { key: 'max_users', value: 2 }, { key: 'storage_gb', value: 10 }, { key: 'max_guests_builder', unlimited: true }]
  });
  check('rascunho 2: preco mensal sobe, anual sai, uma funcao sai e outra entra, limites mudam', ok(r) && r.json.data.prices.monthly === 6000 && r.json.data.prices.annual === null && byKey(r.json.data.resources, 'max_guests_builder').unlimited === true, r.json);
  r = await call('GET', `/plans/${L}/draft/impact`);
  const imp = ok(r) ? r.json.data : { changes: [], summary: {}, warnings: [] };
  const eff = (type, key) => (imp.changes.find((c) => c.type === type && c.key === key) || {}).effect;
  check('preco mensal sobe: renewal_after_notice', eff('price', 'monthly') === 'renewal_after_notice', imp.changes);
  check('preco anual retirado: renewal_after_notice + aviso CYCLE_REMOVED', eff('price', 'annual') === 'renewal_after_notice' && imp.warnings.some((w) => w.code === 'CYCLE_REMOVED'), imp.warnings);
  check('funcao que sai: renewal_after_notice', eff('feature', 'project_gantt') === 'renewal_after_notice');
  check('funcao que entra: immediately', eff('feature', 'finance_basic') === 'immediately');
  check('limite que cai (3 -> 2): renewal_after_notice', eff('limit', 'max_users') === 'renewal_after_notice');
  check('limite que sobe (5 -> 10): immediately', eff('limit', 'storage_gb') === 'immediately');
  check('limite que passa a sem limite: immediately, e o "to" vem null', eff('limit', 'max_guests_builder') === 'immediately' && (imp.changes.find((c) => c.key === 'max_guests_builder') || {}).to === null, imp.changes.find((c) => c.key === 'max_guests_builder'));
  check('resumo: 3 valem ja, 4 na renovacao depois do aviso', imp.summary.immediately === 3 && imp.summary.renewal_after_notice === 4 && imp.summary.next_renewal === 0 && imp.summary.new_sales_only === 0, imp.summary);
  check('ha mudanca que prejudica: precisa de aviso', imp.requires_notice === true && imp.notice_days.minimum === 15, imp);
  check('cada mudanca traz o texto pronto em portugues (R$ 50,00 -> R$ 60,00)', (imp.changes.find((c) => c.key === 'monthly') || {}).message.includes('R$ 50,00') && (imp.changes.find((c) => c.key === 'monthly') || {}).message.includes('R$ 60,00'), (imp.changes.find((c) => c.key === 'monthly') || {}).message);
  check('o texto do limite nao erra o plural ("de 3 para 2 (usuarios)")', /de 3 para 2 \(usu/.test((imp.changes.find((c) => c.key === 'max_users') || {}).message || ''), (imp.changes.find((c) => c.key === 'max_users') || {}).message);

  r = await call('POST', `/plans/${L}/draft/publish`, { policy: 'keep_existing', notice_days: 45, note: 'reajuste de teste' });
  const pub2 = ok(r) ? r.json.data : null;
  check('publicar a versao 2 (manter quem ja assina, aviso de 45 dias)', pub2 && pub2.number === 2 && pub2.previous_number === 1 && pub2.policy === 'keep_existing' && pub2.notice_days === 45, r.json);
  r = await call('GET', `/plans/${L}/versions`);
  check('historico: a 2 publicada e a 1 retirada', ok(r) && r.json.data.length === 2 && r.json.data[0].number === 2 && r.json.data[0].status === 'published' && r.json.data[1].status === 'retired' && !!r.json.data[1].retired_at, r.json);
  r = await call('GET', `/plans/${L}/versions/1`);
  check('a versao 1 continua intacta: precos e recursos de antes', ok(r) && r.json.data.status === 'retired' && r.json.data.prices.monthly === 5000 && r.json.data.prices.annual === 50000 && byKey(r.json.data.resources, 'project_gantt').enabled === true && byKey(r.json.data.resources, 'max_users').value === 3, r.json);
  r = await call('GET', `/plans/${L}/versions/99`);
  check('versao que nao existe: 404 VERSION-NOT-FOUND', failed4(r, 404, 'VERSION-NOT-FOUND'), r.json);
  r = await call('GET', `/plans/${L}/versions/abc`);
  check('numero de versao invalido: 400', r.status === 400 && r.json && r.json.success === false, r.json);
  r = await call('GET', '/publications');
  const pubRow = ok(r) ? r.json.data.find((p) => p.plan.code === L && p.number === 2) : null;
  check('a publicacao 2 guarda a politica, o aviso e o impacto', pubRow && pubRow.policy === 'keep_existing' && pubRow.notice_days === 45 && pubRow.note === 'reajuste de teste' && pubRow.impact.summary.renewal_after_notice === 4, pubRow);

  section('versao 3: preco que cai, ciclo que volta, limite que sobe');
  r = await call('POST', `/plans/${L}/draft`, {});
  check('rascunho 3 (copia da 2)', r.status === 201 && r.json.data.number === 3, r.json);
  r = await call('PATCH', `/plans/${L}/draft`, { prices: { monthly: 5500, annual: 70000 }, resources: [{ key: 'max_users', value: 4 }] });
  check('mensal cai, o anual volta, usuarios sobem', ok(r), r.json);
  r = await call('GET', `/plans/${L}/draft/impact`);
  const imp3 = ok(r) ? r.json.data : { changes: [], summary: {}, warnings: [] };
  const eff3 = (type, key) => (imp3.changes.find((c) => c.type === type && c.key === key) || {}).effect;
  check('preco que cai: next_renewal (vale na proxima renovacao, sem aviso)', eff3('price', 'monthly') === 'next_renewal');
  check('ciclo que volta a existir: new_sales_only (so para quem contratar agora)', eff3('price', 'annual') === 'new_sales_only');
  check('limite que sobe: immediately', eff3('limit', 'max_users') === 'immediately');
  check('so ha mudanca a favor do cliente: nao exige aviso', imp3.requires_notice === false && imp3.summary.renewal_after_notice === 0, imp3.summary);
  check('aviso ANNUAL_ABOVE_12_MONTHS: anual (R$ 700) maior que 12 x mensal (R$ 660)', imp3.warnings.some((w) => w.code === 'ANNUAL_ABOVE_12_MONTHS'), imp3.warnings);
  r = await call('POST', `/plans/${L}/draft/publish`, {});
  const noticePadrao = byKey(settings0, 'notice_days_default').value;
  const politicaPadrao = byKey(settings0, 'keep_existing_default').value ? 'keep_existing' : 'renewal';
  check(`publicar a 3 sem escolher: aviso (${noticePadrao} dias) e politica (${politicaPadrao}) pelo padrao dos parametros`, ok(r) && r.json.data.number === 3 && r.json.data.previous_number === 2 && r.json.data.policy === politicaPadrao && r.json.data.notice_days === noticePadrao, r.json && r.json.data);

  section('descartar rascunho');
  r = await call('POST', `/plans/${L}/draft`, {});
  check('abrir o rascunho 4', r.status === 201 && r.json.data.number === 4, r.json);
  r = await call('DELETE', `/plans/${L}/draft`);
  check('DELETE do rascunho: 200', ok(r) && r.json.data.deleted === true, r.json);
  r = await call('DELETE', `/plans/${L}/draft`);
  check('apagar de novo: 404 NO-DRAFT', failed4(r, 404, 'NO-DRAFT'), r.json);
  r = await call('GET', `/plans/${L}`);
  check('a versao publicada nao foi tocada (3, R$ 55,00)', ok(r) && r.json.data.published.number === 3 && r.json.data.published.prices.monthly === 5500 && r.json.data.draft === null, r.json);

  // plano que ficou sem nenhuma versao (o unico rascunho foi descartado antes de publicar): abrir outro nasce vazio
  const V0 = `bt-${RUN}-vazio`;
  r = await call('POST', '/plans', { code: V0, name: 'Plano sem versao', sort: 9150 });
  check('plano novo nasce com o rascunho 1', r.status === 201 && r.json.data.draft && r.json.data.draft.number === 1, r.json);
  r = await call('DELETE', `/plans/${V0}/draft`);
  check('descartar o unico rascunho de um plano nunca publicado', ok(r) && r.json.data.deleted === true, r.json);
  r = await call('GET', `/plans/${V0}/versions`);
  check('o plano ficou sem nenhuma versao', ok(r) && r.json.data.length === 0, r.json);
  r = await call('POST', `/plans/${V0}/draft`, {});
  check('abrir rascunho num plano sem versao: 201, vazio e de numero 1 (nao "Valor invalido")', r.status === 201 && r.json.data.number === 1 && r.json.data.status === 'draft' && r.json.data.prices.monthly === null && r.json.data.prices.annual === null, r.json);
  r = await call('GET', `/plans/${V0}/draft`);
  check('o limite nasce indefinido (impede publicar ate decidir)', ok(r) && r.json.data.resources.filter((x) => x.kind === 'limit').every((x) => x.defined === false) && r.json.data.resources.filter((x) => x.kind === 'feature').every((x) => x.enabled === false), r.json && r.json.data && r.json.data.resources && r.json.data.resources.slice(0, 3));

  // =====================================================================================================================
  section('pacotes: so somam limites, e precisam de destino');
  r = await call('POST', '/plans', { code: K, name: 'Pacote de teste', kind: 'pack', targets: ['nao-existe-' + RUN] });
  check('destino que nao existe na criacao: 422 TARGET-UNKNOWN (e nada fica criado)', failed4(r, 422, 'TARGET-UNKNOWN'), r.json);
  r = await call('GET', `/plans/${K}`);
  check('...o pacote nao ficou pela metade', failed4(r, 404, 'PLAN-NOT-FOUND'), r.json);
  r = await call('POST', '/plans', { code: K, name: 'Pacote de teste', kind: 'pack', sort: 9100 });
  check('criar o pacote sem destino', r.status === 201 && r.json.data.kind === 'pack' && r.json.data.targets.length === 0, r.json);
  r = await call('PATCH', `/plans/${K}/draft`, { prices: { monthly: 1500 } });
  check('preco do pacote', ok(r), r.json);
  r = await call('GET', `/plans/${K}/draft/impact`);
  check('pacote vazio e sem destino: PACK_EMPTY e PACK_NO_TARGETS (e nao cobra LIMIT_UNDEFINED, que e coisa de plano)', ok(r) && r.json.data.blocking.some((b) => b.code === 'PACK_EMPTY') && r.json.data.blocking.some((b) => b.code === 'PACK_NO_TARGETS') && !r.json.data.blocking.some((b) => b.code === 'LIMIT_UNDEFINED'), r.json);
  r = await call('PATCH', `/plans/${K}/draft`, { resources: [{ key: 'time_tracking', enabled: true }] });
  check('pacote nao leva funcao: 422 PACK-ONLY-LIMITS', failed4(r, 422, 'PACK-ONLY-LIMITS'), r.json);
  r = await call('PATCH', `/plans/${K}/draft`, { resources: [{ key: 'max_users', unlimited: true }] });
  check('pacote nao e "sem limite": 422 PACK-NO-UNLIMITED', failed4(r, 422, 'PACK-NO-UNLIMITED'), r.json);
  r = await call('PUT', `/plans/${K}/targets`, { plans: ['nao-existe-' + RUN] });
  check('destinos: plano que nao existe: 422 TARGET-UNKNOWN', failed4(r, 422, 'TARGET-UNKNOWN'), r.json);
  r = await call('PUT', `/plans/${K}/targets`, { plans: 'basic' });
  check('destinos: nao e lista: 422 VAL-PLAN', failed4(r, 422, 'VAL-PLAN'), r.json);
  r = await call('PUT', `/plans/${L}/targets`, { plans: [H] });
  check('so pacote tem destinos: 422 NOT-PACK', failed4(r, 422, 'NOT-PACK'), r.json);
  r = await call('PUT', `/plans/${K}/targets`, { plans: [K2] });
  check('um pacote nao e destino de pacote (o banco recusa): 422', r.status === 422 || r.status === 409, r.json);
  r = await call('PUT', `/plans/${K}/targets`, { plans: [L, H, L] });
  check('destinos: o pacote vale para os dois planos (repetido conta uma vez)', ok(r) && r.json.data.targets.length === 2 && r.json.data.targets.includes(L) && r.json.data.targets.includes(H), r.json);
  r = await call('PATCH', `/plans/${K}/draft`, { resources: [{ key: 'max_users', value: 0 }] });
  r = await call('GET', `/plans/${K}/draft/impact`);
  check('pacote que soma 0: ainda PACK_EMPTY', ok(r) && r.json.data.blocking.some((b) => b.code === 'PACK_EMPTY') && !r.json.data.blocking.some((b) => b.code === 'PACK_NO_TARGETS'), r.json);
  r = await call('PATCH', `/plans/${K}/draft`, { resources: [{ key: 'max_users', value: 2 }] });
  check('pacote soma 2 usuarios', ok(r) && byKey(r.json.data.resources, 'max_users').value === 2, r.json);
  r = await call('POST', `/plans/${K}/draft/publish`, {});
  check('publicar o pacote', ok(r) && r.json.data.number === 1, r.json);
  r = await call('PATCH', `/plans/${K}`, { is_trial_plan: true });
  check('pacote nao pode ser o do teste gratis: 422 NOT-PLAN', failed4(r, 422, 'NOT-PLAN'), r.json);

  // =====================================================================================================================
  section('o plano do teste gratis: sempre um so');
  try {
    r = await call('PATCH', `/plans/${L}`, { is_trial_plan: true });
    check('marcar o plano de teste como o do teste gratis', ok(r) && r.json.data.is_trial_plan === true, r.json);
    r = await call('GET', '/plans');
    check('so ele e o do teste gratis (o antigo foi desmarcado)', ok(r) && r.json.data.filter((p) => p.is_trial_plan).length === 1 && r.json.data.find((p) => p.is_trial_plan).code === L, r.json.data.filter((p) => p.is_trial_plan).map((p) => p.code));
    r = await call('PATCH', `/plans/${L}`, { is_trial_plan: false });
    check('desmarcar o unico: 422 TRIAL-REQUIRED (marque outro para trocar)', failed4(r, 422, 'TRIAL-REQUIRED'), r.json);
  } finally {
    if (trial0) {
      r = await call('PATCH', `/plans/${trial0}`, { is_trial_plan: true });
      check(`o teste gratis volta para o ${trial0}`, ok(r) && r.json.data.is_trial_plan === true, r.json);
    }
  }
  r = await call('GET', '/plans');
  check('depois de restaurar: um so plano do teste gratis', ok(r) && r.json.data.filter((p) => p.is_trial_plan).length === 1, r.json);

  // =====================================================================================================================
  section('parcelamento do anual (regras com vigencia)');
  r = await call('GET', '/installment-rules');
  const rules0 = ok(r) ? r.json.data : { rules: [], current: null };
  const prev = rules0.current ? { max_installments: rules0.current.max_installments, min_installment_cents: rules0.current.min_installment_cents } : null;
  r = await call('POST', '/installment-rules', { max_installments: 0, min_installment_cents: 5000 });
  check('0 parcelas: 422 VAL-INSTALLMENT', failed4(r, 422, 'VAL-INSTALLMENT'), r.json);
  r = await call('POST', '/installment-rules', { max_installments: 13, min_installment_cents: 5000 });
  check('13 parcelas: 422 (o maximo e 12)', failed4(r, 422, 'VAL-INSTALLMENT'), r.json);
  r = await call('POST', '/installment-rules', { max_installments: 12, min_installment_cents: -1 });
  check('parcela minima negativa: 422', failed4(r, 422, 'VAL-INSTALLMENT'), r.json);
  r = await call('POST', '/installment-rules', { max_installments: 12 });
  check('sem a parcela minima: 422', failed4(r, 422, 'VAL-INSTALLMENT'), r.json);
  r = await call('POST', '/installment-rules', { max_installments: 12, min_installment_cents: 5000, valid_from: '2020-01-01' });
  check('regra com vigencia no passado: 422', failed4(r, 422, 'VAL-INSTALLMENT'), r.json);
  r = await call('POST', '/installment-rules', { max_installments: 12, min_installment_cents: 5000, valid_from: '01/01/2099' });
  check('data fora do formato: 422', failed4(r, 422, 'VAL-INSTALLMENT'), r.json);
  r = await call('POST', '/installment-rules', { max_installments: 12, min_installment_cents: 5000, valid_from: '2099-02-30' });
  check('data que nao existe (30/02): 422', failed4(r, 422, 'VAL-INSTALLMENT'), r.json);
  r = await call('POST', '/installment-rules', { max_installments: prev ? prev.max_installments : 12, min_installment_cents: prev ? prev.min_installment_cents : 5000, valid_from: '2099-01-01' });
  check('regra agendada para 2099: entra na lista, mas nao e a vigente', ok(r) && r.json.data.rules.some((x) => x.valid_from.startsWith('2099-01-01') && x.in_force === false) && (!prev || r.json.data.current.valid_from === rules0.current.valid_from), r.json);
  r = await call('POST', '/installment-rules', { max_installments: 12, min_installment_cents: 5000 });
  check('nova regra valendo agora (12 parcelas, minimo de R$ 50,00): 201 e vira a vigente', r.status === 201 && ok(r) && r.json.data.current.max_installments === 12 && r.json.data.current.min_installment_cents === 5000 && r.json.data.rules.find((x) => x.in_force).id === r.json.data.current.id, r.json);

  section('simulacao: parcelas (R$ 480,00 com minimo de R$ 50,00 = 9 parcelas)');
  r = await call('POST', '/simulacoes/parcelas', { total_cents: 48000 });
  const sp = ok(r) ? r.json.data : null;
  check('pela regra vigente: 9 parcelas', sp && sp.rule.source === 'current_rule' && sp.installments === 9 && sp.options.length === 9 && sp.rule.min_installment_cents === 5000 && sp.rule.max_installments === 12, r.json);
  check('em todas as opcoes a soma das parcelas fecha o total (a sobra vai na primeira)', sp && sp.options.every((o) => o.first_cents + (o.n - 1) * o.other_cents === 48000 && o.first_cents >= o.other_cents), sp && sp.options);
  check('9x = R$ 53,36 + 8 de R$ 53,33 (nenhuma abaixo do minimo)', sp && sp.options[8].first_cents === 5336 && sp.options[8].other_cents === 5333 && sp.options.every((o) => o.other_cents >= 5000), sp && sp.options[8]);
  r = await call('POST', '/simulacoes/parcelas', { total_cents: 48000, max_installments: 3, min_installment_cents: 0 });
  check('com regra no corpo: vale a do corpo (3 parcelas)', ok(r) && r.json.data.rule.source === 'request' && r.json.data.installments === 3, r.json);
  r = await call('POST', '/simulacoes/parcelas', { total_cents: 48000, max_installments: 3 });
  check('so o maximo no corpo: o minimo vem da regra vigente (misto)', ok(r) && r.json.data.rule.source === 'mixed' && r.json.data.rule.min_installment_cents === 5000 && r.json.data.installments === 3, r.json);
  r = await call('POST', '/simulacoes/parcelas', { total_cents: 6000 });
  check('total menor que 2 parcelas minimas: uma parcela so', ok(r) && r.json.data.installments === 1, r.json);
  r = await call('POST', '/simulacoes/parcelas', { total_cents: 0 });
  check('total zero: 422 VAL-SIM', failed4(r, 422, 'VAL-SIM'), r.json);
  r = await call('POST', '/simulacoes/parcelas', { total_cents: '480' });
  check('total em texto: 422 VAL-SIM', failed4(r, 422, 'VAL-SIM'), r.json);
  r = await call('POST', '/simulacoes/parcelas', { total_cents: 100.5 });
  check('total com casas (100.5): 422 VAL-SIM', failed4(r, 422, 'VAL-SIM'), r.json);
  r = await call('POST', '/simulacoes/parcelas', { total_cents: 48000, max_installments: 13 });
  check('13 parcelas no corpo: 422 VAL-SIM', failed4(r, 422, 'VAL-SIM'), r.json);
  if (prev && (prev.max_installments !== 12 || prev.min_installment_cents !== 5000)) {
    r = await call('POST', '/installment-rules', prev);
    check('a regra de antes volta a valer', ok(r) && r.json.data.current.max_installments === prev.max_installments && r.json.data.current.min_installment_cents === prev.min_installment_cents, r.json);
  }

  // =====================================================================================================================
  section('configuracoes de cobranca');
  r = await call('PATCH', '/settings', { notice_days_default: 14 });
  check('aviso padrao de 14: 422 VAL-CONFIG (o minimo e 15)', failed4(r, 422, 'VAL-CONFIG'), r.json);
  r = await call('PATCH', '/settings', { notice_days_default: 366 });
  check('aviso padrao de 366: 422', failed4(r, 422, 'VAL-CONFIG'), r.json);
  r = await call('PATCH', '/settings', { notice_days_default: 'trinta' });
  check('aviso padrao em texto: 422', failed4(r, 422, 'VAL-CONFIG'), r.json);
  r = await call('PATCH', '/settings', { reminder_days: [1, 2, 3, 4, 5, 6, 7] });
  check('mais de 6 lembretes: 422', failed4(r, 422, 'VAL-CONFIG'), r.json);
  r = await call('PATCH', '/settings', { reminder_days: [30, 'x'] });
  check('lembrete que nao e numero: 422', failed4(r, 422, 'VAL-CONFIG'), r.json);
  r = await call('PATCH', '/settings', { late_fee_bps: -1 });
  check('multa negativa: 422', failed4(r, 422, 'VAL-CONFIG'), r.json);
  r = await call('PATCH', '/settings', { keep_existing_default: 'sim' });
  check('ligado/desligado em texto: 422', failed4(r, 422, 'VAL-CONFIG'), r.json);
  r = await call('PATCH', '/settings', { parametro_que_nao_existe: 1 });
  check('parametro que nao existe: 422', failed4(r, 422, 'VAL-CONFIG'), r.json);
  r = await call('PATCH', '/settings', {});
  check('PATCH vazio: 422', failed4(r, 422, 'VAL-CONFIG'), r.json);
  r = await call('PATCH', '/settings', { late_fee_bps: 300, reminder_days: [60, 30, 7] });
  check('mudar a multa (3%) e os lembretes (60, 30, 7)', ok(r) && byKey(r.json.data, 'late_fee_bps').value === 300 && JSON.stringify(byKey(r.json.data, 'reminder_days').value) === '[60,30,7]', r.json);
  r = await call('POST', '/simulacoes/atraso', { amount_cents: 10000, due_date: '2026-12-01', paid_date: '2026-12-11' });
  check('a simulacao de atraso ja usa a multa nova: 3,00 + juros 0,33 = R$ 103,33', ok(r) && r.json.data.fee_cents === 300 && r.json.data.interest_cents === 33 && r.json.data.total_cents === 10333, r.json);
  r = await call('PATCH', '/settings', { ...restoreBody(['late_fee_bps', 'reminder_days']) });
  check('restaurar os dois parametros (o que estava antes)', ok(r) && byKey(r.json.data, 'late_fee_bps').value === byKey(settings0, 'late_fee_bps').value && JSON.stringify(byKey(r.json.data, 'reminder_days').value) === JSON.stringify(byKey(settings0, 'reminder_days').value), r.json);
  r = await call('PATCH', '/settings', { keep_existing_default: true });
  check('"manter quem ja assina" como padrao', ok(r) && byKey(r.json.data, 'keep_existing_default').value === true, r.json);
  // a politica padrao da publicacao vem dai: prova com o rascunho de um plano novo
  const D = `bt-${RUN}-dflt`;
  await call('POST', '/plans', { code: D, name: 'Politica padrao' });
  await call('PATCH', `/plans/${D}/draft`, { prices: { monthly: 1000 }, resources: [{ key: 'max_users', value: 1 }, { key: 'max_guests_client', value: 0 }, { key: 'max_guests_builder', value: 0 }, { key: 'storage_gb', value: 1 }] });
  r = await call('POST', `/plans/${D}/draft/publish`, {});
  check('sem "policy" no corpo, a publicacao usa o padrao dos parametros (keep_existing)', ok(r) && r.json.data.policy === 'keep_existing', r.json);
  await call('PATCH', '/settings', restoreBody(['keep_existing_default']));

  // =====================================================================================================================
  section('dados da empresa');
  r = await call('GET', '/company');
  const company0 = ok(r) ? r.json.data : null;
  check('GET /company: campos, lista do que falta e se esta completo', company0 && Array.isArray(company0.missing) && typeof company0.complete === 'boolean', r.json);
  const CAMPOS = ['legal_name', 'trade_name', 'cnpj', 'email_contact', 'email_support', 'email_privacy', 'dpo_name', 'phone', 'address_street', 'address_city', 'address_state', 'address_zip'];
  const so = (o) => Object.fromEntries(CAMPOS.map((k) => [k, o[k] === undefined ? '' : o[k]]));
  r = await call('PUT', '/company', { cnpj: '11.111.111/1111-11' });
  check('CNPJ com todos os digitos iguais: 422 VAL-COMPANY', failed4(r, 422, 'VAL-COMPANY'), r.json);
  r = await call('PUT', '/company', { cnpj: '11.222.333/0001-82' });
  check('CNPJ com digito verificador errado: 422', failed4(r, 422, 'VAL-COMPANY'), r.json);
  r = await call('PUT', '/company', { email_contact: 'isto-nao-e-email' });
  check('e-mail invalido: 422', failed4(r, 422, 'VAL-COMPANY'), r.json);
  r = await call('PUT', '/company', { address_state: 'Sao Paulo' });
  check('estado que nao e a sigla (UF): 422', failed4(r, 422, 'VAL-COMPANY'), r.json);
  r = await call('PUT', '/company', { legal_name: 'x'.repeat(300) });
  check('nome longo demais: 422', failed4(r, 422, 'VAL-COMPANY'), r.json);
  r = await call('PUT', '/company', { campo_que_nao_existe: 'x' });
  check('campo que nao existe: 422', failed4(r, 422, 'VAL-COMPANY'), r.json);
  r = await call('PUT', '/company', {
    legal_name: 'Empresa de Teste Ltda', trade_name: 'Teste', cnpj: '11222333000181', email_contact: 'contato@example.test', email_support: 'suporte@example.test',
    email_privacy: 'privacidade@example.test', dpo_name: 'Pessoa Encarregada', phone: '(11) 4000-0000', address_street: 'Rua de Teste, 100', address_city: 'Sao Paulo', address_state: 'SP', address_zip: '01001-000'
  });
  check('empresa completa: o CNPJ e guardado formatado e nada falta', ok(r) && r.json.data.cnpj === '11.222.333/0001-81' && r.json.data.complete === true && r.json.data.missing.length === 0, r.json);
  r = await call('PUT', '/company', { phone: '' });
  check('limpar um campo (vazio): volta a faltar so ele (o telefone nao e obrigatorio)', ok(r) && r.json.data.phone === '' && r.json.data.legal_name === 'Empresa de Teste Ltda', r.json);
  r = await call('PUT', '/company', so(company0));
  check('restaurar os dados de antes', ok(r) && r.json.data.legal_name === company0.legal_name && r.json.data.cnpj === company0.cnpj, r.json);

  // =====================================================================================================================
  section('simulacoes das contas');
  r = await call('POST', '/simulacoes/proporcional', { difference_cents: 6000, days_remaining: 15, cycle_days: 30 });
  check('proporcional: diferenca de R$ 60,00 com 15 dias de 30 = R$ 30,00', ok(r) && r.json.data.prorata_cents === 3000 && r.json.data.charged_cents === 3000 && r.json.data.direction === 'upgrade', r.json);
  r = await call('POST', '/simulacoes/proporcional', { difference_cents: 1001, days_remaining: 1, cycle_days: 2 });
  check('proporcional arredonda meio centavo para cima (500,5 -> 501)', ok(r) && r.json.data.prorata_cents === 501, r.json);
  r = await call('POST', '/simulacoes/proporcional', { old_price_cents: 6000, new_price_cents: 12000, cycle_start: '2026-06-01', cycle_end: '2026-07-01', change_date: '2026-06-16' });
  check('proporcional por datas (de 1/6 a 1/7, mudando em 16/6): R$ 30,00', ok(r) && r.json.data.prorata_cents === 3000 && r.json.data.days_remaining === 15 && r.json.data.cycle_days === 30, r.json);
  r = await call('POST', '/simulacoes/proporcional', { difference_cents: 6000, days_remaining: 15 });
  check('proporcional sem o ciclo: 422', failed4(r, 422, 'VAL-SIM'), r.json);
  r = await call('POST', '/simulacoes/atraso', { amount_cents: 10000, due_date: '2026-12-01', paid_date: '2026-12-11' });
  check('atraso: R$ 100,00 pagos com 10 dias = multa 2,00 + juros 0,33 = R$ 102,33', ok(r) && r.json.data.days_late === 10 && r.json.data.fee_cents === 200 && r.json.data.interest_cents === 33 && r.json.data.total_cents === 10233, r.json);
  r = await call('POST', '/simulacoes/atraso', { amount_cents: 10000, due_date: '2026-12-01', paid_date: '2026-12-01' });
  check('pago no dia: sem multa nem juros', ok(r) && r.json.data.days_late === 0 && r.json.data.total_cents === 10000, r.json);
  r = await call('POST', '/simulacoes/atraso', { amount_cents: 10000, due_date: '2026-12-10', paid_date: '2026-12-01' });
  check('pago adiantado: sem multa nem juros', ok(r) && r.json.data.total_cents === 10000, r.json);
  r = await call('POST', '/simulacoes/atraso', { amount_cents: 10000, due_date: '2026-02-30', paid_date: '2026-03-01' });
  check('data que nao existe: 422 VAL-SIM', failed4(r, 422, 'VAL-SIM'), r.json);
  r = await call('POST', '/simulacoes/devolucao-anual', { total_cents: 120000, start_date: '2026-01-10', cancel_date: '2026-04-20' });
  check('devolucao do anual: R$ 1.200,00 cancelado no 4o mes = saldo 800 - multa 160 = devolve R$ 640,00', ok(r) && r.json.data.months_started === 4 && r.json.data.balance_cents === 80000 && r.json.data.fee_cents === 16000 && r.json.data.refund_cents === 64000, r.json);
  r = await call('POST', '/simulacoes/devolucao-anual', { total_cents: 120000, start_date: '2026-01-10', cancel_date: '2026-01-15', first_purchase: true });
  check('primeira compra, dentro dos 7 dias: devolve tudo', ok(r) && r.json.data.full_refund === true && r.json.data.refund_cents === 120000, r.json);
  r = await call('POST', '/simulacoes/devolucao-anual', { total_cents: 120000, start_date: '2026-01-10', cancel_date: '2026-01-25', first_purchase: true });
  check('primeira compra, mas passou dos 7 dias: pela regra normal', ok(r) && r.json.data.full_refund === false && r.json.data.months_started === 1, r.json);
  r = await call('POST', '/simulacoes/devolucao-anual', { total_cents: 120000, start_date: '2026-01-10', cancel_date: '2027-01-09' });
  check('cancelar no ultimo dia do ano: ja contou os 12 meses, nada a devolver', ok(r) && r.json.data.months_started === 12 && r.json.data.refund_cents === 0, r.json);
  r = await call('POST', '/simulacoes/devolucao-anual', { total_cents: 120000, start_date: '2026-06-10', cancel_date: '2026-01-01' });
  check('cancelar antes de comecar: 422', failed4(r, 422, 'VAL-SIM'), r.json);
  const rj = (b) => call('POST', '/simulacoes/reajuste', b);
  r = await rj({ publication_date: '2026-03-01', subscription_start: '2026-01-10', cycle: 'monthly', notice_days: 30 });
  check('reajuste mensal: publicado em 1/3 com 30 dias, quem renova todo dia 10 muda em 10/04', ok(r) && r.json.data.effective_date === '2026-04-10' && r.json.data.earliest_date === '2026-03-31', r.json);
  r = await rj({ publication_date: '2026-03-01', subscription_start: '2025-04-20', cycle: 'annual', notice_days: 30 });
  check('anual com 30 dias de aviso: ainda cabe a renovacao de 20/04', ok(r) && r.json.data.effective_date === '2026-04-20', r.json);
  r = await rj({ publication_date: '2026-03-01', subscription_start: '2025-04-20', cycle: 'annual', notice_days: 90 });
  check('anual com 90 dias de aviso: nao cabe, so na renovacao de 20/04 do ano seguinte', ok(r) && r.json.data.effective_date === '2027-04-20', r.json);
  r = await rj({ publication_date: '2026-02-01', subscription_start: '2026-01-31', cycle: 'monthly', notice_days: 30 });
  check('assinatura do dia 31 em fevereiro: renova no ultimo dia do mes (28/02), e a data efetiva e 31/03', ok(r) && r.json.data.effective_date === '2026-03-31', r.json);
  r = await rj({ publication_date: '2027-03-01', subscription_start: '2024-02-29', cycle: 'annual', notice_days: 30 });
  check('assinatura de 29/02 (bissexto): renova em 28/02 nos anos comuns e 29/02 no bissexto -> 29/02/2028', ok(r) && r.json.data.effective_date === '2028-02-29', r.json);
  r = await rj({ publication_date: '2026-03-01', subscription_start: '2026-01-10', cycle: 'monthly', notice_days: 30, reminder_days: [30, 7, 60] });
  const rem = ok(r) ? r.json.data.reminders : [];
  check('lembretes: 30 dias antes (11/03) e 7 (03/04) valem; 60 dias antes (09/02) ja passou da publicacao e e pulado',
    rem.length === 3 && rem.find((x) => x.days_before === 30).date === '2026-03-11' && rem.find((x) => x.days_before === 7).date === '2026-04-03' && rem.find((x) => x.days_before === 60).skipped === true && rem.find((x) => x.days_before === 7).skipped === false, rem);
  r = await rj({ publication_date: '2026-03-01', subscription_start: '2026-01-10', cycle: 'semanal', notice_days: 30 });
  check('ciclo que nao existe: 422', failed4(r, 422, 'VAL-SIM'), r.json);
  r = await rj({ publication_date: '2026-03-01', subscription_start: '2026-01-10', cycle: 'monthly', notice_days: 30, reminder_days: [0] });
  check('lembrete de 0 dia: 422', failed4(r, 422, 'VAL-SIM'), r.json);

  // =====================================================================================================================
  section('trilha de auditoria');
  r = await call('GET', '/audit?limit=500');   // (o padrao e uma pagina curta; a bateria ja gravou muita coisa)
  const audit = ok(r) ? r.json.data : [];
  const has = (action, entityId) => audit.some((a) => a.action === action && (entityId === undefined || a.entity_id === entityId) && a.username === USER.toLowerCase());
  check('entradas de login, troca de senha e logout', has('login') && has('password_changed') && has('logout'), audit.map((a) => a.action));
  r = await call('GET', '/audit?limit=500');
  const audit2 = ok(r) ? r.json.data : [];
  const has2 = (action, entityId) => audit2.some((a) => a.action === action && (entityId === undefined || a.entity_id === entityId));
  check('criar plano, rascunho, publicar, parametros, empresa e parcelamento ficaram registrados com quem fez', has2('plan.create', L) && has2('draft.update', L) && has2('plan.publish', L) && has2('draft.delete', L) && has2('plan.targets', K) && has2('settings.update') && has2('company.update') && has2('installments.create'), [...new Set(audit2.map((a) => a.action))]);
  check('os SKUs do Bling (criar, mudar, tirar) ficam no historico; o que nao mudou nao entra', audit2.some((a) => a.action === 'plan.create' && a.entity_id === S1 && a.detail.bling_skus && a.detail.bling_skus.monthly === SKU1 && a.detail.bling_skus.annual === SKU1A) && audit2.some((a) => a.action === 'plan.update' && a.entity_id === S2 && a.detail.bling_skus && a.detail.bling_skus.monthly === SKU2 && !('annual' in a.detail.bling_skus)) && audit2.some((a) => a.action === 'plan.update' && a.entity_id === S2 && a.detail.bling_skus && 'monthly' in a.detail.bling_skus && a.detail.bling_skus.monthly === null) && !audit2.some((a) => a.action === 'plan.update' && a.entity_id === S2 && a.detail && Object.keys(a.detail).length === 0), audit2.filter((a) => a.entity_id === S2).map((a) => [a.action, a.detail]));
  check('o registro da publicacao guarda a politica e o aviso (45 dias, manter quem assina)', audit2.some((a) => a.action === 'plan.publish' && a.entity_id === L && a.detail.policy === 'keep_existing' && a.detail.notice_days === 45), audit2.find((a) => a.action === 'plan.publish' && a.entity_id === L));
  check('o registro de falha de login nao guarda o que foi digitado como usuario (so "unknown")', audit2.some((a) => a.action === 'login_failed') && !audit2.some((a) => a.detail && JSON.stringify(a.detail).includes('ninguem-' + RUN)) && !audit2.some((a) => a.username === 'ninguem-' + RUN));
  check('nenhuma senha (a original nem a temporaria) aparece na trilha', !JSON.stringify(audit2).includes(PASS) && !JSON.stringify(audit2).includes(NOVA));
  check('a ordem e a mais recente primeiro', audit2.length > 1 && audit2.every((a, i) => i === 0 || audit2[i - 1].id > a.id), audit2.slice(0, 3).map((a) => a.id));
  // periodo: dias inteiros no horario de Brasilia (UTC-3), os dois incluidos
  const dia = (n = 0) => new Date(Date.now() - 3 * 3600000 + n * 86400000).toISOString().slice(0, 10);
  const noDia = (a) => new Date(new Date(a.at).getTime() - 3 * 3600000).toISOString().slice(0, 10);
  r = await call('GET', `/audit?limit=200&from=${dia(-1)}&to=${dia()}`);
  check('periodo que inclui hoje: traz os registros', ok(r) && r.json.data.length > 0 && r.json.data.every((a) => noDia(a) >= dia(-1) && noDia(a) <= dia()), r.status);
  check('so a data final de ontem, ou so a inicial de amanha: nada de hoje', (await call('GET', '/audit?to=' + dia(-1))).json.data.length === 0 && (await call('GET', '/audit?from=' + dia(1))).json.data.length === 0);
  r = await call('GET', `/audit?limit=200&from=${dia(-1)}&action=plan.create`);
  check('o periodo soma com os outros filtros', ok(r) && r.json.data.length > 0 && r.json.data.every((a) => a.action === 'plan.create'));
  for (const q of ['from=31/12/2026', 'to=2026-02-30', 'from=x', `from=${dia()}&to=${dia(-1)}`]) { r = await call('GET', '/audit?' + q); check('periodo invalido: 422 (' + q.slice(0, 20) + ')', r.status === 422 && r.json.code === 'VAL-PERIOD', r.json); }
  if (process.env.SEM_BANCO !== '1') {
    // as duas pontas do dia, em Brasilia: 00:00 e 23:59:59 de 10/03/2020
    psql("insert into admin_audit (at, username, action, entity, entity_id, ip, detail) values ('2020-03-10 03:00:00+00', 'p', 'borda.inicio', '', '', '', '{}'), ('2020-03-11 02:59:59+00', 'p', 'borda.fim', '', '', '', '{}'), ('2020-03-10 02:59:59+00', 'p', 'borda.antes', '', '', '', '{}'), ('2020-03-11 03:00:00+00', 'p', 'borda.depois', '', '', '', '{}')");
    r = await call('GET', '/audit?from=2020-03-10&to=2020-03-10');
    check('um dia so: da meia-noite a 23:59:59 de Brasilia', ok(r) && r.json.data.map((a) => a.action).sort().join() === 'borda.fim,borda.inicio', r.json);
  }
  r = await call('GET', '/audit?limit=0');
  check('limit invalido nao quebra (200 ou 400, nunca 500)', r.status === 200 || r.status === 400, r.status);

  // =====================================================================================================================
  section('o banco por baixo: o que a API nao deixa fazer, o banco tambem nao (provas direto no Postgres)');
  if (process.env.SEM_BANCO === '1') {
    console.log('  (puladas: SEM_BANCO=1)');
  } else {
    const probe = psql('select 1');
    if (!probe.ok) {
      console.log('  (puladas: nao consegui falar com o container ' + PG + ': ' + probe.err.split('\n')[0] + ')');
    } else {
      const guard = (name, query, hint) => { const x = psql(query); check(name, !x.ok && x.err.includes(hint), x.ok ? 'o banco aceitou!' : x.err.split('\n').slice(0, 3).join(' | ')); };
      const pubL = `(select v.id from plan_versions v join plans p on p.id = v.plan_id where p.code = '${L}' and v.status = 'published')`;
      const retL = `(select v.id from plan_versions v join plans p on p.id = v.plan_id where p.code = '${L}' and v.status = 'retired' and v.number = 1)`;
      guard('versao publicada: mudar o texto e recusado (versao_imutavel)', `update plan_versions set note = 'x' where id = ${pubL}`, 'versao_imutavel');
      guard('versao publicada: apagar e recusado', `delete from plan_versions where id = ${pubL}`, 'versao_imutavel');
      guard('versao retirada tambem e imutavel', `update plan_versions set note = 'x' where id = ${retL}`, 'versao_imutavel');
      guard('os recursos de uma versao publicada nao mudam', `update plan_version_resources set enabled = true where version_id = ${pubL} and enabled is not null`, 'versao_imutavel');
      guard('os recursos de uma versao publicada nao se apagam', `delete from plan_version_resources where version_id = ${pubL}`, 'versao_imutavel');
      guard('os precos de uma versao publicada nao mudam', `update plan_version_prices set amount_cents = 1 where version_id = ${pubL}`, 'versao_imutavel');
      guard('os precos de uma versao retirada nao mudam', `update plan_version_prices set amount_cents = 1 where version_id = ${retL}`, 'versao_imutavel');
      guard('a versao publicada nao volta a ser rascunho (versao_transicao)', `update plan_versions set status = 'draft' where id = ${pubL}`, 'versao_');
      guard('uma publicacao nao se altera', `update publications set note = 'x' where version_id = ${pubL}`, 'versao_imutavel');
      guard('uma publicacao nao se apaga', `delete from publications where version_id = ${pubL}`, 'versao_imutavel');
      guard('a auditoria so recebe registros novos (nao muda)', `update admin_audit set ip = 'x' where id = (select max(id) from admin_audit)`, 'auditoria_imutavel');
      guard('a auditoria so recebe registros novos (nao apaga)', `delete from admin_audit where id = (select max(id) from admin_audit)`, 'auditoria_imutavel');
      guard('o tipo do plano nao muda (plano_codigo_fixo)', `update plans set kind = 'pack' where code = '${L}'`, 'plano_codigo_fixo');
      guard('o codigo do plano nao muda', `update plans set code = '${L}-x' where code = '${L}'`, 'plano_codigo_fixo');
      guard('so pacote tem destino (destino_so_pacote)', `insert into plan_pack_targets (pack_id, plan_id) select a.id, b.id from plans a, plans b where a.code = '${L}' and b.code = '${H}'`, 'destino_so_pacote');
      guard('o destino de um pacote e um plano (destino_so_plano)', `insert into plan_pack_targets (pack_id, plan_id) select a.id, b.id from plans a, plans b where a.code = '${K}' and b.code = '${K}'`, 'destino_so_plano');
      await call('POST', `/plans/${H}/draft`, {});   // precisa de um rascunho para a prova abaixo
      guard('funcao nao leva numero (recurso_invalido)', `insert into plan_version_resources (version_id, resource_key, enabled, limit_value) select v.id, 'time_tracking', true, 5 from plan_versions v join plans p on p.id = v.plan_id where p.code = '${H}' and v.status = 'draft'`, 'recurso_invalido');
      guard('limite nao liga nem desliga (recurso_invalido)', `insert into plan_version_resources (version_id, resource_key, enabled, limit_value) select v.id, 'max_users', true, null from plan_versions v join plans p on p.id = v.plan_id where p.code = '${H}' and v.status = 'draft'`, 'recurso_invalido');
      await call('DELETE', `/plans/${H}/draft`);
      let x = psql(`select count(*) from plan_versions v join plans p on p.id = v.plan_id where p.code = '${L}' and v.status = 'published'`);
      check('so ha uma versao publicada por plano', x.ok && x.out === '1', x);
      x = psql(`insert into plan_versions (plan_id, number, status, note, created_by) select id, 90, 'draft', '', 'x' from plans where code = '${L}'`);
      x = psql(`insert into plan_versions (plan_id, number, status, note, created_by) select id, 91, 'draft', '', 'x' from plans where code = '${L}'`);
      check('so ha um rascunho por plano (o segundo e recusado)', !x.ok, x);
      psql(`delete from plan_versions where status = 'draft' and number = 90 and plan_id = (select id from plans where code = '${L}')`);
      x = psql(`select count(*) from plan_versions v join plans p on p.id = v.plan_id where p.code = '${L}' and v.status = 'draft'`);
      check('(limpeza: o rascunho de prova saiu)', x.ok && x.out === '0', x);
      x = psql(`select count(*) from plans where is_trial_plan`);
      check('so um plano e o do teste gratis (o indice unico segura)', x.ok && x.out === '1', x);
      x = psql(`update plans set is_trial_plan = true where code = '${L}'`);
      check('...e marcar um segundo direto no banco e recusado', !x.ok, x);
      guard('SKU do Bling com espaco na ponta e recusado pelo banco', `update plan_bling_skus set sku = ' X' where plan_id = (select id from plans where code = '${S1}') and cycle = 'monthly'`, 'plan_bling_skus_sku_chk');
      guard('SKU do Bling com caractere fora da regra e recusado pelo banco', `update plan_bling_skus set sku = 'A#B' where plan_id = (select id from plans where code = '${S1}') and cycle = 'monthly'`, 'plan_bling_skus_sku_chk');
      guard('SKU do Bling vazio ("") nao vale (o "sem SKU" e nao ter a linha)', `update plan_bling_skus set sku = '' where plan_id = (select id from plans where code = '${S1}') and cycle = 'monthly'`, 'plan_bling_skus_sku_chk');
      guard('o SKU do Bling nao se repete nem trocando a caixa (o indice unico segura)', `update plan_bling_skus set sku = '${SKU2.toLowerCase()}' where plan_id = (select id from plans where code = '${S1}') and cycle = 'monthly'`, 'plan_bling_skus_sku_key');
      guard('o ciclo do SKU so pode ser mensal ou anual', `insert into plan_bling_skus (plan_id, cycle, sku) select id, 'weekly', 'SIM-X-${U}' from plans where code = '${L}'`, 'plan_bling_skus_cycle_check');
      // o SKU e interno: mudar so ele nao gera evento para o Tramo; mudar o nome (controle) gera
      const evts = () => psql(`select count(*) from license_outbox where event_type = 'catalog.published'`).out;
      const antes = evts();
      r = await call('PATCH', `/plans/${L}`, { bling_skus: { monthly: `SIM-BT-${RUN.toUpperCase()}-LOW` } });
      check('mudar so o SKU do Bling nao enfileira catalogo para o Tramo', ok(r) && evts() === antes, [antes, evts()]);
      r = await call('PATCH', `/plans/${L}`, { name: 'Teste Baixo (controle)' });
      check('(controle) mudar o nome enfileira, entao a conferencia acima nao e vazia', ok(r) && Number(evts()) === Number(antes) + 1, [antes, evts()]);
      await call('PATCH', `/plans/${L}`, { name: 'Teste Baixo', bling_skus: { monthly: null } });
      x = psql(`select count(*) from license_outbox where payload::text ilike '%sku%'`);
      check('nenhum evento enviado ao Tramo leva o SKU do Bling', x.ok && x.out === '0', x);
    }
  }

  // =====================================================================================================================
  section('limite de tentativas no login');
  const fx = 'bt-trava-' + RUN;
  let last = null, got429At = 0;
  for (let i = 1; i <= 8; i++) {
    last = await raw('POST', V1 + '/auth/login', { body: { username: fx, password: 'Errada#Qz9-' + i }, ip: '203.0.113.' + (50 + (ipSeq % 100)) });
    if (last.status === 429 && !got429At) got429At = i;
  }
  check('o mesmo IP: da 6a tentativa em diante, 429 THROTTLED', got429At === 6, got429At);
  check('o 429 diz em quantos segundos tentar de novo (corpo e cabecalho Retry-After)', last.status === 429 && last.json.code === 'THROTTLED' && Number(last.headers.get('retry-after')) > 0 && Number(last.headers.get('retry-after')) <= 300, { c: last.json && last.json.code, ra: last.headers.get('retry-after') });
  r = await raw('POST', V1 + '/auth/login', { body: { username: USER, password: PASS }, ip: last.status === 429 ? '203.0.113.' + (50 + (ipSeq % 100)) : nextIp() });
  check('o bloqueio do IP vale ate para a senha certa (quem erra muito espera)', r.status === 429, r.status);
  // entrada certa nao conta no limite do computador (IP); os erros anteriores continuam contando
  const ipc = '192.0.2.' + (50 + (ipSeq % 100));
  const errada = async (i) => (await raw('POST', V1 + '/auth/login', { body: { username: 'bt-ip' + i + '-' + RUN, password: 'Errada#Qz9-' + i }, ip: ipc })).status;
  const erradas = [], certas = [];
  for (let i = 1; i <= 4; i++) erradas.push(await errada(i));
  for (let i = 1; i <= 6; i++) certas.push((await raw('POST', V1 + '/auth/login', { body: { username: USER, password: PASS }, ip: ipc })).status);
  erradas.push(await errada(5), await errada(6));
  check('6 entradas certas no meio nao contam: o bloqueio so vem depois de 5 senhas erradas', certas.every((s) => s === 200) && erradas.join() === '401,401,401,401,401,429', { erradas, certas });
  const fx2 = 'bt-trava2-' + RUN;
  let got429User = 0;
  for (let i = 1; i <= 7; i++) {
    const x = await raw('POST', V1 + '/auth/login', { body: { username: fx2, password: 'Errada#Qz9-' + i }, ip: nextIp() });
    if (x.status === 429 && !got429User) got429User = i;
  }
  check('o mesmo usuario por IPs diferentes: da 6a tentativa em diante, 429 (limite por usuario)', got429User === 6, got429User);
  r = await login();
  check('o usuario de verdade nao foi afetado pelo bloqueio dos outros', ok(r), r.json);
  TOKEN = ok(r) ? r.json.data.token : TOKEN;

  // =====================================================================================================================
  section('documentacao Swagger');
  r = await raw('GET', '/admin-api/swagger.json');
  const sw = r.json;
  check('swagger.json: 200, Swagger 2.0, titulo e versao', r.status === 200 && sw && sw.swagger === '2.0' && sw.info.title === 'Tramo Admin API' && !!sw.info.version, r.status);
  const esperadas = ['GET /admin-api/health', 'POST /admin-api/v1/auth/login', 'POST /admin-api/v1/auth/logout', 'GET /admin-api/v1/auth/me', 'POST /admin-api/v1/auth/password',
    'GET /admin-api/v1/resources', 'PATCH /admin-api/v1/resources/{key}', 'GET /admin-api/v1/plans', 'POST /admin-api/v1/plans', 'GET /admin-api/v1/plans/{code}', 'PATCH /admin-api/v1/plans/{code}', 'PUT /admin-api/v1/plans/{code}/targets',
    'GET /admin-api/v1/plans/{code}/versions', 'GET /admin-api/v1/plans/{code}/versions/{number}', 'GET /admin-api/v1/plans/{code}/draft', 'POST /admin-api/v1/plans/{code}/draft',
    'PATCH /admin-api/v1/plans/{code}/draft', 'DELETE /admin-api/v1/plans/{code}/draft', 'GET /admin-api/v1/plans/{code}/draft/impact', 'POST /admin-api/v1/plans/{code}/draft/publish',
    'GET /admin-api/v1/publications', 'GET /admin-api/v1/installment-rules', 'POST /admin-api/v1/installment-rules', 'GET /admin-api/v1/settings', 'PATCH /admin-api/v1/settings',
    'GET /admin-api/v1/company', 'PUT /admin-api/v1/company', 'GET /admin-api/v1/audit',
    'POST /admin-api/v1/simulacoes/parcelas', 'POST /admin-api/v1/simulacoes/proporcional', 'POST /admin-api/v1/simulacoes/atraso', 'POST /admin-api/v1/simulacoes/devolucao-anual', 'POST /admin-api/v1/simulacoes/reajuste'];
  const faltam = esperadas.filter((e) => { const [m, p] = e.split(' '); return !(sw && sw.paths && sw.paths[p] && sw.paths[p][m.toLowerCase()]); });
  check(`as ${esperadas.length} rotas estao documentadas`, faltam.length === 0, faltam);
  const todas = sw ? Object.values(sw.paths).flatMap((p) => Object.values(p)) : [];
  check('toda rota tem resumo e grupo (tag)', todas.length >= esperadas.length && todas.every((o) => (o.summary || o.description) && o.tags && o.tags.length), todas.filter((o) => !(o.summary || o.description) || !o.tags).length);
  check('o esquema de seguranca e o cabecalho Authorization', sw && sw.securityDefinitions && Object.values(sw.securityDefinitions).some((d) => d.in === 'header' && d.name === 'Authorization'), sw && sw.securityDefinitions);
  check('os corpos dos pedidos estao descritos (login, plano, rascunho, publicacao, empresa...)', sw && ['LoginBody', 'CreatePlanBody', 'DraftPatchBody', 'PublishBody', 'CompanyBody', 'SettingsPatchBody', 'InstallmentRuleBody', 'SimReadjustBody'].every((d) => sw.definitions[d]), sw && Object.keys(sw.definitions));
  check('os acentos chegam inteiros na documentacao', JSON.stringify(sw).includes('Publicação') && JSON.stringify(sw).includes('Configurações'));
  r = await raw('GET', '/admin-api/swagger/');
  check('a pagina /admin-api/swagger/ abre (HTML) com a CSP propria do Swagger', r.status === 200 && /html/i.test(r.headers.get('content-type') || '') && /swagger/i.test(r.text) && /script-src/.test(r.headers.get('content-security-policy') || ''), { s: r.status, ct: r.headers.get('content-type') });
  r = await raw('GET', '/admin-api/swagger');
  check('/admin-api/swagger (sem a barra) leva para /admin-api/swagger/', r.status === 301 || r.status === 200, r.status);
  const js = (/<script[^>]+src="([^"]+)"/g);
  const page = (await raw('GET', '/admin-api/swagger/')).text;
  const srcs = [...page.matchAll(js)].map((m) => m[1]);
  let todosOk = srcs.length > 0;
  for (const s of srcs) { const u = s.startsWith('/') ? s : '/admin-api/swagger/' + s; const x = await raw('GET', u); if (x.status !== 200) { todosOk = false; console.log('     nao abriu: ' + u + ' -> ' + x.status); } }
  check('todos os scripts da pagina existem (nada vem de fora)', todosOk && srcs.every((s) => !/^https?:/.test(s)), srcs);
  check('a pagina nao tem script no meio do HTML (a CSP nao deixa)', !/<script(?![^>]*\bsrc=)[^>]*>[^<]/.test(page));

  // ---- fim --------------------------------------------------------------------------------------------------------
  console.log(`\n${failed === 0 ? 'TUDO OK' : 'COM FALHAS'}: ${passed} verificacoes ok, ${failed} com falha`);
  if (failed) { console.log('Falharam:'); failures.forEach((f) => console.log(' - ' + f)); process.exit(1); }
})().catch((e) => { console.error('\nERRO NA BATERIA:', e); process.exit(2); });
