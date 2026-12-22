'use strict';

const fs = require('node:fs');
const os = require('node:os');

function bool(value, fallback) {
  if (value === undefined || value === null || String(value).trim() === '') return fallback;
  return /^(1|true|yes|on)$/i.test(String(value).trim());
}

function int(value, fallback, min, max) {
  if (value === undefined || value === null || String(value).trim() === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`valor invalido "${value}": esperado inteiro entre ${min} e ${max}`);
  }
  return n;
}

/** Lista de portas e/ou faixas: "25,465,587" ou "1024-65535". */
function parsePortRanges(text) {
  const ranges = [];
  for (const token of text.split(',').map((s) => s.trim()).filter(Boolean)) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(token);
    if (!m) throw new Error('ALLOWED_SMTP_PORTS invalida: ' + token);
    const lo = Number(m[1]);
    const hi = m[2] ? Number(m[2]) : lo;
    if (lo < 1 || hi > 65535 || lo > hi) throw new Error('ALLOWED_SMTP_PORTS fora de 1-65535: ' + token);
    ranges.push([lo, hi]);
  }
  if (ranges.length === 0) throw new Error('ALLOWED_SMTP_PORTS vazia');
  return ranges;
}

/**
 * Le a configuracao do ambiente (so variaveis de ambiente: nenhum segredo fica em arquivo do repositorio).
 * Falha na hora, com mensagem clara, se algo estiver errado: melhor nao subir do que subir aberto.
 */
function loadConfig(env = process.env) {
  const apiKeys = String(env.SENDMAIL_API_KEYS || env.SENDMAIL_API_KEY || '')
    .split(',').map((s) => s.trim()).filter(Boolean);
  if (apiKeys.length === 0) {
    throw new Error('defina SENDMAIL_API_KEY (ou SENDMAIL_API_KEYS, separadas por virgula, para trocar a chave sem parar o servico)');
  }
  for (const key of apiKeys) {
    if (key.length < 32) throw new Error('cada chave de API precisa ter pelo menos 32 caracteres');
  }

  let dkim = null;
  if (env.DKIM_DOMAIN || env.DKIM_SELECTOR || env.DKIM_PRIVATE_KEY || env.DKIM_PRIVATE_KEY_FILE) {
    let privateKey = env.DKIM_PRIVATE_KEY || '';
    if (!privateKey && env.DKIM_PRIVATE_KEY_FILE) privateKey = fs.readFileSync(env.DKIM_PRIVATE_KEY_FILE, 'utf8');
    privateKey = privateKey.replace(/\\n/g, '\n').trim();
    if (!env.DKIM_DOMAIN || !env.DKIM_SELECTOR || !privateKey) {
      throw new Error('DKIM incompleto: informe DKIM_DOMAIN, DKIM_SELECTOR e DKIM_PRIVATE_KEY (ou DKIM_PRIVATE_KEY_FILE)');
    }
    dkim = { domainName: String(env.DKIM_DOMAIN).trim().toLowerCase(), keySelector: String(env.DKIM_SELECTOR).trim(), privateKey };
  }

  const portText = String(env.ALLOWED_SMTP_PORTS || '25,465,587,2525');
  const ranges = parsePortRanges(portText);

  return {
    host: env.HOST || '0.0.0.0',
    port: int(env.PORT, 8025, 0, 65535),
    apiKeys,
    maxBodyBytes: int(env.MAX_BODY_BYTES, 1_500_000, 1_000, 25_000_000),
    maxHtmlBytes: int(env.MAX_HTML_BYTES, 1_000_000, 100, 25_000_000),
    maxRecipients: int(env.MAX_RECIPIENTS, 50, 1, 500),
    rateLimitPerMin: int(env.RATE_LIMIT_PER_MIN, 120, 1, 100_000),
    maxConcurrentSends: int(env.MAX_CONCURRENT_SENDS, 20, 1, 1000),
    // Destino do SMTP: por padrao so enderecos publicos e portas de SMTP. Ligue as duas chaves SO em desenvolvimento
    // (por exemplo, para falar com o Mailpit na rede do Docker).
    allowPrivateSmtp: bool(env.ALLOW_PRIVATE_SMTP, false),
    allowInsecureSmtp: bool(env.ALLOW_INSECURE_SMTP, false),
    allowedSmtpPorts: portText, // texto, para mensagens
    isSmtpPortAllowed: (port) => ranges.some(([lo, hi]) => port >= lo && port <= hi),
    // Nome que o servico diz ao servidor de destino no EHLO. Para o Hotmail/Outlook isso importa: use o nome completo
    // (FQDN) que o DNS reverso do IP de saida devolve.
    ehloName: String(env.EHLO_NAME || os.hostname()).trim(),
    smtpConnectionTimeoutMs: int(env.SMTP_CONNECTION_TIMEOUT_MS, 10_000, 100, 120_000),
    smtpGreetingTimeoutMs: int(env.SMTP_GREETING_TIMEOUT_MS, 10_000, 100, 120_000),
    smtpSocketTimeoutMs: int(env.SMTP_SOCKET_TIMEOUT_MS, 30_000, 100, 300_000),
    dkim,
  };
}

module.exports = { loadConfig };
