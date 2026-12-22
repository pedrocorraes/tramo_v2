'use strict';

/**
 * Log em linhas JSON no stdout (o Docker coleta). Regra: nunca registrar senha, chave de API, corpo da mensagem nem
 * a string de conexao inteira. Quem chama passa so campos seguros (host, porta, dominio do destinatario, tempo, codigo).
 */
function createLogger(write = (line) => process.stdout.write(line + '\n')) {
  return function log(level, event, fields) {
    write(JSON.stringify({ ts: new Date().toISOString(), level, event, ...(fields || {}) }));
  };
}

/** Troca cada segredo por *** num texto (mensagens de erro de bibliotecas podem repetir o que receberam). */
function scrub(text, secrets) {
  let out = String(text == null ? '' : text);
  for (const secret of secrets || []) {
    if (secret && String(secret).length >= 3) out = out.split(String(secret)).join('***');
  }
  return out;
}

module.exports = { createLogger, scrub };
