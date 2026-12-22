#!/usr/bin/env node
'use strict';
/*
 * Falha (saida 1) se algum fonte Delphi da API tiver byte nao ASCII. Roda dentro do build.cmd.
 *
 * Por que: o compilador le .pas SEM BOM como ANSI. Um acento literal ("a" com til em UTF-8 = 2 bytes) vira duas letras
 * (mojibake) na mensagem que a API devolve. Regra do projeto: o fonte e ASCII e o texto com acento usa a sequencia
 * barra-u-4-digitos-hexa, que Pt() (TramoUtilU.pas) decodifica em tempo de execucao.
 * Cuidado: ferramentas que gravam arquivos podem converter esses escapes em caracteres reais ao salvar. Se acontecer,
 * rode:  node tools\ascii-fonte.cjs .   (converte de volta para o escape)
 */
const fs = require('fs');
const path = require('path');
const dir = process.argv[2] || path.join(__dirname, '..');
const bad = [];
for (const f of fs.readdirSync(dir).filter((x) => /\.(pas|dpr)$/.test(x))) {
  const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n');
  lines.forEach((l, i) => { if (/[^\x00-\x7f]/.test(l)) bad.push(f + ':' + (i + 1) + '  ' + l.trim().slice(0, 80)); });
}
if (bad.length) {
  console.error('ERRO: fonte Delphi com caractere nao ASCII (vira mojibake na resposta da API):');
  bad.slice(0, 12).forEach((b) => console.error('  ' + b));
  console.error('Corrija com:  node tools\\ascii-fonte.cjs .');
  process.exit(1);
}
console.log('fontes ASCII: ok');
