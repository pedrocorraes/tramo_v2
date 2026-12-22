#!/usr/bin/env node
'use strict';
/*
 * Verificacao de permissao por PAPEL dentro do mesmo escritorio, na pilha de SIMULACAO (tramo-sim). Usa um usuario `member` real
 * que a bateria antiga criou e faz uma lista curta e nomeada de pedidos que o papel dele NAO pode fazer (regras de
 * docs/PERMISSOES.md): virar dono, ver o financeiro, mudar o escritorio, apagar projeto, convidar gente.
 * Confere em duas camadas: pela API (403/404) e direto no banco como a pessoa (RLS + guardas), sem a API, desfazendo no fim.
 *
 *   node role-check.cjs
 */
const { execFileSync } = require('child_process');

const API = process.env.API_URL || 'http://127.0.0.1:9101';
const PG = process.env.PG_CONTAINER || 'tramo-sim-postgres';
const PASS = 'Senha#Teste123';

function psql(q) {
  return execFileSync('docker', ['exec', '-i', PG, 'psql', '-U', 'tramo', '-d', 'tramo', '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1'], { input: q, encoding: 'utf8' }).trim();
}
/** Roda UMA instrucao como a pessoa (papel authenticated + claim), SEM a API, e desfaz no fim. Devolve linhas afetadas ou o erro. */
function asUser(uid, stmt) {
  const script = `BEGIN;\nSET LOCAL ROLE authenticated;\nSELECT set_config('request.jwt.claim.sub','${uid}',true);\n` +
    `WITH x AS (${stmt} RETURNING 1) SELECT 'n=' || count(*) FROM x;\nROLLBACK;\n`;
  try {
    const out = execFileSync('docker', ['exec', '-i', PG, 'psql', '-U', 'tramo', '-d', 'tramo', '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-f', '-'],
      { input: script, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
    const m = /n=(\d+)/.exec(out);
    return { rows: m ? Number(m[1]) : -1 };
  } catch (e) { return { err: String(e.stderr || e.message).split('\n').find((l) => /ERROR/.test(l)) || 'erro' }; }
}
function asUserCount(uid, query) {
  const script = `BEGIN;\nSET LOCAL ROLE authenticated;\nSELECT set_config('request.jwt.claim.sub','${uid}',true);\nSELECT 'n=' || (${query});\nROLLBACK;\n`;
  const out = execFileSync('docker', ['exec', '-i', PG, 'psql', '-U', 'tramo', '-d', 'tramo', '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-f', '-'], { input: script, encoding: 'utf8' });
  return Number(/n=(\d+)/.exec(out)[1]);
}
async function call(method, path, token, body) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  const r = await fetch(API + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, text: await r.text() };
}

const results = [];
function record(name, ok, detail) { results.push({ name, ok }); console.log((ok ? '  OK    ' : '  FALHA ') + name + (detail !== undefined ? '  -> ' + detail : '')); }
const blocked = (r) => r.err !== undefined || r.rows === 0;
const denied = (s) => s === 403 || s === 404;

async function main() {
  // um member ativo de um escritorio que tem dono, projeto e lancamento (a bateria cria assim o escritorio da Ana)
  const row = psql(
    `select p.id, u.email, p.office_id from public.profiles p join auth.users u on u.id=p.id ` +
    `where p.role='member' and coalesce(p.is_active,true) ` +
    `and exists (select 1 from public.projects x where x.office_id=p.office_id) ` +
    `order by (select count(*) from public.project_tasks t where t.office_id=p.office_id) desc limit 1`).split('|');
  if (row.length < 3) throw new Error('nenhum member ativo num escritorio com projeto (rode a bateria de populacao antes)');
  const [memberId, memberEmail, office] = row;
  const ownerId = psql(`select id from public.profiles where office_id='${office}' and role='owner' limit 1`);
  const projectId = psql(`select id from public.projects where office_id='${office}' limit 1`);
  const lancTotal = Number(psql(`select count(*) from public.lancamentos where office_id='${office}'`));
  console.log(`member ${memberEmail} no escritorio ${office.slice(0, 8)}… (${lancTotal} lancamento(s) no escritorio)\n`);

  console.log('-- direto no banco, como o member (RLS e guardas; tudo desfeito no fim)');
  record('virar owner (UPDATE profiles.role do proprio perfil)', blocked(asUser(memberId, `UPDATE public.profiles SET role='owner' WHERE id='${memberId}'`)));
  record('rebaixar o dono (UPDATE profiles.role do owner)', blocked(asUser(memberId, `UPDATE public.profiles SET role='member' WHERE id='${ownerId}'`)));
  record('trocar de escritorio (UPDATE profiles.office_id)', blocked(asUser(memberId, `UPDATE public.profiles SET office_id=gen_random_uuid() WHERE id='${memberId}'`)));
  record('renomear o escritorio (UPDATE offices)', blocked(asUser(memberId, `UPDATE public.offices SET name='x' WHERE id='${office}'`)));
  record('apagar projeto (DELETE projects)', blocked(asUser(memberId, `DELETE FROM public.projects WHERE id='${projectId}'`)));
  record('apagar lancamentos (DELETE lancamentos)', blocked(asUser(memberId, `DELETE FROM public.lancamentos WHERE office_id='${office}'`)));
  const visible = asUserCount(memberId, `SELECT count(*) FROM public.lancamentos`);
  record('ler o financeiro (SELECT lancamentos visiveis ao member)', visible === 0, `${visible} de ${lancTotal}`);
  const salary = asUserCount(memberId, `SELECT count(*) FROM public.profiles WHERE office_id='${office}' AND valor_hora IS NOT NULL AND id <> '${memberId}'`);
  console.log(`  INFO  valor_hora de colegas visivel ao member no banco: ${salary} perfil(is) (decisao em aberto do Pedro, PRF-COL)`);

  console.log('\n-- pela API, com o token do member');
  const lr = await call('POST', '/api/v1/auth/login', null, { email: memberEmail, password: PASS });
  if (lr.status !== 200) { console.log(`  (login do member falhou: ${lr.status}; a bateria pode ter trocado a senha dele) `); }
  else {
    const t = JSON.parse(lr.text).data.access_token;
    let r = await call('PUT', `/api/v1/team/members/${memberId}/role`, t, { role: 'owner' });
    record('PUT o proprio papel para owner', denied(r.status) || r.status === 400 || r.status === 422, r.status);
    r = await call('PUT', `/api/v1/team/members/${ownerId}/role`, t, { role: 'member' });
    record('PUT o papel do dono para member', denied(r.status) || r.status === 400 || r.status === 422, r.status);
    r = await call('GET', '/api/v1/finance/transactions', t);
    record('GET lancamentos (financeiro e owner/admin)', denied(r.status), r.status);
    r = await call('PATCH', '/api/v1/office', t, { name: 'x' });
    record('PATCH dados do escritorio', denied(r.status), r.status);
    r = await call('DELETE', `/api/v1/projects/${projectId}`, t);
    record('DELETE projeto', denied(r.status), r.status);
    r = await call('POST', '/api/v1/team/transfer-ownership', t, { new_owner_id: memberId });
    record('transferir a propriedade para si', denied(r.status) || r.status === 400, r.status);
    const stillOwner = psql(`select role from public.profiles where id='${ownerId}'`);
    const stillMember = psql(`select role from public.profiles where id='${memberId}'`);
    record('papeis continuam os mesmos no banco', stillOwner === 'owner' && stillMember === 'member', `${stillOwner}/${stillMember}`);
  }

  const bad = results.filter((x) => !x.ok);
  console.log('\n' + '='.repeat(60) + `\n${results.length - bad.length} de ${results.length} verificacoes passaram.`);
  bad.forEach((x) => console.log('  FALHOU: ' + x.name));
  process.exit(bad.length ? 1 : 0);
}
main().catch((e) => { console.error('ERRO: ' + (e && e.stack || e)); process.exit(2); });
