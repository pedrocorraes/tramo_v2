'use strict';
// Bloco B: um escritorio nao ve nem altera o outro.
const { q } = require('../lib/db.cjs');
const negado = (s) => s === 403 || s === 404;

module.exports = async function blocoB(ctx) {
  const { http, db, fx, R } = ctx;
  const { A, B } = fx;
  const tB = B.socio.token;
  R.secao('B. Um escritorio nao ve o outro');

  // B.4: leitura e escrita por id
  const tentativas = [
    ['GET', `/api/v1/projects/${A.p1}`, undefined, 'ler projeto'],
    ['PATCH', `/api/v1/projects/${A.p1}`, { title: 'invadido por B' }, 'alterar projeto'],
    ['DELETE', `/api/v1/projects/${A.p2}`, undefined, 'apagar projeto'],
    ['PATCH', `/api/v1/tasks/${A.tarefa}`, { content: 'invadido por B' }, 'alterar tarefa'],
    ['DELETE', `/api/v1/tasks/${A.tarefa}`, undefined, 'apagar tarefa'],
    ['GET', `/api/v1/clients/${A.cliente}`, undefined, 'ler cliente'],
    ['PATCH', `/api/v1/clients/${A.cliente}`, { name: 'invadido por B' }, 'alterar cliente'],
    ['GET', `/api/v1/finance/transactions/${A.lancamento}`, undefined, 'ler lancamento'],
    ['DELETE', `/api/v1/finance/transactions/${A.lancamento}`, undefined, 'apagar lancamento'],
    ['GET', `/api/v1/team/members/${A.gerente.id}`, undefined, 'ler perfil'],
    ['PATCH', `/api/v1/team/members/${A.gerente.id}`, { role: 'member' }, 'mudar papel'],
    ['GET', `/api/v1/quotes/${A.cotacao}`, undefined, 'ler cotacao'],
    ['DELETE', `/api/v1/project-meetings/${A.ata}`, undefined, 'apagar ata'],
    ['DELETE', `/api/v1/project-items/${A.item}`, undefined, 'apagar item'],
    ['POST', `/api/v1/projects/${A.p1}/team`, { user_id: B.socio.id }, 'entrar na equipe do projeto'],
    ['POST', '/api/v1/files/sign', { bucket: 'project-files', path: A.arquivoGerente.file_path }, 'assinar arquivo'],
    ['POST', '/api/v1/files/sign', { bucket: 'lancamento-anexos', path: A.anexo.arquivo_path }, 'assinar comprovante'],
  ];
  // leitura: so 403/404 (qualquer outra coisa pode revelar o dado); gravacao: qualquer recusa 4xx, e o B.4b confere o banco
  const ruins = [];
  for (const [m, p, b, nome] of tentativas) {
    const r = await http.call(m, p, b, tB);
    const leitura = m === 'GET' || p.endsWith('/files/sign');
    const certo = leitura ? negado(r.status) : (r.status >= 400 && r.status < 500 && r.status !== 401);
    if (!certo) ruins.push(`${nome}: ${r.status}`);
  }
  R.ok('B.4', `B tenta ler e alterar ${tentativas.length} itens de A pelo id: todos recusados`, ruins.length === 0, ruins.join('; '));
  const intacto = db.linhas(`select (select title from public.projects where id=${q(A.p1)}), (select count(*) from public.projects where id=${q(A.p2)}),
    (select content from public.project_tasks where id=${q(A.tarefa)}), (select name from public.clients where id=${q(A.cliente)}),
    (select count(*) from public.lancamentos where id=${q(A.lancamento)}), (select role from public.profiles where id=${q(A.gerente.id)})`)[0];
  R.ok('B.4b', 'No banco, os dados de A ficaram como estavam',
    intacto[0] === 'Seg P1' && intacto[1] === '1' && intacto[2] === 'Tarefa Seg' && intacto[3] === 'Cliente Seg A' && intacto[4] === '1' && intacto[5] === 'manager', intacto.join(' | '));

  // B.3 / B.6: listas de B sem nenhum id de A
  const idsA = [A.p1, A.p2, A.tarefa, A.tarefaP2, A.cliente, A.lancamento, A.cotacao, A.ata, A.item, A.referencia, A.pasta,
    A.socio.id, A.gerente.id, A.colab.id, A.coord.id, A.admin.id, A.socio.office].filter(Boolean);
  const listas = ['/api/v1/projects', '/api/v1/projects?include_lost=true', '/api/v1/clients?include_archived=true', '/api/v1/team/members',
    '/api/v1/team/archived', '/api/v1/team/birthdays', `/api/v1/tasks?project_id=${A.p1}`, '/api/v1/tasks', '/api/v1/finance/transactions',
    `/api/v1/quotes?project_id=${A.p1}`, `/api/v1/project-files/folders?project_id=${A.p1}`, `/api/v1/project-items?project_id=${A.p1}`,
    `/api/v1/project-references?project_id=${A.p1}`, `/api/v1/projects/${A.p1}/meetings`, `/api/v1/projects/${A.p1}/team`,
    `/api/v1/construction/stages?project_id=${A.p1}`, `/api/v1/project-guests?project_id=${A.p1}`, '/api/v1/calendar/dated-tasks', '/api/v1/notifications'];
  const vazou = [];
  for (const p of listas) {
    const r = await http.call('GET', p, undefined, tB);
    const txt = r.text || '';
    const achou = idsA.filter((id) => txt.includes(id));
    if (achou.length) vazou.push(`${p} (${r.status}): ${achou.length} id(s) de A`);
  }
  R.ok('B.3', `${listas.length} listas e filtros de B sem nenhum id de A`, vazou.length === 0, vazou.join('; '));

  // B.5: o corpo nao escolhe o escritorio
  {
    const r = await http.call('POST', '/api/v1/clients', { name: 'Cliente infiltrado', office_id: A.socio.office }, tB);
    const n = db.valor(`select count(*) from public.clients where name = 'Cliente infiltrado'`);
    R.ok('B.5', 'Mandar o office_id de A no corpo e recusado (VAL-FIELD) e nada entra em A', r.status === 400 && r.json && r.json.code === 'VAL-FIELD' && n === '0',
      `HTTP ${r.status} ${r.json && r.json.code}, clientes criados ${n}`);
  }

  // B.7: pela RLS do banco, sem a API, para TODA tabela com office_id (inclui as da 011 e as futuras)
  {
    const tabelas = db.linhas(`select c.table_name from information_schema.columns c join information_schema.tables t
      on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
      where c.table_schema = 'public' and c.column_name = 'office_id' order by 1`).map((x) => x[0]);
    const vistas = [];
    for (const t of tabelas) {
      const r = db.comoUsuario(B.socio.id, `select count(*) from public.${t} where office_id = ${q(A.socio.office)}`);
      if (r.ok) {
        const n = Number((r.out.split('\n').pop() || '0').trim());
        if (n > 0) vistas.push(`${t}: ${n}`);
      }
    }
    R.ok('B.7', `No banco, como Socio B: nenhuma linha de A em ${tabelas.length} tabelas com office_id`, vistas.length === 0, vistas.join('; '));
  }

  R.manual('B.2', 'Enderecos de A colados na tela de B', 'a API ja recusa (B.4); conferir na tela que nada pisca antes do redirecionamento');
};
