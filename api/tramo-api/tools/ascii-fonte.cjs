'use strict';
// Converte todo caractere nao ASCII dos fontes Delphi em escape (barra, u e 4 digitos hexa). O Pt() da API decodifica em
// tempo de execucao. Fonte sem BOM e lido como ANSI pelo compilador: acento literal viraria mojibake.
const fs = require('fs');
const path = require('path');
const dir = process.argv[2];
let total = 0;
for (const f of fs.readdirSync(dir).filter((x) => /^(Tramo.*|WebModuleU)\.pas$|\.dpr$/.test(x))) {
  const p = path.join(dir, f);
  const s = fs.readFileSync(p, 'utf8');
  let n = 0;
  const out = s.replace(/[^\x00-\x7f]/g, (c) => { n++; return '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'); });
  if (n) { fs.writeFileSync(p, out); console.log(f.padEnd(28) + n + ' caractere(s) convertido(s)'); total += n; }
}
console.log('total: ' + total);
const left = fs.readdirSync(dir).filter((x) => /\.(pas|dpr)$/.test(x)).filter((x) => /[^\x00-\x7f]/.test(fs.readFileSync(path.join(dir, x), 'utf8')));
console.log('arquivos .pas/.dpr com byte nao ASCII restante: ' + (left.join(', ') || 'nenhum'));
