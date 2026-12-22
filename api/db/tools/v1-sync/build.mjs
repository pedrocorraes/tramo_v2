// Monta dois bancos PGlite para comparar: "v2" (bootstrap + 001 até BASE_MAX) e "v1" (bootstrap + script 273).
// uso: node build.mjs v2|v1|both  [arquivo.sql ...]  (extras aplicados ao v2, em ordem)
// ambiente: TRAMO_V1 (padrão C:/GitdigitallTI/tramo_v1), BASE_MAX (última migration da base do v2; padrão 10)
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const V2 = path.resolve(here, '../../../..');
const V1 = process.env.TRAMO_V1 ?? 'C:/GitdigitallTI/tramo_v1';
const BASE_MAX = +(process.env.BASE_MAX ?? 10);

// substitutos das extensões e do Supabase, só para a prova
export const STUBS = `
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN NOINHERIT; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN NOINHERIT; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS; END IF;
END $$;
CREATE TABLE IF NOT EXISTS public._schema_migrations (version varchar(255) PRIMARY KEY, applied_at timestamp);
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS storage;
CREATE SCHEMA IF NOT EXISTS vault;
CREATE OR REPLACE FUNCTION extensions.uuid_generate_v4() RETURNS uuid LANGUAGE sql VOLATILE AS 'SELECT gen_random_uuid()';
CREATE OR REPLACE FUNCTION extensions.moddatetime() RETURNS trigger LANGUAGE plpgsql AS $f$
BEGIN
  NEW := jsonb_populate_record(NEW, jsonb_build_object(TG_ARGV[0], now()));
  RETURN NEW;
END $f$;
CREATE TABLE IF NOT EXISTS storage.buckets (id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
CREATE TABLE IF NOT EXISTS storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text, owner uuid, owner_id text, metadata jsonb, created_at timestamptz DEFAULT now());
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $f$ SELECT (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'),1)-1] $f$;
`;

function bootstrap() {
  let s = fs.readFileSync(`${V2}/api/db/init/00_bootstrap.sql`, 'utf8');
  s = s.replace(/^CREATE EXTENSION.*$/gm, '-- (extensão substituída na prova)');
  s += '\nSET search_path = "$user", public, extensions;\nSET timezone = \'UTC\';\n';
  return s;
}

async function runFile(db, label, sql) {
  try { await db.exec(sql); }
  catch (e) { throw new Error(`${label}: ${e.message}${e.position ? ' @' + e.position : ''}\n${e.detail ?? ''}${e.where ?? ''}`); }
}

export async function buildV2(dir, extras = []) {
  fs.rmSync(dir, { recursive: true, force: true });
  const db = new PGlite(dir);
  await runFile(db, 'stubs', STUBS);
  await runFile(db, 'bootstrap', bootstrap());
  const files = [
    ...['001_baseline.sql', '002_rls_policies.sql'].map(f => `${V2}/api/db/migrations/${f}`),
    // a base é o v2 até BASE_MAX; as migrations novas entram como extras, para a prova
    ...fs.readdirSync(`${V2}/api/tramo-api/migrations`).filter(f => /^\d{3}_.*(?<!\.down)\.sql$/.test(f) && +f.slice(0, 3) <= BASE_MAX).sort()
      .map(f => `${V2}/api/tramo-api/migrations/${f}`),
    ...extras,
  ];
  for (const f of files) {
    await runFile(db, path.basename(f), fs.readFileSync(f, 'utf8'));
    console.log('v2 ok', path.basename(f));
  }
  return db;
}

export async function buildV1(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  const db = new PGlite(dir);
  await runFile(db, 'stubs', STUBS);
  await runFile(db, 'bootstrap', bootstrap());
  // o checkout no Windows deixou o script em CRLF; os corpos das funções em produção são LF
  let s = fs.readFileSync(`${V1}/tramo_migracao_script_273.sql`, 'utf8').replace(/\r\n/g, '\n');
  s = s.replace(/^CREATE EXTENSION.*$/gm, '-- (extensão substituída na prova)');
  // o "depois do COMMIT" é só conferência
  s = s.split(/^-- 14\. Depois do COMMIT/m)[0];
  await runFile(db, 'script_273', s);
  console.log('v1 ok script_273');
  return db;
}

if (process.argv[1] && process.argv[1].endsWith('build.mjs')) {
  const which = process.argv[2] ?? 'both';
  const extras = process.argv.slice(3);
  if (which === 'v2' || which === 'both') { const d = await buildV2(`${here}/db_v2`, extras); await d.close(); }
  if (which === 'v1' || which === 'both') { const d = await buildV1(`${here}/db_v1`); await d.close(); }
}
