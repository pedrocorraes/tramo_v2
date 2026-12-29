#!/usr/bin/env node
'use strict';
/*
 * Levar os planos e pacotes de um servidor para o outro (tramo-admin, migration 024). Precisa de DOIS servicos no ar, em
 * DOIS bancos descartaveis, os dois em desenvolvimento (la o endereco http local e aceito):
 *
 *   ADMIN_USER=teste ADMIN_PASS=... ORIGEM_URL=http://127.0.0.1:9300 DESTINO_URL=http://127.0.0.1:9301 node admin-transferencia.cjs
 *
 * Cria planos de teste (bt-<execucao>-...) que nao se apagam. O usuario e a senha sao os mesmos nos dois.
 */
const O = process.env.ORIGEM_URL || 'http://127.0.0.1:9300';
const D = process.env.DESTINO_URL || 'http://127.0.0.1:9301';
const USER = process.env.ADMIN_USER || '';
const PASS = process.env.ADMIN_PASS || '';
const RUN = Date.now().toString(36);
if (!USER || !PASS) { console.error('Defina ADMIN_USER e ADMIN_PASS.'); process.exit(2); }

let passed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  OK     ' + name); }
  else { failures.push(name); console.log('  FALHA  ' + name + '  -> ' + JSON.stringify(detail === undefined ? null : detail).slice(0, 600)); }
}
const T = {};
async function call(base, method, path, body, comToken = true) {
  const h = { 'Content-Type': 'application/json' };
  if (comToken && T[base]) h.Authorization = 'Bearer ' + T[base];
  const res = await fetch(base + '/admin-api/v1' + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  return { status: res.status, json, data: json && json.data };
}
const recusa = (r, status, code) => r.status === status && r.json && r.json.success === false && r.json.code === code;
const codigo = (token) => Buffer.from(D + '/admin-api/v1').toString('base64url') + '.' + token;
const novoCodigo = async () => { const r = await call(D, 'POST', '/catalog/receive-code', {}); return { r, code: codigo(r.data && r.data.token) }; };
const do_ = (r, code) => (r.data ? r.data.plans : []).find((p) => p.code === code) || {};

(async () => {
  for (const b of [O, D]) { const r = await call(b, 'POST', '/auth/login', { username: USER, password: PASS }, false); T[b] = r.data && r.data.token; if (!T[b]) throw Error('login em ' + b + ': ' + r.status); }
  const P = `bt-${RUN}-pla`, K = `bt-${RUN}-pac`, N = `bt-${RUN}-nun`;
  const LIM = (u) => [{ key: 'max_users', value: u }, { key: 'max_guests_client', value: 1 }, { key: 'max_guests_builder', value: 0 }, { key: 'storage_gb', value: null, unlimited: true }];
  const criar = async (b, code, name, kind, preco, u, extra = {}) => {
    let r = await call(b, 'POST', '/plans', { code, name, kind, ...extra });
    if (r.status !== 201) throw Error('criar ' + code + ' ' + JSON.stringify(r.json));
    r = await call(b, 'PATCH', `/plans/${code}/draft`, { prices: { monthly: preco, annual: preco * 10 }, resources: kind === 'pack' ? [{ key: 'max_users', value: u }] : [{ key: 'time_tracking', enabled: true }, ...LIM(u)] });
    if (r.status !== 200) throw Error('rascunho ' + code + ' ' + JSON.stringify(r.json));
  };
  const SKU = `SIM-${RUN.toUpperCase()}`;
  await criar(O, P, 'Plano Transferido', 'plan', 12300, 7, { sort: 41, bling_skus: { monthly: SKU } });
  let r = await call(O, 'POST', `/plans/${P}/draft/publish`, {});
  check('origem: plano publicado', r.status === 200, r.json);
  await criar(O, K, 'Pacote Transferido', 'pack', 2500, 2, { targets: [P] });
  await criar(O, N, 'Nao Marcado', 'plan', 100, 1);

  console.log('\n== o codigo');
  check('gerar o codigo sem login: 401', (await call(D, 'POST', '/catalog/receive-code', {}, false)).status === 401);
  check('enviar sem login: 401', (await call(O, 'POST', '/catalog/transfer', { code: 'x' }, false)).status === 401);
  check('receber com codigo inventado: recusa', recusa(await call(D, 'POST', '/catalog/receive', { token: 'a'.repeat(48), apply: true, plans: [] }, false), 422, 'TRANSFER-CODE'));
  for (const [nome, c] of [['vazio', ''], ['torto', 'abc'], ['endereco que nao e do painel', Buffer.from('https://exemplo.invalid/x').toString('base64url') + '.' + 'a'.repeat(48)], ['http fora da propria maquina', Buffer.from('http://exemplo.invalid/admin-api/v1').toString('base64url') + '.' + 'a'.repeat(48)]])
    check('codigo ' + nome + ': recusado sem chamar ninguem', recusa(await call(O, 'POST', '/catalog/transfer', { code: c }), 422, 'TRANSFER-CODE'));
  r = await call(O, 'POST', '/catalog/transfer', { code: Buffer.from('http://127.0.0.1:1/admin-api/v1').toString('base64url') + '.' + 'a'.repeat(48) });
  check('destino fora do ar: 502', recusa(r, 502, 'TRANSFER-UNREACHABLE'), r.json);
  const velho = (await novoCodigo()).code;
  const { r: rc, code } = await novoCodigo();
  check('codigo gerado, com prazo de 30 minutos', rc.status === 200 && rc.data.token.length === 48 && Math.abs(Date.parse(rc.data.expires_at) - Date.now() - 1800000) < 60000, rc.json);
  check('o codigo anterior deixa de valer', recusa(await call(O, 'POST', '/catalog/transfer', { code: velho }), 422, 'TRANSFER-REFUSED'));

  console.log('\n== previa e envio');
  r = await call(O, 'POST', '/catalog/transfer', { code, plans: [P, K], texts: true, apply: false });
  check('previa: os dois entram como novos, com o preco', r.status === 200 && r.data.applied === false && r.data.plans.length === 2 && do_(r, P).action === 'create' && do_(r, K).action === 'create' && do_(r, P).prices.monthly === 12300, r.json);
  check('o plano vem antes do pacote, sem alerta', r.data && r.data.plans[0].code === P && r.data.plans.every((p) => p.warnings.length === 0), r.json);
  check('a previa nao grava nada', (await call(D, 'GET', `/plans/${P}`)).status === 404);
  r = await call(O, 'POST', '/catalog/transfer', { code, plans: [K], apply: false });
  check('pacote sem o plano dele: avisa', do_(r, K).warnings && do_(r, K).warnings.length === 1, r.json);
  r = await call(O, 'POST', '/catalog/transfer', { code, plans: [P, K], apply: true });
  check('envio aplicado', r.status === 200 && r.data.applied === true, r.json);
  const d = (await call(D, 'GET', `/plans/${P}`)).data;
  check('no destino: rascunho 1, nada publicado, nome, ordem e SKU iguais', d && d.published === null && d.draft.number === 1 && d.name === 'Plano Transferido' && d.sort === 41 && JSON.stringify(d).includes(SKU), d);
  const dr = (await call(D, 'GET', `/plans/${P}/draft`)).data;
  const or = (await call(O, 'GET', `/plans/${P}/versions/1`)).data;
  const rec = (v) => JSON.stringify(v.resources.map((x) => [x.key, x.enabled, x.value, x.unlimited, x.defined]));
  check('precos, funcoes e limites (o sem limite tambem) iguais aos da origem', dr && or && JSON.stringify(dr.prices) === JSON.stringify(or.prices) && rec(dr) === rec(or), [dr, or]);
  check('o pacote chegou apontando para o plano', JSON.stringify((await call(D, 'GET', `/plans/${K}`)).data).includes(P));
  check('o que nao foi marcado nao vai', (await call(D, 'GET', `/plans/${N}`)).status === 404);
  check('o codigo so serve uma vez', recusa(await call(O, 'POST', '/catalog/transfer', { code, plans: [P], apply: true }), 422, 'TRANSFER-REFUSED'));

  console.log('\n== de novo, depois de publicado no destino');
  r = await call(D, 'POST', `/plans/${P}/draft/publish`, {});
  check('o rascunho recebido publica no destino', r.status === 200, r.json);
  let c2 = (await novoCodigo()).code;
  r = await call(O, 'POST', '/catalog/transfer', { code: c2, plans: [P, K], apply: true });
  check('sem mudanca: nada a fazer', r.status === 200 && r.data.plans.every((p) => p.action === 'same' && p.changed.length === 0), r.json);
  await call(D, 'POST', `/plans/${P}/draft`, {});
  await call(D, 'PATCH', `/plans/${P}/draft`, { prices: { monthly: 99900 } });
  await call(O, 'POST', `/plans/${N}/draft/publish`, {});
  await call(O, 'PATCH', `/plans/${P}`, { name: 'Plano Renomeado' });
  await call(O, 'POST', `/plans/${P}/draft`, {});
  await call(O, 'PATCH', `/plans/${P}/draft`, { prices: { monthly: 15000 } });
  r = await call(O, 'POST', `/plans/${P}/draft/publish`, { policy: 'new_only' });
  if (r.status !== 200) r = await call(O, 'POST', `/plans/${P}/draft/publish`, {});
  check('origem: versao 2 publicada', r.status === 200, r.json);
  c2 = (await novoCodigo()).code;
  r = await call(O, 'POST', '/catalog/transfer', { code: c2, plans: [P], apply: true });
  check('mudou nome e preco: atualiza, mostra o antes e avisa do rascunho trocado', do_(r, P).action === 'update' && do_(r, P).changed.includes('name') && do_(r, P).changed.includes('version') && do_(r, P).prices_before.monthly === 12300 && do_(r, P).prices.monthly === 15000 && do_(r, P).warnings.length === 1, r.json);
  const d2 = (await call(D, 'GET', `/plans/${P}`)).data;
  const dr2 = (await call(D, 'GET', `/plans/${P}/draft`)).data;
  check('o publicado do destino continua valendo; o preco novo espera no rascunho', d2 && d2.published.prices.monthly === 12300 && dr2.prices.monthly === 15000 && d2.name === 'Plano Renomeado', d2);

  console.log('\n== conflitos');
  await criar(D, `bt-${RUN}-dono`, 'Dono do SKU', 'plan', 100, 1, { bling_skus: { monthly: `SIM-X-${RUN}` } });
  await criar(D, `bt-${RUN}-tip`, 'Aqui pacote', 'pack', 100, 1, { targets: [P] });
  await criar(O, `bt-${RUN}-tip`, 'La plano', 'plan', 100, 1);
  await criar(O, `bt-${RUN}-sku`, 'Quer o SKU', 'plan', 100, 1, { bling_skus: { monthly: `SIM-X-${RUN}` } });
  c2 = (await novoCodigo()).code;
  r = await call(O, 'POST', '/catalog/transfer', { code: c2, plans: [`bt-${RUN}-tip`, `bt-${RUN}-sku`], apply: true });
  check('mesmo codigo com outro tipo: nao transfere e avisa', do_(r, `bt-${RUN}-tip`).action === 'skip' && do_(r, `bt-${RUN}-tip`).warnings.length === 1, r.json);
  check('SKU ja usado por outro plano: o plano vai sem o SKU e avisa', do_(r, `bt-${RUN}-sku`).action === 'create' && do_(r, `bt-${RUN}-sku`).warnings.length === 1, r.json);
  c2 = (await novoCodigo()).code;
  const token = c2.split('.')[1];
  const pl = (rec2) => [{ code: `bt-${RUN}-z`, name: 'Z', kind: 'plan', sort: 1, skus: {}, targets: [], version: { label: 'v1', prices: { monthly: 100 }, resources: rec2 } }];
  r = await call(D, 'POST', '/catalog/receive', { token, apply: true, plans: pl({ funcao_nova: { enabled: true, limit_value: null } }) }, false);
  check('funcao que o destino nao conhece: recusa e pede a mesma versao', recusa(r, 409, 'TRANSFER-VERSION') && r.json.error.includes('funcao_nova'), r.json);
  check('...e nada ficou gravado', (await call(D, 'GET', `/plans/bt-${RUN}-z`)).status === 404);

  console.log('\n== textos das funcoes');
  const fun = (await call(O, 'GET', '/resources')).data;
  const f = (Array.isArray(fun) ? fun : fun.resources).find((x) => x.key === 'time_tracking');
  await call(O, 'PATCH', '/resources/time_tracking', { label: f.label, description: 'Texto ' + RUN });
  c2 = (await novoCodigo()).code;
  r = await call(O, 'POST', '/catalog/transfer', { code: c2, plans: [], texts: false, apply: true });
  check('sem marcar os textos: nao vao', r.status === 200 && r.data.texts === 0, r.json);
  c2 = (await novoCodigo()).code;
  r = await call(O, 'POST', '/catalog/transfer', { code: c2, plans: [], texts: true, apply: true });
  check('marcados: vao', r.status === 200 && r.data.texts >= 1 && r.data.plans.length === 0, r.json);
  check('...e aparecem no destino', JSON.stringify((await call(D, 'GET', '/resources')).data).includes('Texto ' + RUN));
  await call(O, 'PATCH', '/resources/time_tracking', { label: f.label, description: f.description });
  await call(D, 'PATCH', '/resources/time_tracking', { label: f.label, description: f.description });

  console.log('\n' + (failures.length ? 'COM FALHAS' : 'TUDO OK') + ': ' + passed + ' verificacoes ok, ' + failures.length + ' com falha');
  if (failures.length) console.log('Falharam:\n - ' + failures.join('\n - '));
  process.exit(failures.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
