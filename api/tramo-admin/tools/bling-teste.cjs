#!/usr/bin/env node
'use strict';
/*
 * Ferramenta de TESTE da API do Bling (v3). Descartavel: nao faz parte do produto e nao e a Etapa 6.
 * Serve para ler o que o Bling espera (servicos, formas de pagamento, configuracoes de NFS-e) antes de programar a emissao.
 *
 * So le (GET). Nao existe comando que crie nota: uma nota criada pela API pode virar documento fiscal de verdade.
 *
 *   node bling-teste.cjs auth            autoriza o aplicativo (ver abaixo) e guarda os tokens
 *   node bling-teste.cjs get /nfse/configuracoes
 *   node bling-teste.cjs status          diz se ha token e ate quando vale (nao mostra o token)
 *
 * Credenciais: ADMIN_BLING_CLIENT_ID e ADMIN_BLING_CLIENT_SECRET, lidas de api/tramo-api/.env (fora do git).
 * Tokens: api/tramo-admin/tools/.bling-tokens.json (fora do git). Nada disso e impresso.
 *
 * Autorizacao: o Bling devolve o navegador para o endereco de retorno do aplicativo com ?code=...&state=... e o code vale
 * poucos segundos. Dois jeitos, os dois ficam ligados ao mesmo tempo:
 *   a) o endereco de retorno e http://localhost:9302/bling/callback  -> o receptor local pega sozinho;
 *   b) outro endereco (ex.: https://www.digitalti.com.br) -> a pagina pode dar "nao encontrada", mas o ENDERECO da barra do
 *      navegador traz o code. Copie esse endereco inteiro e cole em tools/bling-retorno.txt (e salve): a ferramenta
 *      fica de olho nesse arquivo.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const ENV_FILE = path.join(ROOT, 'api', 'tramo-api', '.env');
const TOKENS = path.join(__dirname, '.bling-tokens.json');
const RETORNO = path.join(__dirname, 'bling-retorno.txt');
const PORT = 9302;
const OAUTH = 'https://www.bling.com.br/Api/v3/oauth';
const API = 'https://api.bling.com.br/Api/v3';

function lerEnv() {
  const out = {};
  for (const l of fs.readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(l);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}
const env = lerEnv();
const ID = env.ADMIN_BLING_CLIENT_ID || '';
const SECRET = env.ADMIN_BLING_CLIENT_SECRET || '';
if (!ID || !SECRET) { console.error('Faltam ADMIN_BLING_CLIENT_ID e ADMIN_BLING_CLIENT_SECRET em api/tramo-api/.env'); process.exit(2); }

const basic = 'Basic ' + Buffer.from(ID + ':' + SECRET).toString('base64');

async function pedirToken(form) {
  const res = await fetch(OAUTH + '/token', {
    method: 'POST',
    headers: { Authorization: basic, 'Content-Type': 'application/x-www-form-urlencoded', Accept: '1.0' },
    body: new URLSearchParams(form).toString(),
  });
  const txt = await res.text();
  let j = null;
  try { j = JSON.parse(txt); } catch (e) { /* nao e JSON */ }
  if (!res.ok || !j || !j.access_token) {
    const msg = j && (j.error && (j.error.description || j.error.type || j.error) || j.error_description) || txt.slice(0, 200);
    throw new Error('O Bling recusou o token (' + res.status + '): ' + (typeof msg === 'string' ? msg : JSON.stringify(msg)));
  }
  const t = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (Number(j.expires_in) || 21600) * 1000 - 60000, scope: j.scope || '' };
  fs.writeFileSync(TOKENS, JSON.stringify(t, null, 2));
  return t;
}

async function tokenValido() {
  if (!fs.existsSync(TOKENS)) throw new Error('Sem token. Rode: node bling-teste.cjs auth');
  let t = JSON.parse(fs.readFileSync(TOKENS, 'utf8'));
  if (Date.now() >= t.expires_at) t = await pedirToken({ grant_type: 'refresh_token', refresh_token: t.refresh_token });
  return t;
}

async function auth() {
  const state = crypto.randomBytes(16).toString('hex');
  const url = `${OAUTH}/authorize?response_type=code&client_id=${ID}&state=${state}`;
  fs.writeFileSync(RETORNO, '');
  let feito = false;
  async function trocar(code, origem) {
    if (feito) return 'ja feito';
    feito = true;
    try {
      const t = await pedirToken({ grant_type: 'authorization_code', code });
      console.log(`AUTORIZADO (${origem}). Token guardado; vale ate ${new Date(t.expires_at).toLocaleString('pt-BR')} e se renova sozinho.`);
      console.log('Escopos:', t.scope || '(o Bling nao informou)');
      return 'ok';
    } catch (e) {
      console.log('FALHOU: ' + e.message + '  (o code vale poucos segundos: rode de novo e seja mais rapido)');
      return 'falhou';
    } finally {
      setTimeout(() => process.exit(0), 300);
    }
  }
  function doEndereco(endereco, origem) {
    let u;
    try { u = new URL(endereco); } catch (e) { return null; }
    const code = u.searchParams.get('code');
    if (!code) return null;
    if (u.searchParams.get('state') && u.searchParams.get('state') !== state) { console.log('O state do endereco nao e o desta rodada: ignorado.'); return null; }
    return trocar(code, origem);
  }
  http.createServer(async (req, res) => {
    const r = await doEndereco('http://localhost' + req.url, 'receptor local');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(r ? '<h3>Pronto. Pode fechar esta aba e voltar ao Claude Code.</h3>' : '<h3>Nada a fazer aqui.</h3>');
  }).listen(PORT, '127.0.0.1');
  fs.watchFile(RETORNO, { interval: 200 }, () => {
    const txt = fs.readFileSync(RETORNO, 'utf8').trim();
    if (txt) doEndereco(txt.split(/\s+/).find((x) => x.includes('code=')) || txt, 'arquivo de retorno');
  });
  console.log('Abra este endereco no navegador e autorize (state desta rodada ja esta nele):\n');
  console.log(url + '\n');
  console.log(`Receptor local em http://localhost:${PORT}/bling/callback e arquivo ${RETORNO} em observacao por 10 minutos.`);
  setTimeout(() => { console.log('Tempo esgotado sem autorizacao.'); process.exit(1); }, 10 * 60 * 1000);
}

async function get(caminho) {
  if (!caminho || !caminho.startsWith('/')) throw new Error('Informe o caminho, ex.: /nfse/configuracoes');
  const t = await tokenValido();
  const res = await fetch(API + caminho, { headers: { Authorization: 'Bearer ' + t.access_token, Accept: 'application/json' } });
  const txt = await res.text();
  console.log('HTTP ' + res.status);
  try { console.log(JSON.stringify(JSON.parse(txt), null, 2).slice(0, 12000)); } catch (e) { console.log(txt.slice(0, 2000)); }
}

(async () => {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'auth') return auth();
  if (cmd === 'get') return get(arg);
  if (cmd === 'status') {
    if (!fs.existsSync(TOKENS)) return console.log('Sem token.');
    const t = JSON.parse(fs.readFileSync(TOKENS, 'utf8'));
    return console.log('Token guardado; ' + (Date.now() < t.expires_at ? 'vale ate ' : 'VENCIDO (renova sozinho) desde ') + new Date(t.expires_at).toLocaleString('pt-BR') + '; escopos: ' + (t.scope || '?'));
  }
  console.log('Uso: node bling-teste.cjs auth | get /caminho | status');
})().catch((e) => { console.error('ERRO: ' + e.message); process.exit(1); });
