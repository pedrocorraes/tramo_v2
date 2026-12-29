#!/usr/bin/env node
'use strict';
/*
 * Integracao de e-mail da tramo-admin (migration 022): o servidor decide o ambiente. Roda contra o servico no ar e confere
 * o que vale para o modo dele:
 *   simulado  (desenvolvimento, sem APP_MAIL__SMTP): nada se cadastra e nada sai.
 *   mailpit   (APP_APP__ENVIRONMENT=hml, APP_MAIL__SMTP=smtp://mailpit:1025?tls=none, APP_MAIL__URL e APP_MAIL__API_KEY de um
 *             servico de envio de verdade): nada se cadastra, o Testar confere a conexao e um e-mail chega a caixa de testes.
 *             Precisa de MAILPIT_URL, PG_CONTAINER e ADMIN_DB.
 *   producao  (APP_APP__ENVIRONMENT=prd, APP_MAIL__URL=http://127.0.0.1:MOCK_PORT, APP_MAIL__API_KEY=MAIL_KEY): a bateria
 *             sobe um servico de envio FALSO e confere a conexao SMTP montada. Precisa de APP_BLING__TOKEN_KEY no servidor,
 *             PG_CONTAINER e ADMIN_DB. Com APP_MAIL__SMTP de uma conta real no servidor, confere o aproveitamento dela.
 * Sempre: ADMIN_URL, ADMIN_USER, ADMIN_PASS. So em banco descartavel.
 */
const http = require('http');
const { execFileSync } = require('child_process');
const V1 = (process.env.ADMIN_URL || 'http://127.0.0.1:9300') + '/admin-api/v1';
const { ADMIN_USER, ADMIN_PASS, ADMIN_DB, PG_CONTAINER, MAILPIT_URL, MAIL_KEY } = process.env;
const PORT = parseInt(process.env.MOCK_PORT || '9395', 10);
if (!ADMIN_USER || !ADMIN_PASS) { console.error('Faltam ADMIN_USER e ADMIN_PASS.'); process.exit(2); }
let passed = 0, failed = 0;
const check = (n, c, d) => { if (c) { passed++; console.log('  OK     ' + n); } else { failed++; console.log('  FALHA  ' + n + '  -> ' + JSON.stringify(d === undefined ? null : d).slice(0, 600)); } };
const psql = (q) => execFileSync('docker', ['exec', PG_CONTAINER, 'psql', '-U', 'tramo', '-d', ADMIN_DB, '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();

let token;
async function call(method, path, body) {
  const r = await fetch(V1 + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: method === 'GET' ? undefined : JSON.stringify(body || {}) });
  return { status: r.status, json: await r.json().catch(() => null) };
}
const is = (r, st, code) => r.status === st && r.json && r.json.code === code;
const E = '/integrations/email';
const get = async () => (await call('GET', E)).json.data;
const test = async () => (await call('POST', E + '/test')).json.data;
const put = (values, env = 'producao') => call('PUT', `${E}/values/${env}`, { values });

const fake = { calls: [], answer: [200, { ok: true }] };
const server = http.createServer((q, s) => {
  let b = '';
  q.on('data', (c) => (b += c)).on('end', () => {
    fake.calls.push({ path: q.url, key: q.headers['x-api-key'], body: b ? JSON.parse(b) : null });
    s.writeHead(fake.answer[0], { 'Content-Type': 'application/json' });
    s.end(JSON.stringify(fake.answer[1]));
  });
});
const lastSmtp = () => new URL(fake.calls[fake.calls.length - 1].body.smtp);

async function semCadastro(d) {
  check('nenhum campo falta', d.missing.homologacao.length === 0 && d.missing.producao.length === 0, d.missing);
  let r = await put({ smtp_user: 'a@exemplo.com.br' });
  check('gravar conta fora da producao: 422 ENV-AUTOMATIC', is(r, 422, 'ENV-AUTOMATIC'), r.json);
  r = await put({ smtp_user: 'a@exemplo.com.br' }, 'homologacao');
  check('...nem no ambiente de homologacao', is(r, 422, 'ENV-AUTOMATIC'), r.json);
  r = await call('PUT', E + '/environment', { environment: 'simulado' });
  check('o ambiente nao se escolhe: 422 ENV-AUTOMATIC', is(r, 422, 'ENV-AUTOMATIC'), r.json);
}

async function simulado(d) {
  check('simulado: ambiente simulado e nao esta pronto para enviar', d.environment === 'simulado' && d.email_ready === false, d);
  await semCadastro(d);
  const t = await test();
  check('Testar diz que no simulado nao ha o que conferir', t.ok !== true && t.message.includes('simulado'), t);
}

async function mailpit(d) {
  check('caixa de testes: em homologacao, pronta, sem nada cadastrado', d.environment === 'homologacao' && d.email_ready === true && d.server_account === '', d);
  await semCadastro(d);
  let r = await call('GET', '/integrations');
  check('a lista diz que e a caixa de testes e que nada falta', r.json.data.some((i) => i.provider === 'email' && i.email_mode === 'mailpit' && i.missing.length === 0), r.json);
  const t = await test();
  check('Testar conversa com a caixa de testes pelo servico de envio de verdade', t.ok === true && t.message.includes('caixa de testes'), t);
  const to = `bateria-${Date.now()}@exemplo.com.br`;
  psql(`INSERT INTO email_outbox (kind, to_email, data, dedupe_key, created_at) VALUES ('payment_confirmed', '${to}', '{}', '${to}', now())`);
  await call('POST', '/scheduler/run');
  check('o e-mail pendente sai como enviado', psql(`SELECT status FROM email_outbox WHERE to_email = '${to}'`) === 'sent', psql(`SELECT status || ' ' || last_error FROM email_outbox WHERE to_email = '${to}'`));
  const box = await (await fetch(MAILPIT_URL + '/api/v1/search?query=' + encodeURIComponent('to:' + to))).json();
  check('...e chega a caixa de testes, com o remetente do servidor', box.messages.length === 1 && box.messages[0].From.Address === 'nao-responda@exemplo.com.br', box.messages);
}

async function producao(d) {
  await new Promise((res) => server.listen(PORT, '127.0.0.1', res));
  check('producao: ambiente producao, sem opcao de escolher a caixa de testes', d.environment === 'producao' && d.email_mode === 'producao', d);
  const keys = d.fields.map((f) => f.key).join();
  check('so pede a conta (e-mail e senha); servidor e porta ja vem preenchidos', keys === 'smtp_user,smtp_password,smtp_host,smtp_port,from_address' && d.fields.filter((f) => f.required).map((f) => f.key).join() === 'smtp_user,smtp_password' && d.fields[2].default === 'smtp.hostinger.com' && d.fields[3].default === '465', d.fields);

  if (d.server_account) {
    check('o servidor ja tem conta: pronta sem nada no painel, e sem mostrar a senha', d.email_ready && d.missing.producao.length === 0 && !JSON.stringify(d).includes('senhaservidor'), d);
    const t = await test();
    check('Testar usa a conta do servidor', t.ok === true && lastSmtp().hostname === 'smtp.servidor.test', t);
  } else {
    check('sem conta: faltam e-mail e senha, e a caixa de testes do .env nao vale', d.email_ready === false && d.missing.producao.join() === 'smtp_user,smtp_password', d);
    let t = await test();
    check('Testar sem conta pede o e-mail e a senha, sem chamar o servico', t.ok === false && fake.calls.length === 0, t);
  }

  for (const [nome, values] of [['servidor com endereco inteiro', { smtp_host: 'smtps://smtp.x.com' }], ['porta estranha', { smtp_port: '80' }], ['e-mail invalido', { smtp_user: 'sem-arroba' }]]) {
    const r = await put(values);
    check(`recusa: ${nome} (422 VAL-INTEGRATION)`, is(r, 422, 'VAL-INTEGRATION'), r.json);
  }
  const senha = 'p@ss:w/rd#1 %?';
  let r = await put({ smtp_user: 'nao-responda@exemplo.com.br', smtp_password: senha });
  check('grava so e-mail e senha: pronto, e a senha nao volta', r.status === 200 && r.json.data.email_ready === true && r.json.data.missing.producao.length === 0 && !JSON.stringify(r.json).includes(senha), r.json);
  check('nem o final da senha aparece na tela', /^[\u2022]+$/.test(r.json.data.values.producao.smtp_password.hint), r.json.data.values.producao.smtp_password);
  check('a senha fica cifrada no banco', psql(`SELECT count(*) FROM integration_values WHERE provider = 'email' AND key = 'smtp_password' AND value = '' AND secret_enc IS NOT NULL`) === '1');

  let t = await test();
  let u = lastSmtp();
  check('o sistema monta a conexao: smtps, Hostinger, 465 e a senha codificada', t.ok === true && u.protocol === 'smtps:' && u.hostname === 'smtp.hostinger.com' && u.port === '465' && decodeURIComponent(u.username) === 'nao-responda@exemplo.com.br' && decodeURIComponent(u.password) === senha, [t, u.protocol, u.host]);
  check('...conferindo sem enviar (/v1/verify, com a chave do servidor)', fake.calls[fake.calls.length - 1].path === '/v1/verify' && fake.calls[fake.calls.length - 1].key === MAIL_KEY);

  await put({ smtp_host: 'smtp.outro.com', smtp_port: '587' });
  await test();
  u = lastSmtp();
  check('porta 587 usa STARTTLS (smtp://)', u.protocol === 'smtp:' && u.hostname === 'smtp.outro.com' && u.port === '587', u.href.replace(u.password, '***'));

  for (const [code, trecho] of [['SMTP_AUTH', 'recusou o e-mail ou a senha'], ['SMTP_CONNECT', 'servidor de envio e a porta'], ['BLOCKED_HOST', 'BLOCKED_HOST']]) {
    fake.answer = [502, { ok: false, error: { code, message: 'x nao-responda@exemplo.com.br' } }];
    t = await test();
    check(`erro ${code} vira mensagem sem repetir a resposta`, t.ok === false && t.message.includes(trecho) && !t.message.includes('nao-responda'), t);
  }
}

(async () => {
  let r = await call('POST', '/auth/login', { username: ADMIN_USER, password: ADMIN_PASS });
  token = r.json && r.json.data && r.json.data.token;
  if (!token) { console.error('Login falhou.'); process.exit(2); }
  const d = await get();
  console.log('== e-mail: modo ' + d.email_mode);
  await ({ simulado, mailpit, producao })[d.email_mode](d);
  server.close();
  console.log(failed ? `\nFALHOU: ${failed} de ${passed + failed}` : `\nTUDO OK: ${passed} verificacoes`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
