#!/usr/bin/env node
'use strict';
/*
 * Usuarios do painel pelo proprio painel (tramo-admin, migration 016): criar com senha temporaria, troca obrigatoria no
 * primeiro acesso, nova senha temporaria, nome, desativar e reativar, as travas (nao desativar a si mesmo, nao gerar a
 * propria senha) e a auditoria sem senha. SO EM BANCO DESCARTAVEL (cria usuarios que nao se apagam).
 *
 *   ADMIN_URL=http://127.0.0.1:9301 ADMIN_USER=... ADMIN_PASS=... ADMIN_DB=... node C:\GitdigitallTI\tramo_v2\api\baterias\usuarios.cjs
 */
const { execFileSync } = require('child_process');

const BASE = process.env.ADMIN_URL || 'http://127.0.0.1:9301';
const V1 = '/admin-api/v1';
const USER = process.env.ADMIN_USER || '';
const PASS = process.env.ADMIN_PASS || '';
const PG = process.env.PG_CONTAINER || 'tramo-api-postgres';
const DB = process.env.ADMIN_DB || 'tramo_admin_bat';
const RUN = Date.now().toString(36).slice(-5);
if (!USER || !PASS) { console.error('Faltam ADMIN_USER e ADMIN_PASS.'); process.exit(2); }

let passed = 0, failed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  OK     ' + name); }
  else { failed++; failures.push(name); console.log('  FALHA  ' + name + (detail !== undefined ? '  -> ' + JSON.stringify(detail).slice(0, 600) : '')); }
}
const section = (t) => console.log('\n== ' + t);
// cada login sai de um IP diferente (o limite de tentativas e por IP), como faz a bateria de assinaturas
let ipSeq = 20;
async function raw(method, path, { body, token, ip } = {}) {
  const h = {};
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = 'Bearer ' + token;
  h['X-Forwarded-For'] = ip || `198.51.100.${ipSeq++ % 230 + 10}`;
  const res = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* nao-JSON */ }
  return { status: res.status, json, text };
}
const ok = (r) => r.status >= 200 && r.status < 300 && r.json && r.json.success === true;
const fail = (r, status, code) => r.status === status && r.json && r.json.code === code;
const psql = (q) => { try { return execFileSync('docker', ['exec', PG, 'psql', '-U', 'tramo', '-d', DB, '-X', '-q', '-At', '-c', q], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch (e) { return ''; } };
const login = (u, p) => raw('POST', V1 + '/auth/login', { body: { username: u, password: p } });
const forte = () => 'Nova-Senha-' + RUN + '-Xy9!';

(async () => {
  const l = await login(USER, PASS);
  if (!ok(l)) { console.error('login: ' + JSON.stringify(l.json)); process.exit(2); }
  const T = l.json.data.token;
  const me = l.json.data.user;
  const call = (m, p, b, tok = T) => raw(m, V1 + p, { body: b, token: tok });

  section('lista e criar');
  let r = await call('GET', '/users');
  check('lista traz voce (is_me), ativo, sem senha nem hash', ok(r) && r.json.data.some((u) => u.is_me && u.username === USER && u.active) && !r.text.includes('password_hash') && !r.text.includes('$2'), r.json);
  check('o login responde que voce nao precisa trocar a senha', me && me.must_change_password === false, me);
  const login1 = `maria.${RUN}`;
  r = await call('POST', '/users', { username: login1.toUpperCase(), display_name: '  Maria Teste  ' });
  const maria = r.json && r.json.data && r.json.data.user;
  const temp1 = r.json && r.json.data && r.json.data.temporary_password;
  check('cria: 201, login em minusculas, nome limpo, senha temporaria de 16 caracteres, troca obrigatoria, quem criou', r.status === 201 && maria.username === login1 && maria.display_name === 'Maria Teste' && /^.{16}$/.test(temp1) && maria.must_change_password === true && maria.created_by === USER, r.json);
  check('a senha temporaria tem maiuscula, minuscula, numero e simbolo', /[A-Z]/.test(temp1) && /[a-z]/.test(temp1) && /[0-9]/.test(temp1) && /[^A-Za-z0-9]/.test(temp1));
  check('no banco so o hash (bcrypt), nunca a senha', psql(`SELECT password_hash LIKE '$2%' AND password_hash <> '${temp1.replace(/'/g, "''")}' FROM admin_users WHERE username = '${login1}'`) === 't');
  r = await call('POST', '/users', { username: login1, display_name: 'Outra' });
  check('login repetido: 409 DUP-USER', fail(r, 409, 'DUP-USER'), r.json);
  r = await call('POST', '/users', { username: 'jo', display_name: 'Jo' });
  check('login curto: 422 VAL-USER', fail(r, 422, 'VAL-USER'), r.json);
  r = await call('POST', '/users', { username: 'joão.silva', display_name: 'Joao' });
  check('login com acento: 422 VAL-USER', fail(r, 422, 'VAL-USER'), r.json);
  r = await call('POST', '/users', { username: `sem.nome.${RUN}`, display_name: '   ' });
  check('sem nome: 422 VAL-USER', fail(r, 422, 'VAL-USER'), r.json);
  r = await raw('GET', V1 + '/users');
  check('sem login: 401', r.status === 401);

  section('primeiro acesso: troca obrigatoria');
  r = await login(login1, temp1);
  const tm = r.json && r.json.data && r.json.data.token;
  check('entra com a senha temporaria; o login avisa must_change_password', ok(r) && r.json.data.user.must_change_password === true, r.json);
  r = await call('GET', '/plans', undefined, tm);
  check('antes de trocar: as outras rotas respondem 403 PASSWORD-CHANGE-REQUIRED', fail(r, 403, 'PASSWORD-CHANGE-REQUIRED'), r.json);
  r = await call('GET', '/users', undefined, tm);
  check('nem a lista de usuarios', fail(r, 403, 'PASSWORD-CHANGE-REQUIRED'), r.json);
  r = await call('GET', '/auth/me', undefined, tm);
  check('"quem sou eu" funciona e diz que precisa trocar', ok(r) && r.json.data.must_change_password === true, r.json);
  r = await call('POST', '/auth/password', { current_password: temp1, new_password: 'curta' }, tm);
  check('senha nova fraca: 422 WEAK-PASSWORD (continua obrigado a trocar)', fail(r, 422, 'WEAK-PASSWORD'), r.json);
  const nova1 = forte();
  r = await call('POST', '/auth/password', { current_password: temp1, new_password: nova1 }, tm);
  check('troca a senha: 200', ok(r), r.json);
  r = await call('GET', '/plans', undefined, tm);
  check('depois de trocar: usa o painel normalmente', ok(r), r.status);
  r = await call('GET', '/auth/me', undefined, tm);
  check('"quem sou eu": nao precisa mais trocar', ok(r) && r.json.data.must_change_password === false);

  section('nova senha temporaria (esqueceu a senha)');
  r = await call('POST', `/users/${maria.id}/reset-password`);
  const temp2 = r.json && r.json.data && r.json.data.temporary_password;
  check('gera outra senha temporaria: 200, diferente, troca obrigatoria de novo', ok(r) && temp2 && temp2 !== temp1 && r.json.data.user.must_change_password === true, r.json);
  r = await call('GET', '/auth/me', undefined, tm);
  check('a sessao aberta da pessoa caiu (401)', r.status === 401);
  r = await login(login1, nova1);
  check('a senha antiga nao entra mais', fail(r, 401, 'LOGIN-INVALID'), r.json);
  r = await login(login1, temp2);
  check('a nova temporaria entra, pedindo a troca', ok(r) && r.json.data.user.must_change_password === true);
  const tm2 = r.json.data.token;
  r = await call('POST', `/users/${me.id}/reset-password`);
  check('gerar a propria senha por aqui: 422 USER-SELF', fail(r, 422, 'USER-SELF'), r.json);
  r = await call('POST', '/users/999999/reset-password');
  check('usuario que nao existe: 404 USER-NOT-FOUND', fail(r, 404, 'USER-NOT-FOUND'), r.json);

  section('nome, desativar e reativar');
  r = await call('PATCH', `/users/${maria.id}`, { display_name: 'Maria Souza' });
  check('muda o nome: 200', ok(r) && r.json.data.display_name === 'Maria Souza', r.json);
  r = await call('PATCH', `/users/${maria.id}`, { username: 'outro' });
  check('mudar o login: 422 VAL-USER', fail(r, 422, 'VAL-USER'), r.json);
  r = await call('PATCH', `/users/${me.id}`, { active: false });
  check('desativar a si mesmo: 422 USER-SELF', fail(r, 422, 'USER-SELF'), r.json);
  r = await call('PATCH', `/users/${maria.id}`, { active: false });
  check('desativa: 200, inativo, com a data', ok(r) && r.json.data.active === false && r.json.data.deactivated_at, r.json);
  r = await call('GET', '/auth/me', undefined, tm2);
  check('quem estava dentro sai na hora (401)', r.status === 401);
  r = await login(login1, temp2);
  check('desativado nao entra (401 LOGIN-INVALID, sem dizer o motivo)', fail(r, 401, 'LOGIN-INVALID'), r.json);
  r = await call('PATCH', `/users/${maria.id}`, { active: true });
  check('reativa: 200, ativo, sem a data de desativacao', ok(r) && r.json.data.active === true && !r.json.data.deactivated_at, r.json);
  r = await login(login1, temp2);
  check('reativado entra de novo', ok(r));
  r = await call('PATCH', '/users/999999', { active: false });
  check('usuario que nao existe: 404', fail(r, 404, 'USER-NOT-FOUND'), r.json);

  section('auditoria');
  const aud = psql(`SELECT string_agg(action, ',' ORDER BY id) FROM admin_audit WHERE entity = 'admin_user' AND entity_id = '${maria.id}'`);
  check('registra criar, a troca feita pela pessoa, gerar senha, mudar, desativar e reativar', aud === 'user.create,password_changed,user.reset_password,user.update,user.deactivate,user.reactivate', aud);
  check('nenhuma senha (temporaria ou nova) foi para a auditoria', psql(`SELECT count(*) FROM admin_audit WHERE detail::text LIKE '%${temp1.replace(/'/g, "''").replace(/%/g, '\\%')}%' OR detail::text LIKE '%${temp2.replace(/'/g, "''").replace(/%/g, '\\%')}%' OR detail::text LIKE '%${nova1}%'`) === '0');

  console.log(failed ? `\n${failed} FALHA(S): ${failures.join(' | ')}\n(${passed} ok)` : `\nTUDO OK: ${passed} verificacoes ok, 0 com falha`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('ERRO', e); process.exit(1); });
