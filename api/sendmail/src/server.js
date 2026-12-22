'use strict';

const crypto = require('node:crypto');
const http = require('node:http');
const { HttpError } = require('./errors');
const { loadConfig } = require('./config');
const { createLogger } = require('./log');
const mail = require('./mail');

const VERSION = require('../package.json').version;

function sha256(text) {
  return crypto.createHash('sha256').update(text).digest();
}

/** Cria o servidor HTTP. `deps` existe para os testes poderem trocar log e envio. */
function createServer(cfg, deps = {}) {
  const log = deps.log || createLogger();
  const sendMessage = deps.sendMessage || mail.sendMessage;
  const verifyConnection = deps.verifyConnection || mail.verifyConnection;

  const keyDigests = cfg.apiKeys.map(sha256);
  const windows = new Map();      // id da chave -> { count, resetAt }  (limite por minuto)
  const failures = new Map();     // ip -> { count, resetAt }           (tentativas com chave errada)
  let inFlight = 0;

  /** Compara com TODAS as chaves, sem parar na primeira (tempo constante). Devolve o id da chave ou null. */
  function authenticate(req) {
    let candidate = req.headers['x-api-key'];
    if (!candidate) {
      const h = req.headers.authorization || '';
      if (/^bearer /i.test(h)) candidate = h.slice(7).trim();
    }
    if (typeof candidate !== 'string' || candidate === '') return null;
    const digest = sha256(candidate);
    let matched = -1;
    for (let i = 0; i < keyDigests.length; i++) {
      if (crypto.timingSafeEqual(digest, keyDigests[i])) matched = i;
    }
    return matched >= 0 ? keyDigests[matched].toString('hex').slice(0, 8) : null;
  }

  function hit(map, id, limit, now) {
    let w = map.get(id);
    if (!w || w.resetAt <= now) { w = { count: 0, resetAt: now + 60_000 }; map.set(id, w); }
    w.count += 1;
    return { over: w.count > limit, retryAfter: Math.max(1, Math.ceil((w.resetAt - now) / 1000)) };
  }

  function reply(res, status, payload, extraHeaders) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    });
    res.end(body);
  }

  function replyError(res, err, requestId) {
    if (err instanceof HttpError) {
      const headers = err.extra && err.extra.retryAfter ? { 'Retry-After': String(err.extra.retryAfter) } : undefined;
      const error = { code: err.code, message: err.message };
      if (err.extra && err.extra.smtpResponse) error.smtpResponse = err.extra.smtpResponse;
      return reply(res, err.status, { ok: false, requestId, error }, headers);
    }
    log('error', 'unhandled', { requestId, message: String(err && err.message).slice(0, 200) });
    return reply(res, 500, { ok: false, requestId, error: { code: 'INTERNAL', message: 'Erro interno' } });
  }

  function readJson(req) {
    return new Promise((resolve, reject) => {
      const type = String(req.headers['content-type'] || '').toLowerCase();
      if (!type.includes('application/json')) {
        return reject(new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type deve ser application/json'));
      }
      const declared = Number(req.headers['content-length']);
      if (Number.isFinite(declared) && declared > cfg.maxBodyBytes) {
        return reject(new HttpError(413, 'TOO_LARGE', `Corpo passa de ${cfg.maxBodyBytes} bytes`));
      }
      const chunks = [];
      let size = 0;
      let done = false;
      req.on('data', (chunk) => {
        if (done) return;
        size += chunk.length;
        if (size > cfg.maxBodyBytes) {
          done = true;
          reject(new HttpError(413, 'TOO_LARGE', `Corpo passa de ${cfg.maxBodyBytes} bytes`));
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        if (done) return;
        done = true;
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('nao e objeto');
          resolve(parsed);
        } catch {
          reject(new HttpError(400, 'BAD_JSON', 'O corpo precisa ser um objeto JSON valido'));
        }
      });
      req.on('error', () => { if (!done) { done = true; reject(new HttpError(400, 'BAD_REQUEST', 'Requisicao interrompida')); } });
    });
  }

  async function handle(req, res, requestId) {
    const url = new URL(req.url, 'http://localhost');
    const route = `${req.method} ${url.pathname}`;

    if (route === 'GET /health') {
      return reply(res, 200, { ok: true, status: 'healthy', version: VERSION });
    }
    if (route !== 'POST /v1/send' && route !== 'POST /v1/verify') {
      const known = ['/health', '/v1/send', '/v1/verify'].includes(url.pathname);
      throw new HttpError(known ? 405 : 404, known ? 'METHOD_NOT_ALLOWED' : 'NOT_FOUND', known ? 'Metodo nao permitido' : 'Rota nao encontrada');
    }

    const now = Date.now();
    const ip = req.socket.remoteAddress || 'unknown';
    const fail = failures.get(ip);
    if (fail && fail.resetAt > now && fail.count >= 20) {
      throw new HttpError(429, 'TOO_MANY_FAILURES', 'Muitas tentativas com chave invalida', { retryAfter: Math.ceil((fail.resetAt - now) / 1000) });
    }
    const keyId = authenticate(req);
    if (!keyId) {
      hit(failures, ip, 20, now);
      throw new HttpError(401, 'AUTH_REQUIRED', 'Chave de API ausente ou invalida (cabecalho X-Api-Key)');
    }
    const limited = hit(windows, keyId, cfg.rateLimitPerMin, now);
    if (limited.over) {
      throw new HttpError(429, 'RATE_LIMIT', 'Limite de envios por minuto excedido', { retryAfter: limited.retryAfter });
    }

    // So le o corpo de quem se autenticou.
    const body = await readJson(req);

    if (inFlight >= cfg.maxConcurrentSends) {
      throw new HttpError(503, 'BUSY', 'Servico ocupado; tente de novo em instantes', { retryAfter: 2 });
    }
    inFlight += 1;
    const started = Date.now();
    try {
      if (url.pathname === '/v1/verify') {
        const info = await verifyConnection(body, cfg);
        log('info', 'verify', { requestId, host: info.host, port: info.port, user: info.user, ms: Date.now() - started });
        return reply(res, 200, { ok: true, requestId, tls: info.tls, ms: Date.now() - started });
      }
      const result = await sendMessage(body, cfg);
      const ms = Date.now() - started;
      log('info', 'send', { requestId, host: result.host, port: result.port, user: result.user, toDomains: result.toDomains, messageId: result.messageId, ms });
      return reply(res, 200, {
        ok: true, requestId, messageId: result.messageId, accepted: result.accepted, rejected: result.rejected, response: result.response, ms,
      });
    } catch (err) {
      if (err instanceof HttpError) {
        log('warn', 'failed', { requestId, route, code: err.code, ms: Date.now() - started });
      }
      throw err;
    } finally {
      inFlight -= 1;
    }
  }

  const server = http.createServer((req, res) => {
    const requestId = crypto.randomUUID();
    res.setHeader('X-Request-Id', requestId);
    handle(req, res, requestId).catch((err) => {
      if (res.headersSent) return;
      // O corpo pode nao ter sido lido (401, 413, 429...): fecha a conexao em vez de reaproveita-la.
      res.setHeader('Connection', 'close');
      replyError(res, err, requestId);
    });
  });
  server.headersTimeout = 15_000;
  server.requestTimeout = 90_000;
  server.keepAliveTimeout = 5_000;
  return server;
}

function main() {
  let cfg;
  try {
    cfg = loadConfig();
  } catch (err) {
    process.stderr.write(`ERRO de configuracao: ${err.message}\n`);
    process.exit(1);
  }
  const log = createLogger();
  const server = createServer(cfg, { log });
  server.listen(cfg.port, cfg.host, () => {
    log('info', 'listening', {
      host: cfg.host, port: cfg.port, version: VERSION, keys: cfg.apiKeys.length, ehloName: cfg.ehloName,
      dkim: cfg.dkim ? `${cfg.dkim.domainName}/${cfg.dkim.keySelector}` : null,
      allowPrivateSmtp: cfg.allowPrivateSmtp, allowInsecureSmtp: cfg.allowInsecureSmtp,
    });
  });
  // O nome do EHLO precisa ser um nome completo (FQDN) que bata com o DNS reverso do IP de saida; "0907fc6326e1" (o
  // hostname do container) faz Hotmail/Outlook e outros desconfiarem. So avisa: relays autenticados (SES, Brevo...) nao ligam.
  if (!cfg.allowPrivateSmtp && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(cfg.ehloName)) {
    log('warn', 'ehlo_not_fqdn', {
      ehloName: cfg.ehloName,
      hint: 'defina EHLO_NAME com o nome completo (ex.: mail.seudominio.com.br) que o DNS reverso do IP de saida devolve',
    });
  }
  // Parada graciosa: para de aceitar, deixa terminar o que esta em andamento (ate 15 s).
  const stop = (signal) => {
    log('info', 'stopping', { signal });
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 15_000).unref();
  };
  process.on('SIGTERM', () => stop('SIGTERM'));
  process.on('SIGINT', () => stop('SIGINT'));
}

if (require.main === module) main();

module.exports = { createServer };
