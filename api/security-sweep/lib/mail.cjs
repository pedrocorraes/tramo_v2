'use strict';
// Mailpit, a caixa de e-mails de desenvolvimento (mesma logica do verify.cjs do Pedro).
const { sleep } = require('./http.cjs');

function criar(base) {
  async function lista() {
    const res = await fetch(base + '/api/v1/messages?limit=300');
    return (await res.json()).messages || [];
  }
  const para = (m) => (m.To || []).map((t) => t.Address.toLowerCase());
  async function esperar(to, assunto, vistos = new Set(), maxMs = 15000) {
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      const casa = typeof assunto === 'function' ? assunto : (s) => s.includes(assunto);
      const m = (await lista()).find((x) => !vistos.has(x.ID) && para(x).includes(to.toLowerCase()) && casa(x.Subject));
      if (m) { vistos.add(m.ID); return await (await fetch(base + '/api/v1/message/' + m.ID)).json(); }
      await sleep(300);
    }
    return null;
  }
  const token = (msg) => (msg && /token=([0-9a-f]{64})/.exec(msg.HTML || '') || [])[1];
  async function ok() {
    try { await lista(); return true; } catch (e) { return false; }
  }
  return { esperar, token, ok };
}

module.exports = { criar };
