const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dir = process.argv[2];
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  console.log('inline: sha256-' + crypto.createHash('sha256').update(m[1]).digest('base64'));
}
const ext = [...html.matchAll(/(?:src|href)="(https?:[^"]+)"/g)].map((x) => x[1]);
console.log('externos no html: ' + (ext.join(' ') || 'nenhum'));
const assets = path.join(dir, 'assets');
const hosts = new Set();
for (const f of fs.readdirSync(assets)) {
  if (!/\.(css|js)$/.test(f)) continue;
  const t = fs.readFileSync(path.join(assets, f), 'utf8');
  for (const m of t.matchAll(/https:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) hosts.add(m[1]);
}
console.log('hosts citados nos assets: ' + [...hosts].sort().join(' '));
