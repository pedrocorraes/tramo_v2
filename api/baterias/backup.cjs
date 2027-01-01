#!/usr/bin/env node
'use strict';
/*
 * Armazenamento e backup (tramo-admin, migrations 018 e 019): as regras por tipo de dado, os destinos cadastrados, o segredo cifrado que nunca volta
 * pela API, a linha de comando usada pelo backup.sh (--backup-config e --backup-report), o aviso de falha e os pedidos ao
 * servidor (migration 037): testar a conexao de um destino, que so se grava depois do teste, e copiar um tipo agora. A
 * bateria faz o papel do pedidos.sh.
 * SO EM BANCO DESCARTAVEL. Precisa do executavel Win64 compilado e das mesmas variaveis APP_* do servidor em teste, mais
 * APP_BACKUP__REQUESTS_DIR (uma pasta vazia) tambem em REQUESTS_DIR.
 *
 *   ADMIN_URL=... ADMIN_USER=... ADMIN_PASS=... ADMIN_DB=... node C:\GitdigitallTI\tramo_v2\api\baterias\backup.cjs
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const BASE = process.env.ADMIN_URL || 'http://127.0.0.1:9300';
const V1 = '/admin-api/v1';
const USER = process.env.ADMIN_USER || '';
const PASS = process.env.ADMIN_PASS || '';
const PG = process.env.PG_CONTAINER || 'tramo-api-postgres';
const DB = process.env.ADMIN_DB || 'tramo_admin_bat';
const PEDIDOS = process.env.REQUESTS_DIR || '';
const API_DIR = process.env.ADMIN_DIR || path.join(__dirname, '..', 'tramo-admin');
const EXE = process.env.ADMIN_EXE || path.join(API_DIR, 'bin', 'Win64', 'Release', 'TramoAdmin.exe');
if (!USER || !PASS || !PEDIDOS) { console.error('Faltam ADMIN_USER, ADMIN_PASS ou REQUESTS_DIR.'); process.exit(2); }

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
const linhas = (o) => Object.entries(o).map(([k, v]) => `${k}=${v}`).join('\n') + '\n';
// o servidor: busca o proximo pedido e devolve o resultado
const pegar = () => Object.fromEntries(cli('--backup-request').split(/\r?\n/).filter((l) => l.startsWith('REQ '))
  .map((l) => { const s = l.slice(4); const i = s.indexOf('='); return [s.slice(0, i), s.slice(i + 1)]; }));
const concluir = (id, status, message = '') => cli('--backup-request-done', linhas({ id, status, message }));
const campainhas = () => fs.readdirSync(PEDIDOS);
const report = (o) => cli('--backup-report', Object.entries(o).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');

(async () => {
  const l = await raw('POST', V1 + '/auth/login', { body: { username: USER, password: PASS } });
  if (!ok(l)) { console.error('login: ' + l.text); process.exit(2); }
  const T = l.json.data.token;
  const get = () => raw('GET', V1 + '/backup', { token: T });
  const put = (body) => raw('PUT', V1 + '/backup', { token: T, body });

  const testar = (body) => raw('POST', V1 + '/backup/destinations/test', { token: T, body });
  const pedido = (id) => raw('GET', V1 + '/backup/requests/' + id, { token: T });
  const agora_ = (k) => raw('POST', V1 + '/backup/items/' + k + '/run', { token: T, body: {} });
  // testa com sucesso, como a tela faz antes de gravar
  const passar = async (body) => { const t = await testar(body); const q = pegar(); concluir(q.id, 'ok', 'gravei e apaguei um arquivo de teste no destino'); return { t, q }; };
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
  const base = { name: 'Hospedagem', type: 'sftp', host: 'exemplo.test', port: 2222, username: 'u123', folder: 'backups-tramo', secret: 'Senha=Com Espaco#1 \u00e7\u00e3' };
  await recusa('tipo desconhecido', post({ ...base, type: 'ftp' }));
  await recusa('sem nome', post({ ...base, name: ' ' }));
  await recusa('pasta dentro de public_html', post({ ...base, folder: 'domains/x/public_html/b' }));
  await recusa('pasta com ..', post({ ...base, folder: 'a/../b' }));
  await recusa('endereco com esquema', post({ ...base, host: 'ftp://exemplo.test' }));
  await recusa('quebra de linha no usuario', post({ ...base, username: 'a\nb' }));
  await recusa('sem senha no cadastro', post({ ...base, secret: '' }));
  await recusa('b2 sem bucket', post({ name: 'B', type: 'b2', key_id: 'k', secret: 's' }));
  r = await post(base);
  check('sem teste nao grava', r.status === 422 && r.json.code === 'BACKUP-TEST-REQUIRED', r.json);
  r = await testar(base);
  check('pedido de teste: 202, com o id e a campainha tocada, sem nada do pedido nela', r.status === 202 && r.json.data.id > 0 && campainhas().join() === 'pedido-' + r.json.data.id && fs.readFileSync(path.join(PEDIDOS, campainhas()[0])).length === 0, [r.json, campainhas()]);
  const t1_ = r.json.data.id;
  let q = await pedido(t1_);
  check('aguardando o servidor, sem devolver a senha', ok(q) && q.json.data.status === 'pending' && !q.text.includes('Espaco'), q.json);
  check('a senha do pedido esta cifrada no banco', psql("SELECT position(convert_to('Com Espaco','UTF8') in secret_enc) = 0 FROM backup_requests WHERE id = " + t1_) === 't');
  const c1 = pegar();
  check('o servidor recebe o destino inteiro, com a senha e os acentos', c1.id === String(t1_) && c1.kind === 'test' && c1.type === 'sftp' && c1.host === base.host && c1.port === '2222' && c1.folder === base.folder && c1.secret === base.secret, c1);
  check('um pedido so e entregue uma vez', Object.keys(pegar()).length === 0 && (await pedido(t1_)).json.data.status === 'running');
  check('com o teste em andamento ainda nao grava', (await post(base)).json.code === 'BACKUP-TEST-REQUIRED');
  concluir(t1_, 'failed', 'o destino recusou o usu\u00e1rio ou a senha');
  q = await pedido(t1_);
  check('falhou: diz o motivo, e a senha some do pedido', q.json.data.status === 'failed' && q.json.data.message === 'o destino recusou o usu\u00e1rio ou a senha' && psql('SELECT secret_enc IS NULL FROM backup_requests WHERE id = ' + t1_) === 't', q.json);
  check('teste que falhou nao deixa gravar', (await post(base)).json.code === 'BACKUP-TEST-REQUIRED');
  concluir(t1_, 'ok', 'x');
  check('resultado repetido nao muda o que ja terminou', (await pedido(t1_)).json.data.status === 'failed');
  await passar(base);
  for (const [k, v] of [['host', 'outro.test'], ['port', 22], ['username', 'u9'], ['folder', 'x'], ['secret', 'outra'], ['type', 'ftps']]) {
    r = await post({ ...base, [k]: v });
    check('passou no teste, mas mudou ' + k + ': testa de novo', r.status === 422 && r.json.code === 'BACKUP-TEST-REQUIRED', r.json);
  }
  psql("UPDATE backup_requests SET finished_at = now() - interval '31 minutes' WHERE status = 'ok'");
  check('teste de mais de 30 minutos nao vale', (await post(base)).json.code === 'BACKUP-TEST-REQUIRED');
  await recusa('o teste tambem confere os dados (public_html)', testar({ ...base, folder: 'public_html' }));
  await recusa('endereco que parece opcao de comando', testar({ ...base, host: '-oProxyCommand=x' }));
  check('teste sem login: 401', (await raw('POST', V1 + '/backup/destinations/test', { body: base })).status === 401);
  check('pedido inexistente: 404', (await pedido(999999)).status === 404);
  await passar(base);
  r = await post(base);
  check('cadastra: 201, sem devolver o segredo', r.status === 201 && r.json.data.destinations.length === 1 && !r.text.includes('Com Espaco'), r.json);
  const d1 = r.json.data.destinations[0].id;
  await recusa('nome repetido', post({ ...base, name: 'hospedagem' }));
  await passar({ type: 'b2', bucket: 'tramo-bkp', key_id: 'kid', secret: 'chave-b2', host: 'sobra-da-tela' });
  r = await post({ name: 'Nuvem', type: 'b2', bucket: 'tramo-bkp', key_id: 'kid', secret: 'chave-b2' });
  const d2 = r.json.data.destinations.find((x) => x.name === 'Nuvem').id;
  check('segundo destino', r.status === 201 && r.json.data.destinations.length === 2, r.json);
  check('no banco o segredo esta cifrado', psql('SELECT bool_and(position(convert_to(\'Com Espaco\',\'UTF8\') in secret_enc) = 0) FROM backup_destinations') === 't');
  r = await putDest(d1, { ...base, name: 'Hospedagem nova', secret: '' });
  check('mudar so o nome nao pede teste', ok(r) && r.json.data.destinations.some((x) => x.name === 'Hospedagem nova'), r.json);
  check('mudar a pasta pede', (await putDest(d1, { ...base, folder: 'outra', secret: '' })).json.code === 'BACKUP-TEST-REQUIRED');
  check('mudar so a senha pede', (await putDest(d1, { ...base, secret: 'nova' })).json.code === 'BACKUP-TEST-REQUIRED');
  const ed = await passar({ ...base, id: d1, folder: 'outra', secret: '' });
  check('na edicao com a senha vazia, o teste usa a guardada', ed.q.secret === base.secret && ed.q.folder === 'outra', ed.q);
  await recusa('SFTP na porta do FTP', testar({ ...base, port: 21 }));
  await recusa('FTPS na porta do SFTP', testar({ ...base, type: 'ftps', port: 65002 }));
  // certificado proprio do servidor FTP (migration 039)
  const ftps = { ...base, name: 'FTP', type: 'ftps', port: 21 };
  const pin = 'A'.repeat(43) + '=';
  await recusa('certificado confirmado em formato errado', testar({ ...ftps, cert_pin: 'abc' }));
  r = await testar(ftps);
  const tc = pegar();
  concluir(tc.id, 'failed', 'o certificado do servidor e proprio dele\ncert_pin=' + pin + '\ncert_sha256=AA:BB\ncert_name=localhost.localdomain\ncert_until=2028-02-05');
  q = await pedido(tc.id);
  check('teste parou no certificado: a tela recebe qual e', q.json.data.status === 'failed' && q.json.data.message === 'o certificado do servidor e proprio dele' && q.json.data.certificate.pin === pin && q.json.data.certificate.name === 'localhost.localdomain' && q.json.data.certificate.until === '2028-02-05', q.json);
  const tp = await passar({ ...ftps, cert_pin: pin });
  check('o servidor recebe o certificado confirmado', tp.q.cert_pin === pin, tp.q);
  check('sem o certificado confirmado, aquele teste nao vale', (await post(ftps)).json.code === 'BACKUP-TEST-REQUIRED');
  r = await post({ ...ftps, cert_pin: pin });
  const d3 = r.json.data.destinations.find((x) => x.name === 'FTP');
  check('grava, mostra e entrega ao backup o certificado confirmado', r.status === 201 && d3.cert_pin === pin && cfg()['dest.' + d3.id + '.cert_pin'] === pin, r.json);
  check('tirar o certificado pede novo teste', (await putDest(d3.id, { ...ftps, secret: '' })).json.code === 'BACKUP-TEST-REQUIRED');
  check('mudar so o nome, com o mesmo certificado, nao pede', ok(await putDest(d3.id, { ...ftps, name: 'FTP 2', cert_pin: pin, secret: '' })));
  check('apaga o destino de FTP', ok(await del(d3.id)));
  check('em SFTP o campo e ignorado', (await passar({ ...base, cert_pin: pin })).q.cert_pin === '');
  await recusa('a senha guardada nao serve para testar outro tipo', testar({ ...base, id: d1, type: 'ftps', secret: '' }));
  check('testar um destino que nao existe: 404', (await testar({ ...base, id: 999999 })).status === 404);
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

  section('fazer agora');
  for (const f of campainhas()) fs.rmSync(path.join(PEDIDOS, f));
  await recusa('tipo desconhecido', agora_('fotos'));
  check('sem login: 401', (await raw('POST', V1 + '/backup/items/redis/run', { body: {} })).status === 401);
  r = await agora_('redis');
  check('pedido: 202, aguardando, campainha tocada', r.status === 202 && item(r, 'redis').request.status === 'pending' && item(r, 'redis').request.requested_by === USER.toLowerCase() && campainhas().length === 1, item(r, 'redis'));
  r = await agora_('redis');
  check('o mesmo tipo duas vezes: 409', r.status === 409 && r.json.code === 'BACKUP-BUSY', r.json);
  r = await agora_('database');
  check('outro tipo pode', r.status === 202);
  let k1 = pegar();
  check('o servidor recebe na ordem, sem segredo nenhum', k1.kind === 'run' && k1.item === 'redis' && !('secret' in k1), k1);
  check('copiando', item(await get(), 'redis').request.status === 'running' && (await agora_('redis')).status === 409);
  const jaMesmo = () => new Date().toISOString().slice(0, 19) + 'Z';
  report({ item: 'redis', status: 'ok', started_at: jaMesmo(), file_name: 'r.tgz', size_bytes: 5, sent: 0, protected: 1 });
  concluir(k1.id, 'ok');
  r = await get();
  check('terminou: ok, com a execucao na lista', item(r, 'redis').request.status === 'ok' && item(r, 'redis').last_run.file_name === 'r.tgz', item(r, 'redis'));
  k1 = pegar();
  report({ item: 'database', status: 'ok', started_at: jaMesmo(), sent: 0, protected: 1, error: 'o destino n\u00e3o deixou gravar na pasta' });
  concluir(k1.id, 'ok');
  r = item(await get(), 'database').request;
  check('o script terminou, mas o envio falhou: o pedido falhou, com o motivo', r.status === 'failed' && r.message === 'o destino n\u00e3o deixou gravar na pasta', r);
  r = await agora_('files');
  k1 = pegar();
  concluir(k1.id, 'ok', '');
  r = item(await get(), 'files').request;
  check('sem execucao informada, nao diz que deu certo (a falha antiga nao conta)', r.status === 'failed' && r.message.includes('parou antes'), r);
  await agora_('files');
  psql("UPDATE backup_requests SET requested_at = now() - interval '4 minutes' WHERE status = 'pending'");
  r = item(await get(), 'files').request;
  check('servidor que nao atende: falha em 3 minutos e libera o botao', r.status === 'failed' && r.message.includes('atendeu') && (await agora_('files')).status === 202, r);
  pegar();
  psql("UPDATE backup_requests SET started_at = now() - interval '5 hours' WHERE status = 'running'");
  check('copia longa nao e dada como perdida antes de 6 horas', item(await get(), 'files').request.status === 'running');
  psql("UPDATE backup_requests SET started_at = now() - interval '7 hours' WHERE status = 'running'");
  check('depois disso, sim', item(await get(), 'files').request.status === 'failed');
  check('a auditoria registra quem pediu, sem a senha', psql("SELECT count(*) FILTER (WHERE action = 'backup.run') >= 4 AND count(*) FILTER (WHERE action = 'backup.destination.test') >= 4 AND bool_and(detail::text NOT LIKE '%Espaco%') FROM admin_audit WHERE action LIKE 'backup.%'") === 't');
  check('nenhuma senha fica para tras nos pedidos terminados', psql("SELECT count(*) FROM backup_requests WHERE secret_enc IS NOT NULL AND status IN ('ok', 'failed')") === '0');
  check('o painel sabe que o servidor atende', (await get()).json.data.host_ready === true);
  fs.renameSync(PEDIDOS, PEDIDOS + '-fora');
  r = [await get(), await agora_('redis'), await testar(base)];
  fs.renameSync(PEDIDOS + '-fora', PEDIDOS);
  check('sem a pasta dividida (publicacao antiga): 503 e nenhum pedido preso', r[0].json.data.host_ready === false && r[1].status === 503 && r[2].status === 503 && r[1].json.code === 'BACKUP-HOST-OFF' && psql("SELECT count(*) FROM backup_requests WHERE status = 'pending'") === '0', r.map((x) => x.status));

  section('apagar destino');
  r = await rules([regra('database'), regra('files'), regra('redis')]);
  r = await del(d1);
  check('sem uso, apaga', ok(r) && r.json.data.destinations.length === 1, r.json);

  console.log(`\n${passed} OK, ${failed} falha(s)`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
