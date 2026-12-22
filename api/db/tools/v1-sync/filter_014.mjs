// Tira da 014 gerada (ou da .down) o que fica de fora de proposito, e acerta as contagens dos titulos das secoes:
//  - as tabelas _seed_traco_vivo, backup_templates_json e extracao_matriz (a 012 as apagou);
//  - o Bloco 36 (REVOKE/GRANT SELECT de profiles e clients para anon/authenticated): decisao do Ralph, fica na API.
// uso: node filter_014.mjs arquivo.sql   (reescreve o arquivo; imprime o que tirou)
import fs from 'node:fs';

const file = process.argv[2];
if (!file) { console.error('uso: node filter_014.mjs arquivo.sql'); process.exit(1); }

const TABLES = ['_seed_traco_vivo', 'backup_templates_json', 'extracao_matriz'];
const tableRe = new RegExp(`public\\.(${TABLES.join('|')})\\b`);
const bloco36Re = /^(REVOKE|GRANT) SELECT ON public\.(clients|profiles) (FROM|TO) (anon|authenticated);$/;

const lines = fs.readFileSync(file, 'utf8').split('\n');
const out = [];
const removed = [];
for (let i = 0; i < lines.length; i++) {
  let ln = lines[i];
  // DROP TABLE com varias tabelas numa linha so: tira so os nomes da lista
  const dropList = /^DROP TABLE (.+?)( CASCADE)?;$/.exec(ln);
  if (dropList && dropList[1].includes(',')) {
    const names = dropList[1].split(/\s*,\s*/);
    const keep = names.filter((n) => !tableRe.test(n));
    names.filter((n) => tableRe.test(n)).forEach((n) => removed.push('DROP TABLE ' + n));
    if (keep.length === 0) continue;
    ln = `DROP TABLE ${keep.join(', ')}${dropList[2] ?? ''};`;
    out.push(ln);
    continue;
  }
  // CREATE/DROP TABLE de varias linhas: vai ate a linha que fecha com ");"
  if (/^(CREATE|DROP) TABLE /.test(ln) && tableRe.test(ln)) {
    let j = i;
    if (ln.trimEnd().endsWith('(')) while (j < lines.length && !/^\);\s*$/.test(lines[j])) j++;
    removed.push(lines.slice(i, j + 1).join(' ').replace(/\s+/g, ' ').slice(0, 90));
    i = j;
    continue;
  }
  if (tableRe.test(ln) || bloco36Re.test(ln)) { removed.push(ln.slice(0, 90)); continue; }
  out.push(ln);
}

// as contagens dos titulos: "-- ---- titulo (N)" = statements ate o proximo titulo
for (let i = 0; i < out.length; i++) {
  const m = /^(-- ---- [^(]+) \((\d+)\)$/.exec(out[i]);
  if (!m) continue;
  let n = 0;
  for (let j = i + 1; j < out.length && !out[j].startsWith('-- ---- '); j++) {
    const s = out[j];
    if (/^(CREATE|ALTER|DROP|GRANT|REVOKE|COMMENT|DO \$mig\$)/.test(s)) n++;
  }
  out[i] = `${m[1]} (${n})`;
}

fs.writeFileSync(file, out.join('\n'), 'utf8');
console.log(`tirados ${removed.length}:`);
for (const r of removed) console.log('  ' + r);
