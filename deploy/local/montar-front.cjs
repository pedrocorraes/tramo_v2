#!/usr/bin/env node
'use strict';
/*
 * Monta o front (app e painel) para a HOSPEDAGEM de sites, falando com a API em outro endereco.
 *
 *   node montar-front.cjs --api https://api-homolog.exemplo.com.br --dest <pasta> [--homologacao]
 *
 * <pasta>/site      o que vai para a pasta do subdominio (app, painel/, .htaccess, tramo-front.txt)
 * <pasta>/arquivos.txt   os arquivos na ORDEM de envio: os com hash no nome primeiro e o index.html por ultimo, para quem
 *                        estiver usando o sistema nunca receber uma pagina que aponta para arquivo que ainda nao chegou.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const REPO = path.resolve(__dirname, '..', '..');
const args = { homologacao: false };
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--homologacao') args.homologacao = true;
  else args[process.argv[i].replace(/^--/, '')] = process.argv[++i];
}
const api = String(args.api || '').replace(/\/+$/, '');
const dest = args.dest ? path.resolve(args.dest) : '';
const say = (m) => console.log(m);
function fail(m) { console.error('ERRO: ' + m); process.exit(1); }
// http so para o ensaio neste computador
if (!/^https:\/\/[a-z0-9.-]+$/.test(api) && !/^http:\/\/127\.0\.0\.1:\d+$/.test(api)) fail('informe --api https://<endereco da API>.');
if (!dest) fail('informe --dest <pasta>.');

function build(dir, env) {
  say('== Montando ' + path.basename(dir));
  if (!fs.existsSync(path.join(dir, 'node_modules'))) fail('faltam as dependencias: rode "npm ci" em ' + dir);
  const r = spawnSync(process.execPath, [path.join(dir, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--mode', 'vps'],
    { cwd: dir, encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 1 << 28 });
  if (r.status !== 0) { say((r.stdout + r.stderr).split('\n').slice(-20).join('\n')); fail('o build de ' + path.basename(dir) + ' falhou.'); }
  return path.join(dir, 'dist');
}
const read = (f) => fs.readFileSync(f, 'utf8');
function walk(root, rel = '') {
  return fs.readdirSync(path.join(root, rel), { withFileTypes: true }).flatMap((e) => {
    const p = rel ? rel + '/' + e.name : e.name;
    return e.isDirectory() ? walk(root, p) : [p];
  });
}

const app = build(path.join(REPO, 'app'), { VITE_API_URL: api, VITE_ADMIN_API_URL: api + '/admin-api/v1' });
const painel = build(path.join(REPO, 'painel'), { VITE_ADMIN_API_URL: api + '/admin-api/v1' });

// o .env.local do desenvolvimento nao pode ter vencido o endereco informado
for (const [nome, dir] of [['app', app], ['painel', painel]]) {
  const js = walk(dir).filter((f) => f.endsWith('.js')).map((f) => read(path.join(dir, f)));
  if (!js.some((t) => t.includes(api))) fail('o build do ' + nome + ' nao recebeu o endereco da API.');
  if (api.startsWith('https') && js.some((t) => /127\.0\.0\.1:9[13]00/.test(t))) fail('o build do ' + nome + ' ainda aponta para o computador local.');
}

const inline = [...read(path.join(app, 'index.html')).matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map((m) => "'sha256-" + crypto.createHash('sha256').update(m[1].replace(/\r\n/g, '\n')).digest('base64') + "'");
if (inline.length !== 1) fail('esperava 1 script no corpo do index.html, achei ' + inline.length + '.');
if (/<script>/.test(read(path.join(painel, 'index.html')))) fail('o index.html do painel tem script no corpo: a CSP o bloquearia.');

const site = path.join(dest, 'site');
fs.rmSync(dest, { recursive: true, force: true });
fs.mkdirSync(site, { recursive: true });
fs.cpSync(app, site, { recursive: true });
fs.cpSync(painel, path.join(site, 'painel'), { recursive: true });
// o navegador calcula o hash do que recebe: o index.html vai com fim de linha LF
for (const f of ['index.html', 'painel/index.html']) fs.writeFileSync(path.join(site, f), read(path.join(site, f)).replace(/\r\n/g, '\n'));

const csp = (extra) => ["default-src 'self'", ...extra, "style-src 'self' 'unsafe-inline'", "font-src 'self' data:",
  "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'"].join('; ');
const headers = (policy) => [
  '<IfModule mod_headers.c>',
  `  Header set Content-Security-Policy "${policy}"`,
  '  Header set Strict-Transport-Security "max-age=31536000"',
  '  Header set X-Content-Type-Options "nosniff"',
  '  Header set Referrer-Policy "no-referrer"',
  '  Header set X-Frame-Options "DENY"',
  '  Header set Permissions-Policy "camera=(), microphone=(), geolocation=()"',
  // a homologacao nao aparece em buscador
  ...(args.homologacao ? ['  Header set X-Robots-Tag "noindex, nofollow"'] : []),
  '  <Files "index.html">',
  '    Header set Cache-Control "no-store"',
  '  </Files>',
  '</IfModule>'];
const rewrite = (index, extra = []) => [
  'Options -Indexes',
  'DirectoryIndex index.html',
  '<IfModule mod_rewrite.c>',
  '  RewriteEngine On',
  '  RewriteCond %{HTTPS} !=on',
  '  RewriteCond %{HTTP:X-Forwarded-Proto} !=https',
  '  RewriteCond %{HTTP_HOST} !^(localhost|127\\.0\\.0\\.1)',
  '  RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]',
  ...extra,
  '  RewriteCond %{REQUEST_FILENAME} !-f',
  '  RewriteCond %{REQUEST_FILENAME} !-d',
  `  RewriteRule ^ ${index} [L]`,
  '</IfModule>'];
const write = (f, lines) => fs.writeFileSync(path.join(site, f), lines.join('\n') + '\n');

// img-src https: os itens dos projetos guardam enderecos de fotos de lojas (outros sites)
const appCsp = csp([`script-src 'self' ${inline[0]}`, `img-src 'self' data: blob: https: ${api}`,
  `connect-src 'self' ${api} https://viacep.com.br`, `frame-src 'self' ${api}`]);
write('.htaccess', ['# Gerado por deploy/local/montar-front.cjs', ...rewrite('/index.html', ['  RewriteCond %{REQUEST_URI} !^/assets/']), ...headers(appCsp)]);
const painelCsp = csp(["script-src 'self'", "img-src 'self' data:", `connect-src 'self' ${api}`]);
write('painel/.htaccess', ['# Gerado por deploy/local/montar-front.cjs', ...rewrite('/painel/index.html'), ...headers(painelCsp),
  '<IfModule mod_headers.c>', '  Header set Cache-Control "no-store"', '  Header set X-Robots-Tag "noindex, nofollow"', '</IfModule>']);
const imutavel = ['<IfModule mod_headers.c>', '  Header set Cache-Control "public, max-age=31536000, immutable"', '</IfModule>'];
for (const d of ['assets', 'painel/assets']) write(d + '/.htaccess', d === 'painel/assets' ? ['RewriteEngine Off', ...imutavel] : imutavel);
// os arquivos de marca em assets/ nao tem hash no nome: cache curto
if (fs.existsSync(path.join(site, 'assets', 'brand'))) write('assets/brand/.htaccess', ['<IfModule mod_headers.c>', '  Header set Cache-Control "public, max-age=3600"', '</IfModule>']);
write('tramo-front.txt', ['api=' + api, 'montado=' + new Date().toISOString()]);

const peso = (f) => (f === 'index.html' ? 5 : f === 'painel/index.html' ? 4 : f.endsWith('.htaccess') ? 3 : /(^|\/)assets\//.test(f) ? 1 : 2);
const arquivos = walk(site).sort((a, b) => peso(a) - peso(b) || a.localeCompare(b));
fs.writeFileSync(path.join(dest, 'arquivos.txt'), arquivos.join('\n') + '\n');
say(arquivos.length + ' arquivos para a hospedagem.');
say('FRONT PRONTO');
