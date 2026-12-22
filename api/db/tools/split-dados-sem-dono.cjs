#!/usr/bin/env node
'use strict';
/*
 * Separa o resultado de api/supabase-export/sql-editor/parte5_dados_sem_dono.sql em UM CSV POR TABELA.
 *
 * Entrada: o arquivo salvo do SQL Editor. Aceita os formatos em que o painel pode entregar a unica celula
 * (export_json): o JSON puro, o JSON do botao de baixar (lista com export_json) ou o CSV do botao de baixar.
 * Saida: uma pasta com <tabela>.csv e _resumo.csv. Separador ";" e BOM UTF-8 (abre direto no Excel em portugues);
 * --virgula troca o separador por ",".
 *
 * Uso: node split-dados-sem-dono.cjs [entrada] [pasta-de-saida] [--virgula]
 *   entrada padrao: api/supabase-export/out/parte5_dados_sem_dono.json (ou .csv/.txt, o que existir)
 *   saida padrao:   api/supabase-export/out/sem-dono/   (pasta ignorada pelo git: tem dados reais)
 */
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const comma = args.includes('--virgula');
const pos = args.filter((a) => !a.startsWith('--'));
const outBase = path.join(__dirname, '..', '..', 'supabase-export', 'out');
const inFile = pos[0] || ['json', 'csv', 'txt'].map((e) => path.join(outBase, 'parte5_dados_sem_dono.' + e)).find((f) => fs.existsSync(f));
const outDir = pos[1] || path.join(outBase, 'sem-dono');
const SEP = comma ? ',' : ';';

if (!inFile || !fs.existsSync(inFile)) {
  console.error('Arquivo de entrada nao encontrado. Salve o resultado de parte5_dados_sem_dono.sql em ' + path.join(outBase, 'parte5_dados_sem_dono.json') + ' ou passe o caminho.');
  process.exit(2);
}

// ------------------------------------------------------------------ leitura tolerante do formato salvo
function isPayload(o) { return o && typeof o === 'object' && o.part === 'dados_sem_dono' && o.tables; }
function fromCell(v) { // a celula pode vir como texto JSON ou ja como objeto
  const o = typeof v === 'string' ? JSON.parse(v) : v;
  return isPayload(o) ? o : null;
}
function parseCsvFirstCell(text) { // CSV com cabecalho export_json e uma celula entre aspas (aspas duplicadas dentro)
  const m = /^"?export_json"?\r?\n([\s\S]*)$/.exec(text.trim());
  if (!m) return null;
  let cell = m[1].trim();
  if (cell.startsWith('"') && cell.endsWith('"')) cell = cell.slice(1, -1).replace(/""/g, '"');
  return fromCell(cell);
}
function load(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^﻿/, '').trim();
  const tries = [
    () => fromCell(text),
    () => { const j = JSON.parse(text); const row = Array.isArray(j) ? j[0] : j; return row && row.export_json != null ? fromCell(row.export_json) : null; },
    () => { // trecho "export_json": "..." dentro de um texto maior (como o export das partes 1 a 3)
      const key = '"export_json": "', s = text.indexOf(key);
      if (s < 0) return null;
      let e = s + key.length, esc = false;
      for (; e < text.length; e++) { const ch = text[e]; if (esc) { esc = false; continue; } if (ch === '\\') { esc = true; continue; } if (ch === '"') break; }
      return fromCell(JSON.parse('"' + text.slice(s + key.length, e) + '"'));
    },
    () => parseCsvFirstCell(text),
  ];
  for (const t of tries) { try { const r = t(); if (r) return r; } catch (e) { /* tenta o proximo formato */ } }
  throw new Error('nao reconheci o formato de ' + file + ' (esperava a celula export_json de parte5_dados_sem_dono.sql)');
}

// ------------------------------------------------------------------ CSV
function cellText(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}
function csvCell(v) {
  const s = cellText(v);
  return new RegExp('[' + (comma ? ',' : ';') + '"\\r\\n]').test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function csvLine(arr) { return arr.map(csvCell).join(SEP); }
function write(file, lines) { fs.writeFileSync(file, '﻿' + lines.join('\r\n') + '\r\n', 'utf8'); }

let data;
try { data = load(inFile); } catch (e) { console.error('ERRO: ' + e.message); process.exit(1); }
fs.mkdirSync(outDir, { recursive: true });
const summary = [csvLine(['tabela', 'linhas_no_banco', 'linhas_exportadas', 'colunas', 'escritorios_distintos', 'arquivo'])];
let truncated = 0;
for (const [name, t] of Object.entries(data.tables)) {
  if (!/^[A-Za-z0-9_]+$/.test(name)) throw new Error('nome de tabela inesperado: ' + name); // o nome vira nome de arquivo
  // a ordem das colunas vem do banco (ordinal_position); colunas extras eventuais vao no fim
  const cols = [...t.columns, ...[...new Set(t.rows.flatMap((r) => Object.keys(r)))].filter((c) => !t.columns.includes(c))];
  write(path.join(outDir, name + '.csv'), [csvLine(cols), ...t.rows.map((r) => csvLine(cols.map((c) => r[c])))]);
  const offices = cols.includes('office_id') ? new Set(t.rows.map((r) => r.office_id).filter(Boolean)).size : '';
  if (Number(t.total) > t.rows.length) truncated++;
  summary.push(csvLine([name, t.total, t.rows.length, cols.length, offices, name + '.csv']));
  console.log((name + '.csv').padEnd(40) + String(t.rows.length).padStart(5) + ' linha(s)' + (Number(t.total) > t.rows.length ? '  ATENCAO: o banco tem ' + t.total : ''));
}
write(path.join(outDir, '_resumo.csv'), summary);
console.log('\n' + Object.keys(data.tables).length + ' CSV(s) + _resumo.csv em ' + outDir + (truncated ? '\nATENCAO: ' + truncated + ' tabela(s) truncada(s) pelo limite de linhas.' : ''));
console.log('Esta pasta tem dados reais e NAO e versionada (out/ esta no .gitignore).');
