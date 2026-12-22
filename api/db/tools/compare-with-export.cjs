#!/usr/bin/env node
'use strict';
/*
 * Prova de equivalencia: compara o que foi exportado do Supabase com o que o baseline criou de fato no
 * Postgres novo. Os dois lados sao medidos pelas MESMAS consultas (sql-editor/parte2_auditoria.sql e
 * parte3_schema.sql); aqui so se comparam os JSONs resultantes.
 *
 * Uso: node compare-with-export.cjs <export.txt> <parte2-novo.json> <parte3-novo.json> [--ignore-table=NOME ...]
 *   --ignore-table  descarta essa tabela SO do lado novo (ex.: _schema_migrations, que o Migrate do Framework
 *                   cria e o Supabase nao tem). Tabela que falta no novo continua sendo acusada.
 * Saida: relatorio por secao; codigo de saida 0 = sem nenhuma diferenca.
 */
const fs = require('fs');

const args = process.argv.slice(2);
const ignoreTables = new Set(args.filter((a) => a.startsWith('--ignore-table=')).map((a) => a.slice('--ignore-table='.length)));
const [exportPath, p2Path, p3Path] = args.filter((a) => !a.startsWith('--'));
if (!exportPath || !p2Path || !p3Path) { console.error('uso: compare-with-export.cjs <export> <parte2.json> <parte3.json> [--ignore-table=NOME ...]'); process.exit(2); }

function loadExport(file) {
  const text = fs.readFileSync(file, 'utf8');
  const key = '"export_json": "';
  const out = {};
  let pos = 0;
  for (;;) {
    const s = text.indexOf(key, pos);
    if (s < 0) break;
    let e = s + key.length, esc = false;
    for (; e < text.length; e++) { const ch = text[e]; if (esc) { esc = false; continue; } if (ch === '\\') { esc = true; continue; } if (ch === '"') break; }
    const p = JSON.parse(JSON.parse('"' + text.slice(s + key.length, e) + '"'));
    out[p.part] = p; pos = e + 1;
  }
  return out;
}
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8').trim());

const norm = (v) => (typeof v === 'string' ? v.replace(/\r\n/g, '\n').replace(/\r/g, '\n') : v);
function pick(o, ignore) { const r = {}; for (const k of Object.keys(o)) if (!ignore.includes(k)) r[k] = norm(o[k]); return r; }

let totalDiffs = 0;
function section(name, oldRows, newRows, keyFn, ignore) {
  const m1 = new Map(oldRows.map((r) => [keyFn(r), pick(r, ignore)]));
  const m2 = new Map(newRows.map((r) => [keyFn(r), pick(r, ignore)]));
  const missing = [...m1.keys()].filter((k) => !m2.has(k));
  const extra = [...m2.keys()].filter((k) => !m1.has(k));
  const changed = [];
  for (const [k, a] of m1) {
    if (!m2.has(k)) continue;
    const b = m2.get(k);
    const fields = Object.keys({ ...a, ...b }).filter((f) => JSON.stringify(a[f]) !== JSON.stringify(b[f]));
    if (fields.length) changed.push({ k, fields, a, b });
  }
  const n = missing.length + extra.length + changed.length;
  totalDiffs += n;
  console.log((n === 0 ? '  OK     ' : '  DIFERE ') + name.padEnd(22) + ' origem=' + String(m1.size).padStart(4) + '  novo=' + String(m2.size).padStart(4) + (n ? '  -> ' + n + ' diferenca(s)' : ''));
  for (const k of missing.slice(0, 8)) console.log('           falta no novo : ' + k);
  for (const k of extra.slice(0, 8)) console.log('           sobra no novo : ' + k);
  for (const c of changed.slice(0, 8)) {
    console.log('           diferente     : ' + c.k + '  campos: ' + c.fields.join(','));
    for (const f of c.fields.slice(0, 2)) console.log('               origem: ' + JSON.stringify(c.a[f]).slice(0, 160) + '\n               novo  : ' + JSON.stringify(c.b[f]).slice(0, 160));
  }
}

const E = loadExport(exportPath);
const N2 = readJson(p2Path), N3 = readJson(p3Path);
if (ignoreTables.size) {
  const keep = (r) => !ignoreTables.has(r.table);
  for (const k of ['columns', 'constraints', 'indexes']) N3[k] = N3[k].filter(keep);
  N2.rls_status = N2.rls_status.filter(keep);
}
console.log('Comparacao: export do Supabase (' + E.schema.generated_at + ')  x  Postgres novo (' + N3.generated_at + ')' +
  (ignoreTables.size ? '\n(ignorado no lado novo: ' + [...ignoreTables].join(', ') + ')' : ''));

// colunas: tipo/nulidade/default por coluna + ordem das colunas dentro de cada tabela (pos absoluto e ignorado)
console.log('\n== Schema (parte 3)');
section('columns', E.schema.columns, N3.columns, (r) => r.table + '.' + r.column, ['pos']);
const orderOf = (cols) => { const o = {}; cols.slice().sort((a, b) => a.pos - b.pos).forEach((c) => (o[c.table] = (o[c.table] || []).concat(c.column))); return o; };
const o1 = orderOf(E.schema.columns), o2 = orderOf(N3.columns);
const badOrder = Object.keys(o1).filter((t) => JSON.stringify(o1[t]) !== JSON.stringify(o2[t]));
totalDiffs += badOrder.length;
console.log((badOrder.length ? '  DIFERE ' : '  OK     ') + 'ordem das colunas'.padEnd(22) + ' tabelas com ordem diferente: ' + badOrder.length + (badOrder.length ? ' (' + badOrder.slice(0, 5).join(',') + ')' : ''));
section('constraints', E.schema.constraints, N3.constraints, (r) => r.table + '.' + r.name, []);
section('indexes', E.schema.indexes, N3.indexes, (r) => r.table + '.' + r.name, []);
section('views', E.schema.views, N3.views, (r) => r.kind + '.' + r.name, []);

console.log('\n== Logica e seguranca (parte 2)');
section('functions', E.auditoria.functions, N2.functions, (r) => r.name + '(' + r.args + ')', ['owner']);
const trg = (a) => a.filter((t) => t.schema === 'public' || t.schema === 'auth');
section('triggers (public+auth)', trg(E.auditoria.triggers), trg(N2.triggers), (r) => r.schema + '.' + r.table + '.' + r.trigger, []);
const pub = (a) => a.filter((r) => r.schema === 'public');
section('policies (public)', pub(E.auditoria.policies), pub(N2.policies), (r) => r.table + '.' + r.policy, []);
section('rls + privilegios', pub(E.auditoria.rls_status), pub(N2.rls_status), (r) => r.table, []);

console.log('\n' + (totalDiffs === 0 ? 'RESULTADO: IDENTICO. O baseline reproduz o catalogo do Supabase sem nenhuma diferenca.' : 'RESULTADO: ' + totalDiffs + ' diferenca(s). Veja acima.'));
process.exit(totalDiffs === 0 ? 0 : 1);
