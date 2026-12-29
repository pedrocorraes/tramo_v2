#!/usr/bin/env node
'use strict';
/*
 * Cobranca, Etapa 4: o Tramo (tramo-api, migrations 015 e 016) recebe a licenca e o catalogo de planos da tramo-admin e abre o
 * link de gestao. Roda contra a pilha no ar: a API do Tramo (docker-compose) e, nos blocos 6, 7 e 9, a tramo-admin.
 *
 *   node C:\GitdigitallTI\tramo_v2\api\baterias\tramo-licenca.cjs      # esperado: TUDO OK
 *
 * A API do Tramo precisa ter sido iniciada com as chaves da cobranca (APP_BILLING__..., no compose: LICENSE_WEBHOOK_APP_KEY,
 * LICENSE_WEBHOOK_SECRET, INTEGRATION_APP_KEY, INTEGRATION_SECRET, BILLING_ADMIN_URL) e com AUTH_IP_LIMIT=0. Variaveis desta bateria
 * (as mesmas chaves, para assinar como a tramo-admin assina):
 *   LICENSE_APP_KEY, LICENSE_SECRET            o par com que a tramo-admin assina a licenca (obrigatorias)
 *   INTEGRATION_APP_KEY, INTEGRATION_SECRET    o par com que o Tramo assina os pedidos a tramo-admin (blocos 6 e 7)
 *   ADMIN_USER, ADMIN_PASS                     um usuario do painel da tramo-admin (bloco 7: contrata e paga de verdade, simulado)
 * Opcionais: API_URL (http://127.0.0.1:9100), ADMIN_URL (http://127.0.0.1:9300), PG_CONTAINER (tramo-api-postgres), ADMIN_DB
 * (tramo_admin), ONLY=trecho (roda so os blocos cujo nome contem o trecho).
 *
 * Sem INTEGRATION_* / ADMIN_*, so os blocos 1 a 5 e 8 rodam (nao precisam da tramo-admin).
 * Blocos 7 e 9: a tramo-admin de teste entrega o catalogo INTEIRO dela ao Tramo e isso sobrescreve basic, pro e premium do banco
 * do desenvolvimento. Por isso a bateria guarda uma copia das tabelas de catalogo do Tramo (public._bak016_*) antes e as devolve
 * no fim (se uma rodada anterior caiu no meio, a copia que sobrou e devolvida primeiro).
 * Cria escritorios novos por execucao (e-mails unicos) e deixa os dados. Para a tramo-admin: so desenvolvimento (cria plano
 * de teste que nao se apaga, contrata e paga em modo simulado, e anda com o relogio simulado, que volta ao de verdade no fim).
 */
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const BASE = process.env.API_URL || 'http://127.0.0.1:9100';
const ADMIN = process.env.ADMIN_URL || 'http://127.0.0.1:9300';
const V1 = '/admin-api/v1';
const PG = process.env.PG_CONTAINER || 'tramo-api-postgres';
const ADMIN_DB = process.env.ADMIN_DB || 'tramo_admin';
const LIC_KEY = process.env.LICENSE_APP_KEY || '';
const LIC_SECRET = process.env.LICENSE_SECRET || '';
const INT_KEY = process.env.INTEGRATION_APP_KEY || '';
const INT_SECRET = process.env.INTEGRATION_SECRET || '';
const A_USER = process.env.ADMIN_USER || '';
const A_PASS = process.env.ADMIN_PASS || '';
const ONLY = process.env.ONLY || '';
const WITH_ADMIN = !!(INT_KEY && INT_SECRET && A_USER && A_PASS);
const RUN = Date.now().toString(36);
const PASS = 'Senha#Teste123';
const email = (s) => `l15-${s}-${RUN}@example.test`;

if (!LIC_KEY || !LIC_SECRET) { console.error('Informe LICENSE_APP_KEY e LICENSE_SECRET (veja o cabecalho deste arquivo).'); process.exit(2); }

let passed = 0, failed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  OK     ' + name); }
  else { failed++; failures.push(name); console.log('  FALHA  ' + name + (detail !== undefined ? '  -> ' + JSON.stringify(detail).slice(0, 500) : '')); }
}
const section = (t) => console.log('\n== ' + t);
const wants = (name) => !ONLY || name.toLowerCase().includes(ONLY.toLowerCase());

// ---- HTTP ---------------------------------------------------------------------------------------------------------------
async function http(base, method, path, { body, token, headers } = {}) {
  const h = { ...(headers || {}) };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = 'Bearer ' + token;
  const res = await fetch(base + path, { method, headers: h, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* corpo nao-JSON */ }
  return { status: res.status, json, text };
}
const call = (method, path, body, token) => http(BASE, method, path, { body, token });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function psqlOn(db, query) {
  return execFileSync('docker', ['exec', PG, 'psql', '-U', 'tramo', '-d', db, '-X', '-q', '-At', '-F', '|', '-v', 'ON_ERROR_STOP=1', '-c', query], { encoding: 'utf8' }).trim();
}
const sql = (query) => psqlOn('tramo', query);
const asql = (query) => psqlOn(ADMIN_DB, query);

/** Cria a conta (o mesmo fluxo do /register), confirma o e-mail no banco e entra. */
async function conta(mail, nome) {
  const r = await call('POST', '/api/v1/auth/register', { email: mail, password: PASS, name: nome });
  if (r.status !== 201) throw new Error('register ' + mail + ': ' + JSON.stringify(r.json));
  sql(`update auth.users set email_confirmed_at = now() where email='${mail}'`);
  const l = await call('POST', '/api/v1/auth/login', { email: mail, password: PASS });
  if (!l.json || !l.json.success) throw new Error('login ' + mail + ': ' + JSON.stringify(l.json));
  const id = sql(`select id from auth.users where email='${mail}'`);
  return { token: l.json.data.access_token, id, email: mail, office: sql(`select office_id from public.profiles where id='${id}'`) };
}

// ---- a licenca como a tramo-admin a entrega ------------------------------------------------------------------------------------
const iso = (d) => new Date(d).toISOString().replace(/\.\d+Z$/, 'Z');
const DAY = 86400000;
let evSeq = 0;
const newEventId = () => `evt-${RUN}-${String(++evSeq).padStart(4, '0')}`;
const RES = (users, feats, extra = {}) => ({
  features: feats,
  limits: { max_users: users, max_guests_client: 2, max_guests_builder: null, storage_gb: 50, ...extra }
});
function license(o = {}) {
  return {
    license_id: o.licenseId || 'LIC-000777', plan: o.plan || `lic-${RUN}`, plan_name: o.planName || 'Plano de teste', plan_version: o.version || 1,
    status: o.status || 'active', billing_cycle: o.cycle || 'monthly',
    valid_from: iso(o.from || Date.now() - 5 * DAY), valid_until: iso(o.until || Date.now() + 25 * DAY),
    trial_ends_at: null, cancels_at: o.cancelsAt || null,
    limits: { users_total: o.users === undefined ? 5 : o.users, storage_gb_total: 50 },
    extras: { user_packs: 0, storage_packs: 0 },
    resources: o.resources || RES(o.users === undefined ? 5 : o.users, { time_tracking: true, client_portal: true, white_label: false })
  };
}
function event(office, type, lic, o = {}) {
  return { event_id: o.id || newEventId(), event_type: type, occurred_at: iso(o.at || Date.now()), tramo_office_id: office, license: lic };
}
/** Entrega o corpo como a tramo-admin entrega. Opcoes para errar de proposito. */
async function deliver(body, o = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  const ts = o.ts !== undefined ? o.ts : Math.floor(Date.now() / 1000);
  const sig = o.signature || crypto.createHmac('sha256', o.secret || LIC_SECRET).update(String(ts) + '.' + (o.signText !== undefined ? o.signText : text)).digest('hex');
  const headers = {};
  if (!o.noHeaders) { headers['X-App-Key'] = o.key || LIC_KEY; headers['X-Timestamp'] = String(ts); headers['X-Signature'] = sig; }
  return http(BASE, 'POST', o.path || '/api/v1/integration/license', { body: text, headers });
}
const deliverCatalog = (body, o = {}) => deliver(body, { ...o, path: '/api/v1/integration/catalog' });
let catSeq = 0;
/** Um plano do evento de catalogo. */
function plano(code, name, sort, features, limits, m, a, o = {}) {
  return { code, name, sort, on_sale: o.onSale === undefined ? true : o.onSale, version: o.version || 1, published_at: iso(Date.now() - DAY),
    prices: { monthly_cents: m === undefined ? null : m, annual_cents: a === undefined ? null : a }, resources: { features, limits } };
}
function catalogEvent(plans, o = {}) {
  return { event_id: o.id || `cat-${RUN}-${String(++catSeq).padStart(4, '0')}`, event_type: 'catalog.published', occurred_at: iso(o.at || Date.now()),
    catalog: { trial_plan: o.trial === undefined ? null : o.trial, plans } };
}
const listPlans = async (token) => { const r = await call('GET', '/api/v1/plans', undefined, token); return r; };
const planRow = (r, code) => r.json && r.json.data && r.json.data.plans.find((x) => x.plan === code);
const dbCatalogState = () => sql(`select (select count(*) from public.plan_features) || '|' || (select count(*) from public.plan_limits) || '|' || (select count(*) from public.plan_catalog) || '|' || (select value_text from public.plan_settings where key='trial_plan')`);

/** Copia das tabelas de catalogo do Tramo (a tramo-admin de teste sobrescreve basic, pro e premium) e a devolucao. */
const BAK = ['plan_catalog', 'plan_features', 'plan_limits', 'plan_settings'];
function catalogRestore() {
  const have = sql(`select count(*) from information_schema.tables where table_schema='public' and table_name like '_bak016_%'`);
  if (have === '0') return false;
  sql(BAK.map((t) => `delete from public.${t}; insert into public.${t} select * from public._bak016_${t}; drop table public._bak016_${t};`).join(' '));
  return true;
}
function catalogBackup() {
  catalogRestore();   // sobra de uma rodada que caiu no meio: volta antes de copiar de novo
  sql(BAK.map((t) => `create table public._bak016_${t} as select * from public.${t};`).join(' '));
}
const planOf = async (token) => { const r = await call('GET', '/api/v1/me/plan', undefined, token); return r.json && r.json.data; };

let ana, bia, gil;       // Ana: Titular do escritorio A. Bia: Titular do escritorio B (licenca manual). Gil: gerente da Ana.
const OF = {};

(async () => {
  // =========================================================================================================================
  if (wants('preparo')) {
    section('preparo: Ana (Titular), Gil (Gerente dela) e Bia (Titular de outro escritorio, com licenca manual)');
    ana = await conta(email('ana'), 'Ana Licenca');
    let r = await call('POST', '/api/v1/team/invitations', { email: email('gil'), role: 'manager', full_name: 'Gil Licenca' }, ana.token);
    check('convite do Gil', r.status === 201, r.json);
    gil = await conta(email('gil'), 'Gil Licenca');
    bia = await conta(email('bia'), 'Bia Licenca');
    OF.a = ana.office; OF.b = bia.office;
    check('escritorios diferentes', !!OF.a && !!OF.b && OF.a !== OF.b);
    sql(`insert into public.office_licenses (office_id, plan, status, users_total, valid_until) values ('${OF.b}', 'premium', 'active', 10, null)`);
    const p = await planOf(ana.token);
    check('Ana sem licenca: esta no teste gratis (source=trial)', p && p.source === 'trial' && p.effective_status === 'trial', p);
  } else {
    ana = await conta(email('ana'), 'Ana Licenca');
    gil = null; bia = await conta(email('bia'), 'Bia Licenca');
    OF.a = ana.office; OF.b = bia.office;
    sql(`insert into public.office_licenses (office_id, plan, status, users_total, valid_until) values ('${OF.b}', 'premium', 'active', 10, null)`);
  }

  // =========================================================================================================================
  if (wants('assinatura')) {
    section('1. a assinatura de quem entrega (so a tramo-admin entra)');
    const ev = event(OF.a, 'license.created', license());
    const same = [];
    let r = await deliver(ev, { noHeaders: true });
    same.push(r);
    check('sem cabecalhos: 401 INTEGRATION-AUTH', r.status === 401 && r.json && r.json.code === 'INTEGRATION-AUTH', r.json);
    r = await deliver(ev, { key: 'outra-chave' }); same.push(r);
    check('chave errada: 401', r.status === 401 && r.json.code === 'INTEGRATION-AUTH', r.json);
    r = await deliver(ev, { secret: 'segredo-errado-segredo-errado-segredo-errado' }); same.push(r);
    check('segredo errado: 401', r.status === 401 && r.json.code === 'INTEGRATION-AUTH', r.json);
    r = await deliver(ev, { ts: Math.floor(Date.now() / 1000) - 400 }); same.push(r);
    check('horario 400 s no passado: 401 (janela de 5 minutos)', r.status === 401 && r.json.code === 'INTEGRATION-AUTH', r.json);
    r = await deliver(ev, { ts: Math.floor(Date.now() / 1000) + 400 }); same.push(r);
    check('horario 400 s no futuro: 401', r.status === 401 && r.json.code === 'INTEGRATION-AUTH', r.json);
    r = await deliver(ev, { signText: JSON.stringify({ ...ev, tramo_office_id: OF.b }) }); same.push(r);
    check('corpo trocado depois de assinado: 401', r.status === 401 && r.json.code === 'INTEGRATION-AUTH', r.json);
    r = await deliver(ev, { ts: 'abc' }); same.push(r);
    check('horario que nao e numero: 401', r.status === 401 && r.json.code === 'INTEGRATION-AUTH', r.json);
    r = await deliver(ev, { signature: 'ab'.repeat(10) }); same.push(r);
    check('assinatura de tamanho errado: 401', r.status === 401 && r.json.code === 'INTEGRATION-AUTH', r.json);
    check('todas as recusas respondem exatamente o mesmo texto (quem erra nao descobre o que errou)',
      new Set(same.map((x) => x.json.error + '|' + x.json.code)).size === 1, same.map((x) => x.json.error));
    check('nada foi gravado pelas recusas', sql(`select count(*) from public.license_events where office_id='${OF.a}'`) === '0');
    r = await deliver(ev);
    check('assinatura certa: 200 e aplicada', r.status === 200 && r.json.success === true && r.json.data.result === 'applied', r.json);
  }

  // =========================================================================================================================
  if (wants('eventos')) {
    section('2. aplicar eventos: situacao, repeticao, ordem');
    const plan = `lic-${RUN}`;
    let p = await planOf(ana.token);
    check('GET /me/plan da Titular: licenca da plataforma, ativa, com o nome e a versao', p.source === 'license' && p.plan === plan && p.plan_name === 'Plano de teste' && p.plan_version === 1
      && p.status === 'active' && p.effective_status === 'active' && p.managed_by === 'platform' && p.billing_cycle === 'monthly', p);
    check('as funcoes ligadas vem dos recursos da licenca (white_label desligado)', JSON.stringify(p.features) === JSON.stringify(['client_portal', 'time_tracking']), p.features);
    check('os limites vem da licenca; sem teto = null', p.limits.max_users === 5 && p.limits.max_guests_client === 2 && p.limits.max_guests_builder === null && p.limits.storage_gb === 50, p.limits);
    const created = sql(`select license_id || '|' || plan_version || '|' || managed_by from public.office_licenses where office_id='${OF.a}'`);
    check('a linha da licenca guarda o id, a versao e quem gerencia', created === 'LIC-000777|1|platform', created);

    const dupe = event(OF.a, 'license.updated', license({ version: 2 }), { id: newEventId(), at: Date.now() + 1000 });
    let r = await deliver(dupe);
    check('evento novo (versao 2, mais recente): aplicado', r.status === 200 && r.json.data.result === 'applied', r.json);
    r = await deliver(dupe);
    check('o MESMO evento de novo: 200 duplicate (a tramo-admin pode reenviar)', r.status === 200 && r.json.data.result === 'duplicate', r.json);
    check('o repetido nao gerou segunda linha', sql(`select count(*) from public.license_events where event_id='${dupe.event_id}'`) === '1');
    r = await deliver(event(OF.a, 'license.updated', license({ version: 9 }), { at: Date.now() - 60 * 60000 }));
    check('evento mais ANTIGO que o ultimo aplicado: 200 stale, descartado', r.status === 200 && r.json.data.result === 'stale', r.json);
    p = await planOf(ana.token);
    check('o stale nao mudou a licenca (continua a versao 2)', p.plan_version === 2, p);

    r = await deliver(event(OF.a, 'license.past_due', license({ status: 'past_due', version: 2 }), { at: Date.now() + 2000 }));
    p = await planOf(ana.token);
    check('past_due: segue valendo na carencia (past_due)', r.json.data.result === 'applied' && p.status === 'past_due' && p.effective_status === 'past_due' && !!p.grace_ends_at, p);

    r = await deliver(event(OF.a, 'license.suspended', license({ status: 'suspended', version: 2 }), { at: Date.now() + 3000 }));
    p = await planOf(ana.token);
    check('suspended: somente leitura', p.effective_status === 'read_only', p);
    const w = await call('POST', '/api/v1/clients', { name: 'Cliente da bateria ' + RUN }, ana.token);
    check('em somente leitura o banco recusa gravar (nada e apagado)', !w.json.success, w.json);

    r = await deliver(event(OF.a, 'license.reactivated', license({ status: 'active', version: 2 }), { at: Date.now() + 4000 }));
    p = await planOf(ana.token);
    check('reactivated: volta ao normal', p.effective_status === 'active', p);
    const w2 = await call('POST', '/api/v1/clients', { name: 'Cliente da bateria ' + RUN }, ana.token);
    check('e volta a gravar', w2.status === 201 && w2.json.success === true, w2.json);

    r = await deliver(event(OF.a, 'license.renewed', license({ status: 'active', version: 2, from: Date.now() - 60 * DAY, until: Date.now() - 20 * DAY }), { at: Date.now() + 5000 }));
    p = await planOf(ana.token);
    check('active vencida ha 20 dias, alem da carencia: somente leitura', p.effective_status === 'read_only', p);

    r = await deliver(event(OF.a, 'license.canceled', license({ status: 'canceled', version: 2 }), { at: Date.now() + 6000 }));
    p = await planOf(ana.token);
    check('canceled: somente leitura, e o plano continua visivel', p.effective_status === 'read_only' && p.plan === plan, p);

    r = await deliver(event(OF.a, 'license.reactivated', license({ status: 'active', version: 3, cancelsAt: iso(Date.now() + 10 * DAY) }), { at: Date.now() + 7000 }));
    p = await planOf(ana.token);
    check('cancelamento marcado para o fim do periodo (cancels_at) aparece e a licenca segue ativa', p.effective_status === 'active' && !!p.cancels_at, p);
    check('o registro guarda um evento por event_id, cada um com o resultado', sql(`select count(*) filter (where result='applied') || '|' || count(*) filter (where result='stale') from public.license_events where office_id='${OF.a}'`) === '8|1',
      sql(`select count(*) filter (where result='applied') || '|' || count(*) filter (where result='stale') from public.license_events where office_id='${OF.a}'`));
  }

  // =========================================================================================================================
  if (wants('limites')) {
    section('3. os limites da licenca valem para a equipe (trava do banco)');
    let r = await deliver(event(OF.a, 'license.updated', license({ users: 2, version: 5 }), { at: Date.now() + 8000 }));
    check('licenca de 2 usuarios aplicada', r.json.data.result === 'applied', r.json);
    const n = sql(`select count(*) from public.profiles where office_id='${OF.a}' and role is distinct from 'client' and is_active is not false`);
    check('a equipe tem 2 pessoas (Ana e Gil)', n === '2', n);
    r = await call('POST', '/api/v1/team/invitations', { email: email('x1'), role: 'team', full_name: 'Extra Um' }, ana.token);
    check('o 3o convite e recusado pelo limite do plano (2)', !r.json.success && /Limite|limite/.test(JSON.stringify(r.json)), r.json);
    r = await deliver(event(OF.a, 'license.updated', license({ users: 4, version: 6 }), { at: Date.now() + 9000 }));
    r = await call('POST', '/api/v1/team/invitations', { email: email('x1'), role: 'team', full_name: 'Extra Um' }, ana.token);
    check('com o limite em 4 o mesmo convite passa', r.status === 201, r.json);
    r = await deliver(event(OF.a, 'license.updated', license({ users: null, version: 7, resources: RES(null, { time_tracking: true }) }), { at: Date.now() + 10000 }));
    const p = await planOf(ana.token);
    check('limite de usuarios sem teto (null) chega como sem limite', r.json.data.result === 'applied' && p.limits.max_users === null, p.limits);
    r = await call('POST', '/api/v1/team/invitations', { email: email('x2'), role: 'team', full_name: 'Extra Dois' }, ana.token);
    check('sem teto, convida a vontade', r.status === 201, r.json);
  }

  // =========================================================================================================================
  if (wants('manual')) {
    section('4. licenca manual: a plataforma nao mexe');
    const before = sql(`select plan || '|' || status || '|' || coalesce(valid_until::text, 'null') || '|' || managed_by from public.office_licenses where office_id='${OF.b}'`);
    const r = await deliver(event(OF.b, 'license.canceled', license({ status: 'canceled' })));
    check('evento para escritorio de licenca manual: 200 ignored_manual', r.status === 200 && r.json.data.result === 'ignored_manual', r.json);
    check('a licenca manual ficou exatamente como estava', sql(`select plan || '|' || status || '|' || coalesce(valid_until::text, 'null') || '|' || managed_by from public.office_licenses where office_id='${OF.b}'`) === before, before);
    const p = await planOf(bia.token);
    check('GET /me/plan da Bia: premium, permanente, manual, ativa', p.plan === 'premium' && p.permanent === true && p.managed_by === 'manual' && p.effective_status === 'active' && p.features.length > 10, p);
    check('o evento ignorado fica registrado', sql(`select count(*) from public.license_events where office_id='${OF.b}' and result='ignored_manual'`) === '1');
  }

  // =========================================================================================================================
  if (wants('erros')) {
    section('5. eventos mal formados e escritorio que nao existe');
    const base = () => event(OF.a, 'license.updated', license({ version: 20 }), { at: Date.now() + 20000 });
    let r = await deliver(event(crypto.randomUUID(), 'license.created', license()));
    check('escritorio que nao existe: 404 OFFICE-NOT-FOUND', r.status === 404 && r.json.code === 'OFFICE-NOT-FOUND', r.json);
    r = await deliver('isto nao e json');
    check('corpo que nao e JSON (assinado): 400 VAL-BODY', r.status === 400 && r.json.code === 'VAL-BODY', r.json);
    r = await deliver('[1,2,3]');
    check('corpo que e um array: 400 VAL-BODY', r.status === 400 && r.json.code === 'VAL-BODY', r.json);
    const cases = {
      'sem resources': (e) => { delete e.license.resources; },
      'plano com maiuscula e espaco': (e) => { e.license.plan = 'Plano Ruim'; },
      'status que o Tramo nao conhece (pending)': (e) => { e.license.status = 'pending'; },
      'sem valid_until (licenca ativa sem validade seria permanente)': (e) => { e.license.valid_until = null; },
      'valid_until antes de valid_from': (e) => { e.license.valid_until = iso(Date.now() - 30 * DAY); },
      'limite negativo': (e) => { e.license.resources.limits.max_users = -1; },
      'funcao que nao e booleana': (e) => { e.license.resources.features.time_tracking = 'sim'; },
      'tipo de evento desconhecido': (e) => { e.event_type = 'license.explodiu'; },
      'occurred_at que nao e data': (e) => { e.occurred_at = 'ontem'; }
    };
    for (const [nome, mut] of Object.entries(cases)) {
      const e = base();
      mut(e);
      r = await deliver(e);
      check('400 VAL-EVENT: ' + nome, r.status === 400 && r.json.code === 'VAL-EVENT', r.json);
    }
    check('nenhum desses eventos mudou a licenca', sql(`select plan_version from public.office_licenses where office_id='${OF.a}'`) === '7', sql(`select plan_version from public.office_licenses where office_id='${OF.a}'`));
  }

  // =========================================================================================================================
  let linkOk = false;
  if (WITH_ADMIN && wants('link')) {
    section('6. o link de gestao do Socio (a Titular pede; a tramo-admin recebe o escritorio)');
    let r = await call('POST', '/api/v1/subscription/management-link');
    check('sem login: 401', r.status === 401, r.json);
    if (gil) {
      r = await call('POST', '/api/v1/subscription/management-link', undefined, gil.token);
      check('a Gerente nao gerencia a assinatura: 403', r.status === 403 && r.json.code === 'FORBIDDEN', r.json);
    }
    r = await call('POST', '/api/v1/subscription/management-link', undefined, ana.token);
    check('Titular sem CNPJ/CPF no escritorio: 422 OFFICE-DOCUMENT com a orientacao', r.status === 422 && r.json.code === 'OFFICE-DOCUMENT' && /Configura/.test(r.json.error), r.json);
    // o documento digitado na hora de assinar, inclusive com o teste vencido (escritorio em somente leitura)
    const leo = await conta(email('leo'), 'Leo Sem Documento');
    sql(`update public.offices set created_at = now() - interval '90 days' where id='${leo.office}'`);
    r = await call('POST', '/api/v1/subscription/management-link', { document: '11.111.111/1111-11' }, leo.token);
    check('documento que nao existe: 422 OFFICE-DOCUMENT, e nada e gravado', r.status === 422 && r.json.code === 'OFFICE-DOCUMENT' && sql(`select coalesce(cnpj, '') from public.offices where id='${leo.office}'`) === '', r.json);
    const leoDoc = cnpj();
    r = await call('POST', '/api/v1/subscription/management-link', { document: leoDoc }, leo.token);
    check('documento certo, com o teste vencido: 200, e fica no cadastro do escritorio', r.status === 200 && /codigo=/.test(r.json.data.url) && sql(`select regexp_replace(cnpj, '[^0-9]', '', 'g') from public.offices where id='${leo.office}'`) === leoDoc, r.json);
    if (gil) {
      r = await call('POST', '/api/v1/subscription/management-link', { document: cnpj() }, gil.token);
      check('a Gerente nao grava documento por aqui: 403', r.status === 403, r.json);
    }

    r = await call('POST', '/api/v1/subscription/management-link', undefined, bia.token);
    check('licenca manual: 409 LICENSE-MANUAL (sem link)', r.status === 409 && r.json.code === 'LICENSE-MANUAL', r.json);

    const doc = cnpj();
    r = await call('PATCH', '/api/v1/office', { cnpj: doc }, ana.token);
    check('a Titular informa o CNPJ do escritorio', r.status === 200, r.json);
    sql(`delete from public.office_licenses where office_id='${OF.a}'`);   // a Ana volta a ser um escritorio sem licenca (teste gratis), como no primeiro "Assinar"
    r = await call('POST', '/api/v1/subscription/management-link', undefined, ana.token);
    check('Titular com CNPJ: 200 e a URL do front com o codigo de uso unico', r.status === 200 && r.json.success && /[?&]codigo=[0-9a-f]{64}$/.test(r.json.data.url) && !!r.json.data.expires_at, r.json);
    check('a resposta NAO traz chave nem segredo (so url e expires_at)', Object.keys(r.json.data).sort().join(',') === 'expires_at,url', Object.keys(r.json.data));
    linkOk = r.status === 200;
    const code = linkOk ? /codigo=([0-9a-f]{64})/.exec(r.json.data.url)[1] : '';
    const row = asql(`select name || '|' || owner_email || '|' || document || '|' || (trial_ends_at is not null) from customers where office_id='${OF.a}'`);
    check('a tramo-admin cadastrou o escritorio (nome, e-mail da Titular, CNPJ so com digitos, fim do teste)', row.endsWith('|' + ana.email + '|' + doc + '|true') && row.split('|')[0].length > 0, row);
    const lic = await http(ADMIN, 'GET', `${V1}/licencas/${OF.a}`, { headers: signedGet(`/licencas/${OF.a}`) });
    check('e a licenca de la ainda e null (nada contratado)', lic.status === 200 && lic.json.data.license === null, lic.json);
    const n1 = asql(`select count(*) from customers where office_id='${OF.a}'`);
    r = await call('POST', '/api/v1/subscription/management-link', undefined, ana.token);
    check('pedir de novo: 200 com outro codigo (cria ou atualiza, nunca duplica o escritorio)', r.status === 200 && /codigo=([0-9a-f]{64})/.exec(r.json.data.url)[1] !== code && asql(`select count(*) from customers where office_id='${OF.a}'`) === n1 && n1 === '1');
    const x = await http(ADMIN, 'POST', `${V1}/gestao/sessao`, { body: { code } });
    check('o codigo e aceito pela tela de gestao da tramo-admin (e so uma vez)', x.status === 200 && !!x.json.data.token, x.json);
    const x2 = await http(ADMIN, 'POST', `${V1}/gestao/sessao`, { body: { code } });
    check('o mesmo codigo de novo: 401 LINK-INVALID', x2.status === 401 && x2.json.code === 'LINK-INVALID', x2.json);
    const au = asql(`select active_users from customers where office_id='${OF.a}'`);
    const eq = sql(`select count(*) from public.profiles where office_id='${OF.a}' and role is distinct from 'client' and is_active is not false`);
    check('a tramo-admin recebeu a equipe de hoje (usuarios ativos)', au === eq && Number(au) >= 2, { au, eq });
  }

  // =========================================================================================================================
  if (WITH_ADMIN && wants('ponta')) {
    section('7. ponta a ponta: a Titular abre o link, o Socio contrata e paga, a licenca chega ao Tramo');
    catalogBackup();
    try { await e2e(); } finally { catalogRestore(); }
  }

  // =========================================================================================================================
  if (wants('catalogo')) {
    section('8. o catalogo de planos que a tramo-admin publica (rota assinada e GET /plans)');
    const A = `c16-${RUN}-a`, B = `c16-${RUN}-b`;
    const base0 = dbCatalogState();
    const lic0 = JSON.stringify(await planOf(ana.token));
    let r = await listPlans();
    check('GET /plans sem login: 401', r.status === 401, r.json);
    r = await listPlans(ana.token);
    check('GET /plans logado: 200 com trial_plan e a lista de planos', r.status === 200 && r.json.success && typeof r.json.data.trial_plan === 'string' && Array.isArray(r.json.data.plans), r.json);
    const antes = ['basic', 'pro', 'premium'].map((c) => planRow(r, c));
    check('basic, pro e premium ja estao no catalogo, com nome, ordem, funcoes e limites', antes.every((x) => x && x.name && x.on_sale === true && x.features.length > 0 && x.limits.max_users > 0), antes.map((x) => x && x.plan));
    check('o catalogo vem ordenado por sort', r.json.data.plans.every((x, i, a) => i === 0 || a[i - 1].sort <= x.sort || (a[i - 1].sort === x.sort && a[i - 1].plan <= x.plan)));

    // assinatura
    const ev0 = catalogEvent([plano(A, 'Catalogo A', 7001, { time_tracking: true }, { max_users: 4 }, 1000, 10000)], { at: Date.now() - 1000 });
    const same = [];
    same.push(await deliverCatalog(ev0, { noHeaders: true }));
    same.push(await deliverCatalog(ev0, { key: 'outra' }));
    same.push(await deliverCatalog(ev0, { secret: 'segredo-errado-segredo-errado-segredo-errado' }));
    same.push(await deliverCatalog(ev0, { ts: Math.floor(Date.now() / 1000) - 400 }));
    same.push(await deliverCatalog(ev0, { signText: JSON.stringify({ ...ev0, event_id: 'outro-id-de-evento' }) }));
    check('catalogo sem assinatura valida (sem cabecalhos, chave, segredo, hora, corpo trocado): 401 sempre igual', same.every((x) => x.status === 401 && x.json.code === 'INTEGRATION-AUTH') && new Set(same.map((x) => x.json.error)).size === 1, same.map((x) => x.status));
    const licSig = await deliver(ev0, { path: '/api/v1/integration/catalog', secret: LIC_SECRET });
    check('a mesma assinatura valida da licenca vale no catalogo (e o mesmo par de chaves)', licSig.status === 200, licSig.json);
    check('nada foi gravado pelas recusas (so o aplicado)', sql(`select count(*) from public.license_events where event_type='catalog.published' and event_id like 'cat-${RUN}-%'`) === '1');

    // aplicar
    const e1 = catalogEvent([
      plano(A, 'Catalogo A', 7001, { time_tracking: true, client_portal: true, white_label: false }, { max_users: 4, max_guests_client: 1, max_guests_builder: null, storage_gb: 30, max_coisa_nova: 5 }, 1500, 15000),
      plano(B, 'Catalogo B', 7002, { time_tracking: true }, { max_users: 2 }, 900, null, { version: 3 })], { at: Date.now() - 1000 });
    r = await deliverCatalog(e1);
    check('catalogo com 2 planos novos: 200 applied, 2 planos', r.status === 200 && r.json.data.result === 'applied' && r.json.data.plans === 2 && r.json.data.trial_plan === null, r.json);
    check('chave de limite que o Tramo nao conhece e ignorada e avisada (ignored_limits)', JSON.stringify(r.json.data.ignored_limits) === '["max_coisa_nova"]', r.json.data);
    r = await listPlans(ana.token);
    const ra = planRow(r, A), rb = planRow(r, B);
    check('plano A na lista: nome, ordem, versao, precos, so as funcoes ligadas', ra && ra.name === 'Catalogo A' && ra.sort === 7001 && ra.monthly_cents === 1500 && ra.annual_cents === 15000 && JSON.stringify(ra.features) === '["client_portal","time_tracking"]', ra);
    check('plano A: limite sem teto = null, storage_gb entra, chave desconhecida nao', ra && ra.limits.max_users === 4 && ra.limits.max_guests_builder === null && ra.limits.storage_gb === 30 && !('max_coisa_nova' in ra.limits), ra && ra.limits);
    check('plano B: versao 3, ciclo anual sem preco = null', rb && rb.version === 3 && rb.monthly_cents === 900 && rb.annual_cents === null, rb);
    const depois = ['basic', 'pro', 'premium'].map((c) => planRow(r, c));
    check('basic, pro e premium ficaram exatamente como estavam (o evento so troca o que vem nele)', JSON.stringify(depois) === JSON.stringify(antes), depois.map((x) => x && x.plan));
    check('o evento ficou registrado sem escritorio e aplicado', sql(`select (office_id is null) || '|' || applied || '|' || result from public.license_events where event_id='${e1.event_id}'`) === 'true|true|applied');
    check('a licenca de quem ja assina nao mudou com o catalogo (a foto de recursos e dela)', JSON.stringify(await planOf(ana.token)) === lic0);

    // repetido, antigo, trocar o que vem
    r = await deliverCatalog(e1);
    check('o MESMO catalogo de novo: duplicate', r.status === 200 && r.json.data.result === 'duplicate', r.json);
    r = await deliverCatalog(catalogEvent([plano(A, 'ANTIGO', 7001, {}, {}, 1, 1)], { at: Date.now() - 3600000 }));
    check('catalogo mais ANTIGO que o ultimo aplicado: stale, nao muda nada', r.status === 200 && r.json.data.result === 'stale' && planRow(await listPlans(ana.token), A).name === 'Catalogo A', r.json);
    r = await deliverCatalog(catalogEvent([plano(A, 'Catalogo A2', 7001, { time_tracking: true }, { max_users: 9 }, 1800, null, { version: 2, onSale: false })], { at: Date.now() - 1000 }));
    const ra2 = planRow(await listPlans(ana.token), A), rb2 = planRow(await listPlans(ana.token), B);
    check('catalogo novo troca o plano A (nome, preco, funcoes, limites, a venda) e deixa o B que nao veio',
      r.json.data.result === 'applied' && ra2.name === 'Catalogo A2' && ra2.version === 2 && ra2.on_sale === false && ra2.monthly_cents === 1800 && ra2.annual_cents === null
      && JSON.stringify(ra2.features) === '["time_tracking"]' && JSON.stringify(ra2.limits) === '{"max_users":9}' && rb2 && rb2.name === 'Catalogo B', { ra2, rb2 });

    // plano do teste gratis (volta ao que era no fim)
    const trial0 = sql("select value_text from public.plan_settings where key='trial_plan'");
    try {
      const tmp = await conta(email('trial'), 'Teste Catalogo');
      r = await deliverCatalog(catalogEvent([plano(A, 'Catalogo A2', 7001, { time_tracking: true }, { max_users: 9 }, 1800, null, { version: 2 })], { at: Date.now() - 1000, trial: A }));
      check('o plano do teste que veio no catalogo vira o do teste gratis', r.json.data.trial_plan === A && (await listPlans(ana.token)).json.data.trial_plan === A, r.json);
      const pt = await planOf(tmp.token);
      check('um escritorio novo (sem licenca) passa a ter as funcoes e os limites desse plano', pt.source === 'trial' && pt.plan === A && JSON.stringify(pt.features) === '["time_tracking"]' && pt.limits.max_users === 9, pt);
      r = await deliverCatalog(catalogEvent([plano(A, 'Catalogo A2', 7001, { time_tracking: true }, { max_users: 9 }, 1800, null, { version: 2 })], { at: Date.now() - 1000, trial: 'plano-que-nao-veio' }));
      check('plano do teste que NAO veio entre os planos do evento: aplica os planos e ignora o teste', r.json.data.result === 'applied' && r.json.data.trial_plan === null && sql("select value_text from public.plan_settings where key='trial_plan'") === A, r.json);
    } finally {
      sql(`update public.plan_settings set value_text='${trial0}' where key='trial_plan'`);
    }
    check('(o plano do teste voltou ao que era)', sql("select value_text from public.plan_settings where key='trial_plan'") === trial0);

    // evento mal formado
    const ok = () => catalogEvent([plano(A, 'Catalogo A2', 7001, { time_tracking: true }, { max_users: 9 }, 1800, null, { version: 2 })], { at: Date.now() - 1000 });
    const casos = {
      'lista de planos vazia': (e) => { e.catalog.plans = []; },
      'catalog ausente': (e) => { delete e.catalog; },
      'tipo de evento de licenca na rota do catalogo': (e) => { e.event_type = 'license.updated'; },
      'codigo com maiuscula': (e) => { e.catalog.plans[0].code = 'Plano-A'; },
      'nome vazio': (e) => { e.catalog.plans[0].name = '  '; },
      'on_sale que nao e verdadeiro/falso': (e) => { e.catalog.plans[0].on_sale = 'sim'; },
      'versao zero': (e) => { e.catalog.plans[0].version = 0; },
      'preco zero (use null)': (e) => { e.catalog.plans[0].prices.monthly_cents = 0; },
      'limite negativo': (e) => { e.catalog.plans[0].resources.limits.max_users = -3; },
      'funcao que nao e booleana': (e) => { e.catalog.plans[0].resources.features.time_tracking = 1; },
      'codigo repetido no mesmo evento': (e) => { e.catalog.plans.push({ ...e.catalog.plans[0] }); },
      'sem resources': (e) => { delete e.catalog.plans[0].resources; }
    };
    for (const [nome, mut] of Object.entries(casos)) {
      const e = ok(); mut(e);
      r = await deliverCatalog(e);
      check('400 VAL-EVENT: ' + nome, r.status === 400 && r.json.code === 'VAL-EVENT', r.json);
    }
    r = await deliverCatalog('isto nao e json');
    check('corpo que nao e JSON (assinado): 400 VAL-BODY', r.status === 400 && r.json.code === 'VAL-BODY', r.json);
    // tudo ou nada: o 2o plano e invalido, o 1o nao pode ficar gravado
    const dois = catalogEvent([plano(A, 'NAO DEVE GRAVAR', 7001, { time_tracking: true }, { max_users: 1 }, 5, null, { version: 2 }), plano(B, 'Ruim', 7002, {}, {}, 5, null)], { at: Date.now() - 1000 });
    dois.catalog.plans[1].on_sale = 'x';
    r = await deliverCatalog(dois);
    check('catalogo com um plano invalido: 400 e NENHUM plano do evento e gravado (tudo ou nada)', r.status === 400 && planRow(await listPlans(ana.token), A).name === 'Catalogo A2' && sql(`select count(*) from public.license_events where event_id='${dois.event_id}'`) === '0', r.json);

    // limpeza dos planos de teste desta rodada (o registro dos eventos fica)
    sql(`delete from public.plan_features where plan in ('${A}', '${B}'); delete from public.plan_limits where plan in ('${A}', '${B}'); delete from public.plan_catalog where plan in ('${A}', '${B}');`);
    check('(planos de teste removidos: o catalogo do banco voltou ao que era)', dbCatalogState() === base0, { antes: base0, agora: dbCatalogState() });
  }

  // =========================================================================================================================
  if (WITH_ADMIN && wants('catalogo')) {
    section('9. ponta a ponta do catalogo: o administrador publica na tramo-admin e o plano aparece no Tramo');
    await e2eCatalog();
  }

  console.log(`\n${failed === 0 ? 'TUDO OK' : 'COM FALHAS'}: ${passed} verificacoes, ${failed} falha(s)`);
  if (failed) { console.log('Falharam:\n - ' + failures.join('\n - ')); process.exit(1); }
})().catch((e) => { console.error('ERRO na bateria:', e && e.stack || e); process.exit(1); });

// ---- helpers do bloco 6 e 7 --------------------------------------------------------------------------------------------------
function cnpj() {
  const d = Array.from({ length: 12 }, () => Math.floor(Math.random() * 10)); d[8] = 0; d[9] = 0; d[10] = 0; d[11] = 1;
  const dv = (arr) => { const w = arr.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; const s = arr.reduce((a, x, i) => a + x * w[i], 0) % 11; return s < 2 ? 0 : 11 - s; };
  d.push(dv(d)); d.push(dv(d));
  return d.join('');
}
function signedGet(path) {
  const ts = Math.floor(Date.now() / 1000);
  return { 'X-App-Key': INT_KEY, 'X-Timestamp': String(ts), 'X-Signature': crypto.createHmac('sha256', INT_SECRET).update(String(ts) + '.').digest('hex') };
}

let ATOKEN = '';
const acall = (method, path, body) => http(ADMIN, method, V1 + path, { body, token: ATOKEN });
const aok = (r) => r.status >= 200 && r.status < 300 && r.json && r.json.success === true;

async function e2e() {
  let r = await http(ADMIN, 'POST', V1 + '/auth/login', { body: { username: A_USER, password: A_PASS } });
  if (!aok(r)) throw new Error('login do painel da tramo-admin: ' + r.status + ' ' + JSON.stringify(r.json));
  ATOKEN = r.json.data.token;

  // um plano de verdade na tramo-admin (versao 1)
  const code = `e15-${RUN}`;
  const limits = (u) => [{ key: 'max_users', value: u }, { key: 'max_guests_client', value: 1 }, { key: 'max_guests_builder', value: 0 }, { key: 'storage_gb', value: 20 }];
  r = await acall('POST', '/plans', { code, name: 'Plano E2E ' + RUN, sort: 9200 });
  if (!aok(r)) throw new Error('criar plano: ' + JSON.stringify(r.json));
  r = await acall('PATCH', `/plans/${code}/draft`, { prices: { monthly: 7000, annual: 70000 }, resources: [{ key: 'time_tracking', enabled: true }, { key: 'client_portal', enabled: true }, ...limits(3)] });
  if (!aok(r)) throw new Error('rascunho: ' + JSON.stringify(r.json));
  r = await acall('POST', `/plans/${code}/draft/publish`, { policy: 'renewal', notice_days: 15, note: 'bateria 4' });
  if (!aok(r)) throw new Error('publicar: ' + JSON.stringify(r.json));
  r = await acall('PATCH', `/plans/${code}`, { on_sale: true });
  if (!aok(r)) throw new Error('vender: ' + JSON.stringify(r.json));

  // a Dona: um escritorio novo no Tramo, com CNPJ, que abre o link de verdade
  const dona = await conta(email('dona'), 'Dona E2E');
  const office = dona.office;
  r = await call('PATCH', '/api/v1/office', { cnpj: cnpj() }, dona.token);
  check('a Dona informa o CNPJ', r.status === 200, r.json);
  r = await call('POST', '/api/v1/subscription/management-link', undefined, dona.token);
  check('a Dona pede o link e recebe a URL', r.status === 200 && /codigo=/.test(r.json.data.url), r.json);
  const code1 = /codigo=([0-9a-f]{64})/.exec(r.json.data.url)[1];
  r = await http(ADMIN, 'POST', V1 + '/gestao/sessao', { body: { code: code1 } });
  const gtok = r.json.data.token;
  const m = (method, path, body) => http(ADMIN, method, V1 + '/gestao' + path, { body, token: gtok });

  r = await m('POST', '/contratar', { plan_code: code, cycle: 'monthly', payment_method: 'card', accept_terms: true, terms_version: 'termos-2026-12' });
  check('o Socio contrata o plano mensal no cartao', aok(r) && r.json.data.invoice, r.json);
  const invoice = r.json.data.invoice.id;
  let p = await planOf(dona.token);
  check('antes de pagar nada muda no Tramo: continua no teste gratis', p.source === 'trial', p);

  r = await acall('POST', '/sim/mercadopago/pay', { invoice_id: invoice });
  check('o pagamento (simulado) e aprovado', aok(r), r.json);
  r = await acall('POST', '/scheduler/run', {});
  check('o agendador da tramo-admin entrega a licenca ao Tramo de verdade', aok(r), r.json);
  const outbox = asql(`select status || '|' || attempts from license_outbox where office_id='${office}' order by id limit 1`);
  check('a fila da tramo-admin marca como entregue na 1a tentativa', outbox === 'delivered|1', outbox);
  p = await planOf(dona.token);
  check('o Tramo agora mostra a licenca do plano contratado (nome, versao, ativa)', p.source === 'license' && p.plan === code && p.plan_name === 'Plano E2E ' + RUN && p.plan_version === 1 && p.effective_status === 'active' && p.managed_by === 'platform' && p.billing_cycle === 'monthly', p);
  check('as funcoes e os limites do plano chegaram (3 usuarios, 20 GB)', JSON.stringify(p.features) === JSON.stringify(['client_portal', 'time_tracking']) && p.limits.max_users === 3 && p.limits.storage_gb === 20 && p.limits.max_guests_client === 1 && p.limits.max_guests_builder === 0, p);
  check('o registro do Tramo tem o license.created aplicado, com o mesmo event_id da fila de la',
    sql(`select count(*) from public.license_events where office_id='${office}' and event_type='license.created' and result='applied'`) === '1'
    && asql(`select event_id from license_outbox where office_id='${office}' order by id limit 1`) === sql(`select event_id from public.license_events where office_id='${office}' and event_type='license.created'`));
  r = await call('POST', '/api/v1/subscription/management-link', undefined, dona.token);
  check('assinante pede o link de novo (para gerenciar): 200', r.status === 200 && /codigo=/.test(r.json.data.url), r.json);

  // o plano ganha um limite maior: ganho = licenca nova na hora
  r = await acall('POST', `/plans/${code}/draft`, {});
  r = await acall('PATCH', `/plans/${code}/draft`, { resources: limits(6) });
  r = await acall('POST', `/plans/${code}/draft/publish`, { policy: 'renewal', notice_days: 15, note: 'ganho de usuarios' });
  check('o administrador publica a versao 2 com 6 usuarios (ganho)', aok(r), r.json);
  r = await acall('POST', '/scheduler/run', {});
  p = await planOf(dona.token);
  check('um ganho chega ao Tramo na hora, sem esperar a renovacao (6 usuarios)', aok(r) && p.limits.max_users === 6, { run: r.json && r.json.success, limits: p.limits, version: p.plan_version });
  check('o aviso repetido do Tramo e do admin nao duplica: um evento por event_id',
    sql(`select count(*) - count(distinct event_id) from public.license_events where office_id='${office}'`) === '0');

  // desistencia nos 7 primeiros dias: cancela na hora e devolve; a licenca vira canceled e o Tramo passa a somente leitura
  r = await m('POST', '/cancelar', { reason: 'bateria' });
  check('o Socio desiste logo depois de contratar (regra dos 7 dias)', aok(r), r.json);
  r = await acall('POST', '/scheduler/run', {});
  p = await planOf(dona.token);
  check('a desistencia chega ao Tramo: licenca canceled, somente leitura, plano visivel e nada apagado', p.status === 'canceled' && p.effective_status === 'read_only' && p.plan === code, p);
  check('na fila da tramo-admin tudo foi entregue e nada ficou preso',
    asql(`select count(*) from license_outbox where office_id='${office}' and status <> 'delivered'`) === '0'
    && asql(`select count(*) from license_outbox where office_id='${office}'`) === sql(`select count(*) from public.license_events where office_id='${office}' and result='applied'`),
    { fila: asql(`select status, count(*) from license_outbox where office_id='${office}' group by 1`), tramo: sql(`select result, count(*) from public.license_events where office_id='${office}' group by 1`) });
}

async function e2eCatalog() {
  let r = await http(ADMIN, 'POST', V1 + '/auth/login', { body: { username: A_USER, password: A_PASS } });
  if (!aok(r)) throw new Error('login do painel da tramo-admin: ' + r.status + ' ' + JSON.stringify(r.json));
  ATOKEN = r.json.data.token;
  const code = `c16-${RUN}`;
  const outboxMax = () => Number(asql(`select count(*) from license_outbox where event_type='catalog.published'`));   // quantos eventos de catalogo ha na fila (o id da fila e dividido com a licenca e nao e seguido)
  const lastCat = () => asql(`select id || '|' || status || '|' || attempts from license_outbox where event_type='catalog.published' order by id desc limit 1`);
  const runScheduler = async () => { const x = await acall('POST', '/scheduler/run', {}); if (!aok(x)) throw new Error('scheduler: ' + JSON.stringify(x.json)); };
  const trialAdmin0 = asql("select code from plans where is_trial_plan");
  catalogBackup();
  try {
    const id0 = outboxMax();
    r = await acall('POST', '/plans', { code, name: 'Plano Catalogo ' + RUN, sort: 9300 });
    check('o administrador cria o plano (so rascunho): nenhum evento de catalogo nasce', aok(r) && outboxMax() === id0, r.json);
    r = await acall('PATCH', `/plans/${code}/draft`, { prices: { monthly: 12300, annual: 123000 }, resources: [{ key: 'time_tracking', enabled: true }, { key: 'client_portal', enabled: true }, { key: 'max_users', value: 4 }, { key: 'max_guests_client', value: 2 }, { key: 'max_guests_builder', unlimited: true }, { key: 'storage_gb', value: 25 }] });
    check('editar o rascunho tambem nao gera evento', aok(r) && outboxMax() === id0, r.json);
    r = await acall('POST', `/plans/${code}/draft/publish`, { policy: 'renewal', notice_days: 15, note: 'catalogo 1' });
    check('publicar o plano enfileira UM evento catalog.published, na mesma transacao', aok(r) && outboxMax() === id0 + 1 && lastCat().endsWith('|pending|0'), { r: r.json, ultimo: lastCat() });
    const body = JSON.parse(asql(`select payload from license_outbox where event_type='catalog.published' order by id desc limit 1`));
    const pl = body.catalog.plans.find((x) => x.code === code);
    check('o evento traz o plano com preco, funcoes e limites (sem teto = null)', pl && pl.prices.monthly_cents === 12300 && pl.prices.annual_cents === 123000 && pl.resources.features.time_tracking === true && pl.resources.features.white_label === false && pl.resources.limits.max_users === 4 && pl.resources.limits.max_guests_builder === null && pl.resources.limits.storage_gb === 25 && pl.version === 1, pl);
    check('e e o catalogo INTEIRO (todos os planos publicados, sem pacotes) com sort e a venda', body.catalog.plans.length >= 1 && body.catalog.plans.every((x) => typeof x.sort === 'number' && typeof x.on_sale === 'boolean') && !body.catalog.plans.some((x) => /^pacote-/.test(x.code)) && !!body.event_id && body.event_type === 'catalog.published' && !('tramo_office_id' in body));
    check('antes de entregar, o Tramo ainda nao conhece o plano', !planRow(await listPlans((await conta(email('c16'), 'Catalogo E2E')).token), code));
    await runScheduler();
    check('o agendador entrega: a fila marca delivered na 1a tentativa', lastCat().endsWith('|delivered|1'), lastCat());
    const viewer = await conta(email('c16b'), 'Catalogo Viewer');
    r = await listPlans(viewer.token);
    const t = planRow(r, code);
    check('o plano aparece em GET /plans do Tramo com nome, ordem, versao, precos, funcoes e limites', t && t.name === 'Plano Catalogo ' + RUN && t.sort === 9300 && t.version === 1 && t.monthly_cents === 12300 && t.annual_cents === 123000 && JSON.stringify(t.features) === '["client_portal","time_tracking"]' && t.limits.max_users === 4 && t.limits.max_guests_builder === null && t.limits.storage_gb === 25, t);
    check('o Tramo registrou o evento (sem escritorio, aplicado) com o mesmo event_id da fila de la', sql(`select count(*) from public.license_events where office_id is null and event_type='catalog.published' and result='applied' and event_id='${asql("select event_id from license_outbox where event_type='catalog.published' order by id desc limit 1")}'`) === '1');

    // versao nova: ganho de preco e limite
    await acall('POST', `/plans/${code}/draft`, {});
    r = await acall('PATCH', `/plans/${code}/draft`, { prices: { monthly: 13300, annual: 133000 }, resources: [{ key: 'max_users', value: 6 }] });
    r = await acall('POST', `/plans/${code}/draft/publish`, { policy: 'renewal', notice_days: 15, note: 'catalogo 2' });
    check('publicar a versao 2 enfileira outro evento', aok(r) && outboxMax() === id0 + 2, r.json);
    await runScheduler();
    const t2 = planRow(await listPlans(viewer.token), code);
    check('o Tramo passa a mostrar a versao 2 (preco e limite novos)', t2 && t2.version === 2 && t2.monthly_cents === 13300 && t2.limits.max_users === 6, t2);

    // mudancas do plano (nome, ordem, a venda) tambem chegam; sem mudanca de verdade, nada e enfileirado
    r = await acall('PATCH', `/plans/${code}`, { name: 'Plano Catalogo ' + RUN });
    check('PATCH sem mudanca real (mesmo nome): nenhum evento novo', aok(r) && outboxMax() === id0 + 2, r.json);
    r = await acall('PATCH', `/plans/${code}`, { name: 'Plano Catalogo Novo ' + RUN, sort: 9301, on_sale: false });
    check('PATCH com nome, ordem e a venda: um evento novo', aok(r) && outboxMax() === id0 + 3, r.json);
    await runScheduler();
    const t3 = planRow(await listPlans(viewer.token), code);
    check('o Tramo mostra o novo nome e ordem, e o plano fora de venda (on_sale false)', t3 && t3.name === 'Plano Catalogo Novo ' + RUN && t3.sort === 9301 && t3.on_sale === false, t3);

    // o plano do teste gratis
    r = await acall('PATCH', `/plans/${code}`, { on_sale: true, is_trial_plan: true });
    check('marcar o plano como o do teste gratis enfileira um evento', aok(r) && outboxMax() === id0 + 4, r.json);
    await runScheduler();
    check('o Tramo passa a usar esse plano no teste gratis', (await listPlans(viewer.token)).json.data.trial_plan === code && sql("select value_text from public.plan_settings where key='trial_plan'") === code);
    const trialOffice = await conta(email('c16t'), 'Teste Gratis');
    const pt = await planOf(trialOffice.token);
    check('um escritorio novo ja entra com as funcoes e os limites desse plano (6 usuarios)', pt.source === 'trial' && pt.plan === code && pt.limits.max_users === 6 && JSON.stringify(pt.features) === '["client_portal","time_tracking"]', pt);

    // reenvio manual
    r = await http(ADMIN, 'POST', V1 + '/catalog/sync', { body: {} });
    check('POST /catalog/sync sem login: 401', r.status === 401, r.json);
    const antesSync = outboxMax();
    r = await acall('POST', '/catalog/sync', {});
    check('POST /catalog/sync grava um evento novo (mesmo igual ao anterior) e ja tenta entregar: delivered', aok(r) && outboxMax() === antesSync + 1 && r.json.data.status === 'delivered' && r.json.data.event_id === asql("select event_id from license_outbox where event_type='catalog.published' order by id desc limit 1"), r.json);
    check('a fila de catalogo da rodada inteira ficou entregue (nada preso nem falho)', asql(`select count(*) from license_outbox where event_type='catalog.published' and status <> 'delivered'`) === '0');
    check('os eventos de catalogo nao tem escritorio e a fila de licenca continua exigindo', asql("select count(*) from license_outbox where event_type='catalog.published' and office_id is not null") === '0');
    check('a auditoria da tramo-admin registrou o reenvio', Number(asql("select count(*) from admin_audit where action='catalog.sync'")) >= 1);
  } finally {
    // devolve o plano do teste da tramo-admin e o catalogo do Tramo ao que eram
    if (trialAdmin0 && trialAdmin0 !== code) { await acall('PATCH', `/plans/${trialAdmin0}`, { is_trial_plan: true }); await runScheduler(); }   // entrega o evento que esse PATCH gerou, para nao ficar na fila
    catalogRestore();
  }
  check('(o catalogo do Tramo e o plano do teste da tramo-admin voltaram ao que eram)', asql("select code from plans where is_trial_plan") === trialAdmin0 && sql("select count(*) from information_schema.tables where table_schema='public' and table_name like '_bak016_%'") === '0');
}
