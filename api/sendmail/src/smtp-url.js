'use strict';

const net = require('node:net');
const { HttpError } = require('./errors');

const EXEMPLO = 'smtps://usuario:senha@smtp.exemplo.com:465';

function bad(message) {
  return new HttpError(400, 'BAD_SMTP', message);
}

/**
 * Interpreta a string de conexao SMTP:
 *
 *   smtps://usuario:senha@host:465          TLS direto (porta padrao 465)
 *   smtp://usuario:senha@host:587           STARTTLS obrigatorio (porta padrao 587)
 *   smtp://usuario:senha@host:587?tls=none  sem TLS (so com ALLOW_INSECURE_SMTP=true; desenvolvimento)
 *   ...?verify=false                        aceita certificado invalido (so com ALLOW_INSECURE_SMTP=true)
 *
 * Usuario e senha seguem o formato de URL: caracteres especiais precisam de %XX (ex.: "/" = %2F, "#" = %23,
 * ":" = %3A, "?" = %3F, "%" = %25). Um "@" solto na senha tambem e aceito.
 */
function parseSmtpUrl(raw, cfg) {
  if (typeof raw !== 'string' || raw.trim() === '') {
    throw bad(`O campo "smtp" e obrigatorio (ex.: ${EXEMPLO})`);
  }
  if (raw.length > 2048) throw bad('A string de conexao SMTP e grande demais');

  let url;
  try {
    url = new URL(raw.trim());
  } catch {
    throw bad(`String de conexao SMTP invalida (ex.: ${EXEMPLO})`);
  }
  if (url.protocol !== 'smtp:' && url.protocol !== 'smtps:') {
    throw bad('O esquema da string de conexao deve ser smtp:// ou smtps://');
  }
  if (url.pathname && url.pathname !== '/' && url.pathname !== '') throw bad('A string de conexao SMTP nao aceita caminho');
  if (url.hash) throw bad('A string de conexao SMTP nao aceita #');

  const secure = url.protocol === 'smtps:';
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || /[\s\0]/.test(host)) throw bad('Host SMTP ausente ou invalido');
  if (!net.isIP(host) && !/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(host)) throw bad('Host SMTP invalido');

  const port = url.port ? Number(url.port) : (secure ? 465 : 587);
  if (!cfg.isSmtpPortAllowed(port)) {
    throw bad(`Porta SMTP ${port} nao permitida (permitidas: ${cfg.allowedSmtpPorts})`);
  }

  let user = '';
  let pass = '';
  try {
    user = decodeURIComponent(url.username);
    pass = decodeURIComponent(url.password);
  } catch {
    throw bad('Usuario ou senha com codificacao %XX invalida');
  }

  let tlsMode = secure ? 'tls' : 'starttls';
  let verifyCert = true;
  for (const [name, value] of url.searchParams) {
    if (name === 'tls') {
      if (secure) throw bad('O parametro tls nao vale para smtps://');
      if (value !== 'starttls' && value !== 'none') throw bad('tls deve ser starttls ou none');
      tlsMode = value;
    } else if (name === 'verify') {
      if (value !== 'true' && value !== 'false') throw bad('verify deve ser true ou false');
      verifyCert = value === 'true';
    } else {
      throw bad(`Parametro desconhecido na string de conexao: ${name}`);
    }
  }
  if ((tlsMode === 'none' || !verifyCert) && !cfg.allowInsecureSmtp) {
    throw new HttpError(400, 'INSECURE_NOT_ALLOWED',
      'tls=none e verify=false estao desligados neste servico (ALLOW_INSECURE_SMTP). Use TLS com certificado valido.');
  }
  if ((user && !pass) || (!user && pass)) throw bad('Informe usuario e senha juntos, ou nenhum dos dois');

  return { secure, host, port, user, pass, tlsMode, verifyCert };
}

module.exports = { parseSmtpUrl };
