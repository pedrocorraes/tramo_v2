#!/usr/bin/env node
'use strict';
/*
 * Monta a CARGA de dados para um servidor: converte o que esta em out/ (ver baixar-arquivos.ps1) num banco descartavel
 * (pilha tramo-sim), confere tudo e so entao empacota. Quem grava no servidor e deploy/servidor/carregar-dados.sh.
 *
 *   node montar-carga.cjs --public-url https://api-homolog.exemplo.com.br --dest <pasta> [--out <pasta do extract>]
 *
 * <pasta> recebe dados.sql.gz (so dados de public e auth), arquivos.tar.gz, migrations.txt, contagens.txt,
 * carregar-dados.sh e SHA256SUMS. CONTEM DADOS REAIS E HASHES DE SENHA.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const ROOT = __dirname;
const REPO = path.resolve(ROOT, '..', '..');
const PG = 'tramo-sim-postgres';

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
const out = path.resolve(args.out || path.join(ROOT, 'out'));
const dest = args.dest ? path.resolve(args.dest) : '';
const publicUrl = String(args['public-url'] || '').replace(/\/+$/, '');

function fail(m) { throw new Error(m); }
const say = (m) => console.log(m);

function run(cmd, argv, { env, show = true, input } = {}) {
  const r = spawnSync(cmd, argv, { encoding: 'utf8', maxBuffer: 1 << 30, input, env: { ...process.env, ...env } });
  const text = (r.stdout || '') + (r.stderr || '');
  // DETAIL e CONTEXT do Postgres trazem o conteudo da linha: nunca vao para a tela
  if (show) for (const l of text.split(/\r?\n/)) if (l.trim() && !/DETAIL|CONTEXT/.test(l)) say('  ' + l.slice(0, 200));
  return { ok: r.status === 0, stdout: r.stdout || '', text };
}
const must = (r, what) => (r.ok ? r : fail(what + ' falhou.'));
const sim = (cmd) => run(process.execPath, [path.join(ROOT, 'rehearsal', 'sim-stack.cjs'), cmd], { show: false });
const psql = (sql) => must(run('docker', ['exec', '-i', PG, 'psql', '-U', 'tramo', '-d', 'tramo', '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1'],
  { show: false, input: sql }), 'consulta no banco descartavel').stdout.replace(/\r/g, '');

function main() {
  if (!/^https:\/\/[a-z0-9.-]+$/.test(publicUrl)) fail('informe --public-url https://<endereco da API>.');
  if (!dest) fail('informe --dest <pasta da carga>.');
  for (const f of ['public_data.sql', 'auth_users.csv', '_manifest.json', 'files_manifest.json']) {
    if (!fs.existsSync(path.join(out, f))) fail('os dados do Supabase nao foram baixados neste computador (falta ' + f + '). Rode baixar-arquivos.ps1.');
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(out, '_manifest.json'), 'utf8'));
  say('Dados extraidos do Supabase em ' + manifest.extracted_at + '.');
  const env = fs.readFileSync(path.join(ROOT, '..', 'tramo-api', '.env'), 'utf8');
  const password = (env.match(/^POSTGRES_PASSWORD=(.*)$/m) || [])[1];
  if (!password) fail('POSTGRES_PASSWORD nao esta em api/tramo-api/.env.');
  const migrate = (argv, what) => must(run(process.execPath, [path.join(ROOT, 'migrate.cjs'), ...argv, '--out', out],
    { env: { TARGET_PGPASSWORD: password.trim() } }), what);
  const target = ['--target-network', 'tramo-sim_default', '--target-host', 'postgres'];
  const volume = ['--volume', 'tramo-sim_tramo_api_files'];

  say('== Banco descartavel neste computador (alguns minutos na primeira vez)');
  sim('down');
  try {
    must(sim('up'), 'a subida do ambiente descartavel (o Docker Desktop esta aberto?)');
    say('== Conversao');
    migrate(['load', ...target], 'a carga no banco descartavel');
    migrate(['files-load', ...volume], 'a copia dos arquivos');
    migrate(['rewrite-urls', '--public-url', publicUrl, ...target], 'a troca dos enderecos das imagens');
    say('== Conferencia');
    migrate(['verify', '--api-url', 'http://127.0.0.1:9101', ...target, ...volume], 'a conferencia (nada foi empacotado)');

    say('== Pacote');
    fs.rmSync(dest, { recursive: true, force: true });
    fs.mkdirSync(dest, { recursive: true });
    must(run('docker', ['exec', PG, 'pg_dump', '-U', 'tramo', '-d', 'tramo', '--data-only', '-n', 'public', '-n', 'auth',
      '-T', 'public._schema_migrations', '-T', 'public.plan_catalog', '--no-owner', '--no-privileges', '-f', '/tmp/carga.sql'],
      // os avisos de chave circular nao importam: o servidor grava com gatilhos e chaves desligados
      { show: false }), 'o dump dos dados');
    const sql = path.join(dest, 'dados.sql');
    must(run('docker', ['cp', PG + ':/tmp/carga.sql', sql]), 'a copia do dump');
    fs.writeFileSync(sql + '.gz', zlib.gzipSync(fs.readFileSync(sql)));
    fs.rmSync(sql);
    fs.writeFileSync(path.join(dest, 'migrations.txt'), psql('SELECT to_jsonb(m)::text FROM (SELECT * FROM public._schema_migrations) m;')
      .split('\n').filter(Boolean).map((l) => { const m = JSON.parse(l); return String(m.version ?? m.name ?? m.id); }).sort().join('\n') + '\n');
    const counts = [['escritorios', 'public.offices'], ['usuarios', 'auth.users'], ['perfis', 'public.profiles'], ['projetos', 'public.projects'],
      ['clientes', 'public.clients'], ['tarefas', 'public.project_tasks'], ['lancamentos', 'public.lancamentos']];
    const files = JSON.parse(fs.readFileSync(path.join(out, 'files_manifest.json'), 'utf8')).files.length;
    fs.writeFileSync(path.join(dest, 'contagens.txt'), counts.map(([n, t]) => n + ' ' + psql('SELECT count(*) FROM ' + t + ';').trim()).join('\n') +
      '\narquivos ' + files + '\n');
    must(run('docker', ['run', '--rm', '-v', path.join(out, 'files') + ':/src:ro', '-v', dest + ':/dst', 'alpine:3.20',
      'tar', 'czf', '/dst/arquivos.tar.gz', '-C', '/src', '.']), 'o pacote dos arquivos');
    // o que o servidor confere tabela por tabela depois de gravar
    const doServidor = (f) => fs.readFileSync(path.join(REPO, 'deploy', 'servidor', f), 'utf8').replace(/\r\n/g, '\n');
    const assinatura = psql(doServidor('assinatura.sql')).split('\n').filter((l) => l.includes('|')).join('\n') + '\n';
    fs.writeFileSync(path.join(dest, 'assinatura.txt'), assinatura);
    // os roteiros do servidor viajam junto, sempre com fim de linha do Linux
    const roteiros = ['carregar-dados.sh', 'assinatura.sql', 'importar-escritorio.sh', 'filtrar-escritorio.sql'];
    for (const f of roteiros) fs.writeFileSync(path.join(dest, f), doServidor(f));
    const sums = ['dados.sql.gz', 'arquivos.tar.gz', 'migrations.txt', 'contagens.txt', 'assinatura.txt', ...roteiros]
      .map((f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(dest, f))).digest('hex') + '  ' + f);
    fs.writeFileSync(path.join(dest, 'SHA256SUMS'), sums.join('\n') + '\n');
    say(fs.readFileSync(path.join(dest, 'contagens.txt'), 'utf8').trim().split('\n').join(', '));
    say('CARGA PRONTA');
  } finally {
    sim('down');
  }
}

try { main(); } catch (e) { console.error('ERRO: ' + e.message); process.exitCode = 1; }
