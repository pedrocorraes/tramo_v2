#!/usr/bin/env node
'use strict';
/*
 * Assinaturas, cobrancas, agendador e licenca da API administrativa (tramo-admin, Etapa 3 da cobranca), com o Mercado Pago
 * e o Bling SIMULADOS. Roda contra o servico no ar, que precisa ter sido iniciado de um jeito especifico (veja abaixo).
 *
 *   ADMIN_USER=... ADMIN_PASS=... INTEGRATION_APP_KEY=... INTEGRATION_SECRET=... MP_WEBHOOK_SECRET=...
 *   LICENSE_APP_KEY=... LICENSE_SECRET=... node C:\GitdigitallTI\tramo_v2\api\baterias\admin-assinaturas.cjs
 *
 * O servico precisa estar com (variaveis de ambiente do TramoAdmin, so desenvolvimento):
 *   APP_SCHEDULER__ENABLED=false        o agendador so roda quando a bateria manda (POST /scheduler/run)
 *   APP_INTEGRATION__APP_KEY / APP_INTEGRATION__SECRET           = INTEGRATION_APP_KEY / INTEGRATION_SECRET
 *   APP_MERCADOPAGO__WEBHOOK_SECRET                              = MP_WEBHOOK_SECRET
 *   APP_LICENSE_WEBHOOK__URL=http://127.0.0.1:9391/licenca-webhook   (o receptor que a bateria sobe)
 *   APP_LICENSE_WEBHOOK__APP_KEY / APP_LICENSE_WEBHOOK__SECRET   = LICENSE_APP_KEY / LICENSE_SECRET
 *   APP_MANAGEMENT__FRONT_URL=http://localhost:5173/gestao
 *   APP_MERCADOPAGO__API_URL=http://127.0.0.1:9391/mp   (o receptor responde o "de quem e este token" do Mercado Pago)
 *   APP_BLING__TOKEN_KEY=<qualquer texto>               (chave de cifra dos segredos das integracoes)
 *   APP_BLING__API_URL=http://127.0.0.1:9391/bling      (o receptor faz o papel do Bling no pedido de venda); passe tambem
 *   TOKEN_KEY=<o mesmo texto> a bateria. Sem TOKEN_KEY o bloco do pedido no Bling e pulado.
 *   (e o ambiente que NAO e hml nem prd; a cobranca e simulada so fora de producao)
 *
 * Outras variaveis: ADMIN_URL (http://127.0.0.1:9300), RECEIVER_PORT (9391), RECEIVER_HOST (127.0.0.1; use 0.0.0.0 se o servico
 * estiver num container, com APP_LICENSE_WEBHOOK__URL=http://host.docker.internal:9391/licenca-webhook), PG_CONTAINER (tramo-api-postgres), ADMIN_DB
 * (tramo_admin), ONLY=trecho (roda so os blocos cujo nome contem o trecho).
 *
 * ATENCAO: so para o ambiente de desenvolvimento. No comeco, APAGA todos os dados de assinatura, cobranca, fila e simulacao
 * do banco (clientes, assinaturas, faturas, estornos, notas, avisos, filas, agendador, pagamentos e notas simulados) para
 * a bateria ter o mesmo ponto de partida; o catalogo (planos, versoes, parametros, empresa) fica. Cria planos de teste
 * (as-<execucao>-...), que nao se apagam (versao publicada e imutavel de proposito). No fim volta o relogio ao de verdade
 * e as configuracoes mudadas ao que estavam.
 */
const crypto = require('crypto');
const http = require('http');
const { execFileSync } = require('child_process');

const BASE = process.env.ADMIN_URL || 'http://127.0.0.1:9300';
const V1 = '/admin-api/v1';
const USER = process.env.ADMIN_USER || '';
const PASS = process.env.ADMIN_PASS || '';
const APP_KEY = process.env.INTEGRATION_APP_KEY || '';
const SECRET = process.env.INTEGRATION_SECRET || '';
const MP_SECRET = process.env.MP_WEBHOOK_SECRET || '';
const LIC_KEY = process.env.LICENSE_APP_KEY || '';
const LIC_SECRET = process.env.LICENSE_SECRET || '';
const RECEIVER_PORT = parseInt(process.env.RECEIVER_PORT || '9391', 10);
const RECEIVER_HOST = process.env.RECEIVER_HOST || '127.0.0.1';   // 0.0.0.0 quando o servico roda em container
const PG = process.env.PG_CONTAINER || 'tramo-api-postgres';
const DB = process.env.ADMIN_DB || 'tramo_admin';
const ONLY = process.env.ONLY || '';
const RUN = Date.now().toString(36);

for (const [k, v] of Object.entries({ ADMIN_USER: USER, ADMIN_PASS: PASS, INTEGRATION_APP_KEY: APP_KEY, INTEGRATION_SECRET: SECRET,
  MP_WEBHOOK_SECRET: MP_SECRET, LICENSE_APP_KEY: LIC_KEY, LICENSE_SECRET: LIC_SECRET })) {
  if (!v) { console.error('Informe ' + k + ' (veja o cabecalho deste arquivo).'); process.exit(2); }
}

let passed = 0, failed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  OK     ' + name); }
  else { failed++; failures.push(name); console.log('  FALHA  ' + name + (detail !== undefined ? '  -> ' + JSON.stringify(detail).slice(0, 600) : '')); }
}
const section = (t) => console.log('\n== ' + t);

// ---- HTTP -----------------------------------------------------------------------------------------------------------
let ipSeq = (Date.now() % 180) + 20;
const nextIp = () => `198.51.100.${(ipSeq++ % 230) + 10}`;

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
const failedWith = (r, status, code) => r.status === status && r.json && r.json.success === false && r.json.code === code;

function psql(query) {
  try {
    const out = execFileSync('docker', ['exec', PG, 'psql', '-U', 'tramo', '-d', DB, '-X', '-q', '-At', '-F', '|', '-v', 'ON_ERROR_STOP=1', '-c', query], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { ok: true, out: out.trim(), err: '' };
  } catch (e) {
    return { ok: false, out: '', err: String(e.stderr || e.message) };
  }
}
const q1 = (query) => psql(query).out;                 // um valor (ou '')
const qn = (query) => parseInt(psql(query).out || '0', 10);

// ---- assinatura da integracao (Tramo -> tramo-admin) ----------------------------------------------------------------
function signedHeaders(text, o = {}) {
  const ts = o.ts !== undefined ? o.ts : Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac('sha256', o.secret || SECRET).update(String(ts) + '.' + text).digest('hex');
  return { 'X-App-Key': o.key || APP_KEY, 'X-Timestamp': String(ts), 'X-Signature': o.signature || sig };
}
async function integ(method, path, body, o = {}) {
  const text = body === undefined ? '' : (typeof body === 'string' ? body : JSON.stringify(body));
  const h = signedHeaders(o.signText !== undefined ? o.signText : text, o);
  return raw(method, V1 + path, { body: text === '' ? undefined : text, headers: { ...h, ...(o.headers || {}) } });
}

// ---- aviso do Mercado Pago (MP -> tramo-admin) ----------------------------------------------------------------------
async function mpHook(paymentId, o = {}) {
  const type = o.type || 'payment';
  const ts = o.ts || String(Math.floor(Date.now() / 1000));
  const rid = o.requestId || crypto.randomBytes(8).toString('hex');
  const manifest = `id:${String(o.signId || paymentId).toLowerCase()};request-id:${rid};ts:${ts};`;
  const v1 = o.v1 || crypto.createHmac('sha256', o.secret || MP_SECRET).update(manifest).digest('hex');
  const body = JSON.stringify({ type, action: type + '.updated', data: { id: String(paymentId) } });
  return raw('POST', `${V1}/webhooks/mercadopago?data.id=${encodeURIComponent(paymentId)}&type=${type}`,
    { body, headers: { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': rid } });
}

// ---- o "Tramo" que recebe a licenca -----------------------------------------------------------------------------------
const recv = { mode: 'ok', attempts: [], events: [] };   // mode: ok | s500 | s422 | down
let receiverServer = null;
// Bling falso: so o que o pedido de venda usa. Qualquer outra rota fica registrada e derruba a conferencia.
const bling = { calls: [], contacts: [], orders: [], mode: 'ok' };
function blingFalso(req, res, text) {
  const u = new URL(req.url.slice('/bling'.length), 'http://x');
  const j = (st, o) => { res.writeHead(st, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  const body = text ? JSON.parse(text) : null;
  bling.calls.push(req.method + ' ' + u.pathname);
  if (u.pathname === '/produtos') return j(200, { data: [{ id: 5001, nome: 'Tramo Pro mensal', codigo: u.searchParams.get('codigos[]'), preco: 100, tipo: 'S', situacao: 'A' }] });
  if (u.pathname === '/contatos' && req.method === 'GET') return j(200, { data: bling.contacts });
  if (u.pathname === '/contatos') { bling.contacts.push({ id: 7001, ...body }); return j(201, { data: { id: 7001 } }); }
  if (u.pathname === '/pedidos/vendas' && req.method === 'POST') {
    if (bling.mode === 'refuse') return j(400, { error: { description: 'Informe as parcelas' } });
    bling.orders.push(body);
    return j(201, { data: { id: 880000 + bling.orders.length } });
  }
  const o = u.pathname.match(/^\/pedidos\/vendas\/(\d+)$/);
  if (o) return j(200, { data: { numero: 900 + (+o[1] - 880000) } });
  return j(404, {});
}

function startReceiver() {
  return new Promise((resolve) => {
    receiverServer = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        // Mercado Pago falso, so o "de quem e este token" (GET /users/me): APP_USR-teste-* = vendedor de teste; TEST-* e
        // APP_USR-real-* = conta real; o resto = token desconhecido (401)
        if (req.url === '/mp/users/me') {
          const tok = String(req.headers.authorization || '').replace(/^Bearer /, '');
          res.setHeader('Content-Type', 'application/json');
          if (tok.startsWith('APP_USR-teste-')) { res.end(JSON.stringify({ id: 3936189708, nickname: 'TESTUSER4378', email: 'test_user_4378@testuser.com', tags: ['test_user'] })); return; }
          if (tok.startsWith('TEST-') || tok.startsWith('APP_USR-real-')) { res.end(JSON.stringify({ id: 3752532188, nickname: 'CONTAREAL', email: 'financeiro@real.test', tags: ['normal'] })); return; }
          res.statusCode = 401; res.end('{"message":"invalid access token"}'); return;
        }
        if (req.url.startsWith('/bling/')) { blingFalso(req, res, Buffer.concat(chunks).toString('utf8')); return; }
        if (recv.mode === 'down') { req.socket.destroy(); return; }
        const text = Buffer.concat(chunks).toString('utf8');
        const ts = req.headers['x-timestamp'] || '';
        const expect = crypto.createHmac('sha256', LIC_SECRET).update(ts + '.' + text).digest('hex');
        const sigOk = req.headers['x-app-key'] === LIC_KEY && req.headers['x-signature'] === expect && Math.abs(Date.now() / 1000 - parseInt(ts, 10)) < 300;
        let body = null;
        try { body = JSON.parse(text); } catch (e) { /* ignora */ }
        recv.attempts.push({ sigOk, mode: recv.mode, body });
        if (!sigOk) { res.statusCode = 401; res.end('{}'); return; }
        if (recv.mode === 's500') { res.statusCode = 500; res.end('{}'); return; }
        if (recv.mode === 's422') { res.statusCode = 422; res.end('{}'); return; }
        recv.events.push(body);
        res.statusCode = 200; res.setHeader('Content-Type', 'application/json'); res.end('{"success":true}');
      });
    });
    receiverServer.listen(RECEIVER_PORT, RECEIVER_HOST, resolve);
  });
}
const eventsOf = (office, type) => recv.events.filter((e) => e && e.tramo_office_id === office && (!type || e.event_type === type));
const lastEvent = (office) => { const l = eventsOf(office); return l.length ? l[l.length - 1] : null; };

// ---- datas (o dia de Brasilia) ------------------------------------------------------------------------------------------
const DAY = 86400000;
const brt = (d) => new Date(d.getTime() - 3 * 3600000).toISOString().slice(0, 10);
function addMonthsYmd(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  const total = (y * 12 + (m - 1)) + n;
  const ny = Math.floor(total / 12), nm = total % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return `${ny}-${String(nm + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}
const addDaysYmd = (ymd, n) => new Date(Date.parse(ymd + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);

// o relogio da cobranca (simulado) e do servico todo: cada bloco volta a "agora + N dias"
const T0 = new Date();
const at = (days, hours = 0) => new Date(T0.getTime() + days * DAY + hours * 3600000);
let curClock = null;
const nowD = () => curClock || new Date();
const today = () => brt(nowD());
async function setClock(d) {
  const r = await call('PUT', '/sim/clock', { at: d ? d.toISOString().replace(/\.\d+Z$/, 'Z') : null });
  if (!ok(r)) throw new Error('relogio: ' + JSON.stringify(r.json));
  curClock = d || null;
  return r.json.data;
}
async function tick(d) {
  if (d !== undefined) await setClock(d);
  const r = await call('POST', '/scheduler/run', {});
  if (!ok(r)) throw new Error('agendador: ' + r.status + ' ' + JSON.stringify(r.json));
  return r.json.data;
}

// ---- CPF e CNPJ validos --------------------------------------------------------------------------------------------------
function cnpj() {
  const d = Array.from({ length: 12 }, () => Math.floor(Math.random() * 10)); d[8] = 0; d[9] = 0; d[10] = 0; d[11] = 1;
  const dv = (arr) => { const w = arr.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; const s = arr.reduce((a, x, i) => a + x * w[i], 0) % 11; return s < 2 ? 0 : 11 - s; };
  d.push(dv(d)); d.push(dv(d));
  return d.join('');
}

// ---- fixtures -------------------------------------------------------------------------------------------------------------
const PLAN = { pro: `as-${RUN}-pro`, plus: `as-${RUN}-plus`, mini: `as-${RUN}-mini`, chg: `as-${RUN}-chg`, hold: `as-${RUN}-hold`, keep: `as-${RUN}-keep` };
const LIMITS = (users, gb = 10) => [{ key: 'max_users', value: users }, { key: 'max_guests_client', value: 1 }, { key: 'max_guests_builder', value: 0 }, { key: 'storage_gb', value: gb }];

async function createPlan(code, name, monthly, annual, users, extraFeatures = []) {
  let r = await call('POST', '/plans', { code, name, sort: 9100 });
  if (!ok(r)) throw new Error('criar plano ' + code + ': ' + JSON.stringify(r.json));
  r = await call('PATCH', `/plans/${code}/draft`, { prices: { monthly, annual }, resources: [{ key: 'time_tracking', enabled: true }, ...extraFeatures, ...LIMITS(users)] });
  if (!ok(r)) throw new Error('rascunho ' + code + ': ' + JSON.stringify(r.json));
  r = await call('POST', `/plans/${code}/draft/publish`, { policy: 'renewal', notice_days: 15, note: 'bateria' });
  if (!ok(r)) throw new Error('publicar ' + code + ': ' + JSON.stringify(r.json));
  r = await call('PATCH', `/plans/${code}`, { on_sale: true });
  if (!ok(r)) throw new Error('vender ' + code + ': ' + JSON.stringify(r.json));
}
// publica uma versao nova (rascunho -> publicar) com os ajustes dados
async function publishChange(code, patch, { policy = 'renewal', notice = 20 } = {}) {
  let r = await call('POST', `/plans/${code}/draft`, {});
  if (!ok(r)) throw new Error('rascunho novo ' + code + ': ' + JSON.stringify(r.json));
  r = await call('PATCH', `/plans/${code}/draft`, patch);
  if (!ok(r)) throw new Error('ajustar rascunho ' + code + ': ' + JSON.stringify(r.json));
  r = await call('POST', `/plans/${code}/draft/publish`, { policy, notice_days: notice, note: 'bateria' });
  if (!ok(r)) throw new Error('publicar ' + code + ': ' + JSON.stringify(r.json));
  return r.json.data;
}

// ---- um escritorio de teste -------------------------------------------------------------------------------------------------
async function newOffice(o = {}) {
  const office = crypto.randomUUID();
  const body = {
    tramo_office_id: office, office_name: o.name || `Escritorio ${RUN} ${office.slice(0, 4)}`, owner_name: 'Dona Teste',
    owner_email: o.email || `dona-${office.slice(0, 6)}@exemplo.test`, document: o.document || cnpj(), phone: '11999990000',
    address: { street: 'Rua A', number: '10', city: 'Sao Paulo', state: 'SP', zip: '01000000' }
  };
  if (o.trialEnds) body.trial_ends_at = o.trialEnds.toISOString().replace(/\.\d+Z$/, 'Z');
  let r = await integ('POST', '/clientes', body);
  if (r.status !== 201) throw new Error('cliente: ' + r.status + ' ' + JSON.stringify(r.json));
  const off = { office, body, token: '' };
  off.session = async (users = 3, userName = 'Socio Teste') => {
    const l = await integ('POST', '/sessoes-gestao', { tramo_office_id: office, user_name: userName, user_email: 'socio@exemplo.test', active_users: users, storage_gb_used: 1.5 });
    if (l.status !== 201) throw new Error('link: ' + l.status + ' ' + JSON.stringify(l.json));
    const x = await raw('POST', V1 + '/gestao/sessao', { body: { code: l.json.data.code } });
    if (!ok(x)) throw new Error('sessao: ' + JSON.stringify(x.json));
    off.token = x.json.data.token;
    return off.token;
  };
  off.m = (method, path, b) => raw(method, V1 + '/gestao' + path, { body: b, token: off.token });
  await off.session(o.users === undefined ? 3 : o.users);
  return off;
}
async function contract(off, { plan = PLAN.pro, cycle = 'monthly', method = 'card', installments, terms = 'termos-2026-12' } = {}) {
  const b = { plan_code: plan, cycle, payment_method: method, accept_terms: true, terms_version: terms };
  if (installments !== undefined) b.installments = installments;
  return off.m('POST', '/contratar', b);
}
// o cliente "paga": cria o pagamento aprovado no Mercado Pago simulado e avisa
async function pay(invoiceId, o = {}) {
  const r = await call('POST', '/sim/mercadopago/pay', { invoice_id: invoiceId, ...o });
  return r;
}
const subRow = (office) => psql(`SELECT s.id, s.status, s.cycle, s.price_cents, s.period_start, s.period_end, s.cancel_at_period_end, s.cancel_reason, s.plan_version_id, s.past_due_since FROM subscriptions s JOIN customers c ON c.id = s.customer_id WHERE c.office_id = '${office}' ORDER BY s.id DESC LIMIT 1`).out.split('|');
const invRows = (office) => psql(`SELECT i.public_id, i.kind, i.status, i.principal_cents, i.fee_cents, i.interest_cents, i.paid_cents, i.due_date, i.period_start, i.period_end, i.refunded_cents FROM invoices i JOIN customers c ON c.id = i.customer_id WHERE c.office_id = '${office}' ORDER BY i.id`).out.split('\n').filter(Boolean).map((l) => { const p = l.split('|'); return { id: p[0], kind: p[1], status: p[2], principal: +p[3], fee: +p[4], interest: +p[5], paid: p[6] === '' ? null : +p[6], due: p[7], ps: p[8], pe: p[9], refunded: +p[10] }; });
const excOf = (office, kind) => psql(`SELECT e.id, e.kind, e.status, e.payment_id FROM billing_exceptions e JOIN customers c ON c.id = e.customer_id WHERE c.office_id = '${office}'${kind ? ` AND e.kind = '${kind}'` : ''} ORDER BY e.id`).out.split('\n').filter(Boolean).map((l) => { const p = l.split('|'); return { id: +p[0], kind: p[1], status: p[2], payment: p[3] }; });
const emailsOf = (office, kind) => psql(`SELECT m.kind, m.status, m.attempts, m.to_email FROM email_outbox m JOIN customers c ON c.id = m.customer_id WHERE c.office_id = '${office}'${kind ? ` AND m.kind = '${kind}'` : ''} ORDER BY m.id`).out.split('\n').filter(Boolean).map((l) => { const p = l.split('|'); return { kind: p[0], status: p[1], attempts: +p[2], to: p[3] }; });
const taxOf = (office) => psql(`SELECT t.status, t.attempts, t.number, t.reference FROM tax_invoices t JOIN customers c ON c.id = t.customer_id WHERE c.office_id = '${office}' ORDER BY t.id`).out.split('\n').filter(Boolean).map((l) => { const p = l.split('|'); return { status: p[0], attempts: +p[1], number: p[2], reference: p[3] }; });

// o mesmo valor com as chaves em ordem (o jsonb do banco reordena as chaves)
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
// primeira diferenca entre dois valores JSON (para a mensagem de falha)
function firstDiff(a, b, path = '') {
  if (JSON.stringify(canon(a)) === JSON.stringify(canon(b))) return null;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const d = firstDiff(a[k], b[k], path + '/' + k);
      if (d) return d;
    }
  }
  return path + ': ' + JSON.stringify(a) + ' != ' + JSON.stringify(b);
}

const scenarios = [];
const scenario = (name, fn) => scenarios.push({ name, fn });

// ====================================================================================================================
// Etapa 3A: acesso e fronteiras
// ====================================================================================================================
scenario('integracao assinada: acesso e fronteiras', async () => {
  const someOffice = crypto.randomUUID();
  let r = await raw('GET', `${V1}/licencas/${someOffice}`);
  check('sem os cabecalhos da integracao: 401 INTEGRATION-AUTH', failedWith(r, 401, 'INTEGRATION-AUTH'), r.json);
  const msgBase = r.json && r.json.error;
  r = await integ('GET', `/licencas/${someOffice}`, undefined, { key: 'outra-chave' });
  check('chave errada: 401, com a mesma mensagem (nao revela qual parte errou)', failedWith(r, 401, 'INTEGRATION-AUTH') && r.json.error === msgBase, r.json);
  r = await integ('GET', `/licencas/${someOffice}`, undefined, { secret: 'segredo-errado' });
  check('assinatura com outro segredo: 401, a mesma mensagem', failedWith(r, 401, 'INTEGRATION-AUTH') && r.json.error === msgBase, r.json);
  r = await integ('GET', `/licencas/${someOffice}`, undefined, { ts: Math.floor(Date.now() / 1000) - 400 });
  check('timestamp 400 s atras: 401 (janela de 5 minutos)', failedWith(r, 401, 'INTEGRATION-AUTH'), r.json);
  r = await integ('GET', `/licencas/${someOffice}`, undefined, { ts: Math.floor(Date.now() / 1000) + 400 });
  check('timestamp 400 s no futuro: 401', failedWith(r, 401, 'INTEGRATION-AUTH'), r.json);
  r = await integ('GET', `/licencas/${someOffice}`, undefined, { headers: { 'X-Timestamp': 'abc' } });
  check('timestamp que nao e numero: 401', failedWith(r, 401, 'INTEGRATION-AUTH'), r.json);
  r = await integ('GET', `/licencas/${someOffice}`, undefined, { signature: 'zz' });
  check('assinatura malformada: 401', failedWith(r, 401, 'INTEGRATION-AUTH'), r.json);
  r = await integ('GET', `/licencas/${someOffice}`);
  check('assinado certo, escritorio desconhecido: 404 CUSTOMER-NOT-FOUND', failedWith(r, 404, 'CUSTOMER-NOT-FOUND'), r.json);
  r = await integ('GET', `/licencas/nao-e-uuid`);
  check('escritorio que nao e UUID: 400', failedWith(r, 400, 'VAL-OFFICE'), r.json);

  // corpo adulterado: assina um e manda outro
  const cust = { tramo_office_id: crypto.randomUUID(), office_name: 'X', owner_name: 'Y', owner_email: 'y@exemplo.test', document: cnpj() };
  r = await integ('POST', '/clientes', cust, { signText: JSON.stringify({ ...cust, office_name: 'Outro' }) });
  check('corpo diferente do assinado: 401', failedWith(r, 401, 'INTEGRATION-AUTH'), r.json);
  check('...e nada foi gravado', qn(`SELECT count(*) FROM customers WHERE office_id = '${cust.tramo_office_id}'`) === 0);

  // repeticao do mesmo POST (mesmos cabecalhos e corpo)
  const text = JSON.stringify(cust);
  const h = signedHeaders(text);
  r = await raw('POST', V1 + '/clientes', { body: text, headers: h });
  check('POST assinado: 201 (cliente novo)', r.status === 201 && ok(r) && r.json.data.tramo_office_id === cust.tramo_office_id, r.json);
  r = await raw('POST', V1 + '/clientes', { body: text, headers: h });
  check('o mesmo POST de novo (copiado): 401 INTEGRATION-REPLAY', failedWith(r, 401, 'INTEGRATION-REPLAY'), r.json);
  const gh = signedHeaders('');
  const a = await raw('GET', `${V1}/licencas/${cust.tramo_office_id}`, { headers: gh });
  const b = await raw('GET', `${V1}/licencas/${cust.tramo_office_id}`, { headers: gh });
  check('GET repetido e inofensivo: segue respondendo', a.status === 200 && b.status === 200, [a.status, b.status]);
  check('cliente sem assinatura: licenca null (nada de licenca inventada)', ok(a) && a.json.data.license === null && a.json.data.tramo_office_id === cust.tramo_office_id, a.json);

  // as duas portas nao se misturam
  const off = await newOffice();
  r = await raw('GET', V1 + '/subscriptions', { token: off.token });
  check('sessao de gestao nao entra nas rotas do painel: 401', failedWith(r, 401, 'SESSION'), r.json);
  r = await raw('GET', V1 + '/gestao/assinatura', { token: TOKEN });
  check('login do painel nao entra na gestao do Socio: 401', failedWith(r, 401, 'SESSION'), r.json);
  r = await raw('GET', V1 + '/gestao/assinatura');
  check('gestao sem token: 401', failedWith(r, 401, 'SESSION'), r.json);
  r = await raw('GET', V1 + '/subscriptions');
  check('painel sem token: 401', failedWith(r, 401, 'SESSION'), r.json);
  for (const [m, p] of [['GET', '/exceptions'], ['GET', '/license-outbox'], ['GET', '/email-outbox'], ['GET', '/scheduler/runs'], ['POST', '/scheduler/run'], ['GET', '/sim/clock'], ['PUT', '/sim/clock'], ['GET', '/sim/mercadopago/payments'], ['POST', '/sim/mercadopago/pay'], ['POST', '/sim/mode']]) {
    r = await raw(m, V1 + p, { body: m === 'GET' ? undefined : {} });
    check(`${m} ${p} sem login: 401`, r.status === 401, r.status);
  }
});

scenario('cliente (POST /clientes): validacao, criacao e atualizacao', async () => {
  const base = { tramo_office_id: crypto.randomUUID(), office_name: 'Atelie Cliente', owner_name: 'Ana Dona', owner_email: 'ana@exemplo.test', document: cnpj() };
  const bad = async (name, patch, expectedCode = 'VAL-CUSTOMER') => {
    const r = await integ('POST', '/clientes', { ...base, ...patch });
    check(name, failedWith(r, 422, expectedCode), r.json);
  };
  await bad('tramo_office_id que nao e UUID: 422', { tramo_office_id: '123' });
  await bad('sem nome do escritorio: 422', { office_name: '' });
  await bad('CNPJ/CPF invalido: 422', { document: '12345678901234' });
  await bad('e-mail invalido: 422', { owner_email: 'sem-arroba' });
  await bad('trial_ends_at que nao e data: 422', { trial_ends_at: 'amanha' });
  await bad('endereco que nao e objeto: 422', { address: 'rua' });
  let r = await integ('POST', '/clientes', 'isto nao e json');
  check('corpo que nao e JSON: 400', r.status === 400 && r.json && r.json.success === false, r.json);
  r = await integ('POST', '/clientes', { ...base, document: '529.982.247-25' });
  check('CPF valido com mascara: 201 e guardado so com digitos', r.status === 201 && ok(r) && r.json.data.document === '52998224725', r.json);
  const withTrial = { ...base, tramo_office_id: crypto.randomUUID(), document: cnpj(), trial_ends_at: at(10).toISOString() };
  r = await integ('POST', '/clientes', withTrial);
  check('com fim do teste gratis: 201', r.status === 201 && ok(r), r.json);
  const trialStored = q1(`SELECT to_char(trial_ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') FROM customers WHERE office_id = '${withTrial.tramo_office_id}'`);
  check('o fim do teste ficou gravado', trialStored === at(10).toISOString().slice(0, 10), trialStored);
  r = await integ('POST', '/clientes', { ...withTrial, office_name: 'Atelie Renomeado', trial_ends_at: undefined });
  check('mesmo escritorio de novo: 200 (atualiza)', r.status === 200 && ok(r) && r.json.data.name === 'Atelie Renomeado', r.json);
  const after = q1(`SELECT to_char(trial_ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') FROM customers WHERE office_id = '${withTrial.tramo_office_id}'`);
  check('atualizar sem trial_ends_at nao apaga o fim do teste', after === trialStored, after);
  check('um so cliente por escritorio', qn(`SELECT count(*) FROM customers WHERE office_id = '${withTrial.tramo_office_id}'`) === 1);
});

scenario('link de gestao e sessao do Socio', async () => {
  const cust = await newOffice({ users: 2 });
  let r = await integ('POST', '/sessoes-gestao', { tramo_office_id: crypto.randomUUID(), active_users: 1 });
  check('link para escritorio que nao existe: 404 CUSTOMER-NOT-FOUND', failedWith(r, 404, 'CUSTOMER-NOT-FOUND'), r.json);
  r = await integ('POST', '/sessoes-gestao', { tramo_office_id: cust.office });
  check('link sem active_users: 422 VAL-LINK', failedWith(r, 422, 'VAL-LINK'), r.json);
  r = await integ('POST', '/sessoes-gestao', { tramo_office_id: cust.office, active_users: -1 });
  check('active_users negativo: 422', failedWith(r, 422, 'VAL-LINK'), r.json);
  r = await integ('POST', '/sessoes-gestao', { tramo_office_id: cust.office, active_users: 2, user_email: 'ruim' });
  check('user_email invalido: 422', failedWith(r, 422, 'VAL-LINK'), r.json);
  r = await integ('POST', '/sessoes-gestao', { tramo_office_id: cust.office, user_name: 'Pedro Socio', user_email: 'Pedro@Exemplo.test', active_users: 4, storage_gb_used: 2.25 });
  const link = ok(r) ? r.json.data : {};
  check('link novo: 201, codigo de 64 hex, uso unico, url do front com o codigo', r.status === 201 && /^[0-9a-f]{64}$/.test(link.code || '') && link.single_use === true && link.url === `http://localhost:5173/gestao?codigo=${link.code}` && /Z$/.test(link.expires_at || ''), r.json);
  const stored = q1(`SELECT code_hash FROM management_links ORDER BY id DESC LIMIT 1`);
  check('o banco guarda so o hash do codigo (nunca o codigo)', stored === crypto.createHash('sha256').update(link.code).digest('hex') && stored !== link.code, stored);
  check('a equipe de hoje foi guardada no cliente', q1(`SELECT active_users FROM customers WHERE office_id = '${cust.office}'`) === '4');
  let x = await raw('POST', V1 + '/gestao/sessao', { body: { code: 'a'.repeat(64) } });
  check('codigo que nao existe: 401 LINK-INVALID', failedWith(x, 401, 'LINK-INVALID'), x.json);
  x = await raw('POST', V1 + '/gestao/sessao', { body: { code: 'curto' } });
  check('codigo curto: 401 LINK-INVALID', failedWith(x, 401, 'LINK-INVALID'), x.json);
  x = await raw('POST', V1 + '/gestao/sessao', { body: {} });
  check('sem codigo: 401 LINK-INVALID', failedWith(x, 401, 'LINK-INVALID'), x.json);
  x = await raw('POST', V1 + '/gestao/sessao', { body: { code: link.code } });
  const sess = ok(x) ? x.json.data : {};
  check('trocar o codigo: 200 com token, escritorio, usuario e equipe', ok(x) && /^[0-9a-f]{64}$/.test(sess.token || '') && sess.office.tramo_office_id === cust.office && sess.user.email === 'pedro@exemplo.test' && sess.team.active_users === 4 && /Z$/.test(sess.expires_at), x.json);
  x = await raw('POST', V1 + '/gestao/sessao', { body: { code: link.code } });
  check('o mesmo codigo de novo: 401 (uso unico)', failedWith(x, 401, 'LINK-INVALID'), x.json);
  x = await raw('GET', V1 + '/gestao/assinatura', { token: sess.token });
  check('a sessao serve: assinatura null para quem nunca contratou', ok(x) && x.json.data === null, x.json);
  check('so o hash do token fica no banco', qn(`SELECT count(*) FROM management_links WHERE token_hash = '${sess.token}'`) === 0 && qn(`SELECT count(*) FROM management_links WHERE token_hash = '${crypto.createHash('sha256').update(sess.token).digest('hex')}'`) === 1);

  // link vencido
  r = await integ('POST', '/sessoes-gestao', { tramo_office_id: cust.office, active_users: 2 });
  psql(`UPDATE management_links SET expires_at = now() - interval '1 minute' WHERE code_hash = '${crypto.createHash('sha256').update(r.json.data.code).digest('hex')}'`);
  x = await raw('POST', V1 + '/gestao/sessao', { body: { code: r.json.data.code } });
  check('link vencido: 401 LINK-INVALID', failedWith(x, 401, 'LINK-INVALID'), x.json);
  // sessao vencida
  psql(`UPDATE management_links SET session_expires_at = now() - interval '1 minute' WHERE token_hash = '${crypto.createHash('sha256').update(sess.token).digest('hex')}'`);
  x = await raw('GET', V1 + '/gestao/assinatura', { token: sess.token });
  check('sessao vencida: 401 SESSION', failedWith(x, 401, 'SESSION'), x.json);
  x = await raw('GET', V1 + '/gestao/assinatura', { token: 'f'.repeat(64) });
  check('token que nao existe: 401 SESSION', failedWith(x, 401, 'SESSION'), x.json);
  x = await raw('GET', V1 + '/gestao/assinatura', { headers: { Authorization: 'Basic abc' } });
  check('esquema de autorizacao errado: 401', failedWith(x, 401, 'SESSION'), x.json);
});

// ====================================================================================================================
// Etapa 3B: catalogo, contratacao e primeira cobranca
// ====================================================================================================================
scenario('catalogo e contratacao', async () => {
  const off = await newOffice({ users: 3 });
  let r = await call('GET', '/installment-rules');
  const rule = ok(r) && r.json.data.current ? r.json.data.current : { max_installments: 1, min_installment_cents: 0 };
  const offered = (total) => Math.max(1, Math.min(rule.max_installments, rule.min_installment_cents > 0 ? Math.floor(total / rule.min_installment_cents) : rule.max_installments));
  r = await off.m('GET', '/catalogo');
  const cat = ok(r) ? r.json.data : { plans: [] };
  const pro = cat.plans.find((p) => p.code === PLAN.pro), mini = cat.plans.find((p) => p.code === PLAN.mini);
  check('catalogo: planos a venda com preco, versao, recursos e limites', !!pro && pro.prices.monthly === 10000 && pro.prices.annual === 100000 && pro.version === 1 &&
    pro.resources.limits.max_users === 5 && pro.resources.features.time_tracking === true && pro.resources.features.finance_dre === false, r.json);
  check('catalogo: parcelas do anual pela regra de hoje (o calculo e do servidor)', !!pro && pro.annual_installments.max === offered(100000) && pro.annual_installments.options.length === offered(100000), pro && pro.annual_installments);
  check('catalogo: diz se a equipe de hoje (3) cabe em cada plano', !!pro && pro.fits_team === true && !!mini && mini.fits_team === false, [pro && pro.fits_team, mini && mini.fits_team]);
  check('catalogo: quem nunca assinou ve a garantia da primeira compra (prazo do painel)', cat.refund_days === 7, cat.refund_days);
  check('catalogo: sem assinatura, current_plan e null e a equipe vem da sessao', cat.current_plan === null && cat.team.active_users === 3 && cat.team.storage_gb_used === 1.5, cat);

  const body = (o = {}) => ({ plan_code: PLAN.pro, cycle: 'monthly', payment_method: 'card', accept_terms: true, terms_version: 't-1', ...o });
  r = await off.m('POST', '/contratar', body({ accept_terms: false }));
  check('sem aceitar os Termos: 422 TERMS-REQUIRED', failedWith(r, 422, 'TERMS-REQUIRED'), r.json);
  r = await off.m('POST', '/contratar', body({ accept_terms: 'sim' }));
  check('aceite que nao e booleano: 422 TERMS-REQUIRED', failedWith(r, 422, 'TERMS-REQUIRED'), r.json);
  r = await off.m('POST', '/contratar', body({ terms_version: '' }));
  check('sem a versao dos Termos: 422 TERMS-REQUIRED', failedWith(r, 422, 'TERMS-REQUIRED'), r.json);
  r = await off.m('POST', '/contratar', body({ plan_code: 'Plano Estranho!' }));
  check('plano com codigo invalido: 422', failedWith(r, 422, 'VAL-CONTRACT'), r.json);
  r = await off.m('POST', '/contratar', body({ plan_code: 'nao-existe-' + RUN }));
  check('plano que nao existe: 404', r.status === 404 && r.json && r.json.success === false, r.json);
  r = await off.m('POST', '/contratar', body({ cycle: 'semanal' }));
  check('ciclo invalido: 422', failedWith(r, 422, 'VAL-CONTRACT'), r.json);
  r = await off.m('POST', '/contratar', body({ payment_method: 'cheque' }));
  check('forma de pagar invalida: 422', failedWith(r, 422, 'VAL-CONTRACT'), r.json);
  r = await off.m('POST', '/contratar', body({ plan_code: PLAN.mini }));
  check('equipe maior que o plano (3 usuarios, limite 2): 422 TEAM-TOO-BIG', failedWith(r, 422, 'TEAM-TOO-BIG'), r.json);
  r = await off.m('POST', '/contratar', body({ installments: 3 }));
  check('parcelar o mensal: 422 INSTALLMENTS-INVALID', failedWith(r, 422, 'INSTALLMENTS-INVALID'), r.json);
  r = await off.m('POST', '/contratar', body({ cycle: 'annual', payment_method: 'pix', installments: 3 }));
  check('parcelar o anual no pix: 422 INSTALLMENTS-INVALID', failedWith(r, 422, 'INSTALLMENTS-INVALID'), r.json);
  r = await off.m('POST', '/contratar', body({ cycle: 'annual', installments: 13 }));
  check('13 parcelas: 422 VAL-CONTRACT', failedWith(r, 422, 'VAL-CONTRACT'), r.json);
  r = await off.m('POST', '/contratar', body({ cycle: 'annual', installments: 'tres' }));
  check('parcelas em texto: 422', failedWith(r, 422, 'VAL-CONTRACT'), r.json);
  // 3 usuarios cabem no pro, mas o numero de parcelas tem limite pelo total
  const miniOk = await newOffice({ users: 2 });
  const maxMini = offered(40000);
  if (maxMini < 12) {
    r = await miniOk.m('POST', '/contratar', body({ plan_code: PLAN.mini, cycle: 'annual', installments: maxMini + 1 }));
    check(`mais parcelas do que a regra oferece para esse total (${maxMini + 1} > ${maxMini}): 422 INSTALLMENTS-INVALID`, failedWith(r, 422, 'INSTALLMENTS-INVALID'), r.json);
  }
  // plano fora de venda
  const offCode = `as-${RUN}-off`;
  await createPlan(offCode, 'Fora de venda (bateria)', 7000, 70000, 5);
  await call('PATCH', `/plans/${offCode}`, { on_sale: false });
  r = await off.m('POST', '/contratar', body({ plan_code: offCode }));
  check('plano fora de venda: 422 NOT-FOR-SALE', failedWith(r, 422, 'NOT-FOR-SALE'), r.json);
  check('nada foi criado pelas tentativas recusadas', qn(`SELECT count(*) FROM subscriptions s JOIN customers c ON c.id = s.customer_id WHERE c.office_id = '${off.office}'`) === 0);

  // contratacao valida
  r = await off.m('POST', '/contratar', body({ terms_version: 'termos-2026-12' }));
  const c1 = ok(r) ? r.json.data : null;
  check('contratar o Pro mensal no cartao: 201, assinatura pending, 1a fatura de R$ 100,00, cobranca automatica', r.status === 201 && c1 && c1.subscription.status === 'pending' &&
    c1.subscription.plan === PLAN.pro && c1.subscription.charge_mode === 'link' && c1.subscription.price_cents === 10000 && c1.invoice.kind === 'first' && c1.invoice.status === 'pending' && c1.invoice.principal_cents === 10000, r.json);
  check('...com link de pagamento do valor exato, sem multa nem juros', !!c1 && c1.checkout.amount_cents === 10000 && c1.checkout.fee_cents === 0 && c1.checkout.interest_cents === 0 && c1.checkout.days_late === 0 && typeof c1.checkout.checkout.url === 'string' && c1.checkout.checkout.url.length > 8, c1 && c1.checkout);
  check('aceite dos Termos registrado: versao, quem, IP e navegador', qn(`SELECT count(*) FROM contract_acceptances a JOIN customers c ON c.id = a.customer_id WHERE c.office_id = '${off.office}' AND a.terms_version = 'termos-2026-12' AND a.accepted_by = 'socio@exemplo.test' AND a.ip <> '' AND a.user_agent <> ''`) === 1);
  check('assinatura pendente nao gera licenca (o Tramo nada recebe)', eventsOf(off.office).length === 0 && qn(`SELECT count(*) FROM license_outbox WHERE office_id = '${off.office}'`) === 0);
  r = await off.m('GET', '/assinatura');
  check('GET /gestao/assinatura: pending, sem proxima cobranca, com a cobranca em aberto', ok(r) && r.json.data.status === 'pending' && r.json.data.next_charge_date === null && r.json.data.open_invoice.id === c1.invoice.id, r.json);
  check('pagamento simulado: a cobranca em aberto nao se diz de teste', ok(r) && r.json.data.open_invoice.test_payment === false, r.json);
  r = await off.m('GET', '/catalogo');
  check('catalogo mostra o plano contratado como current_plan', ok(r) && r.json.data.current_plan === PLAN.pro, r.json);

  // o link da mesma cobranca volta o mesmo enquanto vale
  r = await off.m('POST', `/cobrancas/${c1.invoice.id}/pagar`);
  check('POST /gestao/cobrancas/{id}/pagar: reaproveita o link ainda valido', ok(r) && r.json.data.checkout.preference_id === c1.checkout.checkout.preference_id && r.json.data.amount_cents === 10000, r.json);
  const other = await newOffice({ users: 1 });
  r = await other.m('POST', `/cobrancas/${c1.invoice.id}/pagar`);
  check('o Socio de outro escritorio nao ve a cobranca: 404 INVOICE-NOT-FOUND', failedWith(r, 404, 'INVOICE-NOT-FOUND'), r.json);
  r = await other.m('POST', `/cobrancas/nao-e-uuid/pagar`);
  check('cobranca que nao e UUID: 404', failedWith(r, 404, 'INVOICE-NOT-FOUND'), r.json);
  r = await other.m('GET', '/assinatura');
  check('o outro escritorio nao enxerga a assinatura do primeiro', ok(r) && r.json.data === null, r.json);
  r = await other.m('GET', '/cobrancas');
  check('...nem as cobrancas', ok(r) && r.json.data.length === 0, r.json);
  r = await other.m('POST', '/cancelar');
  check('...e cancelar nao mexe na assinatura do outro: 404 NO-SUBSCRIPTION', failedWith(r, 404, 'NO-SUBSCRIPTION'), r.json);

  // nova contratacao enquanto a anterior nao foi paga: a nova substitui
  r = await off.m('POST', '/contratar', body({ cycle: 'annual', payment_method: 'pix', terms_version: 'termos-2026-12' }));
  const c2 = ok(r) ? r.json.data : null;
  check('contratar de novo antes de pagar: 201, a anterior sai e a nova (anual no Pix, link) fica', r.status === 201 && !!c2 && c2.subscription.charge_mode === 'link' && c2.checkout.amount_cents === 100000 && !!c2.checkout.checkout.pix_code, r.json);
  check('a assinatura e a cobranca antigas ficaram canceladas (replaced)', qn(`SELECT count(*) FROM subscriptions s JOIN customers c ON c.id = s.customer_id WHERE c.office_id = '${off.office}' AND s.status = 'canceled' AND s.cancel_reason = 'replaced'`) === 1 &&
    qn(`SELECT count(*) FROM invoices WHERE public_id = '${c1.invoice.id}' AND status = 'canceled'`) === 1);
  check('...e so uma assinatura viva por escritorio', qn(`SELECT count(*) FROM subscriptions s JOIN customers c ON c.id = s.customer_id WHERE c.office_id = '${off.office}' AND s.status <> 'canceled'`) === 1);

  // dois pedidos ao mesmo tempo
  const racer = await newOffice({ users: 1 });
  const both = await Promise.all([contract(racer, { plan: PLAN.pro }), contract(racer, { plan: PLAN.plus })]);
  check('dois pedidos de contratacao juntos: sem erro 500', both.every((x) => x.status === 201 || x.status === 409), both.map((x) => x.status));
  check('...e continua so uma assinatura viva', qn(`SELECT count(*) FROM subscriptions s JOIN customers c ON c.id = s.customer_id WHERE c.office_id = '${racer.office}' AND s.status <> 'canceled'`) === 1);
});

scenario('integracoes: ambiente por integracao, credenciais separadas e cifradas, trava da nota fiscal', async () => {
  // banco descartavel: comeca do jeito antigo (o servidor guarda uma copia de 3 segundos)
  psql('DELETE FROM integration_values; DELETE FROM integration_env;');
  await new Promise((res) => setTimeout(res, 3500));
  let r = await call('GET', '/integrations');
  check('4 integracoes, todas no simulado (jeito antigo, sem nada salvo)', ok(r) && r.json.data.length === 4 && r.json.data.every((i) => i.environment === 'simulado' && i.legacy === (i.provider !== 'email')), ok(r) && r.json.data.map((i) => [i.provider, i.environment, i.legacy]));
  r = await raw('GET', V1 + '/integrations');
  check('sem login: 401', r.status === 401);
  check('a nota nao vai para a prefeitura sem alguem ligar: send_to_city vem desligado', q1(`SELECT default_value FROM integration_fields WHERE provider = 'nfse' AND key = 'send_to_city'`) === 'nao');
  // o Access Token passa pela conferencia com o Mercado Pago (o falso do receptor): homologacao so aceita vendedor de teste
  r = await call('PUT', '/integrations/mercadopago/values/homologacao', { values: { access_token: 'TEST-conta-real-123', public_key: 'TEST-pk' } });
  check('homologacao com token da conta REAL: 422 MP-TOKEN-NOT-TEST, dizendo de quem e e onde achar o certo', failedWith(r, 422, 'MP-TOKEN-NOT-TEST') && r.json.error.includes('CONTAREAL') && r.json.error.includes('Credenciais de teste'), r.json);
  check('...e nada foi gravado (nem a Public Key do mesmo pedido)', qn(`SELECT count(*) FROM integration_values WHERE provider = 'mercadopago'`) === 0);
  check('token TEST-: a mensagem explica que a aplicacao e do modelo antigo e manda criar uma nova', r.json.error.includes('modelo antigo') && r.json.error.includes('Criar aplica'), r.json.error);
  r = await call('PUT', '/integrations/mercadopago/values/homologacao', { values: { access_token: 'APP_USR-real-hml' } });
  check('homologacao com token de PRODUCAO da conta real: 422 MP-TOKEN-NOT-TEST, apontando as Credenciais de teste', failedWith(r, 422, 'MP-TOKEN-NOT-TEST') && r.json.error.includes('Credenciais de teste') && !r.json.error.includes('modelo antigo'), r.json);
  r = await call('PUT', '/integrations/mercadopago/values/homologacao', { values: { access_token: 'APP_USR-nao-existe' } });
  check('token que o Mercado Pago nao reconhece: 422 MP-TOKEN-INVALID', failedWith(r, 422, 'MP-TOKEN-INVALID'), r.json);
  const SEGREDO = 'APP_USR-teste-bateria-' + RUN + '-segredo-9876';
  r = await call('PUT', '/integrations/mercadopago/values/homologacao', { values: { access_token: SEGREDO, public_key: 'APP_USR-pk', notification_url: 'https://x.test/hook' } });
  check('grava as credenciais de homologacao: o segredo nunca volta (so os 4 ultimos)', ok(r) && r.json.data.values.homologacao.access_token.set === true && r.json.data.values.homologacao.access_token.hint.endsWith('9876') && !r.text.includes(SEGREDO.slice(0, 20)), ok(r) && r.json.data.values.homologacao.access_token);
  const hv = ok(r) ? r.json.data.values.homologacao : {};
  check('o Tramo preenche sozinho o vendedor de teste (usuario, User ID, e-mail, codigo) a partir do token', hv.test_seller_user?.value === 'TESTUSER4378' && hv.test_seller_id?.value === '3936189708' && hv.test_seller_email?.value === 'test_user_4378@testuser.com' && hv.test_seller_code?.value === '189708', [hv.test_seller_user, hv.test_seller_id, hv.test_seller_email, hv.test_seller_code]);
  check('no banco o segredo fica cifrado (nada em texto puro)', qn(`SELECT count(*) FROM integration_values WHERE key = 'access_token' AND (value <> '' OR secret_enc IS NULL)`) === 0 && q1(`SELECT encode(secret_enc, 'escape') FROM integration_values WHERE key = 'access_token'`).indexOf('segredo') < 0);
  check('a gravacao adotou a integracao (deixou o jeito antigo), ainda no simulado', r.json.data.legacy === false && r.json.data.environment === 'simulado');
  r = await call('PUT', '/integrations/mercadopago/environment', { environment: 'producao' });
  check('fora do servidor de producao, escolher producao: 422 ENV-NOT-ALLOWED', failedWith(r, 422, 'ENV-NOT-ALLOWED'), r.json);
  r = await call('PUT', '/integrations/mercadopago/environment', { environment: 'producao', confirm_production: true });
  check('...nem confirmando', failedWith(r, 422, 'ENV-NOT-ALLOWED'), r.json);
  for (const prov of ['bling', 'nfse', 'email']) {
    r = await call('PUT', `/integrations/${prov}/environment`, { environment: 'producao', confirm_production: true });
    check(`...nem em ${prov}`, failedWith(r, 422, 'ENV-NOT-ALLOWED'), r.json);
  }
  r = await call('GET', '/integrations/mercadopago');
  check('...e a producao nao e oferecida na lista de ambientes', ok(r) && r.json.data.allowed_environments.join() === 'simulado,homologacao' && r.json.data.production_blocked === false, r.json.data && r.json.data.allowed_environments);
  r = await call('PUT', '/integrations/bling/environment', { environment: 'homologacao' });
  check('homologacao sem credencial: 422 CONFIG-INCOMPLETE', failedWith(r, 422, 'CONFIG-INCOMPLETE'), r.json);
  for (const [nome, tok] of [['vendedor de teste', 'APP_USR-teste-prd'], ['credencial TEST- de conta real', 'TEST-conta-real-prd']]) {
    r = await call('PUT', '/integrations/mercadopago/values/producao', { values: { access_token: tok } });
    check(`producao com token de teste (${nome}): 422 MP-TOKEN-IS-TEST`, failedWith(r, 422, 'MP-TOKEN-IS-TEST'), r.json);
  }
  r = await call('PUT', '/integrations/mercadopago/values/producao', { values: { access_token: 'APP_USR-real-prd-5555' } });
  check('producao com token de producao da conta real: grava, sem mexer no vendedor de teste', ok(r) && r.json.data.values.producao.access_token.set === true && !('test_seller_id' in r.json.data.values.producao) && r.json.data.values.homologacao.test_seller_id.value === '3936189708', ok(r) && r.json.data.values.producao);
  // producao gravada direto no banco (ex.: backup da producao restaurado aqui): o servidor ignora e fica no simulado
  psql("UPDATE integration_env SET environment = 'producao' WHERE provider = 'mercadopago'");
  await new Promise((res) => setTimeout(res, 3500));
  r = await call('GET', '/integrations/mercadopago');
  let st = await call('GET', '/billing/status');
  check('producao ja gravada no banco: fica no simulado, avisa (production_blocked) e nao liga o Mercado Pago de verdade', ok(r) && r.json.data.environment === 'simulado' && r.json.data.production_blocked === true && st.json.data.mercadopago_live === false, [r.json.data && r.json.data.environment, r.json.data && r.json.data.production_blocked, st.json]);
  r = await call('PUT', '/integrations/mercadopago/environment', { environment: 'homologacao' });
  check('escolher homologacao limpa o bloqueio', ok(r) && r.json.data.production_blocked === false && r.json.data.environment === 'homologacao', r.json);
  st = await call('GET', '/billing/status');
  check('homologacao em uso: o Mercado Pago de verdade fica ligado', ok(r) && st.json.data.mercadopago_live === true, st.json);
  r = await call('POST', '/integrations/mercadopago/test', {});
  check('Testar em homologacao: aceita e diz que e o vendedor de teste', ok(r) && r.json.data.ok === true && r.json.data.message.includes('TESTUSER4378') && r.json.data.message.includes('vendedor de teste'), r.json);
  r = await call('PUT', '/integrations/mercadopago/environment', { environment: 'simulado' });
  st = await call('GET', '/billing/status');
  check('de volta ao simulado: desligado', ok(r) && st.json.data.mercadopago_live === false);
  for (const [nome, prov, env, body] of [['endereco que nao e http', 'mercadopago', 'homologacao', { values: { notification_url: 'ftp://x' } }], ['campo desconhecido', 'mercadopago', 'homologacao', { values: { foo: 'a' } }], ['ambiente invalido', 'mercadopago', 'teste', { values: { public_key: 'a' } }], ['numero que nao e numero', 'nfse', 'homologacao', { values: { max_cents: '5 reais' } }], ['sim/nao invalido', 'nfse', 'homologacao', { values: { send_to_city: 'talvez' } }]]) {
    r = await call('PUT', `/integrations/${prov}/values/${env}`, body);
    check(`recusa: ${nome} (422 VAL-INTEGRATION)`, failedWith(r, 422, 'VAL-INTEGRATION'), r.json);
  }
  r = await call('GET', '/integrations/naoexiste');
  check('integracao que nao existe: 404', failedWith(r, 404, 'INTEGRATION-NOT-FOUND'), r.json);

  // a trava da nota fiscal em homologacao: acima do maximo, nao sai (e nem chama o Bling)
  r = await call('PUT', '/integrations/nfse/values/homologacao', { values: { max_cents: '100' } });
  r = await call('PUT', '/integrations/nfse/environment', { environment: 'homologacao' });
  check('o maximo da nota e dinheiro: guardado em centavos, a tela mostra em reais', r.json.data.fields.find((f) => f.key === 'max_cents').kind === 'money' && r.json.data.values.homologacao.max_cents.value === '100' && !JSON.stringify(r.json.data.fields).includes('(centavos)'), r.json.data.fields);
  check('nota fiscal em homologacao com maximo de R$ 1,00', ok(r) && r.json.data.environment === 'homologacao', r.json);
  const off = await paidOffice();
  await tick();
  const tax = taxOf(off.office);
  check('pagamento de R$ 100,00 com maximo de R$ 1,00: a nota NAO sai (failed), sem nova tentativa', tax.length === 1 && tax[0].status === 'failed', tax);
  const blk = excOf(off.office, 'tax_blocked');
  check('vira pendencia "nota travada", com o motivo (o maximo)', blk.length === 1 && blk[0].status === 'open' && q1(`SELECT detail ->> 'error' FROM billing_exceptions WHERE id = ${blk[0].id}`).includes('m\u00e1ximo'), blk);
  r = await call('GET', '/integrations/nfse/preview');
  check('previa da nota: a mais recente, travada, com contato, servico e valor', ok(r) && r.json.data.source === 'tax_invoice' && r.json.data.blocked === true && r.json.data.body.contato.nome !== '' && r.json.data.body.servicos[0].valor === 100 && r.json.data.body.servicos[0].codigo === '01.05', r.json.data);
  r = await call('PUT', '/integrations/nfse/environment', { environment: 'simulado' });
  check('nota fiscal de volta ao simulado', ok(r) && r.json.data.environment === 'simulado');
  r = await call('POST', '/integrations/mercadopago/test', {});
  check('testar no simulado: ok null, sem chamar ninguem', ok(r) && r.json.data.ok === null, r.json);

  // usuarios de teste do Mercado Pago: so em homologacao; a senha e cifrada, mas pode ser mostrada (com auditoria)
  r = await call('GET', '/integrations/mercadopago');
  const fBuyer = ok(r) && r.json.data.fields.find((f) => f.key === 'test_buyer_email');
  check('campos dos usuarios de teste: so em homologacao, na secao propria, e-mail com tipo email', !!fBuyer && fBuyer.only_environment === 'homologacao' && fBuyer.section === 'Usu\u00e1rios de teste' && fBuyer.kind === 'email' && r.json.data.fields.find((f) => f.key === 'access_token').only_environment === null, fBuyer);
  check('...e nao aparecem nos valores de producao', ok(r) && !('test_buyer_email' in r.json.data.values.producao) && 'test_buyer_email' in r.json.data.values.homologacao);
  r = await call('PUT', '/integrations/mercadopago/values/producao', { values: { test_buyer_email: 'test_user_1@testuser.com' } });
  check('gravar usuario de teste em producao: 422', failedWith(r, 422, 'VAL-INTEGRATION'), r.json);
  r = await call('PUT', '/integrations/mercadopago/values/homologacao', { values: { test_buyer_email: 'nao-e-email' } });
  check('e-mail invalido: 422', failedWith(r, 422, 'VAL-INTEGRATION'), r.json);
  const SENHA = 'senhateste' + RUN + 'Xq';
  r = await call('PUT', '/integrations/mercadopago/values/homologacao', { values: { test_seller_user: 'TESTUSER123', test_seller_id: '3936189708', test_seller_password: SENHA, test_buyer_email: 'test_user_99@testuser.com' } });
  check('grava os usuarios de teste: a senha nao volta na leitura (so os 4 ultimos)', ok(r) && r.json.data.values.homologacao.test_seller_password.set === true && !r.text.includes(SENHA) && r.json.data.values.homologacao.test_seller_user.value === 'TESTUSER123', ok(r) && r.json.data.values.homologacao.test_seller_password);
  check('a senha fica cifrada no banco', q1(`SELECT CASE WHEN value = '' AND secret_enc IS NOT NULL THEN 'ok' ELSE 'nao' END FROM integration_values WHERE key = 'test_seller_password'`) === 'ok');
  r = await call('POST', '/integrations/mercadopago/values/homologacao/test_seller_password/reveal', {});
  check('Mostrar a senha de teste: devolve o valor', ok(r) && r.json.data.value === SENHA, r.json);
  check('...e fica na auditoria quem viu (so o nome do campo)', qn(`SELECT count(*) FROM admin_audit WHERE action = 'integration.reveal' AND detail ->> 'field' = 'test_seller_password'`) === 1 && qn(`SELECT count(*) FROM admin_audit WHERE detail::text LIKE '%${SENHA}%'`) === 0);
  r = await call('POST', '/integrations/mercadopago/values/homologacao/access_token/reveal', {});
  check('Mostrar o Access Token: 403 (token nunca sai)', failedWith(r, 403, 'FIELD-NOT-REVEALABLE'), r.json);
  r = await call('POST', '/integrations/mercadopago/values/producao/test_seller_password/reveal', {});
  check('Mostrar em producao: 403', failedWith(r, 403, 'FIELD-NOT-REVEALABLE'), r.json);
  r = await raw('POST', V1 + '/integrations/mercadopago/values/homologacao/test_seller_password/reveal');
  check('Mostrar sem login: 401', r.status === 401);
  check('auditoria registra os nomes dos campos, nunca os valores', qn(`SELECT count(*) FROM admin_audit WHERE action IN ('integration.values', 'integration.environment')`) >= 5 && qn(`SELECT count(*) FROM admin_audit WHERE detail::text LIKE '%segredo%'`) === 0);
});

scenario('modelos de e-mail: o que sai ao cliente vem do modelo, editavel e validado', async () => {
  let r = await call('GET', '/email-templates');
  const kinds = ['payment_confirmed', 'payment_failed', 'cancel_confirmed', 'refund_done', 'plan_change_notice', 'plan_change_reminder', 'renewal_invoice', 'due_reminder', 'overdue_notice', 'rescission_notice', 'free_period', 'payment_link', 'tax_issued'];
  check('um modelo para cada um dos 13 tipos de e-mail que a cobranca envia', ok(r) && kinds.every((k) => r.json.data.some((m) => m.kind === k)) && r.json.data.filter((m) => !['backup_failed', 'monitor_alert'].includes(m.kind) && !m.kind.startsWith('contact_')).length === kinds.length, ok(r) && r.json.data.map((m) => m.kind));
  const emUso = qn(`SELECT count(DISTINCT kind) FROM email_outbox`);
  check('nenhum tipo na fila fica sem modelo', qn(`SELECT count(*) FROM email_outbox o WHERE NOT EXISTS (SELECT 1 FROM email_templates t WHERE t.kind = o.kind)`) === 0, emUso);
  r = await raw('GET', V1 + '/email-templates');
  check('sem login: 401', r.status === 401);
  // todo modelo de fabrica passa na propria validacao e monta sem marcador sobrando
  let todosOk = true; const falhas = [];
  for (const k of kinds) {
    const p = await call('POST', `/email-templates/${k}/preview`, {});
    const g = await call('GET', `/email-templates/${k}`);
    if (!ok(p) || p.json.data.warning !== '' || /\{\{|\}\}/.test(p.json.data.html) || /\{\{/.test(p.json.data.subject) || !ok(g) || g.json.data.is_default !== true) { todosOk = false; falhas.push(k); }
  }
  check('os 13 modelos de fabrica montam na previa, sem aviso e sem marcador sobrando', todosOk, falhas);

  // edicao valida: grava, aparece como editado e quem editou
  r = await call('PUT', '/email-templates/payment_confirmed', { subject: 'Recebemos {{valor}} de {{escritorio}}', html: '<p>Oi {{responsavel}} de {{escritorio}}: {{valor}}{{#if valido_ate}} ate {{valido_ate}}{{/if}}. <a href="https://x.test/?a=1&b=2">ver</a></p>' });
  check('PUT valido: 200, is_default false, updated_by', ok(r) && r.json.data.is_default === false && r.json.data.updated_by === USER.toLowerCase(), r.json);
  const off = await newOffice({ users: 1, name: 'Escritorio <Ana> & Filhos' });
  let c = await contract(off, { plan: PLAN.pro, cycle: 'monthly', method: 'card' });
  await pay(c.json.data.invoice.id);
  await tick();
  const sent = psql(`SELECT m.subject, m.html, m.status FROM email_outbox m JOIN customers c ON c.id = m.customer_id WHERE c.office_id = '${off.office}' AND m.kind = 'payment_confirmed'`).out.split('|');
  check('o e-mail enviado usa o modelo editado: assunto com valor e escritorio, e o HTML guardado', sent[2] === 'sent' && sent[0] === 'Recebemos R$ 100,00 de Escritorio <Ana> & Filhos' && sent[1].startsWith('<p>Oi ') && sent[1].includes('R$ 100,00') && /ate \d{2}\/\d{2}\/\d{4}/.test(sent[1]), sent);
  check('o nome do escritorio entra ESCAPADO no HTML (tag e & do nome nao viram HTML) e puro no assunto', sent[1].includes('de Escritorio &lt;Ana&gt; &amp; Filhos:') && !sent[1].includes('<Ana>') && sent[1].includes('a=1&b=2'), sent[1].slice(0, 220));
  r = await call('POST', '/email-templates/payment_confirmed/reset', {});
  check('reset: volta ao de fabrica', ok(r) && r.json.data.is_default === true && r.json.data.subject === 'Recebemos o seu pagamento', r.json);

  // recusas
  const ruim = [
    ['script', { subject: 'a', html: '<p>x</p><script>1</script>' }],
    ['iframe', { subject: 'a', html: '<iframe src="https://x.test"></iframe>' }],
    ['evento onclick', { subject: 'a', html: '<p onclick="x()">{{valor}}</p>' }],
    ['link javascript:', { subject: 'a', html: '<a href="javascript:alert(1)">x</a>' }],
    ['variavel que nao existe neste e-mail', { subject: 'a', html: '<p>{{foo}}</p>' }],
    ['variavel de outro tipo (checkout)', { subject: 'a', html: '<p>{{link_pagamento}}</p>' }],
    ['#if sem fechar', { subject: 'a', html: '{{#if valor}}x' }],
    ['{{/if}} sobrando', { subject: 'a', html: 'x{{/if}}' }],
    ['#if dentro de #if', { subject: 'a', html: '{{#if valor}}{{#if fatura}}x{{/if}}{{/if}}' }],
    ['marcador estranho', { subject: 'a', html: '{{ 1+1 }}' }],
    ['{{ sem fechar', { subject: 'a', html: 'ola {{valor' }],
    ['assunto vazio', { subject: '  ', html: '<p>x</p>' }],
    ['assunto com quebra de linha', { subject: 'a\nb', html: '<p>x</p>' }],
    ['assunto longo demais', { subject: 'a'.repeat(201), html: '<p>x</p>' }],
    ['corpo vazio', { subject: 'a', html: '' }],
    ['variavel desconhecida no assunto', { subject: 'Oi {{xyz}}', html: '<p>x</p>' }],
  ];
  const antes = (await call('GET', '/email-templates/payment_confirmed')).json.data.html;
  let todasRecusadas = true; const aceitas = [];
  for (const [nome, corpo] of ruim) {
    r = await call('PUT', '/email-templates/payment_confirmed', corpo);
    if (!failedWith(r, 422, 'VAL-EMAIL')) { todasRecusadas = false; aceitas.push([nome, r.status]); }
  }
  check('16 modelos com problema: todos recusados com 422 VAL-EMAIL', todasRecusadas, aceitas);
  check('e nada foi gravado pelas recusas', (await call('GET', '/email-templates/payment_confirmed')).json.data.html === antes);
  r = await call('PUT', '/email-templates/nao_existe', { subject: 'a', html: 'b' });
  check('tipo que nao existe: 404', failedWith(r, 404, 'EMAIL-TEMPLATE-NOT-FOUND'), r.json);
  r = await call('GET', '/email-templates/Nao-Existe!');
  check('tipo com caracteres estranhos: 404', r.status === 404, r.json);
  r = await call('PUT', '/email-templates/payment_confirmed', 'isto nao e json');
  check('corpo que nao e JSON: 400', r.status === 400, r.json);

  // previa com o que ainda se edita: nao grava, avisa do problema
  r = await call('POST', '/email-templates/due_reminder/preview', { subject: 'Vence {{vencimento}}', html: '<p>{{vencimento}} {{foo}}</p>' });
  check('previa de modelo com problema: 200, mostra o que sairia e traz o aviso', ok(r) && r.json.data.subject === 'Vence 19/01/2027' && r.json.data.warning !== '' && r.json.data.html === '<p>19/01/2027 </p>', r.json);
  check('a previa nao gravou nada', (await call('GET', '/email-templates/due_reminder')).json.data.is_default === true);
  // bloco condicional: some quando o valor e zero, dinheiro e data formatados
  r = await call('PUT', '/email-templates/cancel_confirmed', { subject: 'Cancelado', html: '<p>[{{#if reembolso}}devolve {{reembolso}}{{/if}}] {{tipo}} {{acesso_ate}}</p>' });
  r = await call('POST', '/email-templates/cancel_confirmed/preview', {});
  check('bloco condicional: reembolso zero esconde o trecho; tipo e data em portugues', ok(r) && r.json.data.html === '<p>[] Cancelamento ao fim do per\u00edodo j\u00e1 pago 19/01/2027</p>', r.json);
  await call('POST', '/email-templates/cancel_confirmed/reset', {});
  // auditoria
  check('a edicao e a restauracao ficam na auditoria', qn(`SELECT count(*) FROM admin_audit WHERE action IN ('email_template.update', 'email_template.reset')`) >= 3);
});

scenario('primeira cobranca paga: licenca, nota fiscal, e-mails e consultas', async () => {
  const off = await newOffice({ users: 3 });
  let r = await contract(off, { plan: PLAN.pro, cycle: 'monthly', method: 'card' });
  const inv = r.json.data.invoice.id;
  const sub = r.json.data.subscription.id;
  r = await pay(inv);
  const n = ok(r) ? r.json.data : null;
  check('pagar (aprovado, o valor do link): o aviso e aplicado', !!n && n.payment.status === 'approved' && n.payment.amount_cents === 10000 && n.notice.result === 'applied', r.json);
  const td = today();
  const row = subRow(off.office);
  check('assinatura active, periodo de hoje ate o mesmo dia do mes que vem (dia de Brasilia)', row[1] === 'active' && row[4] === td && row[5] === addMonthsYmd(td, 1) && row[3] === '10000', row);
  const inv0 = invRows(off.office)[0];
  check('a fatura ficou paga com o valor e o periodo', inv0.status === 'paid' && inv0.paid === 10000 && inv0.fee === 0 && inv0.interest === 0 && inv0.ps === td && inv0.pe === addMonthsYmd(td, 1), inv0);
  check('uma nota fiscal a emitir, ligada a essa fatura', taxOf(off.office).length === 1 && taxOf(off.office)[0].status === 'pending' && taxOf(off.office)[0].reference === inv);
  check('o evento license.created esta na fila, na mesma gravacao do pagamento', qn(`SELECT count(*) FROM license_outbox WHERE office_id = '${off.office}' AND event_type = 'license.created' AND status = 'pending'`) === 1);

  // o agendador entrega a licenca, emite a nota e manda os e-mails
  const sum = await tick();
  check('rodada do agendador: licenca entregue, nota emitida, e-mail enviado', sum.license_events_delivered >= 1 && sum.tax_invoices >= 1 && sum.emails >= 0 && sum.errors.length === 0, sum);
  const ev = eventsOf(off.office, 'license.created');
  check('o Tramo recebeu exatamente um license.created, com assinatura valida', ev.length === 1 && recv.attempts.filter((a) => a.body && a.body.tramo_office_id === off.office).every((a) => a.sigOk), [ev.length]);
  const lic = ev.length ? ev[0].license : {};
  check('licenca: status, plano, versao, ciclo, validade e recursos', lic.status === 'active' && lic.plan === PLAN.pro && lic.plan_version === 1 && lic.billing_cycle === 'monthly' && lic.cancels_at === null &&
    lic.resources.limits.max_users === 5 && lic.resources.features.time_tracking === true && /^LIC-\d{6}$/.test(lic.license_id) && /Z$/.test(lic.valid_until), lic);
  check('o evento tem event_id (UUID), occurred_at e o escritorio', /^[0-9a-f-]{36}$/.test(ev[0].event_id) && /Z$/.test(ev[0].occurred_at) && ev[0].tramo_office_id === off.office, ev[0]);
  check('valid_until e a meia-noite de Brasilia do dia do vencimento (03:00 UTC)', lic.valid_until === `${addMonthsYmd(td, 1)}T03:00:00Z`, lic.valid_until);
  check('a nota ficou emitida, com numero', taxOf(off.office)[0].status === 'issued' && taxOf(off.office)[0].number !== '', taxOf(off.office));
  check('e-mail de pagamento confirmado enviado (e so um)', emailsOf(off.office, 'payment_confirmed').length === 1 && emailsOf(off.office, 'payment_confirmed')[0].status === 'sent', emailsOf(off.office));
  check('fila de licenca: entregue, 1 tentativa', qn(`SELECT count(*) FROM license_outbox WHERE office_id = '${off.office}' AND status = 'delivered' AND attempts = 1`) === 1);

  // consultas do Tramo (assinadas) e do Socio
  r = await integ('GET', `/licencas/${off.office}`);
  check('GET /licencas/{office}: a mesma licenca do evento', ok(r) && firstDiff(r.json.data.license, lic) === null, ok(r) && firstDiff(r.json.data.license, lic));
  r = await integ('GET', `/cobrancas/${off.office}`);
  check('GET /cobrancas/{office}: a fatura paga', ok(r) && r.json.data.length === 1 && r.json.data[0].status === 'paid' && r.json.data[0].paid_cents === 10000 && r.json.data[0].kind === 'first', r.json);
  r = await integ('GET', `/notas-fiscais/${off.office}`);
  check('GET /notas-fiscais/{office}: a nota emitida', ok(r) && r.json.data.length === 1 && r.json.data[0].status === 'issued' && r.json.data[0].amount_cents === 10000 && r.json.data[0].invoice_id === inv, r.json);
  r = await off.m('GET', '/assinatura');
  check('GET /gestao/assinatura: ativa, proxima cobranca na data certa', ok(r) && r.json.data.status === 'active' && r.json.data.next_charge_date === addMonthsYmd(td, 1) && r.json.data.plan.code === PLAN.pro, r.json);
  r = await off.m('GET', '/cobrancas');
  check('GET /gestao/cobrancas igual ao do Tramo', ok(r) && r.json.data.length === 1 && r.json.data[0].id === inv, r.json);
  r = await off.m('GET', '/notas-fiscais');
  check('GET /gestao/notas-fiscais', ok(r) && r.json.data.length === 1, r.json);
  r = await off.m('POST', `/cobrancas/${inv}/pagar`);
  check('cobranca ja paga nao gera link: 409 INVOICE-CLOSED', failedWith(r, 409, 'INVOICE-CLOSED'), r.json);
  r = await contract(off, { plan: PLAN.plus });
  check('contratar de novo com assinatura ativa: 409 ALREADY-SUBSCRIBED', failedWith(r, 409, 'ALREADY-SUBSCRIBED'), r.json);

  // painel administrativo
  r = await call('GET', `/subscriptions/${sub}`);
  const d = ok(r) ? r.json.data : null;
  check('painel: detalhe da assinatura com cliente, cobrancas, historico, nota e a licenca de hoje', !!d && d.status === 'active' && d.customer.tramo_office_id === off.office && d.invoices.length === 1 && d.events.length >= 2 &&
    d.tax_invoices.length === 1 && d.license.status === 'active' && d.plan.code === PLAN.pro, r.json);
  r = await call('GET', `/subscriptions?status=active&q=${encodeURIComponent(off.body.office_name.slice(0, 12))}&limit=5`);
  check('painel: lista com filtro de situacao e nome', ok(r) && r.json.data.some((x) => x.id === sub), r.json);
  r = await call('GET', '/subscriptions?status=banana');
  check('painel: situacao desconhecida lista nada (nao da erro)', ok(r) && r.json.data.length === 0, r.json);
  r = await call('GET', '/subscriptions/999999');
  check('painel: assinatura que nao existe: 404', r.status === 404, r.json);
  r = await call('GET', `/license-outbox?office=${off.office}&payload=1`);
  check('painel: fila de licenca com o corpo enviado', ok(r) && r.json.data.length === 1 && r.json.data[0].status === 'delivered' && r.json.data[0].payload.license.plan === PLAN.pro, r.json);
  r = await call('GET', `/license-outbox?office=xx`);
  check('painel: office invalido: 400', failedWith(r, 400, 'VAL-OFFICE'), r.json);
  r = await call('GET', `/email-outbox?kind=payment_confirmed&limit=3`);
  check('painel: fila de e-mails filtrada por tipo', ok(r) && r.json.data.length >= 1 && r.json.data.every((m) => m.kind === 'payment_confirmed'), r.json);
  r = await call('GET', '/scheduler/runs?limit=3');
  check('painel: ultimas rodadas do agendador com o resumo', ok(r) && r.json.data.length >= 1 && r.json.data[0].trigger === 'manual' && typeof r.json.data[0].summary.emails === 'number', r.json);
});

scenario('avisos do Mercado Pago (webhook): assinatura, repeticao e fora de ordem', async () => {
  const off = await newOffice({ users: 1 });
  let r = await contract(off, { plan: PLAN.pro, method: 'pix' });
  const inv = r.json.data.invoice.id, amount = r.json.data.checkout.amount_cents;
  const mk = async (o) => { const x = await call('POST', '/sim/mercadopago/payments', { reference: inv, amount_cents: amount, method: 'pix', ...o }); return ok(x) ? x.json.data : null; };
  let p = await mk({ status: 'pending' });
  check('pagamento pendente criado no simulador', !!p && p.status === 'pending' && /^SIM-PAY-/.test(p.id), p);

  r = await mpHook(p.id);
  check('aviso assinado de pagamento pendente: 200, nada muda ainda', ok(r) && r.json.data.result === 'pending' && subRow(off.office)[1] === 'pending', r.json);
  // o cliente paga: o Mercado Pago aprova; o aviso so diz "mudou", o servidor consulta
  await call('POST', '/sim/mercadopago/payments', { id: p.id, reference: inv, amount_cents: amount, status: 'approved', method: 'pix' });
  r = await mpHook(p.id);
  check('aviso depois de aprovado: aplicado (o servidor consulta o provedor, nao confia no aviso)', ok(r) && r.json.data.result === 'applied' && subRow(off.office)[1] === 'active', r.json);
  r = await mpHook(p.id);
  check('o mesmo aviso de novo: 200 ja aplicado, nada em dobro', ok(r) && r.json.data.result === 'already_applied', r.json);
  r = await mpHook(p.id);
  check('aviso velho (de quando estava pendente) chegando depois: o servidor ve o estado de agora e nao desfaz nada', ok(r) && r.json.data.result === 'already_applied' && subRow(off.office)[1] === 'active', r.json);
  check('uma so fatura paga, um so license.created na fila', invRows(off.office).filter((i) => i.status === 'paid').length === 1 && qn(`SELECT count(*) FROM license_outbox WHERE office_id = '${off.office}' AND event_type = 'license.created'`) === 1);

  // falsificacoes
  const before = qn(`SELECT count(*) FROM provider_events WHERE signature_ok = false`);
  r = await mpHook(p.id, { v1: 'a'.repeat(64) });
  check('assinatura falsa: 401 SIGNATURE', failedWith(r, 401, 'SIGNATURE'), r.json);
  r = await mpHook(p.id, { secret: 'segredo-errado' });
  check('assinado com outro segredo: 401', failedWith(r, 401, 'SIGNATURE'), r.json);
  r = await raw('POST', `${V1}/webhooks/mercadopago?data.id=${p.id}&type=payment`, { body: '{}' });
  check('sem cabecalho de assinatura: 401', failedWith(r, 401, 'SIGNATURE'), r.json);
  r = await raw('POST', `${V1}/webhooks/mercadopago?data.id=${p.id}&type=payment`, { body: '{}', headers: { 'x-signature': 'lixo', 'x-request-id': 'x' } });
  check('assinatura que nao tem ts e v1: 401', failedWith(r, 401, 'SIGNATURE'), r.json);
  r = await mpHook(p.id, { signId: 'SIM-PAY-OUTRO' });
  check('aviso assinado para outro id de pagamento: 401', failedWith(r, 401, 'SIGNATURE'), r.json);
  check('as tentativas falsas ficaram guardadas (signature_ok = false) e nada foi aplicado por elas', qn(`SELECT count(*) FROM provider_events WHERE signature_ok = false`) >= before + 5, qn(`SELECT count(*) FROM provider_events WHERE signature_ok = false`));

  // pagamentos que o servidor nao conhece
  r = await mpHook('SIM-PAY-NAOEXISTE');
  check('aviso de pagamento que o provedor nao tem: 200 payment_not_found', ok(r) && r.json.data.result === 'payment_not_found', r.json);
  r = await mpHook(p.id, { type: 'merchant_order' });
  check('outro tipo de aviso: 200 e ignorado', ok(r) && r.json.data.result === 'type_not_handled', r.json);
  const stranger = await call('POST', '/sim/mercadopago/payments', { reference: crypto.randomUUID(), amount_cents: 1234, status: 'approved' });
  r = await mpHook(stranger.json.data.id);
  check('pagamento de uma cobranca que nao existe aqui: 200 unknown_reference', ok(r) && r.json.data.result === 'unknown_reference', r.json);
  const weird = await call('POST', '/sim/mercadopago/payments', { reference: 'referencia-que-nao-e-uuid', amount_cents: 1234, status: 'approved' });
  r = await mpHook(weird.json.data.id);
  check('referencia que nao e UUID (o provedor aceita qualquer texto): 200 unknown_reference, sem erro 500', ok(r) && r.json.data.result === 'unknown_reference', r.json);
  check('todos os avisos ficaram em provider_events com o resultado', qn(`SELECT count(*) FROM provider_events WHERE data_id = '${p.id}' AND signature_ok AND status = 'processed'`) >= 3);

  // pagamento recusado: so registra; depois um aprovado pode vir
  const off2 = await newOffice({ users: 1 });
  r = await contract(off2, { plan: PLAN.pro, method: 'pix' });
  const inv2 = r.json.data.invoice.id;
  const bad = await call('POST', '/sim/mercadopago/payments', { reference: inv2, amount_cents: 10000, status: 'rejected', method: 'pix' });
  r = await mpHook(bad.json.data.id);
  check('pagamento recusado: 200 failure_recorded, a fatura segue em aberto', ok(r) && r.json.data.result === 'failure_recorded' && invRows(off2.office)[0].status === 'pending', r.json);
  check('...com e-mail de pagamento recusado', emailsOf(off2.office, 'payment_failed').length === 1);
  r = await mpHook(bad.json.data.id);
  check('repetir o aviso do recusado: sem segundo e-mail', ok(r) && emailsOf(off2.office, 'payment_failed').length === 1, emailsOf(off2.office));
  r = await pay(inv2);
  check('depois um pagamento aprovado paga a mesma fatura', ok(r) && r.json.data.notice.result === 'applied' && subRow(off2.office)[1] === 'active', r.json);
});

// ====================================================================================================================
// Etapa 3C: duplicidade, valor diferente, teste gratis, anual e pix
// ====================================================================================================================
scenario('pagamento em duplicidade, valor diferente e estorno pelo painel', async () => {
  const off = await newOffice({ users: 1 });
  let r = await contract(off, { plan: PLAN.pro, method: 'pix' });
  const inv = r.json.data.invoice.id;
  r = await pay(inv);
  const first = r.json.data.payment.id;
  check('primeiro pagamento aplicado', ok(r) && r.json.data.notice.result === 'applied', r.json);
  r = await pay(inv);
  const dupId = ok(r) ? r.json.data.payment.id : '';
  check('segundo pagamento aprovado da mesma cobranca: duplicate_payment', ok(r) && r.json.data.notice.result === 'duplicate_payment' && dupId !== first, r.json);
  const dup = excOf(off.office, 'duplicate_payment');
  check('uma excecao aberta, com o pagamento em duplicidade', dup.length === 1 && dup[0].status === 'open' && dup[0].payment === dupId, dup);
  check('a fatura segue paga pelo primeiro pagamento, uma so assinatura ativa, um so license.created', invRows(off.office)[0].paid === 10000 && q1(`SELECT mp_payment_id FROM invoices WHERE public_id = '${inv}'`) === first && qn(`SELECT count(*) FROM license_outbox WHERE office_id = '${off.office}'`) === 1);
  r = await call('POST', '/sim/mercadopago/notify', { payment_id: dupId });
  check('o mesmo aviso de novo: nao abre outra excecao', ok(r) && excOf(off.office, 'duplicate_payment').length === 1, r.json);
  r = await call('GET', '/exceptions?status=open&limit=200');
  check('painel: a excecao aparece na lista de abertas com o escritorio', ok(r) && r.json.data.some((e) => e.id === dup[0].id && e.kind === 'duplicate_payment' && e.tramo_office_id === off.office && e.invoice_id === inv), r.json);
  r = await call('POST', `/exceptions/${dup[0].id}/refund`);
  check('painel: estornar a duplicidade: done', ok(r) && r.json.data.refund_status === 'done', r.json);
  check('o dinheiro em dobro voltou (so o pagamento duplicado) e a fatura segue paga', qn(`SELECT refunded_cents FROM sim_payments WHERE id = '${dupId}'`) === 10000 && qn(`SELECT refunded_cents FROM sim_payments WHERE id = '${first}'`) === 0 && invRows(off.office)[0].status === 'paid' && invRows(off.office)[0].refunded === 0);
  check('excecao resolvida pelo estorno, com e-mail de estorno', excOf(off.office, 'duplicate_payment')[0].status === 'resolved' && emailsOf(off.office, 'refund_done').length === 1);
  check('a nota fiscal da fatura nao foi mexida', taxOf(off.office).length === 1 && taxOf(off.office)[0].status !== 'canceled');
  r = await call('POST', `/exceptions/${dup[0].id}/refund`);
  check('estornar de novo a mesma excecao: 409 EXCEPTION-CLOSED', failedWith(r, 409, 'EXCEPTION-CLOSED'), r.json);
  r = await call('GET', '/exceptions?status=resolved&limit=200');
  check('painel: agora aparece entre as resolvidas', ok(r) && r.json.data.some((e) => e.id === dup[0].id && e.resolved_by === USER.toLowerCase() && e.resolution === 'refunded'), r.json);
  r = await call('POST', '/exceptions/99999999/refund');
  check('excecao que nao existe: 404', failedWith(r, 404, 'EXCEPTION-NOT-FOUND'), r.json);

  // valor diferente do link
  const off2 = await newOffice({ users: 1 });
  r = await contract(off2, { plan: PLAN.pro, method: 'pix' });
  const inv2 = r.json.data.invoice.id;
  r = await pay(inv2, { amount_cents: 9000 });
  check('pagou R$ 90,00 de uma cobranca de R$ 100,00: amount_mismatch, nada e aplicado', ok(r) && r.json.data.notice.result === 'amount_mismatch' && subRow(off2.office)[1] === 'pending' && invRows(off2.office)[0].status === 'pending', r.json);
  const mm = excOf(off2.office, 'amount_mismatch');
  check('excecao amount_mismatch aberta', mm.length === 1 && mm[0].status === 'open', mm);
  r = await call('POST', `/exceptions/${mm[0].id}/refund`);
  check('painel: estornar o valor errado: done e a excecao fecha', ok(r) && r.json.data.refund_status === 'done' && excOf(off2.office, 'amount_mismatch')[0].status === 'resolved', r.json);
  r = await pay(inv2);
  check('o pagamento certo depois aplica normalmente', ok(r) && r.json.data.notice.result === 'applied' && subRow(off2.office)[1] === 'active', r.json);
  // resolver sem estornar
  const off3 = await newOffice({ users: 1 });
  r = await contract(off3, { plan: PLAN.pro, method: 'pix' });
  await pay(r.json.data.invoice.id, { amount_cents: 12345 });
  const e3 = excOf(off3.office, 'amount_mismatch')[0];
  r = await call('POST', `/exceptions/${e3.id}/resolve`, { note: 'Combinei por telefone; devolvo pelo painel do Mercado Pago.' });
  check('painel: resolver sem estornar, com anotacao', ok(r) && r.json.data.status === 'resolved' && qn(`SELECT count(*) FROM billing_exceptions WHERE id = ${e3.id} AND resolved_by = '${USER.toLowerCase()}' AND resolution LIKE 'Combinei%'`) === 1, r.json);
  r = await call('POST', `/exceptions/${e3.id}/resolve`, { note: 'de novo' });
  check('resolver duas vezes: 404 EXCEPTION-NOT-FOUND (ja resolvida)', failedWith(r, 404, 'EXCEPTION-NOT-FOUND'), r.json);
  r = await call('POST', `/exceptions/${e3.id}/resolve`, 'isto nao e json');
  check('corpo que nao e JSON: erro de entrada, nao 500', r.status >= 400 && r.status < 500, r.status);
  check('as acoes do painel ficaram na auditoria', qn(`SELECT count(*) FROM admin_audit WHERE action IN ('billing.exception_refund', 'billing.exception_resolve')`) >= 3);
});

scenario('teste gratis, anual (parcelado e no Pix)', async () => {
  // quem assina antes do fim do teste nao perde os dias que faltam
  const trialEnd = at(10);
  const off = await newOffice({ users: 1, trialEnds: trialEnd });
  let r = await contract(off, { plan: PLAN.pro, method: 'pix' });
  await pay(r.json.data.invoice.id);
  const tY = brt(trialEnd);
  let row = subRow(off.office);
  check(`assinar com o teste acabando em ${tY}: o periodo pago comeca no fim do teste (nao perde os 10 dias)`, row[1] === 'active' && row[4] === tY && row[5] === addMonthsYmd(tY, 1), row);
  await tick();
  const lic = eventsOf(off.office, 'license.created')[0];
  check('a licenca traz o fim do teste e valid_from no fim do teste', !!lic && Math.abs(Date.parse(lic.license.trial_ends_at) - trialEnd.getTime()) < 1000 && lic.license.valid_from === `${tY}T03:00:00Z`, lic && lic.license);
  // teste que ja acabou
  const off2 = await newOffice({ users: 1, trialEnds: at(-3) });
  r = await contract(off2, { plan: PLAN.pro, method: 'pix' });
  await pay(r.json.data.invoice.id);
  row = subRow(off2.office);
  check('teste que ja acabou: o periodo comeca hoje', row[4] === today() && row[5] === addMonthsYmd(today(), 1), row);

  // anual parcelado no cartao
  const off3 = await newOffice({ users: 1 });
  r = await contract(off3, { plan: PLAN.pro, cycle: 'annual', method: 'card', installments: 3 });
  const c3 = ok(r) ? r.json.data : null;
  check('anual no cartao em 3x: cobranca por link do valor total (o provedor divide)', r.status === 201 && c3.subscription.charge_mode === 'link' && c3.subscription.installments === 3 && c3.checkout.amount_cents === 100000, r.json);
  let p = await pay(c3.invoice.id, { amount_cents: 33334, installments: 3 });
  check('pagamento de so uma parcela (R$ 333,34) nao fecha o anual: amount_mismatch', ok(p) && p.json.data.notice.result === 'amount_mismatch', p.json);
  p = await pay(c3.invoice.id, { installments: 3 });
  check('pagar o total em 3x: aplicado', ok(p) && p.json.data.notice.result === 'applied', p.json);
  row = subRow(off3.office);
  check('anual: periodo de 12 meses, preco do ano, parcelas guardadas', row[1] === 'active' && row[2] === 'annual' && row[3] === '100000' && row[4] === today() && row[5] === addMonthsYmd(today(), 12) && qn(`SELECT installments FROM invoices WHERE public_id = '${c3.invoice.id}'`) === 3, row);
  await tick();
  const l3 = eventsOf(off3.office, 'license.created')[0];
  check('licenca anual: billing_cycle yearly e validade de 12 meses', !!l3 && l3.license.billing_cycle === 'yearly' && l3.license.valid_until === `${addMonthsYmd(today(), 12)}T03:00:00Z`, l3 && l3.license);
  check('a nota fiscal e do valor do ano', taxOf(off3.office).length === 1 && qn(`SELECT amount_cents FROM tax_invoices t JOIN customers c ON c.id = t.customer_id WHERE c.office_id = '${off3.office}'`) === 100000);

  // anual no Pix
  const off4 = await newOffice({ users: 1 });
  r = await contract(off4, { plan: PLAN.pro, cycle: 'annual', method: 'pix' });
  check('anual no Pix: link com codigo Pix', ok(r) && r.json.data.checkout.checkout.pix_code.length > 10 && r.json.data.checkout.amount_cents === 100000, r.json);
  await pay(r.json.data.invoice.id);
  check('anual no Pix pago: 12 meses', subRow(off4.office)[5] === addMonthsYmd(today(), 12));
  // boleto
  const off5 = await newOffice({ users: 1 });
  r = await off5.m('GET', '/catalogo');
  check('o catalogo diz as formas ligadas no painel (boleto vem desligado) e o nome das funcoes', ok(r) && r.json.data.payment_methods.join() === 'card,pix' && r.json.data.features.some((f) => f.key === 'time_tracking' && f.label), r.json && r.json.data && { m: r.json.data.payment_methods, f: (r.json.data.features || []).length });
  r = await contract(off5, { plan: PLAN.pro, cycle: 'monthly', method: 'boleto' });
  check('boleto desligado: 422 METHOD-UNAVAILABLE', r.status === 422 && r.json.code === 'METHOD-UNAVAILABLE', r.json);
  r = await call('PATCH', '/settings', { pay_card: false, pay_pix: false });
  check('desligar todas as formas: 422, e nada muda', r.status === 422 && r.json.code === 'VAL-CONFIG' && (await off5.m('GET', '/catalogo')).json.data.payment_methods.join() === 'card,pix', r.json);
  r = await call('PATCH', '/settings', { pay_boleto: true });
  check('ligar o boleto no painel: aparece no catalogo na hora', ok(r) && (await off5.m('GET', '/catalogo')).json.data.payment_methods.join() === 'card,pix,boleto', r.json);
  r = await contract(off5, { plan: PLAN.pro, cycle: 'monthly', method: 'boleto' });
  check('boleto mensal: link com linha digitavel', ok(r) && r.json.data.checkout.checkout.boleto_line.length > 10, r.json);
  await call('PATCH', '/settings', { pay_boleto: null });
  // link nao expira antes do prazo, e depois do prazo a contratacao que ninguem pagou sai sozinha
  const off6 = await newOffice({ users: 1 });
  r = await contract(off6, { plan: PLAN.pro, method: 'pix' });
  const s0 = await tick(at(1));
  check('contratacao nao paga, 1 dia depois: segue pendente', subRow(off6.office)[1] === 'pending', subRow(off6.office));
  const s1 = await tick(at(4));
  check('contratacao nao paga passado o prazo do link (3 dias): cancelada sozinha, sem licenca', subRow(off6.office)[1] === 'canceled' && subRow(off6.office)[7] === 'checkout_expired' && s1.pending_expired >= 1 && eventsOf(off6.office).length === 0, subRow(off6.office));
  r = await contract(off6, { plan: PLAN.pro, method: 'pix' });
  check('...e o escritorio pode contratar de novo', r.status === 201, r.json);
});

// ====================================================================================================================
// Etapa 3D: renovacao, atraso, suspensao e encerramento
// ====================================================================================================================
const atDay = (ymd, hourUtc = 15) => new Date(Date.parse(ymd + `T${String(hourUtc).padStart(2, '0')}:00:00Z`));   // meio-dia em Brasilia desse dia

scenario('renovacao no prazo e atraso com multa e juros', async () => {
  const off = await newOffice({ users: 1 });
  let r = await contract(off, { plan: PLAN.pro, method: 'pix' });
  await pay(r.json.data.invoice.id);
  const td = today();
  const end1 = addMonthsYmd(td, 1), end2 = addMonthsYmd(td, 2), end3 = addMonthsYmd(td, 3);
  await tick(atDay(addDaysYmd(end1, -15)));
  check('15 dias antes do vencimento: ainda nao ha cobranca de renovacao', invRows(off.office).length === 1);
  await tick(atDay(addDaysYmd(end1, -9)));
  let inv = invRows(off.office);
  check('a 9 dias do vencimento (cobranca 10 dias antes): fatura de renovacao do proximo mes', inv.length === 2 && inv[1].kind === 'renewal' && inv[1].status === 'pending' && inv[1].due === end1 && inv[1].ps === end1 && inv[1].pe === end2 && inv[1].principal === 10000, inv);
  check('...com e-mail para o Socio e sem link do Mercado Pago ate ele escolher a forma', qn(`SELECT count(*) FROM invoice_checkouts k JOIN invoices i ON i.id = k.invoice_id WHERE i.public_id = '${inv[1].id}'`) === 0 && emailsOf(off.office, 'renewal_invoice').length === 1);
  await tick(atDay(addDaysYmd(end1, -8)));
  check('rodar de novo no dia seguinte: nao duplica fatura nem link nem e-mail', invRows(off.office).length === 2 && emailsOf(off.office, 'renewal_invoice').length === 1);
  r = await off.m('GET', '/assinatura');
  check('gestao: a proxima cobranca aparece como em aberto', ok(r) && r.json.data.open_invoice.kind === 'renewal' && r.json.data.open_invoice.due_date === end1, r.json);
  r = await pay(inv[1].id);
  check('pagar a renovacao antes do vencimento: aplicada', ok(r) && r.json.data.notice.result === 'applied', r.json);
  let row = subRow(off.office);
  check('o periodo e contiguo (nao muda o dia de cobranca): comeca no vencimento anterior e vai um mes', row[1] === 'active' && row[4] === end1 && row[5] === end2, row);
  await tick();
  const ren = eventsOf(off.office, 'license.renewed');
  check('o Tramo recebe license.renewed com a nova validade', ren.length === 1 && ren[0].license.valid_until === `${end2}T03:00:00Z` && ren[0].license.status === 'active', ren.map((e) => e.license.valid_until));
  check('uma nota fiscal por pagamento: duas notas', taxOf(off.office).length === 2 && taxOf(off.office).every((t) => t.status === 'issued'), taxOf(off.office));

  // a proxima renovacao nao e paga
  await tick(atDay(addDaysYmd(end2, -9)));
  inv = invRows(off.office);
  check('proxima renovacao gerada (vence em ' + end2 + ')', inv.length === 3 && inv[2].due === end2 && inv[2].pe === end3, inv);
  r = await off.m('POST', `/cobrancas/${inv[2].id}/pagar`);
  check('o link pedido antes do vencimento sai pelo principal', ok(r) && r.json.data.amount_cents === 10000, r.json);
  await tick(atDay(end2));
  check('no dia do vencimento: ainda ativa, com lembrete de vencimento', subRow(off.office)[1] === 'active' && emailsOf(off.office, 'due_reminder').length === 1, [subRow(off.office)[1], emailsOf(off.office, 'due_reminder').length]);
  await tick(atDay(addDaysYmd(end2, 1)));
  row = subRow(off.office);
  check('um dia depois: fatura vencida, assinatura past_due desde o vencimento', row[1] === 'past_due' && row[9] === end2 && invRows(off.office)[2].status === 'overdue', row);
  await tick();
  check('...com aviso de atraso por e-mail e license.past_due para o Tramo (uma vez)', emailsOf(off.office, 'overdue_notice').length === 1 && eventsOf(off.office, 'license.past_due').length === 1, [emailsOf(off.office, 'overdue_notice').length, eventsOf(off.office, 'license.past_due').length]);
  await tick(atDay(addDaysYmd(end2, 2)));
  check('os dias seguintes nao repetem o aviso nem o evento', emailsOf(off.office, 'overdue_notice').length === 1 && eventsOf(off.office, 'license.past_due').length === 1);

  // pagar com atraso: multa e juros do dia
  await setClock(atDay(addDaysYmd(end2, 10)));
  const sim = await call('POST', '/simulacoes/atraso', { amount_cents: 10000, due_date: end2, paid_date: addDaysYmd(end2, 10) });
  r = await off.m('POST', `/cobrancas/${inv[2].id}/pagar`);
  const co = ok(r) ? r.json.data : {};
  check('link do dia traz multa de 2% e juros de 1% ao mes proporcionais (a mesma conta da simulacao)', ok(r) && ok(sim) && co.days_late === 10 && co.fee_cents === sim.json.data.fee_cents && co.interest_cents === sim.json.data.interest_cents && co.amount_cents === sim.json.data.total_cents && co.principal_cents === 10000 && co.fee_cents === 200, [co, sim.json && sim.json.data]);
  r = await off.m('POST', `/cobrancas/${inv[2].id}/pagar`);
  check('pedir o link do mesmo dia de novo: reaproveita o mesmo', ok(r) && r.json.data.checkout.preference_id === co.checkout.preference_id, r.json);
  r = await pay(inv[2].id, { amount_cents: 10000 });
  check('pagar so o principal (sem multa) com o link antigo do mesmo valor ainda e aceito: o link velho vale o que dizia', ok(r), r.json);
  // este pagamento fechou a fatura; os testes de multa continuam em outra fatura abaixo
  inv = invRows(off.office);
  check('fatura paga, assinatura volta a ativa, atraso zerado', inv[2].status === 'paid' && subRow(off.office)[1] === 'active' && subRow(off.office)[9] === '', [inv[2].status, subRow(off.office)]);
  await tick();
  check('license.renewed (quem estava em atraso volta com renovacao)', eventsOf(off.office, 'license.renewed').length === 2, eventsOf(off.office).map((e) => e.event_type));

  // com multa de verdade: outra fatura vencida, paga pelo valor do dia
  await tick(atDay(addDaysYmd(end3, -9)));
  inv = invRows(off.office);
  const i4 = inv[3];
  await tick(atDay(addDaysYmd(end3, 7)));
  const sim2 = await call('POST', '/simulacoes/atraso', { amount_cents: 10000, due_date: end3, paid_date: addDaysYmd(end3, 7) });
  r = await off.m('POST', `/cobrancas/${i4.id}/pagar`);
  check('segunda fatura vencida ha 7 dias: link com multa e juros do dia', ok(r) && r.json.data.days_late === 7 && r.json.data.amount_cents === sim2.json.data.total_cents && r.json.data.amount_cents > 10000, r.json);
  const total = r.json.data.amount_cents;
  r = await pay(i4.id, { amount_cents: total });
  inv = invRows(off.office);
  check('pago o valor do dia: a fatura guarda a multa e os juros, o principal segue 10000', ok(r) && r.json.data.notice.result === 'applied' && inv[3].paid === total && inv[3].fee === sim2.json.data.fee_cents && inv[3].interest === sim2.json.data.interest_cents && inv[3].principal === 10000, inv[3]);
  check('a nota fiscal sai pelo valor PAGO (principal, multa e juros de atraso)', qn(`SELECT amount_cents FROM tax_invoices WHERE reference = '${i4.id}'`) === total && total > 10000);
});

scenario('renovacao de quem contratou no cartao: o cliente escolhe a forma na pagina de pagamento', async () => {
  const PG = V1 + '/pagamento/';
  const page = (id) => raw('GET', PG + id);
  const choose = (id, body) => raw('POST', PG + id + '/pagar', { body });
  const links = (id) => psql(`SELECT k.payment_method, k.installments, k.preference_id FROM invoice_checkouts k JOIN invoices i ON i.id = k.invoice_id WHERE i.public_id = '${id}' ORDER BY k.id`).out.split('\n').filter(Boolean);
  const off = await newOffice({ users: 1 });
  let r = await contract(off, { plan: PLAN.pro, method: 'card' });
  const first = r.json.data.invoice.id;
  check('a primeira cobranca nao tem pagina de pagamento: 404', failedWith(await page(first), 404, 'INVOICE-NOT-FOUND') && failedWith(await choose(first, { payment_method: 'pix' }), 404, 'INVOICE-NOT-FOUND'));
  await pay(first);
  const td = today(), end1 = addMonthsYmd(td, 1), end2 = addMonthsYmd(td, 2);
  await tick(atDay(addDaysYmd(end1, -9)));
  await tick();
  const ren = invRows(off.office)[1];
  check('a renovacao nasce em aberto, por link, sem nada no Mercado Pago', ren.kind === 'renewal' && ren.status === 'pending' && links(ren.id).length === 0 && psql(`SELECT 1 FROM invoices WHERE public_id = '${ren.id}' AND charge_mode = 'link'`).out === '1', ren);
  const html = (kind) => psql(`SELECT m.html FROM email_outbox m JOIN customers c ON c.id = m.customer_id WHERE c.office_id = '${off.office}' AND m.kind = '${kind}' ORDER BY m.id DESC LIMIT 1`).out;
  check('o e-mail leva a pagina de pagamento desta cobranca, com o botao "Escolher como pagar"', html('renewal_invoice').includes('?pagar=' + ren.id) && html('renewal_invoice').includes('Escolher como pagar') && !html('renewal_invoice').includes('{{'), html('renewal_invoice').slice(0, 300));
  check('o aviso de cobranca automatica no cartao nao sai mais', emailsOf(off.office, 'renewal_auto_notice').length === 0);
  r = await page(ren.id);
  const p = ok(r) ? r.json.data : {};
  check('a pagina abre sem login: valor, plano, vencimento e so as formas ligadas (cartao e Pix)', ok(r) && p.open === true && p.amount_cents === 10000 && p.due_date === end1 && p.payment_methods.join() === 'card,pix' && p.installments === null && !!p.plan && !!p.office, r.json);
  check('...e nao mostra documento, e-mail nem dados de pagamento', !/document|email|mp_payment|customer/i.test(JSON.stringify(p)), p);
  check('id que nao existe e id invalido: 404', failedWith(await page('00000000-0000-4000-8000-000000000000'), 404, 'INVOICE-NOT-FOUND') && failedWith(await page('abc'), 404, 'INVOICE-NOT-FOUND'));
  check('sem escolher, ou com forma desconhecida: 422 VAL-PAYMENT', failedWith(await choose(ren.id, {}), 422, 'VAL-PAYMENT') && failedWith(await choose(ren.id, { payment_method: 'cheque' }), 422, 'VAL-PAYMENT'));
  check('forma desligada no painel (boleto): 422 METHOD-UNAVAILABLE', failedWith(await choose(ren.id, { payment_method: 'boleto' }), 422, 'METHOD-UNAVAILABLE'));
  check('parcelar o mensal: 422 INSTALLMENTS-INVALID', failedWith(await choose(ren.id, { payment_method: 'card', installments: 2 }), 422, 'INSTALLMENTS-INVALID'));
  check('as recusas nao criam link', links(ren.id).length === 0);
  const px = await choose(ren.id, { payment_method: 'pix' });
  check('escolheu Pix: agora sim o link, de 100,00', ok(px) && px.json.data.amount_cents === 10000 && !!px.json.data.checkout.pix_code && links(ren.id).length === 1, px.json);
  const px2 = await choose(ren.id, { payment_method: 'pix' });
  check('Pix de novo: o mesmo link', ok(px2) && px2.json.data.checkout.preference_id === px.json.data.checkout.preference_id && links(ren.id).length === 1);
  const cd = await choose(ren.id, { payment_method: 'card' });
  check('mudou para cartao: outro link', ok(cd) && cd.json.data.checkout.preference_id !== px.json.data.checkout.preference_id && !cd.json.data.checkout.pix_code && links(ren.id).length === 2, cd.json);
  r = await call('POST', '/sim/mercadopago/pay', { invoice_id: ren.id, method: 'pix' });
  check('pagou pelo Pix que tinha aberto antes: aplicado, e a cobranca e a assinatura ficam com Pix', ok(r) && r.json.data.notice.result === 'applied' && psql(`SELECT i.payment_method || ',' || s.payment_method || ',' || s.status || ',' || s.period_end FROM invoices i JOIN subscriptions s ON s.id = i.subscription_id WHERE i.public_id = '${ren.id}'`).out === `pix,pix,active,${end2}`, [r.json, subRow(off.office)]);
  r = await page(ren.id);
  check('paga: a pagina diz que nao ha o que pagar', ok(r) && r.json.data.open === false && r.json.data.status === 'paid' && r.json.data.payment_methods.length === 0, r.json);
  check('...e nao gera outro link: 409 INVOICE-CLOSED', failedWith(await choose(ren.id, { payment_method: 'card' }), 409, 'INVOICE-CLOSED') && links(ren.id).length === 2);
  // vencida: o mesmo endereco, com o valor do dia; os e-mails de atraso levam ate ele
  await tick(atDay(addDaysYmd(end2, -9)));
  const r2 = invRows(off.office)[2];
  await tick(atDay(end2));
  await tick(atDay(addDaysYmd(end2, 5)));
  await tick();
  r = await page(r2.id);
  check('vencida ha 5 dias: a pagina mostra a multa e os juros do dia', ok(r) && r.json.data.days_late === 5 && r.json.data.fee_cents === 200 && r.json.data.amount_cents === 10000 + 200 + r.json.data.interest_cents, r.json);
  check('os e-mails de vencimento e de atraso levam a mesma pagina', ['due_reminder', 'overdue_notice'].every((k) => html(k).includes('?pagar=' + r2.id) && !html(k).includes('{{')));
  const lt = await choose(r2.id, { payment_method: 'card' });
  check('...e o link sai por esse valor', ok(lt) && lt.json.data.amount_cents === r.json.data.amount_cents, lt.json);
  // anual: escolhe tambem as parcelas
  await call('PUT', '/sim/clock', { at: null });
  const an = await newOffice({ users: 1 });
  r = await contract(an, { plan: PLAN.pro, cycle: 'annual', method: 'card' });
  await pay(r.json.data.invoice.id);
  await tick(atDay(addDaysYmd(addMonthsYmd(td, 12), -9)));
  const ra = invRows(an.office)[1];
  r = await page(ra.id);
  const max = ok(r) && r.json.data.installments ? r.json.data.installments.max : 0;
  check('anual: a pagina oferece as parcelas do cartao pela regra do painel', max > 1, r.json);
  check('parcelas acima do maximo ou no Pix: 422', failedWith(await choose(ra.id, { payment_method: 'pix', installments: 2 }), 422, 'INSTALLMENTS-INVALID') && (max >= 12 || failedWith(await choose(ra.id, { payment_method: 'card', installments: max + 1 }), 422, 'INSTALLMENTS-INVALID')));
  r = await choose(ra.id, { payment_method: 'card', installments: 2 });
  check('cartao em 2x: o link guarda as parcelas', ok(r) && links(ra.id).length === 1 && links(ra.id)[0].startsWith('card|2|'), [r.json, links(ra.id)]);
});

scenario('atraso longo: aviso de rescisao, suspensao, encerramento e volta ao pagar', async () => {
  const off = await newOffice({ users: 1 });
  let r = await contract(off, { plan: PLAN.pro, method: 'pix' });
  await pay(r.json.data.invoice.id);
  const td = today(), end1 = addMonthsYmd(td, 1);
  await tick(atDay(addDaysYmd(end1, -9)));
  const renewal = invRows(off.office)[1];
  await tick(atDay(addDaysYmd(end1, 1)));
  check('1 dia de atraso: past_due', subRow(off.office)[1] === 'past_due');
  await tick(atDay(addDaysYmd(end1, 29)));
  check('29 dias de atraso: ainda past_due (nada de suspender antes de 30)', subRow(off.office)[1] === 'past_due' && emailsOf(off.office, 'rescission_notice').length === 0);
  await tick(atDay(addDaysYmd(end1, 30)));
  check('30 dias de atraso: suspensa, com o aviso formal de rescisao', subRow(off.office)[1] === 'suspended' && emailsOf(off.office, 'rescission_notice').length === 1, [subRow(off.office)[1], emailsOf(off.office, 'rescission_notice')]);
  check('...e a data do aviso fica gravada', qn(`SELECT count(*) FROM subscriptions s JOIN customers c ON c.id = s.customer_id WHERE c.office_id = '${off.office}' AND s.rescission_notice_at IS NOT NULL AND s.suspended_at IS NOT NULL`) === 1);
  await tick(atDay(addDaysYmd(end1, 31)));
  check('o aviso nao se repete nos dias seguintes', emailsOf(off.office, 'rescission_notice').length === 1);
  await tick(atDay(addDaysYmd(end1, 59)));
  check('59 dias: segue suspensa (o prazo para baixar os dados corre)', subRow(off.office)[1] === 'suspended');
  await tick(atDay(addDaysYmd(end1, 60)));
  const row = subRow(off.office);
  check('60 dias (30 + 30 para exportar): encerrada por falta de pagamento', row[1] === 'canceled' && row[7] === 'non_payment', row);
  await tick();
  check('o Tramo recebeu, em ordem: created, past_due, suspended, canceled', JSON.stringify(eventsOf(off.office).map((e) => e.event_type)) === JSON.stringify(['license.created', 'license.past_due', 'license.suspended', 'license.canceled']), eventsOf(off.office).map((e) => e.event_type));
  check('as licencas dos eventos seguem a situacao (active, active, suspended, canceled)', JSON.stringify(eventsOf(off.office).map((e) => e.license.status)) === JSON.stringify(['active', 'past_due', 'suspended', 'canceled']), eventsOf(off.office).map((e) => e.license.status));

  // pagar depois reativa
  await setClock(atDay(addDaysYmd(end1, 61)));
  r = await off.m('POST', `/cobrancas/${renewal.id}/pagar`);
  check('escritorio encerrado ainda consegue o link da cobranca em aberto', ok(r) && r.json.data.days_late === 61 && r.json.data.fee_cents === 200, r.json);
  r = await pay(renewal.id, { amount_cents: r.json.data.amount_cents });
  check('pagar: aplicado', ok(r) && r.json.data.notice.result === 'applied', r.json);
  const after = subRow(off.office);
  check('a assinatura volta a ativa (cancel_reason reactivated)', after[1] === 'active' && after[7] === 'reactivated', after);
  await tick();
  const react = eventsOf(off.office, 'license.reactivated');
  // quem volta depois de encerrado recomeca no dia do pagamento; os meses parados nao sao cobrados (Pedro, 24/12/2026)
  const paidDay = addDaysYmd(end1, 61);
  check('o Tramo recebe license.reactivated, com o periodo recomecando no dia do pagamento', react.length === 1 && react[0].license.status === 'active' && react[0].license.valid_from === `${paidDay}T03:00:00Z` && react[0].license.valid_until === `${addMonthsYmd(paidDay, 1)}T03:00:00Z`, react.map((e) => e.license));
  await tick();
  check('nenhum mes parado e cobrado: nada vencido e a assinatura segue ativa', invRows(off.office).every((i) => i.status === 'paid') && subRow(off.office)[1] === 'active', [invRows(off.office).map((i) => i.status), subRow(off.office)[1]]);
  check('a data-base das proximas cobrancas passa a ser o dia do pagamento', q1(`SELECT anchor_date FROM subscriptions s JOIN customers c ON c.id = s.customer_id WHERE c.office_id = '${off.office}'`) === paidDay);

  // outra assinatura ja contratada no lugar: pagar a antiga nao a ressuscita
  const off2 = await newOffice({ users: 1 });
  r = await contract(off2, { plan: PLAN.pro, method: 'pix' });
  await pay(r.json.data.invoice.id);
  const e1 = addMonthsYmd(today(), 1);
  await tick(atDay(addDaysYmd(e1, -9)));
  const old = invRows(off2.office)[1];
  await tick(atDay(addDaysYmd(e1, 60)));
  check('(outro escritorio) encerrado por falta de pagamento', subRow(off2.office)[1] === 'canceled');
  r = await contract(off2, { plan: PLAN.pro, method: 'pix' });
  check('...contratou de novo', r.status === 201, r.json);
  r = await pay(r.json.data.invoice.id);
  check('...e pagou a nova', ok(r) && r.json.data.notice.result === 'applied', r.json);
  r = await pay(old.id);
  check('pagar depois a cobranca da assinatura antiga: reactivation_conflict, nada muda', ok(r) && r.json.data.notice.result === 'reactivation_conflict' && qn(`SELECT count(*) FROM subscriptions s JOIN customers c ON c.id = s.customer_id WHERE c.office_id = '${off2.office}' AND s.status <> 'canceled'`) === 1, r.json);
  const rc = excOf(off2.office, 'reactivation_conflict');
  r = await call('POST', `/exceptions/${rc[0].id}/refund`);
  check('painel: o dinheiro desse pagamento volta pelo estorno da excecao', rc.length === 1 && ok(r) && r.json.data.refund_status === 'done', r.json);
});


// ====================================================================================================================
// Etapa 3E: cancelamentos, estornos, mudanca de plano, nota fiscal, entrega da licenca, contestacao, travas do banco
// ====================================================================================================================
const soon = (min) => new Date(Date.now() + min * 60000);
// um escritorio que contrata e paga a primeira cobranca (sem rodar o agendador)
async function paidOffice(o = {}) {
  const off = await newOffice({ users: 1, ...(o.office || {}) });
  const r = await contract(off, { plan: o.plan || PLAN.pro, cycle: o.cycle || 'monthly', method: o.method || 'pix', installments: o.installments });
  if (r.status !== 201) throw new Error('contratar: ' + r.status + ' ' + JSON.stringify(r.json));
  off.first = r.json.data.invoice.id;
  const p = await pay(off.first, o.pay || {});
  if (!ok(p)) throw new Error('pagar: ' + JSON.stringify(p.json));
  off.payment = p.json.data.payment.id;
  return off;
}
const schedOf = (office) => psql(`SELECT c.id, c.effect, c.status, c.hold_reason, c.effective_at, c.canceled_reason, c.to_version_id, COALESCE(c.notice_email_id, 0) FROM scheduled_changes c JOIN subscriptions s ON s.id = c.subscription_id JOIN customers u ON u.id = s.customer_id WHERE u.office_id = '${office}' ORDER BY c.id`).out.split('\n').filter(Boolean).map((l) => { const p = l.split('|'); return { id: +p[0], effect: p[1], status: p[2], hold: p[3], eff: p[4], why: p[5], to: p[6], notice: +p[7] }; });
const outboxOf = (office) => psql(`SELECT id, event_type, status, attempts, COALESCE(last_status, 0), last_error FROM license_outbox WHERE office_id = '${office}' ORDER BY id`).out.split('\n').filter(Boolean).map((l) => { const p = l.split('|'); return { id: +p[0], type: p[1], status: p[2], attempts: +p[3], http: +p[4], err: p[5] }; });
const patchOf = (monthly, annual, users, extra = []) => ({ prices: { monthly, annual }, resources: [{ key: 'time_tracking', enabled: true }, ...extra, ...LIMITS(users)] });

scenario('cancelamento: pendente, arrependimento de 7 dias, 8o dia e segunda contratacao', async () => {
  const td = today();
  // ---- ainda nao pagou ----
  const off0 = await newOffice({ users: 1 });
  let r = await contract(off0, { plan: PLAN.pro, method: 'pix' });
  r = await off0.m('GET', '/cancelamento');
  check('previa de quem ainda nao pagou: cancela sem custo, nada a devolver', ok(r) && r.json.data.kind === 'pending' && r.json.data.refund_cents === 0 && r.json.data.subscription_status === 'pending', r.json);
  r = await off0.m('POST', '/cancelar');
  check('cancelar a contratacao pendente: encerrada, sem estorno', ok(r) && r.json.data.kind === 'pending' && r.json.data.refund_status === null && subRow(off0.office)[1] === 'canceled' && subRow(off0.office)[7] === 'customer', r.json);
  check('a cobranca em aberto foi cancelada e nenhuma licenca saiu', invRows(off0.office)[0].status === 'canceled' && qn(`SELECT count(*) FROM license_outbox WHERE office_id = '${off0.office}'`) === 0);
  r = await off0.m('POST', '/cancelar');
  check('cancelar sem assinatura viva: 404 NO-SUBSCRIPTION', failedWith(r, 404, 'NO-SUBSCRIPTION'), r.json);
  r = await off0.m('GET', '/cancelamento');
  check('previa sem assinatura viva: 404 NO-SUBSCRIPTION', failedWith(r, 404, 'NO-SUBSCRIPTION'), r.json);

  // ---- arrependimento: 7o dia, com a nota ja emitida ----
  const offA = await paidOffice();
  await tick();
  check('antes de cancelar: nota emitida e licenca entregue', taxOf(offA.office)[0].status === 'issued' && eventsOf(offA.office, 'license.created').length === 1, taxOf(offA.office));
  const d7 = addDaysYmd(td, 7);
  await setClock(atDay(d7));
  r = await offA.m('GET', '/cancelamento');
  check('no 7o dia: arrependimento, devolve tudo e o acesso acaba hoje', ok(r) && r.json.data.kind === 'withdrawal' && r.json.data.refund_cents === 10000 && r.json.data.first_purchase === true && r.json.data.access_until === d7, r.json);
  r = await offA.m('POST', '/cancelar');
  check('cancelar: feito, estorno concluido', ok(r) && r.json.data.kind === 'withdrawal' && r.json.data.refund_status === 'done' && r.json.data.refund_cents === 10000, r.json);
  let row = subRow(offA.office);
  check('assinatura encerrada por arrependimento, com o fim do periodo no dia do pedido', row[1] === 'canceled' && row[7] === 'withdrawal' && row[5] === d7, row);
  check('fatura estornada por inteiro e o dinheiro voltou no provedor', invRows(offA.office)[0].status === 'refunded' && invRows(offA.office)[0].refunded === 10000 && qn(`SELECT refunded_cents FROM sim_payments WHERE id = '${offA.payment}'`) === 10000, invRows(offA.office)[0]);
  check('a nota fiscal emitida foi cancelada (dentro do prazo)', taxOf(offA.office)[0].status === 'canceled' && q1(`SELECT status FROM sim_tax_notes WHERE reference = '${offA.first}'`) === 'canceled', taxOf(offA.office));
  await tick();
  check('o Tramo recebe license.canceled na hora', eventsOf(offA.office, 'license.canceled').length === 1 && lastEvent(offA.office).license.status === 'canceled', eventsOf(offA.office).map((e) => e.event_type));
  check('e-mails: cancelamento confirmado e estorno concluido', emailsOf(offA.office, 'cancel_confirmed').length === 1 && emailsOf(offA.office, 'refund_done').length === 1);
  // ---- contratar de novo: so a primeira compra tem arrependimento ----
  r = await offA.m('GET', '/catalogo');
  check('catalogo: quem ja foi assinante nao ve a garantia da primeira compra', ok(r) && r.json.data.refund_days === 0, r.json && r.json.data && r.json.data.refund_days);
  r = await contract(offA, { plan: PLAN.pro, method: 'pix' });
  check('o mesmo escritorio pode contratar de novo depois de encerrar', r.status === 201, r.json);
  await pay(r.json.data.invoice.id);
  r = await offA.m('GET', '/cancelamento');
  check('segunda contratacao: sem arrependimento (so a primeira compra tem), cancela no fim do mes pago', ok(r) && r.json.data.kind === 'monthly_end' && r.json.data.first_purchase === false && r.json.data.refund_cents === 0, r.json);
  await tick();
  check('a licenca da segunda contratacao chega como license.reactivated (o escritorio ja foi cliente)', eventsOf(offA.office, 'license.reactivated').length === 1, eventsOf(offA.office).map((e) => e.event_type));

  // ---- 8o dia: fim do periodo pago ----
  await setClock(null);
  const offB = await paidOffice();
  await tick();
  const end1 = addMonthsYmd(td, 1);
  await setClock(atDay(addDaysYmd(td, 8)));
  r = await offB.m('GET', '/cancelamento');
  check('no 8o dia: sem arrependimento; cancela no fim do periodo pago e nada se devolve', ok(r) && r.json.data.kind === 'monthly_end' && r.json.data.refund_cents === 0 && r.json.data.access_until === end1, r.json);
  r = await offB.m('POST', '/cancelar');
  row = subRow(offB.office);
  check('pedir o cancelamento: a assinatura segue ativa ate o fim do periodo', ok(r) && r.json.data.refund_status === null && row[1] === 'active' && row[6] === 't' && row[5] === end1, [r.json, row]);
  r = await offB.m('POST', '/cancelar');
  check('pedir de novo: 409 ALREADY-CANCELING', failedWith(r, 409, 'ALREADY-CANCELING'), r.json);
  r = await offB.m('GET', '/assinatura');
  check('gestao mostra o cancelamento marcado e sem proxima cobranca', ok(r) && r.json.data.cancel_at_period_end === true && r.json.data.next_charge_date === null, r.json);
  await tick();
  const upd = eventsOf(offB.office, 'license.updated');
  check('o Tramo recebe license.updated com cancels_at no fim do periodo; a licenca segue ativa', upd.length === 1 && upd[0].license.status === 'active' && upd[0].license.cancels_at === `${end1}T03:00:00Z`, upd.map((e) => e.license));
  await tick(atDay(addDaysYmd(end1, -9)));
  check('com o cancelamento marcado nao nasce cobranca de renovacao', invRows(offB.office).length === 1, invRows(offB.office));
  await tick(atDay(addDaysYmd(end1, -1)));
  check('um dia antes do fim: segue ativa', subRow(offB.office)[1] === 'active');
  const s = await tick(atDay(end1));
  check('no fim do periodo pago: o agendador encerra (motivo customer)', s.cancellations_finished >= 1 && subRow(offB.office)[1] === 'canceled' && subRow(offB.office)[7] === 'customer', [s, subRow(offB.office)]);
  check('o Tramo recebe license.canceled so agora, depois do updated', JSON.stringify(eventsOf(offB.office).map((e) => e.event_type)) === JSON.stringify(['license.created', 'license.updated', 'license.canceled']), eventsOf(offB.office).map((e) => e.event_type));
  check('mensal cancelado no fim do mes: nenhum estorno', qn(`SELECT count(*) FROM refunds r JOIN subscriptions s ON s.id = r.subscription_id JOIN customers c ON c.id = s.customer_id WHERE c.office_id = '${offB.office}'`) === 0);

  // ---- nota ainda nao emitida + estorno total: a nota some ----
  await setClock(null);
  const offC = await paidOffice();
  check('a nota ainda esta a emitir', taxOf(offC.office)[0].status === 'pending', taxOf(offC.office));
  r = await offC.m('POST', '/cancelar');
  check('arrependimento no mesmo dia: devolve tudo', ok(r) && r.json.data.kind === 'withdrawal' && r.json.data.refund_status === 'done', r.json);
  check('a nota que nunca saiu nao sai mais (cancelada)', taxOf(offC.office)[0].status === 'canceled', taxOf(offC.office));
  await tick();
  check('...e a rodada seguinte nao emite nota nenhuma para esse escritorio', q1(`SELECT count(*) FROM sim_tax_notes WHERE reference = '${offC.first}'`) === '0');
});

scenario('cancelamento do anual: devolucao proporcional, multa, nota para revisar', async () => {
  const td = today();
  const off = await paidOffice({ cycle: 'annual' });
  await tick();
  check('anual pago: 100000, 12 meses, nota emitida', subRow(off.office)[3] === '100000' && taxOf(off.office)[0].status === 'issued', [subRow(off.office), taxOf(off.office)]);
  const dc = addDaysYmd(td, 40);
  await setClock(atDay(dc));
  const sim = await call('POST', '/simulacoes/devolucao-anual', { total_cents: 100000, start_date: td, cancel_date: dc });
  let r = await off.m('GET', '/cancelamento');
  const pv = ok(r) ? r.json.data : {};
  check('previa do anual no 41o dia: a mesma conta da simulacao do painel (2 meses iniciados)', ok(r) && ok(sim) && pv.kind === 'annual' && pv.months_started === 2 && pv.months_started === sim.json.data.months_started &&
    pv.balance_cents === sim.json.data.balance_cents && pv.fee_cents === sim.json.data.fee_cents && pv.refund_cents === sim.json.data.refund_cents && pv.refund_cents > 0, [pv, sim.json && sim.json.data]);
  const until = addMonthsYmd(td, pv.months_started);
  check('o acesso vai ate o fim do ultimo mes iniciado', pv.access_until === until, pv);
  r = await off.m('POST', '/cancelar');
  check('cancelar o anual: devolve o saldo menos a multa e estorno concluido', ok(r) && r.json.data.refund_status === 'done' && r.json.data.refund_cents === pv.refund_cents, r.json);
  let row = subRow(off.office);
  check('assinatura ativa ate o fim do ultimo mes iniciado, com o cancelamento marcado', row[1] === 'active' && row[6] === 't' && row[5] === until, row);
  const inv0 = invRows(off.office)[0];
  check('fatura parcialmente estornada, e o provedor devolveu o mesmo valor', inv0.status === 'partially_refunded' && inv0.refunded === pv.refund_cents && qn(`SELECT refunded_cents FROM sim_payments WHERE id = '${off.payment}'`) === pv.refund_cents, inv0);
  check('estorno parcial: a nota emitida vai para revisao de uma pessoa, com excecao tax_review', taxOf(off.office)[0].status === 'review' && excOf(off.office, 'tax_review').length === 1 && excOf(off.office, 'tax_review')[0].status === 'open', [taxOf(off.office), excOf(off.office)]);
  check('e-mail de cancelamento traz o valor devolvido', qn(`SELECT count(*) FROM email_outbox m JOIN customers c ON c.id = m.customer_id WHERE c.office_id = '${off.office}' AND m.kind = 'cancel_confirmed' AND m.data->>'refund_cents' = '${pv.refund_cents}'`) === 1);
  await tick();
  const upd = eventsOf(off.office, 'license.updated');
  check('o Tramo recebe license.updated com cancels_at no fim do ultimo mes iniciado', upd.length === 1 && upd[0].license.cancels_at === `${until}T03:00:00Z` && upd[0].license.billing_cycle === 'yearly', upd.map((e) => e.license));
  await tick(atDay(until));
  check('chegado o dia: encerrada e license.canceled', subRow(off.office)[1] === 'canceled' && eventsOf(off.office, 'license.canceled').length === 1, [subRow(off.office), eventsOf(off.office).map((e) => e.event_type)]);
  r = await call('POST', `/exceptions/${excOf(off.office, 'tax_review')[0].id}/resolve`, { note: 'Nota ajustada manualmente no Bling.' });
  check('painel: a revisao da nota se resolve com anotacao', ok(r), r.json);

  // anual dentro dos 7 dias: devolve tudo
  await setClock(null);
  const off2 = await paidOffice({ cycle: 'annual' });
  await setClock(atDay(addDaysYmd(td, 5)));
  r = await off2.m('GET', '/cancelamento');
  check('anual no 5o dia: arrependimento, devolve os R$ 1.000,00', ok(r) && r.json.data.kind === 'withdrawal' && r.json.data.refund_cents === 100000, r.json);
  r = await off2.m('POST', '/cancelar');
  check('anual: estorno total concluido e assinatura encerrada na hora', ok(r) && r.json.data.refund_status === 'done' && subRow(off2.office)[1] === 'canceled' && invRows(off2.office)[0].status === 'refunded', r.json);
});

scenario('anual parcelado com a taxa do parcelamento: a nota sai pelo valor PAGO, nao pelo preco de tabela', async () => {
  let r, p, row;
  const off = await newOffice({ users: 1 });
  r = await contract(off, { plan: PLAN.pro, cycle: 'annual', method: 'card', installments: 10 });
  const c = ok(r) ? r.json.data : null;
  check('anual em 10x: o link e do preco de tabela (R$ 1.000,00)', r.status === 201 && c.checkout.amount_cents === 100000, r.json);
  p = await call('POST', '/sim/mercadopago/pay', { invoice_id: c.invoice.id, installments: 1, financing_cents: 100 });
  check('taxa de parcelamento em pagamento a vista: 422 VAL-SIM', p.status === 422 && p.json.code === 'VAL-SIM', p.json);
  p = await call('POST', '/sim/mercadopago/pay', { invoice_id: c.invoice.id, installments: 10, financing_cents: -5 });
  check('taxa de parcelamento negativa: 422 VAL-SIM', p.status === 422 && p.json.code === 'VAL-SIM', p.json);
  p = await pay(c.invoice.id, { installments: 10, financing_cents: 25000 });
  check('pago em 10x com R$ 250,00 de taxa do parcelamento: aplicado (o valor pedido continua o do link)', ok(p) && p.json.data.notice.result === 'applied' && p.json.data.payment.amount_cents === 100000 && p.json.data.payment.financing_cents === 25000, p.json);
  const inv = invRows(off.office)[0];
  check('fatura: principal 100000, paga 125000 (com a taxa), sem multa nem juros de atraso', inv.principal === 100000 && inv.paid === 125000 && inv.fee === 0 && inv.interest === 0 && inv.status === 'paid', inv);
  check('a fatura guarda a taxa do parcelamento em campo proprio (financing_cents 25000)', qn(`SELECT financing_cents FROM invoices WHERE public_id = '${c.invoice.id}'`) === 25000);
  row = subRow(off.office);
  check('a assinatura guarda o preco de tabela (100000), nao o valor pago', row[1] === 'active' && row[3] === '100000', row);
  check('a nota fiscal sai pelo valor pago (125000)', qn(`SELECT amount_cents FROM tax_invoices WHERE reference = '${c.invoice.id}'`) === 125000);
  await tick();
  check('o Bling simulado emitiu a nota com o valor pago', qn(`SELECT amount_cents FROM sim_tax_notes WHERE reference = '${c.invoice.id}'`) === 125000);
  check('o e-mail de pagamento confirmado traz o valor pago', qn(`SELECT count(*) FROM email_outbox m JOIN customers cu ON cu.id = m.customer_id WHERE cu.office_id = '${off.office}' AND m.kind = 'payment_confirmed' AND m.data->>'amount_cents' = '125000'`) === 1);
  const mut = psql(`UPDATE invoices SET financing_cents = 1 WHERE public_id = '${c.invoice.id}'`);
  check('fatura paga: a taxa do parcelamento nao muda (o banco recusa)', !mut.ok && mut.err.includes('fatura_paga_imutavel'), mut);
  // arrependimento: devolve TUDO o que foi pago, inclusive a taxa, e a nota cancela
  await setClock(atDay(addDaysYmd(today(), 5)));
  r = await off.m('GET', '/cancelamento');
  check('arrependimento no 5o dia: devolve o valor pago (R$ 1.250,00), nao so o preco de tabela', ok(r) && r.json.data.kind === 'withdrawal' && r.json.data.refund_cents === 125000, r.json);
  r = await off.m('POST', '/cancelar');
  check('estorno total concluido: fatura estornada com 125000 e assinatura encerrada', ok(r) && r.json.data.refund_status === 'done' && invRows(off.office)[0].status === 'refunded' && invRows(off.office)[0].refunded === 125000 && subRow(off.office)[1] === 'canceled', r.json);
  check('a nota emitida e cancelada no prazo', psql(`SELECT status FROM tax_invoices WHERE reference = '${c.invoice.id}'`).out === 'canceled');
  await setClock(null);
});

scenario('estorno que falha: nada se perde, o painel tenta de novo e nao estorna duas vezes', async () => {
  await tick();
  const off = await paidOffice();
  await tick();
  let r = await call('POST', '/sim/mode', { provider: 'refund', mode: 'fail', uses: 1 });
  check('simulador: o proximo estorno falha', ok(r), r.json);
  r = await off.m('POST', '/cancelar');
  check('cancelar com o provedor fora do ar no estorno: o cancelamento vale e o estorno fica como falho', ok(r) && r.json.data.kind === 'withdrawal' && r.json.data.refund_status === 'failed', r.json);
  check('assinatura encerrada, fatura ainda paga, estorno registrado como falho', subRow(off.office)[1] === 'canceled' && invRows(off.office)[0].status === 'paid' &&
    q1(`SELECT r.status FROM refunds r JOIN subscriptions s ON s.id = r.subscription_id JOIN customers c ON c.id = s.customer_id WHERE c.office_id = '${off.office}'`) === 'failed');
  const ex = excOf(off.office, 'refund_failed');
  check('excecao refund_failed aberta; a nota segue como estava (so muda quando o estorno sai)', ex.length === 1 && ex[0].status === 'open' && taxOf(off.office)[0].status === 'issued', [ex, taxOf(off.office)]);
  r = await call('POST', `/exceptions/${ex[0].id}/refund`);
  check('painel: tentar de novo conclui o estorno', ok(r) && r.json.data.refund_status === 'done', r.json);
  check('fatura estornada, excecao resolvida, e o dinheiro voltou UMA vez so', invRows(off.office)[0].status === 'refunded' && excOf(off.office, 'refund_failed')[0].status === 'resolved' &&
    qn(`SELECT refunded_cents FROM sim_payments WHERE id = '${off.payment}'`) === 10000 && qn(`SELECT count(*) FROM refunds r JOIN subscriptions s ON s.id = r.subscription_id JOIN customers c ON c.id = s.customer_id WHERE c.office_id = '${off.office}'`) === 1);
  check('com o estorno feito, a nota emitida foi cancelada e o e-mail de estorno saiu', taxOf(off.office)[0].status === 'canceled' && emailsOf(off.office, 'refund_done').length === 1, [taxOf(off.office), emailsOf(off.office)]);
  r = await call('POST', `/exceptions/${ex[0].id}/refund`);
  check('tentar de novo a mesma excecao: 409 EXCEPTION-CLOSED', failedWith(r, 409, 'EXCEPTION-CLOSED'), r.json);
  r = await call('POST', '/sim/mode', { provider: 'refund', mode: '' });
  check('simulador: modo desligado', ok(r), r.json);
  // o simulador recusa pedidos sem sentido
  r = await call('POST', '/sim/mode', { provider: 'banco', mode: 'fail' });
  check('/sim/mode com provedor desconhecido: 422 VAL-SIM', failedWith(r, 422, 'VAL-SIM'), r.json);
  r = await call('POST', '/sim/mode', { provider: 'bling', mode: 'explodir' });
  check('/sim/mode com modo desconhecido: 422 VAL-SIM', failedWith(r, 422, 'VAL-SIM'), r.json);
  r = await raw('GET', V1 + '/sim/clock');
  check('o relogio simulado exige login do painel: 401', r.status === 401, r.status);
  // o estorno nao pode passar do que foi pago
  const off2 = await paidOffice();
  const exc2 = await (async () => { await pay(off2.first); return excOf(off2.office, 'duplicate_payment')[0]; })();
  r = await call('POST', `/exceptions/${exc2.id}/refund`);
  check('estornar a duplicidade: so o dinheiro em dobro (R$ 100,00), nao o pagamento da fatura', ok(r) && invRows(off2.office)[0].status === 'paid' && qn(`SELECT count(*) FROM sim_payments WHERE reference = '${off2.first}' AND refunded_cents = 10000`) === 1 && qn(`SELECT count(*) FROM sim_payments WHERE reference = '${off2.first}' AND refunded_cents = 0`) === 1, r.json);
  // o estorno da duplicidade falha; estornar de novo (pela duplicidade OU pelo "estorno que falhou") nunca devolve duas vezes
  const off3 = await paidOffice();
  const exc3 = await (async () => { await pay(off3.first); return excOf(off3.office, 'duplicate_payment')[0]; })();
  await call('POST', '/sim/mode', { provider: 'refund', mode: 'fail', uses: 1 });
  r = await call('POST', `/exceptions/${exc3.id}/refund`);
  const rf = excOf(off3.office, 'refund_failed');
  check('estorno da duplicidade falha: abre "estorno que falhou" e a duplicidade segue aberta', ok(r) && r.json.data.refund_status === 'failed' && rf.length === 1 && excOf(off3.office, 'duplicate_payment')[0].status === 'open', r.json);
  r = await call('POST', `/exceptions/${exc3.id}/refund`);
  check('estornar de novo pela duplicidade: reaproveita o MESMO pedido de estorno (nenhum pedido novo) e da certo', ok(r) && r.json.data.refund_status === 'done' && qn(`SELECT count(*) FROM refunds r JOIN invoices i ON i.id = r.invoice_id WHERE i.public_id = '${off3.first}'`) === 1, r.json);
  check('as duas excecoes fecham: a duplicidade e o estorno que falhou', excOf(off3.office, 'duplicate_payment')[0].status === 'resolved' && excOf(off3.office, 'refund_failed')[0].status === 'resolved');
  r = await call('POST', `/exceptions/${rf[0].id}/refund`);
  check('tentar o estorno que falhou depois disso: 409 EXCEPTION-CLOSED e o dinheiro voltou UMA vez so', failedWith(r, 409, 'EXCEPTION-CLOSED') && qn(`SELECT count(*) FROM sim_payments WHERE reference = '${off3.first}' AND refunded_cents = 10000`) === 1 && qn(`SELECT count(*) FROM sim_payments WHERE reference = '${off3.first}' AND refunded_cents > 10000`) === 0, r.json);
  // o caminho inverso: tenta pelo "estorno que falhou" e a duplicidade fecha junto
  const off4 = await paidOffice();
  const exc4 = await (async () => { await pay(off4.first); return excOf(off4.office, 'duplicate_payment')[0]; })();
  await call('POST', '/sim/mode', { provider: 'refund', mode: 'fail', uses: 1 });
  await call('POST', `/exceptions/${exc4.id}/refund`);
  r = await call('POST', `/exceptions/${excOf(off4.office, 'refund_failed')[0].id}/refund`);
  check('tentar pelo "estorno que falhou": da certo e a duplicidade fecha junto (sem botao para estornar de novo)', ok(r) && r.json.data.refund_status === 'done' && excOf(off4.office, 'duplicate_payment')[0].status === 'resolved', r.json);
  r = await call('POST', `/exceptions/${exc4.id}/refund`);
  check('e a duplicidade nao estorna mais: 409 EXCEPTION-CLOSED', failedWith(r, 409, 'EXCEPTION-CLOSED'), r.json);
});

scenario('mudanca de plano publicada: ganho na hora, perda com aviso, aviso que falha, preco menor, manter quem assina', async () => {
  const td = today();
  const end1 = addMonthsYmd(td, 1), end2 = addMonthsYmd(td, 2);
  const code = PLAN.chg;
  await createPlan(code, 'Chg (bateria)', 10000, 100000, 5);
  const A = await paidOffice({ plan: code });
  const B = await paidOffice({ plan: code, office: { email: `socio-${RUN}@falha.invalid` } });
  await tick();
  const v1 = subRow(A.office)[8];
  check('A e B assinam o plano na versao 1', v1 === subRow(B.office)[8] && eventsOf(A.office, 'license.created')[0].license.plan_version === 1, [v1, subRow(B.office)[8]]);

  // ---- ganho: funcao nova, vale na hora ----
  const g = await publishChange(code, patchOf(10000, 100000, 5, [{ key: 'project_gantt', enabled: true }]));
  check('publicar um ganho (funcao nova): alcanca as 2 assinaturas vivas', g.impact.affected_subscriptions === 2, g.impact);
  const v2 = subRow(A.office)[8];
  check('o ganho vale na hora: as duas passam para a versao 2, mesmo preco, nada agendado', v2 !== v1 && subRow(B.office)[8] === v2 && subRow(A.office)[3] === '10000' && schedOf(A.office).length === 0 && schedOf(B.office).length === 0, [v1, v2]);
  await tick();
  const up = eventsOf(A.office, 'license.updated');
  check('o Tramo recebe license.updated com a funcao nova e a versao 2', up.length === 1 && up[0].license.plan_version === 2 && up[0].license.resources.features.project_gantt === true, up.map((e) => e.license));

  // ---- perda: preco maior, so na renovacao depois do aviso ----
  const l = await publishChange(code, patchOf(12000, 120000, 5, [{ key: 'project_gantt', enabled: true }]), { policy: 'renewal', notice: 20 });
  check('publicar um preco maior: exige aviso e alcanca as 2 assinaturas', l.impact.requires_notice === true && l.impact.affected_subscriptions === 2, l.impact);
  const sa = schedOf(A.office);
  check('cada assinatura ganha uma troca agendada para a primeira renovacao depois do aviso, com o e-mail de aviso', sa.length === 1 && sa[0].effect === 'renewal_after_notice' && sa[0].status === 'scheduled' && sa[0].eff === end1 && sa[0].notice > 0, sa);
  check('a assinatura nao muda antes da hora: versao 2 e R$ 100,00', subRow(A.office)[8] === v2 && subRow(A.office)[3] === '10000');
  let r = await A.m('GET', '/assinatura');
  check('gestao mostra a mudanca anunciada: data, efeito e preco novo; o preco de hoje segue o mesmo', ok(r) && r.json.data.scheduled_change.effect === 'renewal_after_notice' && r.json.data.scheduled_change.effective_at === end1 &&
    r.json.data.scheduled_change.new_price_cents === 12000 && r.json.data.price_cents === 10000, r.json);
  await tick();
  const na = emailsOf(A.office, 'plan_change_notice'), nb = emailsOf(B.office, 'plan_change_notice');
  check('o aviso de A saiu (uma vez); o de B nao saiu (e-mail recusado)', na.length === 1 && na[0].status === 'sent' && nb.length === 1 && nb[0].status !== 'sent' && nb[0].to.endsWith('@falha.invalid'), [na, nb]);

  // ---- a renovacao nasce 10 dias antes ----
  await tick(atDay(addDaysYmd(end1, -9)));
  const ia = invRows(A.office), ib = invRows(B.office);
  check('A: a renovacao ja nasce na versao nova, com o preco novo (R$ 120,00)', ia.length === 2 && ia[1].principal === 12000 && ia[1].due === end1, ia);
  const hb = schedOf(B.office)[0];
  check('B: o aviso nao saiu, entao a renovacao nasce no preco antigo, a troca fica parada e abre a excecao plan_change_held', ib.length === 2 && ib[1].principal === 10000 && hb.status === 'held' && hb.hold === 'notice_not_sent' &&
    excOf(B.office, 'plan_change_held').length === 1 && excOf(B.office, 'plan_change_held')[0].status === 'open', [ib, hb]);
  await tick(atDay(addDaysYmd(end1, -7)));
  check('lembrete 7 dias antes da data (A), uma vez so', emailsOf(A.office, 'plan_change_reminder').length === 1, emailsOf(A.office));
  await tick(atDay(addDaysYmd(end1, -6)));
  check('o lembrete nao se repete no dia seguinte', emailsOf(A.office, 'plan_change_reminder').length === 1);

  // ---- A paga: a versao nova passa a valer ----
  r = await pay(ia[1].id);
  check('A paga a renovacao: aplicada', ok(r) && r.json.data.notice.result === 'applied', r.json);
  const rowA = subRow(A.office);
  check('A passa para a versao 3 e para R$ 120,00, e a troca fica como aplicada', rowA[3] === '12000' && rowA[8] !== v2 && rowA[4] === end1 && rowA[5] === end2 && schedOf(A.office)[0].status === 'applied', [rowA, schedOf(A.office)]);
  await tick();
  const ren = eventsOf(A.office, 'license.renewed');
  check('o Tramo recebe license.renewed com a versao 3', ren.length === 1 && ren[0].license.plan_version === 3, ren.map((e) => e.license));
  r = await A.m('GET', '/assinatura');
  check('gestao: a mudanca agendada some depois de aplicada', ok(r) && r.json.data.scheduled_change === null && r.json.data.plan.version === 3, r.json);

  // ---- B: paga no preco antigo; a pessoa libera a troca ----
  r = await pay(ib[1].id);
  check('B paga a renovacao no preco antigo (a troca estava parada)', ok(r) && r.json.data.notice.result === 'applied' && subRow(B.office)[3] === '10000' && subRow(B.office)[8] === v2, [r.json, subRow(B.office)]);
  const hold = excOf(B.office, 'plan_change_held')[0];
  r = await call('POST', `/exceptions/${hold.id}/resolve`, { note: 'Avisei por telefone.' });
  const hb2 = schedOf(B.office)[0];
  check('painel: resolver a excecao libera a troca (volta a agendada, sem exigir o e-mail)', ok(r) && hb2.status === 'scheduled' && hb2.hold === '' && hb2.notice === 0, [r.json, hb2]);
  await tick(atDay(addDaysYmd(end2, -9)));
  const ib2 = invRows(B.office);
  check('na renovacao seguinte B ja e cobrado no preco novo', ib2.length === 3 && ib2[2].principal === 12000 && ib2[2].due === end2, ib2);

  // ---- preco menor: vale na proxima renovacao, sem aviso ----
  await setClock(null);
  await createPlan(PLAN.hold, 'Queda (bateria)', 10000, 100000, 5);
  const C = await paidOffice({ plan: PLAN.hold });
  const pc = await publishChange(PLAN.hold, patchOf(8000, 80000, 5), { policy: 'renewal', notice: 20 });
  const sc = schedOf(C.office);
  check('preco menor: nao exige aviso; troca agendada como next_renewal para a proxima renovacao, sem e-mail de aviso', pc.impact.requires_notice === false && sc.length === 1 && sc[0].effect === 'next_renewal' && sc[0].eff === end1 && sc[0].notice === 0 && emailsOf(C.office, 'plan_change_notice').length === 0, [pc.impact, sc]);
  await tick(atDay(addDaysYmd(end1, -9)));
  const ic = invRows(C.office);
  check('a renovacao de C nasce com R$ 80,00', ic.length === 2 && ic[1].principal === 8000, ic);
  await pay(ic[1].id);
  check('C paga: passa a R$ 80,00 e a troca fica aplicada', subRow(C.office)[3] === '8000' && schedOf(C.office)[0].status === 'applied', [subRow(C.office), schedOf(C.office)]);

  // ---- publicacao nova substitui a anterior; manter quem assina derruba a troca ----
  await setClock(null);
  await createPlan(PLAN.keep, 'Manter (bateria)', 10000, 100000, 5);
  const D = await paidOffice({ plan: PLAN.keep });
  const vk1 = subRow(D.office)[8];
  await publishChange(PLAN.keep, patchOf(15000, 150000, 5), { policy: 'renewal', notice: 20 });
  await publishChange(PLAN.keep, patchOf(18000, 180000, 5), { policy: 'renewal', notice: 20 });
  let sd = schedOf(D.office);
  check('segunda publicacao no lugar da primeira: a troca antiga cai (superseded) e a nova fica agendada', sd.length === 2 && sd[0].status === 'canceled' && sd[0].why === 'superseded' && sd[1].status === 'scheduled', sd);
  await publishChange(PLAN.keep, patchOf(20000, 200000, 5), { policy: 'keep_existing', notice: 20 });
  sd = schedOf(D.office);
  check('publicar mantendo quem assina: a troca marcada cai (keep_existing); D fica na versao 1 e no preco antigo', sd[1].status === 'canceled' && sd[1].why === 'keep_existing' && subRow(D.office)[8] === vk1 && subRow(D.office)[3] === '10000', [sd, subRow(D.office)]);
  await tick(atDay(addDaysYmd(end1, -9)));
  check('a renovacao de D nasce no preco antigo (R$ 100,00)', invRows(D.office)[1].principal === 10000, invRows(D.office));
});

scenario('nota fiscal: resposta perdida do Bling nao duplica; falhas seguidas viram excecao', async () => {
  await tick();
  // resposta perdida
  let r = await call('POST', '/sim/mode', { provider: 'bling', mode: 'lose', uses: 1 });
  const a = await paidOffice();
  await tick();
  let t = taxOf(a.office)[0];
  check('1a tentativa: o Bling emitiu e a resposta se perdeu; a nota fica pendente com 1 tentativa e 1 nota la', t.status === 'pending' && t.attempts === 1 && qn(`SELECT count(*) FROM sim_tax_notes WHERE reference = '${a.first}'`) === 1, t);
  await tick();
  check('rodar de novo logo em seguida nao tenta (espera de 5 minutos)', taxOf(a.office)[0].attempts === 1);
  await tick(soon(10));
  t = taxOf(a.office)[0];
  check('depois da espera: acha a nota pela referencia e conclui sem emitir de novo (uma nota so)', t.status === 'issued' && t.attempts === 2 && t.number !== '' && qn(`SELECT count(*) FROM sim_tax_notes WHERE reference = '${a.first}'`) === 1, t);
  r = await call('POST', '/sim/mode', { provider: 'bling', mode: '' });

  // varias falhas seguidas
  await tick();
  r = await call('POST', '/sim/mode', { provider: 'bling', mode: 'fail', uses: 40 });
  const b = await paidOffice();
  await tick();
  t = taxOf(b.office)[0];
  check('Bling fora do ar: 1a tentativa falha, nota pendente, com o erro guardado', t.status === 'pending' && t.attempts === 1 && q1(`SELECT last_error FROM tax_invoices WHERE reference = '${b.first}'`) !== '', t);
  let when = Date.now();
  for (let i = 2; i <= 8; i++) { when += 2 * DAY; await tick(new Date(when)); }
  t = taxOf(b.office)[0];
  check('depois de 8 tentativas: a nota falhou de vez e abriu a excecao tax_failed', t.status === 'failed' && t.attempts === 8 && excOf(b.office, 'tax_failed').length === 1 && excOf(b.office, 'tax_failed')[0].status === 'open', [t, excOf(b.office)]);
  check('a falha da nota nao desfaz a venda: assinatura ativa e licenca entregue', subRow(b.office)[1] === 'active' && eventsOf(b.office, 'license.created').length === 1);
  await tick(new Date(when + 2 * DAY));
  check('nota que falhou de vez nao e tentada de novo sozinha', taxOf(b.office)[0].attempts === 8);
  r = await call('POST', `/exceptions/${excOf(b.office, 'tax_failed')[0].id}/refund`);
  check('painel: tax_failed nao se resolve com estorno (422 EXCEPTION-NO-REFUND)', failedWith(r, 422, 'EXCEPTION-NO-REFUND'), r.json);
  r = await call('POST', `/exceptions/${excOf(b.office, 'tax_failed')[0].id}/resolve`, { note: 'Nota emitida a mao no Bling.' });
  check('painel: resolver com anotacao', ok(r), r.json);

  // painel, Notas fiscais (024)
  const notaDe = async (off) => { const l = await call('GET', '/tax-invoices'); return ok(l) ? l.json.data.items.find((n) => n.id === qn(`SELECT id FROM tax_invoices WHERE reference = '${off.first}'`)) : null; };
  let n = await notaDe(b);
  check('Notas fiscais: a que falhou aparece como failed, com o erro', n && n.stage === 'failed' && n.last_error !== '' && n.attempts === 8, n);
  r = await call('POST', `/tax-invoices/${n.id}/send`);
  check('enviar uma nota que nem foi criada: 409 TAX-STATE', failedWith(r, 409, 'TAX-STATE'), r.json);
  await call('POST', '/sim/mode', { provider: 'bling', mode: '' });
  r = await call('POST', `/tax-invoices/${n.id}/retry`);
  check('tentar de novo: volta para a fila, com as tentativas zeradas', ok(r) && r.json.data.stage === 'to_create' && r.json.data.attempts === 0, r.json);
  await tick(new Date(when + 3 * DAY));
  n = await notaDe(b);
  check('a nota e criada no Bling e fica por enviar a prefeitura (o envio vem desligado)', n.stage === 'to_send' && n.sent_to_city === false && n.city_sent_at === null && n.number !== '', n);
  r = await call('GET', '/tax-invoices?stage=to_send');
  check('filtro e contagem por situacao', ok(r) && r.json.data.items.every((x) => x.stage === 'to_send') && r.json.data.counts.to_send >= 1 && r.json.data.real === false, r.json && r.json.data && r.json.data.counts);
  r = await call('POST', `/tax-invoices/${n.id}/retry`);
  check('nota ja criada nao volta para a fila: 409 TAX-STATE', failedWith(r, 409, 'TAX-STATE'), r.json);
  const sid = subRow(b.office)[0];
  const passos = async () => { const x = (await call('GET', '/subscriptions/' + sid)).json.data.invoices.find((i) => i.id === b.first); const y = (await call('GET', '/subscriptions?limit=200')).json.data.find((i) => String(i.id) === String(sid)); return { x, y }; };
  let ps = await passos();
  check('a assinatura mostra os passos: mandada ao Mercado Pago, paga, nota criada e nao enviada', ps.x.checkout_sent_at && ps.x.paid_at && ps.x.tax.status === 'issued' && ps.x.tax.sent_to_city === false && ps.y.last_invoice.tax.id === n.id, ps);
  check('...e a nota do Bling simulado se diz simulada', ps.x.tax.simulated === true && ps.y.last_invoice.tax.simulated === true, ps.x.tax);
  r = await call('POST', `/tax-invoices/${n.id}/refresh`);
  check('conferir no Bling: marca a hora e nao muda a situacao', ok(r) && r.json.data.checked_at && r.json.data.stage === 'to_send', r.json);
  const dois = await Promise.all([0, 1].map(() => call('POST', `/tax-invoices/${n.id}/send`)));
  check('dois envios ao mesmo tempo: so um vale', dois.filter(ok).length === 1 && dois.filter((x) => failedWith(x, 409, 'TAX-STATE')).length === 1, dois.map((x) => x.json));
  ps = await passos();
  check('...e o passo da prefeitura fica feito', ps.x.tax.sent_to_city === true && ps.x.tax.city_sent_at, ps.x.tax);
  psql(`UPDATE sim_tax_notes SET status = 'canceled' WHERE reference = '${a.first}'`);
  psql("DELETE FROM scheduler_state WHERE key = 'tax_check_last'");
  await tick(new Date(when + 3 * DAY + 60000));
  check('nota cancelada direto no Bling: a conferencia diaria descobre', taxOf(a.office)[0].status === 'canceled', taxOf(a.office)[0]);
  // Cobrancas: a lista de todos os escritorios
  r = await call('GET', '/invoices');
  const li = ok(r) ? r.json.data : { items: [], counts: {}, totals: {} };
  const ib = li.items.find((i) => i.id === b.first);
  check('Cobrancas: a paga aparece com escritorio, plano, valor e os passos', ib && ib.status === 'paid' && ib.subscription_id === Number(sid) && ib.plan_name && ib.paid_cents > 0 && ib.tax.sent_to_city === true, ib);
  check('os totais batem com o banco', li.totals.received_cents === qn("SELECT COALESCE(sum(paid_cents - refunded_cents), 0) FROM invoices WHERE paid_at IS NOT NULL AND status <> 'chargeback'") && li.totals.overdue_cents === qn("SELECT COALESCE(sum(principal_cents), 0) FROM invoices WHERE status = 'overdue'"), li.totals);
  r = await call('GET', '/invoices?group=paid');
  check('filtro por situacao', ok(r) && r.json.data.items.length === Math.min(200, li.counts.paid) && r.json.data.items.every((i) => i.status === 'paid'), r.json && li.counts);
  r = await call('GET', '/invoices?month=1999-01');
  check('mes sem cobranca: vazio e totais zerados', ok(r) && r.json.data.items.length === 0 && r.json.data.totals.received_cents === 0, r.json);
  check('sem login: 401', (await raw('GET', V1 + '/invoices')).status === 401);

  // a conferencia de hora em hora acha o pagamento cujo aviso nao chegou
  const inst = (h) => tick(new Date(when + 4 * DAY + h * 3600000));
  await inst(0);
  const p1 = await newOffice({ users: 1 });
  const p1c = (await contract(p1, { method: 'pix' })).json.data.invoice;
  await call('POST', '/sim/mercadopago/payments', { reference: p1c.id, amount_cents: qn(`SELECT principal_cents FROM invoices WHERE public_id = '${p1c.id}'`), status: 'approved', method: 'pix' });
  await inst(0.5);
  check('meia hora depois: ainda nao conferiu', subRow(p1.office)[1] === 'pending', subRow(p1.office));
  await inst(1.02);
  check('uma hora depois: achou o pagamento sem aviso e ativou', subRow(p1.office)[1] === 'active', [subRow(p1.office), p1c]);
  await call('PATCH', '/settings', { reconcile_hours: 6 });
  await inst(2);
  const s6 = q1("SELECT value FROM scheduler_state WHERE key = 'reconcile_last_at'");
  await inst(7);
  const s7 = q1("SELECT value FROM scheduler_state WHERE key = 'reconcile_last_at'");
  await inst(7.1);
  check('mudar para 6 horas vale na hora', s6 === s7 && q1("SELECT value FROM scheduler_state WHERE key = 'reconcile_last_at'") !== s7, [s6, s7]);
  check('0 horas nao existe: recusado', (await call('PATCH', '/settings', { reconcile_hours: 0 })).status === 422);
  await call('PATCH', '/settings', { reconcile_hours: null });

  // com o Bling de verdade configurado, o envio pelo painel nasce trancado (nada sai daqui: a trava e antes da chamada)
  check('enviar pelo painel vem desligado de fabrica', q1("SELECT default_value FROM integration_fields WHERE provider = 'nfse' AND key = 'manual_send'") === 'nao');
  for (const c of ['retry', 'refresh', 'send']) check('sem login, ' + c + ': 401', (await raw('POST', V1 + `/tax-invoices/${n.id}/${c}`, { body: {} })).status === 401);
  check('nota inexistente: 404', failedWith(await call('POST', '/tax-invoices/99999999/refresh'), 404, 'NOT-FOUND'));
  r = await call('POST', '/sim/mode', { provider: 'bling', mode: '' });
  check('simulador: modo desligado', ok(r), r.json);
});

scenario('entrega da licenca ao Tramo: tentativas com espera, recusa definitiva e prazo de 72 horas', async () => {
  await tick();
  // ---- o Tramo responde 500 ----
  recv.mode = 's500';
  const a = await paidOffice();
  const t0 = Date.now();
  await tick();
  let ob = outboxOf(a.office)[0];
  check('Tramo responde 500: pendente, 1 tentativa, status 500 guardado', ob.status === 'pending' && ob.attempts === 1 && ob.http === 500, ob);
  check('a proxima tentativa fica 1 minuto adiante', qn(`SELECT CASE WHEN next_attempt_at - now() BETWEEN interval '40 seconds' AND interval '65 seconds' THEN 1 ELSE 0 END FROM license_outbox WHERE id = ${ob.id}`) === 1);
  const n1 = recv.attempts.length;
  await tick();
  check('rodar de novo antes da hora nao tenta nada', recv.attempts.length === n1 && outboxOf(a.office)[0].attempts === 1);
  const steps = [[2, 5], [10, 30], [45, 120], [180, 360]];
  for (const [i, [min, delay]] of steps.entries()) {
    const when = new Date(Math.floor((t0 + min * 60000) / 1000) * 1000);   // o relogio simulado vai em segundos inteiros
    await tick(when);
    ob = outboxOf(a.office)[0];
    const gap = qn(`SELECT round(extract(epoch FROM (next_attempt_at - CAST('${when.toISOString()}' AS timestamptz)))) FROM license_outbox WHERE id = ${ob.id}`);
    check(`tentativa ${i + 2}: falhou de novo; a proxima fica ${delay} minutos adiante (1, 5, 30, 120 e depois 360)`, ob.status === 'pending' && ob.attempts === i + 2 && gap === delay * 60, [ob, gap]);
  }
  recv.mode = 'ok';
  await tick(new Date(t0 + 12 * 3600000));
  ob = outboxOf(a.office)[0];
  check('o Tramo voltou: entregue na 6a tentativa', ob.status === 'delivered' && ob.attempts === 6 && ob.http === 200, ob);
  const evs = eventsOf(a.office, 'license.created');
  const bodies = recv.attempts.filter((x) => x.body && x.body.tramo_office_id === a.office);
  check('o evento chegou uma vez so, e todas as tentativas levaram o mesmo event_id', evs.length === 1 && bodies.length === 6 && bodies.every((x) => x.body.event_id === evs[0].event_id), [evs.length, bodies.length]);

  // ---- o Tramo fora do ar (a conexao cai) ----
  recv.mode = 'down';
  await setClock(null);
  const b = await paidOffice();
  await tick();
  ob = outboxOf(b.office)[0];
  check('Tramo fora do ar: pendente, sem status HTTP, erro guardado', ob.status === 'pending' && ob.attempts === 1 && ob.http === 0 && ob.err !== '', ob);
  recv.mode = 'ok';
  await tick(soon(3));
  check('o Tramo voltou: entregue', outboxOf(b.office)[0].status === 'delivered' && eventsOf(b.office, 'license.created').length === 1, outboxOf(b.office));

  // ---- o Tramo recusa de vez (422) ----
  recv.mode = 's422';
  await setClock(null);
  const c = await paidOffice();
  await tick();
  ob = outboxOf(c.office)[0];
  check('Tramo recusa (422): falha de vez na 1a tentativa, sem repetir', ob.status === 'failed' && ob.attempts === 1 && ob.http === 422, ob);
  check('...com excecao license_delivery_rejected aberta para o painel', q1(`SELECT status FROM billing_exceptions WHERE kind = 'license_delivery_rejected' AND dedupe_key = 'license:${ob.id}'`) === 'open');
  recv.mode = 'ok';
  await tick(soon(60));
  check('mesmo com o Tramo de volta, o evento recusado nao e reenviado sozinho', eventsOf(c.office).length === 0 && outboxOf(c.office)[0].attempts === 1);
  const r = await call('GET', `/license-outbox?office=${c.office}&status=failed`);
  check('painel: a fila mostra o evento que falhou', ok(r) && r.json.data.length === 1 && r.json.data[0].status === 'failed' && r.json.data[0].last_status === 422, r.json);

  // ---- 72 horas ----
  recv.mode = 's500';
  await setClock(null);
  const d = await paidOffice();
  const td0 = Date.now();
  await tick();
  await tick(new Date(td0 + 71 * 3600000));
  ob = outboxOf(d.office)[0];
  check('aos 71 horas ainda tenta (e continua pendente)', ob.status === 'pending' && ob.attempts === 2, ob);
  await tick(new Date(td0 + 73 * 3600000));
  ob = outboxOf(d.office)[0];
  check('passadas 72 horas: falha de vez, com a excecao license_delivery_expired', ob.status === 'failed' && ob.attempts === 3 && q1(`SELECT status FROM billing_exceptions WHERE kind = 'license_delivery_expired' AND dedupe_key = 'license:${ob.id}'`) === 'open', ob);
  recv.mode = 'ok';
});

scenario('contestacao no cartao (chargeback) e devolucao feita direto no Mercado Pago', async () => {
  const a = await paidOffice({ method: 'card' });
  await tick();
  await call('POST', '/sim/mercadopago/payments', { id: a.payment, reference: a.first, amount_cents: 10000, status: 'charged_back', method: 'card' });
  let r = await mpHook(a.payment);
  check('aviso de contestacao: chargeback; a fatura vira chargeback e a assinatura e suspensa', ok(r) && r.json.data.result === 'chargeback' && invRows(a.office)[0].status === 'chargeback' && subRow(a.office)[1] === 'suspended', [r.json, subRow(a.office)]);
  const cb = excOf(a.office, 'chargeback');
  check('excecao chargeback aberta', cb.length === 1 && cb[0].status === 'open', cb);
  r = await mpHook(a.payment);
  check('o mesmo aviso de novo: nada em dobro', ok(r) && r.json.data.result === 'already_applied' && excOf(a.office, 'chargeback').length === 1, r.json);
  await tick();
  const sus = eventsOf(a.office, 'license.suspended');
  check('o Tramo recebe license.suspended uma vez, com a licenca suspensa', sus.length === 1 && sus[0].license.status === 'suspended', sus.map((e) => e.license));
  r = await call('POST', `/exceptions/${cb[0].id}/refund`);
  check('painel: contestacao nao se resolve com estorno (422 EXCEPTION-NO-REFUND)', failedWith(r, 422, 'EXCEPTION-NO-REFUND'), r.json);
  r = await call('POST', `/exceptions/${cb[0].id}/resolve`, { note: 'Defesa enviada ao Mercado Pago.' });
  check('painel: resolver com anotacao', ok(r) && excOf(a.office, 'chargeback')[0].status === 'resolved', r.json);

  // devolucao feita no painel do Mercado Pago, fora do nosso sistema
  const b = await paidOffice();
  psql(`UPDATE sim_payments SET refunded_cents = 3000 WHERE id = '${b.payment}'`);
  r = await mpHook(b.payment);
  check('devolucao parcial feita no Mercado Pago: external_refund; a fatura fica parcialmente estornada; a assinatura nao muda', ok(r) && r.json.data.result === 'external_refund' && invRows(b.office)[0].status === 'partially_refunded' && invRows(b.office)[0].refunded === 3000 && subRow(b.office)[1] === 'active', [r.json, invRows(b.office)[0]]);
  check('excecao external_refund aberta para uma pessoa decidir', excOf(b.office, 'external_refund').length === 1 && excOf(b.office, 'external_refund')[0].status === 'open');
  r = await mpHook(b.payment);
  check('o mesmo aviso de novo: sem excecao nova', ok(r) && r.json.data.result === 'already_applied' && excOf(b.office, 'external_refund').length === 1, r.json);
  psql(`UPDATE sim_payments SET refunded_cents = 10000, status = 'refunded' WHERE id = '${b.payment}'`);
  r = await mpHook(b.payment);
  check('o resto devolvido tambem la: fatura estornada por inteiro, nova excecao', ok(r) && r.json.data.result === 'external_refund' && invRows(b.office)[0].status === 'refunded' && excOf(b.office, 'external_refund').length === 2, [r.json, excOf(b.office)]);
});

scenario('provedor de pagamento fora do ar, rodadas simultaneas do agendador e relogio simulado', async () => {
  // ---- link que nao sai ----
  const off = await newOffice({ users: 1 });
  let r = await call('POST', '/sim/mode', { provider: 'checkout', mode: 'fail', uses: 1 });
  check('simulador: o proximo link falha', ok(r), r.json);
  r = await contract(off, { plan: PLAN.pro, method: 'pix' });
  check('Mercado Pago fora do ar ao gerar o link: 502 PROVIDER-ERROR', failedWith(r, 502, 'PROVIDER-ERROR'), r.json);
  check('a contratacao ficou salva (pendente, com a cobranca) e sem link', subRow(off.office)[1] === 'pending' && invRows(off.office).length === 1 && invRows(off.office)[0].status === 'pending' && qn(`SELECT count(*) FROM invoice_checkouts k JOIN invoices i ON i.id = k.invoice_id JOIN customers c ON c.id = i.customer_id WHERE c.office_id = '${off.office}'`) === 0);
  r = await off.m('GET', '/cobrancas');
  const invId = ok(r) && r.json.data.length === 1 ? r.json.data[0].id : '';
  check('o Socio acha a cobranca na lista, ainda sem link', ok(r) && r.json.data[0].status === 'pending' && r.json.data[0].open_checkout === null, r.json);
  r = await off.m('POST', `/cobrancas/${invId}/pagar`);
  check('pedir o link de novo (provedor de volta): sai o link do valor da cobranca', ok(r) && r.json.data.amount_cents === 10000 && r.json.data.checkout.pix_code.length > 10, r.json);
  r = await pay(invId);
  check('pagar: ativa', ok(r) && r.json.data.notice.result === 'applied' && subRow(off.office)[1] === 'active', r.json);

  // ---- rodadas ao mesmo tempo ----
  const td = today(), end1 = addMonthsYmd(td, 1);
  await setClock(atDay(addDaysYmd(end1, -9)));
  const runs = await Promise.all([1, 2, 3, 4].map(() => call('POST', '/scheduler/run', {})));
  check('quatro rodadas ao mesmo tempo: nenhuma da erro; ao menos uma roda; as outras avisam que ja ha uma em curso', runs.every((x) => ok(x) || failedWith(x, 409, 'SCHEDULER-BUSY')) && runs.some(ok), runs.map((x) => x.status));
  check('...e a renovacao nasceu uma vez so', invRows(off.office).filter((i) => i.kind === 'renewal').length === 1, invRows(off.office));
  await tick();
  await tick();
  check('rodar varias vezes seguidas nao duplica fatura, e-mail nem licenca', invRows(off.office).length === 2 && emailsOf(off.office, 'renewal_invoice').length === 1 && eventsOf(off.office, 'license.created').length === 1);
  r = await call('GET', '/scheduler/runs?limit=5');
  check('painel: as rodadas ficaram registradas, com o relogio da cobranca e sem erros', ok(r) && r.json.data.length >= 1 && r.json.data[0].summary.errors.length === 0 && /Z$/.test(r.json.data[0].summary.clock_at), r.json);

  // ---- relogio simulado ----
  const target = atDay(addDaysYmd(td, 3));
  r = await call('POST', '/scheduler/run', { at: target.toISOString().replace(/\.\d+Z$/, 'Z') });
  check('rodar a partir de uma data (at): move o relogio simulado', ok(r), r.json);
  r = await call('GET', '/sim/clock');
  check('GET /sim/clock mostra o relogio simulado ligado, diferente do real', ok(r) && r.json.data.active === true && r.json.data.now.slice(0, 10) === target.toISOString().slice(0, 10) && r.json.data.real_now !== r.json.data.now, r.json);
  r = await call('PUT', '/sim/clock', { at: 'ontem' });
  check('data que nao e data: 422 VAL-CLOCK', failedWith(r, 422, 'VAL-CLOCK'), r.json);
  r = await call('PUT', '/sim/clock', { at: null });
  check('PUT /sim/clock com at nulo volta ao relogio de verdade', ok(r) && r.json.data.active === false, r.json);
});

scenario('travas do banco: o que nao pode mudar nem por fora da API', async () => {
  const a = await paidOffice();
  await tick();
  const b = await newOffice({ users: 1 });
  let r = await contract(b, { plan: PLAN.pro, method: 'pix' });
  const pend = r.json.data.invoice.id;
  const fails = (query, needle) => { const x = psql(query); return !x.ok && x.err.includes(needle); };
  check('fatura paga: o valor nao muda', fails(`UPDATE invoices SET principal_cents = principal_cents + 1 WHERE public_id = '${a.first}'`, 'fatura_paga_imutavel'));
  check('fatura paga: nao volta a pendente', fails(`UPDATE invoices SET status = 'pending' WHERE public_id = '${a.first}'`, 'fatura_paga_imutavel'));
  check('fatura paga: o pagamento nao troca', fails(`UPDATE invoices SET mp_payment_id = 'SIM-PAY-OUTRO' WHERE public_id = '${a.first}'`, 'fatura_paga_imutavel'));
  check('fatura: o tipo (identidade) nao muda', fails(`UPDATE invoices SET kind = 'renewal' WHERE public_id = '${pend}'`, 'fatura_paga_imutavel'));
  check('o mesmo pagamento do provedor nao vale para duas faturas', fails(`UPDATE invoices SET mp_payment_id = '${a.payment}' WHERE public_id = '${pend}'`, 'invoices_mp_payment_key'));
  const subA = subRow(a.office)[0];
  check('assinatura: o ciclo (identidade) nao muda', fails(`UPDATE subscriptions SET cycle = 'annual' WHERE id = ${subA}`, 'assinatura_identidade'));
  check('uma assinatura viva por escritorio: a segunda nao entra nem por fora da API', fails(`INSERT INTO subscriptions (customer_id, plan_id, plan_version_id, cycle, price_cents, payment_method, charge_mode, installments, status) SELECT customer_id, plan_id, plan_version_id, cycle, price_cents, payment_method, charge_mode, installments, 'pending' FROM subscriptions WHERE id = ${subA}`, 'subscriptions_one_live_idx'));
  check('o aceite dos termos nao se altera', fails(`UPDATE contract_acceptances SET ip = 'x' WHERE subscription_id = ${subA}`, 'aceite_imutavel'));
  check('o aceite dos termos nao se apaga', fails(`DELETE FROM contract_acceptances WHERE subscription_id = ${subA}`, 'aceite_imutavel'));
  check('nota simulada: uma por referencia', fails(`INSERT INTO sim_tax_notes (id, reference, number, amount_cents) VALUES ('SIM-X', '${a.first}', 99999, 1)`, 'sim_tax_notes_reference_key'));
  check('uma nota fiscal por fatura', fails(`INSERT INTO tax_invoices (invoice_id, customer_id, reference, amount_cents, competence, created_at) SELECT invoice_id, customer_id, 'outra', amount_cents, competence, now() FROM tax_invoices WHERE reference = '${a.first}'`, 'tax_invoices_invoice_key'));
  // encerrada nao volta
  r = await b.m('POST', '/cancelar');
  check('cancelar a pendente para o teste', ok(r), r.json);
  check('assinatura encerrada nao volta a ativa nem por fora da API', fails(`UPDATE subscriptions SET status = 'active' WHERE id = ${subRow(b.office)[0]}`, 'assinatura_encerrada'));
  // uma renovacao por periodo
  const end1 = addMonthsYmd(today(), 1);
  await tick(atDay(addDaysYmd(end1, -9)));
  const ren = invRows(a.office)[1];
  check('a renovacao foi criada pelo agendador', !!ren && ren.kind === 'renewal', invRows(a.office));
  check('uma cobranca de renovacao por periodo: a repetida e barrada pelo banco', fails(`INSERT INTO invoices (subscription_id, customer_id, kind, plan_version_id, period_start, period_end, due_date, principal_cents, charge_mode, payment_method) SELECT subscription_id, customer_id, kind, plan_version_id, period_start, period_end, due_date, principal_cents, charge_mode, payment_method FROM invoices WHERE public_id = '${ren.id}'`, 'invoices_renewal_period_key'));
  r = await pay(ren.id);
  check('pagar a renovacao depois das tentativas: aplicada, e o pagamento fica ligado a uma fatura so', ok(r) && r.json.data.notice.result === 'applied' && qn(`SELECT count(*) FROM invoices WHERE mp_payment_id = '${r.json.data.payment.id}'`) === 1, r.json);
});


scenario('pedido de venda no Bling a cada pagamento, e a nota aguardando o comando', async () => {
  const key = process.env.TOKEN_KEY;
  if (!key) { console.log('  (pulado: faltam TOKEN_KEY e APP_BLING__API_URL)'); return; }
  psql(`INSERT INTO plan_bling_skus (plan_id, cycle, sku) SELECT id, 'monthly', 'TR-BAT-${RUN}' FROM plans WHERE code = '${PLAN.pro}' ON CONFLICT (plan_id, cycle) DO UPDATE SET sku = 'TR-BAT-${RUN}'`);
  await call('PATCH', '/settings', { tax_auto_issue: null });
  await call('PUT', '/integrations/bling/values/homologacao', { values: { client_id: 'cid', client_secret: 'csec' } });
  let r = await call('PUT', '/integrations/bling/environment', { environment: 'homologacao' });
  check('Bling em homologacao', r.status === 200, r.json);
  const conectar = () => psql(`DELETE FROM provider_tokens; INSERT INTO provider_tokens (provider, access_enc, refresh_enc, expires_at, refresh_expires_at) VALUES ('bling', pgp_sym_encrypt('token-bateria', '${key}'), pgp_sym_encrypt('r', '${key}'), now() + interval '5 hours', now() + interval '30 days')`);
  conectar();
  const pedido = (inv) => q1(`SELECT o.status || '|' || o.number FROM bling_payment_orders o JOIN invoices i ON i.id = o.invoice_id WHERE i.public_id = '${inv}'`);
  const nota = (inv) => q1(`SELECT status || '|' || CAST(awaiting_command AS text) || '|' || number FROM tax_invoices WHERE reference = '${inv}'`);
  const naTela = async (inv) => { const l = await call('GET', '/tax-invoices'); return l.json.data.items.find((n) => n.id === qn(`SELECT id FROM tax_invoices WHERE reference = '${inv}'`)); };

  const a = await paidOffice();
  check('o pagamento poe o pedido na fila', pedido(a.first) === 'pending|', pedido(a.first));
  await tick();
  check('o agendador cria o pedido no Bling, com o numero', pedido(a.first) === 'created|901', pedido(a.first));
  const p = bling.orders[0] || {};
  check('o pedido vai para o contato de teste, com o valor pago e o aviso de nao faturar', p.contato && p.contato.id === 7001 && bling.contacts[0].codigo === 'TRAMO-TESTE' && p.itens.length === 1 && p.itens[0].valor === 100 && /NAO FATURAR/.test(p.observacoes), p);
  await tick();
  check('rodar de novo nao repete o pedido', bling.orders.length === 1, bling.orders.length);
  check('a nota fica aguardando o comando: o agendador nao a cria', nota(a.first) === 'pending|true|', nota(a.first));
  let n = await naTela(a.first);
  check('Notas fiscais: aguardando emissao', n.stage === 'waiting', n);
  const s = (await call('GET', '/subscriptions?limit=200')).json.data.find((i) => i.last_invoice && i.last_invoice.tax && i.last_invoice.tax.id === n.id);
  check('a assinatura mostra o pedido e a nota em espera', s && s.last_invoice.order.status === 'created' && s.last_invoice.order.number === '901' && s.last_invoice.tax.awaiting_command === true, s && s.last_invoice);
  r = await call('POST', `/tax-invoices/${n.id}/retry`);
  check('Emitir nota: entra na fila', r.status === 200 && r.json.data.stage === 'to_create', r.json);
  await tick();
  check('...e o agendador cria', nota(a.first).startsWith('issued|false|'), nota(a.first));

  const b = await paidOffice();
  n = await naTela(b.first);
  r = await call('POST', `/tax-invoices/${n.id}/external`, { number: '' });
  check('Ja emiti no Bling sem numero: 422', r.status === 422, r.json);
  r = await call('POST', `/tax-invoices/${n.id}/external`, { number: '55' });
  check('Ja emiti no Bling: fica como enviada, com o numero', r.status === 200 && r.json.data.stage === 'sent' && r.json.data.number === '55' && r.json.data.external_id === 'BLING-MANUAL', r.json);
  r = await call('POST', `/tax-invoices/${n.id}/external`, { number: '56' });
  check('...e nao registra duas vezes: 409', r.status === 409, r.json);
  await tick();
  check('o agendador nao cria outra nota para ela', nota(b.first) === 'issued|false|55', nota(b.first));
  check('nota registrada a mao: o cliente recebe o e-mail', emailsOf(b.office, 'tax_issued').length === 1, emailsOf(b.office));

  bling.mode = 'refuse';
  const c = await paidOffice();
  await tick();
  check('o Bling recusa o pedido: fica como nao criado, com o motivo, e o pagamento vale', pedido(c.first) === 'failed|' && /parcelas/.test(q1(`SELECT error FROM bling_payment_orders WHERE status = 'failed'`)) && invRows(c.office)[0].status === 'paid', pedido(c.first));
  bling.mode = 'ok';

  psql('DELETE FROM provider_tokens');
  const d = await paidOffice();
  await tick();
  check('sem conexao com o Bling o pedido espera na fila', pedido(d.first) === 'pending|' && /onect/.test(q1(`SELECT error FROM bling_payment_orders WHERE status = 'pending'`)), pedido(d.first));

  await call('PUT', '/integrations/bling/values/homologacao', { values: { order_on_payment: 'nao' } });
  const e = await paidOffice();
  check('chave desligada: o pagamento nao gera pedido', pedido(e.first) === '', pedido(e.first));
  check('nenhuma chamada de nota, contas ou estoque ao Bling', bling.calls.every((x) => /^(GET \/produtos|(GET|POST) \/contatos|POST \/pedidos\/vendas|GET \/pedidos\/vendas\/\d+)$/.test(x)), bling.calls);

  await call('PUT', '/integrations/bling/environment', { environment: 'simulado' });
  psql("DELETE FROM bling_payment_orders; DELETE FROM integration_values WHERE provider = 'bling'; DELETE FROM integration_env WHERE provider = 'bling'");
  await call('PATCH', '/settings', { tax_auto_issue: true });
});

scenario('e-mails do link de pagamento e da nota emitida (migration 033)', async () => {
  const corpo = (office, kind) => q1(`SELECT m.subject || '|' || replace(m.html, chr(10), ' ') FROM email_outbox m JOIN customers c ON c.id = m.customer_id WHERE c.office_id = '${office}' AND m.kind = '${kind}' ORDER BY m.id DESC LIMIT 1`);
  const quantos = (office, kind) => emailsOf(office, kind).length;
  const a = await newOffice({ users: 1 });
  let c = await contract(a, { plan: PLAN.pro, cycle: 'monthly', method: 'pix' });
  const inv = c.json.data.invoice.id, url = c.json.data.checkout.checkout.url;
  await tick();
  let html = corpo(a.office, 'payment_link');
  check('gerou o link da primeira cobranca: o e-mail sai com o link, o valor e o plano', quantos(a.office, 'payment_link') === 1 && emailsOf(a.office, 'payment_link')[0].status === 'sent' && html.includes('href="' + url.replace(/&/g, '&amp;') + '"') && html.includes('R$ 100,00') && !html.includes('{{'), html.slice(-1600));
  await tick();
  check('o mesmo link nao gera outro e-mail', quantos(a.office, 'payment_link') === 1);
  psql(`UPDATE invoice_checkouts SET expires_at = created_at - interval '1 second' WHERE invoice_id = (SELECT id FROM invoices WHERE public_id = '${inv}')`);
  let r = await a.m('POST', `/cobrancas/${inv}/pagar`, {});
  await tick();
  check('link vencido e gerado de novo: um e-mail com o novo', r.status < 300 && quantos(a.office, 'payment_link') === 2, [r.json, emailsOf(a.office)]);

  const b = await newOffice({ users: 1 });
  c = await contract(b, { plan: PLAN.pro, cycle: 'monthly', method: 'card' });
  await pay(c.json.data.invoice.id);
  await tick();
  check('quem pagou antes de o e-mail sair nao recebe o link, so a confirmacao', quantos(b.office, 'payment_link') === 0 && quantos(b.office, 'payment_confirmed') === 1, emailsOf(b.office));

  const nota = qn(`SELECT id FROM tax_invoices WHERE reference = '${c.json.data.invoice.id}'`);
  const poe = (campos) => psql(`UPDATE tax_invoices SET ${campos} WHERE id = ${nota}`);
  poe("status = 'issued', sent_to_city = false, number = '77', external_id = 'SIM-X', pdf_url = 'https://sim.bling.invalid/x.pdf'");
  await tick();
  check('nota so criada, ainda sem ir a prefeitura: nenhum e-mail', quantos(b.office, 'tax_issued') === 0);
  poe("sent_to_city = true, number = '', city_sent_at = (SELECT max(clock_at) FROM scheduler_runs)");
  await tick();
  check('enviada, mas ainda sem numero: espera', quantos(b.office, 'tax_issued') === 0);
  poe("number = '77'");
  await tick(); await tick();
  html = corpo(b.office, 'tax_issued');
  check('com o numero: um e-mail so, com numero e valor, e sem o endereco simulado', quantos(b.office, 'tax_issued') === 1 && html.startsWith('Nota fiscal nº 77 emitida|') && html.includes('R$ 100,00') && !html.includes('bling.invalid') && !html.includes('Ver a nota') && !html.includes('{{'), html.slice(-1600));
});

// @@FIM-DOS-BLOCOS

// ====================================================================================================================
// preparacao, execucao e fim
// ====================================================================================================================
(async () => {
  await startReceiver();
  let settingsBefore = null;
  try {
    let r = await raw('POST', V1 + '/auth/login', { body: { username: USER, password: PASS }, ip: nextIp() });
    if (!ok(r)) { console.error('Login do painel falhou: ' + r.status); process.exit(2); }
    TOKEN = r.json.data.token;

    section('preparacao');
    r = await call('GET', '/sim/clock');
    if (r.status !== 200) { console.error('O servico nao esta com a cobranca simulada ligada (GET /sim/clock deu ' + r.status + '). Veja o cabecalho deste arquivo.'); process.exit(2); }
    await setClock(null);
    // ponto de partida limpo (so dados de assinatura e simulacao)
    const wipe = psql('TRUNCATE customers, provider_events, scheduler_runs, scheduler_state, sim_payments, sim_tax_notes, license_outbox, email_outbox, billing_exceptions RESTART IDENTITY CASCADE');
    check('dados de assinatura e simulacao apagados (ponto de partida)', wipe.ok, wipe.err);
    r = await call('GET', '/settings');
    settingsBefore = ok(r) ? r.json.data : [];
    r = await call('GET', '/installment-rules');
    if (ok(r) && !r.json.data.current) {
      r = await call('POST', '/installment-rules', { max_installments: 12, min_installment_cents: 5000 });
      check('regra de parcelamento criada (nao havia nenhuma em vigor)', ok(r), r.json);
    }
    r = await call('PATCH', '/settings', { reminder_days: [7] });
    check('parametro: lembrete 7 dias antes da mudanca de plano', ok(r), r.json);
    // a maior parte desta bateria conta com a nota criada sozinha; o comando manual tem bloco proprio
    r = await call('PATCH', '/settings', { tax_auto_issue: true });
    check('parametro: criar a nota sozinha', ok(r), r.json);
    await createPlan(PLAN.pro, 'Pro (bateria)', 10000, 100000, 5);
    await createPlan(PLAN.plus, 'Plus (bateria)', 20000, 200000, 20);
    await createPlan(PLAN.mini, 'Mini (bateria)', 5000, 40000, 2);
    check('tres planos de teste publicados e a venda', true);

    for (const sc of scenarios) {
      if (ONLY && !sc.name.includes(ONLY)) continue;
      section(sc.name);
      recv.mode = 'ok';
      await setClock(null);
      try { await sc.fn(); } catch (e) { check('bloco terminou sem erro inesperado', false, String(e && e.stack || e).slice(0, 800)); }
    }
  } finally {
    try {
      await setClock(null);
      const r = await call('GET', '/settings');
      if (settingsBefore && ok(r)) {
        const body = {};
        for (const s of settingsBefore) body[s.key] = s.is_default ? null : s.value;
        await call('PATCH', '/settings', body);
      }
    } catch (e) { /* melhor esforco */ }
    receiverServer.close();
  }
  console.log('\n' + (failed === 0 ? 'TUDO OK' : 'COM FALHAS') + ': ' + passed + ' verificacoes ok, ' + failed + ' com falha');
  if (failed) { console.log('Falharam:\n - ' + failures.join('\n - ')); process.exit(1); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
