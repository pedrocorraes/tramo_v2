#!/usr/bin/env node
'use strict';
/*
 * Confirmacao em duas etapas do painel (tramo-admin, migration 028): a conta do codigo (RFC 6238), ligar, entrar com o
 * codigo, codigo repetido, codigos de reserva, limite de tentativas, exigir de todos, celular perdido (pelo painel e
 * pela linha de comando), desligar, o que vai para a auditoria e o que o monitor avisa. SO EM BANCO DESCARTAVEL.
 *
 *   ADMIN_URL=... ADMIN_USER=... ADMIN_PASS=... ADMIN_DB=... [ADMIN_EXE=... ADMIN_DIR=...] node api/baterias/segundo-fator.cjs
 *
 * O programa precisa da chave de cifra (APP_BLING__TOKEN_KEY). Com ADMIN_EXE, confere tambem --reset-two-factor.
 */
const { execFileSync, spawnSync } = require('child_process');
const crypto = require('crypto');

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
let ipSeq = 0;
const novoIp = () => `198.51.100.${(ipSeq++ % 240) + 10}`;
async function raw(method, path, { body, token, ip } = {}) {
  const h = { 'X-Forwarded-For': ip || novoIp() };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = 'Bearer ' + token;
  const res = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* nao-JSON */ }
  return { status: res.status, json, text };
}
const ok = (r) => r.status >= 200 && r.status < 300 && r.json && r.json.success === true;
const fail = (r, status, code) => r.status === status && r.json && r.json.code === code;
const psql = (q) => execFileSync('docker', ['exec', PG, 'psql', '-U', 'tramo', '-d', DB, '-X', '-q', '-At', '-c', q], { encoding: 'utf8' }).trim();
const call = (m, p, b, token) => raw(m, V1 + p, { body: b, token });
const entrar = (u, p) => raw('POST', V1 + '/auth/login', { body: { username: u, password: p } });
const codigo = (ticket, code, ip) => raw('POST', V1 + '/auth/login/code', { body: { ticket, code }, ip });

// o aplicativo do celular
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function totp(secret, passo = 0, agora = Date.now()) {
  let bits = '';
  for (const c of secret) bits += B32.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(Math.floor(agora / 30000) + passo));
  const mac = crypto.createHmac('sha1', key).update(msg).digest();
  return String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1000000).padStart(6, '0');
}
// cada codigo vale uma vez: a bateria zera o ultimo usado para nao esperar 30 segundos a cada entrada
const zerar = (u) => psql(`UPDATE admin_users SET totp_last_step = 0 WHERE username = '${u}'`);
const errado = (secret) => { const bons = [-2, -1, 0, 1, 2].map((p) => totp(secret, p)); let n = 0, c; do c = String(n++).padStart(6, '0'); while (bons.includes(c)); return c; };

(async () => {
  // exemplos da RFC 6238 (apendice B): garante que o aplicativo de mentira desta bateria faz a conta certa
  const RFC = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  check('a conta do codigo bate com os exemplos da RFC 6238', totp(RFC, 0, 59e3) === '287082' && totp(RFC, 0, 1111111109e3) === '081804' && totp(RFC, 0, 20000000000e3) === '353130');
  let r = await entrar(USER, PASS);
  if (!ok(r)) { console.error('login: ' + JSON.stringify(r.json)); process.exit(2); }
  const T = r.json.data.token;

  section('publicar nao muda a entrada de ninguem');
  check('quem nao ligou entra so com a senha, sem exigencia', r.json.data.user.must_setup_two_factor === false && !r.json.data.two_factor_required, r.json.data);
  r = await call('GET', '/auth/two-factor', undefined, T);
  check('situacao: desligada, nao exigida', ok(r) && r.json.data.enabled === false && r.json.data.required === false && r.json.data.recovery_left === 0, r.json);

  // uma pessoa nova, para nao mexer na conta que roda a bateria
  const ana = `ana.${RUN}`;
  const PA = 'Prancheta-' + RUN + '-Xy9!';
  r = await call('POST', '/users', { username: ana, display_name: 'Ana Teste' }, T);
  const anaId = r.json.data.user.id;
  const temp = r.json.data.temporary_password;
  let A = (await entrar(ana, temp)).json.data.token;
  r = await call('POST', '/auth/two-factor/setup', { password: temp }, A);
  check('com senha temporaria: primeiro troca a senha (403)', fail(r, 403, 'PASSWORD-CHANGE-REQUIRED'), r.json);
  await call('POST', '/auth/password', { current_password: temp, new_password: PA }, A);

  section('ligar');
  r = await call('POST', '/auth/two-factor/setup', { password: 'errada' }, A);
  check('senha errada: 422 WRONG-PASSWORD', fail(r, 422, 'WRONG-PASSWORD'), r.json);
  r = await call('POST', '/auth/two-factor/confirm', { code: '123456' }, A);
  check('confirmar sem ter comecado: 422 TWO-FACTOR-SETUP-EXPIRED', fail(r, 422, 'TWO-FACTOR-SETUP-EXPIRED'), r.json);
  r = await call('POST', '/auth/two-factor/setup', { password: PA }, A);
  const seg = r.json.data && r.json.data.secret;
  check('devolve o segredo (32 letras base32) e o endereco do QR', ok(r) && /^[A-Z2-7]{32}$/.test(seg) && r.json.data.uri.startsWith('otpauth://totp/Tramo%20Painel') && r.json.data.uri.includes('secret=' + seg) && r.json.data.uri.includes(':' + ana + '?'), r.status);
  check('no banco o segredo fica cifrado', psql(`SELECT position(convert_to('${seg}', 'UTF8') IN totp_pending_enc) FROM admin_users WHERE id = ${anaId}`) === '0');
  r = await entrar(ana, PA);
  const outra = r.json.data.token;
  check('antes de confirmar, a entrada continua so com a senha', ok(r) && !!outra);
  r = await call('POST', '/auth/two-factor/confirm', { code: errado(seg) }, A);
  check('codigo errado: 422 WRONG-CODE', fail(r, 422, 'WRONG-CODE'), r.json);
  psql(`UPDATE admin_users SET totp_pending_at = now() - interval '16 minutes' WHERE id = ${anaId}`);
  r = await call('POST', '/auth/two-factor/confirm', { code: totp(seg) }, A);
  check('QR de mais de 15 minutos: 422 TWO-FACTOR-SETUP-EXPIRED', fail(r, 422, 'TWO-FACTOR-SETUP-EXPIRED'), r.json);
  psql(`UPDATE admin_users SET totp_pending_at = now() WHERE id = ${anaId}`);
  r = await call('POST', '/auth/two-factor/confirm', { code: totp(seg) }, A);
  let reserva = r.json.data && r.json.data.recovery_codes;
  check('codigo certo liga e devolve 8 codigos de reserva diferentes', ok(r) && reserva.length === 8 && new Set(reserva).size === 8 && reserva.every((c) => /^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/.test(c)), r.json);
  check('no banco os codigos de reserva ficam so em hash', psql(`SELECT count(*) FROM admin_recovery_codes WHERE user_id = ${anaId} AND code_hash ~ '^[0-9a-f]{64}$'`) === '8');
  r = await call('GET', '/auth/me', undefined, outra);
  check('a outra sessao, aberta so com a senha, caiu', r.status === 401);
  r = await call('GET', '/auth/two-factor', undefined, A);
  check('esta sessao continua; situacao ligada, 8 de reserva', ok(r) && r.json.data.enabled === true && r.json.data.recovery_left === 8 && !!r.json.data.enabled_at, r.json);
  r = await call('POST', '/auth/two-factor/setup', { password: PA }, A);
  check('ligar de novo: 409 TWO-FACTOR-ON', fail(r, 409, 'TWO-FACTOR-ON'), r.json);
  r = await call('GET', '/users', undefined, T);
  check('a lista de usuarios mostra quem usa, sem segredo', ok(r) && r.json.data.find((u) => u.id === anaId).two_factor === true && r.json.data.find((u) => u.is_me).two_factor === false && !/totp|secret/.test(r.text));

  section('entrar com o codigo');
  r = await entrar(ana, PA);
  let bilhete = r.json.data.ticket;
  check('a senha certa devolve so o bilhete, sem sessao', ok(r) && r.json.data.two_factor_required === true && /^[0-9a-f]{64}$/.test(bilhete) && !r.json.data.token && !r.json.data.user, r.json);
  r = await call('GET', '/auth/me', undefined, bilhete);
  check('o bilhete nao serve de sessao', r.status === 401);
  r = await entrar(ana, 'errada');
  check('senha errada responde igual a de qualquer um', fail(r, 401, 'LOGIN-INVALID'), r.json);
  r = await codigo(bilhete, errado(seg));
  check('codigo errado: 401 CODE-INVALID', fail(r, 401, 'CODE-INVALID'), r.json);
  zerar(ana);
  const usado = totp(seg);
  r = await codigo(bilhete, usado.slice(0, 3) + ' ' + usado.slice(3));
  check('codigo certo (com espaco no meio) entra', ok(r) && /^[0-9a-f]{64}$/.test(r.json.data.token) && r.json.data.user.username === ana, r.json);
  A = r.json.data.token;
  r = await call('GET', '/plans', undefined, A);
  check('a sessao aberta usa o painel', ok(r), r.status);
  r = await codigo(bilhete, totp(seg, 1));
  check('o mesmo bilhete nao abre outra sessao', fail(r, 401, 'TICKET-EXPIRED'), r.json);
  bilhete = (await entrar(ana, PA)).json.data.ticket;
  r = await codigo(bilhete, usado);
  check('o mesmo codigo nao entra duas vezes', fail(r, 401, 'CODE-INVALID'), r.json);
  zerar(ana);
  r = await codigo(bilhete, totp(seg, -1));
  check('relogio 30 segundos atrasado: entra', ok(r), r.json);
  zerar(ana);
  bilhete = (await entrar(ana, PA)).json.data.ticket;
  r = await codigo(bilhete, totp(seg, -4));
  check('codigo de 2 minutos atras: nao', fail(r, 401, 'CODE-INVALID'), r.json);
  psql(`UPDATE admin_login_tickets SET expires_at = now() - interval '1 second' WHERE user_id = ${anaId}`);
  r = await codigo(bilhete, totp(seg));
  check('bilhete vencido: 401 TICKET-EXPIRED', fail(r, 401, 'TICKET-EXPIRED'), r.json);
  const dois = (await entrar(ana, PA)).json.data.ticket;
  const c2 = totp(seg);
  const par = await Promise.all([codigo(dois, c2), codigo(dois, c2)]);
  check('dois pedidos ao mesmo tempo: so um entra', par.filter(ok).length === 1, par.map((x) => x.status));
  r = await codigo('x', '123456');
  check('bilhete inventado: 401', fail(r, 401, 'TICKET-EXPIRED'), r.json);
  r = await codigo(dois, '');
  check('sem codigo: 400', r.status === 400, r.json);

  section('codigos de reserva');
  bilhete = (await entrar(ana, PA)).json.data.ticket;
  r = await codigo(bilhete, reserva[0].toLowerCase());
  check('um codigo de reserva entra (minusculas valem)', ok(r), r.json);
  A = r.json.data.token;
  bilhete = (await entrar(ana, PA)).json.data.ticket;
  r = await codigo(bilhete, reserva[0]);
  check('o mesmo codigo de reserva nao vale de novo', fail(r, 401, 'CODE-INVALID'), r.json);
  r = await call('GET', '/auth/two-factor', undefined, A);
  check('restam 7', r.json.data.recovery_left === 7, r.json);
  zerar(ana);
  r = await call('POST', '/auth/two-factor/recovery-codes', { code: totp(seg) }, A);
  const antigos = reserva;
  reserva = r.json.data && r.json.data.recovery_codes;
  check('gera 8 novos', ok(r) && reserva.length === 8 && !reserva.some((c) => antigos.includes(c)), r.json);
  r = await codigo(bilhete, antigos[1]);
  check('os antigos deixam de valer', fail(r, 401, 'CODE-INVALID'), r.json);
  r = await call('POST', '/auth/two-factor/recovery-codes', { code: errado(seg) }, A);
  check('com codigo errado: 422 WRONG-CODE', fail(r, 422, 'WRONG-CODE'), r.json);

  section('exigir de todos');
  r = await call('PUT', '/users/two-factor-policy', { required: true }, T);
  check('quem nao usa nao pode exigir: 422 TWO-FACTOR-FIRST', fail(r, 422, 'TWO-FACTOR-FIRST'), r.json);
  r = await call('PUT', '/users/two-factor-policy', { required: 'sim' }, A);
  check('valor que nao e verdadeiro ou falso: 422', fail(r, 422, 'VAL-USER'), r.json);
  r = await call('PUT', '/users/two-factor-policy', { required: true }, A);
  check('quem usa liga a exigencia', ok(r) && r.json.data.required === true && r.json.data.updated_by === ana && r.json.data.users_without >= 1, r.json);
  r = await call('GET', '/plans', undefined, T);
  check('sessao aberta de quem nao ligou: 403 TWO-FACTOR-SETUP-REQUIRED', fail(r, 403, 'TWO-FACTOR-SETUP-REQUIRED'), r.json);
  r = await call('PUT', '/users/two-factor-policy', { required: false }, T);
  check('nem consegue desligar a exigencia', fail(r, 403, 'TWO-FACTOR-SETUP-REQUIRED'), r.json);
  r = await entrar(USER, PASS);
  check('a entrada avisa que falta ligar', ok(r) && r.json.data.user.must_setup_two_factor === true, r.json);
  r = await call('GET', '/auth/two-factor', undefined, T);
  check('mas alcanca as rotas de ligar', ok(r) && r.json.data.required === true, r.json);
  r = await call('POST', '/auth/two-factor/disable', { password: PA, code: reserva[0] }, A);
  check('com a exigencia, ninguem desliga a propria: 422 TWO-FACTOR-POLICY', fail(r, 422, 'TWO-FACTOR-POLICY'), r.json);
  r = await call('PUT', '/users/two-factor-policy', { required: false }, A);
  check('desliga a exigencia', ok(r) && r.json.data.required === false, r.json);
  r = await call('GET', '/plans', undefined, T);
  check('quem nao ligou volta a usar o painel', ok(r), r.status);

  section('desligar e celular perdido');
  r = await call('POST', '/auth/two-factor/disable', { password: 'errada', code: reserva[0] }, A);
  check('desligar com a senha errada: 422 WRONG-PASSWORD', fail(r, 422, 'WRONG-PASSWORD'), r.json);
  r = await call('POST', '/auth/two-factor/disable', { password: PA, code: errado(seg) }, A);
  check('desligar com o codigo errado: 422 WRONG-CODE', fail(r, 422, 'WRONG-CODE'), r.json);
  r = await call('POST', '/auth/two-factor/disable', { password: PA, code: reserva[0] }, A);
  check('senha e codigo certos: desliga', ok(r) && r.json.data.enabled === false && r.json.data.recovery_left === 0, r.json);
  r = await entrar(ana, PA);
  check('volta a entrar so com a senha', ok(r) && !!r.json.data.token, r.json);

  const ligar = async () => {
    A = (await entrar(ana, PA)).json.data.token;
    const s = (await call('POST', '/auth/two-factor/setup', { password: PA }, A)).json.data.secret;
    const c = await call('POST', '/auth/two-factor/confirm', { code: totp(s) }, A);
    if (!ok(c)) throw Error('nao ligou: ' + c.text);
    return s;
  };
  let seg2 = await ligar();
  check('ligar de novo gera outro segredo', seg2 !== seg);
  r = await call('POST', `/users/${anaId}/reset-two-factor`, {}, A);
  check('redefinir a propria por Usuarios: 422 USER-SELF', fail(r, 422, 'USER-SELF'), r.json);
  bilhete = (await entrar(ana, PA)).json.data.ticket;
  r = await call('POST', `/users/${anaId}/reset-password`, {}, T);
  const temp2 = r.json.data.temporary_password;
  r = await codigo(bilhete, totp(seg2, 1));
  check('senha redefinida: a entrada pela metade nao continua', fail(r, 401, 'TICKET-EXPIRED'), r.json);
  zerar(ana);
  r = await codigo((await entrar(ana, temp2)).json.data.ticket, totp(seg2));
  check('a senha temporaria tambem pede o codigo; depois, a troca', ok(r) && r.json.data.user.must_change_password === true, r.json);
  await call('POST', '/auth/password', { current_password: temp2, new_password: PA }, r.json.data.token);
  A = r.json.data.token;
  r = await call('POST', `/users/${anaId}/reset-two-factor`, {}, T);
  check('outra pessoa redefine a de quem perdeu o celular', ok(r) && r.json.data.two_factor === false, r.json);
  r = await call('GET', '/auth/me', undefined, A);
  check('e a pessoa sai de onde estava', r.status === 401);
  r = await call('POST', `/users/${anaId}/reset-two-factor`, {}, T);
  check('ja desligada: 409 TWO-FACTOR-OFF', fail(r, 409, 'TWO-FACTOR-OFF'), r.json);
  r = await call('POST', '/users/999999/reset-two-factor', {}, T);
  check('usuario que nao existe: 404', fail(r, 404, 'USER-NOT-FOUND'), r.json);

  if (process.env.ADMIN_EXE) {
    seg2 = await ligar();
    const cli = (n) => spawnSync(process.env.ADMIN_EXE, ['--reset-two-factor', n], { cwd: process.env.ADMIN_DIR, env: process.env, encoding: 'utf8' });
    let c = cli('ninguem.' + RUN);
    check('linha de comando, usuario que nao existe: recusa', c.status === 1, c.stdout + c.stderr);
    c = cli(ana);
    check('linha de comando: desliga', c.status === 0 && /desligada/.test(c.stdout), c.stdout + c.stderr);
    r = await entrar(ana, PA);
    check('e a pessoa entra so com a senha', ok(r) && !!r.json.data.token, r.json);
  } else console.log('  --     sem ADMIN_EXE: a linha de comando nao foi conferida');

  section('chave de cifra trocada');
  seg2 = await ligar();
  psql(`UPDATE admin_users SET totp_secret_enc = pgp_sym_encrypt('${seg2}', 'outra-chave') WHERE id = ${anaId}`);
  r = await codigo((await entrar(ana, PA)).json.data.ticket, totp(seg2, 1));
  check('responde 503 TWO-FACTOR-KEY com a saida, sem deixar entrar', fail(r, 503, 'TWO-FACTOR-KEY') && /reset-two-factor/.test(r.json.error), r.json);
  await call('POST', `/users/${anaId}/reset-two-factor`, {}, T);

  section('tentativas e avisos');
  seg2 = await ligar();
  // o codigo certo nao gasta o limite do computador (IP)
  const ip2 = '203.0.113.78';
  const semBilhete = async () => (await codigo('f'.repeat(64), '123456', ip2)).status;
  const bom = (await entrar(ana, PA)).json.data.ticket;
  const antes = [];
  for (let i = 0; i < 9; i++) antes.push(await semBilhete());
  const certo = await codigo(bom, totp(seg2, 1), ip2);
  const depois = [await semBilhete(), await semBilhete()];
  check('codigo certo nao conta no limite do IP: depois de 9 erros e uma entrada, ainda cabe o 10o', antes.every((s) => s === 401) && ok(certo) && depois.join() === '401,429', { antes, certo: certo.status, depois });
  psql('UPDATE monitor_settings SET last_audit_id = (SELECT max(id) FROM admin_audit)');
  psql("DELETE FROM monitor_alerts WHERE key LIKE 'event.%'");
  bilhete = (await entrar(ana, PA)).json.data.ticket;
  const st = [];
  for (let i = 0; i < 5; i++) st.push((await codigo(bilhete, errado(seg2))).status);
  r = await codigo(bilhete, totp(seg2, 1));
  check('depois de 5 codigos errados, nem o certo entra: 429', st.every((s) => s === 401) && fail(r, 429, 'THROTTLED'), { st, r: r.json });
  await codigo(bilhete, errado(seg2));
  const ip = '203.0.113.77';
  const porIp = [];
  for (let i = 0; i < 11; i++) porIp.push((await codigo('f'.repeat(64), '123456', ip)).status);
  check('10 codigos por IP em 5 minutos: o 11o responde 429', porIp.slice(0, 10).every((s) => s === 401) && porIp[10] === 429, porIp);
  await new Promise((res) => setTimeout(res, 3500));
  r = await call('POST', '/monitor/run', {}, T);
  const ev = () => psql("SELECT string_agg(key || '=' || severity, ',' ORDER BY id) FROM monitor_alerts WHERE key LIKE 'event.%'");
  check('o monitor avisa uma vez, como critico: a senha foi aceita e o codigo, errado', ok(r) && ev() === 'event.two_factor=critical', [r.status, ev()]);

  section('auditoria');
  const acoes = psql(`SELECT string_agg(DISTINCT action, ',') FROM admin_audit WHERE entity_id = '${anaId}' OR username = '${ana}'`).split(',');
  const quer = ['two_factor.enable', 'two_factor.disable', 'two_factor.policy', 'two_factor.recovery_codes', 'two_factor.recovery_used', 'two_factor_failed', 'two_factor_throttled', 'user.reset_two_factor'];
  check('registra ligar, desligar, exigir, codigos de reserva, erros e redefinicao', quer.every((a) => acoes.includes(a)), quer.filter((a) => !acoes.includes(a)));
  const vaza = [seg, seg2, ...antigos, ...reserva, usado].map((v) => `detail::text LIKE '%${v}%'`).join(' OR ');
  check('nenhum segredo, codigo ou codigo de reserva na auditoria', psql(`SELECT count(*) FROM admin_audit WHERE ${vaza}`) === '0');

  console.log(failed ? `\n${failed} FALHA(S): ${failures.join(' | ')}\n(${passed} ok)` : `\nTUDO OK: ${passed} verificacoes ok, 0 com falha`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('ERRO', e); process.exit(1); });
