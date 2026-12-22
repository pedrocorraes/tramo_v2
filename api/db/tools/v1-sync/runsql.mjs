// roda um .sql (estilo psql, sem as meta-linhas que começam com barra invertida) num banco PGlite,
// um statement por vez, mostrando os NOTICE. Para no primeiro erro (código de saída 1).
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';

const [dir, file, flag] = process.argv.slice(2);
const TX = flag === '--tx';
const db = new PGlite(dir);
await db.exec('SET search_path = "$user", public, extensions');
const BS = String.fromCharCode(92);
const lines = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').split('\n').filter((l) => !l.startsWith(BS));
let buf = [], start = 1, inDollar = null, n = 0;
if (TX) await db.exec('BEGIN');
for (let i = 0; i < lines.length; i++) {
  const l = lines[i];
  if (!buf.length) start = i + 1;
  buf.push(l);
  const code = inDollar === null ? l.replace(/--.*$/, '') : l;
  for (const m of code.matchAll(/\$[A-Za-z_]*\$/g)) inDollar = inDollar === null ? m[0] : (inDollar === m[0] ? null : inDollar);
  if (inDollar === null && /;\s*$/.test(code)) {
    const sql = buf.join('\n'); buf = [];
    if (!sql.replace(/--.*$/gm, '').trim()) continue;
    try {
      await db.query(sql, [], { onNotice: (m) => console.log('  ' + m.message) });
      n++;
    } catch (e) {
      console.log('ERRO (linha ' + start + '): ' + e.message);
      process.exit(1);
    }
  }
}
if (TX) await db.exec('COMMIT');
console.log('fim: ' + n + ' statements');
await db.close();
