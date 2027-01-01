#!/usr/bin/env node
'use strict';
/*
 * Metricas de uso, consumo por escritorio, contatos e limite de armazenamento (tramo-api migrations 019 e 021, tramo-admin 029 e 040,
 * docs/METRICAS.md). Sobe nada: precisa dos DOIS servicos no ar, contra bancos DESCARTAVEIS (a bateria mexe nas datas
 * direto no banco para simular os dias passando).
 *
 *   ADMIN_USER=... ADMIN_PASS=... INTEGRATION_APP_KEY=... INTEGRATION_SECRET=... LICENSE_APP_KEY=... LICENSE_SECRET=...
 *   APP_DB=... ADMIN_DB=... node api\baterias\metricas.cjs
 *
 * tramo-api: APP_TRAMO__USAGE_FLUSH_S=1, APP_TRAMO__STORAGE_SCAN_FIRST_S=2, APP_TRAMO__AUTH_IP_LIMIT=0 e
 *   APP_BILLING__LICENSE_APP_KEY / APP_BILLING__LICENSE_SECRET = LICENSE_APP_KEY / LICENSE_SECRET.
 * tramo-admin: APP_SCHEDULER__ENABLED=false, APP_LICENSE_WEBHOOK__URL=<tramo-api>/api/v1/integration/license (o endereco das
 *   metricas sai dele), com as mesmas chaves, e a cobranca simulada (ambiente que nao e producao). O catalogo da tramo-api
 *   (seed/plan-catalog.sql) tem que estar aplicado.
 *
 * Outras variaveis: TRAMO_URL (http://127.0.0.1:9441), ADMIN_URL (http://127.0.0.1:9435), PG_CONTAINER (tramo-api-postgres).
 */
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const APP = process.env.TRAMO_URL || 'http://127.0.0.1:9441';
const ADM = process.env.ADMIN_URL || 'http://127.0.0.1:9435';
const V1 = '/admin-api/v1';
const USER = process.env.ADMIN_USER || '';
const PASS = process.env.ADMIN_PASS || '';
const APP_KEY = process.env.INTEGRATION_APP_KEY || '';
const SECRET = process.env.INTEGRATION_SECRET || '';
const LIC_KEY = process.env.LICENSE_APP_KEY || '';
const LIC_SECRET = process.env.LICENSE_SECRET || '';
const PG = process.env.PG_CONTAINER || 'tramo-api-postgres';
const APP_DB = process.env.APP_DB || '';
const ADMIN_DB = process.env.ADMIN_DB || '';
const RUN = Date.now().toString(36);
const PWD = 'Senha#Teste123';
const GIB = 1073741824;

for (const [k, v] of Object.entries({ ADMIN_USER: USER, ADMIN_PASS: PASS, INTEGRATION_APP_KEY: APP_KEY, INTEGRATION_SECRET: SECRET,
  LICENSE_APP_KEY: LIC_KEY, LICENSE_SECRET: LIC_SECRET, APP_DB, ADMIN_DB })) {
  if (!v) { console.error('Informe ' + k + ' (veja o cabecalho deste arquivo).'); process.exit(2); }
}

let passed = 0, failed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  OK     ' + name); }
  else { failed++; failures.push(name); console.log('  FALHA  ' + name + (detail !== undefined ? '  -> ' + String(JSON.stringify(detail)).slice(0, 600) : '')); }
}
const section = (t) => console.log('\n== ' + t);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- HTTP -----------------------------------------------------------------------------------------------------------
async function req(base, method, path, { body, token, headers } = {}) {
  const h = { ...(headers || {}) };
  if (body !== undefined && !h['Content-Type']) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = 'Bearer ' + token;
  const res = await fetch(base + path, { method, headers: h, body: body === undefined ? undefined : (typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* corpo vazio ou nao-JSON */ }
  return { status: res.status, json, text };
}
let TOKEN = '';
const adm = (method, path, body) => req(ADM, method, V1 + path, { body, token: TOKEN });
const app = (method, path, token, body) => req(APP, method, path, { body, token });
const ok = (r) => r.status >= 200 && r.status < 300 && r.json && r.json.success === true;
const failedWith = (r, status, code) => r.status === status && r.json && r.json.success === false && r.json.code === code;

// ---- banco ----------------------------------------------------------------------------------------------------------
function psql(db, query) {
  try {
    const out = execFileSync('docker', ['exec', PG, 'psql', '-U', 'tramo', '-d', db, '-X', '-q', '-At', '-F', '|', '-v', 'ON_ERROR_STOP=1', '-c', query], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return out.trim();
  } catch (e) {
    throw new Error('psql ' + db + ': ' + String(e.stderr || e.message));
  }
}
const appQ = (q) => psql(APP_DB, q);
const admQ = (q) => psql(ADMIN_DB, q);

// ---- assinaturas ----------------------------------------------------------------------------------------------------
function signed(key, secret, text) {
  const ts = String(Math.floor(Date.now() / 1000));
  return { 'X-App-Key': key, 'X-Timestamp': ts, 'X-Signature': crypto.createHmac('sha256', secret).update(ts + '.' + text).digest('hex') };
}
const integ = (method, path, body) => {
  const text = body === undefined ? '' : JSON.stringify(body);
  return req(ADM, method, V1 + path, { body: text || undefined, headers: signed(APP_KEY, SECRET, text) });
};
const exportMetrics = (secret, body) => {
  const text = JSON.stringify(body);
  return req(APP, 'POST', '/api/v1/integration/metrics', { body: text, headers: signed(LIC_KEY, secret, text) });
};

// ---- um escritorio no app -------------------------------------------------------------------------------------------
async function office(tag, { confirm = true, login = true, consent, news, officeName } = {}) {
  const email = `${tag}-${RUN}@exemplo.test`;
  let r = await app('POST', '/api/v1/auth/register', null, { email, password: PWD, name: `Maria ${tag} Teste`, contact_consent: consent, news_consent: news, office_name: officeName });
  if (r.status !== 201) throw new Error('cadastro ' + tag + ': ' + r.status + ' ' + r.text);
  const user = appQ(`SELECT id FROM auth.users WHERE email = '${email}'`);
  const id = appQ(`SELECT office_id FROM public.profiles WHERE id = '${user}'`);
  if (confirm) appQ(`UPDATE auth.users SET email_confirmed_at = now() WHERE id = '${user}'`);
  const o = { tag, email, user, id, token: '' };
  if (login) {
    r = await app('POST', '/api/v1/auth/login', null, { email, password: PWD });
    if (!ok(r)) throw new Error('login ' + tag + ': ' + r.text);
    o.token = (r.json.data.session || r.json.data).access_token;
  }
  return o;
}
// o escritorio passa a ter sido criado ha "days" dias
const age = (o, days) => {
  appQ(`UPDATE public.offices SET created_at = now() - interval '${days} days' WHERE id = '${o.id}'`);
  appQ(`UPDATE auth.users SET created_at = now() - interval '${days} days' WHERE id = '${o.user}'`);
};
const screen = (o, path) => app('POST', '/api/v1/usage/screen', o.token, { screen: path });
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

// ---- o painel -------------------------------------------------------------------------------------------------------
async function sync() {
  const r = await adm('POST', '/usage/sync', {});
  if (!ok(r)) throw new Error('busca: ' + r.status + ' ' + r.text);
}
async function page(period = 30) {
  const r = await adm('GET', '/usage?period=' + period);
  if (!ok(r)) throw new Error('pagina de uso: ' + r.status + ' ' + r.text);
  return r.json.data;
}
const row = (data, o) => data.offices.find((x) => x.office_id === o.id);
async function detail(o) {
  const r = await adm('GET', '/usage/offices/' + o.id);
  if (!ok(r)) throw new Error('escritorio: ' + r.status + ' ' + r.text);
  return r.json.data;
}
const contact = (o, body) => adm('POST', `/usage/offices/${o.id}/contacts`, body);
const mail = (o, body) => adm('POST', `/usage/offices/${o.id}/email`, body);
const today = () => new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);

(async () => {
  let r = await req(ADM, 'POST', V1 + '/auth/login', { body: { username: USER, password: PASS } });
  if (!ok(r)) { console.error('Login do painel falhou: ' + r.status + ' ' + r.text); process.exit(2); }
  TOKEN = r.json.data.token;
  await sleep(3500);   // a primeira conferencia do armazenamento ja passou

  // ================================================================================================================
  section('registro de uso no app');
  const A = await office('ativo', { consent: true, news: true });
  const B = await office('nunca', { login: false, consent: true, news: false });
  const C = await office('semconfirmar', { confirm: false, login: false });
  const D = await office('vencido', { consent: 'sim', news: 'sim' });
  const F = await office('pagamento');
  const E = await office('assinante', { consent: true });

  const visitor = crypto.randomUUID();
  r = await app('POST', '/api/v1/usage/signup-view', null, { visitor });
  const r2 = await app('POST', '/api/v1/usage/signup-view', null, { visitor });
  check('abertura do cadastro conta sem login: 204', r.status === 204 && r2.status === 204, [r.status, r2.status, r.text]);
  r = await app('POST', '/api/v1/usage/signup-view', null, { visitor: 'qualquer coisa' });
  check('sem um codigo de visitante valido: 422 VAL-VISITOR', failedWith(r, 422, 'VAL-VISITOR'), r.text);
  r = await app('POST', '/api/v1/usage/screen', null, { screen: '/' });
  check('registrar tela sem login: 401', r.status === 401, r.status);
  r = await screen(A, 'sem-barra');
  check('tela invalida: 422 VAL-SCREEN', failedWith(r, 422, 'VAL-SCREEN'), r.text);
  await screen(A, '/projects/9f1c2d3e-1111-2222-3333-444455556666/board');
  await screen(A, '/projects');
  await screen(A, '/projects');
  await screen(D, '/planos');
  await screen(E, '/projects');

  r = await app('POST', '/api/v1/clients', A.token, { name: 'Cliente Sigiloso ' + RUN });
  check('cria um cliente no app', r.status === 201, r.text);
  const clientId = r.json && r.json.data && r.json.data.id;
  r = await app('POST', '/api/v1/projects', A.token, { title: 'Casa Sigilosa ' + RUN, client_id: clientId });
  check('cria um projeto no app', r.status === 201, r.text);
  const projectId = r.json && r.json.data && (r.json.data.id || (r.json.data.project && r.json.data.project.id));
  const logo = () => req(APP, 'POST', '/api/v1/files/logos', { body: PNG, token: A.token, headers: { 'Content-Type': 'image/png' } });
  r = await logo();
  check('envia o logotipo', r.status === 201, r.text);
  await sleep(2500);

  check('o app guarda o total do dia por escritorio', appQ(`SELECT visits, actions >= 5 FROM app.usage_daily WHERE office_id = '${A.id}'`) === '1|t',
    appQ(`SELECT * FROM app.usage_daily WHERE office_id = '${A.id}'`));
  check('o id do projeto nao e guardado no nome da tela', appQ(`SELECT count(*) FROM app.usage_screens WHERE screen = '/projects/:id/board' AND office_id = '${A.id}'`) === '1' &&
    appQ(`SELECT count(*) FROM app.usage_screens WHERE screen LIKE '%9f1c2d3e%'`) === '0');
  check('a tela aberta duas vezes soma 2', appQ(`SELECT sum(views) FROM app.usage_screens WHERE office_id = '${A.id}' AND screen = '/projects'`) === '2');
  check('o mesmo navegador conta uma vez so', appQ(`SELECT count(*) FROM app.signup_visitors`) === '1', appQ('SELECT * FROM app.signup_visitors'));
  check('o arquivo enviado entra na medida do armazenamento', appQ(`SELECT sum(bytes) FROM app.storage_objects WHERE office_id = '${A.id}'`) === String(PNG.length));

  // ================================================================================================================
  section('retrato assinado');
  r = await exportMetrics('chave-errada', { since: today() });
  check('retrato com assinatura errada: recusado', r.status === 401 || r.status === 403, r.status);
  r = await app('POST', '/api/v1/integration/metrics', null, { since: today() });
  check('retrato sem assinatura: recusado', r.status === 401 || r.status === 403, r.status);
  r = await exportMetrics(LIC_SECRET, { since: today() });
  check('retrato assinado: 200 com os escritorios', ok(r) && r.json.data.offices.length >= 6, r.text.slice(0, 300));
  check('o retrato nao leva nome de projeto nem de cliente do escritorio', !r.text.includes('Sigilos'), r.text.indexOf('Sigilos'));

  // ================================================================================================================
  section('contratacao para os testes (painel)');
  const planCode = 'met-' + RUN;
  r = await adm('POST', '/plans', { code: planCode, name: 'Plano Metricas ' + RUN, sort: 9400 });
  if (ok(r)) r = await adm('PATCH', `/plans/${planCode}/draft`, { prices: { monthly: 10000, annual: 100000 }, resources: [{ key: 'time_tracking', enabled: true }, { key: 'max_users', value: 10 }, { key: 'max_guests_client', value: 1 }, { key: 'max_guests_builder', value: 0 }, { key: 'storage_gb', value: 10 }] });
  if (ok(r)) r = await adm('POST', `/plans/${planCode}/draft/publish`, { policy: 'renewal', notice_days: 15, note: 'bateria' });
  if (ok(r)) r = await adm('PATCH', `/plans/${planCode}`, { on_sale: true });
  check('plano de teste publicado', ok(r), r.text);
  async function subscriber(o) {
    let x = await integ('POST', '/clientes', { tramo_office_id: o.id, office_name: 'Escritorio ' + o.tag, owner_name: 'Maria Teste', owner_email: o.email, document: cnpj(), phone: '11999990000',
      address: { street: 'Rua A', number: '10', city: 'Sao Paulo', state: 'SP', zip: '01000000' } });
    if (x.status !== 201 && x.status !== 200) throw new Error('cliente: ' + x.status + ' ' + x.text);
    x = await integ('POST', '/sessoes-gestao', { tramo_office_id: o.id, user_name: 'Maria Teste', user_email: o.email, active_users: 1, storage_gb_used: 0 });
    if (x.status !== 201) throw new Error('link: ' + x.status + ' ' + x.text);
    x = await req(ADM, 'POST', V1 + '/gestao/sessao', { body: { code: x.json.data.code } });
    if (!ok(x)) throw new Error('sessao: ' + x.text);
    const session = x.json.data.token;
    o.m = (method, path, b) => req(ADM, method, V1 + '/gestao' + path, { body: b, token: session });
    x = await o.m('POST', '/contratar', { plan_code: planCode, cycle: 'monthly', payment_method: 'card', accept_terms: true, terms_version: 'termos-2026-12' });
    if (x.status !== 201) throw new Error('contratar: ' + x.status + ' ' + x.text);
    return x.json.data.invoice.id;
  }
  await subscriber(F);                          // gerou o pagamento e nao pagou
  const invoiceE = await subscriber(E);
  r = await adm('POST', '/sim/mercadopago/pay', { invoice_id: invoiceE });
  check('pagamento do assinante aplicado', ok(r) && r.json.data.notice.result === 'applied', r.text);
  await adm('POST', '/scheduler/run', {});
  age(D, 40);
  age(F, 40);
  age(C, 3);

  // ================================================================================================================
  section('painel: fases, onde parou, interesse e saude');
  r = await req(ADM, 'GET', V1 + '/usage');
  check('uso do sistema sem login: 401', failedWith(r, 401, 'SESSION'), r.text);
  r = await adm('POST', '/usage/sync', {});
  check('atualizar agora: 200', ok(r), r.text);
  let d = await page();
  const a = row(d, A), b = row(d, B), c = row(d, C), dd = row(d, D), f = row(d, F), e = row(d, E);
  check('os seis escritorios aparecem', [a, b, c, dd, f, e].every(Boolean), d.offices.length);
  check('hora da ultima busca, sem erro', !!d.settings.synced_at && d.settings.sync_error === '', d.settings);
  check('em teste e usando: ativo, com projeto, interesse morno', a.phase === 'trial' && a.activity === 'active' && a.projects === 1 && a.steps === 2 && a.interest === 'warm' && a.email_confirmed === true, a);
  check('cadastrou e nunca entrou: nunca usou, interesse frio', b.phase === 'trial' && b.activity === 'never' && b.interest === 'cold', b);
  check('nao confirmou o e-mail ha 3 dias: nao converteu, parou na confirmacao', c.phase === 'not_converted' && c.stopped_at === 'email_unconfirmed', c);
  check('teste vencido que viu os planos: parou nos planos', dd.phase === 'not_converted' && dd.stopped_at === 'saw_plans' && dd.days_since_end >= 9, dd);
  check('teste vencido que gerou o pagamento: parou no pagamento', f.phase === 'not_converted' && f.stopped_at === 'payment_generated', f);
  check('quem pagou: assinante, saudavel, com o plano e o valor do mes', e.phase === 'subscriber' && e.health === 'healthy' && e.monthly_cents === 10000 && e.plan === 'Plano Metricas ' + RUN, e);
  check('so as telas e o Titular: os dados de contato vem do cadastro', a.owner_name === 'Maria ativo Teste' && a.owner_email === A.email, a);
  check('armazenamento medido no painel', a.storage_bytes === PNG.length, a.storage_bytes);
  const fu = d.funnel;
  check('funil: cadastro aberto, criados, confirmados, usaram, projeto, viram planos e assinaram', fu.signup_opened === 1 && fu.created >= 3 && fu.confirmed < fu.created + 1 && fu.used <= fu.created && fu.first_project >= 1 && fu.saw_plans >= 1 && fu.subscribed >= 1, fu);
  check('resumo: em teste, nao converteu, assinantes e acessos', d.overview.trial >= 2 && d.overview.not_converted >= 3 && d.overview.subscribers >= 1 && d.overview.accesses >= 3, d.overview);
  const board = d.screens.find((s) => s.screen === '/projects/:id/board');
  const list = d.screens.find((s) => s.screen === '/projects');
  check('paginas mais acessadas, separadas por fase', !!board && !!list && list.views === 3 && list.offices === 2 && list.trial === 2 && list.subscriber === 1, d.screens);
  let det = await detail(A);
  check('detalhe: dias, telas, armazenamento por tipo e os 11 textos de contato', det.days.length === 1 && det.days[0].visits === 1 && det.screens.length >= 2 && det.office.storage.logos === PNG.length && det.templates.length === 11 && det.templates.filter((t) => t.coupon).length === 1, det);
  r = await adm('GET', '/usage/offices/' + crypto.randomUUID());
  check('escritorio que nao existe: 404', failedWith(r, 404, 'USAGE-OFFICE-NOT-FOUND'), r.text);
  r = await adm('GET', '/usage/offices/abc');
  check('id que nao e id: 404', failedWith(r, 404, 'USAGE-OFFICE-NOT-FOUND'), r.text);
  r = await adm('GET', '/usage?period=99999');
  check('periodo fora da faixa e ajustado', ok(r) && r.json.data.period <= 365, r.text.slice(0, 80));

  // ================================================================================================================
  section('anotacoes de contato');
  r = await contact(B, { channel: 'pombo', result: 'sent' });
  check('canal invalido: 422 VAL-CONTACT', failedWith(r, 422, 'VAL-CONTACT'), r.text);
  r = await contact(B, { channel: 'phone', result: 'talvez' });
  check('resultado invalido: 422', failedWith(r, 422, 'VAL-CONTACT'), r.text);
  r = await contact(B, { channel: 'phone', result: 'no_answer', next_at: '2026-02-30' });
  check('data que nao existe: 422', failedWith(r, 422, 'VAL-CONTACT'), r.text);
  r = await contact(B, { channel: 'phone', result: 'no_answer', note: 'x'.repeat(1001) });
  check('observacao grande demais: 422', failedWith(r, 422, 'VAL-CONTACT'), r.text);
  r = await contact(B, { channel: 'phone', result: 'no_answer', next_at: today(), note: 'ligar de novo' });
  check('anota a ligacao e devolve o historico', ok(r) && r.json.data.contacts.length === 1 && r.json.data.contacts[0].by_user === USER, r.text.slice(0, 300));
  d = await page();
  check('retorno marcado para hoje aparece em "falar hoje"', d.today.some((t) => t.office_id === B.id && t.note === 'ligar de novo') && !!row(d, B).last_contact_at, d.today);
  r = await contact(B, { channel: 'phone', result: 'answered' });
  d = await page();
  check('um contato novo encerra o retorno marcado', ok(r) && !d.today.some((t) => t.office_id === B.id), d.today);
  check('contados no periodo', d.overview.contacted === 1, d.overview);

  // ================================================================================================================
  section('e-mail de contato');
  det = await detail(A);
  const cupom = async (code, extra) => { const c = await adm('POST', '/coupons', { code, kind: 'percent', percent: 12.5, duration: 'once', ...extra }); if (!ok(c)) throw new Error('cupom: ' + c.text); return c.json.data; };
  await cupom('AJUDA12', { for_monthly: false, valid_until: '2099-01-31' });
  for (const t of det.templates) {
    r = await mail(A, { kind: t.kind, coupon: 'ajuda12', message: 'Passando para saber como foi.', send: false });
    check(`previa "${t.label}": assunto e texto prontos, sem marcador sobrando`, ok(r) && r.json.data.sent === false && r.json.data.to === A.email && r.json.data.subject.length > 0 && !/\{\{/.test(r.json.data.subject + r.json.data.html), r.text.slice(0, 300));
  }
  // os mesmos textos sao editaveis na tela E-mails: a previa de la usa os dados de exemplo
  const bad = [];
  for (const t of det.templates) {
    const p = await adm('POST', `/email-templates/${t.kind}/preview`, {});
    if (!ok(p) || p.json.data.warning !== '' || /\{\{|\}\}/.test(p.json.data.subject + p.json.data.html) || !p.json.data.html.includes('<')) bad.push([t.kind, p.json && p.json.data && p.json.data.warning]);
  }
  check('na tela E-mails os 11 textos tambem montam, sem aviso', bad.length === 0, bad);
  r = await mail(A, { kind: 'contact_welcome', message: '<script>alert(1)</script> & tal', send: false });
  check('o recado entra escapado e o nome e o primeiro nome do Titular', ok(r) && !r.json.data.html.includes('<script>') && r.json.data.html.includes('&lt;script&gt;') && r.json.data.html.includes('Maria') && !r.json.data.html.includes('Maria ativo Teste'), r.text.slice(0, 400));
  check('a previa nao envia nem anota', admQ(`SELECT count(*) FROM email_outbox WHERE office_id = '${A.id}'`) === '0' && admQ(`SELECT count(*) FROM office_contacts WHERE office_id = '${A.id}'`) === '0');
  r = await mail(A, { kind: 'payment_confirmed', send: true });
  check('so os textos de contato podem ser enviados daqui: 422', failedWith(r, 422, 'VAL-CONTACT'), r.text);
  r = await mail(A, { kind: 'contact_welcome', message: 'x'.repeat(1001), send: false });
  check('recado grande demais: 422', failedWith(r, 422, 'VAL-CONTACT'), r.text);
  const oferta = (coupon, send = false, o = A) => mail(o, { kind: 'contact_finish_coupon', coupon, message: 'Vale a pena.', send });
  r = await oferta('AJUDA12');
  check('oferta de cupom: codigo, desconto, condicoes, validade e recado no e-mail', ok(r) && ['AJUDA12', '12,5% de desconto na primeira cobran', 'Vale s\u00f3 no pagamento anual.', '31/01/2099', 'Vale a pena.'].every((x) => r.json.data.html.includes(x)), r.text.slice(-1500));
  await cupom('FIXO50', { kind: 'fixed', percent: undefined, amount_cents: 5000, duration: 'repeating', duration_charges: 3 });
  r = await oferta('FIXO50');
  check('cupom de valor fixo e sem limites: sem a linha de condicoes nem de validade', ok(r) && r.json.data.html.includes('R$ 50,00 de desconto nas 3 primeiras cobran') && !r.json.data.html.includes('Vale s') && !r.json.data.html.includes('vale at'), r.text.slice(-1500));
  r = await oferta('');
  check('oferta sem escolher o cupom: 422', failedWith(r, 422, 'COUPON-NOT-FOUND'), r.text);
  const parado = await cupom('PARADO1', {});
  await adm('PATCH', '/coupons/' + parado.id, { active: false });
  r = await oferta('PARADO1', true);
  check('cupom que nao esta valendo nao e oferecido: 422 e nada sai', failedWith(r, 422, 'COUPON-INACTIVE') && admQ(`SELECT count(*) FROM email_outbox WHERE office_id = '${A.id}'`) === '0', r.text);
  r = await mail(A, { kind: 'contact_welcome', coupon: 'AJUDA12', send: false });
  check('nos outros textos o cupom e ignorado', ok(r) && !r.json.data.html.includes('AJUDA12'), r.text.slice(0, 300));
  r = await oferta('AJUDA12', true, E);
  check('a oferta enviada fica no historico com o codigo', ok(r) && r.json.data.sent === true && admQ(`SELECT count(*) FROM office_contacts WHERE office_id = '${E.id}' AND subject LIKE '%AJUDA12'`) === '1', r.text.slice(0, 300));
  r = await mail(A, { kind: 'contact_miss_you', message: 'Sentimos sua falta.', send: true });
  check('enviar: 200, enviado', ok(r) && r.json.data.sent === true, r.text.slice(0, 300));
  check('o envio fica nos e-mails enviados e no historico', admQ(`SELECT status, to_email = '${A.email}' FROM email_outbox WHERE office_id = '${A.id}' AND kind = 'contact_miss_you'`) === 'sent|t' &&
    admQ(`SELECT channel, result FROM office_contacts WHERE office_id = '${A.id}'`) === 'email|sent');

  // ================================================================================================================
  section('quem pediu para nao ser procurado');
  r = await adm('PUT', `/usage/offices/${A.id}/no-contact`, { blocked: 'sim' });
  check('sem verdadeiro ou falso: 422', failedWith(r, 422, 'VAL-CONTACT'), r.text);
  await contact(A, { channel: 'phone', result: 'not_interested', next_at: today() });
  r = await adm('PUT', `/usage/offices/${A.id}/no-contact`, { blocked: true });
  check('marcar "nao quer contato"', ok(r) && r.json.data.office.no_contact === true, r.text.slice(0, 200));
  r = await mail(A, { kind: 'contact_miss_you', send: true });
  check('o envio e recusado: 409 CONTACT-BLOCKED', failedWith(r, 409, 'CONTACT-BLOCKED'), r.text);
  d = await page();
  check('sai de "falar hoje"', !d.today.some((t) => t.office_id === A.id), d.today);
  r = await adm('PUT', `/usage/offices/${A.id}/no-contact`, { blocked: false });
  d = await page();
  check('desmarcar volta a permitir', ok(r) && r.json.data.office.no_contact === false && d.today.some((t) => t.office_id === A.id), r.text.slice(0, 200));

  // ================================================================================================================
  section('cancelamento com motivo e sinais de risco');
  // depois dos 7 dias: o cancelamento vale no fim do periodo
  r = await adm('PUT', '/sim/clock', { at: new Date(Date.now() + 10 * 86400000).toISOString().replace(/\.\d+Z$/, 'Z') });
  check('relogio da cobranca adiantado 10 dias', ok(r), r.text);
  const link = await integ('POST', '/sessoes-gestao', { tramo_office_id: E.id, active_users: 1 });
  const sess = await req(ADM, 'POST', V1 + '/gestao/sessao', { body: { code: link.json.data.code } });
  r = await req(ADM, 'POST', V1 + '/gestao/cancelar', { body: { reason: 'price', note: 'Ficou caro para nós.' }, token: sess.json.data.token });
  check('cancela informando o motivo', ok(r), r.text);
  check('motivo gravado na assinatura', admQ(`SELECT customer_reason, customer_reason_note FROM subscriptions WHERE customer_reason <> ''`) === 'price|Ficou caro para nós.',
    admQ('SELECT id, status, cancel_at_period_end, customer_reason FROM subscriptions'));
  await adm('PUT', '/sim/clock', { at: null });
  d = await page();
  check('o motivo aparece na lista de cancelamentos', d.cancellations.some((x) => x.office_id === E.id && x.reason === 'price' && x.note === 'Ficou caro para nós.'), d.cancellations);
  check('pediu para cancelar: em risco, com o motivo do risco', row(d, E).health === 'risk' && row(d, E).reasons.includes('cancel_requested') && d.overview.risk === 1 && d.overview.revenue_at_risk_cents === 10000, [row(d, E), d.overview]);
  appQ(`UPDATE auth.users SET last_sign_in_at = now() - interval '35 days' WHERE id = '${E.user}'`);
  appQ(`UPDATE app.usage_seen SET last_seen_at = now() - interval '35 days' WHERE user_id = '${E.user}'`);
  await sync();
  d = await page();
  check('assinante sem acessar ha 35 dias: inativo e "sem acesso"', row(d, E).activity === 'inactive' && row(d, E).reasons.includes('no_access'), row(d, E));

  // ================================================================================================================
  section('prazos e margem');
  const base = { inactive_days: 7, risk_days: 14, storage_margin_percent: 5, trial_storage_gb: 1, offday_weight_percent: 0, glance_seconds: 5 };
  r = await adm('PUT', '/usage/settings', { ...base, inactive_days: 0 });
  check('prazo invalido: 422 VAL-USAGE', failedWith(r, 422, 'VAL-USAGE'), r.text);
  r = await adm('PUT', '/usage/settings', { ...base, inactive_days: 30, risk_days: 60, storage_margin_percent: 10 });
  check('grava e leva para o app na hora', ok(r) && r.json.data.synced === true, r.text);
  check('a margem chegou na API do app', appQ(`SELECT value FROM app.platform_settings WHERE key = 'storage_margin_percent'`) === '10');
  d = await page();
  check('os prazos novos ja mudam a situacao', row(d, E).activity === 'active' && !row(d, E).reasons.includes('no_access'), row(d, E));
  r = await adm('PUT', '/usage/settings', base);
  check('volta aos valores de sempre', ok(r), r.text);

  // ================================================================================================================
  section('fim de semana e feriado');
  const dayAgo = (n) => admQ(`SELECT ((now() AT TIME ZONE 'America/Sao_Paulo')::date - ${n})::text`);
  check('a Pascoa calculada', admQ(`SELECT usage_easter(2026), usage_easter(2027), usage_easter(2030)`) === '2026-04-05|2027-03-28|2030-04-21');
  check('feriados nacionais, Carnaval, Sexta-feira Santa e Corpus Christi', admQ(`SELECT usage_holiday_name('2026-12-25'), usage_holiday_name('2027-02-09'), usage_holiday_name('2027-03-26'), usage_holiday_name('2027-05-27'), usage_holiday_name('2027-03-10') IS NULL`) === 'Natal|Carnaval|Sexta-feira Santa|Corpus Christi|t',
    admQ(`SELECT usage_holiday_name('2026-12-25'), usage_holiday_name('2027-02-09'), usage_holiday_name('2027-03-26'), usage_holiday_name('2027-05-27')`));
  check('dia util vale 1; sabado e feriado valem 0', admQ(`SELECT usage_day_weight('2027-03-10') = 1, usage_day_weight('2027-03-13') = 0, usage_day_weight('2026-12-25') = 0`) === 't|t|t');
  r = await adm('GET', '/usage/settings');
  check('as configuracoes de uso, com os valores de fabrica', ok(r) && r.json.data.trial_storage_gb === 1 && r.json.data.offday_weight_percent === 0 && r.json.data.holidays.length === 0, r.text);
  r = await req(ADM, 'GET', V1 + '/usage/settings');
  check('configuracoes de uso sem login: 401', failedWith(r, 401, 'SESSION'), r.text);
  const recess = { name: 'Recesso da bateria', first_day: dayAgo(59), last_day: dayAgo(0) };
  r = await adm('PUT', '/usage/settings', { ...base, holidays: [recess] });
  d = await page();
  check('num recesso ninguem fica parado: o assinante volta a ativo e sai do "sem acesso"', ok(r) && row(d, E).activity === 'active' && !row(d, E).reasons.includes('no_access'), row(d, E));
  det = await detail(E);
  check('o escritorio mostra os dias sem expediente, com o nome do recesso', det.off_days.length === 60 && det.off_days.every((x) => x.holiday === recess.name), det.off_days.slice(0, 3));
  r = await adm('PUT', '/usage/settings', base);
  check('gravar sem a lista mantem os feriados', ok(r) && (await adm('GET', '/usage/settings')).json.data.holidays.length === 1, r.text);
  r = await adm('PUT', '/usage/settings', { ...base, holidays: [{ name: 'Errado', first_day: dayAgo(0), last_day: dayAgo(3) }] });
  check('recesso que termina antes de comecar: 422, e a lista fica como estava', failedWith(r, 422, 'VAL-USAGE') && admQ('SELECT name FROM usage_holidays') === recess.name, r.text);
  r = await adm('PUT', '/usage/settings', { ...base, holidays: [{ name: '', first_day: dayAgo(1), last_day: dayAgo(1) }] });
  check('feriado sem nome: 422', failedWith(r, 422, 'VAL-USAGE'), r.text);
  r = await adm('PUT', '/usage/settings', { ...base, holidays: [{ name: 'Data ruim', first_day: '2027-13-40', last_day: '2027-13-40' }] });
  check('data que nao existe: 422', failedWith(r, 422, 'VAL-USAGE'), r.text);
  r = await adm('PUT', '/usage/settings', { ...base, holidays: [] });
  d = await page();
  check('sem o recesso, volta a contar: inativo e sem acesso', ok(r) && row(d, E).activity === 'inactive' && row(d, E).reasons.includes('no_access'), row(d, E));
  r = await adm('PUT', '/usage/settings', { ...base, offday_weight_percent: 100, risk_days: 35 });
  d = await page();
  check('peso 100: fim de semana e feriado contam como dia util (35 dias corridos)', ok(r) && row(d, E).reasons.includes('no_access'), row(d, E));
  r = await adm('PUT', '/usage/settings', { ...base, risk_days: 35 });
  d = await page();
  check('peso 0: os mesmos 35 dias corridos sao menos que 35 dias uteis', ok(r) && !row(d, E).reasons.includes('no_access'), row(d, E));
  await adm('PUT', '/usage/settings', base);
  admQ(`INSERT INTO office_usage_days (office_id, day, requests, visits, actions) SELECT '${E.id}', (now() AT TIME ZONE 'America/Sao_Paulo')::date - n, 10, 4, 1 FROM generate_series(31, 59) AS n ON CONFLICT (office_id, day) DO UPDATE SET visits = 4`);
  d = await page();
  check('a queda de uso compara a media por dia util', row(d, E).usage_change < -50 && row(d, E).reasons.includes('usage_drop'), row(d, E));
  admQ(`DELETE FROM office_usage_days WHERE office_id = '${E.id}' AND day <= (now() AT TIME ZONE 'America/Sao_Paulo')::date - 31`);

  // ================================================================================================================
  section('limite de armazenamento');
  const state = async () => (await app('GET', '/api/v1/usage/storage', A.token)).json.data;
  let s = await state();
  check('no teste gratis vale o espaco definido no painel (1 GB)', s.state === 'ok' && s.limit_bytes === GIB && s.used_bytes === PNG.length, s);
  r = await adm('PUT', '/usage/settings', { ...base, trial_storage_gb: 0 });
  s = await state();
  check('0 no painel: teste sem limite, nada e bloqueado', ok(r) && s.state === 'none' && s.limit_bytes === null, s);
  const trialPlan = appQ(`SELECT value_text FROM public.plan_settings WHERE key = 'trial_plan'`);
  appQ(`DELETE FROM public.plan_limits WHERE plan = '${trialPlan}' AND limit_key = 'storage_gb'; INSERT INTO public.plan_limits (plan, limit_key, value) VALUES ('${trialPlan}', 'storage_gb', 3)`);
  s = await state();
  check('...e ai vale o limite do plano do teste, se houver', s.limit_bytes === 3 * GIB, s);
  r = await adm('PUT', '/usage/settings', base);
  s = await state();
  check('o numero do painel passa na frente do limite do plano', ok(r) && s.limit_bytes === GIB, s);
  const max = GIB + Math.floor(GIB * 5 / 100);      // o limite mais a margem
  const fill = (total) => appQ(`INSERT INTO app.storage_objects (key, office_id, bytes) VALUES ('bateria/cheio', '${A.id}', ${total - PNG.length}) ON CONFLICT (key) DO UPDATE SET bytes = excluded.bytes`);
  const reference = (name) => req(APP, 'POST', `/api/v1/project-references/upload?project_id=${projectId}&name=${name}`, { body: PNG, token: A.token, headers: { 'Content-Type': 'image/png' } });
  s = await state();
  check('com limite de 1 GB: situacao normal', s.state === 'ok' && s.limit_bytes === GIB && s.margin_percent === 5, s);
  fill(Math.floor(GIB * 0.85));
  s = await state();
  check('85% usados: perto do limite', s.state === 'near', s);
  fill(max - PNG.length - 4);
  s = await state();
  check('acima do plano e dentro da margem: passou, mas ainda aceita', s.state === 'over', s);
  r = await reference('cabe.png');
  check('dentro da margem o envio entra', r.status === 201, r.text);
  await sleep(1500);   // o tamanho do arquivo anterior entra na lista a cada segundo
  const before = appQ(`SELECT count(*) FROM app.storage_objects WHERE office_id = '${A.id}'`);
  r = await reference('nao-cabe.png');
  check('passaria do limite mais a margem: 409 STORAGE-FULL com a explicacao', failedWith(r, 409, 'STORAGE-FULL') && r.json.error.includes('acabou') && r.json.error.includes('1,0'), r.text);
  check('...e nada foi gravado', appQ(`SELECT count(*) FROM app.storage_objects WHERE office_id = '${A.id}'`) === before);
  r = await logo();
  check('o logotipo continua podendo ser trocado', r.status === 201, r.text);
  fill(max + 1000);
  s = await state();
  check('acima da margem: bloqueado', s.state === 'blocked', s);
  await sync();
  d = await page();
  check('o painel mostra o uso e o limite', row(d, A).storage_bytes > GIB && row(d, A).storage_limit_bytes === GIB, row(d, A));
  appQ(`DELETE FROM app.storage_objects WHERE key = 'bateria/cheio'`);
  // arquivo anexado numa pasta do projeto (aba Arquivos): logo depois do envio, a busca do painel ja o traz
  r = await app('POST', '/api/v1/project-files/folders', A.token, { project_id: projectId, name: 'Renders' });
  await sync();
  const pasta = r.json.data.id;
  const antesDaPasta = (await detail(A)).office;
  r = await req(APP, 'POST', `/api/v1/project-files/upload?project_id=${projectId}&folder_id=${pasta}&name=planta.png`, { body: PNG, token: A.token, headers: { 'Content-Type': 'image/png' } });
  check('anexa um arquivo numa pasta do projeto', r.status === 201, r.text);
  await sync();
  det = await detail(A);
  check('o arquivo do projeto aparece na ficha do escritorio, na quantidade e no espaco', det.office.files === antesDaPasta.files + 1 && det.office.storage['project-files'] === (antesDaPasta.storage['project-files'] || 0) + PNG.length, [antesDaPasta, det.office]);
  check('a ficha diz de quando sao os numeros', !!det.settings.synced_at && det.settings.sync_error === '', det.settings);
  r = await reference('depois-de-apagar.png');
  check('liberado o espaco, volta a aceitar', r.status === 201, r.text);
  appQ(`DELETE FROM public.plan_limits WHERE plan = '${trialPlan}' AND limit_key = 'storage_gb'`);

  // ================================================================================================================
  section('caixinhas do cadastro');
  const meta = (o) => appQ(`SELECT coalesce(raw_user_meta_data ->> 'contact_consent', '-'), coalesce(raw_user_meta_data ->> 'news_consent', '-'), raw_user_meta_data ->> 'contact_consent_at' IS NOT NULL, coalesce(raw_user_meta_data ->> 'contact_consent_version', '-') FROM auth.users WHERE id = '${o.user}'`);
  check('permitiu e quer novidades: respostas, data e versao do texto na conta', meta(A) === 'true|true|t|contato-2026-12', meta(A));
  check('permitiu sem novidades: fica gravado que nao quer', meta(B) === 'true|false|t|contato-2026-12', meta(B));
  check('tela que nao pergunta (ou resposta que nao e verdadeiro ou falso): nada e gravado', meta(C) === '-|-|f|-' && meta(D) === '-|-|f|-', [meta(C), meta(D)]);
  const semPermitir = `recusa-${RUN}@exemplo.test`;
  r = await app('POST', '/api/v1/auth/register', null, { email: semPermitir, password: PWD, name: 'Maria Recusa', contact_consent: false, news_consent: true });
  check('sem permitir os e-mails: cadastro recusado (422 VAL-CONSENT)', failedWith(r, 422, 'VAL-CONSENT'), r.text);
  check('e nenhuma conta e criada', appQ(`SELECT count(*) FROM auth.users WHERE email = '${semPermitir}'`) === '0');
  await sync();
  d = await page();
  const resp = (o) => [row(d, o).contact_consent, row(d, o).news_consent];
  check('o painel recebe as duas respostas', String(resp(A)) === 'true,true' && String(resp(B)) === 'true,false' && resp(C)[0] === null && resp(C)[1] === null && !!row(d, A).contact_consent_at,
    [resp(A), resp(B), resp(C), row(d, A).contact_consent_at]);

  // ================================================================================================================
  section('lista de novidades');
  check('quem marcou novidades nao esta fora da lista', row(d, A).news_stopped === false, row(d, A));
  r = await adm('PUT', `/usage/offices/${A.id}/news`, { stopped: 'sim' });
  check('sem verdadeiro ou falso: 422', failedWith(r, 422, 'VAL-CONTACT'), r.text);
  r = await adm('PUT', `/usage/offices/${A.id}/news`, { stopped: true });
  d = await page();
  check('tirar da lista: marca so as novidades, sem bloquear o contato', ok(r) && row(d, A).news_stopped === true && row(d, A).no_contact === false, [r.text.slice(0, 200), row(d, A)]);
  r = await mail(A, { kind: 'contact_welcome', send: true });
  check('e o e-mail sobre a conta continua saindo', ok(r) && r.json.data.sent === true, r.text.slice(0, 200));
  await sync();
  d = await page();
  check('a nova busca no app nao devolve a pessoa para a lista', row(d, A).news_stopped === true && row(d, A).news_consent === true, row(d, A));
  r = await adm('PUT', `/usage/offices/${A.id}/news`, { stopped: false });
  d = await page();
  check('voltar para a lista', ok(r) && row(d, A).news_stopped === false, r.text.slice(0, 200));
  check('as duas mudancas ficam na auditoria', admQ(`SELECT count(*) FROM admin_audit WHERE action = 'usage.news_stop'`) === '2');

  // ================================================================================================================
  section('nome do escritorio');
  const nameOf = (o) => appQ(`SELECT name FROM public.offices WHERE id = '${o.id}'`);
  const billed = (o) => admQ(`SELECT name FROM customers WHERE office_id = '${o.id}'`);
  const comNome = await office('comnome', { officeName: '  Atelie Pedra & Luz  ' });
  check('cadastro com o nome do escritorio: nasce com ele', nameOf(comNome) === 'Atelie Pedra & Luz', nameOf(comNome));
  const semNome = await office('semnome');
  check('cadastro sem o nome: "Escritorio de" + primeiro nome', nameOf(semNome) === 'Escritório de Maria', nameOf(semNome));
  r = await app('POST', '/api/v1/auth/register', null, { email: `longo-${RUN}@exemplo.test`, password: PWD, name: 'Maria Longo', contact_consent: true, office_name: 'x'.repeat(201) });
  check('nome do escritorio grande demais: 400 e nenhuma conta', failedWith(r, 400, 'VAL-NAME') && appQ(`SELECT count(*) FROM auth.users WHERE email = 'longo-${RUN}@exemplo.test'`) === '0', r.text);
  appQ(`INSERT INTO public.profiles (id, office_id, email, full_name, role) VALUES (gen_random_uuid(), '${comNome.id}', 'convite-${RUN}@exemplo.test', 'Convidado', 'member')`);
  const convidado = await office('convite', { officeName: 'Tentativa de Troca', login: false });
  check('quem entra por convite nao muda o nome do escritorio', convidado.id === comNome.id && nameOf(comNome) === 'Atelie Pedra & Luz', [convidado.id, nameOf(comNome)]);
  await subscriber(comNome);
  r = await app('PATCH', '/api/v1/office', comNome.token, { name: 'Studio Horizonte' });
  check('o escritorio troca o nome no app', ok(r) && r.json.data.name === 'Studio Horizonte', r.text);
  for (let i = 0; i < 25 && billed(comNome) !== 'Studio Horizonte'; i++) await sleep(200);
  check('e a cobranca passa a mostrar o nome novo na hora', billed(comNome) === 'Studio Horizonte', billed(comNome));
  r = await app('PATCH', '/api/v1/office', semNome.token, { name: 'Sem Contrato' });
  await sleep(600);
  check('escritorio que nunca abriu a assinatura: troca o nome e nao vira cliente', ok(r) && billed(semNome) === '', [r.text, billed(semNome)]);
  admQ(`UPDATE customers SET name = 'Nome Antigo' WHERE office_id = '${comNome.id}'`);
  await sync();
  check('nome antigo na cobranca (aviso perdido): a busca de hora em hora acerta', billed(comNome) === 'Studio Horizonte', billed(comNome));
  r = await req(ADM, 'POST', V1 + '/clientes/nome', { body: { tramo_office_id: comNome.id, office_name: 'Invasor' } });
  check('troca de nome sem assinatura: 401 e nada muda', r.status === 401 && billed(comNome) === 'Studio Horizonte', r.text);

  // ================================================================================================================
  section('o que o escritorio fez na tela da assinatura');
  const G = await office('visita');
  let x = await integ('POST', '/clientes', { tramo_office_id: G.id, office_name: 'Escritorio G', owner_name: 'Maria Teste', owner_email: G.email, document: cnpj(), phone: '11999990000',
    address: { street: 'Rua A', number: '10', city: 'Sao Paulo', state: 'SP', zip: '01000000' } });
  if (!ok(x)) throw new Error('cliente G: ' + x.status + ' ' + x.text);
  x = await integ('POST', '/sessoes-gestao', { tramo_office_id: G.id, user_name: 'Maria Teste', user_email: G.email, active_users: 1, storage_gb_used: 0 });
  x = await req(ADM, 'POST', V1 + '/gestao/sessao', { body: { code: x.json.data.code } });
  const gToken = x.json.data.token;
  const visit = (b) => req(ADM, 'POST', V1 + '/gestao/visita', { body: b, token: gToken });
  const level = async (o = G) => row(await page(), o);
  await sync();
  let g = await level();
  check('pediu para ver a assinatura e a tela nao avisou: "viu os planos"', g.checkout === 'plans' && g.checkout_seconds === null && g.checkout_visits === 0, g);
  check('escritorio que nunca chegou perto: sem nivel', (await level(A)).checkout === '', await level(A));
  r = await req(ADM, 'POST', V1 + '/gestao/visita', { body: { seconds: 1 } });
  check('aviso sem a sessao da tela: 401', r.status === 401, r.text);
  for (const [nome, b] of [['sem segundos', {}], ['negativo', { seconds: -1 }], ['texto', { seconds: '5' }], ['grande demais', { seconds: 86401 }], ['quebrado', { seconds: 1.5 }]]) {
    r = await visit(b);
    check('aviso ' + nome + ': 422 VAL-VISIT', failedWith(r, 422, 'VAL-VISIT'), r.text);
  }
  r = await visit({ seconds: 0, chose: false, open: true });
  check('abriu a tela: 200', ok(r), r.text);
  g = await level();
  check('acabou de abrir: "so olhou"', g.checkout === 'glanced' && g.checkout_visits === 1 && g.checkout_seconds === 0 && !!g.checkout_at, g);
  await visit({ seconds: 5 });
  check('ate 5 segundos continua "so olhou"', (await level()).checkout === 'glanced', await level());
  await visit({ seconds: 6 });
  await visit({ seconds: 3 });
  g = await level();
  check('passou de 5: "analisou", e um aviso menor nao volta atras', g.checkout === 'analyzed' && g.checkout_seconds === 6 && g.checkout_visits === 1, g);
  r = await adm('PUT', '/usage/settings', { ...base, glance_seconds: 0 });
  check('limite de "so olhou" invalido: 422', failedWith(r, 422, 'VAL-USAGE'), r.text);
  r = await adm('PUT', '/usage/settings', { ...base, glance_seconds: 10 });
  check('limite de "so olhou" muda para 10', ok(r) && (await adm('GET', '/usage/settings')).json.data.glance_seconds === 10, r.text);
  check('com o limite em 10, os mesmos 6 segundos sao "so olhou"', (await level()).checkout === 'glanced', await level());
  await adm('PUT', '/usage/settings', base);
  await visit({ seconds: 2, open: true, office_id: A.id });
  g = await level();
  check('abrir de novo soma uma visita e guarda a mais longa', g.checkout_visits === 2 && g.checkout_seconds === 6, g);
  check('o escritorio vem da sessao, nao do corpo', (await level(A)).checkout_visits === 0, await level(A));
  await visit({ seconds: 8, chose: true });
  await visit({ seconds: 9, chose: false });
  g = await level();
  check('escolheu algo: "iniciou a compra", e fica marcado', g.checkout === 'started' && g.checkout_seconds === 9, g);
  x = await req(ADM, 'POST', V1 + '/gestao/contratar', { body: { plan_code: planCode, cycle: 'monthly', payment_method: 'card', accept_terms: true, terms_version: 'termos-2026-12' }, token: gToken });
  if (x.status !== 201) throw new Error('contratar G: ' + x.status + ' ' + x.text);
  await sync();
  g = await level();
  check('contratou e nao pagou: "falta pagar"', g.checkout === 'unpaid', g);
  check('quem gerou o pagamento antes, sem aviso da tela, tambem', (await level(F)).checkout === 'unpaid', await level(F));
  check('assinante nao aparece como falta pagar', (await level(E)).checkout !== 'unpaid', await level(E));
  g = (await detail(G)).office;
  check('a ficha do escritorio traz o mesmo', g.checkout === 'unpaid' && g.checkout_visits === 2 && g.checkout_seconds === 9, g);

  // ================================================================================================================
  section('registro dos contatos e das respostas');
  const day = (n) => admQ(`SELECT CAST(CAST(now() AT TIME ZONE 'America/Sao_Paulo' AS date) + ${n} AS text)`);
  const kind = (await detail(G)).templates[0].kind;
  r = await mail(G, { kind, message: 'Recado ao cliente', note: 'x'.repeat(1001), send: true });
  check('observacao do e-mail grande demais: 422', failedWith(r, 422, 'VAL-CONTACT'), r.text);
  r = await mail(G, { kind, message: 'Recado ao cliente', note: 'Ligar na sexta', send: true });
  check('e-mail enviado: 200', ok(r), r.text);
  let k = (await detail(G)).contacts[0];
  check('o contato guarda o recado, a observacao, o usuario e o nome dele', k.message === 'Recado ao cliente' && k.note === 'Ligar na sexta' &&
    k.by_user === 'demo' && !!k.by_name && k.result === 'sent' && k.reply === '' && k.office_id === G.id, k);
  const answer = (o, id, b) => adm('PUT', `/usage/offices/${o.id}/contacts/${id}/reply`, b);
  const good = { reply: 'interested', on: day(0), note: 'Pediu a proposta', next_at: day(3) };
  r = await req(ADM, 'PUT', V1 + `/usage/offices/${G.id}/contacts/${k.id}/reply`, { body: good });
  check('registrar resposta sem login: 401', failedWith(r, 401, 'SESSION'), r.text);
  for (const [nome, b] of [['sem escolher a resposta', { ...good, reply: '' }], ['data que nao existe', { ...good, on: '2026-02-30' }],
    ['data no futuro', { ...good, on: day(1) }], ['data antes do contato', { ...good, on: day(-1) }],
    ['observacao grande demais', { ...good, note: 'x'.repeat(1001) }], ['retorno invalido', { ...good, next_at: 'amanha' }]]) {
    r = await answer(G, k.id, b);
    check(nome + ': 422 VAL-CONTACT', failedWith(r, 422, 'VAL-CONTACT'), r.text);
  }
  r = await answer(A, k.id, good);
  check('contato de outro escritorio: 404', failedWith(r, 404, 'USAGE-CONTACT-NOT-FOUND'), r.text);
  r = await answer(G, 'abc', good);
  check('contato que nao existe: 404', failedWith(r, 404, 'USAGE-CONTACT-NOT-FOUND'), r.text);
  r = await answer(G, k.id, good);
  k = ok(r) ? r.json.data.contacts[0] : {};
  check('resposta registrada, com o usuario, o dia e a observacao', k.reply === 'interested' && k.reply_on === day(0) && k.reply_note === 'Pediu a proposta' &&
    !!k.reply_by_name && !!k.reply_at && k.next_at === day(3) && k.next_done === false, r.text);
  check('o contato original continua como foi', k.result === 'sent' && k.note === 'Ligar na sexta' && k.message === 'Recado ao cliente', k);
  r = await answer(G, k.id, { reply: 'not_interested', on: day(0), note: '', next_at: '' });
  k = r.json.data.contacts[0];
  check('corrigir a resposta, sem data nova, mantem o retorno marcado', k.reply === 'not_interested' && k.reply_note === '' && k.next_at === day(3) && k.next_done === false, k);
  check('as duas gravacoes ficam na auditoria', admQ(`SELECT count(*) FROM admin_audit WHERE action = 'usage.contact_reply'`) === '2', '');
  await contact(G, { channel: 'phone', result: 'no_answer', next_at: day(0), subject: '', note: 'Caixa postal' });
  d = await page();
  const mine = d.contacts.filter((c) => c.office_id === G.id);
  check('a pagina de uso traz os contatos, com o escritorio e a situacao dele', mine.length === 2 && mine[0].channel === 'phone' && mine[0].note === 'Caixa postal' &&
    mine[0].name !== undefined && mine[0].phase === 'trial' && mine[1].reply === 'not_interested', mine);
  r = await answer(G, mine[0].id, { reply: 'answered', on: day(0), note: 'Retornou', next_at: '' });
  d = await page();
  check('resposta numa ligacao sem atender: registrada, e o retorno de hoje continua em "Falar hoje"', ok(r) && d.contacts.find((c) => c.id === mine[0].id).reply === 'answered' &&
    d.today.some((t) => t.office_id === G.id), r.text);

  // ================================================================================================================
  section('requisicoes por rota e registros por tipo');
  r = await app('GET', '/api/v1/clients/' + clientId, A.token);
  check('le o cliente pelo app', r.status === 200, r.status);
  await app('GET', '/api/v1/clients/' + clientId, A.token);
  await app('GET', '/api/v1/rota-que-nao-existe-' + RUN, A.token);
  appQ("UPDATE public.clients SET created_at = now() - interval '40 days' WHERE id = '" + clientId + "'");
  await sleep(1800);
  await sync();
  let fa = await detail(A);
  const rota = (n) => fa.routes.find((x) => x.route === n);
  check('rotas com o metodo e sem o prefixo', rota('POST /clients')?.requests >= 1 && rota('POST /projects')?.requests >= 1, fa.routes);
  check('o id vira :id e as duas leituras somam', rota('GET /clients/:id')?.requests === 2, fa.routes);
  check('nenhum id, numero ou endereco inventado nas rotas', fa.routes.every((x) => /^[A-Z]+ (\/([a-z-]+|:id))+$/.test(x.route) && !x.route.includes('rota-que-nao-existe')), fa.routes);
  const somaDasRotas = fa.routes.reduce((n, x) => n + x.requests, 0);
  check('as rotas somam no maximo o total de requisicoes', somaDasRotas > 0 && somaDasRotas <= fa.office.requests_30, [somaDasRotas, fa.office.requests_30]);
  const rc = fa.office.record_counts;
  check('registros por tipo: total e dos ultimos 30 dias', rc.clients.total === fa.office.clients && rc.clients.recent === rc.clients.total - 1 && rc.projects.total === fa.office.projects, rc);
  check('todos os tipos vem, mesmo zerados', ['projects', 'tasks', 'transactions', 'clients', 'briefings', 'proposals', 'quotes', 'suppliers', 'meetings', 'hours', 'comments'].every((k) => Number.isInteger(rc[k]?.total) && Number.isInteger(rc[k]?.recent)), rc);
  check('os tipos vem tambem na lista de escritorios', row(await page(), A).record_counts.clients.total === rc.clients.total);
  check('so quantidades: nada de nome de cliente ou projeto', !/Sigilos/.test(JSON.stringify(fa)));
  await sync();
  fa = await detail(A);
  check('buscar de novo nao soma em dobro', rota('GET /clients/:id')?.requests === 2, rota('GET /clients/:id'));
  check('a tabela de rotas e fechada para o papel da API', appQ("SELECT has_table_privilege('tramo_app', 'app.usage_routes', 'SELECT')") === 'f');

  // ================================================================================================================
  section('paginas fora da conta');
  const marcar = (s, ignored) => adm('PUT', '/usage/screens', { screen: s, ignored });
  const antesDeMarcar = await page();
  const tela = (p, s) => p.screens.find((x) => x.screen === s);
  check('toda pagina comeca contabilizada', antesDeMarcar.screens.length > 0 && antesDeMarcar.screens.every((x) => x.ignored === false), antesDeMarcar.screens);
  r = await marcar('/projects', true);
  check('marca a pagina para nao contar', ok(r) && r.json.data.ignored === true, r.text);
  check('marcar duas vezes nao da erro', ok(await marcar('/projects', true)));
  const marcada = await page();
  check('ela vem marcada, com a contagem guardada', tela(marcada, '/projects').ignored === true && tela(marcada, '/projects').views === tela(antesDeMarcar, '/projects').views, tela(marcada, '/projects'));
  check('some das telas mais abertas do escritorio', !(await detail(A)).screens.some((x) => x.screen === '/projects') && (await detail(A)).screens.length > 0);
  check('acessos, fase e interesse nao mudam', marcada.overview.accesses === antesDeMarcar.overview.accesses && JSON.stringify(marcada.offices.map((x) => [x.office_id, x.phase, x.interest, x.stopped_at])) === JSON.stringify(antesDeMarcar.offices.map((x) => [x.office_id, x.phase, x.interest, x.stopped_at])));
  check('fica na auditoria com a pagina', admQ("SELECT detail ->> 'screen' FROM admin_audit WHERE action = 'usage.screen' ORDER BY id DESC LIMIT 1") === '/projects');
  r = await marcar('/projects', false);
  check('desmarcar traz de volta', ok(r) && tela(await page(), '/projects').ignored === false && (await detail(A)).screens.some((x) => x.screen === '/projects'));
  check('pagina que nunca foi aberta: 422', failedWith(await marcar('/inventada-' + RUN, true), 422, 'VAL-USAGE'));
  check('sem dizer se conta ou nao: 422', failedWith(await adm('PUT', '/usage/screens', { screen: '/projects' }), 422, 'VAL-USAGE'));
  check('sem login: 401', (await req(ADM, 'PUT', V1 + '/usage/screens', { body: { screen: '/projects', ignored: true } })).status === 401);

  // ================================================================================================================
  section('comunicacoes');
  const ontem = new Date(Date.now() - 27 * 3600000).toISOString().slice(0, 10);
  const comm = (q = '') => adm('GET', '/communications?from=' + ontem + '&to=' + today() + q);
  // e-mails do sistema: um enviado ao cliente, um que falhou e um aviso interno
  admQ("INSERT INTO email_outbox (kind, office_id, to_email, status, attempts, last_error, created_at, sent_at, subject, html) VALUES " +
    "('payment_link', '" + E.id + "', 'cliente@exemplo.test', 'sent', 1, '', now(), now(), 'Link " + RUN + "', '<p>ola</p>'), " +
    "('payment_link', '" + E.id + "', 'cliente@exemplo.test', 'failed', 5, 'caixa cheia', now(), NULL, '', ''), " +
    "('monitor_alert', NULL, 'equipe@exemplo.test', 'sent', 1, '', now(), now(), 'Alerta " + RUN + "', '<p>a</p>')");
  r = await comm();
  const todas = r.json && r.json.data;
  check('lista o periodo, 10 por pagina', ok(r) && todas.page_size === 10 && todas.items.length === Math.min(10, todas.total) && todas.total > 10, todas && [todas.total, todas.items.length]);
  const pag2 = (await comm('&page=2')).json.data;
  check('a segunda pagina continua de onde parou', pag2.items.length > 0 && !pag2.items.some((x) => todas.items.some((y) => y.source === x.source && y.id === x.id)));
  const noBanco = Number(admQ("SELECT (SELECT count(*) FROM office_contacts WHERE at > now() - interval '24 hours') + (SELECT count(*) FROM email_outbox WHERE left(kind, 8) <> 'contact_' AND created_at <= now())"));
  check('cada comunicacao aparece uma vez (e-mail de contato nao duplica)', todas.total === noBanco, [todas.total, noBanco]);
  const rs = todas.summary;
  check('o resumo fecha com o total', rs.contacts + rs.automatic + rs.internal === todas.total, rs);
  const so = async (q) => (await comm(q)).json.data;
  const autom = await so('&source=automatic&q=' + encodeURIComponent('Link ' + RUN));
  check('e-mail automatico com escritorio, assunto e destinatario', autom.total === 1 && autom.items[0].name !== '' && autom.items[0].status === 'sent' && autom.items[0].to_email === 'cliente@exemplo.test', autom);
  const falhas = await so('&situation=failed');
  check('o que falhou, com o motivo', falhas.items.some((x) => x.error === 'caixa cheia' && x.email_id === null), falhas.items);
  check('aviso interno separado', (await so('&source=internal')).items.every((x) => x.source === 'internal') && (await so('&source=internal&q=' + encodeURIComponent('Alerta ' + RUN))).total === 1);
  const contatos = await so('&source=contact');
  check('contatos com a resposta e quem registrou', contatos.total === rs.contacts && contatos.items.every((x) => x.source === 'contact' && x.by_name && 'reply' in x));
  const responderam = await so('&situation=replied');
  check('filtro Responderam', responderam.total === rs.replied && responderam.total > 0 && responderam.items.every((x) => x.reply || ['answered', 'interested', 'not_interested'].includes(x.result)), responderam.items);
  check('filtro Aguardando resposta', (await so('&situation=waiting')).total === rs.waiting);
  check('filtro por canal', (await so('&channel=phone')).items.every((x) => x.channel === 'phone') && (await so('&channel=phone')).total > 0);
  check('filtro por quem registrou', (await so('&user=' + USER)).total === rs.contacts && (await so('&user=ninguem')).total === 0);
  check('busca pelo escritorio', (await so('&q=' + encodeURIComponent(contatos.items[0].name))).total > 0);
  const comEmail = contatos.items.find((x) => x.email_id) || (await so('&source=contact&channel=email')).items.find((x) => x.email_id);
  r = comEmail ? await adm('GET', '/communications/emails/' + comEmail.email_id) : { status: 0 };
  check('o e-mail de contato abre como saiu', ok(r) && r.json.data.html.includes('<') && r.json.data.to_email.includes('@'), r.text);
  check('e-mail que nao existe: 404', (await adm('GET', '/communications/emails/999999999')).status === 404);
  check('datas trocadas ou invalidas: 422', failedWith(await adm('GET', '/communications?from=2027-02-31&to=2027-03-01'), 422, 'VAL-COMMS') && failedWith(await adm('GET', '/communications?from=2027-03-02&to=2027-03-01'), 422, 'VAL-COMMS'));
  check('situacao inventada: 422', failedWith(await comm("&situation=x'y"), 422, 'VAL-COMMS'));
  check('comunicacoes sem login: 401', (await req(ADM, 'GET', V1 + '/communications?from=' + ontem + '&to=' + today(), {})).status === 401);

  // ================================================================================================================
  section('dashboard');
  const dash = async () => { const x = await adm('GET', '/dashboard'); if (!ok(x)) throw new Error('dashboard: ' + x.text); return x.json.data; };
  const d1 = await dash(), pg1 = await page();
  check('trafego: 30 dias seguidos, terminando hoje', d1.traffic.days.length === 30 && d1.traffic.days[29].day === today(), d1.traffic.days.slice(-2));
  check('trafego: os numeros sao os do Uso do sistema', d1.traffic.trial === pg1.overview.trial && d1.traffic.subscribers === pg1.overview.subscribers && d1.traffic.risk === pg1.overview.risk && d1.traffic.revenue_at_risk_cents === pg1.overview.revenue_at_risk_cents && d1.traffic.days.reduce((n, x) => n + x.visits, 0) === pg1.overview.accesses && d1.traffic.follow_ups === pg1.today.length, [d1.traffic, pg1.overview]);
  const inv = (await adm('GET', '/invoices')).json.data.totals;
  check('financeiro: em aberto e em atraso iguais aos de Cobrancas', d1.finance.open_cents === inv.open_cents && d1.finance.overdue_cents === inv.overdue_cents, [d1.finance, inv]);
  check('financeiro: seis meses, e o recebido bate', d1.finance.months.length === 6 && d1.finance.months[5].month === today().slice(0, 7) && d1.finance.months.reduce((n, x) => n + x.received_cents, 0) === inv.received_cents, [d1.finance.months, inv]);
  check('comunicacoes: a mesma contagem da pagina', d1.communications.failed >= 1 && d1.communications.waiting >= rs.waiting, d1.communications);
  check('monitor: lista de abertos e itens conferidos', Array.isArray(d1.monitor.open) && Number.isInteger(d1.monitor.checks), d1.monitor);
  admQ('ALTER TABLE monitor_checks RENAME TO monitor_checks_fora');
  const d2 = await dash();
  admQ('ALTER TABLE monitor_checks_fora RENAME TO monitor_checks');
  check('uma parte com defeito nao derruba as outras', d2.monitor === null && d2.traffic.days.length === 30 && d2.finance !== null, d2.monitor);
  check('dashboard sem login: 401', (await req(ADM, 'GET', V1 + '/dashboard', {})).status === 401);

  // ================================================================================================================
  section('quem sai do app');
  // sem as chaves estrangeiras: aqui so interessa o escritorio nao vir mais no retrato
  appQ(`SET session_replication_role = replica; DELETE FROM public.profiles WHERE office_id = '${B.id}'; DELETE FROM public.offices WHERE id = '${B.id}'`);
  await sync();
  d = await page();
  check('escritorio apagado no app some do painel, e as anotacoes ficam', !row(d, B) && admQ(`SELECT count(*) FROM office_contacts WHERE office_id = '${B.id}'`) === '2', row(d, B));

  console.log(`\n${passed} verificacoes passaram, ${failed} falharam.`);
  if (failed) console.log('Falhas:\n - ' + failures.join('\n - '));
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });

function cnpj() {
  const d = Array.from({ length: 12 }, () => Math.floor(Math.random() * 10)); d[8] = 0; d[9] = 0; d[10] = 0; d[11] = 1;
  const dv = (arr) => { const w = arr.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; const s = arr.reduce((a, x, i) => a + x * w[i], 0) % 11; return s < 2 ? 0 : 11 - s; };
  d.push(dv(d)); d.push(dv(d));
  return d.join('');
}
