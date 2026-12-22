#!/usr/bin/env node
'use strict';
/*
 * ENSAIO COMPLETO da migracao de dados, sem tocar no Supabase nem na pilha de desenvolvimento (tramo-api).
 *
 *   1. (opcional) sobe a pilha tramo-sim e a popula com a bateria antiga da API (populate-source.cjs)
 *   2. transforma a simulacao numa ORIGEM "com cara de Supabase": cria storage.objects/storage.buckets a partir dos arquivos do
 *      volume, poe URLs publicas do Supabase em avatar e logo, sobe um servidor que imita a API de Storage
 *   3. extract + files-fetch  (a origem)
 *   4. DESTROI os volumes da simulacao e sobe tudo de novo (banco vazio, so o schema, como na VPS)
 *   5. load + files-load + rewrite-urls + verify  (o destino)
 *   6. provas negativas: carga em banco nao vazio e recusada; uma adulteracao de 1 segundo numa linha e pega pelo verify
 *
 *   node run.cjs --suite C:\GitdigitallTI\tramo\backend\tramo-api\tests        (tudo, do zero)
 *   node run.cjs --skip-up                                                      (a simulacao ja esta de pe e populada)
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const HERE = __dirname;
const MIGRATE = path.join(HERE, '..', 'migrate.cjs');
const OUT = path.join(HERE, 'out');
const STAGE = path.join(HERE, '.stage');
const ENV_FILE = path.join(HERE, '..', '..', 'tramo-api', '.env');
const KEY = 'rehearsal-key';
const NET = 'tramo-sim_default';
const VOLUME = 'tramo-sim_tramo_api_files';
const API = 'http://127.0.0.1:9101';
const MOCK_PORT = 18321;
const PASS = 'Senha#Teste123'; // a senha dos usuarios criados pela bateria antiga

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : undefined; };
const has = (k) => args.includes('--' + k);

const results = [];
function record(name, ok, detail) { results.push({ name, ok }); console.log((ok ? '  PASSOU  ' : '  FALHOU  ') + name + (detail ? '  -> ' + detail : '')); }
function say(m) { console.log('\n#### ' + m); }
function run(cmd, a, o = {}) { return spawnSync(cmd, a, { stdio: o.capture ? ['pipe', 'pipe', 'pipe'] : 'inherit', encoding: 'utf8', env: { ...process.env, ...(o.env || {}) }, input: o.input, maxBuffer: 1 << 28 }); }
function envValue(k) { const m = fs.readFileSync(ENV_FILE, 'utf8').match(new RegExp('^' + k + '=(.*)$', 'm')); return m ? m[1].trim() : ''; }
function simSql(sql) {
  const r = run('docker', ['exec', '-i', 'tramo-sim-postgres', 'psql', '-U', 'tramo', '-d', 'tramo', '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-f', '-'], { capture: true, input: sql });
  if (r.status !== 0) throw new Error('psql: ' + r.stderr);
  return r.stdout.trim();
}
// O undici reaproveita conexao keep-alive; depois de destruir e recriar a pilha na mesma porta a primeira tentativa pode cair numa conexao morta.
async function get(url, opts) { for (let i = 0; ; i++) { try { return await fetch(url, opts); } catch (e) { if (i >= 2) throw e; await new Promise((r) => setTimeout(r, 300)); } } }
const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', pdf: 'application/pdf' };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

(async () => {
  const pw = envValue('POSTGRES_PASSWORD');
  const env = { SOURCE_PGPASSWORD: pw, TARGET_PGPASSWORD: pw };

  if (!has('skip-up')) {
    const suite = opt('suite');
    if (!suite) { console.error('informe --suite <pasta tests da bateria antiga> (ou --skip-up)'); process.exit(2); }
    say('1. simulacao do zero + bateria antiga sem limpeza');
    run('node', [path.join(HERE, 'sim-stack.cjs'), 'down']);
    if (run('node', [path.join(HERE, 'sim-stack.cjs'), 'up']).status !== 0) throw new Error('nao subiu a simulacao');
    const p = run('node', [path.join(HERE, 'populate-source.cjs'), suite]);
    record('bateria antiga rodou inteira contra a simulacao (origem populada)', p.status === 0);
  }

  say('2. a simulacao vira uma origem com cara de Supabase');
  // capture:true e obrigatorio: sem ele o stdio e herdado e o "input" e ignorado (o arquivo sai com 0 bytes)
  const mk = (rel, bytes) => run('docker', ['exec', '-i', 'tramo-sim-api', 'sh', '-c', `mkdir -p "$(dirname '/data/files/${rel}')" && cat > '/data/files/${rel}'`], { input: bytes, capture: true });
  run('docker', ['exec', 'tramo-sim-api', 'sh', '-c', 'rm -rf /data/files/avatars/rehearsal /data/files/logos/rehearsal /data/files/project-files/rehearsal'], { capture: true }); // idempotente
  mk('avatars/rehearsal/ana-avatar.png', PNG);
  mk('logos/rehearsal/logo-escritorio.png', PNG);
  // de PROPOSITO com nome que a API nao entrega (espaco, acento, #): exercita o download com caracteres especiais e a deteccao
  mk('project-files/rehearsal/relatório final #1.pdf', Buffer.from('%PDF-1.4\n% ensaio\n'));
  const listing = run('docker', ['exec', 'tramo-sim-api', 'sh', '-c', "cd /data/files && find . -type f -printf '%P\\t%s\\n'"], { capture: true }).stdout
    .split('\n').filter(Boolean).map((l) => { const [rel, size] = l.split('\t'); const i = rel.indexOf('/'); return { bucket: rel.slice(0, i), name: rel.slice(i + 1), size: Number(size) }; });
  const buckets = [...new Set(listing.map((f) => f.bucket))];
  let sql = 'DROP SCHEMA IF EXISTS storage CASCADE; CREATE SCHEMA storage;\n' +
    'CREATE TABLE storage.buckets (id text PRIMARY KEY, public boolean, file_size_limit bigint, allowed_mime_types text[]);\n' +
    'CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(), metadata jsonb);\n';
  for (const b of buckets) sql += `INSERT INTO storage.buckets (id, public) VALUES (${lit(b)}, ${b === 'avatars' || b === 'logos'});\n`;
  for (const f of listing) {
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    sql += `INSERT INTO storage.objects (bucket_id, name, metadata) VALUES (${lit(f.bucket)}, ${lit(f.name)}, ${lit(JSON.stringify({ size: f.size, mimetype: MIME[ext] || 'application/octet-stream', eTag: 'x' }))}::jsonb);\n`;
  }
  sql += `INSERT INTO storage.objects (bucket_id, name, metadata) VALUES ('project-files', 'rehearsal/.emptyFolderPlaceholder', '{"size":0}'::jsonb);\n`;
  // URLs publicas do Supabase em avatar e logos (o dado real tem 14 de 18 avatares e os 2 logos assim)
  sql += `UPDATE public.profiles SET avatar_url = 'https://abcdefghij.supabase.co/storage/v1/object/public/avatars/rehearsal/ana-avatar.png' WHERE id = (SELECT id FROM public.profiles WHERE office_id IS NOT NULL ORDER BY id LIMIT 1);\n`;
  sql += `UPDATE public.offices SET logo_url = 'https://abcdefghij.supabase.co/storage/v1/object/public/logos/rehearsal/logo-escritorio.png' WHERE id = (SELECT id FROM public.offices ORDER BY id LIMIT 1);\n`;
  sql += `UPDATE public.profiles SET office_logo_url = 'https://abcdefghij.supabase.co/storage/v1/object/public/logos/rehearsal/logo-escritorio.png?t=123' WHERE id = (SELECT id FROM public.profiles WHERE office_id IS NOT NULL ORDER BY id LIMIT 1);\n`;
  simSql(sql);
  fs.rmSync(STAGE, { recursive: true, force: true }); fs.mkdirSync(STAGE, { recursive: true });
  if (run('docker', ['cp', 'tramo-sim-api:/data/files/.', STAGE]).status !== 0) throw new Error('docker cp falhou');
  // Porta fora das faixas que o Windows reserva (54321 cai numa: EACCES). Se o servidor nao subir, o ensaio para aqui.
  const mock = spawn('node', [path.join(HERE, 'mock-storage.cjs'), '--root', STAGE, '--port', String(MOCK_PORT), '--key', KEY], { stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((resolve, reject) => {
    let err = '';
    mock.stderr.on('data', (d) => { err += d; });
    mock.stdout.on('data', (d) => { if (String(d).includes('mock-storage em')) resolve(); });
    mock.on('exit', () => reject(new Error('mock-storage nao subiu: ' + err.split('\n').find((l) => /Error/.test(l)))));
    setTimeout(() => reject(new Error('mock-storage nao respondeu em 10 s')), 10000);
  });
  console.log(`${listing.length} arquivos no "Storage" simulado, em ${buckets.length} baldes.`);

  // um usuario cujo login funciona HOJE (antes da carga): depois da carga ele tem de continuar entrando com o hash migrado
  let loginEmail = '';
  const owners = simSql(`SELECT u.email FROM auth.users u JOIN public.profiles p ON p.id = u.id WHERE p.role = 'owner' AND coalesce(p.is_active, true) ORDER BY u.created_at LIMIT 8`).split('\n').filter(Boolean);
  for (const e of owners) {
    const r = await fetch(API + '/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: e, password: PASS }) });
    if (r.status === 200) { loginEmail = e; break; }
  }
  console.log(loginEmail ? 'usuario de prova de login: ' + loginEmail : 'AVISO: nenhum owner entra com a senha padrao da bateria; o login com hash migrado nao sera provado');

  try {
    say('3. extract + files-fetch (origem)');
    fs.rmSync(OUT, { recursive: true, force: true });
    const common = ['--out', OUT];
    let r = run('node', [MIGRATE, 'extract', '--host', 'postgres', '--user', 'tramo', '--db', 'tramo', '--no-ssl', '--network', NET, ...common], { env });
    record('extract', r.status === 0);
    if (r.status !== 0) throw new Error('extract falhou');
    r = run('node', [MIGRATE, 'files-fetch', '--supabase-url', 'http://127.0.0.1:' + MOCK_PORT, ...common], { env: { ...env, SUPABASE_SERVICE_KEY: KEY } });
    record('files-fetch (todos os arquivos, tamanho conferido)', r.status === 0);
    const objs = fs.readFileSync(path.join(OUT, 'storage_objects.csv'), 'utf8').split('\n').filter(Boolean).length - 1;
    record('.emptyFolderPlaceholder ficou fora da lista de arquivos', objs === listing.length, `${objs} na lista, ${listing.length} arquivos reais`);

    say('4. destroi os volumes e sobe de novo (banco vazio, como na VPS)');
    run('node', [path.join(HERE, 'sim-stack.cjs'), 'down']);
    if (run('node', [path.join(HERE, 'sim-stack.cjs'), 'up']).status !== 0) throw new Error('nao subiu a simulacao limpa');

    say('5. load + files-load + rewrite-urls + verify (destino)');
    const tgt = ['--target-network', NET, '--target-host', 'postgres', ...common];
    r = run('node', [MIGRATE, 'load', ...tgt], { env });
    record('load numa transacao so', r.status === 0);
    if (r.status !== 0) throw new Error('load falhou');
    r = run('node', [MIGRATE, 'files-load', '--volume', VOLUME, ...common], { env });
    record('files-load', r.status === 0);
    r = run('node', [MIGRATE, 'rewrite-urls', '--public-url', API, ...tgt], { env });
    record('rewrite-urls', r.status === 0);
    const vArgs = [MIGRATE, 'verify', '--volume', VOLUME, '--api-url', API, ...(loginEmail ? ['--login-email', loginEmail] : []), ...tgt];
    const vEnv = { env: { ...env, VERIFY_LOGIN_PASSWORD: PASS }, capture: true };
    r = run('node', [...vArgs, '--accept-unsafe-names'], vEnv);
    process.stdout.write(r.stdout); process.stderr.write(r.stderr);
    record('verify: tabelas, escritorios, financeiro, usuarios, FKs, arquivos, API e login com hash migrado', r.status === 0);
    record('verify AVISA do objeto com nome que a API nao entrega (aceito de proposito)', /AVISO .*accept-unsafe-names.*NAO entrega/s.test(r.stdout));
    r = run('node', vArgs, vEnv);
    record('verify REPROVA esse mesmo objeto quando o nome inseguro nao e aceito', r.status !== 0 && /NAO entrega/.test(r.stdout));
    const unserv = JSON.parse(fs.readFileSync(path.join(OUT, '_manifest.json'), 'utf8')).unserviceable_objects;
    record('extract ja listou o objeto com nome inseguro (aviso antes do corte)', unserv.length === 1 && /relat/.test(unserv[0]), JSON.stringify(unserv));

    say('6. provas do que o ensaio quer garantir');
    const avatar = simSql(`SELECT avatar_url FROM public.profiles WHERE avatar_url LIKE '%files/public%' LIMIT 1`);
    record('avatar reescrito para o endereco publico da API', avatar === `${API}/api/v1/files/public?b=avatars&p=rehearsal%2Fana-avatar.png`, avatar);
    const got = await get(avatar);
    const body = Buffer.from(await got.arrayBuffer());
    record('a API entrega o avatar migrado (arquivo no volume, dono certo, URL certa)', got.status === 200 && body.equals(PNG), 'HTTP ' + got.status);
    const logoUrl = simSql(`SELECT office_logo_url FROM public.profiles WHERE office_logo_url LIKE '%files/public%' LIMIT 1`);
    record('URL com ?t= (cache) tambem foi reescrita', logoUrl === `${API}/api/v1/files/public?b=logos&p=rehearsal%2Flogo-escritorio.png`, logoUrl);
    const extra = Number(simSql(`SELECT count(*) FROM public.offices`)) - Number(JSON.parse(fs.readFileSync(path.join(OUT, 'metrics_source.json'), 'utf8')).tables.offices.rows);
    record('a carga nao criou escritorio extra (gatilho de cadastro ficou desligado)', extra === 0, 'diferenca ' + extra);

    r = run('node', [MIGRATE, 'load', ...tgt], { env, capture: true });
    record('segunda carga em banco NAO vazio e recusada', r.status !== 0 && /NAO esta vazio/.test(r.stderr + r.stdout));
    simSql(`UPDATE public.clients SET updated_at = updated_at + interval '1 second' WHERE id = (SELECT id FROM public.clients ORDER BY id LIMIT 1)`);
    r = run('node', [MIGRATE, 'verify', '--volume', VOLUME, '--accept-unsafe-names', ...tgt], { env, capture: true });
    record('verify PEGA uma adulteracao de 1 segundo numa linha', r.status !== 0 && /CONTEUDO difere/.test(r.stdout + r.stderr));
  } finally {
    mock.kill();
  }

  const bad = results.filter((x) => !x.ok);
  console.log('\n' + '='.repeat(60) + `\n${results.length - bad.length} de ${results.length} provas passaram.`);
  bad.forEach((x) => console.log('  FALHOU: ' + x.name));
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error('\nERRO NO ENSAIO: ' + (e && e.stack || e)); process.exit(1); });
