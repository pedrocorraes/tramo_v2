'use strict';

const nodemailer = require('nodemailer');
const addressparser = require('nodemailer/lib/addressparser');
const { convert } = require('html-to-text');
const { HttpError } = require('./errors');
const { parseSmtpUrl } = require('./smtp-url');
const { resolveSmtpHost } = require('./net-guard');
const { scrub } = require('./log');

// Endereco pratico (ASCII; dominio internacionalizado deve vir em punycode). Local ate 64, total ate 254.
const ADDR_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;

function badRequest(code, message) {
  return new HttpError(400, code, message);
}

/** Aceita "a@b.com", "Nome <a@b.com>" ou uma lista disso. Recusa quebra de linha (injecao de cabecalho). */
function parseAddresses(value, field, max) {
  const items = Array.isArray(value) ? value : (typeof value === 'string' ? [value] : null);
  if (!items || items.length === 0) throw badRequest('BAD_RECIPIENT', `"${field}" deve ser um e-mail ou uma lista de e-mails`);
  if (items.length > max) throw badRequest('TOO_MANY_RECIPIENTS', `"${field}" aceita no maximo ${max} destinatarios`);
  return items.map((item) => parseOneAddress(item, field));
}

function parseOneAddress(item, field) {
  if (typeof item !== 'string' || item.length > 320 || /[\r\n\0]/.test(item)) {
    throw badRequest('BAD_RECIPIENT', `"${field}" contem um valor invalido`);
  }
  const parsed = addressparser(item);
  if (parsed.length !== 1 || parsed[0].group || typeof parsed[0].address !== 'string'
    || parsed[0].address.length > 254 || !ADDR_RE.test(parsed[0].address)) {
    throw badRequest('BAD_RECIPIENT', `"${field}" contem um e-mail invalido`);
  }
  return { name: parsed[0].name || '', address: parsed[0].address };
}

function domainOf(address) {
  return address.slice(address.lastIndexOf('@') + 1).toLowerCase();
}

function textFromHtml(html) {
  return convert(html, {
    wordwrap: 78,
    selectors: [
      { selector: 'a', options: { hideLinkHrefIfSameAsText: true, linkBrackets: ['(', ')'] } },
      { selector: 'img', format: 'skip' },
      { selector: 'h1', options: { uppercase: false } },
      { selector: 'h2', options: { uppercase: false } },
      { selector: 'h3', options: { uppercase: false } },
      { selector: 'table', options: { uppercaseHeaderCells: false } },
    ],
  });
}

/** Valida o corpo do pedido e devolve a mensagem pronta para o nodemailer. */
function buildMessage(body, smtp, cfg) {
  const to = parseAddresses(body.to, 'to', cfg.maxRecipients);

  if (typeof body.subject !== 'string' || body.subject.trim() === '' || body.subject.length > 250 || /[\r\n\0]/.test(body.subject)) {
    throw badRequest('BAD_SUBJECT', '"subject" e obrigatorio (ate 250 caracteres, sem quebra de linha)');
  }
  if (typeof body.html !== 'string' || body.html.trim() === '') throw badRequest('BAD_HTML', '"html" e obrigatorio');
  if (Buffer.byteLength(body.html) > cfg.maxHtmlBytes) {
    throw new HttpError(413, 'TOO_LARGE', `"html" passa de ${cfg.maxHtmlBytes} bytes`);
  }
  if (body.text !== undefined && (typeof body.text !== 'string' || Buffer.byteLength(body.text) > cfg.maxHtmlBytes)) {
    throw badRequest('BAD_TEXT', '"text" deve ser texto (e nao passar do limite de tamanho)');
  }

  let from;
  if (body.from !== undefined) {
    from = parseOneAddress(body.from, 'from');
  } else if (smtp.user && ADDR_RE.test(smtp.user)) {
    from = { name: '', address: smtp.user };
  } else {
    throw badRequest('FROM_REQUIRED', '"from" e obrigatorio quando o usuario do SMTP nao e um e-mail');
  }
  const replyTo = body.replyTo !== undefined ? parseOneAddress(body.replyTo, 'replyTo') : undefined;

  return {
    from,
    to,
    replyTo,
    subject: body.subject.trim(),
    html: body.html,
    // Todo e-mail so com HTML pontua mal nos filtros (Hotmail/Outlook entre eles): sempre vai junto uma versao em texto.
    text: body.text !== undefined ? body.text : textFromHtml(body.html),
    xMailer: false, // nao anuncia a biblioteca
    disableFileAccess: true,
    disableUrlAccess: true,
  };
}

function buildTransport(smtp, resolved, cfg, fromAddress) {
  const options = {
    host: resolved.ip,
    port: smtp.port,
    secure: smtp.secure,
    name: cfg.ehloName,
    requireTLS: !smtp.secure && smtp.tlsMode === 'starttls',
    ignoreTLS: !smtp.secure && smtp.tlsMode === 'none',
    tls: {
      ...(resolved.servername ? { servername: resolved.servername } : {}),
      rejectUnauthorized: smtp.verifyCert,
      minVersion: 'TLSv1.2',
    },
    connectionTimeout: cfg.smtpConnectionTimeoutMs,
    greetingTimeout: cfg.smtpGreetingTimeoutMs,
    socketTimeout: cfg.smtpSocketTimeoutMs,
    disableFileAccess: true,
    disableUrlAccess: true,
    logger: false,
  };
  if (smtp.user) options.auth = { user: smtp.user, pass: smtp.pass };
  if (cfg.dkim && fromAddress && domainOf(fromAddress) === cfg.dkim.domainName) options.dkim = cfg.dkim;
  return nodemailer.createTransport(options);
}

/**
 * Traduz o erro do nodemailer em status + codigo estavel. Nunca devolve a senha: o texto passa por scrub().
 * 502 = o servidor SMTP (ou o caminho ate ele) falhou; 422 = ele recusou a mensagem/destinatario; 504 = estourou o tempo.
 */
function classifySmtpError(err, secrets) {
  const detail = scrub(err && err.message, secrets).slice(0, 300);
  const code = err && err.code;
  const rc = err && err.responseCode;
  const response = err && err.response ? scrub(err.response, secrets).slice(0, 300) : undefined;
  const make = (status, errCode, message) => new HttpError(status, errCode, message, { smtpResponse: response || detail });

  if (code === 'EAUTH' || rc === 535 || rc === 534 || rc === 530) {
    return make(502, 'SMTP_AUTH', 'O servidor SMTP recusou o usuario/senha (ou exige outro metodo de autenticacao)');
  }
  if (code === 'ETIMEDOUT' || /time(d)? ?out/i.test(detail)) {
    return make(504, 'SMTP_TIMEOUT', 'O servidor SMTP nao respondeu a tempo');
  }
  if (code === 'ETLS' || /starttls|certificate|self[- ]signed|wrong version number|handshake|ssl routines|tls/i.test(detail)) {
    return make(502, 'SMTP_TLS', 'Falha de TLS com o servidor SMTP (sem STARTTLS, certificado invalido ou protocolo antigo)');
  }
  if (code === 'EENVELOPE' || (rc >= 500 && rc < 600)) {
    return make(422, 'SMTP_REJECTED', 'O servidor SMTP recusou a mensagem ou o destinatario');
  }
  if (rc >= 400 && rc < 500) {
    return make(502, 'SMTP_TEMPORARY', 'O servidor SMTP pediu para tentar de novo mais tarde (limite, lista cinza ou reputacao)');
  }
  if (['ECONNECTION', 'ECONNREFUSED', 'ESOCKET', 'ENOTFOUND', 'EDNS', 'EHOSTUNREACH', 'ECONNRESET', 'ENETUNREACH'].includes(code)) {
    return make(502, 'SMTP_CONNECT', 'Nao foi possivel conectar ao servidor SMTP');
  }
  return make(502, 'SMTP_ERROR', 'Erro ao falar com o servidor SMTP');
}

function withDeadline(promise, ms, onTimeout) {
  let timer;
  const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(onTimeout()), ms); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function deadlineMs(cfg) {
  return cfg.smtpConnectionTimeoutMs + cfg.smtpGreetingTimeoutMs + cfg.smtpSocketTimeoutMs + 5_000;
}

/** Envia uma mensagem. Devolve { messageId, accepted, rejected, response, host, port }. */
async function sendMessage(body, cfg) {
  const smtp = parseSmtpUrl(body.smtp, cfg);
  const message = buildMessage(body, smtp, cfg);
  const resolved = await resolveSmtpHost(smtp.host, cfg);
  const transporter = buildTransport(smtp, resolved, cfg, message.from.address);
  const secrets = [smtp.pass];
  try {
    const info = await withDeadline(
      transporter.sendMail({
        from: message.from.name ? message.from : message.from.address,
        to: message.to.map((a) => (a.name ? a : a.address)),
        replyTo: message.replyTo ? (message.replyTo.name ? message.replyTo : message.replyTo.address) : undefined,
        subject: message.subject,
        html: message.html,
        text: message.text,
        xMailer: message.xMailer,
        disableFileAccess: true,
        disableUrlAccess: true,
      }),
      deadlineMs(cfg),
      () => new HttpError(504, 'SMTP_TIMEOUT', 'O servidor SMTP nao respondeu a tempo'),
    );
    return {
      messageId: info.messageId,
      accepted: (info.accepted || []).map((a) => (typeof a === 'string' ? a : a.address)),
      rejected: (info.rejected || []).map((a) => (typeof a === 'string' ? a : a.address)),
      response: scrub(info.response, secrets).slice(0, 300),
      host: smtp.host,
      port: smtp.port,
      user: smtp.user,
      toDomains: [...new Set(message.to.map((a) => domainOf(a.address)))],
    };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw classifySmtpError(err, secrets);
  } finally {
    transporter.close();
  }
}

/** Abre a conexao, negocia TLS e autentica, sem enviar nada. Serve para testar a string de conexao. */
async function verifyConnection(body, cfg) {
  const smtp = parseSmtpUrl(body.smtp, cfg);
  const resolved = await resolveSmtpHost(smtp.host, cfg);
  const transporter = buildTransport(smtp, resolved, cfg, null);
  const secrets = [smtp.pass];
  try {
    await withDeadline(transporter.verify(), deadlineMs(cfg),
      () => new HttpError(504, 'SMTP_TIMEOUT', 'O servidor SMTP nao respondeu a tempo'));
    return { host: smtp.host, port: smtp.port, user: smtp.user, tls: smtp.secure ? 'tls' : smtp.tlsMode, ip: resolved.ip };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw classifySmtpError(err, secrets);
  } finally {
    transporter.close();
  }
}

module.exports = { sendMessage, verifyConnection, buildMessage, classifySmtpError, textFromHtml, ADDR_RE };
