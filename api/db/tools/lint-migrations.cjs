#!/usr/bin/env node
'use strict';
/*
 * Lint das migrations para o Migrate do Framework (TFDScript do FireDAC).
 *
 * O FireDAC pre-processa o texto do script e ALTERA OU DESCARTA statements SEM DAR ERRO (o Migrate ainda
 * diz "aplicadas"). Medido por ida e volta (aplicar pelo Migrate e ler de volta do catalogo):
 *
 *   R1  { ou } dentro de texto entre dolares ($$, $function$, $tag$): o statement inteiro some (ou e cortado).
 *   R2  "!" seguido de ~ ! ou letra/digito (!~  !~~  !~*  !nome  !!): o "!" e removido. `a !~ 'x'` vira
 *       `a ~ 'x'` e a logica INVERTE. Vale tambem dentro de strings.
 *   R3  "&" seguido de letra/digito/_ (&nome  &1): some junto com o nome (macro do FireDAC).
 *
 * Passam intactos: != && ? ?| :nome :30 @> # % \ " acentos e '{}' em aspas simples FORA de funcao.
 * Comentarios de topo (-- e bloco) sao ignorados; dentro de funcao um comentario com chave tambem derruba (R1).
 *
 * Contorno: emitir o statement como SQL dinamico com os caracteres recompostos por chr()
 * (ver guard() em generate-baseline.cjs). Mais seguro ainda: aplicar tambem pelo Migrate num banco de teste e
 * comparar o catalogo (verify-baseline.ps1 -ViaDelphi).
 *
 * Uso: node lint-migrations.cjs [pasta-ou-arquivo ...]   (padrao: ../migrations)
 * Saida: 0 = ok, 1 = ha violacao.
 */
const fs = require('fs');
const path = require('path');

const targets = process.argv.slice(2);
if (!targets.length) targets.push(path.join(__dirname, '..', 'migrations'));

const files = [];
for (const t of targets) {
  const st = fs.statSync(t);
  if (st.isDirectory()) {
    for (const f of fs.readdirSync(t).sort()) if (f.endsWith('.sql')) files.push(path.join(t, f));
  } else files.push(t);
}

// Percorre o SQL e devolve: o codigo sem os comentarios de topo (mesmas posicoes, comentario vira espaco)
// e as regioes entre dolares.
function scan(sql) {
  const regions = [];
  const chars = sql.split('');
  const blank = (from, to) => { for (let k = from; k < to; k++) if (chars[k] !== '\n') chars[k] = ' '; };
  let i = 0;
  while (i < sql.length) {
    const c = sql[i], n = sql[i + 1];
    if (c === '-' && n === '-') { const e = sql.indexOf('\n', i); const end = e < 0 ? sql.length : e; blank(i, end); i = end; continue; }
    if (c === '/' && n === '*') { const e = sql.indexOf('*/', i + 2); const end = e < 0 ? sql.length : e + 2; blank(i, end); i = end; continue; }
    if (c === "'") { // literal; '' e o escape
      i++;
      while (i < sql.length) { if (sql[i] === "'") { if (sql[i + 1] === "'") { i += 2; continue; } i++; break; } i++; }
      continue;
    }
    if (c === '$') {
      const m = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i, i + 80));
      if (m) {
        const tag = m[0];
        const end = sql.indexOf(tag, i + tag.length);
        const stop = end < 0 ? sql.length : end;
        regions.push({ tag, from: i + tag.length, to: stop });
        i = end < 0 ? sql.length : end + tag.length;
        continue;
      }
    }
    i++;
  }
  return { code: chars.join(''), regions };
}

const lineOf = (text, pos) => text.slice(0, pos).split('\n').length;
let bad = 0;
const report = (file, line, msg) => { console.log('X ' + path.basename(file) + ':' + line + ' ' + msg); bad++; };

for (const file of files) {
  const sql = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const { code, regions } = scan(sql);
  // R1: chaves dentro de texto entre dolares (usa o texto ORIGINAL: comentario dentro de funcao conta)
  for (const r of regions) {
    const k = sql.slice(r.from, r.to).search(/[{}]/);
    if (k >= 0) report(file, lineOf(sql, r.from + k), 'R1 chave dentro de texto entre dolares ' + r.tag + ' - o FireDAC descarta o statement em silencio');
  }
  // R2 / R3: no codigo (comentarios de topo removidos)
  let m;
  const r2 = /!(?![=\s'"]|$)/g;
  while ((m = r2.exec(code))) report(file, lineOf(code, m.index), 'R2 "!" antes de "' + code[m.index + 1] + '" - o FireDAC remove o "!" (a logica de !~ inverte)');
  const r3 = /&(?![&\s'"]|$)/g;
  while ((m = r3.exec(code))) report(file, lineOf(code, m.index), 'R3 "&" antes de "' + code[m.index + 1] + '" - o FireDAC trata como macro e apaga o trecho');
}
console.log(bad ? bad + ' violacao(oes) em ' + files.length + ' arquivo(s).' : 'OK: ' + files.length + ' arquivo(s), sem R1/R2/R3.');
process.exit(bad ? 1 : 0);
