'use strict';

/** Erro que ja carrega o status HTTP e um codigo estavel que o chamador pode testar. */
class HttpError extends Error {
  constructor(status, code, message, extra) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.extra = extra || null;
  }
}

module.exports = { HttpError };
