#!/usr/bin/env node
'use strict';
/*
 * Armazenamento e backup (tramo-admin, migrations 018 e 019): as regras por tipo de dado, os destinos cadastrados, o segredo cifrado que nunca volta
 * pela API, a linha de comando usada pelo backup.sh (--backup-config e --backup-report) e o aviso de falha.
 * SO EM BANCO DESCARTAVEL. Precisa do executavel Win64 compilado e das mesmas variaveis APP_* do servidor em teste.
 *
 *   ADMIN_URL=... ADMIN_USER=... ADMIN_PASS=... ADMIN_DB=... node C:\GitdigitallTI\tramo_v2\api\baterias\backup.cjs
 */
const path = require('path');
const { execFileSync } = require('child_process');

const BASE = process.env.ADMIN_URL || 'http://127.0.0.1:9300';
const V1 = '/admin-api/v1';
const USER = process.env.ADMIN_USER || '';
const PASS = process.env.ADMIN_PASS || '';
const PG = process.env.PG_CONTAINER || 'tramo-api-postgres';
const DB = process.env.ADMIN_DB || 'tramo_admin_bat';
const API_DIR = path.join(__dirname, '..', 'tramo-admin');
const EXE = path.join(API_DIR, 'bin', 'Win64', 'Release', 'TramoAdmin.exe');
if (!USER || !PASS) { console.error('Faltam ADMIN_USER e ADMIN_PASS.'); process.exit(2); }

let passed = 0, failed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  OK     ' + name); }
  else { failed++; console.log('  FALHA  ' + name + (detail !== undefined ? '  -> ' + JSON.stringify(detail).slice(0, 600) : '')); }
}
const section = (t) => console.log('\n== ' + t);
async function raw(method, p, { body, token } = {}) {
  const h = {};
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = 'Bearer ' + token;
  const res = await fetch(BASE + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* nao-JSON */ }
  return { status: res.status, json, text };
}
const ok = (r) => r.status === 200 && r.json && r.json.success === true;
const psql = (q) => execFileSync('docker', ['exec', PG, 'psql', '-U', 'tramo', '-d', DB, '-X', '-q', '-At', '-c', q], { encoding: 'utf8' }).trim();
const cli = (arg, input) => execFileSync(EXE, [arg], { cwd: API_DIR, input: input || '', encoding: 'utf8', timeout: 60000 });
const cfg = () => Object.fromEntries(cli('--backup-config').split(/\r?\n/).filter((l) => l.startsWith('CFG '))
  .map((l) => { const s = l.slice(4); const i = s.indexOf('='); return [s.slice(0, i), s.slice(i + 1)]; }));
const report = (o) => cli('--backup-report', Object.entries(o).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');

(async () => {
  const l = await raw('POST', V1 + '/auth/login', { body: { username: USER, password: PASS } });
  if (!ok(l)) { console.error('login: ' + l.text); process.exit(2); }
  const T = l.json.data.token;
  const get = () => raw('GET', V1 + '/backup', { token: T });
  const put = (body) => raw('PUT', V1 + '/backup', { token: T, body });

  const post = (body) => raw('POST', V1 + '/backup/destinations', { token: T, body });
  const putDest = (id, body) => raw('PUT', V1 + '/backup/destinations/' + id, { token: T, body });
  const del = (id) => raw('DELETE', V1 + '/backup/destinations/' + id, { token: T });
  const recusa = async (nome, r) => { r = await r; check(nome, r.status === 422 && r.json.code === 'VAL-BACKUP', r.json); };
  const item = (r, k) => r.json.data.items.find((x) => x.item === k);
  const regra = (k, extra = {}) => ({ item: k, enabled: true, frequency: 'daily', destination_id: null, keep_local_days: 14, keep_remote_days: 30, ...extra });
  const rules = (items, email = '') => put({ alert_email: email, items });

  section('inicio');
  let r = await get();
  check('tres tipos, ligados, diarios, so no servidor; sem destino nem execucao', ok(r) && r.json.data.items.map((x) => x.item).join() === 'database,files,redis' &&
    r.json.data.items.every((x) => x.enabled && x.frequency === 'daily' && x.destination_id === null && x.last_run === null) &&
    r.json.data.destinations.length === 0 && r.json.data.runs.length === 0 && r.json.data.password_on_server === null, r.json);
  check('sem login: 401', (await raw('GET', V1 + '/backup')).status === 401);
  let c = cfg();
  check('linha de comando: configured, tudo ligado e na vez, sem destino', c.configured === '1' && c['item.files.enabled'] === '1' && c['item.files.due'] === '1' && c['item.files.destination'] === '', c);

  section('destinos');
  const base = { name: 'Hospedagem', type: 'sftp', host: 'exemplo.test', port: 65002, username: 'u123', folder: 'backups-tramo', secret: 'Senha=Com Espaco#1 \u00e7\u00e3' };
  await recusa('tipo desconhecido', post({ ...base, type: 'ftp' }));
  await recusa('sem nome', post({ ...base, name: ' ' }));
  await recusa('pasta dentro de public_html', post({ ...base, folder: 'domains/x/public_html/b' }));
  await recusa('pasta com ..', post({ ...base, folder: 'a/../b' }));
  await recusa('endereco com esquema', post({ ...base, host: 'ftp://exemplo.test' }));
  await recusa('quebra de linha no usuario', post({ ...base, username: 'a\nb' }));
  await recusa('sem senha no cadastro', post({ ...base, secret: '' }));
  await recusa('b2 sem bucket', post({ name: 'B', type: 'b2', key_id: 'k', secret: 's' }));
  r = await post(base);
  check('cadastra: 201, sem devolver o segredo', r.status === 201 && r.json.data.destinations.length === 1 && !r.text.includes('Com Espaco'), r.json);
  const d1 = r.json.data.destinations[0].id;
  await recusa('nome repetido', post({ ...base, name: 'hospedagem' }));
  r = await post({ name: 'Nuvem', type: 'b2', bucket: 'tramo-bkp', key_id: 'kid', secret: 'chave-b2' });
  const d2 = r.json.data.destinations.find((x) => x.name === 'Nuvem').id;
  check('segundo destino', r.status === 201 && r.json.data.destinations.length === 2, r.json);
  check('no banco o segredo esta cifrado', psql('SELECT bool_and(position(convert_to(\'Com Espaco\',\'UTF8\') in secret_enc) = 0) FROM backup_destinations') === 't');
  r = await putDest(d1, { ...base, folder: 'outra', secret: '' });
  check('altera com senha vazia: mantem a guardada', ok(r) && cfg()['dest.' + d1 + '.secret'] === base.secret && cfg()['dest.' + d1 + '.folder'] === 'outra', r.json);
  await recusa('trocar o tipo exige senha nova', putDest(d1, { ...base, type: 'ftps', secret: '' }));
  check('destino inexistente: 404', (await putDest(999999, base)).status === 404 && (await del(999999)).status === 404);
  check('auditoria sem o segredo', psql("SELECT count(*) > 0 AND bool_and(detail::text NOT LIKE '%Espaco%') FROM admin_audit WHERE action LIKE 'backup.%'") === 't');

  section('regras por tipo');
  await recusa('tipo de dado desconhecido', rules([regra('fotos')]));
  await recusa('semanal guardando 7 dias', rules([regra('files', { frequency: 'weekly', keep_local_days: 7 })]));
  await recusa('mensal guardando 30 dias no destino', rules([regra('files', { frequency: 'monthly', keep_local_days: 60, keep_remote_days: 30, destination_id: d1 })]));
  await recusa('destino que nao existe', rules([regra('files', { destination_id: 999999 })]));
  await recusa('e-mail torto', rules([regra('files')], 'x'));
  await recusa('um tipo errado nao grava os outros', rules([regra('database', { keep_local_days: 99 }), regra('files', { frequency: 'hora' })]));
  check('nada mudou', item(await get(), 'database').keep_local_days === 14);
  r = await rules([regra('database', { destination_id: d1 }), regra('files', { frequency: 'weekly', destination_id: d2 }), regra('redis', { enabled: false })], 'aviso@exemplo.test');
  check('cada tipo com a sua regra', ok(r) && item(r, 'database').destination_id === d1 && item(r, 'files').destination_id === d2 && item(r, 'files').frequency === 'weekly' && item(r, 'redis').enabled === false && r.json.data.alert_email === 'aviso@exemplo.test', r.json);
  c = cfg();
  check('a linha de comando reflete as regras e entrega os dois segredos', c['item.redis.enabled'] === '0' && c['item.files.destination'] === String(d2) && c['dest.' + d1 + '.secret'] === base.secret && c['dest.' + d2 + '.secret'] === 'chave-b2', c);
  r = await del(d1);
  check('apagar destino em uso: recusa e diz quem usa', r.status === 422 && r.json.error.includes('Banco de dados'), r.json);

  section('resultado das execucoes');
  const agora = (h) => new Date(Date.now() - h * 3600000).toISOString().slice(0, 19) + 'Z';
  const t1 = agora(2);
  report({ item: 'database', status: 'ok', started_at: t1, file_name: 'tramo-banco-hml-x.zip', size_bytes: 1234567, sent: 1, protected: 1, error: '' });
  report({ item: 'files', status: 'ok', started_at: t1, file_name: 'tramo-arquivos-hml-x.zip', size_bytes: 10, sent: 1, protected: 1, error: '' });
  r = await get();
  check('enviado: ok, com tamanho e data', item(r, 'database').last_run.status === 'ok' && item(r, 'database').last_run.size_bytes === 1234567 && item(r, 'database').last_ok_at === t1 && r.json.data.password_on_server === true, r.json.data);
  check('sucesso nao manda e-mail', psql("SELECT count(*) FROM email_outbox WHERE kind = 'backup_failed'") === '0');
  c = cfg();
  check('o semanal que acabou de dar certo sai da vez; o diario continua', c['item.files.due'] === '0' && c['item.database.due'] === '1', c);
  psql("UPDATE backup_runs SET started_at = now() - interval '8 days' WHERE item = 'files'");
  check('passada a semana, volta a vez', cfg()['item.files.due'] === '1');
  report({ item: 'files', status: 'ok', started_at: agora(1), sent: 0, protected: 1, error: 'o destino recusou o <usu\u00e1rio>' });
  r = await get();
  check('com destino, nao enviado e falha, e o semanal continua na vez', item(r, 'files').last_run.status === 'failed' && cfg()['item.files.due'] === '1', item(r, 'files'));
  check('o aviso diz o tipo e o motivo, escapado', psql("SELECT status = 'sent' AND to_email = 'aviso@exemplo.test' AND html LIKE '%Arquivos dos clientes: o destino recusou o &lt;usu' || chr(225) || 'rio&gt;%' FROM email_outbox WHERE kind = 'backup_failed' ORDER BY id DESC LIMIT 1") === 't');
  report({ item: 'redis', status: 'ok', started_at: agora(1), sent: 0, protected: 0 });
  check('sem destino: situacao local', item(await get(), 'redis').last_run.status === 'local');
  check('o modelo aparece em E-mails', (await raw('GET', V1 + '/email-templates', { token: T })).text.includes('backup_failed'));

  section('apagar destino');
  r = await rules([regra('database'), regra('files'), regra('redis')]);
  r = await del(d1);
  check('sem uso, apaga', ok(r) && r.json.data.destinations.length === 1, r.json);

  console.log(`\n${passed} OK, ${failed} falha(s)`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
