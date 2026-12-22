'use strict';
// Cliente da API. Sempre devolve { status, json, text, headers }, inclusive nos erros.

function criar(base) {
  async function call(method, path, body, token, headers) {
    const h = { ...(headers || {}) };
    let payload;
    if (body instanceof Uint8Array || Buffer.isBuffer(body)) {
      payload = body;
    } else if (body !== undefined && body !== null) {
      h['Content-Type'] = h['Content-Type'] || 'application/json';
      payload = typeof body === 'string' ? body : JSON.stringify(body);
    }
    if (token) h.Authorization = 'Bearer ' + token;
    const res = await fetch(path.startsWith('http') ? path : base + path, { method, headers: h, body: payload, redirect: 'manual' });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch (e) { /* corpo nao-JSON */ }
    return { status: res.status, json, text, headers: res.headers };
  }
  // Envio de arquivo: corpo bruto + Content-Type (a API nao usa multipart).
  const upload = (path, bytes, mime, token) => call('POST', path, bytes, token, { 'Content-Type': mime });
  const put = (path, bytes, mime, token) => call('PUT', path, bytes, token, { 'Content-Type': mime });
  return { call, upload, put, base };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const data = (r) => (r && r.json ? r.json.data : undefined);

module.exports = { criar, sleep, data };
