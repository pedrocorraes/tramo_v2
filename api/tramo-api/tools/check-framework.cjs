#!/usr/bin/env node
'use strict';
/*
 * O build so segue com o Framework que tem a correcao do Migrate (ACHADOS-DELPHI.md, achado 10): sem ela o TFDScript do
 * FireDAC altera ou descarta SQL das migrations EM SILENCIO ("!~" vira "~", funcoes com chaves somem) e a API sobe com um
 * schema errado sem erro nenhum. Procura as duas linhas da correcao em Fwk.Database.Impl.pas.
 * Uso: node tools\check-framework.cjs [raiz do Framework]   (padrao: ..\..\..\Framework, ou a variavel FRAMEWORK)
 */
const fs = require('fs');
const path = require('path');

const root = process.argv[2] || process.env.FRAMEWORK || path.join(__dirname, '..', '..', '..', '..', 'Framework');
const file = path.join(root, 'src', 'infra', 'Fwk.Database.Impl.pas');
let text;
try {
  text = fs.readFileSync(file, 'utf8');
} catch (e) {
  console.error('ERRO: nao achei ' + file + ' (defina FRAMEWORK com a raiz do Framework)');
  process.exit(1);
}
const needed = [/ScriptOptions\.MacroExpand\s*:=\s*False/i, /ResourceOptions\.EscapeExpand\s*:=\s*False/i];
const missing = needed.filter((re) => !re.test(text));
if (missing.length) {
  console.error('ERRO: o Framework em ' + root + ' NAO tem a correcao do Migrate (MacroExpand/EscapeExpand := False).');
  console.error('Sem ela as migrations sao aplicadas alteradas, sem erro. Ver docs\ACHADOS-DELPHI.md, achado 10.');
  process.exit(1);
}
console.log('framework: correcao do Migrate presente');
