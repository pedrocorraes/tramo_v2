#!/usr/bin/env node
'use strict';
/*
 * As rotas novas da versao de 13/12/2026 do v1 (migration 014: Blocos 54 a 62), pela API, contra a pilha do docker-compose.
 * A bateria antiga (verify.cjs) nao as conhece. Cria um escritorio novo por execucao (e-mails unicos) e deixa os dados.
 *
 *   node C:\GitdigitallTI\tramo_v2\api\baterias\rotas-v1-13-12.cjs      # esperado: TUDO OK
 *
 * Variaveis: API_URL (http://127.0.0.1:9100), PG_CONTAINER (tramo-api-postgres). Precisa de AUTH_IP_LIMIT=0 na API.
 */
const { execFileSync } = require('child_process');

const BASE = process.env.API_URL || 'http://127.0.0.1:9100';
const PG = process.env.PG_CONTAINER || 'tramo-api-postgres';
const RUN = Date.now().toString(36);
const PASS = 'Senha#Teste123';
const email = (s) => `r14-${s}-${RUN}@example.test`;

let passed = 0, failed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  OK     ' + name); }
  else { failed++; failures.push(name); console.log('  FALHA  ' + name + (detail !== undefined ? '  -> ' + JSON.stringify(detail).slice(0, 300) : '')); }
}
const section = (t) => console.log('\n== ' + t);

async function call(method, path, body, token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  const res = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* corpo nao-JSON */ }
  return { status: res.status, json };
}

function sql(query) {
  return execFileSync('docker', ['exec', PG, 'psql', '-U', 'tramo', '-d', 'tramo', '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-c', query], { encoding: 'utf8' }).trim();
}

/** Cria a conta (o mesmo fluxo do /register), confirma o e-mail no banco e entra. */
async function conta(mail, nome) {
  const r = await call('POST', '/api/v1/auth/register', { email: mail, password: PASS, name: nome });
  if (r.status !== 201) throw new Error('register ' + mail + ': ' + JSON.stringify(r.json));
  sql(`update auth.users set email_confirmed_at = now() where email='${mail}'`);
  const l = await call('POST', '/api/v1/auth/login', { email: mail, password: PASS });
  if (!l.json || !l.json.success) throw new Error('login ' + mail + ': ' + JSON.stringify(l.json));
  return { token: l.json.data.access_token, id: sql(`select id from auth.users where email='${mail}'`) };
}

(async () => {
  section('preparo: a Titular (Ana), uma Administradora que aceitou o convite (Carla) e uma Gerente (Gil)');
  const ana = await conta(email('ana'), 'Ana Rota');
  const office = sql(`select office_id from public.profiles where id='${ana.id}'`);
  let r = await call('POST', '/api/v1/team/invitations', { email: email('carla'), role: 'admin', full_name: 'Carla Rota' }, ana.token);
  check('convite da Administradora devolve o perfil (o id e o escritorio, para gravar a chave em seguida)', r.status === 201 && !!r.json.data.id && r.json.data.office_id === office, r.json);
  const carla = await conta(email('carla'), 'Carla Rota');
  check('a Carla entra no escritorio da Ana como Administradora', sql(`select role || '|' || office_id from public.profiles where id='${carla.id}'`) === 'admin|' + office);
  await call('POST', '/api/v1/team/invitations', { email: email('gil'), role: 'manager', full_name: 'Gil Rota' }, ana.token);
  const gil = await conta(email('gil'), 'Gil Rota');

  section('Bloco 54: os socios');
  r = await call('GET', '/api/v1/team/socios', undefined, gil.token);
  check('GET /team/socios: qualquer pessoa ativa le; so a Titular, antes da chave', r.status === 200 && r.json.data.length === 1 && r.json.data[0].profile_id === ana.id, r.json);
  r = await call('PUT', `/api/v1/admin-keys/${carla.id}`, { ligada: true }, ana.token);
  check('a Titular faz a Carla Socia (a chave)', r.status === 200, r.json);
  r = await call('GET', '/api/v1/team/socios', undefined, carla.token);
  check('agora sao dois socios, a Titular primeiro', r.status === 200 && r.json.data.length === 2 && r.json.data[0].profile_id === ana.id, r.json);
  r = await call('PUT', `/api/v1/admin-keys/${carla.id}`, { ligada: false }, gil.token);
  check('a Gerente nao mexe na chave (so_titular / 403)', !r.json.success && (r.json.code === 'so_titular' || r.status === 403), r.json);

  section('Bloco 58: os periodos da linha da DRE');
  r = await call('GET', '/api/v1/finance/categories/dre-periods', undefined, ana.token);
  const catCarla = sql(`select id from public.transaction_categories where profile_id='${carla.id}'`);
  const dosCarla = (r.json.data || []).filter((p) => p.category_id === catCarla);
  check('a troca de Socio anotou "desde sempre" e "a partir de hoje"; a data -infinity chega como texto', r.status === 200 && dosCarla.length === 2
    && dosCarla.some((p) => p.vale_a_partir_de === '-infinity' && p.motivo === 'linha_inicial')
    && dosCarla.some((p) => p.dre_group === 'remuneracao_socios' && p.motivo === 'troca'), r.json);
  r = await call('PATCH', `/api/v1/finance/categories/${catCarla}`, { dre_group: null }, ana.token);
  check('a linha da DRE da pessoa nao muda direto (dre_da_pessoa)', !r.json.success, r.json);

  section('Bloco 55: "Pode corrigir o proprio ponto"');
  r = await call('PATCH', `/api/v1/team/members/${gil.id}`, { pode_corrigir_ponto: true }, ana.token);
  check('a Titular liga o interruptor da Gil e a ficha devolve o campo', r.status === 200 && r.json.data.pode_corrigir_ponto === true, r.json);
  r = await call('PATCH', `/api/v1/team/members/${carla.id}`, { pode_corrigir_ponto: true }, carla.token);
  check('ninguem liga o proprio', !r.json.success, r.json);
  r = await call('GET', `/api/v1/team/members/${gil.id}`, undefined, gil.token);
  check('a propria pessoa le o interruptor', r.status === 200 && r.json.data.pode_corrigir_ponto === true, r.json);

  section('Bloco 56: o aporte do socio');
  const raiz = sql(`select id from public.transaction_categories where office_id='${office}' and system_key='aportes_socios'`);
  check('o escritorio novo nasce com a raiz "Aportes dos socios" marcada', !!raiz);
  r = await call('POST', '/api/v1/finance/categories/socio-aporte', { root_id: raiz, profile_id: carla.id }, ana.token);
  const aporte = r.json && r.json.data && r.json.data.id;
  check('POST socio-aporte cria Aportes > Carla, ligada a ela', r.status === 200 && r.json.data.socio_profile_id === carla.id && r.json.data.parent_id === raiz, r.json);
  r = await call('POST', '/api/v1/finance/categories/socio-aporte', { root_id: raiz, profile_id: carla.id }, ana.token);
  check('de novo: a mesma categoria', r.status === 200 && r.json.data.id === aporte, r.json);
  r = await call('POST', '/api/v1/finance/categories/socio-aporte', { root_id: raiz, profile_id: gil.id }, ana.token);
  check('quem nao e socio nao tem aporte (aporte_*)', !r.json.success && /^aporte_/.test(r.json.code || ''), r.json);
  r = await call('POST', '/api/v1/finance/categories/socio-aporte', { root_id: raiz }, ana.token);
  check('sem profile_id -> 400', r.status === 400, r.json);
  r = await call('GET', `/api/v1/finance/categories/${aporte}`, undefined, ana.token);
  check('a leitura da categoria traz socio_profile_id', r.status === 200 && r.json.data.socio_profile_id === carla.id, r.json);

  section('Bloco 60: os convites pendentes');
  r = await call('POST', '/api/v1/team/invitations', { email: email('eva'), role: 'member', full_name: 'Eva Rota' }, ana.token);
  const eva = r.json.data.id;
  const tarefa = sql(`insert into public.project_tasks (office_id, content, assignee_id, user_id, start_date) values ('${office}', 'Tarefa da Eva', '${eva}', '${ana.id}', now()) returning id`);
  r = await call('GET', `/api/v1/team/members/${eva}/invite-links`, undefined, ana.token);
  check('invite-links: a tarefa agendada do convite, sem itens e sem horas', r.status === 200 && r.json.data.tarefas.length === 1 && r.json.data.tarefas[0].agendada === true
    && r.json.data.tarefas[0].projeto === 'Sem projeto' && r.json.data.itens.length === 0 && Number(r.json.data.horas) === 0, r.json);
  r = await call('GET', `/api/v1/team/members/${carla.id}/invite-links`, undefined, ana.token);
  check('invite-links de quem nao e convite pendente -> 404', r.status === 404, r.json);
  r = await call('POST', '/api/v1/time-logs', { task_id: tarefa, date: '2026-12-10', hours: 1, minutes: 0, user_id: eva, revision_number: 0 }, ana.token);
  check('o convite pendente nao recebe horas (horas_convite_pendente)', !r.json.success && r.json.code === 'horas_convite_pendente', r.json);
  r = await call('DELETE', `/api/v1/team/members/${eva}`, undefined, ana.token);
  check('sem responsavel novo, a tarefa agendada impede (agenda_sem_responsavel)', !r.json.success && r.json.code === 'agenda_sem_responsavel', r.json);
  r = await call('DELETE', `/api/v1/team/members/${eva}?novo_responsavel=${gil.id}`, undefined, ana.token);
  check('com a Gil como responsavel: a tarefa passa e o convite sai', r.status === 200 && sql(`select assignee_id from public.project_tasks where id='${tarefa}'`) === gil.id
    && sql(`select count(*) from public.profiles where id='${eva}'`) === '0', r.json);
  r = await call('DELETE', `/api/v1/team/members/${gil.id}?novo_responsavel=xyz`, undefined, ana.token);
  check('novo_responsavel que nao e uuid -> 400', r.status === 400, r.json);

  section('Bloco 57: a continuacao do briefing');
  const cli = sql(`insert into public.clients (name, user_id, office_id) values ('Cliente Rota', '${ana.id}', '${office}') returning id`);
  const p1 = sql(`insert into public.projects (title, nome_project, office_id, user_id, client_id, status) values ('Casa R1','Casa R1','${office}','${ana.id}','${cli}','Em Andamento') returning id`);
  const p2 = sql(`insert into public.projects (title, nome_project, office_id, user_id, client_id, status) values ('Casa R2','Casa R2','${office}','${ana.id}','${cli}','Em Andamento') returning id`);
  r = await call('POST', '/api/v1/briefings', { project_id: p1, template_name: 'Modelo', data: { a: 1 }, title: 'Titulo original' }, ana.token);
  const b1 = r.json && r.json.data && r.json.data.id;
  check('o briefing aceita title e nasce sem itensProjeto', r.status === 201 && r.json.data.title === 'Titulo original' && r.json.data.data.itensProjeto === undefined, r.json);
  r = await call('GET', '/api/v1/briefings', undefined, ana.token);
  const linha = (r.json.data || []).find((b) => b.id === b1);
  check('a lista traz o cliente do projeto (project.client_id)', !!linha && linha.project.client_id === cli && linha.project.nome_project === 'Casa R1', linha);
  r = await call('POST', '/api/v1/briefings/continue', { source_briefing_id: b1, target_project_id: p2 }, ana.token);
  const b2 = r.json && r.json.data && r.json.data.id;
  check('POST /briefings/continue -> 201 com o id da copia', r.status === 201 && !!b2, r.json);
  r = await call('GET', `/api/v1/briefings/${b2}`, undefined, ana.token);
  check('a copia aponta para o original e guarda o nome do projeto', r.status === 200 && r.json.data.continued_from === b1 && r.json.data.continued_from_project_name === 'Casa R1', r.json);
  r = await call('GET', `/api/v1/briefings/${b2}/links`, undefined, ana.token);
  check('links da copia: a origem (Casa R1, com o projeto)', r.status === 200 && r.json.data.origem && r.json.data.origem.projectId === p1 && r.json.data.origem.nome === 'Casa R1' && r.json.data.continuacoes.length === 0, r.json);
  r = await call('GET', `/api/v1/briefings/${b1}/links`, undefined, ana.token);
  check('links do original: continuado em Casa R2', r.status === 200 && r.json.data.origem === null && r.json.data.continuacoes.length === 1 && r.json.data.continuacoes[0].projectId === p2, r.json);
  r = await call('POST', '/api/v1/briefings/continue', { source_briefing_id: b1, target_project_id: p2 }, ana.token);
  check('o projeto que ja tem briefing nao recebe outro', !r.json.success, r.json);

  section('Bloco 61: "Este artigo foi util?"');
  r = await call('GET', '/api/v1/help/feedback?artigo=equipe-adicionar', undefined, gil.token);
  check('sem resposta: null', r.status === 200 && r.json.data === null, r.json);
  r = await call('PUT', '/api/v1/help/feedback', { artigo: 'equipe-adicionar', util: true, observacao: 'Ajudou', versao: 'v1' }, gil.token);
  check('grava a resposta', r.status === 200 && r.json.data.ok === true, r.json);
  r = await call('PUT', '/api/v1/help/feedback', { artigo: 'equipe-adicionar', util: false }, gil.token);
  r = await call('GET', '/api/v1/help/feedback?artigo=equipe-adicionar', undefined, gil.token);
  check('troca o Sim pelo Nao e a observacao fica (sem observacao no pedido = nao mexe)', r.status === 200 && r.json.data.util === false && r.json.data.observacao === 'Ajudou', r.json);
  r = await call('PUT', '/api/v1/help/feedback', { artigo: 'equipe-adicionar', util: false, observacao: '' }, gil.token);
  r = await call('GET', '/api/v1/help/feedback?artigo=equipe-adicionar', undefined, gil.token);
  check('observacao vazia apaga', r.status === 200 && r.json.data.observacao === null, r.json);
  check('o papel e o escritorio vieram do banco', sql(`select papel || '|' || office_id from public.ajuda_respostas where user_id='${gil.id}'`) === 'manager|' + office);
  r = await call('PUT', '/api/v1/help/feedback', { artigo: 'Artigo Invalido', util: true }, gil.token);
  check('artigo fora do padrao -> 400', r.status === 400, r.json);
  r = await call('PUT', '/api/v1/help/feedback', { artigo: 'equipe-adicionar', util: true, observacao: 'x'.repeat(1001) }, gil.token);
  check('mais de 1.000 caracteres e recusado pelo banco', !r.json.success, r.json);
  r = await call('GET', '/api/v1/help/feedback?artigo=equipe-adicionar', undefined, ana.token);
  check('cada pessoa le so a propria', r.status === 200 && r.json.data === null, r.json);

  section('Bloco 62: a Socia arquivada e reativada');
  r = await call('POST', `/api/v1/team/members/${carla.id}/archive`, undefined, ana.token);
  check('arquivar a Socia nao mexe na linha da DRE', r.status === 200 && sql(`select dre_group from public.transaction_categories where id='${catCarla}'`) === 'remuneracao_socios', r.json);
  r = await call('POST', `/api/v1/team/members/${carla.id}/reactivate`, undefined, ana.token);
  check('reativada, volta Administradora e a linha vai para a Equipe (no mesmo dia da troca, o historico se desfaz: dre_linha_trocar)', r.status === 200 && r.json.data.role === 'admin'
    && sql(`select coalesce(dre_group, '-') from public.transaction_categories where id='${catCarla}'`) === '-'
    && sql(`select count(*) from public.transaction_category_dre_periods where category_id='${catCarla}'`) === '0', r.json);

  section('Bloco 54: a transferencia com destino Socio');
  await call('PUT', `/api/v1/admin-keys/${carla.id}`, { ligada: true }, ana.token);
  const carlaLogin = await call('POST', '/api/v1/auth/login', { email: email('carla'), password: PASS });
  r = await call('POST', '/api/v1/team/transfer-ownership', { new_owner_id: carla.id, my_new_role: 'socio' }, ana.token);
  check('a Ana passa a titularidade e fica Socia', r.status === 200 && sql(`select role from public.profiles where id='${ana.id}'`) === 'admin'
    && sql(`select ligada from public.office_admin_keys where admin_id='${ana.id}'`) === 't'
    && sql(`select role from public.profiles where id='${carla.id}'`) === 'owner', r.json);
  r = await call('GET', '/api/v1/team/socios', undefined, carlaLogin.json.data.access_token);
  check('os socios continuam dois, a Carla Titular primeiro', r.status === 200 && r.json.data.length === 2 && r.json.data[0].profile_id === carla.id, r.json);
  r = await call('POST', '/api/v1/team/transfer-ownership', { new_owner_id: ana.id, my_new_role: 'chefe' }, carlaLogin.json.data.access_token);
  check('destino que nao existe -> 400', r.status === 400 && r.json.code === 'VAL-ROLE', r.json);

  console.log('\n' + '='.repeat(60));
  if (failed === 0) console.log('TUDO OK: ' + passed + ' verificacoes');
  else { console.log(failed + ' FALHA(S) de ' + (passed + failed) + ':'); failures.forEach((f) => console.log('  - ' + f)); }
  process.exit(failed === 0 ? 0 : 1);
})().catch((e) => { console.error('ERRO: ' + (e.stack || e)); process.exit(2); });
