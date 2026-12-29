#!/usr/bin/env node
'use strict';
/*
 * Cupons de desconto da Tramo (tramo-admin, migration 014): cadastro no painel, conferencia pelo Socio, contratacao com
 * cupom, renovacoes (so a primeira, N cobrancas, para sempre), limites (validade, usos, um por escritorio, planos, ciclos),
 * minimo de R$ 1,00, cobranca zerada (cupom de 100%: sem Mercado Pago e sem nota, cobra no proximo vencimento), parcelas sobre o valor com desconto, devolucao do uso e o estorno pelo valor pago.
 * Mercado Pago e Bling SIMULADOS; usa o relogio simulado e roda o agendador quando precisa.
 *
 * O servico precisa estar como para admin-assinaturas.cjs (cabecalho dele): APP_SCHEDULER__ENABLED=false, as chaves de
 * integracao, APP_MERCADOPAGO__WEBHOOK_SECRET, fora de producao. SO EM BANCO DESCARTAVEL: mexe no relogio e cria planos.
 *
 *   ADMIN_URL=http://127.0.0.1:9301 ADMIN_USER=... ADMIN_PASS=... INTEGRATION_APP_KEY=... INTEGRATION_SECRET=... ADMIN_DB=...
 *   node C:\GitdigitallTI\tramo_v2\api\baterias\cupons.cjs      # esperado: TUDO OK
 */
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const BASE = process.env.ADMIN_URL || 'http://127.0.0.1:9301';
const V1 = '/admin-api/v1';
const USER = process.env.ADMIN_USER || '';
const PASS = process.env.ADMIN_PASS || '';
const APP_KEY = process.env.INTEGRATION_APP_KEY || '';
const SECRET = process.env.INTEGRATION_SECRET || '';
const PG = process.env.PG_CONTAINER || 'tramo-api-postgres';
const DB = process.env.ADMIN_DB || 'tramo_admin_bat';
const RUN = Date.now().toString(36).slice(-6).toUpperCase();
if (!USER || !PASS || !APP_KEY || !SECRET) { console.error('Faltam ADMIN_USER, ADMIN_PASS, INTEGRATION_APP_KEY e INTEGRATION_SECRET.'); process.exit(2); }

let passed = 0, failed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  OK     ' + name); }
  else { failed++; failures.push(name); console.log('  FALHA  ' + name + (detail !== undefined ? '  -> ' + JSON.stringify(detail).slice(0, 700) : '')); }
}
const section = (t) => console.log('\n== ' + t);

async function raw(method, path, { body, token, headers } = {}) {
  const h = { ...(headers || {}) };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = 'Bearer ' + token;
  const res = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* nao-JSON */ }
  return { status: res.status, json, text };
}
let TOKEN = '';
const call = (method, path, body) => raw(method, V1 + path, { body, token: TOKEN });
const ok = (r) => r.status >= 200 && r.status < 300 && r.json && r.json.success === true;
const fail = (r, status, code) => r.status === status && r.json && r.json.code === code;
function psql(query) {
  try { return execFileSync('docker', ['exec', PG, 'psql', '-U', 'tramo', '-d', DB, '-X', '-q', '-At', '-F', '|', '-v', 'ON_ERROR_STOP=1', '-c', query], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); }
  catch (e) { return ''; }
}
function integ(method, path, body) {
  const text = JSON.stringify(body);
  const ts = Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac('sha256', SECRET).update(ts + '.' + text).digest('hex');
  return fetch(BASE + V1 + path, { method, headers: { 'Content-Type': 'application/json', 'X-App-Key': APP_KEY, 'X-Timestamp': String(ts), 'X-Signature': sig }, body: text })
    .then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));
}
function cnpj() {
  const d = Array.from({ length: 12 }, () => Math.floor(Math.random() * 10)); d[8] = 0; d[9] = 0; d[10] = 0; d[11] = 1;
  const dv = (arr) => { const w = arr.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; const s = arr.reduce((a, x, i) => a + x * w[i], 0) % 11; return s < 2 ? 0 : 11 - s; };
  d.push(dv(d)); d.push(dv(d));
  return d.join('');
}

// o relogio simulado: so anda para a frente
const DAY = 86400000;
const T0 = Date.now();
async function setClock(days) {
  const r = await call('PUT', '/sim/clock', { at: new Date(T0 + days * DAY).toISOString().replace(/\.\d+Z$/, 'Z') });
  if (!ok(r)) throw new Error('relogio: ' + JSON.stringify(r.json));
}
async function tick(days) {
  if (days !== undefined) await setClock(days);
  const r = await call('POST', '/scheduler/run', {});
  if (!ok(r)) throw new Error('agendador: ' + JSON.stringify(r.json));
}
const brtDay = (days) => new Date(T0 + days * DAY - 3 * 3600000).toISOString().slice(0, 10);

const PLAN = `cp-${RUN.toLowerCase()}-pro`, OTHER = `cp-${RUN.toLowerCase()}-outro`;
async function createPlan(code, monthly, annual) {
  let r = await call('POST', '/plans', { code, name: 'Cupom ' + code, sort: 9300 });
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
  const body = { tramo_office_id: office, office_name: 'Escritorio Cupom ' + office.slice(0, 4), owner_name: 'Dona Teste', owner_email: `dona-${office.slice(0, 6)}@exemplo.test`, document: cnpj(), phone: '11999990000', address: { street: 'Rua A', number: '10', city: 'Sao Paulo', state: 'SP', zip: '01000000' } };
  const c = await integ('POST', '/clientes', body);
  if (c.status !== 201) throw new Error('cliente: ' + JSON.stringify(c.json));
  const off = { office };
  off.session = async () => {
    const l = await integ('POST', '/sessoes-gestao', { tramo_office_id: office, user_name: 'Socio', user_email: 'socio@exemplo.test', active_users: 1, storage_gb_used: 1 });
    const x = await raw('POST', V1 + '/gestao/sessao', { body: { code: l.json.data.code } });
    off.token = x.json.data.token;
  };
  await off.session();
  off.m = (method, path, b) => raw(method, V1 + '/gestao' + path, { body: b, token: off.token });
  off.contract = (o = {}) => off.m('POST', '/contratar', { plan_code: o.plan || PLAN, cycle: o.cycle || 'monthly', payment_method: o.method || 'pix', accept_terms: true, terms_version: 'termos-2026-12', ...(o.coupon ? { coupon_code: o.coupon } : {}), ...(o.installments ? { installments: o.installments } : {}) });
  off.preview = (code, o = {}) => off.m('POST', '/cupom', { code, plan_code: o.plan || PLAN, cycle: o.cycle || 'monthly' });
  return off;
}
const invs = (office) => psql(`SELECT i.kind, i.status, i.principal_cents, i.discount_cents, COALESCE(i.paid_cents, 0), COALESCE(c2.code, ''), CAST(i.public_id AS text) FROM invoices i JOIN customers c ON c.id = i.customer_id LEFT JOIN coupons c2 ON c2.id = i.coupon_id WHERE c.office_id = '${office}' ORDER BY i.id`)
  .split('\n').filter(Boolean).map((l) => { const p = l.split('|'); return { kind: p[0], status: p[1], principal: +p[2], discount: +p[3], paid: +p[4], coupon: p[5], id: p[6] }; });
const sub = (office) => { const p = psql(`SELECT s.id, s.status, s.price_cents, s.coupon_charges_used, COALESCE(c2.code, ''), s.period_end FROM subscriptions s JOIN customers c ON c.id = s.customer_id LEFT JOIN coupons c2 ON c2.id = s.coupon_id WHERE c.office_id = '${office}' ORDER BY s.id DESC LIMIT 1`).split('|'); return { id: +p[0], status: p[1], price: +p[2], used: +p[3], coupon: p[4], periodEnd: p[5] }; };
const pay = (invoiceId) => call('POST', '/sim/mercadopago/pay', { invoice_id: invoiceId });
const coupon = (body) => call('POST', '/coupons', body);
// gera a proxima renovacao (o relogio vai ate o fim do periodo) e paga
let clockDays = 0;
async function renewAndPay(off) {
  const end = sub(off.office).periodEnd;
  const days = Math.ceil((Date.parse(end + 'T15:00:00Z') - T0) / DAY);
  clockDays = Math.max(clockDays + 1, days);
  await tick(clockDays);
  const last = invs(off.office).filter((i) => i.kind === 'renewal' && i.status !== 'canceled').pop();
  if (!last) return null;
  const p = await pay(last.id);
  if (!ok(p)) throw new Error('pagar renovacao: ' + JSON.stringify(p.json));
  return invs(off.office).find((i) => i.id === last.id);
}

(async () => {
  const l = await raw('POST', V1 + '/auth/login', { body: { username: USER, password: PASS } });
  if (!ok(l)) { console.error('login: ' + JSON.stringify(l.json)); process.exit(2); }
  TOKEN = l.json.data.token;
  await createPlan(PLAN, 10000, 100000);
  await createPlan(OTHER, 20000, 200000);
  let ir = await call('GET', '/installment-rules');
  if (!ok(ir) || !ir.json.data.current || ir.json.data.current.max_installments !== 12 || ir.json.data.current.min_installment_cents !== 5000)
    ir = await call('POST', '/installment-rules', { max_installments: 12, min_installment_cents: 5000 });

  section('cadastro no painel');
  const C = (s) => `${s}${RUN}`;
  let r = await coupon({ code: C('bemvindo'), description: 'Boas-vindas', kind: 'percent', percent: 15, duration: 'once' });
  check('cria cupom de 15% na primeira cobranca: 201, codigo em maiusculas, situacao ativa, sem usos', r.status === 201 && r.json.data.code === C('BEMVINDO') && r.json.data.percent === 15 && r.json.data.state === 'active' && r.json.data.redemptions === 0, r.json);
  const idBemvindo = r.json.data.id;
  r = await coupon({ code: C('bemvindo').toLowerCase(), kind: 'percent', percent: 10, duration: 'once' });
  check('mesmo codigo (sem diferenca de maiusculas): 409 DUP-COUPON', fail(r, 409, 'DUP-COUPON'), r.json);
  const bad = [
    [{ code: 'a b', kind: 'percent', percent: 10, duration: 'once' }, 'codigo com espaco'],
    [{ code: 'AB', kind: 'percent', percent: 10, duration: 'once' }, 'codigo curto'],
    [{ code: C('X1'), kind: 'percent', percent: 0, duration: 'once' }, 'percentual 0'],
    [{ code: C('X2'), kind: 'percent', percent: 100.01, duration: 'once' }, 'percentual acima de 100'],
    [{ code: C('X3'), kind: 'percent', percent: 12.345, duration: 'once' }, 'percentual com 3 casas'],
    [{ code: C('X4'), kind: 'fixed', amount_cents: 0, duration: 'once' }, 'valor fixo 0'],
    [{ code: C('X5'), kind: 'percent', percent: 10, duration: 'repeating' }, 'repeating sem o numero de cobrancas'],
    [{ code: C('X6'), kind: 'percent', percent: 10, duration: 'repeating', duration_charges: 1 }, 'repeating com 1 cobranca'],
    [{ code: C('X7'), kind: 'brinde', duration: 'once' }, 'tipo desconhecido'],
    [{ code: C('X8'), kind: 'percent', percent: 10, duration: 'sempre' }, 'duracao desconhecida'],
    [{ code: C('X9'), kind: 'percent', percent: 10, duration: 'once', for_monthly: false, for_annual: false }, 'nenhum ciclo'],
    [{ code: C('XA'), kind: 'percent', percent: 10, duration: 'once', valid_from: '2027-02-10', valid_until: '2027-02-01' }, 'fim antes do inicio'],
    [{ code: C('XB'), kind: 'percent', percent: 10, duration: 'once', plan_codes: ['plano-que-nao-existe'] }, 'plano que nao existe'],
    [{ code: C('XC'), kind: 'percent', percent: 10, duration: 'once', max_redemptions: 0 }, 'limite de usos 0'],
    [{ code: C('XD'), kind: 'percent', percent: 10, duration: 'once', valid_from: '10/02/2027' }, 'data fora do formato'],
  ];
  for (const [b, nome] of bad) { r = await coupon(b); check('recusa ' + nome + ': 422 VAL-COUPON', fail(r, 422, 'VAL-COUPON'), r.json); }
  check('nada foi gravado com as recusas', psql(`SELECT count(*) FROM coupons WHERE code LIKE 'X_${RUN}'`) === '0');
  r = await call('PATCH', `/coupons/${idBemvindo}`, { description: 'Boas-vindas 2027', max_redemptions: 500 });
  check('muda descricao e limite de usos: 200', ok(r) && r.json.data.description === 'Boas-vindas 2027' && r.json.data.max_redemptions === 500, r.json);
  r = await call('PATCH', `/coupons/${idBemvindo}`, { percent: 50 });
  check('mudar o desconto: 422 COUPON-IMMUTABLE (crie outro cupom)', fail(r, 422, 'COUPON-IMMUTABLE'), r.json);
  r = await call('PATCH', `/coupons/${idBemvindo}`, { code: 'OUTRO' });
  check('mudar o codigo: 422 COUPON-IMMUTABLE', fail(r, 422, 'COUPON-IMMUTABLE'), r.json);
  r = await call('GET', '/coupons');
  check('lista traz o cupom', ok(r) && r.json.data.some((c) => c.id === idBemvindo));
  r = await call('GET', `/coupons/${idBemvindo}`);
  check('detalhe traz a lista de usos (vazia)', ok(r) && Array.isArray(r.json.data.uses) && r.json.data.uses.length === 0, r.json);
  r = await call('GET', '/coupons/999999999');
  check('cupom que nao existe: 404 COUPON-NOT-FOUND', fail(r, 404, 'COUPON-NOT-FOUND'), r.json);
  r = await raw('GET', V1 + '/coupons');
  check('sem login: 401', r.status === 401);
  check('auditoria registra criar e mudar (as recusas nao)', psql(`SELECT string_agg(action, ',' ORDER BY id) FROM admin_audit WHERE entity = 'coupon' AND entity_id = '${idBemvindo}'`) === 'coupon.create,coupon.update');

  section('o Socio confere o cupom antes de contratar (POST /gestao/cupom)');
  let off = await newOffice();
  r = await off.preview(C('bemvindo').toLowerCase());
  check('codigo digitado em minusculas: serve; mostra preco 100,00, desconto 15,00 e primeira cobranca 85,00', ok(r) && r.json.data.price_cents === 10000 && r.json.data.discount_cents === 1500 && r.json.data.first_charge_cents === 8500 && r.json.data.duration === 'once', r.json);
  r = await off.preview('NAOEXISTE' + RUN);
  check('cupom que nao existe: 422 COUPON-NOT-FOUND', fail(r, 422, 'COUPON-NOT-FOUND'), r.json);
  await coupon({ code: C('INATIVO'), kind: 'percent', percent: 10, duration: 'once', active: false });
  r = await off.preview(C('INATIVO'));
  check('cupom desativado: 422 COUPON-INACTIVE', fail(r, 422, 'COUPON-INACTIVE'), r.json);
  await coupon({ code: C('FUTURO'), kind: 'percent', percent: 10, duration: 'once', valid_from: brtDay(400) });
  r = await off.preview(C('FUTURO'));
  check('cupom que ainda nao comecou: 422 COUPON-NOT-YET, com a data', fail(r, 422, 'COUPON-NOT-YET') && /\d{2}\/\d{2}\/\d{4}/.test(r.json.error), r.json);
  await coupon({ code: C('VENCIDO'), kind: 'percent', percent: 10, duration: 'once', valid_until: brtDay(-2) });
  r = await off.preview(C('VENCIDO'));
  check('cupom vencido: 422 COUPON-EXPIRED, com a data', fail(r, 422, 'COUPON-EXPIRED') && /\d{2}\/\d{2}\/\d{4}/.test(r.json.error), r.json);
  await coupon({ code: C('ANUAL'), kind: 'percent', percent: 10, duration: 'once', for_monthly: false });
  r = await off.preview(C('ANUAL'));
  check('cupom so do anual, pedido no mensal: 422 COUPON-NOT-FOR-CYCLE', fail(r, 422, 'COUPON-NOT-FOR-CYCLE'), r.json);
  await coupon({ code: C('SOOUTRO'), kind: 'percent', percent: 10, duration: 'once', plan_codes: [OTHER] });
  r = await off.preview(C('SOOUTRO'));
  check('cupom de outro plano: 422 COUPON-NOT-FOR-PLAN', fail(r, 422, 'COUPON-NOT-FOR-PLAN'), r.json);
  r = await off.preview(C('SOOUTRO'), { plan: OTHER });
  check('o mesmo cupom no plano dele: serve', ok(r) && r.json.data.discount_cents === 2000, r.json);
  await coupon({ code: C('MENOS700'), kind: 'fixed', amount_cents: 70000, duration: 'once' });
  r = await off.preview(C('MENOS700'), { cycle: 'annual' });
  check('anual: as parcelas sao sobre o valor com desconto (1.000 - 700 = 300: ate 6x de 50)', ok(r) && r.json.data.first_charge_cents === 30000 && r.json.data.installments && r.json.data.installments.max === 6, r.json);
  r = await raw('POST', V1 + '/gestao/cupom', { body: { code: C('BEMVINDO'), plan_code: PLAN, cycle: 'monthly' } });
  check('sem sessao do Socio: 401', r.status === 401);
  check('conferir nao grava uso', psql(`SELECT count(*) FROM coupon_redemptions r JOIN coupons c ON c.id = r.coupon_id WHERE c.code LIKE '%${RUN}'`) === '0');

  section('contratar com cupom de 15% na primeira cobranca (once)');
  r = await off.contract({ coupon: C('bemvindo'), method: 'card' });
  const inv1 = r.json && r.json.data && r.json.data.invoice;
  check('201; a cobranca sai com 85,00 e guarda o desconto de 15,00', r.status === 201 && inv1.principal_cents === 8500 && inv1.discount_cents === 1500 && r.json.data.subscription.coupon && r.json.data.subscription.coupon.code === C('BEMVINDO'), r.json);
  check('o link de pagamento ja vai com o valor com desconto', psql(`SELECT k.amount_cents FROM invoice_checkouts k JOIN invoices i ON i.id = k.invoice_id WHERE i.public_id = '${inv1.id}' ORDER BY k.id DESC LIMIT 1`) === '8500');
  let p = await pay(inv1.id);
  check('pagar: cobranca paga por 85,00; a assinatura fica com o preco de tabela (100,00)', ok(p) && invs(off.office)[0].paid === 8500 && sub(off.office).price === 10000 && sub(off.office).status === 'active', { p: p.json, i: invs(off.office), s: sub(off.office) });
  check('a nota (simulada) sai pelo valor pago: 85,00', psql(`SELECT t.amount_cents FROM tax_invoices t JOIN customers c ON c.id = t.customer_id WHERE c.office_id = '${off.office}'`) === '8500');
  let det = await call('GET', `/subscriptions/${sub(off.office).id}`);
  check('o detalhe da assinatura (painel) mostra o cupom e o desconto da cobranca', ok(det) && det.json.data.coupon.code === C('BEMVINDO') && det.json.data.coupon.charges_left === 0 && det.json.data.invoices[0].discount_cents === 1500 && det.json.data.invoices[0].coupon_code === C('BEMVINDO'), det.json.data && { c: det.json.data.coupon, i: det.json.data.invoices[0] });
  let sm = await off.m('GET', '/assinatura');
  check('o Socio ve o cupom na assinatura', ok(sm) && sm.json.data.coupon && sm.json.data.coupon.code === C('BEMVINDO'), sm.json);
  const offOnce = off;

  section('so a primeira cobranca, N cobrancas e para sempre: as renovacoes');
  await coupon({ code: C('TRESMESES'), kind: 'percent', percent: 20, duration: 'repeating', duration_charges: 3 });
  await coupon({ code: C('SEMPRE'), kind: 'fixed', amount_cents: 1000, duration: 'forever' });
  const offRep = await newOffice();
  r = await offRep.contract({ coupon: C('TRESMESES') });
  await pay(r.json.data.invoice.id);
  const offFor = await newOffice();
  r = await offFor.contract({ coupon: C('SEMPRE'), cycle: 'annual' });
  check('para sempre, R$ 10 no anual: primeira cobranca 990,00', ok(r) && r.json.data.invoice.principal_cents === 99000, r.json);
  await pay(r.json.data.invoice.id);
  let ren = await renewAndPay(offOnce);
  check('once: a primeira renovacao ja vem cheia (100,00, sem desconto)', ren && ren.principal === 10000 && ren.discount === 0 && ren.coupon === '', ren);
  const repRen = [];
  for (let i = 0; i < 3; i++) repRen.push(await renewAndPay(offRep));
  check('repeating 3: primeira (80,00) + 2 renovacoes com 20% (80,00); a 3a renovacao volta a 100,00',
    invs(offRep.office)[0].principal === 8000 && repRen[0].principal === 8000 && repRen[1].principal === 8000 && repRen[2].principal === 10000 && repRen[2].discount === 0,
    invs(offRep.office).map((i) => [i.kind, i.principal, i.discount]));
  check('repeating 3: a assinatura contou 3 cobrancas com desconto e faltam 0', sub(offRep.office).used === 3);
  r = await call('PATCH', `/coupons/${psql(`SELECT id FROM coupons WHERE code = '${C('SEMPRE')}'`)}`, { active: false });
  ren = await renewAndPay(offFor);
  check('para sempre: a renovacao do anual vem com desconto, mesmo com o cupom desativado depois (a regra vale como foi contratada)', ok(r) && ren && ren.principal === 99000 && ren.discount === 1000, ren);
  const offFor2 = await newOffice();
  r = await offFor2.contract({ coupon: C('SEMPRE'), cycle: 'annual' });
  check('cupom desativado: ninguem novo usa (422 COUPON-INACTIVE)', fail(r, 422, 'COUPON-INACTIVE'), r.json);

  section('os e-mails de renovacao falam do cupom (migration 015)');
  await tick(clockDays);   // manda o que ficou na fila
  const mails = (office, kind) => psql(`SELECT m.status || '|' || COALESCE(m.data ->> 'discount_cents', '') || '|' || COALESCE(m.data ->> 'coupon_ended_code', '') || '|' || replace(m.html, chr(10), ' ') FROM email_outbox m JOIN customers c ON c.id = m.customer_id WHERE c.office_id = '${office}' AND m.kind = '${kind}' ORDER BY m.id`)
    .split('\n').filter(Boolean).map((l) => { const p = l.split('|'); return { status: p[0], discount: p[1], ended: p[2], html: p.slice(3).join('|').replace(/\u00a0/g, ' ') }; });
  const rm = mails(offRep.office, 'renewal_invoice');
  check('repeating 3 (Pix): os e-mails de renovacao foram enviados', rm.length >= 3 && rm.every((m) => m.status === 'sent'), rm.map((m) => [m.status, m.discount, m.ended]));
  check('o aviso de fim sai uma vez so: as renovacoes seguintes nao falam de cupom', rm.slice(3).every((m) => m.discount === '' && m.ended === '' && !m.html.includes('cupom')), rm.slice(3).map((m) => [m.discount, m.ended]));
  check('as 2 renovacoes com desconto dizem o cupom, o desconto e o valor do plano', rm.slice(0, 2).every((m) => m.discount === '2000' && m.html.includes('desconto do cupom <strong>' + C('TRESMESES') + '</strong>: R$ 20,00 a menos') && m.html.includes('o valor do plano é R$ 100,00')), rm.slice(0, 2).map((m) => m.html.slice(m.html.indexOf('paga:'), m.html.indexOf('paga:') + 400)));
  check('a renovacao sem desconto avisa que o desconto terminou e que o valor volta ao preco do plano', rm[2] && rm[2].ended === C('TRESMESES') && rm[2].html.includes('desconto do cupom <strong>' + C('TRESMESES') + '</strong> terminou') && !rm[2].html.includes('a menos'), rm[2] && rm[2].html.slice(rm[2].html.indexOf('paga:'), rm[2].html.indexOf('paga:') + 400));
  const am = mails(offOnce.office, 'renewal_invoice');
  check('contratou no cartao com cupom "so a primeira": o aviso da 1a renovacao diz que o desconto terminou', am.length >= 1 && am[0].ended === C('BEMVINDO') && am[0].html.includes('terminou na cobrança anterior'), am.map((m) => [m.status, m.ended]));
  const fm = mails(offFor.office, 'renewal_invoice');
  check('para sempre: o e-mail da renovacao traz o desconto, e nao fala em fim', fm.length >= 1 && fm[0].discount === '1000' && !fm[0].html.includes('terminou'), fm.map((m) => [m.discount, m.ended]));
  const pv = await call('POST', '/email-templates/renewal_invoice/preview', {});
  check('a previa do modelo (painel) mostra o paragrafo do desconto com os dados de exemplo', ok(pv) && pv.json.data.html.replace(/\u00a0/g, ' ').includes('desconto do cupom <strong>BEMVINDO20</strong>: R$ 20,00 a menos') && !pv.json.data.warning, pv.json && pv.json.data && pv.json.data.warning);
  const tv = await call('GET', '/email-templates/renewal_invoice');
  check('as 4 variaveis novas aparecem no modelo para quem edita', ok(tv) && ['desconto', 'cupom', 'valor_sem_desconto', 'cupom_terminou'].every((n) => tv.json.data.variables.some((v) => v.name === n)));

  section('minimo de R$ 1,00, limite de usos, um por escritorio, uso devolvido');
  await coupon({ code: C('QUASETUDO'), kind: 'fixed', amount_cents: 9990, duration: 'once' });
  const offMin = await newOffice();
  r = await offMin.contract({ coupon: C('QUASETUDO') });
  check('desconto maior que o preco menos R$ 1,00: a cobranca fica em R$ 1,00 (desconto limitado a 99,00)', ok(r) && r.json.data.invoice.principal_cents === 100 && r.json.data.invoice.discount_cents === 9900, r.json);
  const r1 = await coupon({ code: C('UMSO'), kind: 'percent', percent: 30, duration: 'once', max_redemptions: 1 });
  const offA = await newOffice(), offB = await newOffice();
  r = await offA.contract({ coupon: C('UMSO') });
  check('limite de 1 uso: o primeiro escritorio usa', ok(r) && r.json.data.invoice.principal_cents === 7000, r.json);
  r = await offB.contract({ coupon: C('UMSO') });
  check('o segundo: 422 COUPON-EXHAUSTED', fail(r, 422, 'COUPON-EXHAUSTED'), r.json);
  r = await offA.contract({});
  check('o primeiro troca a contratacao (nao paga) por outra sem cupom: o uso volta', ok(r) && psql(`SELECT count(*) FROM coupon_redemptions WHERE coupon_id = ${r1.json.data.id} AND released_at IS NULL`) === '0');
  r = await offB.contract({ coupon: C('UMSO') });
  check('agora o segundo escritorio consegue usar', ok(r) && r.json.data.invoice.principal_cents === 7000, r.json);
  const d1 = await call('GET', `/coupons/${r1.json.data.id}`);
  check('o detalhe do cupom mostra os 2 usos (1 devolvido) e o estado "esgotado"', ok(d1) && d1.json.data.uses.length === 2 && d1.json.data.uses.filter((u) => u.released_at).length === 1 && d1.json.data.state === 'exhausted' && d1.json.data.redemptions === 1, d1.json.data);
  // um por escritorio: desiste em 7 dias e tenta de novo com o mesmo cupom
  const offW = await newOffice();
  r = await offW.contract({ coupon: C('bemvindo'), method: 'card' });
  const invW = r.json.data.invoice.id;
  await pay(invW);
  r = await offW.m('POST', '/cancelar');
  check('arrependimento com cupom: devolve o que foi pago (85,00), nao o preco cheio', ok(r) && r.json.data.kind === 'withdrawal' && r.json.data.refund_cents === 8500, r.json);
  r = await offW.contract({ coupon: C('bemvindo') });
  check('o mesmo escritorio contrata de novo com o mesmo cupom: 422 COUPON-ALREADY-USED', fail(r, 422, 'COUPON-ALREADY-USED'), r.json);
  r = await offW.contract({});
  check('sem o cupom, contrata normalmente', ok(r));

  section('cupom que zera a cobranca: sem Mercado Pago, sem nota, cobra no proximo vencimento (migration 025)');
  const rowOf = (office) => { const p = psql(`SELECT s.status, s.charge_mode, s.price_cents, s.period_start, s.period_end, s.installments FROM subscriptions s JOIN customers c ON c.id = s.customer_id WHERE c.office_id = '${office}' ORDER BY s.id DESC LIMIT 1`).split('|'); return { status: p[0], mode: p[1], price: +p[2], start: p[3], end: p[4], inst: +p[5] }; };
  const conta = (tabela, office) => +psql(`SELECT count(*) FROM ${tabela} x JOIN invoices i ON i.id = x.invoice_id JOIN customers c ON c.id = i.customer_id WHERE c.office_id = '${office}'`);
  const emails = (office) => psql(`SELECT m.kind FROM email_outbox m JOIN customers c ON c.id = m.customer_id WHERE c.office_id = '${office}' ORDER BY m.id`).split('\n').filter(Boolean);
  const passa = async (office) => { clockDays = Math.max(clockDays + 1, Math.ceil((Date.parse(rowOf(office).end + 'T15:00:00Z') - T0) / DAY)); await tick(clockDays); };
  await coupon({ code: C('GRATIS'), kind: 'percent', percent: 100, duration: 'once' });
  await coupon({ code: C('GRATIS2'), kind: 'percent', percent: 100, duration: 'repeating', duration_charges: 2 });
  await coupon({ code: C('MAIOR'), kind: 'fixed', amount_cents: 999900, duration: 'once' });
  const offZ = await newOffice();
  r = await offZ.preview(C('GRATIS'));
  check('conferir o cupom de 100%: primeira cobranca 0,00', ok(r) && r.json.data.discount_cents === 10000 && r.json.data.first_charge_cents === 0, r.json);
  r = await offZ.contract({ coupon: C('GRATIS'), method: 'card' });
  check('contratar: 201, sem link de pagamento, cobranca de 0,00 ja quitada', r.status === 201 && r.json.data.checkout === null && r.json.data.invoice.principal_cents === 0 && r.json.data.invoice.status === 'paid' && r.json.data.invoice.period_end === rowOf(offZ.office).end, r.json);
  let z = rowOf(offZ.office);
  check('a assinatura fica ativa na hora, com o preco de tabela; a proxima cobranca sai por link (nenhum cartao foi informado)', z.status === 'active' && z.price === 10000 && z.mode === 'link', z);
  check('nada foi ao Mercado Pago e nao ha nota', conta('invoice_checkouts', offZ.office) === 0 && conta('tax_invoices', offZ.office) === 0);
  check('a licenca foi para a fila, como numa contratacao paga', +psql(`SELECT count(*) FROM license_outbox WHERE event_type = 'license.created' AND office_id = '${offZ.office}'`) === 1);
  await tick(clockDays);
  check('e-mail "periodo sem cobranca" (e nao "pagamento confirmado"), com o cupom, sem marcador sobrando', emails(offZ.office).join() === 'free_period' && ((h) => h.includes(C('GRATIS')) && h.includes('R$ 100,00') && !h.includes('{{'))(mails(offZ.office, 'free_period')[0].html), emails(offZ.office));
  det = await call('GET', `/subscriptions/${sub(offZ.office).id}`);
  check('o painel ve a cobranca como "sem cobranca" (free)', ok(det) && det.json.data.invoices[0].free === true, det.json.data && det.json.data.invoices[0]);
  r = await offZ.m('POST', `/cobrancas/${invs(offZ.office)[0].id}/pagar`, {});
  check('pedir link da cobranca zerada: 409 INVOICE-CLOSED', fail(r, 409, 'INVOICE-CLOSED'), r.json);
  await passa(offZ.office);
  let zi = invs(offZ.office);
  check('no proximo vencimento a cobranca vem cheia, com o e-mail da pagina de pagamento', zi.length === 2 && zi[1].kind === 'renewal' && zi[1].principal === 10000 && mails(offZ.office, 'renewal_invoice').length === 1, zi);
  await pay(zi[1].id);
  check('paga: agora sim uma nota, de 100,00', psql(`SELECT string_agg(CAST(t.amount_cents AS text), ',') FROM tax_invoices t JOIN customers c ON c.id = t.customer_id WHERE c.office_id = '${offZ.office}'`) === '10000');
  const offZ2 = await newOffice();
  r = await offZ2.contract({ coupon: C('GRATIS2') });
  z = rowOf(offZ2.office);
  await passa(offZ2.office);
  zi = invs(offZ2.office);
  check('100% nas 2 primeiras: a renovacao tambem nasce quitada, estende o periodo, sem link e sem nota', zi.length === 2 && zi[1].principal === 0 && zi[1].status === 'paid' && rowOf(offZ2.office).start === z.end && conta('invoice_checkouts', offZ2.office) === 0 && conta('tax_invoices', offZ2.office) === 0, { zi, z, agora: rowOf(offZ2.office) });
  await passa(offZ2.office);
  zi = invs(offZ2.office);
  check('a terceira cobranca vem cheia', zi.length === 3 && zi[2].principal === 10000 && zi[2].discount === 0 && zi[2].status !== 'paid', zi);
  const offZ3 = await newOffice();
  r = await offZ3.contract({ coupon: C('MAIOR'), cycle: 'annual', method: 'card', installments: 10 });
  z = rowOf(offZ3.office);
  check('desconto fixo maior que o anual, em 10x: 0,00, sem parcelas, 12 meses', r.status === 201 && r.json.data.checkout === null && z.inst === 1 && z.status === 'active' && z.end.slice(0, 4) - z.start.slice(0, 4) === 1, { j: r.json, z });
  r = await offZ3.m('POST', '/cancelar', {});
  check('cancelar no periodo sem cobranca: nada a devolver, o acesso vai ate o fim dele', ok(r) && r.json.data.refund_cents === 0 && r.json.data.kind === 'monthly_end' && r.json.data.access_until === z.end, r.json);
  check('cobranca de zero sem desconto nao existe (regra do banco)', (psql(`UPDATE invoices SET discount_cents = 0 WHERE public_id = '${invs(offZ3.office)[0].id}'`), invs(offZ3.office)[0].discount === 100000));

  section('parcelas no anual com cupom e a assinatura de teste do painel');
  const offI = await newOffice();
  r = await offI.contract({ coupon: C('MENOS700'), cycle: 'annual', method: 'card', installments: 10 });
  check('anual de 1.000 com R$ 700 de desconto em 10x: 422 INSTALLMENTS-INVALID (o maximo sobre 300,00 e 6)', fail(r, 422, 'INSTALLMENTS-INVALID') && /6/.test(r.json.error), r.json);
  r = await offI.contract({ coupon: C('MENOS700'), cycle: 'annual', method: 'card', installments: 6 });
  check('em 6x: serve (300,00)', ok(r) && r.json.data.invoice.principal_cents === 30000 && r.json.data.subscription.installments === 6, r.json);
  r = await call('POST', '/sim/test-subscription', { plan_code: PLAN, cycle: 'monthly', payment_method: 'pix', coupon_code: C('bemvindo') });
  check('assinatura de teste com cupom: 201, cobranca com desconto', r.status === 201 && psql(`SELECT principal_cents || '|' || discount_cents FROM invoices WHERE public_id = '${r.json.data.invoice.id}'`) === '8500|1500', r.json);
  r = await call('POST', '/sim/test-subscription', { plan_code: PLAN, cycle: 'monthly', payment_method: 'pix', coupon_code: 'NAOEXISTE' + RUN });
  check('assinatura de teste com cupom que nao existe: 422 COUPON-NOT-FOUND', fail(r, 422, 'COUPON-NOT-FOUND'), r.json);
  const lst = await call('GET', '/coupons');
  const bw = ok(lst) && lst.json.data.find((c) => c.code === C('BEMVINDO'));
  check('a lista mostra usos, usos pagos e o desconto dado em cobrancas pagas', bw && bw.redemptions >= 3 && bw.paid_redemptions >= 2 && bw.discount_given_cents >= 3000, bw);

  // volta o relogio ao de verdade
  await call('PUT', '/sim/clock', { at: null });
  console.log(failed ? `\n${failed} FALHA(S): ${failures.join(' | ')}\n(${passed} ok)` : `\nTUDO OK: ${passed} verificacoes ok, 0 com falha`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('ERRO', e); process.exit(1); });
