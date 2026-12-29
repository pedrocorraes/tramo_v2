// Bateria dos arquivos dos clientes (disco <-> armazenamento externo S3). Roda contra um ambiente DESCARTAVEL com a tramo-admin,
// a tramo-api e um S3 de teste em containers (rclone serve s3). Nunca contra um servidor de verdade: ela move e apaga arquivos.
// Variaveis: ADMIN_URL, API_URL, ADMIN_USER, ADMIN_PASS, S3_ENDPOINT (como a API o enxerga), S3_KEY, S3_SECRET, S3_BUCKET,
// ADMIN_CONTAINER, API_CONTAINER, S3_CONTAINER.
'use strict';
const { execFileSync } = require('child_process');
const env = (n) => {
  const v = process.env[n];
  if (!v) throw new Error('falta a variavel ' + n);
  return v;
};
const ADMIN = env('ADMIN_URL') + '/admin-api/v1';
const API = env('API_URL') + '/api/v1';
let passou = 0;
let falhou = 0;
const ok = (cond, nome, extra) => {
  if (cond) passou++;
  else falhou++;
  console.log((cond ? 'OK    ' : 'FALHA ') + nome + (cond || extra === undefined ? '' : '  ' + JSON.stringify(extra)));
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const docker = (...a) => execFileSync('docker', a, { encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
const noS3 = () => docker('exec', env('S3_CONTAINER'), 'find', '/data/' + env('S3_BUCKET'), '-type', 'f').split('\n').filter(Boolean);
const noDisco = () => docker('exec', env('API_CONTAINER'), 'find', '/data/files', '-type', 'f', '!', '-name', '.*').split('\n').filter(Boolean);

let tAdmin = '';
let tApi = '';
async function admin(method, path, body) {
  const r = await fetch(ADMIN + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(tAdmin ? { Authorization: 'Bearer ' + tAdmin } : {}) },
    body: body ? JSON.stringify(body) : method === 'GET' ? undefined : '{}',
  });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, data: j.data, error: j.error, code: j.code };
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
async function enviar(extra) {
  const corpo = Buffer.concat([PNG, Buffer.alloc(extra, 7)]);
  const r = await fetch(API + '/files/avatars', { method: 'POST', headers: { 'Content-Type': 'image/png', Authorization: 'Bearer ' + tApi }, body: corpo });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, path: j.data?.path, url: j.data?.url, corpo };
}
async function abre(f) {
  const r = await fetch(env('API_URL') + new URL(f.url).pathname + new URL(f.url).search);
  if (r.status !== 200) return false;
  return Buffer.from(await r.arrayBuffer()).equals(f.corpo);
}
const abrem = async (lista) => (await Promise.all(lista.map(abre))).every(Boolean);
const pagina = async () => (await admin('GET', '/storage')).data;
async function ate(cond, segundos = 60) {
  for (let i = 0; i < segundos * 2; i++) {
    const p = await pagina();
    if (cond(p)) return p;
    await espera(500);
  }
  return pagina();
}
async function transferir(direction) {
  const r = await admin('POST', '/storage/transfers', { direction });
  if (r.status !== 201) return { status: r.status, error: r.error };
  const id = r.data.transfers[0].id;
  const p = await ate((x) => ['done', 'failed', 'canceled'].includes(x.transfers.find((t) => t.id === id).status), 90);
  return p.transfers.find((t) => t.id === id);
}

(async () => {
  const login = await admin('POST', '/auth/login', { username: env('ADMIN_USER'), password: env('ADMIN_PASS') });
  tAdmin = login.data?.token;
  ok(!!tAdmin, 'login no painel', login);
  const email = `arquivos${Date.now()}@exemplo.test`;
  const reg = await (await fetch(API + '/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'Obra-bem-medida#2026', name: 'Ensaio Arquivos' }) })).json();
  tApi = reg.data?.session?.access_token;
  ok(!!tApi, 'conta no Tramo', reg);

  const antigos = [await enviar(10), await enviar(2000), await enviar(30000)];
  ok(antigos.every((f) => f.status === 201), 'envia 3 arquivos no disco', antigos.map((f) => f.status));
  ok(noDisco().length === 3 && noS3().length === 0, 'estao no disco e nao no S3');
  ok(await abrem(antigos), 'os 3 abrem');
  // a contagem sai na subida da API e a cada 10 minutos: reiniciar adianta
  docker('restart', env('API_CONTAINER'));
  await espera(3000);
  let p = await ate((x) => x.usage.disk?.files === 3, 40);
  ok(p.mode === 'disk' && p.api_online && p.usage.disk?.files === 3, 'painel mostra o disco com 3 arquivos', p.usage);
  ok(p.usage.disk?.buckets?.avatars?.files === 3, 'contagem por tipo', p.usage.disk);
  ok(!p.can.to_external && !p.can.to_disk && !p.can.delete_disk && !p.can.delete_external, 'sem configuracao nada pode', p.can);

  const semAssinatura = await fetch(ADMIN + '/integration/armazenamento', { method: 'POST', body: '{}' });
  ok(semAssinatura.status === 401, 'rota interna sem assinatura = 401', semAssinatura.status);
  ok((await admin('POST', '/storage/check')).status === 422, 'testar sem configuracao = 422');
  const base = { provider: 's3', endpoint: env('S3_ENDPOINT'), bucket: env('S3_BUCKET'), prefix: 'hml', key_id: env('S3_KEY'), secret: env('S3_SECRET'), region: '' };
  ok((await admin('PUT', '/storage', { ...base, endpoint: 'http://arquivos.exemplo.com' })).status === 422, 'http para fora = 422');
  ok((await admin('PUT', '/storage', { ...base, prefix: 'a/../b' })).status === 422, 'pasta com .. = 422');
  ok((await admin('PUT', '/storage', { ...base, secret: '' })).status === 422, 'sem a chave = 422');

  let r = await admin('PUT', '/storage', { ...base, secret: 'segredo-errado' });
  ok(r.status === 200 && r.data.config.has_secret && !JSON.stringify(r.data).includes('segredo-errado'), 'grava sem devolver a chave', r);
  await admin('POST', '/storage/check');
  p = await ate((x) => !x.check.pending, 45);
  ok(!p.check.ok && p.check.done && p.check.message.length > 0, 'chave errada: teste falha com motivo', p.check);
  ok((await transferir('to_external')).status === 422, 'sem teste bom nao move');

  await admin('PUT', '/storage', base);
  await admin('POST', '/storage/check');
  p = await ate((x) => !x.check.pending, 45);
  ok(p.check.ok, 'chave certa: teste passa', p.check);
  ok(p.mode === 'disk' && p.can.to_external, 'testar nao muda o lugar');
  ok(noS3().length === 0, 'o arquivo de teste foi apagado', noS3());

  let t = await transferir('to_external');
  ok(t.status === 'done' && t.done_files === 3 && t.total_files === 3 && t.failed_files === 0, 'move para o externo', t);
  p = await pagina();
  ok(p.mode === 'external' && p.locked, 'modo externo e endereco travado', p);
  ok(noS3().length === 3 && noDisco().length === 3, 'copiados, e o disco continua', [noS3(), noDisco()]);
  ok(noS3().every((f) => f.includes('/hml/avatars/')), 'com a pasta configurada', noS3());
  const novo = await enviar(555);
  ok(novo.status === 201 && noS3().length === 4 && noDisco().length === 3, 'arquivo novo vai so para o externo', novo.status);
  ok(await abrem([...antigos, novo]), 'todos abrem');
  ok((await admin('PUT', '/storage', { ...base, prefix: 'outra' })).status === 422, 'nao troca de pasta com arquivos la');
  ok((await admin('PUT', '/storage', { ...base, secret: '' })).status === 200, 'regravar sem a chave mantem a guardada');

  const linhas = docker('exec', env('ADMIN_CONTAINER'), '/app/TramoAdmin', '--backup-config');
  ok(linhas.includes('CFG storage.external=1') && linhas.includes('CFG storage.prefix=hml/') && linhas.includes('CFG storage.secret=' + env('S3_SECRET')), 'o backup recebe o armazenamento');

  t = await transferir('delete_disk');
  ok(t.status === 'done' && t.done_files === 3, 'apaga a copia do disco', t);
  ok(noDisco().length === 0 && noS3().length === 4, 'disco vazio, externo inteiro', [noDisco(), noS3()]);
  ok(await abrem([...antigos, novo]), 'todos abrem so pelo externo');
  const perm = docker('exec', env('API_CONTAINER'), 'stat', '-c', '%a', '/data/files/.storage.json').trim();
  ok(perm === '600', 'configuracao guardada so para a API (600)', perm);

  // tramo-admin fora do ar e API reiniciada: vale a ultima configuracao
  docker('stop', env('ADMIN_CONTAINER'));
  docker('restart', env('API_CONTAINER'));
  for (let i = 0; i < 40; i++) {
    if (await fetch(env('API_URL') + '/api/health').then((x) => x.ok).catch(() => false)) break;
    await espera(500);
  }
  ok(await abrem([...antigos, novo]), 'sem o painel, os arquivos continuam abrindo');
  docker('start', env('ADMIN_CONTAINER'));
  await espera(3000);
  tAdmin = '';
  tAdmin = (await admin('POST', '/auth/login', { username: env('ADMIN_USER'), password: env('ADMIN_PASS') })).data?.token;

  docker('stop', env('S3_CONTAINER'));
  const semS3 = await enviar(1);
  ok(semS3.status >= 500 && noDisco().length === 0, 'externo fora do ar: o envio falha, sem gravar escondido no disco', semS3.status);
  docker('start', env('S3_CONTAINER'));
  await espera(4000);
  // o S3 de teste guarda em disco dentro do container: continua la depois de reiniciar
  ok(await abrem([...antigos, novo]), 'externo de volta: abrem');

  const del = await fetch(API + '/files/avatars?path=' + encodeURIComponent(antigos[0].path), { method: 'DELETE', headers: { Authorization: 'Bearer ' + tApi } });
  ok(del.status === 200 && noS3().length === 3, 'apagar pelo Tramo apaga no externo', [del.status, await del.text(), noS3().length]);
  const restam = [antigos[1], antigos[2], novo];

  t = await transferir('to_disk');
  ok(t.status === 'done' && t.done_files === 3, 'traz de volta para o disco', t);
  p = await pagina();
  ok(p.mode === 'disk' && !p.locked && noDisco().length === 3 && noS3().length === 3, 'modo disco, com as duas copias', p);
  ok(await abrem(restam), 'todos abrem');
  t = await transferir('delete_external');
  ok(t.status === 'done' && noS3().length === 0 && noDisco().length === 3, 'apaga a copia do externo', t);
  ok(await abrem(restam), 'todos abrem pelo disco');
  p = await pagina();
  ok(!p.can.to_disk && !p.can.delete_external && p.usage.external === null, 'nada mais no externo', p);
  ok(!docker('exec', env('ADMIN_CONTAINER'), '/app/TramoAdmin', '--backup-config').includes('storage.'), 'backup volta a ler so o disco');
  const ultimo = await enviar(9);
  ok(ultimo.status === 201 && noDisco().length === 4 && noS3().length === 0, 'arquivo novo volta a ir para o disco');

  // cancelar antes de o servidor pegar o pedido
  r = await admin('POST', '/storage/transfers', { direction: 'to_external' });
  const id = r.data?.transfers[0].id;
  const c = await admin('POST', `/storage/transfers/${id}/cancel`);
  ok(c.status === 200 && c.data.transfers[0].status === 'canceled' && c.data.mode === 'external', 'cancela; o modo fica externo', c);
  ok(await abrem([...restam, ultimo]), 'depois de cancelar tudo abre (do disco)');
  t = await transferir('to_disk');
  ok(t.status === 'done', 'voltar depois de cancelar', t);
  ok((await admin('POST', `/storage/transfers/${id}/cancel`)).status === 404, 'cancelar o que ja acabou = 404');

  console.log(`\n${passou} passaram, ${falhou} falharam`);
  process.exit(falhou ? 1 : 0);
})().catch((e) => {
  console.log('ERRO', e.stack);
  process.exit(1);
});
