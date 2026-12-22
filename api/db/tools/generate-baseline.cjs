#!/usr/bin/env node
'use strict';
/*
 * Gera as migrations baseline do Tramo a partir do export do Supabase (api/supabase-export/sql-editor).
 *
 *   001_baseline.sql      tabelas, constraints, indices, funcoes, triggers e privilegios
 *   002_rls_policies.sql  RLS habilitada + policies de public
 *
 * Entrada: o arquivo com os tres blocos export_json (censo, auditoria, schema). Nada e inventado:
 * cada objeto vem das definicoes do proprio catalogo do Postgres de origem (pg_get_functiondef,
 * pg_get_constraintdef, pg_get_triggerdef, pg_indexes, pg_policies).
 *
 * Uso: node generate-baseline.cjs [--raw] [arquivo-de-export] [pasta-de-saida]
 *   --raw  NAO protege contra o FireDAC: emite o texto original do catalogo. Serve para testar se o Migrate do
 *          Framework (com ou sem a correcao do RunScriptFile) preserva o SQL. NAO e o baseline de producao.
 */
const fs = require('fs');
const path = require('path');

const rawMode = process.argv.includes('--raw');
const posArgs = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const exportPath = posArgs[0] || path.join(__dirname, '..', '..', 'supabase-export', 'out', 'supabase_export.txt');
const outDir = posArgs[1] || path.join(__dirname, '..', 'migrations');

// ---------------------------------------------------------------- leitura do export
function loadExport(file) {
  const text = fs.readFileSync(file, 'utf8');
  const key = '"export_json": "';
  const result = {};
  let pos = 0;
  for (;;) {
    const start = text.indexOf(key, pos);
    if (start < 0) break;
    let end = start + key.length;
    let esc = false;
    for (; end < text.length; end++) {
      const ch = text[end];
      if (esc) { esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (ch === '"') break;
    }
    if (end >= text.length) throw new Error('export truncado: string do bloco nao fecha');
    const part = JSON.parse(JSON.parse('"' + text.slice(start + key.length, end) + '"'));
    result[part.part] = part;
    pos = end + 1;
  }
  for (const k of ['censo', 'auditoria', 'schema']) {
    if (!result[k]) throw new Error('export incompleto: falta o bloco "' + k + '"');
  }
  return result;
}

// ---------------------------------------------------------------- utilidades de SQL
const RESERVED = new Set(('all analyse analyze and any array as asc asymmetric both case cast check collate column constraint ' +
  'create current_catalog current_date current_role current_time current_timestamp current_user default deferrable desc ' +
  'distinct do else end except false fetch for foreign from grant group having in initially intersect into lateral leading ' +
  'limit localtime localtimestamp not null offset on only or order placing primary references returning select ' +
  'session_user some symmetric system_user table then to trailing true union unique user using variadic when where window with').split(' '));
const ident = (id) => (/^[a-z_][a-z0-9_]*$/.test(id) && !RESERVED.has(id)) ? id : '"' + id.replace(/"/g, '""') + '"';
const lf = (s) => s.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

function colType(c) {
  switch (c.udt_name) {
    case 'uuid': case 'text': case 'jsonb': case 'date': return c.udt_name;
    case 'bool': return 'boolean';
    case 'int2': return 'smallint';
    case 'int4': return 'integer';
    case 'int8': return 'bigint';
    case 'timestamptz': return 'timestamp with time zone';
    case 'numeric': return c.num_precision != null ? 'numeric(' + c.num_precision + ',' + (c.num_scale || 0) + ')' : 'numeric';
    case 'varchar': return c.max_len ? 'character varying(' + c.max_len + ')' : 'character varying';
    case '_text': return 'text[]';
    case '_int4': return 'integer[]';
    default: throw new Error('tipo sem mapeamento: ' + c.udt_name + ' em ' + c.table + '.' + c.column);
  }
}

const byKey = (f) => (a, b) => (f(a) < f(b) ? -1 : f(a) > f(b) ? 1 : 0);

// ---- protecao contra o TFDScript do FireDAC (usado pelo Migrate do Framework)
// Medido por ida e volta (aplicar pelo Migrate e ler de volta do catalogo), em QUALQUER ponto do statement,
// inclusive dentro de strings, e sem nenhum erro - o Migrate ainda diz "aplicadas":
//   !~  !~~  !ident  !!   o "!" some (macro do FireDAC)  -> `a !~ 'x'` vira `a ~ 'x'`: a logica INVERTE
//   &ident  &1            some junto com o nome (macro)
//   { }  em corpo entre dolares (funcao)   o statement inteiro e descartado (ou cortado)
// Passam intactos: != && ? ?| :nome :30 @> # % \ " acentos e '{}' em aspas simples fora de funcao.
// Statement com qualquer um desses e emitido como SQL dinamico: o texto vai com marcadores e o servidor
// recompoe os caracteres com chr(); o que fica gravado no catalogo e identico ao original (o comparador prova).
const MASKS = [['{', '@@LB@@', 123], ['}', '@@RB@@', 125], ['!', '@@EX@@', 33], ['&', '@@AM@@', 38]];
const hasHazard = (s) => /!(?![=\s'"]|$)|&(?![&\s'"]|$)/.test(s) || (/\$[A-Za-z_]*\$/.test(s) && /[{}]/.test(s));
const guarded = [];
// `stmt` SEM o ';' final. Devolve as linhas a emitir.
function guard(stmt, what) {
  if (!hasHazard(stmt)) return [stmt + ';'];
  if (rawMode) { guarded.push(what); return [stmt + ';']; }
  for (const [, tok] of MASKS) if (stmt.includes(tok)) throw new Error('marcador reservado ja existe em ' + what);
  if (stmt.includes('$src$') || stmt.includes('$mig$')) throw new Error('delimitador reservado ja existe em ' + what);
  guarded.push(what);
  let expr = '$src$' + MASKS.reduce((t, [ch, tok]) => t.split(ch).join(tok), stmt) + '\n$src$';
  for (const [, tok, code] of MASKS) expr = 'replace(' + expr + ", '" + tok + "', chr(" + code + '))';
  // os comentarios gerados nao podem conter os proprios caracteres perigosos
  return [
    '-- ' + what.replace(/[{}!&]/g, '?') + ': contem chaves, exclamacao ou e-comercial, que o FireDAC (Migrate) altera ou descarta',
    '-- em silencio; criado por SQL dinamico com os caracteres recompostos por chr(). Texto final identico ao original.',
    'DO $mig$ BEGIN EXECUTE ' + expr + '; END $mig$;'
  ];
}

// ---------------------------------------------------------------- geracao
const E = loadExport(exportPath);
const S = E.schema;
const A = E.auditoria;
const warnings = [];

const tables = [...new Set(S.columns.map((c) => c.table))].sort();
const colsOf = (t) => S.columns.filter((c) => c.table === t).sort(byKey((c) => c.pos));

const L = []; // 001
const emit = (...lines) => L.push(...lines);

emit(
  '-- =============================================================================',
  '-- 001_baseline.sql - GERADO por backend/db/tools/generate-baseline.cjs. NAO EDITE A MAO.',
  '--',
  '-- Reproduz o schema "public" do Supabase de producao (Postgres 17.4) a partir do catalogo real:',
  '-- ' + tables.length + ' tabelas, ' + S.constraints.length + ' constraints, ' + S.indexes.length + ' indices, ' +
    A.functions.length + ' funcoes, ' + A.triggers.filter((t) => t.schema === 'public' || t.schema === 'auth').length + ' triggers.',
  '-- Pre-requisito: init/00_bootstrap.sql (papeis, extensoes, auth.uid(), auth.role(), auth.users).',
  '-- Nao ha rollback: o baseline e recriado destruindo o banco de desenvolvimento.',
  '-- =============================================================================',
  '',
  'SET check_function_bodies = false;  -- funcoes SQL referenciam tabelas/funcoes criadas depois',
  'SET client_min_messages = warning;',
  ''
);

// Colunas GERADAS do Supabase. O export antigo nao trazia is_generated, entao esta lista (tirada do script do Pedro,
// tramo_migracao_script_273.sql, gerado do catalogo vivo com attgenerated: a UNICA coluna gerada do schema public) e a rede de
// seguranca. Com um export novo (parte3_schema.sql com is_generated) vale o que o export diz e esta lista nao e usada.
const KNOWN_GENERATED = { 'office_learned_questions.pergunta_norm': 'lower(btrim(pergunta))' };

// ---- 1. tabelas
emit('-- ----------------------------------------------------------------------------', '-- 1. Tabelas', '-- ----------------------------------------------------------------------------');
for (const t of tables) {
  const cols = colsOf(t).map((c) => {
    if (/nextval|serial/i.test(c.column_default || '')) throw new Error('default com sequence nao suportado: ' + t + '.' + c.column);
    const known = KNOWN_GENERATED[t + '.' + c.column];
    const exportKnowsGeneration = c.is_generated !== undefined;
    const generatedExpr = exportKnowsGeneration ? (c.is_generated === 'ALWAYS' ? c.generation_expression : null) : (known || null);
    const identity = c.is_identity === 'YES' ? ' GENERATED ' + (c.identity_generation === 'ALWAYS' ? 'ALWAYS' : 'BY DEFAULT') + ' AS IDENTITY' : '';
    if (generatedExpr) {
      // coluna gerada: sem DEFAULT; a expressao vem do catalogo
      return '  ' + ident(c.column) + ' ' + colType(c) + ' GENERATED ALWAYS AS (' + generatedExpr + ') STORED' + (c.is_nullable === 'NO' ? ' NOT NULL' : '');
    }
    return '  ' + ident(c.column) + ' ' + colType(c) + identity +
      (c.column_default != null && !identity ? ' DEFAULT ' + c.column_default : '') +
      (c.is_nullable === 'NO' ? ' NOT NULL' : '');
  });
  emit(...guard('CREATE TABLE public.' + ident(t) + ' (\n' + cols.join(',\n') + '\n)', 'tabela ' + t), '');
}

// ---- 2. constraints (PK, UNIQUE, CHECK e so depois FK)
emit('-- ----------------------------------------------------------------------------', '-- 2. Constraints', '-- ----------------------------------------------------------------------------');
for (const type of ['PK', 'UNIQUE', 'CHECK', 'FK']) {
  const list = S.constraints.filter((c) => c.type === type).sort(byKey((c) => c.table + ' ' + c.name));
  emit('-- ' + type + ' (' + list.length + ')');
  for (const c of list) {
    if (!tables.includes(c.table)) { warnings.push('constraint em tabela desconhecida: ' + c.table + '.' + c.name); continue; }
    emit(...guard('ALTER TABLE ONLY public.' + ident(c.table) + ' ADD CONSTRAINT ' + ident(c.name) + ' ' + lf(c.definition), 'constraint ' + c.name));
  }
  emit('');
}

// ---- 3. indices (os que sustentam PK/UNIQUE ja foram criados pela constraint)
emit('-- ----------------------------------------------------------------------------', '-- 3. Indices', '-- ----------------------------------------------------------------------------');
const backed = new Set(S.constraints.filter((c) => c.type === 'PK' || c.type === 'UNIQUE').map((c) => c.table + '.' + c.name));
let nIdx = 0;
for (const i of S.indexes.slice().sort(byKey((x) => x.table + ' ' + x.name))) {
  if (backed.has(i.table + '.' + i.name)) continue;
  emit(...guard(lf(i.definition), 'indice ' + i.name));
  nIdx++;
}
emit('');

// ---- 4. funcoes
emit('-- ----------------------------------------------------------------------------', '-- 4. Funcoes (' + A.functions.length + ')', '-- ----------------------------------------------------------------------------');
const fnSig = (f) => 'public.' + ident(f.name) + '(' + f.args + ')';
for (const f of A.functions.slice().sort(byKey((x) => x.name + '(' + x.args + ')'))) {
  if (!/\$function\$\s*$/.test(f.definition)) throw new Error('definicao de funcao nao termina em $function$: ' + f.name);
  emit(...guard(lf(f.definition).trimEnd(), 'funcao ' + f.name), '');
}
// privilegios de EXECUTE exatamente como no banco de origem
emit('-- Privilegios de EXECUTE (origem: has_function_privilege por papel)');
for (const f of A.functions.slice().sort(byKey((x) => x.name + '(' + x.args + ')'))) {
  emit('REVOKE ALL ON FUNCTION ' + fnSig(f) + ' FROM PUBLIC;');
  if (f.authenticated_exec) emit('GRANT EXECUTE ON FUNCTION ' + fnSig(f) + ' TO authenticated;');
  if (f.anon_exec) emit('GRANT EXECUTE ON FUNCTION ' + fnSig(f) + ' TO anon;');
}
emit('');

// ---- 5. triggers
emit('-- ----------------------------------------------------------------------------', '-- 5. Triggers', '-- ----------------------------------------------------------------------------');
let nTrg = 0;
for (const t of A.triggers.filter((x) => x.schema === 'public' || x.schema === 'auth')
  .sort(byKey((x) => x.schema + '.' + x.table + ' ' + x.trigger))) {
  emit(...guard(lf(t.trigger_def), 'trigger ' + t.trigger));
  if (t.state !== 'enabled') emit('ALTER TABLE ' + t.schema + '.' + ident(t.table) + ' DISABLE TRIGGER ' + ident(t.trigger) + ';');
  nTrg++;
}
emit('');

// ---- 6. privilegios de tabela (a partir das flags de rls_status; ver README: aproximacao)
emit('-- ----------------------------------------------------------------------------',
  '-- 6. Privilegios de tabela', '-- Origem: has_table_privilege(select / insert,update,delete) por papel. O padrao do Supabase concede tudo',
  '-- a anon e authenticated; as tabelas abaixo tiveram privilegios revogados.', '-- ----------------------------------------------------------------------------');
emit('GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;');
const WRITE = 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER';
for (const r of A.rls_status.filter((x) => x.schema === 'public').sort(byKey((x) => x.table))) {
  for (const [role, sel, wr] of [['anon', r.anon_select, r.anon_write], ['authenticated', r.authenticated_select, r.authenticated_write]]) {
    if (!sel && !wr) emit('REVOKE ALL ON public.' + ident(r.table) + ' FROM ' + role + ';');
    else if (sel && !wr) emit('REVOKE ' + WRITE + ' ON public.' + ident(r.table) + ' FROM ' + role + ';');
    else if (!sel && wr) warnings.push('privilegio atipico (escrita sem leitura): ' + r.table + ' / ' + role);
  }
}
emit('');

// ---------------------------------------------------------------- 002: RLS e policies
const P = [];
const pol = A.policies.filter((p) => p.schema === 'public').sort(byKey((p) => p.table + ' ' + p.policy));
P.push(
  '-- =============================================================================',
  '-- 002_rls_policies.sql - GERADO por backend/db/tools/generate-baseline.cjs. NAO EDITE A MAO.',
  '--',
  '-- RLS habilitada e as ' + pol.length + ' policies de "public" exatamente como estao no Supabase de producao.',
  '-- Elas so atuam quando a conexao assume o papel "authenticated" (SET LOCAL ROLE); o dono das',
  '-- tabelas as ignora. Servem de segunda barreira atras da API (ver backend/db/README.md).',
  '-- Policies do schema storage nao entram: o storage de arquivos passa a ser da API.',
  '-- =============================================================================',
  ''
);
for (const r of A.rls_status.filter((x) => x.schema === 'public' && x.rls_enabled).sort(byKey((x) => x.table))) {
  P.push('ALTER TABLE public.' + ident(r.table) + ' ENABLE ROW LEVEL SECURITY;');
  if (r.rls_forced) P.push('ALTER TABLE public.' + ident(r.table) + ' FORCE ROW LEVEL SECURITY;');
}
P.push('');
for (const p of pol) {
  const roles = p.roles.split(',').map((x) => x.trim()).map((x) => (x === 'public' ? 'public' : ident(x))).join(', ');
  let s = 'CREATE POLICY "' + p.policy.replace(/"/g, '""') + '" ON public.' + ident(p.table) + '\n' +
    '  AS ' + p.permissive + '\n  FOR ' + p.cmd + '\n  TO ' + roles;
  if (p.using_expr != null) s += '\n  USING (' + lf(p.using_expr) + ')';
  if (p.with_check_expr != null) s += '\n  WITH CHECK (' + lf(p.with_check_expr) + ')';
  P.push(...guard(s, 'policy ' + p.policy), '');
}

// ---------------------------------------------------------------- escrita
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, '001_baseline.sql'), L.join('\n') + '\n', 'utf8');
fs.writeFileSync(path.join(outDir, '002_rls_policies.sql'), P.join('\n') + '\n', 'utf8');

console.log('baseline gerado em ' + outDir);
if (guarded.length) console.log((rawMode ? 'MODO CRU - statements com padrao de risco para o FireDAC, emitidos SEM protecao: ' : 'statements protegidos contra o FireDAC (SQL dinamico): ') + guarded.length + ' -> ' + guarded.join(', '));
console.log('  001_baseline.sql     : ' + tables.length + ' tabelas, ' + S.constraints.length + ' constraints, ' + nIdx + ' indices (alem dos de PK/UNIQUE), ' +
  A.functions.length + ' funcoes, ' + nTrg + ' triggers');
console.log('  002_rls_policies.sql : ' + pol.length + ' policies');
if (warnings.length) { console.log('AVISOS:'); warnings.forEach((w) => console.log('  - ' + w)); }
