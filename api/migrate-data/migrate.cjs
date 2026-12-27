#!/usr/bin/env node
'use strict';
/*
 * Migracao de DADOS do Supabase para o Postgres do Tramo (Fase 4). Ver README.md desta pasta.
 *
 *   extract       ORIGEM (somente leitura): pg_dump dos dados de public, usuarios, lista de arquivos, metricas de conferencia
 *   files-fetch   baixa os arquivos do Storage do Supabase (precisa da service key) para out/files
 *   load          DESTINO: carrega usuarios e dados numa transacao so, com os gatilhos desligados
 *   files-load    copia out/files para o volume de arquivos da API (dono uid 10001)
 *   rewrite-urls  reescreve as URLs publicas do Supabase (avatar e logos) para o endereco publico da API
 *   verify        compara origem x destino (contagem e checksum por tabela, financeiro, usuarios), integridade e arquivos
 *   seed-categories  DEPOIS do verify: categorias padrao nos escritorios que nunca abriram a tela de Categorias (migration 010)
 *
 * psql e pg_dump rodam em container (postgres:17-alpine): nada e instalado no Windows. As senhas vem do ambiente
 * (SOURCE_PGPASSWORD, TARGET_PGPASSWORD) ou de um prompt sem eco; nunca vao para a linha de comando nem para disco.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const ROOT = __dirname;
const SQL_DIR = path.join(ROOT, 'sql');
const IMAGE = process.env.PG_IMAGE || 'postgres:17-alpine';
const API_UID = '10001'; // usuario da imagem da API (tramo-api/docker/Dockerfile)

// Tabelas de public que NAO migram (decisao do Pedro, 27-28/10/2026: sobras antigas e auxiliar de teste).
const DEFAULT_EXCLUDED = ['categorias_projetos', 'backup_templates_json', 'extracao_matriz', '_seed_traco_vivo'];

// ---------------------------------------------------------------------------------------------------------------------
// utilidades
// ---------------------------------------------------------------------------------------------------------------------
function parseArgs(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const nxt = argv[i + 1];
      if (nxt === undefined || nxt.startsWith('--')) o[k] = true;
      else { o[k] = nxt; i++; }
    } else o._.push(a);
  }
  return o;
}
const log = (m) => console.log(m);
const step = (m) => console.log('\n== ' + m);
function die(m) { console.error('\nERRO: ' + m); process.exit(1); }
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function askHidden(question) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    if (!stdin.isTTY) { stdin.setEncoding('utf8'); stdin.once('data', (d) => resolve(String(d).split(/\r?\n/)[0])); return; }
    stdin.setRawMode(true); stdin.resume(); stdin.setEncoding('utf8');
    let pw = '';
    const onData = (chunk) => {
      for (const c of String(chunk)) {
        if (c === '\r' || c === '\n' || c === '\u0004') { stdin.setRawMode(false); stdin.pause(); stdin.removeListener('data', onData); process.stdout.write('\n'); return resolve(pw); }
        if (c === '\u0003') process.exit(130);
        if (c === '\u007f' || c === '\b') pw = pw.slice(0, -1); else pw += c;
      }
    };
    stdin.on('data', onData);
  });
}

function parseCsv(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(f); f = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); f = ''; rows.push(row); row = []; }
    else f += ch;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows;
}
function readCsvObjects(file) {
  const rows = parseCsv(fs.readFileSync(file, 'utf8'));
  const head = rows.shift() || [];
  return rows.filter((r) => r.length > 1 || r[0] !== '').map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

function excludedTables(a) {
  let list = DEFAULT_EXCLUDED.slice();
  if (typeof a.include === 'string') { const inc = a.include.split(','); list = list.filter((t) => !inc.includes(t)); }
  if (typeof a.exclude === 'string') list = list.concat(a.exclude.split(','));
  return [...new Set(list)];
}
// Tabelas que nascem das migrations novas da API e nao existem no Supabase
const DEST_ONLY = ['plan_catalog'];
const sqlList = (arr) => arr.map((t) => "'" + t.replace(/'/g, "''") + "'").join(',');

// Espelha FindBucket + IsSafePath de tramo-api/TramoStorageU.pas: a API so entrega objeto dos 5 baldes, com segmentos de
// [A-Za-z0-9._-] (nada de espaco, acento, #, %), sem "." nem "..", ate 200 por segmento e 400 no total. Um objeto do Supabase
// fora disso migra mas NUNCA e entregue: precisa ser renomeado (objeto e a coluna que o referencia) antes do corte.
const API_BUCKETS = ['project-files', 'avatars', 'lancamento-anexos', 'logos', 'construction_media'];
function apiServesName(bucket, name) {
  if (!API_BUCKETS.includes(bucket) || !name || name.length > 400) return false;
  return name.split('/').every((s) => s !== '' && s !== '.' && s !== '..' && s.length <= 200 && /^[A-Za-z0-9._-]+$/.test(s));
}
function unserviceableReport(names) {
  const lines = [`${names.length} objeto(s) do Storage com nome que a API nova NAO entrega (ela so aceita A-Z a-z 0-9 . _ - e /):`];
  names.slice(0, 20).forEach((n) => lines.push('  ' + n));
  if (names.length > 20) lines.push(`  ... e mais ${names.length - 20}`);
  lines.push('Renomeie o objeto E o valor da coluna que o referencia, ou libere mais caracteres em IsSafePath (TramoStorageU.pas).');
  return lines.join('\n');
}

function outDir(a) {
  const d = path.resolve(typeof a.out === 'string' ? a.out : path.join(ROOT, 'out'));
  fs.mkdirSync(d, { recursive: true });
  return d;
}

// ---------------------------------------------------------------------------------------------------------------------
// conexoes e docker
// ---------------------------------------------------------------------------------------------------------------------
async function sourceConn(a) {
  if (!a.host || !a.user) die('origem: informe --host e --user (Supabase: Project Settings > Database > Session pooler).');
  let password = process.env.SOURCE_PGPASSWORD;
  if (!password) password = await askHidden('Senha do banco de ORIGEM (nao sera exibida): ');
  return {
    host: a.host, port: String(a.port || 5432), user: a.user, db: typeof a.db === 'string' ? a.db : 'postgres',
    ssl: a['no-ssl'] ? 'disable' : 'require', network: typeof a.network === 'string' ? a.network : '', password, readOnly: true,
  };
}

function envFileValue(file, key) {
  if (!fs.existsSync(file)) return '';
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (m && m[1] === key) return m[2].trim().replace(/^["']|["']$/g, '');
  }
  return '';
}

async function targetConn(a) {
  const envFile = path.resolve(typeof a['env-file'] === 'string' ? a['env-file'] : path.join(ROOT, '..', 'tramo-api', '.env'));
  let password = process.env.TARGET_PGPASSWORD || envFileValue(envFile, 'POSTGRES_PASSWORD');
  if (!password) password = await askHidden('Senha do banco de DESTINO (nao sera exibida): ');
  return {
    host: typeof a['target-host'] === 'string' ? a['target-host'] : 'postgres',
    port: String(a['target-port'] || 5432),
    user: typeof a['target-user'] === 'string' ? a['target-user'] : (envFileValue(envFile, 'POSTGRES_USER') || 'tramo'),
    db: typeof a['target-db'] === 'string' ? a['target-db'] : (envFileValue(envFile, 'POSTGRES_DB') || 'tramo'),
    ssl: 'disable', network: typeof a['target-network'] === 'string' ? a['target-network'] : 'tramo-api_default', password, readOnly: false,
  };
}

/** Roda um comando dentro de um container postgres:17-alpine ligado ao banco `c`. mounts = [[host, container, 'ro'?], ...] */
function inContainer(c, cmd, { mounts = [], input, capture = true } = {}) {
  const args = ['run', '--rm', '-i', '-e', 'PGPASSWORD', '-e', 'PGHOST=' + c.host, '-e', 'PGPORT=' + c.port, '-e', 'PGUSER=' + c.user,
    '-e', 'PGDATABASE=' + c.db, '-e', 'PGSSLMODE=' + c.ssl, '-e', 'PGCONNECT_TIMEOUT=20', '-e', 'PGAPPNAME=tramo-migrate'];
  // Somente leitura da ORIGEM nao vai por PGOPTIONS (o pooler do Supabase pode recusar parametro de inicializacao): cada SQL de
  // extracao liga "default_transaction_read_only" dentro da sessao, e o pg_dump so le.
  if (c.network) args.push('--network', c.network);
  for (const [h, ct, mode] of mounts) args.push('-v', h + ':' + ct + (mode ? ':' + mode : ''));
  args.push(IMAGE, ...cmd);
  const r = spawnSync('docker', args, { env: { ...process.env, PGPASSWORD: c.password }, input, encoding: 'utf8', maxBuffer: 1 << 30, stdio: capture ? ['pipe', 'pipe', 'pipe'] : ['pipe', 'inherit', 'inherit'] });
  return { status: r.status === null ? 1 : r.status, stdout: r.stdout || '', stderr: r.stderr || '' };
}
const psqlBase = ['psql', '-X', '-q', '-v', 'ON_ERROR_STOP=1'];

function psqlFile(c, sqlFile, mounts, extra = [], opts = {}) {
  const r = inContainer(c, [...psqlBase, ...extra, '-f', sqlFile], { mounts, ...opts });
  return r;
}
function mustOk(r, what) {
  if (r.status !== 0) die(what + ' falhou (codigo ' + r.status + '):\n' + (r.stderr || r.stdout).trim().split('\n').slice(-12).join('\n'));
  return r;
}

function metrics(c, excluded, outMount, ignore = {}) {
  const r = mustOk(psqlFile(c, '/sql/metrics.sql', [[SQL_DIR, '/sql', 'ro'], outMount],
    ['-At', '-v', 'excluded=' + sqlList(excluded), '-v', 'ignore=' + JSON.stringify(ignore)]), 'metricas');
  const line = r.stdout.trim().split('\n').filter(Boolean).pop();
  JSON.parse(line); // falha cedo se nao for JSON
  return line;
}
function invariants(c, outMount) {
  const r = mustOk(psqlFile(c, '/sql/invariants.sql', [[SQL_DIR, '/sql', 'ro'], outMount], ['-At']), 'invariantes');
  const line = r.stdout.trim().split('\n').filter(Boolean).pop();
  JSON.parse(line);
  return line;
}

// ---------------------------------------------------------------------------------------------------------------------
// extract
// ---------------------------------------------------------------------------------------------------------------------
async function cmdExtract(a) {
  const c = await sourceConn(a);
  const out = outDir(a);
  const outMount = [out, '/out'];
  const excluded = excludedTables(a);
  for (const f of ['public_data.sql', 'auth_users.csv', 'storage_objects.csv', 'storage_buckets.csv', 'metrics_source.json', 'invariants_source.json', '_manifest.json']) {
    fs.rmSync(path.join(out, f), { force: true });
  }

  step('1/5 metricas da origem (antes)');
  const m1 = metrics(c, excluded, outMount);

  step('2/5 pg_dump dos dados de public (somente leitura)');
  const dumpArgs = ['pg_dump', '--data-only', '--schema=public', '--no-owner', '--no-privileges', '--no-comments', '-T', 'public._schema_migrations'];
  for (const t of excluded) dumpArgs.push('-T', 'public.' + t);
  dumpArgs.push('-f', '/out/public_data.sql');
  mustOk(inContainer(c, dumpArgs, { mounts: [outMount] }), 'pg_dump');

  step('3/5 usuarios (auth.users) e lista de arquivos (storage.objects)');
  const r3 = mustOk(psqlFile(c, '/sql/extract-copy.sql', [[SQL_DIR, '/sql', 'ro'], outMount]), 'extracao de usuarios e arquivos');
  if (r3.stderr.trim()) log(r3.stderr.trim());
  const storageFile = path.join(out, 'storage_objects.csv');
  const unserviceable = fs.existsSync(storageFile)
    ? readCsvObjects(storageFile).filter((o) => !apiServesName(o.bucket_id, o.name)).map((o) => o.bucket_id + '/' + o.name) : [];
  if (unserviceable.length) log('\nAVISO: ' + unserviceableReport(unserviceable));

  step('4/5 integridade da origem e metricas (depois)');
  const inv = invariants(c, outMount);
  const m2 = metrics(c, excluded, outMount);
  if (m1 !== m2) {
    if (!a['allow-changes']) die('o banco de origem MUDOU durante a extracao (alguem gravou). Congele as escritas e rode de novo. (--allow-changes ignora, so para ensaio.)');
    log('AVISO: o banco de origem mudou durante a extracao (--allow-changes).');
  }
  fs.writeFileSync(path.join(out, 'metrics_source.json'), m2 + '\n');
  fs.writeFileSync(path.join(out, 'invariants_source.json'), inv + '\n');

  step('5/5 manifesto');
  const files = {};
  for (const f of ['public_data.sql', 'auth_users.csv', 'storage_objects.csv', 'storage_buckets.csv', 'metrics_source.json', 'invariants_source.json']) {
    const p = path.join(out, f);
    if (fs.existsSync(p)) files[f] = { bytes: fs.statSync(p).size, sha256: sha256(fs.readFileSync(p)) };
  }
  const mj = JSON.parse(m2);
  const manifest = {
    extracted_at: new Date().toISOString(), source: { host: c.host, port: c.port, db: c.db, user: c.user },
    excluded_tables: excluded, consistent_snapshot: m1 === m2, unserviceable_objects: unserviceable, files,
    tables: Object.keys(mj.tables).length, rows: Object.values(mj.tables).reduce((s, t) => s + t.rows, 0), users: mj.auth_users.rows,
    storage_objects: fs.existsSync(path.join(out, 'storage_objects.csv')) ? readCsvObjects(path.join(out, 'storage_objects.csv')).length : null,
  };
  fs.writeFileSync(path.join(out, '_manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  log(`${manifest.tables} tabelas, ${manifest.rows} linhas, ${manifest.users} usuarios, ${manifest.storage_objects === null ? 'sem' : manifest.storage_objects} arquivos no Storage.`);
  log('Saida em ' + out + ' (CONTEM DADOS REAIS E HASHES DE SENHA: nao versione, nao envie).');
}

// ---------------------------------------------------------------------------------------------------------------------
// files-fetch
// ---------------------------------------------------------------------------------------------------------------------
async function cmdFilesFetch(a) {
  const base = String(a['supabase-url'] || process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!base) die('informe --supabase-url (https://<ref>.supabase.co) ou SUPABASE_URL.');
  if (!key) die('defina SUPABASE_SERVICE_KEY no ambiente (service_role do projeto: Project Settings > API). Ela nao vai para a linha de comando.');
  const out = outDir(a);
  const listFile = path.join(out, 'storage_objects.csv');
  if (!fs.existsSync(listFile)) die('nao existe ' + listFile + ': rode "extract" antes.');
  const objs = readCsvObjects(listFile);
  const root = path.join(out, 'files');
  fs.mkdirSync(root, { recursive: true });
  const prev = fs.existsSync(path.join(out, 'files_manifest.json')) ? JSON.parse(fs.readFileSync(path.join(out, 'files_manifest.json'), 'utf8')).files : [];
  const done = new Map(prev.map((f) => [f.bucket + '\u0000' + f.name, f]));

  const result = []; const errors = [];
  let idx = 0, bytes = 0;
  async function one(o) {
    const id = o.bucket_id + '\u0000' + o.name;
    const segs = o.name.split('/');
    if (segs.some((s) => s === '..' || s === '.' || s === '') || o.bucket_id.includes('/') || o.bucket_id === '..') { errors.push({ bucket: o.bucket_id, name: o.name, error: 'nome inseguro (. / .. / segmento vazio)' }); return; }
    const dest = path.join(root, o.bucket_id, ...segs);
    const want = o.size === '' || o.size === undefined ? null : Number(o.size);
    const old = done.get(id);
    if (old && fs.existsSync(dest) && fs.statSync(dest).size === old.size && sha256(fs.readFileSync(dest)) === old.sha256) { result.push(old); bytes += old.size; return; }
    const url = `${base}/storage/v1/object/${encodeURIComponent(o.bucket_id)}/${segs.map(encodeURIComponent).join('/')}`;
    let lastErr = '';
    for (let t = 1; t <= 3; t++) {
      try {
        const res = await fetch(url, { headers: { Authorization: 'Bearer ' + key, apikey: key } });
        if (!res.ok) { lastErr = 'HTTP ' + res.status; if (res.status < 500) break; continue; }
        const buf = Buffer.from(await res.arrayBuffer());
        if (want !== null && buf.length !== want) { lastErr = `tamanho ${buf.length} != ${want} esperado`; continue; }
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, buf);
        result.push({ bucket: o.bucket_id, name: o.name, size: buf.length, sha256: sha256(buf) });
        bytes += buf.length;
        return;
      } catch (e) { lastErr = String(e && e.message || e); }
    }
    errors.push({ bucket: o.bucket_id, name: o.name, error: lastErr });
  }
  await Promise.all(Array.from({ length: 4 }, async () => { while (idx < objs.length) await one(objs[idx++]); }));
  result.sort((x, y) => (x.bucket + '/' + x.name).localeCompare(y.bucket + '/' + y.name));
  fs.writeFileSync(path.join(out, 'files_manifest.json'), JSON.stringify({ fetched_at: new Date().toISOString(), count: result.length, bytes, files: result, errors }, null, 2) + '\n');
  log(`${result.length} de ${objs.length} arquivos, ${(bytes / 1048576).toFixed(1)} MiB, ${errors.length} erro(s).`);
  for (const e of errors.slice(0, 20)) log(`  ERRO ${e.bucket}/${e.name}: ${e.error}`);
  // exitCode (e nao process.exit): com fetch ainda fechando, process.exit derruba o Node no Windows (assert do libuv)
  if (errors.length) process.exitCode = 1;
}

// ---------------------------------------------------------------------------------------------------------------------
// load
// ---------------------------------------------------------------------------------------------------------------------
async function cmdLoad(a) {
  const c = await targetConn(a);
  const out = outDir(a);
  for (const f of ['public_data.sql', 'auth_users.csv', 'metrics_source.json']) if (!fs.existsSync(path.join(out, f))) die('falta ' + path.join(out, f) + ': rode "extract" antes.');
  const mounts = [[SQL_DIR, '/sql', 'ro'], [out, '/out', 'ro']];
  const excluded = JSON.parse(fs.readFileSync(path.join(out, '_manifest.json'), 'utf8')).excluded_tables;

  step('1/4 destino: precisa estar vazio');
  const rows = Number(mustOk(psqlFile(c, '/sql/count-rows.sql', mounts, ['-At']), 'contagem do destino').stdout.trim());
  log(`destino ${c.host}/${c.db}: ${rows} linha(s) em public + auth.`);
  if (rows > 0) {
    if (!a.wipe) die(`o destino NAO esta vazio (${rows} linhas). Use um volume novo, ou --wipe para esvaziar (apaga TUDO em public e auth).`);
    log('--wipe: esvaziando o destino...');
    mustOk(psqlFile(c, '/sql/wipe.sql', mounts), 'wipe');
  }

  step('2/4 carga numa transacao so (gatilhos desligados)');
  const t0 = Date.now();
  const r = psqlFile(c, '/sql/load.sql', mounts, ['--single-transaction']);
  mustOk(r, 'carga');
  log(`ok em ${((Date.now() - t0) / 1000).toFixed(1)} s.`);

  step('3/4 ANALYZE');
  mustOk(inContainer(c, [...psqlBase, '-c', 'ANALYZE'], { mounts }), 'analyze');

  step('4/4 metricas do destino');
  const m = metrics(c, excluded, [out, '/out']);
  fs.writeFileSync(path.join(out, 'metrics_target.json'), m + '\n');
  log('Proximo passo: verify (e files-load / rewrite-urls, se houver arquivos).');
}

// ---------------------------------------------------------------------------------------------------------------------
// files-load
// ---------------------------------------------------------------------------------------------------------------------
function cmdFilesLoad(a) {
  const out = outDir(a);
  const src = path.join(out, 'files');
  if (!fs.existsSync(src) || !fs.readdirSync(src).length) { log('nao ha ' + src + ' (nada a copiar).'); return; }
  const volume = typeof a.volume === 'string' ? a.volume : 'tramo-api_tramo_api_files';
  const r = spawnSync('docker', ['run', '--rm', '-v', volume + ':/data/files', '-v', src + ':/src:ro', IMAGE, 'sh', '-c',
    `cp -a /src/. /data/files/ && chown -R ${API_UID}:${API_UID} /data/files && find /data/files -type f | wc -l`], { encoding: 'utf8' });
  if (r.status !== 0) die('copia para o volume ' + volume + ' falhou:\n' + (r.stderr || '').trim());
  log(`copiado para o volume ${volume}; ${r.stdout.trim()} arquivo(s) la agora; dono ${API_UID}.`);
}

// ---------------------------------------------------------------------------------------------------------------------
// rewrite-urls
// ---------------------------------------------------------------------------------------------------------------------
const PUBLIC_URL_COLUMNS = [['profiles', 'avatar_url', 'avatars'], ['offices', 'logo_url', 'logos'], ['profiles', 'office_logo_url', 'logos']];
const SUPA_URL_RE = /\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/(.+?)(?:\?.*)?$/;
const sqlStr = (s) => "'" + String(s).replace(/'/g, "''") + "'";

async function cmdRewriteUrls(a) {
  const base = typeof a['public-url'] === 'string' ? a['public-url'].replace(/\/+$/, '') : '';
  if (!base) die('informe --public-url (o endereco publico da API, ex.: https://api.tramo.com.br; o mesmo de tramo.public_url).');
  const c = await targetConn(a);
  const out = outDir(a);
  const manifestFile = path.join(out, 'files_manifest.json');
  const known = fs.existsSync(manifestFile) ? new Set(JSON.parse(fs.readFileSync(manifestFile, 'utf8')).files.map((f) => f.bucket + '/' + f.name)) : null;

  const stmts = []; const summary = [];
  for (const [table, col, bucket] of PUBLIC_URL_COLUMNS) {
    const r = mustOk(inContainer(c, [...psqlBase, '-At', '-F', '\t', '-c', `select id, ${col} from public.${table} where ${col} like '%/storage/v1/object/%'`]), 'ler ' + table + '.' + col);
    let changed = 0, skipped = 0, missing = 0;
    for (const line of r.stdout.split('\n').filter(Boolean)) {
      const [id, old] = line.split('\t');
      const m = SUPA_URL_RE.exec(old);
      if (!m || m[1] !== bucket) { skipped++; log(`  ignorado ${table}.${col} ${id}: nao e um objeto do bucket ${bucket}`); continue; }
      const p = decodeURIComponent(m[2]);
      if (!apiServesName(bucket, p)) log(`  AVISO ${table}.${col} ${id}: ${bucket}/${p} tem nome que a API nao entrega (so A-Z a-z 0-9 . _ -)`);
      if (known && !known.has(bucket + '/' + p)) { missing++; log(`  AVISO ${table}.${col} ${id}: ${bucket}/${p} nao esta no manifesto de arquivos`); }
      const novo = `${base}/api/v1/files/public?b=${encodeURIComponent(bucket)}&p=${encodeURIComponent(p)}`;
      stmts.push(`UPDATE public.${table} SET ${col} = ${sqlStr(novo)} WHERE id = ${sqlStr(id)} AND ${col} = ${sqlStr(old)};`);
      changed++;
    }
    summary.push(`${table}.${col}: ${changed} reescrita(s), ${skipped} ignorada(s)${missing ? ', ' + missing + ' sem arquivo no manifesto' : ''}`);
  }
  if (stmts.length) {
    // replica: nao dispara o gatilho de updated_at nem os de auditoria; o dado so troca de endereco
    const sql = 'BEGIN;\nSET LOCAL session_replication_role = replica;\n' + stmts.join('\n') + '\nCOMMIT;\n';
    mustOk(inContainer(c, [...psqlBase, '-f', '-'], { input: sql }), 'reescrita de URLs');
  }
  summary.forEach((s) => log(s));

  // Colunas de baldes PRIVADOS: a API aceita o caminho puro e tambem a URL antiga, mas NormalizeStoredPath nao decodifica %XX.
  // No censo de 27/10 todas guardavam so caminho puro (0 URLs). Se aparecer URL aqui, o nome com acento/espaco nao acharia o arquivo.
  const PRIVATE = [['project_files', 'file_path'], ['project_items', 'image_url'], ['project_references', 'url'], ['lancamento_anexos', 'arquivo_path'], ['project_construction_notes', "array_to_string(image_urls, ' ')"]];
  for (const [table, expr] of PRIVATE) {
    const r = inContainer(c, [...psqlBase, '-At', '-c', `select count(*) from public.${table} where ${expr} like '%/storage/v1/object/%'`]);
    const n = Number((r.stdout || '0').trim());
    if (r.status === 0 && n > 0) log(`AVISO ${table}: ${n} linha(s) ainda com URL antiga do Supabase (balde privado). Se o nome tiver espaco ou acento, a API nao acha o arquivo: converta para caminho puro.`);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// verify
// ---------------------------------------------------------------------------------------------------------------------
async function cmdVerify(a) {
  const out = outDir(a);
  const need = ['metrics_source.json', '_manifest.json'];
  for (const f of need) if (!fs.existsSync(path.join(out, f))) die('falta ' + path.join(out, f) + ': rode "extract" antes.');
  const c = await targetConn(a);
  const excluded = JSON.parse(fs.readFileSync(path.join(out, '_manifest.json'), 'utf8')).excluded_tables;
  const src = JSON.parse(fs.readFileSync(path.join(out, 'metrics_source.json'), 'utf8'));
  let tgt = JSON.parse(metrics(c, excluded, [out, '/out']));
  // Coluna que so o destino tem (migration nova da API) nao existe na origem: sai do checksum, senao a linha nunca confere.
  const extra = {};
  for (const [t, cols] of Object.entries(tgt.columns || {})) {
    const origem = (src.columns || {})[t];
    const novas = origem ? cols.filter((k) => !origem.includes(k)) : [];
    if (novas.length) extra[t] = novas;
  }
  if (Object.keys(extra).length) tgt = JSON.parse(metrics(c, excluded, [out, '/out'], extra));
  fs.writeFileSync(path.join(out, 'metrics_target.json'), JSON.stringify(tgt) + '\n');

  const failures = []; const lines = [];
  const fail = (m) => { failures.push(m); lines.push('FALHA  ' + m); };
  const ok = (m) => lines.push('OK     ' + m);

  step('1/5 tabelas: linhas e checksum do conteudo');
  const names = [...new Set([...Object.keys(src.tables), ...Object.keys(tgt.tables)])].sort();
  let same = 0;
  for (const t of names) {
    const s = src.tables[t], d = tgt.tables[t];
    if (!s && DEST_ONLY.includes(t)) lines.push(`AVISO  ${t}: tabela nova do destino (nao vem da origem)`);
    else if (!s) fail(`${t}: so existe no destino`);
    else if (!d) fail(`${t}: nao chegou ao destino (${s.rows} linhas na origem)`);
    else if (s.rows !== d.rows) fail(`${t}: ${s.rows} linhas na origem, ${d.rows} no destino`);
    else if (s.md5 !== d.md5) fail(`${t}: mesmas ${s.rows} linhas, mas o CONTEUDO difere (checksum)`);
    else same++;
  }
  ok(`${same} de ${names.filter((t) => src.tables[t]).length} tabelas da origem identicas (linhas e checksum)`);
  for (const [t, cols] of Object.entries(extra)) lines.push(`AVISO  ${t}: coluna(s) so do destino, fora do checksum: ${cols.join(', ')}`);
  const antigas = (src.legacy || {})['projects.categoria_id'] || 0;
  const restantes = (tgt.legacy || {})['projects.categoria_id'] || 0;
  if (excluded.includes('categorias_projetos')) {
    if (restantes) fail(`projects.categoria_id: ${restantes} projeto(s) no destino ainda apontam para a categoria antiga`);
    else if (antigas) lines.push(`AVISO  projects.categoria_id: ${antigas} projeto(s) tinham a categoria antiga, que nao migra; campo apagado no destino`);
  }

  step('2/5 por escritorio, financeiro e usuarios');
  let offDiff = 0;
  for (const t of Object.keys(src.by_office)) {
    const s = JSON.stringify(src.by_office[t]), d = JSON.stringify(tgt.by_office[t] || {});
    if (s !== d) { offDiff++; fail(`${t}: contagem por escritorio difere`); }
  }
  if (!offDiff) ok(`contagem por escritorio igual em ${Object.keys(src.by_office).length} tabelas`);
  if (JSON.stringify(src.lancamentos_sums) === JSON.stringify(tgt.lancamentos_sums)) ok(`soma de lancamentos por escritorio/mes/tipo/pago igual (${Object.keys(src.lancamentos_sums).length} grupos)`);
  else fail('soma de lancamentos por escritorio/mes/tipo/pago difere');
  const su = src.auth_users, du = tgt.auth_users;
  for (const k of ['rows', 'with_hash', 'confirmed', 'soft_deleted', 'md5']) {
    if (JSON.stringify(su[k]) !== JSON.stringify(du[k])) fail(`auth.users.${k}: origem ${su[k]} x destino ${du[k]}`);
  }
  if (JSON.stringify(su.hash_formats) !== JSON.stringify(du.hash_formats)) fail('formatos de hash de senha diferem');
  else ok(`${du.rows} usuarios, todos com hash (${Object.entries(du.hash_formats).map(([k, v]) => k + ' x' + v).join(', ')}), ${du.confirmed} com e-mail confirmado`);

  // colunas de URL publica (fora do checksum): mesma quantidade preenchida; depois do rewrite-urls nenhuma aponta para o Supabase
  const sUrl = src.url_columns || {}, dUrl = tgt.url_columns || {};
  for (const k of Object.keys(sUrl)) {
    const s = sUrl[k], d = dUrl[k] || {};
    if (s.notnull !== d.notnull) fail(`${k}: ${s.notnull} preenchidas na origem, ${d.notnull} no destino`);
    else if (d.supabase === 0) ok(`${k}: ${d.notnull} preenchidas; nenhuma URL do Supabase restante (${s.supabase} reescrita(s))`);
    else if (d.supabase === s.supabase) lines.push(`AVISO  ${k}: ainda com ${d.supabase} URL(s) do Supabase (rewrite-urls ainda nao rodou?)`);
    else fail(`${k}: ${d.supabase} URL(s) do Supabase no destino contra ${s.supabase} na origem (reescrita parcial)`);
  }

  step('3/5 integridade (todas as chaves estrangeiras, usuarios, escritorios)');
  const inv = JSON.parse(invariants(c, [out, '/out']));
  fs.writeFileSync(path.join(out, 'invariants_target.json'), JSON.stringify(inv) + '\n');
  const invSrcFile = path.join(out, 'invariants_source.json');
  const is = fs.existsSync(invSrcFile) ? JSON.parse(fs.readFileSync(invSrcFile, 'utf8')) : null;
  // Orfa que a ORIGEM ja tinha nao e culpa da migracao: so falha se o destino tem MAIS orfas que a origem na mesma FK.
  const srcOrph = new Map(((is && is.fk_orphans) || []).map((o) => [o.child + '.' + o.fk, o.rows]));
  let newOrph = 0;
  for (const o of inv.fk_orphans) {
    const before = srcOrph.get(o.child + '.' + o.fk) || 0;
    if (o.rows > before) { newOrph++; fail(`FK orfa NOVA: ${o.child}.${o.fk} -> ${o.parent}: ${o.rows} linha(s) no destino, ${before} na origem`); }
    else lines.push(`AVISO  FK orfa que ja existia na origem: ${o.child}.${o.fk} -> ${o.parent}: ${o.rows} linha(s)`);
  }
  if (!newOrph) ok(`${inv.fk_checked} chaves estrangeiras conferidas, nenhuma orfa nova`);
  if (is) {
    for (const k of Object.keys(is)) {
      if (k === 'fk_orphans' || k === 'fk_checked') continue;
      if (JSON.stringify(is[k]) !== JSON.stringify(inv[k])) fail(`invariante ${k}: origem ${JSON.stringify(is[k])} x destino ${JSON.stringify(inv[k])}`);
    }
    ok('invariantes de usuarios/escritorios/plano iguais aos da origem');
  }
  if (inv.users_duplicate_email) fail(inv.users_duplicate_email + ' e-mail(s) duplicado(s) (sem diferenciar maiusculas)');

  step('4/5 arquivos');
  const mf = path.join(out, 'files_manifest.json');
  if (!fs.existsSync(mf)) lines.push('(sem files_manifest.json: arquivos nao conferidos)');
  else {
    const m = JSON.parse(fs.readFileSync(mf, 'utf8'));
    const volume = typeof a.volume === 'string' ? a.volume : 'tramo-api_tramo_api_files';
    const r = spawnSync('docker', ['run', '--rm', '-v', volume + ':/data/files:ro', IMAGE, 'sh', '-c', 'cd /data/files && find . -type f -exec sha256sum {} +'], { encoding: 'utf8', maxBuffer: 1 << 30 });
    if (r.status !== 0) fail('nao consegui ler o volume ' + volume + ': ' + (r.stderr || '').trim());
    else {
      const got = new Map(r.stdout.split('\n').filter(Boolean).map((l) => [l.slice(66).replace(/^\.\//, ''), l.slice(0, 64)]));
      let good = 0;
      for (const f of m.files) {
        const h = got.get(f.bucket + '/' + f.name);
        if (!h) fail(`arquivo ausente no volume: ${f.bucket}/${f.name}`);
        else if (h !== f.sha256) fail(`arquivo corrompido (sha256 difere): ${f.bucket}/${f.name}`);
        else good++;
      }
      if (m.errors && m.errors.length) fail(m.errors.length + ' arquivo(s) nao baixado(s) do Storage');
      ok(`${good} de ${m.files.length} arquivos no volume com o mesmo sha256`);
      const unsafe = m.files.filter((f) => !apiServesName(f.bucket, f.name)).map((f) => f.bucket + '/' + f.name);
      if (unsafe.length) {
        if (a['accept-unsafe-names']) lines.push('AVISO  (--accept-unsafe-names) ' + unserviceableReport(unsafe));
        else fail(unserviceableReport(unsafe));
      }
    }
  }

  step('5/5 a API sobre os dados carregados');
  if (typeof a['api-url'] === 'string') {
    try {
      const h = await fetch(a['api-url'].replace(/\/+$/, '') + '/api/health');
      if (h.status === 200) ok('GET /api/health = 200'); else fail('GET /api/health = ' + h.status);
      const email = a['login-email'], pass = process.env.VERIFY_LOGIN_PASSWORD;
      if (email && pass) {
        const lr = await fetch(a['api-url'].replace(/\/+$/, '') + '/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: pass }) });
        if (lr.status === 200) ok(`login de ${email} com o hash migrado = 200`); else fail(`login de ${email} = ${lr.status}`);
      } else lines.push('(sem --login-email e VERIFY_LOGIN_PASSWORD: login com hash migrado nao testado; teste a mao com uma conta real)');
    } catch (e) { fail('API inacessivel: ' + e.message); }
  } else lines.push('(sem --api-url: API nao consultada)');

  // relatorio por escritorio
  const offices = {};
  for (const t of ['profiles', 'clients', 'projects', 'project_tasks', 'lancamentos', 'briefings']) {
    for (const [o, n] of Object.entries(tgt.by_office[t] || {})) (offices[o] = offices[o] || {})[t] = n;
  }
  const rep = ['# Relatorio de migracao de dados', '', `Gerado em ${new Date().toISOString()}`, '', '## Resultado', '', failures.length ? `**${failures.length} FALHA(S)**` : '**TUDO CONFERE**', '', '```', ...lines, '```', '',
    '## Por escritorio (destino)', '', '| escritorio | perfis | clientes | projetos | tarefas | lancamentos | briefings |', '|---|---|---|---|---|---|---|',
    ...Object.entries(offices).map(([o, v]) => `| ${o} | ${v.profiles || 0} | ${v.clients || 0} | ${v.projects || 0} | ${v.project_tasks || 0} | ${v.lancamentos || 0} | ${v.briefings || 0} |`)];
  fs.writeFileSync(path.join(out, 'report.md'), rep.join('\n') + '\n');

  console.log('\n' + lines.join('\n'));
  console.log('\nRelatorio: ' + path.join(out, 'report.md'));
  if (failures.length) { console.log(`\n${failures.length} FALHA(S).`); process.exitCode = 1; return; }
  console.log('\nTUDO CONFERE.');
}

// ---------------------------------------------------------------------------------------------------------------------
// seed-categories
// A carga roda com os gatilhos desligados e copia as tabelas como estao: o escritorio que nunca abriu Financeiro > Categorias
// chega sem as categorias padrao. Roda depois do verify, porque muda transaction_categories e offices e o checksum deixa de bater.
const SEED_CATEGORIES_SQL = `SELECT count(public.seed_default_categories(f.id, d.owner_id)) FROM public.offices f
  CROSS JOIN LATERAL (SELECT p.id AS owner_id FROM public.profiles p JOIN auth.users u ON u.id = p.id
                      WHERE p.office_id = f.id AND p.role = 'owner' AND p.is_active LIMIT 1) d
  WHERE f.default_categories_seeded_at IS NULL`;

async function cmdSeedCategories(a) {
  const c = await targetConn(a);
  const r = mustOk(inContainer(c, [...psqlBase, '-At', '-c', SEED_CATEGORIES_SQL]), 'semear categorias');
  log(`${r.stdout.trim()} escritorio(s) receberam as categorias padrao.`);
}

// ---------------------------------------------------------------------------------------------------------------------
const COMMANDS = { extract: cmdExtract, 'files-fetch': cmdFilesFetch, load: cmdLoad, 'files-load': cmdFilesLoad, 'rewrite-urls': cmdRewriteUrls, verify: cmdVerify, 'seed-categories': cmdSeedCategories };
const args = parseArgs(process.argv.slice(2));
const cmd = args._[0];
if (!COMMANDS[cmd]) { console.error('uso: node migrate.cjs <' + Object.keys(COMMANDS).join('|') + '> [opcoes]  (ver README.md)'); process.exit(2); }
Promise.resolve(COMMANDS[cmd](args)).catch((e) => { console.error('\nERRO INESPERADO: ' + (e && e.stack || e)); process.exit(1); });
