#!/usr/bin/env node
'use strict';
/*
 * Imita a API de Storage do Supabase (so o GET de objeto) para ensaiar "files-fetch" sem o Supabase:
 *   GET /storage/v1/object/<bucket>/<caminho>   com  Authorization: Bearer <chave>  -> o arquivo de <raiz>/<bucket>/<caminho>
 *
 *   node mock-storage.cjs --root <pasta> [--port 54321] [--key rehearsal-key]
 */
const fs = require('fs');
const http = require('http');
const path = require('path');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const root = path.resolve(opt('root', '.'));
const port = Number(opt('port', '54321'));
const key = opt('key', 'rehearsal-key');

http.createServer((req, res) => {
  const auth = req.headers.authorization || '';
  if (auth !== 'Bearer ' + key || req.headers.apikey !== key) { res.writeHead(401).end('{"error":"Unauthorized"}'); return; }
  const m = /^\/storage\/v1\/object\/(.+)$/.exec(decodeURIComponent((req.url || '').split('?')[0]));
  if (!m) { res.writeHead(404).end('{"error":"not found"}'); return; }
  const file = path.resolve(root, m[1]);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404).end('{"error":"Object not found"}'); return; }
  res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log('mock-storage em http://127.0.0.1:' + port + ' raiz ' + root));
