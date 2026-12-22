// Compara o catálogo de dois bancos PGlite (schema public) e gera o SQL que leva FROM -> TO.
// uso: node diff.mjs <dir_from> <dir_to> <saida.sql> [--report arquivo.txt] [--keep-fn nome,...]
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';

const [fromDir, toDir, outFile, ...rest] = process.argv.slice(2);
const opt = (k) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : null; };
const KEEP_FN = new Set((opt('--keep-fn') ?? '').split(',').filter(Boolean));
const ROLES = ['anon', 'authenticated', 'PUBLIC'];
const ident = (s) => (/^[a-z_][a-z0-9_]*$/.test(s) ? s : '"' + s.replace(/"/g, '""') + '"');
const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'";

async function catalog(dir) {
  const db = new PGlite(dir);
  const q = async (sql) => (await db.query(sql)).rows;
  const C = {};
  C.tables = await q(`SELECT c.relname AS t, c.relrowsecurity AS rls, c.relforcerowsecurity AS force, obj_description(c.oid,'pg_class') AS cmt
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relname<>'_schema_migrations'`);
  C.columns = await q(`SELECT c.relname AS t, a.attname AS col, a.attnum AS pos, format_type(a.atttypid,a.atttypmod) AS type,
      a.attnotnull AS nn, pg_get_expr(d.adbin,d.adrelid) AS def, a.attgenerated AS gen, a.attidentity AS ident,
      col_description(c.oid,a.attnum) AS cmt
    FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
    WHERE n.nspname='public' AND c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped AND c.relname<>'_schema_migrations'`);
  C.constraints = await q(`SELECT c.relname AS t, k.conname AS name, k.contype AS kind, pg_get_constraintdef(k.oid) AS def
    FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND k.contype IN ('p','u','c','f','x') AND c.relname<>'_schema_migrations'`);
  C.indexes = await q(`SELECT i.tablename AS t, i.indexname AS name, i.indexdef AS def FROM pg_indexes i
    WHERE i.schemaname='public' AND NOT EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conname=i.indexname AND k.connamespace='public'::regnamespace)`);
  C.functions = await q(`SELECT p.proname AS name, pg_get_function_identity_arguments(p.oid) AS args, pg_get_functiondef(p.oid) AS def,
      pg_get_function_result(p.oid) AS result, p.prokind AS kind, obj_description(p.oid,'pg_proc') AS cmt,
      coalesce((SELECT string_agg(CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE a.grantee::regrole::text END, ',' ORDER BY 1)
        FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a WHERE a.privilege_type='EXECUTE'), '') AS exec
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prokind IN ('f','p')`);
  C.triggers = await q(`SELECT n.nspname AS s, c.relname AS t, g.tgname AS name, pg_get_triggerdef(g.oid) AS def, g.tgenabled AS en
    FROM pg_trigger g JOIN pg_class c ON c.oid=g.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE NOT g.tgisinternal AND (n.nspname='public' OR (n.nspname='auth' AND c.relname='users'))`);
  C.policies = await q(`SELECT tablename AS t, policyname AS name, permissive, roles::text AS roles, cmd, qual, with_check
    FROM pg_policies WHERE schemaname='public'`);
  C.tgrants = await q(`SELECT c.relname AS t, CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE a.grantee::regrole::text END AS role, a.privilege_type AS priv
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
    WHERE n.nspname='public' AND c.relkind='r' AND c.relname<>'_schema_migrations'`);
  await db.close();
  return C;
}

const F = await catalog(fromDir);
const T = await catalog(toDir);
const by = (arr, keyf) => new Map(arr.map((x) => [keyf(x), x]));
const fnKey = (f) => f.name + '(' + f.args + ')';
const ws = (s) => s.replace(/\s+/g, ' ').trim();

const out = { drop: [], create: [] };
const report = [];
const up = (sec, ...l) => (out[sec] ??= []).push(...l);
const SEC = ['dropPolicies', 'dropTriggers', 'dropFks', 'dropConstraints', 'dropIndexes', 'dropTables', 'dropColumns', 'dropFunctions',
  'tables', 'columns', 'functions', 'constraints', 'indexes', 'fks', 'triggers', 'rls', 'policies', 'grants', 'comments'];
for (const s of SEC) out[s] = [];

// ---- tabelas e colunas
const fT = by(F.tables, (x) => x.t), tT = by(T.tables, (x) => x.t);
const colsOf = (C, t) => C.columns.filter((c) => c.t === t).sort((a, b) => a.pos - b.pos);
const colDef = (c) => {
  let s = ident(c.col) + ' ' + c.type;
  if (c.gen === 's') s += ' GENERATED ALWAYS AS (' + c.def + ') STORED';
  else if (c.def != null) s += ' DEFAULT ' + c.def;
  if (c.ident) report.push('ATENÇÃO identity em ' + c.t + '.' + c.col);
  if (c.nn) s += ' NOT NULL';
  return s;
};
for (const [t, x] of tT) {
  if (!fT.has(t)) {
    up('tables', 'CREATE TABLE public.' + ident(t) + ' (\n  ' + colsOf(T, t).map(colDef).join(',\n  ') + '\n);');
    if (x.cmt) up('comments', 'COMMENT ON TABLE public.' + ident(t) + ' IS ' + lit(x.cmt) + ';');
    for (const c of colsOf(T, t)) if (c.cmt) up('comments', 'COMMENT ON COLUMN public.' + ident(t) + '.' + ident(c.col) + ' IS ' + lit(c.cmt) + ';');
    report.push('tabela nova: ' + t);
    continue;
  }
  const fc = by(colsOf(F, t), (c) => c.col);
  for (const c of colsOf(T, t)) {
    const o = fc.get(c.col);
    const tq = 'public.' + ident(t);
    if (!o) {
      up('columns', 'ALTER TABLE ' + tq + ' ADD COLUMN ' + colDef(c) + ';');
      if (c.cmt) up('comments', 'COMMENT ON COLUMN ' + tq + '.' + ident(c.col) + ' IS ' + lit(c.cmt) + ';');
      report.push('coluna nova: ' + t + '.' + c.col + ' ' + c.type);
      continue;
    }
    if (o.type !== c.type) { up('columns', 'ALTER TABLE ' + tq + ' ALTER COLUMN ' + ident(c.col) + ' TYPE ' + c.type + ';'); report.push('tipo mudou: ' + t + '.' + c.col + ' ' + o.type + ' -> ' + c.type); }
    if (o.gen !== c.gen) report.push('ATENÇÃO coluna gerada mudou: ' + t + '.' + c.col);
    else if (c.gen !== 's' && o.def !== c.def) {
      up('columns', 'ALTER TABLE ' + tq + ' ALTER COLUMN ' + ident(c.col) + (c.def == null ? ' DROP DEFAULT;' : ' SET DEFAULT ' + c.def + ';'));
      report.push('default mudou: ' + t + '.' + c.col + ' ' + o.def + ' -> ' + c.def);
    }
    if (o.nn !== c.nn) { up('columns', 'ALTER TABLE ' + tq + ' ALTER COLUMN ' + ident(c.col) + (c.nn ? ' SET NOT NULL;' : ' DROP NOT NULL;')); report.push('not null mudou: ' + t + '.' + c.col + ' -> ' + c.nn); }
  }
  for (const [col] of fc) if (!colsOf(T, t).some((c) => c.col === col)) {
    up('dropColumns', 'ALTER TABLE public.' + ident(t) + ' DROP COLUMN ' + ident(col) + ';');
    report.push('coluna sai: ' + t + '.' + col);
  }
}
{ const gone = [...fT.keys()].filter((t) => !tT.has(t)).sort(); if (gone.length) { up('dropTables', 'DROP TABLE ' + gone.map((t) => 'public.' + ident(t)).join(', ') + ';'); for (const t of gone) report.push('tabela sai: ' + t); } }

// ---- constraints
const ck = (x) => x.t + '.' + x.name;
const fK = by(F.constraints, ck), tK = by(T.constraints, ck);
for (const [k, x] of fK) {
  const y = tK.get(k);
  if ((!y || y.def !== x.def) && tT.has(x.t)) {
    up(x.kind === 'f' ? 'dropFks' : 'dropConstraints', 'ALTER TABLE public.' + ident(x.t) + ' DROP CONSTRAINT ' + ident(x.name) + ';');
    if (!y) report.push('constraint sai: ' + k + ' ' + x.def);
  }
}
for (const [k, y] of tK) {
  const x = fK.get(k);
  if (!x || x.def !== y.def) {
    up(y.kind === 'f' ? 'fks' : 'constraints', 'ALTER TABLE public.' + ident(y.t) + ' ADD CONSTRAINT ' + ident(y.name) + ' ' + y.def + ';');
    report.push((x ? 'constraint muda: ' : 'constraint nova: ') + k + (x ? ' ' + x.def + ' -> ' : ' ') + y.def);
  }
}

// ---- índices
const ik = (x) => x.name;
const fI = by(F.indexes, ik), tI = by(T.indexes, ik);
for (const [k, x] of fI) { const y = tI.get(k); if ((!y || y.def !== x.def) && tT.has(x.t)) { up('dropIndexes', 'DROP INDEX public.' + ident(k) + ';'); if (!y) report.push('índice sai: ' + k); } }
for (const [k, y] of tI) { const x = fI.get(k); if (!x || x.def !== y.def) { up('indexes', y.def + ';'); report.push((x ? 'índice muda: ' : 'índice novo: ') + k); } }

// ---- funções
const fF = by(F.functions, fnKey), tF = by(T.functions, fnKey);
for (const [k, x] of fF) {
  if (KEEP_FN.has(x.name)) continue;
  const y = tF.get(k);
  if (!y) { up('dropFunctions', 'DROP FUNCTION public.' + ident(x.name) + '(' + x.args + ');'); report.push('função sai: ' + k); }
  else if (y.result !== x.result) { up('dropFunctions', 'DROP FUNCTION public.' + ident(x.name) + '(' + x.args + ');'); report.push('ATENÇÃO retorno mudou: ' + k); }
}
for (const [k, y] of tF) {
  if (KEEP_FN.has(y.name)) { if (fF.has(k) && fF.get(k).def !== y.def) report.push('função mantida como está no FROM (keep-fn): ' + k); continue; }
  const x = fF.get(k);
  if (!x || ws(x.def) !== ws(y.def)) { up('functions', y.def.trimEnd() + ';'); report.push((x ? 'função muda: ' : 'função nova: ') + k); }
  if (!x || x.exec !== y.exec) {
    const want = new Set(y.exec.split(',').filter((r) => ROLES.includes(r)));
    const have = new Set(x && x.result === y.result ? x.exec.split(',').filter((r) => ROLES.includes(r)) : ['PUBLIC']);
    const sig = 'FUNCTION public.' + ident(y.name) + '(' + y.args + ')';
    for (const r of have) if (!want.has(r)) up('grants', 'REVOKE EXECUTE ON ' + sig + ' FROM ' + r + ';');
    for (const r of want) if (!have.has(r)) up('grants', 'GRANT EXECUTE ON ' + sig + ' TO ' + r + ';');
  }
  if (!x && y.cmt) up('comments', 'COMMENT ON FUNCTION public.' + ident(y.name) + '(' + y.args + ') IS ' + lit(y.cmt) + ';');
}

// ---- gatilhos
const gk = (x) => x.s + '.' + x.t + '.' + x.name;
const fG = by(F.triggers, gk), tG = by(T.triggers, gk);
for (const [k, x] of fG) { const y = tG.get(k); if ((!y || y.def !== x.def) && (x.s !== 'public' || tT.has(x.t))) { up('dropTriggers', 'DROP TRIGGER ' + ident(x.name) + ' ON ' + x.s + '.' + ident(x.t) + ';'); if (!y) report.push('gatilho sai: ' + k); } }
for (const [k, y] of tG) {
  const x = fG.get(k);
  if (!x || x.def !== y.def) { up('triggers', y.def + ';'); report.push((x ? 'gatilho muda: ' : 'gatilho novo: ') + k); }
  if ((!x || x.def !== y.def || x.en !== y.en) && y.en === 'D') up('triggers', 'ALTER TABLE ' + y.s + '.' + ident(y.t) + ' DISABLE TRIGGER ' + ident(y.name) + ';');
  else if (x && x.def === y.def && x.en !== y.en) up('triggers', 'ALTER TABLE ' + y.s + '.' + ident(y.t) + ' ENABLE TRIGGER ' + ident(y.name) + ';');
}

// ---- RLS
for (const [t, y] of tT) {
  const x = fT.get(t);
  if (y.rls && (!x || !x.rls)) up('rls', 'ALTER TABLE public.' + ident(t) + ' ENABLE ROW LEVEL SECURITY;');
  if (!y.rls && x && x.rls) up('rls', 'ALTER TABLE public.' + ident(t) + ' DISABLE ROW LEVEL SECURITY;');
  if (y.force !== (x?.force ?? false)) up('rls', 'ALTER TABLE public.' + ident(t) + (y.force ? ' FORCE' : ' NO FORCE') + ' ROW LEVEL SECURITY;');
}

// ---- policies
const pk = (x) => x.t + '.' + x.name;
const pdef = (p) => JSON.stringify([p.permissive, p.roles, p.cmd, p.qual, p.with_check]);
const fP = by(F.policies, pk), tP = by(T.policies, pk);
for (const [k, x] of fP) { const y = tP.get(k); if ((!y || pdef(y) !== pdef(x)) && tT.has(x.t)) { up('dropPolicies', 'DROP POLICY "' + x.name.replace(/"/g, '""') + '" ON public.' + ident(x.t) + ';'); if (!y) report.push('policy sai: ' + k); } }
for (const [k, p] of tP) {
  const x = fP.get(k);
  if (x && pdef(x) === pdef(p)) continue;
  const roles = p.roles.replace(/[{}]/g, '').split(',').map((r) => (r === 'public' ? 'public' : ident(r))).join(', ');
  let s = 'CREATE POLICY "' + p.name.replace(/"/g, '""') + '" ON public.' + ident(p.t) + '\n  AS ' + p.permissive + '\n  FOR ' + p.cmd + '\n  TO ' + roles;
  if (p.qual != null) s += '\n  USING (' + p.qual + ')';
  if (p.with_check != null) s += '\n  WITH CHECK (' + p.with_check + ')';
  up('policies', s + ';');
  report.push((x ? 'policy muda: ' : 'policy nova: ') + k);
}

// ---- permissões de tabela (só anon/authenticated; sem TRUNCATE/REFERENCES/TRIGGER, como a 007)
const SKIP = new Set(['TRUNCATE', 'REFERENCES', 'TRIGGER']);
const grantsOf = (C, t, r) => new Set(C.tgrants.filter((g) => g.t === t && g.role === r && !SKIP.has(g.priv)).map((g) => g.priv));
for (const [t] of tT) for (const r of ['anon', 'authenticated']) {
  const want = grantsOf(T, t, r), have = fT.has(t) ? grantsOf(F, t, r) : new Set(['SELECT', 'INSERT', 'UPDATE', 'DELETE']);
  // tabela nova: o padrão de quem cria é sem nada para anon/authenticated
  const base = fT.has(t) ? have : new Set();
  const add = [...want].filter((p) => !base.has(p)).sort(), del = [...base].filter((p) => !want.has(p)).sort();
  if (del.length) up('grants', 'REVOKE ' + del.join(', ') + ' ON public.' + ident(t) + ' FROM ' + r + ';');
  if (add.length) up('grants', 'GRANT ' + add.join(', ') + ' ON public.' + ident(t) + ' TO ' + r + ';');
}

// ---- escrita
const titles = {
  dropPolicies: 'policies que saem ou mudam', dropTriggers: 'gatilhos que saem ou mudam', dropFks: 'chaves estrangeiras que saem ou mudam',
  dropConstraints: 'chaves e checks que saem ou mudam', dropIndexes: 'indices que saem ou mudam', dropFunctions: 'funcoes que saem',
  dropColumns: 'colunas que saem', dropTables: 'tabelas que saem', tables: 'tabelas novas', columns: 'colunas novas ou alteradas',
  functions: 'funcoes novas ou alteradas', constraints: 'chaves primarias, unicas e checks', indexes: 'indices', fks: 'chaves estrangeiras',
  triggers: 'gatilhos', rls: 'RLS', policies: 'policies', grants: 'permissoes', comments: 'comentarios',
};
// proteção contra o FireDAC (a mesma de api/db/tools/generate-baseline.cjs): o statement com { } dentro de $..$,
// "!" antes de ~/letra ou "&" antes de letra vai como SQL dinâmico, com os caracteres recompostos por chr()
const MASKS = [['{', '@@LB@@', 123], ['}', '@@RB@@', 125], ['!', '@@EX@@', 33], ['&', '@@AM@@', 38]];
const hasHazard = (s) => /!(?![=\s'"]|$)|&(?![&\s'"]|$)/.test(s) || (/\$[A-Za-z_]*\$/.test(s) && /[{}]/.test(s));
let nGuarded = 0;
function guard(stmt) {
  const body = stmt.replace(/;\s*$/, '');
  if (!hasHazard(body)) return [stmt];
  for (const [, tok] of MASKS) if (body.includes(tok)) throw new Error('marcador reservado: ' + body.slice(0, 80));
  if (body.includes('$src$') || body.includes('$mig$')) throw new Error('delimitador reservado: ' + body.slice(0, 80));
  nGuarded++;
  let expr = '$src$' + MASKS.reduce((t, [ch, tok]) => t.split(ch).join(tok), body) + '\n$src$';
  for (const [, tok, code] of MASKS) expr = 'replace(' + expr + ", '" + tok + "', chr(" + code + '))';
  const what = body.split('\n')[0].slice(0, 100).replace(/[{}!&]/g, '?');
  return ['-- protegido do FireDAC (chaves, exclamacao ou e-comercial; recomposto por chr()): ' + what,
    'DO $mig$ BEGIN EXECUTE ' + expr + '; END $mig$;'];
}
// --inject secao=arquivo: texto colado logo DEPOIS da seção (ex.: columns=backfill.sql); --header arquivo
const injects = {};
for (let i = 0; i < rest.length; i++) if (rest[i] === '--inject') { const [s, f] = rest[i + 1].split('='); (injects[s] ??= []).push(fs.readFileSync(f, 'utf8')); }
const L = [];
if (opt('--header')) L.push(fs.readFileSync(opt('--header'), 'utf8').trimEnd());
for (const s of SEC) {
  if (out[s].length) { L.push('', '-- ---- ' + titles[s] + ' (' + out[s].length + ')'); for (const st of out[s]) L.push(...guard(st)); }
  for (const txt of injects[s] ?? []) L.push('', txt.trimEnd());
}
fs.writeFileSync(outFile, L.join('\n') + '\n', 'utf8');
console.log('protegidos do FireDAC: ' + nGuarded);
const rf = opt('--report');
if (rf) fs.writeFileSync(rf, report.join('\n') + '\n', 'utf8');
console.log(SEC.map((s) => s + '=' + out[s].length).join(' '));
