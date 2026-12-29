#!/usr/bin/env node
'use strict';
/*
 * O pedido de venda de TESTE no Bling (tramo-admin, migration 021), contra um Bling FALSO que esta bateria sobe (porta 9393).
 * Nao fala com o Bling de verdade. Prova que so o pedido e criado: nenhuma chamada de nota, contas, estoque ou situacao.
 *
 * A tramo-admin precisa estar com (so desenvolvimento, banco descartavel):
 *   APP_BLING__API_URL=http://127.0.0.1:9393   APP_BLING__OAUTH_URL=http://127.0.0.1:9393/oauth   APP_BLING__TOKEN_KEY=<TOKEN_KEY>
 *   APP_APP__ENVIRONMENT=hml ou prd (rode uma vez em cada um: a producao guarda a conexao com outro nome)
 * e esta bateria com ADMIN_URL, ADMIN_USER, ADMIN_PASS, ADMIN_DB, PG_CONTAINER, TOKEN_KEY e, se quiser, MOCK_PORT.
 * MANTER=1: no fim deixa o servidor falso no ar (para olhar a tela).
 */
const http = require('http');
const { execFileSync } = require('child_process');
const V1 = (process.env.ADMIN_URL || 'http://127.0.0.1:9300') + '/admin-api/v1';
const PORT = parseInt(process.env.MOCK_PORT || '9393', 10);
const { ADMIN_USER, ADMIN_PASS, ADMIN_DB, PG_CONTAINER, TOKEN_KEY } = process.env;
if (!ADMIN_USER || !ADMIN_PASS || !ADMIN_DB || !PG_CONTAINER || !TOKEN_KEY) { console.error('Faltam variaveis (veja o cabecalho).'); process.exit(2); }
let passed = 0, failed = 0;
const check = (n, c, d) => { if (c) { passed++; console.log('  OK     ' + n); } else { failed++; console.log('  FALHA  ' + n + '  -> ' + JSON.stringify(d === undefined ? null : d).slice(0, 600)); } };
const psql = (q) => execFileSync('docker', ['exec', PG_CONTAINER, 'psql', '-U', 'tramo', '-d', ADMIN_DB, '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();

const m = { calls: [], contacts: [], orders: new Map(), mode: 'ok', seq: 900 };
http.createServer((q, s) => {
  let b = '';
  q.on('data', (c) => (b += c)).on('end', () => {
    const u = new URL(q.url, 'http://x');
    const j = (st, o) => { s.writeHead(st, { 'Content-Type': 'application/json' }); s.end(o === undefined ? '' : JSON.stringify(o)); };
    const body = b ? JSON.parse(b) : null;
    m.calls.push({ method: q.method, path: u.pathname, body, auth: q.headers.authorization });
    if (q.headers.authorization !== 'Bearer token-bateria') return j(401, { error: { description: 'token' } });
    if (u.pathname === '/produtos') { const c = u.searchParams.get('codigos[]'); return j(200, { data: /^TR-/.test(c) ? [{ id: 5001, nome: 'Tramo Pro mensal', codigo: c, preco: 89.9, tipo: 'S', situacao: 'A' }] : [] }); }
    if (u.pathname === '/contatos' && q.method === 'GET') return j(200, { data: m.contacts });
    if (u.pathname === '/contatos') { if (m.mode === 'scope') return j(403, { error: { type: 'insufficient_scope', description: 'escopo' } }); const c = { id: 7001, ...body }; m.contacts.push(c); return j(201, { data: { id: c.id } }); }
    if (u.pathname === '/pedidos/vendas' && q.method === 'POST') {
      if (m.mode === 'refuse') return j(400, { error: { description: 'Nao foi possivel salvar a venda', fields: [{ element: 'parcelas', msg: 'x', message: 'Informe as parcelas' }] } });
      if (m.mode === 'crash') return j(500, {});
      const id = 880000000001 + m.orders.size; m.orders.set(String(id), { id, numero: ++m.seq, notaFiscal: { id: 0 }, ...body });
      return setTimeout(() => j(201, { data: { id } }), 400);
    }
    const o = u.pathname.match(/^\/pedidos\/vendas\/(\d+)$/);
    if (o && q.method === 'GET') return m.orders.has(o[1]) ? j(200, { data: m.orders.get(o[1]) }) : j(404, {});
    if (o && q.method === 'DELETE') { const had = m.orders.delete(o[1]); s.writeHead(had ? 204 : 404); return s.end(); }
    j(404, {});
  });
}).listen(PORT, '127.0.0.1');

let token;
async function call(method, path, body) {
  const r = await fetch(V1 + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: method === 'GET' ? undefined : JSON.stringify(body || {}) });
  return { status: r.status, json: await r.json().catch(() => null) };
}
const is = (r, st, code) => r.status === st && r.json && r.json.code === code;
const T = '/integracoes/bling/pedido-teste';
const posts = () => m.calls.filter((c) => c.method === 'POST' && c.path === '/pedidos/vendas').length;

(async () => {
  let r = await call('GET', T);
  check('sem login: 401', r.status === 401);
  r = await call('POST', '/auth/login', { username: ADMIN_USER, password: ADMIN_PASS });
  token = r.json && r.json.data && r.json.data.token;
  const h = await (await fetch(V1.replace(/\/v1$/, '') + '/health')).json();
  const env = h.data.environment === 'prd' ? 'producao' : 'homologacao';
  console.log('servidor ' + h.data.environment + ', credenciais de ' + env);
  psql('DELETE FROM bling_test_orders; DELETE FROM provider_tokens;');
  psql("INSERT INTO plan_bling_skus (plan_id, cycle, sku) SELECT id, 'monthly', 'TR-PRO-M' FROM plans WHERE code = 'pro' ON CONFLICT (plan_id, cycle) DO UPDATE SET sku = 'TR-PRO-M'");
  psql("DELETE FROM plan_bling_skus WHERE cycle = 'annual' AND plan_id = (SELECT id FROM plans WHERE code = 'pro')");

  r = await call('POST', T, { plan_code: 'pro', cycle: 'monthly' });
  check('no simulado: 409 BLING-SIM', is(r, 409, 'BLING-SIM'), r);
  await call('PUT', `/integrations/bling/values/${env}`, { values: { client_id: 'cid', client_secret: 'csec' } });
  r = await call('PUT', '/integrations/bling/environment', { environment: env, confirm_production: true });
  check('Bling em ' + env, r.status === 200, r);
  r = await call('POST', T, { plan_code: 'pro', cycle: 'monthly' });
  check('sem conexao: 409 BLING-NOT-CONNECTED', is(r, 409, 'BLING-NOT-CONNECTED'), r);
  const prov = env === 'producao' ? 'bling-producao' : 'bling';
  r = await call('POST', '/integracoes/bling/conectar');
  if (r.status === 200 && !r.json.data.url.startsWith('http://127.0.0.1')) throw new Error('o servidor aponta para o Bling DE VERDADE: confira APP_BLING__API_URL e APP_BLING__OAUTH_URL');
  check('comecar a conexao funciona neste ambiente (o banco aceita ' + prov + ')', r.status === 200 && r.json.data.url.startsWith(`http://127.0.0.1:${PORT}/oauth/`) && /state=/.test(r.json.data.url) && psql(`SELECT count(*) FROM provider_oauth_states WHERE provider = '${prov}'`) === '1', r);
  psql(`INSERT INTO provider_tokens (provider, access_enc, refresh_enc, expires_at, refresh_expires_at) VALUES ('${prov}', pgp_sym_encrypt('token-bateria', '${TOKEN_KEY}'), pgp_sym_encrypt('r', '${TOKEN_KEY}'), now() + interval '5 hours', now() + interval '30 days')`);
  r = await call('GET', T);
  check('conectado, sem pedido, sem token na resposta', r.status === 200 && r.json.data.connected === true && r.json.data.order === null && !JSON.stringify(r.json).includes('token-bateria'), r);

  r = await call('POST', T, { plan_code: 'pro', cycle: 'annual' });
  check('ciclo sem SKU: 422 NO-SKU', is(r, 422, 'NO-SKU'), r);
  r = await call('POST', T, { plan_code: 'pro', cycle: 'semanal' });
  check('ciclo invalido: 422', is(r, 422, 'VAL-CYCLE'), r);
  m.mode = 'scope';
  r = await call('POST', T, { plan_code: 'pro', cycle: 'monthly' });
  check('aplicativo sem permissao: 422 BLING-SCOPE, dizendo quais escopos', is(r, 422, 'BLING-SCOPE') && r.json.error.includes('Pedidos de Venda'), r);
  m.mode = 'refuse';
  r = await call('POST', T, { plan_code: 'pro', cycle: 'monthly' });
  check('o Bling recusa: 422 com o motivo', is(r, 422, 'BLING-REFUSED') && r.json.error.includes('Informe as parcelas'), r);
  r = await call('GET', T);
  check('...e fica registrado como recusado', r.json.data.order.status === 'failed', r.json.data.order);
  m.mode = 'crash';
  r = await call('POST', T, { plan_code: 'pro', cycle: 'monthly' });
  check('sem confirmacao: 503 BLING-UNKNOWN, manda conferir no Bling', is(r, 503, 'BLING-UNKNOWN'), r);
  r = await call('GET', T);
  check('...e fica como sem confirmacao', r.json.data.order.status === 'unknown', r.json.data.order);

  m.mode = 'ok';
  const antes = posts();
  const dois = await Promise.all([call('POST', T, { plan_code: 'pro', cycle: 'monthly' }), call('POST', T, { plan_code: 'pro', cycle: 'monthly' })]);
  check('dois cliques juntos: um cria, o outro recebe 409, e so UM pedido vai ao Bling', dois.map((x) => x.status).sort().join() === '201,409' && posts() - antes === 1, dois);
  const o = dois.find((x) => x.status === 201)?.json.data.order || {};
  check('volta com numero, valor do Bling e a conferencia de que nao ha nota', o.status === 'created' && o.number === '901' && o.amount_cents === 8990 && o.has_invoice === false, o);
  const p = m.calls.filter((c) => c.method === 'POST' && c.path === '/pedidos/vendas').pop().body;
  check('o corpo: contato de teste, um item com o servico do Bling, e o aviso de nao faturar', p.contato.id === 7001 && p.itens.length === 1 && p.itens[0].produto.id === 5001 && p.itens[0].valor === 89.9 && p.itens[0].quantidade === 1 && /NAO FATURAR/.test(p.observacoes) && /^\d{4}-\d\d-\d\d$/.test(p.data), p);
  const c = m.contacts[0];
  check('o contato de teste nao tem CPF nem CNPJ e so foi criado uma vez', m.contacts.length === 1 && c.codigo === 'TRAMO-TESTE' && !('numeroDocumento' in c), m.contacts);
  r = await call('POST', T, { plan_code: 'pro', cycle: 'monthly' });
  check('com um pedido em aberto: 409 TEST-ORDER-OPEN', is(r, 409, 'TEST-ORDER-OPEN'), r);
  r = await call('DELETE', T + '/999999');
  check('apagar um pedido que nao e nosso: 404, sem chamar o Bling', is(r, 404, 'TEST-ORDER-NOT-FOUND') && !m.calls.some((x) => x.method === 'DELETE'), r);
  r = await call('DELETE', `${T}/${o.id}`);
  check('apagar: some do Bling e fica como apagado', r.status === 200 && r.json.data.order.status === 'deleted' && m.orders.size === 0, r);
  r = await call('DELETE', `${T}/${o.id}`);
  check('apagar de novo: 404', is(r, 404, 'TEST-ORDER-NOT-FOUND'), r);
  r = await call('POST', T, { plan_code: 'pro', cycle: 'monthly' });
  m.orders.clear();
  r = await call('DELETE', `${T}/${r.json.data.order.id}`);
  check('pedido ja apagado a mao no Bling: tambem fecha aqui', r.status === 200 && r.json.data.order.status === 'deleted', r);
  const permitidas = new Set(['GET /produtos', 'GET /contatos', 'POST /contatos', 'POST /pedidos/vendas']);
  const fora = m.calls.map((x) => x.method + ' ' + x.path).filter((x) => !permitidas.has(x) && !/^(GET|DELETE) \/pedidos\/vendas\/\d+$/.test(x));
  check('NENHUMA chamada de nota, contas, estoque ou situacao em toda a bateria', fora.length === 0, fora);
  r = await call('GET', '/audit?limit=20');
  check('criar e apagar ficam na auditoria', JSON.stringify(r.json).includes('bling.test_order_delete') && JSON.stringify(r.json).includes('"bling.test_order"'));
  console.log(failed ? `\nFALHOU: ${failed} (ok ${passed})` : `\nTUDO OK: ${passed} verificacoes ok, 0 com falha`);
  process.exitCode = failed ? 1 : 0;
  if (!process.env.MANTER) process.exit();
})().catch((e) => { console.error(e); process.exit(1); });
