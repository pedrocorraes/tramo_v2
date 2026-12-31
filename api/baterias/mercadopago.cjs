#!/usr/bin/env node
'use strict';
/*
 * Etapa 5 da cobranca: o Mercado Pago DE VERDADE atras da interface de pagamento (AdminMercadoPagoU, API de Orders desde
 * 20/12/2026), provado contra um servidor FALSO do Mercado Pago que esta propria bateria sobe (porta 9392). Nao fala com o Mercado Pago de verdade e nao
 * precisa de credencial. O teste com a conta de teste do Mercado Pago de verdade e feito a parte (docs/cobranca).
 *
 * A tramo-admin precisa ser iniciada com (so desenvolvimento, banco descartavel):
 *   APP_MERCADOPAGO__MODE=real
 *   APP_MERCADOPAGO__ACCESS_TOKEN=TEST-MOCK-bateria   (TEST-: fora do servidor de producao so vale credencial de teste)
 *   APP_MERCADOPAGO__API_URL=http://127.0.0.1:9392
 *   APP_MERCADOPAGO__NOTIFICATION_URL=https://exemplo.test/admin-api/v1/webhooks/mercadopago   (NAO vai na order: a prova e essa)
 *   APP_MERCADOPAGO__RETURN_URL=https://exemplo.test/volta
 *   APP_MERCADOPAGO__WEBHOOK_SECRET=<MP_WEBHOOK_SECRET>
 *   APP_BLING__TOKEN_KEY=<qualquer chave de teste>   (no fim a bateria grava um token novo pelo painel, que fica cifrado)
 *   APP_INTEGRATION__APP_KEY / APP_INTEGRATION__SECRET = INTEGRATION_APP_KEY / INTEGRATION_SECRET
 *   APP_SCHEDULER__ENABLED=false, APP_MANAGEMENT__FRONT_URL=http://localhost:5173/gestao
 * e esta bateria com ADMIN_URL, ADMIN_USER, ADMIN_PASS, ADMIN_DB (banco descartavel: ela cria planos que nao se apagam).
 *
 *   node C:\GitdigitallTI\tramo_v2\api\baterias\mercadopago.cjs      # esperado: TUDO OK
 */
const crypto = require('crypto');
const http = require('http');
const { execFileSync } = require('child_process');

const BASE = process.env.ADMIN_URL || 'http://127.0.0.1:9301';
const V1 = '/admin-api/v1';
const USER = process.env.ADMIN_USER || '';
const PASS = process.env.ADMIN_PASS || '';
const APP_KEY = process.env.INTEGRATION_APP_KEY || '';
const SECRET = process.env.INTEGRATION_SECRET || '';
const MP_SECRET = process.env.MP_WEBHOOK_SECRET || '';
const PG = process.env.PG_CONTAINER || 'tramo-api-postgres';
const DB = process.env.ADMIN_DB || 'tramo_admin_bat';
const MOCK_PORT = parseInt(process.env.MOCK_PORT || '9392', 10);
const TOKEN_MOCK = 'TEST-MOCK-bateria';
const TOKEN_NOVO = 'APP_USR-bateria-token-novo';   // o token trocado pelo painel no fim da bateria
const RUN = Date.now().toString(36);
if (!USER || !PASS || !APP_KEY || !SECRET || !MP_SECRET) { console.error('Faltam ADMIN_USER, ADMIN_PASS, INTEGRATION_APP_KEY, INTEGRATION_SECRET e MP_WEBHOOK_SECRET.'); process.exit(2); }

let passed = 0, failed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  OK     ' + name); }
  else { failed++; failures.push(name); console.log('  FALHA  ' + name + (detail !== undefined ? '  -> ' + JSON.stringify(detail).slice(0, 700) : '')); }
}
const section = (t) => console.log('\n== ' + t);

// ---- o Mercado Pago FALSO (API de Orders) ---------------------------------------------------------------------------------
// Imita o que a tramo-admin usa: POST /v1/orders (Checkout Pro), GET /v1/orders/{id}, GET /v1/orders (busca, com janela
// begin_date/end_date de ate 30 dias, obrigatoria), POST /v1/orders/{id}/refund (total sem corpo; parcial com
// transactions[{id, amount}]) e GET /v1/payments/{id} (so os pagamentos do modelo antigo que a bateria cria).
// X-Idempotency-Key e obrigatorio ao criar e ao estornar, como na API de verdade. Valores em texto ("100.00").
const mock = { orders: [], byId: new Map(), keys: new Map(), refundKeys: new Map(), refundCalls: [], createKeys: [], legacy: new Map(), seq: 0, mode: 'ok', lastAuth: [], gets: [], classic: new Map(), classicRefunds: [] };
function mpJson(res, status, obj) { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); }
const money = (cents) => (cents / 100).toFixed(2);
const centsOf = (txt) => Math.round(parseFloat(txt) * 100);
const nextId = (p) => p + '01BAT' + String(++mock.seq).padStart(8, '0');
function orderView(o) { const { req, ...rest } = o; return rest; }
function lastOrderOf(reference) { return [...mock.orders].reverse().find((o) => o.external_reference === reference); }
// paga (ou deixa pendente) a order mais recente da fatura
function payOrder(b) {
  const o = lastOrderOf(b.reference);
  if (!o) return null;
  const asked = centsOf(o.total_amount);
  const paid = b.totalPaidCents !== undefined ? b.totalPaidCents : asked;
  const type = b.type || 'credit_card';
  const pending = b.status === 'pending';
  o.status = pending ? 'action_required' : 'processed';
  o.status_detail = pending ? 'waiting_payment' : 'accredited';
  o.total_paid_amount = pending ? '0.00' : money(paid);
  o.transactions.payments = [{ id: nextId('PAY'), amount: o.total_amount, paid_amount: pending ? '0.00' : money(paid), status: o.status, status_detail: o.status_detail,
    payment_method: { id: type === 'bank_transfer' ? 'pix' : type === 'ticket' ? 'bolbradesco' : 'visa', type, installments: b.installments || 1 } }];
  o.last_updated_date = new Date().toISOString();
  return o;
}
const mockServer = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const url = new URL(req.url, 'http://x');
    const auth = req.headers.authorization || '';
    const key = req.headers['x-idempotency-key'] || '';
    if (url.pathname.startsWith('/_mock/')) {
      const b = body ? JSON.parse(body) : {};
      if (url.pathname === '/_mock/pay') { const o = payOrder(b); return o ? mpJson(res, 200, orderView(o)) : mpJson(res, 404, {}); }
      if (url.pathname === '/_mock/legacy') { const id = 900000000 + (++mock.seq); mock.legacy.set(String(id), { id, external_reference: b.reference, status: 'approved' }); return mpJson(res, 200, { id }); }
      if (url.pathname === '/_mock/mode') { mock.mode = b.mode; return mpJson(res, 200, { ok: true }); }
      // como no teste de verdade (21/12): o comprador paga, o dinheiro entra como pagamento COMUM ligado a uma merchant order da
      // preference do link, e a order fica "created", sem transacoes
      if (url.pathname === '/_mock/payclassic') {
        const o = lastOrderOf(b.reference);
        if (!o) return mpJson(res, 404, {});
        const asked = centsOf(o.total_amount);
        const paid = b.totalPaidCents !== undefined ? b.totalPaidCents : asked;
        const type = b.type || 'credit_card';
        const p = { id: 196000000000 + (++mock.seq), status: b.status || 'approved', status_detail: b.status === 'pending' ? 'pending_waiting_transfer' : 'accredited', external_reference: o.external_reference,
          transaction_amount: asked / 100, transaction_amount_refunded: 0, transaction_details: { total_paid_amount: (b.status === 'pending' ? 0 : paid) / 100 },
          payment_type_id: type, payment_method_id: type === 'bank_transfer' ? 'pix' : 'visa', installments: b.installments || 1, payer: { email: 'comprador@testuser.com' },
          date_last_updated: new Date().toISOString(), pref: o.pref, auth: o.auth, merchant_order: 47220000000 + mock.seq };
        mock.classic.set(String(p.id), p);
        return mpJson(res, 200, { id: p.id, order: o.id });
      }
      return mpJson(res, 404, {});
    }
    mock.lastAuth.push(auth);
    if (auth !== 'Bearer ' + TOKEN_MOCK && auth !== 'Bearer ' + TOKEN_NOVO) return mpJson(res, 401, { errors: [{ code: 'invalid_credentials', message: 'invalid access token' }] });
    // de quem e o token (o painel confere ao gravar): um vendedor de teste, que e o que a homologacao aceita
    if (req.method === 'GET' && url.pathname === '/users/me') return mpJson(res, 200, { id: 3752532188, nickname: 'TESTUSERBATERIA', email: 'test_user_1@testuser.com', tags: ['test_user'] });
    // cada token e uma conta: a order lembra com que token foi criada e outra conta nao a ve (nem no GET, nem na busca)
    if (req.method === 'POST' && url.pathname === '/v1/orders') mock.lastCreateAuth = auth;
    if (req.method === 'POST' && url.pathname === '/v1/orders') {
      if (!key) return mpJson(res, 400, { errors: [{ code: 'empty_required_header', message: 'The X-Idempotency-Key header is required and was not sent.' }] });
      if (mock.mode === 'fail') return mpJson(res, 500, { errors: [{ code: 'internal_error', message: 'internal error' }] });
      if (mock.keys.has(key)) return mpJson(res, 201, orderView(mock.keys.get(key)));
      const b = JSON.parse(body);
      mock.createKeys.push(key);
      if (typeof b.total_amount !== 'string' || !b.items || typeof b.items[0].unit_price !== 'string') return mpJson(res, 400, { errors: [{ code: 'invalid_property_type', message: 'amounts must be strings' }] });
      const id = nextId('ORD');
      const now = new Date().toISOString();
      const o = { id, type: b.type, processing_mode: b.processing_mode, status: 'created', status_detail: 'created', external_reference: b.external_reference, total_amount: b.total_amount, total_paid_amount: '0.00',
        payer: b.payer || {}, checkout_url: 'https://www.mercadopago.com.br/checkout/v1/redirect?order_id=' + id + '&pref_id=3787730570-pref-' + id.toLowerCase(), transactions: { payments: [], refunds: [] }, created_date: now, last_updated_date: now, req: b, auth,
        pref: '3787730570-pref-' + id.toLowerCase() };
      mock.orders.push(o); mock.byId.set(id, o); mock.keys.set(key, o);
      return mpJson(res, 201, orderView(o));
    }
    let m = /^\/v1\/orders\/([A-Za-z0-9_-]+)$/.exec(url.pathname);
    if (req.method === 'GET' && m) {
      mock.gets.push(m[1]);
      const o = mock.byId.get(m[1]);
      return o && o.auth === auth ? mpJson(res, 200, orderView(o)) : mpJson(res, 404, { errors: [{ code: 'order_not_found', message: 'order not found' }] });
    }
    if (req.method === 'GET' && url.pathname === '/v1/orders') {
      const bd = Date.parse(url.searchParams.get('begin_date') || ''), ed = Date.parse(url.searchParams.get('end_date') || '');
      if (!bd || !ed) return mpJson(res, 400, { errors: [{ code: 'required_properties', message: 'begin_date and end_date are required' }] });
      if (ed - bd > 30 * 24 * 3600 * 1000 + 60000 || bd > Date.now() + 60000 || bd > ed) return mpJson(res, 400, { errors: [{ code: 'invalid_date_range', message: 'max 30 days' }] });
      mock.searches = (mock.searches || 0) + 1;
      const ref = url.searchParams.get('external_reference');
      const list = mock.orders.filter((o) => o.auth === auth && o.external_reference === ref && Date.parse(o.created_date) >= bd && Date.parse(o.created_date) <= ed)
        .map((o) => ({ id: o.id, external_reference: o.external_reference, total_amount: o.total_amount, total_paid_amount: o.total_paid_amount, status: o.status, status_detail: o.status_detail }));
      return mpJson(res, 200, { data: list, paging: { total: list.length, offset: 0, limit: 50 } });
    }
    m = /^\/v1\/orders\/([A-Za-z0-9_-]+)\/refund$/.exec(url.pathname);
    if (req.method === 'POST' && m) {
      if (!key) return mpJson(res, 400, { errors: [{ code: 'empty_required_header', message: 'X-Idempotency-Key required' }] });
      const o = mock.byId.get(m[1]);
      if (!o) return mpJson(res, 404, { errors: [{ code: 'order_not_found' }] });
      const b = body ? JSON.parse(body) : null;
      mock.refundCalls.push({ order: m[1], body: b, key });
      if (mock.refundKeys.has(key)) return mpJson(res, 201, mock.refundKeys.get(key));
      if (o.status !== 'processed') return mpJson(res, 409, { errors: [{ code: 'cannot_refund_order', message: 'only processed orders can be refunded' }] });
      const paid = centsOf(o.total_paid_amount);
      const already = o.transactions.refunds.reduce((s, r) => s + centsOf(r.amount), 0);
      let cents;
      if (!b) cents = paid - already;
      else {
        const t = b.transactions && b.transactions[0];
        if (!t || t.id !== o.transactions.payments[0].id || typeof t.amount !== 'string') return mpJson(res, 404, { errors: [{ code: 'transaction_not_found' }] });
        cents = centsOf(t.amount);
      }
      if (cents < 1 || already + cents > paid) return mpJson(res, 400, { errors: [{ code: 'refund_amount_exceeds' }] });
      o.transactions.refunds.push({ id: nextId('REF'), transaction_id: o.transactions.payments[0].id, amount: money(cents), status: 'processed' });
      const total = already + cents;
      if (total >= paid) { o.status = 'refunded'; o.status_detail = 'refunded'; } else o.status_detail = 'partially_refunded';
      o.last_updated_date = new Date().toISOString();
      const r = { id: o.id, status: o.status, status_detail: o.status_detail, transactions: { refunds: o.transactions.refunds } };
      mock.refundKeys.set(key, r);
      return mpJson(res, 201, r);
    }
    if (req.method === 'GET' && url.pathname === '/merchant_orders/search') {
      const pref = url.searchParams.get('preference_id');
      const pays = [...mock.classic.values()].filter((p) => p.pref === pref && p.auth === auth);
      const elements = pays.length ? [{ id: pays[0].merchant_order, preference_id: pref, status: 'closed', payments: pays.map((p) => ({ id: p.id, status: p.status, transaction_amount: p.transaction_amount })) }] : [];
      return mpJson(res, 200, { elements, total: elements.length, next_offset: 0 });
    }
    m = /^\/v1\/payments\/(\d+)\/refunds$/.exec(url.pathname);
    if (req.method === 'POST' && m) {
      if (!key) return mpJson(res, 400, { message: 'X-Idempotency-Key required', status: 400 });
      const p = mock.classic.get(m[1]);
      if (!p || p.auth !== auth) return mpJson(res, 404, { message: 'Payment not found', status: 404 });
      const b = body ? JSON.parse(body) : null;
      mock.classicRefunds.push({ payment: m[1], body: b, key });
      if (mock.refundKeys.has(key)) return mpJson(res, 201, mock.refundKeys.get(key));
      if (p.status !== 'approved') return mpJson(res, 400, { message: 'Payment not approved', status: 400 });
      const paid = Math.round(p.transaction_details.total_paid_amount * 100);
      const already = Math.round(p.transaction_amount_refunded * 100);
      const cents = b ? Math.round(b.amount * 100) : paid - already;
      if (b && typeof b.amount !== 'number') return mpJson(res, 400, { message: 'amount must be a number', status: 400 });
      if (cents < 1 || already + cents > paid) return mpJson(res, 400, { message: 'invalid refund amount', status: 400 });
      p.transaction_amount_refunded = (already + cents) / 100;
      if (already + cents >= paid) p.status = 'refunded';
      const r = { id: 1500000 + (++mock.seq), payment_id: p.id, amount: cents / 100, status: 'approved' };
      mock.refundKeys.set(key, r);
      return mpJson(res, 201, r);
    }
    m = /^\/v1\/payments\/(\d+)$/.exec(url.pathname);
    if (req.method === 'GET' && m) {
      const c = mock.classic.get(m[1]);
      if (c && c.auth === auth) { const { pref, auth: a, ...view } = c; return mpJson(res, 200, { ...view, order: { type: 'mercadopago', id: c.merchant_order } }); }
      const p = mock.legacy.get(m[1]);
      return p ? mpJson(res, 200, p) : mpJson(res, 404, { message: 'Payment not found', status: 404 });
    }
    return mpJson(res, 404, { message: 'not found' });
  });
});

async function mockCall(path, body) {
  const r = await fetch('http://127.0.0.1:' + MOCK_PORT + path, { method: 'POST', body: JSON.stringify(body) });
  return r.json();
}

// ---- HTTP para a tramo-admin ------------------------------------------------------------------------------------------------
async function raw(method, path, { body, token, headers } = {}) {
  const h = { ...(headers || {}) };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = 'Bearer ' + token;
  const res = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* nao-JSON */ }
  return { status: res.status, json, text };
}
let TOKEN = '';
const call = (method, path, body) => raw(method, V1 + path, { body, token: TOKEN });
const ok = (r) => r.status >= 200 && r.status < 300 && r.json && r.json.success === true;
function psql(query) {
  try { return execFileSync('docker', ['exec', PG, 'psql', '-U', 'tramo', '-d', DB, '-X', '-q', '-At', '-F', '|', '-v', 'ON_ERROR_STOP=1', '-c', query], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); }
  catch (e) { return ''; }
}
function integ(method, path, body) {
  const text = JSON.stringify(body);
  const ts = Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac('sha256', SECRET).update(ts + '.' + text).digest('hex');
  return raw(method, V1 + path, { body: text, headers: { 'X-App-Key': APP_KEY, 'X-Timestamp': String(ts), 'X-Signature': sig } });
}
async function mpHook(paymentId, o = {}) {
  const type = o.type || 'order';
  const ts = String(Math.floor(Date.now() / 1000));
  const rid = crypto.randomBytes(8).toString('hex');
  const manifest = `id:${String(paymentId).toLowerCase()};request-id:${rid};ts:${ts};`;
  const v1 = o.v1 || crypto.createHmac('sha256', MP_SECRET).update(manifest).digest('hex');
  const body = JSON.stringify({ type, action: type + '.updated', data: { id: String(paymentId) } });
  return raw('POST', `${V1}/webhooks/mercadopago?data.id=${encodeURIComponent(paymentId)}&type=${type}`, { body, headers: { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': rid } });
}
function cnpj() {
  const d = Array.from({ length: 12 }, () => Math.floor(Math.random() * 10)); d[8] = 0; d[9] = 0; d[10] = 0; d[11] = 1;
  const dv = (arr) => { const w = arr.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; const s = arr.reduce((a, x, i) => a + x * w[i], 0) % 11; return s < 2 ? 0 : 11 - s; };
  d.push(dv(d)); d.push(dv(d));
  return d.join('');
}
const PLAN = `mp-${RUN}-pro`;
async function createPlan(code, monthly, annual) {
  let r = await call('POST', '/plans', { code, name: 'MP ' + code, sort: 9200 });
  if (!ok(r)) throw new Error('plano: ' + JSON.stringify(r.json));
  r = await call('PATCH', `/plans/${code}/draft`, { prices: { monthly, annual }, resources: [{ key: 'time_tracking', enabled: true }, { key: 'max_users', value: 5 }, { key: 'max_guests_client', value: 1 }, { key: 'max_guests_builder', value: 0 }, { key: 'storage_gb', value: 10 }] });
  if (!ok(r)) throw new Error('rascunho: ' + JSON.stringify(r.json));
  r = await call('POST', `/plans/${code}/draft/publish`, { policy: 'renewal', notice_days: 15, note: 'bateria' });
  if (!ok(r)) throw new Error('publicar: ' + JSON.stringify(r.json));
  r = await call('PATCH', `/plans/${code}`, { on_sale: true });
  if (!ok(r)) throw new Error('vender: ' + JSON.stringify(r.json));
}
async function newOffice() {
  const office = crypto.randomUUID();
  const body = { tramo_office_id: office, office_name: 'Escritorio MP ' + office.slice(0, 4), owner_name: 'Dona Teste', owner_email: `dona-${office.slice(0, 6)}@exemplo.test`, document: cnpj(), phone: '11999990000', address: { street: 'Rua A', number: '10', city: 'Sao Paulo', state: 'SP', zip: '01000000' } };
  let r = await integ('POST', '/clientes', body);
  if (r.status !== 201) throw new Error('cliente: ' + JSON.stringify(r.json));
  const l = await integ('POST', '/sessoes-gestao', { tramo_office_id: office, user_name: 'Socio', user_email: 'socio@exemplo.test', active_users: 1, storage_gb_used: 1 });
  const x = await raw('POST', V1 + '/gestao/sessao', { body: { code: l.json.data.code } });
  const off = { office, token: x.json.data.token, email: body.owner_email };
  off.m = (method, path, b) => raw(method, V1 + '/gestao' + path, { body: b, token: off.token });
  return off;
}
const contract = (off, o = {}) => off.m('POST', '/contratar', { plan_code: PLAN, cycle: o.cycle || 'monthly', payment_method: o.method || 'card', accept_terms: true, terms_version: 'termos-2026-12', ...(o.installments ? { installments: o.installments } : {}) });
const invoice = (id) => { const p = psql(`SELECT status, paid_cents, financing_cents, refunded_cents, principal_cents FROM invoices WHERE public_id = '${id}'`).split('|'); return { status: p[0], paid: +p[1], financing: +p[2], refunded: +p[3], principal: +p[4] }; };
const lastPref = () => mock.orders[mock.orders.length - 1].req;   // o corpo que a tramo-admin mandou
const lastOrder = () => mock.orders[mock.orders.length - 1];

(async () => {
  await new Promise((r) => mockServer.listen(MOCK_PORT, '127.0.0.1', r));
  const l = await raw('POST', V1 + '/auth/login', { body: { username: USER, password: PASS } });
  if (!ok(l)) { console.error('login: ' + JSON.stringify(l.json)); process.exit(2); }
  TOKEN = l.json.data.token;
  await createPlan(PLAN, 10000, 100000);
  let ir = await call('GET', '/installment-rules');
  if (!ok(ir) || !ir.json.data.current) ir = await call('POST', '/installment-rules', { max_installments: 12, min_installment_cents: 5000 });

  section('o link de pagamento (Checkout Pro)');
  let off = await newOffice();
  let r = await contract(off, { method: 'card' });
  check('contratar no cartao: 201 e o link do Mercado Pago (checkout_url da order)', r.status === 201 && /^https:\/\/www\.mercadopago\.com\.br\/checkout\/v1\/redirect\?order_id=ORD/.test(r.json.data.checkout.checkout.url), r.json);
  const inv1 = r.json.data.invoice.id;
  let pf = lastPref();
  check('a order (Checkout Pro: online, manual) leva o valor da fatura em reais, em TEXTO, uma unidade', pf.type === 'online' && pf.processing_mode === 'manual' && pf.total_amount === '100.00' && pf.items.length === 1 && pf.items[0].unit_price === '100.00' && pf.items[0].quantity === 1, pf);
  check('a order foi criada com chave de idempotencia (obrigatoria na API de Orders)', mock.createKeys.length >= 1 && mock.createKeys.every((k) => k.length >= 32), mock.createKeys);
  check('external_reference = o identificador da fatura', pf.external_reference === inv1, pf.external_reference);
  check('o e-mail do pagador vai na order', pf.payer && pf.payer.email === off.email, pf.payer);
  const pm = (x) => x.config.payment_method;
  check('cartao: o resto fica de fora (boleto, Pix, debito)', ['ticket', 'bank_transfer', 'debit_card', 'atm'].every((t) => pm(pf).not_allowed_types.includes(t)) && !pm(pf).not_allowed_types.includes('credit_card'), pm(pf));
  check('mensal: 1 parcela so', pm(pf).max_installments === 1, pm(pf));
  check('a order expira (duracao ISO 8601)', /^P(\d+D)?(T(\d+H)?(\d+M)?)?$/.test(pf.expiration_time) && pf.expiration_time !== 'P', pf.expiration_time);
  check('o endereco de volta vai em config.online; o dos avisos NAO vai na order (fica no painel do Mercado Pago)', pf.config.online && pf.config.online.success_url === 'https://exemplo.test/volta' && pf.config.online.auto_return === 'approved' && !JSON.stringify(pf).includes('webhooks/mercadopago'), pf.config);
  check('toda chamada leva o token em Authorization (e nada de token na resposta da API)', mock.lastAuth.every((a) => a === 'Bearer ' + TOKEN_MOCK) && !r.text.includes(TOKEN_MOCK));
  const tela = await off.m('GET', '/assinatura');
  const lista = await off.m('GET', '/cobrancas');
  check('tela do cliente em homologacao: a cobranca em aberto se diz de teste e a lista traz o link', ok(tela) && tela.json.data.open_invoice.test_payment === true && ok(lista) && lista.json.data.find((i) => i.id === inv1).open_checkout.url === r.json.data.checkout.checkout.url, { tela: tela.json, lista: lista.json });
  const ord1 = lastOrder().id;
  check('a fatura guarda o link e o id da order', psql(`SELECT count(*) FROM invoice_checkouts k JOIN invoices i ON i.id = k.invoice_id WHERE i.public_id = '${inv1}' AND k.preference_id = '${ord1}'`) === '1');

  let o2 = await newOffice();
  r = await contract(o2, { method: 'pix' });
  pf = lastPref();
  check('Pix: so Pix no link (cartao, boleto e caixa eletronico ficam de fora)', r.status === 201 && ['credit_card', 'debit_card', 'ticket', 'atm'].every((t) => pm(pf).not_allowed_types.includes(t)) && !pm(pf).not_allowed_types.includes('bank_transfer'), pm(pf));
  o2 = await newOffice();
  await call('PATCH', '/settings', { pay_boleto: true });   // desligado de fabrica
  r = await contract(o2, { method: 'boleto' });
  await call('PATCH', '/settings', { pay_boleto: null });
  pf = lastPref();
  check('boleto: so boleto no link', r.status === 201 && ['credit_card', 'debit_card', 'bank_transfer', 'atm'].every((t) => pm(pf).not_allowed_types.includes(t)) && !pm(pf).not_allowed_types.includes('ticket'), pm(pf));
  o2 = await newOffice();
  r = await contract(o2, { method: 'card', cycle: 'annual', installments: 10 });
  pf = lastPref();
  check('anual em 10x: o link aceita ate 10 parcelas', r.status === 201 && pm(pf).max_installments === 10 && pf.items[0].unit_price === '1000.00' && pf.total_amount === '1000.00', pf);

  section('o pagamento e o aviso (webhook): a fonte da verdade e o Mercado Pago');
  let pay = await mockCall('/_mock/pay', { reference: inv1 });
  let h = await mpHook(pay.id);
  check('aviso assinado (topico order, id ORD...): o sistema consulta a order no Mercado Pago e fecha a fatura', ok(h) && invoice(inv1).status === 'paid' && invoice(inv1).paid === 10000, { h: h.json, inv: invoice(inv1) });
  check('a assinatura ficou ativa', psql(`SELECT s.status FROM subscriptions s JOIN customers c ON c.id = s.customer_id WHERE c.office_id = '${off.office}'`) === 'active');
  check('a nota fiscal (simulada) saiu pelo valor pago', psql(`SELECT count(*) FROM tax_invoices t JOIN customers c ON c.id = t.customer_id WHERE c.office_id = '${off.office}'`) === '1');
  h = await mpHook(pay.id);
  check('o mesmo aviso de novo: nada se aplica duas vezes', ok(h) && invoice(inv1).paid === 10000 && psql(`SELECT count(*) FROM tax_invoices t JOIN customers c ON c.id = t.customer_id WHERE c.office_id = '${off.office}'`) === '1', h.json);
  h = await mpHook(pay.id, { v1: 'a'.repeat(64) });
  check('aviso com assinatura falsa: 401 e nada acontece', h.status === 401 && h.json.code === 'SIGNATURE');
  h = await mpHook('ORD01NAOEXISTE');
  check('aviso de order que o Mercado Pago nao conhece: ignorado, sem erro', ok(h) && h.json.data.result === 'payment_not_found', h.json);
  h = await mpHook('999999999', { type: 'payment' });
  check('aviso do modelo antigo (payment) que o Mercado Pago nao conhece: ignorado, sem erro', ok(h) && h.json.data.result === 'payment_not_found', h.json);
  // assinatura com o id como chegou (maiusculas): aceita tambem
  {
    const ts = String(Math.floor(Date.now() / 1000)); const rid = 'rid-' + RUN;
    const v1 = crypto.createHmac('sha256', MP_SECRET).update(`id:${pay.id};request-id:${rid};ts:${ts};`).digest('hex');
    h = await raw('POST', `${V1}/webhooks/mercadopago?data.id=${pay.id}&type=order`, { body: JSON.stringify({ type: 'order', data: { id: pay.id } }), headers: { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': rid } });
    check('assinatura feita com o id em maiusculas (ORD...): aceita, e nada em dobro', ok(h) && invoice(inv1).paid === 10000, h.json);
  }

  section('anual parcelado com taxa: o valor pago inclui o que o parcelamento custou');
  const offA = await newOffice();
  r = await contract(offA, { method: 'card', cycle: 'annual', installments: 10 });
  const invA = r.json.data.invoice.id;
  pay = await mockCall('/_mock/pay', { reference: invA, installments: 10, totalPaidCents: 125000 });
  h = await mpHook(pay.id);
  const ia = invoice(invA);
  check('pago = o pedido (1.000) + a taxa (250) = 1.250; a taxa fica separada', ok(h) && ia.status === 'paid' && ia.paid === 125000 && ia.financing === 25000 && ia.principal === 100000, { h: h.json, ia });
  check('a nota sai por 1.250 (o valor realmente pago)', psql(`SELECT t.amount_cents FROM tax_invoices t JOIN customers c ON c.id = t.customer_id WHERE c.office_id = '${offA.office}'`) === '125000');
  mock.refundCalls.length = 0;
  r = await offA.m('POST', '/cancelar');
  const cA = mock.refundCalls[0];
  const refA = ok(r) ? r.json.data.refund_cents : -1;
  const payA = mock.byId.get(pay.id).transactions.payments[0];
  check('estorno do anual parcelado: o pedido ao Mercado Pago bate com o valor devolvido (parcial no pagamento da order quando e menos que o pago; total quando e tudo)',
    ok(r) && r.json.data.refund_status === 'done' && cA && (refA < 125000 ? (cA.body && cA.body.transactions[0].id === payA.id && cA.body.transactions[0].amount === money(refA)) : cA.body === null) && invoice(invA).refunded === refA,
    { r: r.json, call: cA, refA, inv: invoice(invA) });

  section('aviso do modelo antigo (topico payment, id numerico): o sistema acha a order pela fatura');
  const offL = await newOffice();
  r = await contract(offL, { method: 'card' });
  const invL = r.json.data.invoice.id;
  await mockCall('/_mock/pay', { reference: invL });
  const legacy = await mockCall('/_mock/legacy', { reference: invL });
  h = await mpHook(legacy.id, { type: 'payment' });
  check('aviso payment com id numerico: consulta o pagamento, acha a order pela fatura e fecha a fatura', ok(h) && invoice(invL).status === 'paid' && invoice(invL).paid === 10000, { h: h.json, inv: invoice(invL) });
  check('a busca por fatura respeitou a janela de ate 30 dias da API de Orders (o falso recusa mais que isso)', (mock.searches || 0) >= 2);

  section('sem aviso (desenvolvimento): POST /invoices/{id}/reconcile');
  const offR = await newOffice();
  r = await contract(offR, { method: 'card' });
  const invR = r.json.data.invoice.id;
  let rc = await call('POST', `/invoices/${invR}/reconcile`);
  check('order criada e ainda nao paga: nada a aplicar e a fatura continua pendente', ok(rc) && rc.json.data.payments === 1 && invoice(invR).status === 'pending' && !(rc.json.data.results || []).some((x) => x.result === 'applied'), rc.json);
  await mockCall('/_mock/pay', { reference: invR, status: 'pending', type: 'bank_transfer', amountCents: 10000 });
  rc = await call('POST', `/invoices/${invR}/reconcile`);
  check('pagamento pendente (Pix gerado, nao pago): a fatura continua pendente', ok(rc) && rc.json.data.payments === 1 && invoice(invR).status === 'pending', rc.json);
  await mockCall('/_mock/pay', { reference: invR });
  rc = await call('POST', `/invoices/${invR}/reconcile`);
  check('pagamento aprovado encontrado pela referencia: fatura paga', ok(rc) && invoice(invR).status === 'paid' && invoice(invR).paid === 10000, { rc: rc.json, inv: invoice(invR) });
  rc = await call('POST', `/invoices/${invR}/reconcile`);
  check('conferir de novo: idempotente (nada em dobro)', ok(rc) && invoice(invR).paid === 10000 && psql(`SELECT count(*) FROM tax_invoices t JOIN customers c ON c.id = t.customer_id WHERE c.office_id = '${offR.office}'`) === '1', rc.json);
  rc = await call('POST', `/invoices/${crypto.randomUUID()}/reconcile`);
  check('fatura que nao existe: 404', rc.status === 404 && rc.json.code === 'INVOICE-NOT-FOUND', rc.json);
  rc = await raw('POST', `${V1}/invoices/${invR}/reconcile`);
  check('sem login: 401', rc.status === 401);

  section('estorno (arrependimento de 7 dias) pelo Mercado Pago');
  const offW = await newOffice();
  r = await contract(offW, { method: 'card' });
  const invW = r.json.data.invoice.id;
  pay = await mockCall('/_mock/pay', { reference: invW });
  await mpHook(pay.id);
  mock.refundCalls.length = 0;
  r = await offW.m('POST', '/cancelar');
  check('cancelar na primeira semana: arrependimento, estorno concluido de 100,00', ok(r) && r.json.data.kind === 'withdrawal' && r.json.data.refund_status === 'done' && r.json.data.refund_cents === 10000, r.json);
  check('estorno de tudo o que foi pago: POST /v1/orders/{id}/refund SEM corpo (estorno total), com chave de idempotencia', mock.refundCalls.length === 1 && mock.refundCalls[0].order === pay.id && mock.refundCalls[0].body === null && mock.refundCalls[0].key.length > 8, mock.refundCalls);
  check('o Mercado Pago ficou com a order estornada e a fatura reflete', mock.byId.get(pay.id).status === 'refunded' && invoice(invW).refunded === 10000, { p: mock.byId.get(pay.id).status, inv: invoice(invW) });
  h = await mpHook(pay.id);
  check('o aviso do estorno depois: nada em dobro', ok(h) && invoice(invW).refunded === 10000, h.json);

  section('Checkout Pro com Orders como no teste de verdade: o pagamento entra como pagamento comum e a order fica "created"');
  const offC = await newOffice();
  r = await contract(offC, { method: 'card' });
  const invC = r.json.data.invoice.id;
  const ordC = lastOrder();
  check('o link traz o pref_id da preference que o Mercado Pago cria por tras', /[?&]pref_id=3787730570-pref-/.test(r.json.data.checkout.checkout.url), r.json.data.checkout);
  const cl = await mockCall('/_mock/payclassic', { reference: invC });
  rc = await call('POST', `/invoices/${invC}/reconcile`);
  check('conferir: a order sem pagamento, o Tramo acha o pagamento comum pela preference e fecha a fatura', ok(rc) && invoice(invC).status === 'paid' && invoice(invC).paid === 10000 && ordC.status === 'created', { rc: rc.json, inv: invoice(invC), order: ordC.status });
  check('a fatura guarda o id da ORDER (uma compra, um id)', psql(`SELECT mp_payment_id FROM invoices WHERE public_id = '${invC}'`) === ordC.id);
  rc = await call('POST', `/invoices/${invC}/reconcile`);
  check('conferir de novo: nada em dobro', ok(rc) && invoice(invC).paid === 10000 && psql(`SELECT count(*) FROM tax_invoices t JOIN customers c ON c.id = t.customer_id WHERE c.office_id = '${offC.office}'`) === '1', rc.json);
  h = await mpHook(cl.id, { type: 'payment' });
  check('o aviso do pagamento comum (topico payment, id numerico): aceito, nada em dobro', ok(h) && invoice(invC).paid === 10000 && psql(`SELECT count(*) FROM tax_invoices t JOIN customers c ON c.id = t.customer_id WHERE c.office_id = '${offC.office}'`) === '1', h.json);
  h = await mpHook(ordC.id);
  check('o aviso da order: aceito, nada em dobro', ok(h) && invoice(invC).paid === 10000, h.json);
  mock.classicRefunds.length = 0;
  r = await offC.m('POST', '/cancelar');
  check('arrependimento: estorno total no pagamento comum (POST /v1/payments/{id}/refunds sem corpo, com chave de idempotencia)',
    ok(r) && r.json.data.refund_status === 'done' && r.json.data.refund_cents === 10000 && mock.classicRefunds.length === 1 && mock.classicRefunds[0].payment === String(cl.id) && mock.classicRefunds[0].body === null && mock.classicRefunds[0].key.length > 8 && mock.classic.get(String(cl.id)).status === 'refunded' && invoice(invC).refunded === 10000,
    { r: r.json, calls: mock.classicRefunds });

  const offCA = await newOffice();
  r = await contract(offCA, { method: 'card', cycle: 'annual', installments: 10 });
  const invCA = r.json.data.invoice.id;
  const clA = await mockCall('/_mock/payclassic', { reference: invCA, installments: 10, totalPaidCents: 125000 });
  rc = await call('POST', `/invoices/${invCA}/reconcile`);
  const ica = invoice(invCA);
  check('anual 10x pelo pagamento comum: pago 1.250, taxa do parcelamento 250 separada, nota por 1.250', ok(rc) && ica.status === 'paid' && ica.paid === 125000 && ica.financing === 25000 && psql(`SELECT t.amount_cents FROM tax_invoices t JOIN customers c ON c.id = t.customer_id WHERE c.office_id = '${offCA.office}'`) === '125000', { rc: rc.json, ica });
  check('as parcelas e o meio vem do pagamento comum', psql(`SELECT installments || '|' || payment_method FROM invoices WHERE public_id = '${invCA}'`) === '10|card');
  mock.classicRefunds.length = 0;
  r = await offCA.m('POST', '/cancelar');
  const cCA = mock.classicRefunds[0];
  const refCA = ok(r) ? r.json.data.refund_cents : -1;
  check('estorno do anual parcelado no pagamento comum: o pedido bate com o valor devolvido (parcial com amount em reais; total sem corpo)',
    ok(r) && r.json.data.refund_status === 'done' && cCA && cCA.payment === String(clA.id) && (refCA < 125000 ? (cCA.body && cCA.body.amount === refCA / 100) : cCA.body === null) && invoice(invCA).refunded === refCA,
    { r: r.json, call: cCA, refCA, inv: invoice(invCA) });

  const offCP = await newOffice();
  r = await contract(offCP, { method: 'pix' });
  const invCP = r.json.data.invoice.id;
  await mockCall('/_mock/payclassic', { reference: invCP, status: 'pending', type: 'bank_transfer' });
  rc = await call('POST', `/invoices/${invCP}/reconcile`);
  check('pagamento comum pendente (Pix gerado, nao pago): a fatura continua pendente', ok(rc) && invoice(invCP).status === 'pending', rc.json);
  await mockCall('/_mock/payclassic', { reference: invCP, type: 'bank_transfer' });
  rc = await call('POST', `/invoices/${invCP}/reconcile`);
  check('o Pix pago depois (outro pagamento na mesma preference): vale o aprovado, fatura paga', ok(rc) && invoice(invCP).status === 'paid' && invoice(invCP).paid === 10000, { rc: rc.json, inv: invoice(invCP) });

  section('cupom do proprio Mercado Pago (campo "Inserir cupom"): pago MENOS que o pedido');
  const offMC = await newOffice();
  r = await contract(offMC, { method: 'card' });
  const invMC = r.json.data.invoice.id;
  await mockCall('/_mock/payclassic', { reference: invMC, totalPaidCents: 9000 });
  rc = await call('POST', `/invoices/${invMC}/reconcile`);
  check('pagamento aprovado de 90,00 numa cobranca de 100,00: a cobranca NAO fecha pelo valor cheio; vira pendencia "valor diferente"',
    ok(rc) && invoice(invMC).status === 'pending' && psql(`SELECT count(*) FROM billing_exceptions e JOIN invoices i ON i.id = e.invoice_id WHERE i.public_id = '${invMC}' AND e.kind = 'amount_mismatch'`) === '1',
    { rc: rc.json, inv: invoice(invMC) });
  const offMO = await newOffice();
  r = await contract(offMO, { method: 'card' });
  const invMO = r.json.data.invoice.id;
  await mockCall('/_mock/pay', { reference: invMO, totalPaidCents: 9000 });
  rc = await call('POST', `/invoices/${invMO}/reconcile`);
  check('o mesmo pela order (total_paid_amount menor): tambem vira pendencia', ok(rc) && invoice(invMO).status === 'pending' &&
    psql(`SELECT count(*) FROM billing_exceptions e JOIN invoices i ON i.id = e.invoice_id WHERE i.public_id = '${invMO}' AND e.kind = 'amount_mismatch'`) === '1', { rc: rc.json, inv: invoice(invMO) });

  section('falhas do provedor');
  await mockCall('/_mock/mode', { mode: 'fail' });
  const offF = await newOffice();
  r = await contract(offF, { method: 'card' });
  check('Mercado Pago com erro 500 ao gerar o link: 502 PROVIDER-ERROR (nada de detalhe do provedor)', r.status === 502 && r.json.code === 'PROVIDER-ERROR' && !r.text.includes('internal error'), r.json);
  await mockCall('/_mock/mode', { mode: 'ok' });
  r = await offF.m('POST', '/contratar', { plan_code: PLAN, cycle: 'monthly', payment_method: 'card', accept_terms: true, terms_version: 'termos-2026-12' });
  check('o provedor voltou: contratar funciona', r.status === 201 || r.status === 409, r.json);

  section('painel: estado da cobranca, assinatura de teste e link novo (com o Mercado Pago de verdade ligado)');
  let st = await call('GET', '/billing/status');
  check('GET /billing/status: cobranca ligada, simulacao disponivel, Mercado Pago de verdade', ok(st) && st.json.data.billing === true && st.json.data.simulation === true && st.json.data.mercadopago_live === true, st.json);
  st = await raw('GET', `${V1}/billing/status`);
  check('GET /billing/status sem login: 401', st.status === 401);
  const prefsAntes = mock.orders.length;
  let ts = await call('POST', '/sim/test-subscription', { plan_code: PLAN, cycle: 'annual', payment_method: 'card', installments: 10 });
  const tsData = ts.json && ts.json.data;
  check('assinatura de teste: 201, assinatura pendente, cobranca e link do Mercado Pago', ts.status === 201 && tsData.subscription.status === 'pending' && /order_id=ORD/.test(tsData.checkout.checkout.url) && mock.orders.length === prefsAntes + 1, ts.json);
  check('assinatura de teste: escritorio novo com e-mail de comprador de teste, order com ate 10 parcelas', tsData && /@testuser\.com$/.test(tsData.test_office.owner_email) && lastPref().payer.email === tsData.test_office.owner_email && lastPref().config.payment_method.max_installments === 10, { o: tsData && tsData.test_office, pm: lastPref().config });
  const det = await call('GET', `/subscriptions/${tsData.subscription.id}`);
  const inv0 = ok(det) && det.json.data.invoices[0];
  check('o detalhe traz o link da cobranca em aberto, o meio, as parcelas e a taxa do parcelamento', inv0 && inv0.checkout && inv0.checkout.url === tsData.checkout.checkout.url && inv0.payment_method === 'card' && inv0.installments === 10 && inv0.financing_cents === 0, inv0);
  let nl = await call('POST', `/invoices/${tsData.invoice.id}/checkout`);
  check('gerar link de novo com o mesmo valor ainda valendo: reaproveita (sem chamar o Mercado Pago)', ok(nl) && nl.json.data.checkout.url === tsData.checkout.checkout.url && mock.orders.length === prefsAntes + 1, nl.json);
  pay = await mockCall('/_mock/pay', { reference: tsData.invoice.id });
  rc = await call('POST', `/invoices/${tsData.invoice.id}/reconcile`);
  check('pagar e conferir pela assinatura de teste: aplicado', ok(rc) && rc.json.data.results[0].result === 'applied' && invoice(tsData.invoice.id).status === 'paid', rc.json);
  const det2 = await call('GET', `/subscriptions/${tsData.subscription.id}`);
  check('cobranca paga: o detalhe nao traz mais link', ok(det2) && det2.json.data.invoices[0].checkout === null && det2.json.data.status === 'active', det2.json.data && det2.json.data.invoices[0]);
  nl = await call('POST', `/invoices/${tsData.invoice.id}/checkout`);
  check('gerar link de cobranca paga: 409 INVOICE-CLOSED', nl.status === 409 && nl.json.code === 'INVOICE-CLOSED', nl.json);
  nl = await call('POST', `/invoices/${crypto.randomUUID()}/checkout`);
  check('gerar link de cobranca que nao existe: 404', nl.status === 404 && nl.json.code === 'INVOICE-NOT-FOUND', nl.json);
  ts = await call('POST', '/sim/test-subscription', { plan_code: 'plano-que-nao-existe', cycle: 'monthly' });
  check('assinatura de teste com plano que nao existe: erro claro, nada criado', ts.status === 404 || ts.status === 422, ts.json);
  ts = await call('POST', '/sim/test-subscription', { plan_code: PLAN, cycle: 'semanal' });
  check('assinatura de teste com ciclo invalido: 422', ts.status === 422, ts.json);
  ts = await raw('POST', `${V1}/sim/test-subscription`, { body: { plan_code: PLAN, cycle: 'monthly' } });
  check('assinatura de teste sem login: 401', ts.status === 401);

  section('as rotas do Mercado Pago simulado ficam fora quando o de verdade esta ligado');
  let s = await call('POST', '/sim/mercadopago/pay', { invoice_id: invR });
  check('/sim/mercadopago/pay: 409 MP-LIVE', s.status === 409 && s.json.code === 'MP-LIVE', s.json);
  s = await call('GET', '/sim/mercadopago/payments');
  check('/sim/mercadopago/payments: 409 MP-LIVE', s.status === 409 && s.json.code === 'MP-LIVE', s.json);

  // por ultimo: tira a credencial do .env e grava outra pelo painel (o resto da bateria usa a do .env)
  section('trocar a credencial aposenta os links antigos (o link velho e de outra conta: o cartao seria recusado)');
  ts = await call('POST', '/sim/test-subscription', { plan_code: PLAN, cycle: 'monthly', payment_method: 'card' });
  const tsOld = ts.json && ts.json.data;
  const urlOld = tsOld && tsOld.checkout.checkout.url;
  check('link criado com a credencial atual', ts.status === 201 && /order_id=ORD/.test(urlOld || '') && mock.lastCreateAuth === 'Bearer ' + TOKEN_MOCK, ts.json);
  check('o link guarda qual credencial o criou (impressao do token, nunca o token)', (() => { const v = psql(`SELECT k.issuer FROM invoice_checkouts k JOIN invoices i ON i.id = k.invoice_id WHERE i.public_id = '${tsOld.invoice.id}'`); return /^mp:homologacao:[0-9a-f]{16}$/.test(v) && !v.includes(TOKEN_MOCK); })());
  r = await call('PUT', '/integrations/mercadopago/values/homologacao', { values: { access_token: TOKEN_NOVO } });
  check('grava um token novo pelo painel', ok(r), r.json);
  let dt = await call('GET', `/subscriptions/${tsOld.subscription.id}`);
  check('o detalhe da assinatura nao mostra mais o link velho (o painel oferece "Gerar link")', ok(dt) && dt.json.data.invoices[0].checkout === null, dt.json.data && dt.json.data.invoices[0]);
  const antesNovo = mock.orders.length;
  nl = await call('POST', `/invoices/${tsOld.invoice.id}/checkout`);
  check('gerar link: cria uma order NOVA com o token novo (nao devolve o link velho)', ok(nl) && nl.json.data.checkout.url !== urlOld && mock.orders.length === antesNovo + 1 && mock.lastCreateAuth === 'Bearer ' + TOKEN_NOVO, { nl: nl.json, auth: mock.lastCreateAuth });
  dt = await call('GET', `/subscriptions/${tsOld.subscription.id}`);
  check('o detalhe passa a mostrar o link novo', ok(dt) && dt.json.data.invoices[0].checkout && dt.json.data.invoices[0].checkout.url === nl.json.data.checkout.url, dt.json.data && dt.json.data.invoices[0]);
  nl = await call('POST', `/invoices/${tsOld.invoice.id}/checkout`);
  check('gerar link de novo: agora reaproveita o novo', ok(nl) && mock.orders.length === antesNovo + 1, nl.json);
  const getsAntes = mock.gets.length;
  pay = await mockCall('/_mock/pay', { reference: tsOld.invoice.id });
  rc = await call('POST', `/invoices/${tsOld.invoice.id}/reconcile`);
  const oldOrderId = new URL(urlOld).searchParams.get('order_id');
  check('conferir: acha o pagamento da order nova e nem pede ao Mercado Pago a order da credencial antiga', ok(rc) && invoice(tsOld.invoice.id).status === 'paid' && mock.gets.slice(getsAntes).includes(pay.id) && !mock.gets.slice(getsAntes).includes(oldOrderId), { rc: rc.json, gets: mock.gets.slice(getsAntes) });

  mockServer.close();
  console.log(failed ? `\n${failed} FALHA(S): ${failures.join(' | ')}\n(${passed} ok)` : `\nTUDO OK: ${passed} verificacoes ok, 0 com falha`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('ERRO', e); process.exit(1); });
