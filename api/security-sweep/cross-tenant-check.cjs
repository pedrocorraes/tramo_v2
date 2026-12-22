#!/usr/bin/env node
'use strict';
/*
 * Verificacao de isolamento entre contas (multi-tenant), na pilha de SIMULACAO (tramo-sim), com os dados que a bateria antiga da
 * API ja criou la (dois escritorios reais, cada um com o seu dono). Usa so os dois logins reais (mesma senha fixa que a bateria
 * usa para todas as contas de teste) e faz uma lista curta e nomeada de pedidos do dono do escritorio B contra recursos
 * concretos do escritorio A (pelo id real deles): projeto, tarefa, cliente, lancamento financeiro, perfil de equipe e arquivo
 * assinado. O esperado para TODOS: 403/404, ou ausencia nas listas — nunca 200 com o dado de A.
 *
 *   node cross-tenant-check.cjs
 */
const { execFileSync } = require('child_process');

const API = process.env.API_URL || 'http://127.0.0.1:9101';
const PG = process.env.PG_CONTAINER || 'tramo-sim-postgres';
const PASS = 'Senha#Teste123';

function psql(q) {
  return execFileSync('docker', ['exec', '-i', PG, 'psql', '-U', 'tramo', '-d', 'tramo', '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1'], { input: q, encoding: 'utf8' }).trim();
}
async function call(method, path, token, body) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  const r = await fetch(API + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch (e) { /* nao-JSON */ }
  return { status: r.status, json, text };
}
async function login(email) {
  const r = await call('POST', '/api/v1/auth/login', null, { email, password: PASS });
  if (r.status !== 200) throw new Error('login falhou para ' + email + ': ' + r.status + ' ' + r.text.slice(0, 200));
  return r.json.data.access_token;
}

const results = [];
function record(name, ok, detail) { results.push({ name, ok }); console.log((ok ? '  OK    ' : '  FALHA ') + name + (detail !== undefined ? '  -> ' + detail : '')); }

// Lista segura: nenhum dado de A deve aparecer na resposta de B, em nenhuma das listas que ele le.
function leaks(json, idsFromA) {
  const text = JSON.stringify(json);
  return idsFromA.filter((id) => id && text.includes(id));
}

async function main() {
  // 1) os dois escritorios reais com mais dados que a bateria antiga criou, e o dono (owner) de cada um
  const offices = psql(
    `select o.id, p.id, (select email from auth.users u where u.id=p.id) ` +
    `from public.offices o join public.profiles p on p.office_id=o.id and p.role='owner' ` +
    `where (select count(*) from public.projects where office_id=o.id) > 0 ` +
    `order by (select count(*) from public.project_tasks where office_id=o.id) desc limit 2`,
  ).split('\n').map((l) => l.split('|'));
  if (offices.length < 2) throw new Error('precisa de 2 escritorios com projeto na simulacao (rode a bateria de populacao antes)');
  const [[officeA, ownerAId, ownerAEmail], [officeB, ownerBId, ownerBEmail]] = offices;
  console.log(`A = ${officeA.slice(0, 8)}… (dono ${ownerAEmail})  |  B = ${officeB.slice(0, 8)}… (dono ${ownerBEmail})\n`);

  const tokenB = await login(ownerBEmail);

  // 2) recursos concretos de A, pelo id real
  const projectA = psql(`select id from public.projects where office_id='${officeA}' order by created_at limit 1`);
  const taskA = psql(`select id from public.project_tasks where office_id='${officeA}' order by created_at limit 1`);
  const clientA = psql(`select id from public.clients where office_id='${officeA}' order by created_at limit 1`);
  const lancA = psql(`select id from public.lancamentos where office_id='${officeA}' order by created_at limit 1`);
  const idsOfA = [projectA, taskA, clientA, lancA, ownerAId].filter(Boolean);

  // 3) B tenta ler e escrever recursos de A pelo id
  if (projectA) {
    let r = await call('GET', `/api/v1/projects/${projectA}`, tokenB);
    record('GET projeto de A, como B', r.status === 403 || r.status === 404, r.status);
    r = await call('PATCH', `/api/v1/projects/${projectA}`, tokenB, { nome_project: 'sequestrado por B' });
    record('PATCH projeto de A, como B (nao deve gravar)', r.status === 403 || r.status === 404, r.status);
    const still = psql(`select nome_project from public.projects where id='${projectA}'`);
    record('nome do projeto de A continua o original', still !== 'sequestrado por B', still.slice(0, 40));
  }
  if (taskA) {
    let r = await call('PATCH', `/api/v1/tasks/${taskA}`, tokenB, { content: 'sequestrado por B' });
    record('PATCH tarefa de A, como B (nao deve gravar)', r.status === 403 || r.status === 404, r.status);
    r = await call('DELETE', `/api/v1/tasks/${taskA}`, tokenB);
    record('DELETE tarefa de A, como B', r.status === 403 || r.status === 404, r.status);
    const exists = psql(`select count(*) from public.project_tasks where id='${taskA}'`);
    record('tarefa de A ainda existe', exists === '1', exists);
  }
  if (clientA) {
    const r = await call('GET', `/api/v1/clients/${clientA}`, tokenB);
    record('GET cliente de A, como B', r.status === 403 || r.status === 404, r.status);
  }
  if (lancA) {
    const r = await call('GET', `/api/v1/finance/transactions/${lancA}`, tokenB);
    record('GET lancamento financeiro de A, como B', r.status === 403 || r.status === 404, r.status);
  }
  {
    const r = await call('GET', `/api/v1/team/members/${ownerAId}`, tokenB);
    record('GET perfil do dono de A, como B', r.status === 403 || r.status === 404, r.status);
  }

  // 4) listas de B nao podem conter nada de A
  // (falha = algum id de A na resposta, qualquer que seja o status; tarefas: B pede as do PROJETO de A pelo filtro)
  for (const [name, path] of [['projetos', '/api/v1/projects'], ['clientes', '/api/v1/clients'], ['equipe', '/api/v1/team/members'],
    ['tarefas do projeto de A', `/api/v1/tasks?project_id=${projectA}`], ['lancamentos', '/api/v1/finance/transactions']]) {
    const r = await call('GET', path, tokenB);
    const found = leaks(r.json || r.text, idsOfA);
    record(`lista de ${name}, como B, sem ids de A`, found.length === 0, found.length ? 'VAZOU ' + found.join(',') : r.status);
  }

  // 5) arquivo: B nao consegue pedir uma URL assinada para um objeto gravado por A (se A tiver algum arquivo)
  const fileA = psql(`select file_path from public.project_files where project_id='${projectA}' limit 1`);
  if (fileA) {
    const r = await call('POST', '/api/v1/files/sign', tokenB, { bucket: 'project-files', path: fileA });
    record('assinar arquivo de A, como B', r.status === 403 || r.status === 404, r.status);
  } else {
    console.log('  (sem arquivo em A para testar a assinatura)');
  }

  const bad = results.filter((x) => !x.ok);
  console.log('\n' + '='.repeat(60) + `\n${results.length - bad.length} de ${results.length} verificacoes passaram.`);
  bad.forEach((x) => console.log('  FALHOU: ' + x.name));
  process.exit(bad.length ? 1 : 0);
}
main().catch((e) => { console.error('ERRO: ' + (e && e.stack || e)); process.exit(2); });
