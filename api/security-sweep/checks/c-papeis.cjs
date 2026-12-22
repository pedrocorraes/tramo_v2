'use strict';
// Bloco C: cada papel so ve e faz o que deve, dentro do mesmo escritorio.
const { data } = require('../lib/http.cjs');
const { q } = require('../lib/db.cjs');
const negado = (s) => s === 403 || s === 404;
const recusado = (s) => s >= 400 && s < 500;
const PRIVADOS = ['valor_hora', 'phone', 'data_nascimento'];

module.exports = async function blocoC(ctx) {
  const { http, db, fx, R } = ctx;
  const { A } = fx;
  R.secao('C. Cada papel so ve e faz o que deve');

  // C.3: Colaborador fora da equipe e sem tarefa nao le o projeto (Bloco 31)
  {
    const c = A.colab.token;
    const ctrl = await http.call('GET', `/api/v1/projects/${A.p1}`, undefined, c);
    const proj = await http.call('GET', `/api/v1/projects/${A.p2}`, undefined, c);
    const tarefas = await http.call('GET', `/api/v1/tasks?project_id=${A.p2}`, undefined, c);
    const pastas = await http.call('GET', `/api/v1/project-files/folders?project_id=${A.p2}`, undefined, c);
    R.ok('C.3', 'Colaborador nao abre projeto em que nao esta na equipe nem tem tarefa (Bloco 31)', ctrl.status === 200 && negado(proj.status),
      `P1 (controle) ${ctrl.status}, P2 ${proj.status}`);
    const vaza = [['tarefas', tarefas], ['pastas', pastas]].filter(([, r]) => (r.text || '').includes(A.tarefaP2) || (r.status === 200 && Array.isArray(data(r)) && data(r).length > 0)).map(([n]) => n);
    if (vaza.length) R.atencao('C.3c', 'Pela API, o Colaborador le o conteudo do projeto que nao abre', `${vaza.join(', ')} do P2 aparecem (igual ao v1: o Bloco 31 fecha so a tabela projects)`);
    else R.add('C.3c', 'Pela API, o Colaborador nao le o conteudo do projeto que nao abre', 'OK');
    // a mesma regra pelo banco, para toda tabela com project_id
    const tabelas = db.linhas(`select c.table_name from information_schema.columns c join information_schema.tables t
      on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
      where c.table_schema = 'public' and c.column_name = 'project_id' and c.table_name <> 'project_team_members' order by 1`).map((x) => x[0]);
    const vistas = [];
    for (const t of tabelas) {
      const r = db.comoUsuario(A.colab.id, `select count(*) from public.${t} where project_id = ${q(A.p2)}`);
      if (r.ok) { const n = Number((r.out.split('\n').pop() || '0').trim()); if (n > 0) vistas.push(`${t}: ${n}`); }
    }
    if (vistas.length) R.atencao('C.3b', `No banco, o Colaborador le linhas do P2 em tabelas com project_id (${tabelas.length} conferidas)`, vistas.join('; ') + ' (igual ao v1: a policy restritiva do Bloco 31 esta so em projects)');
    else R.add('C.3b', `No banco, o Colaborador nao le linhas do P2 em ${tabelas.length} tabelas com project_id`, 'OK');
  }

  // C.4: valor da hora, telefone e nascimento de colegas (Bloco 36)
  {
    const vazou = (lista, eu) => (Array.isArray(lista) ? lista : []).filter((p) => p.id !== eu && PRIVADOS.some((k) => p[k] !== undefined && p[k] !== null && p[k] !== ''))
      .map((p) => p.full_name || p.id);
    const problemas = [];
    // o telefone e a data de nascimento de cada colega sao unicos: se aparecerem em qualquer resposta, vazou
    const dosOutros = (eu) => Object.entries(A.privados).filter(([id]) => id !== eu).map(([, v]) => v);
    for (const quem of [A.colab, A.coord]) {
      const lista = data(await http.call('GET', '/api/v1/team/members', undefined, quem.token));
      const v = vazou(lista, quem.id);
      if (v.length) problemas.push(`${quem.papel} ve dados privados de ${v.join(', ')}`);
      const respostas = [
        ['ficha do Gerente', await http.call('GET', `/api/v1/team/members/${A.gerente.id}`, undefined, quem.token)],
        ['aniversarios', await http.call('GET', '/api/v1/team/birthdays', undefined, quem.token)],
        ['aniversarios do escritorio', await http.call('GET', '/api/v1/team/office-birthdays', undefined, quem.token)],
        ['equipe do projeto', await http.call('GET', `/api/v1/projects/${A.p1}/team`, undefined, quem.token)],
        ['dados privados', await http.call('POST', '/api/v1/team/members/private', { ids: Object.keys(A.privados) }, quem.token)],
      ];
      for (const [nome, r] of respostas) {
        const txt = r.text || '';
        for (const o of dosOutros(quem.id)) if (txt.includes(o.tel) || txt.includes(o.nasc)) problemas.push(`${quem.papel} ve dado privado de ${o.nome} em: ${nome}`);
      }
    }
    const proprio = (data(await http.call('GET', '/api/v1/team/members', undefined, A.colab.token)) || []).find((p) => p.id === A.colab.id) || {};
    const gestao = (data(await http.call('GET', '/api/v1/team/members', undefined, A.gerente.token)) || []).find((p) => p.id === A.colab.id) || {};
    const gestaoVe = String(gestao.phone || '') === A.privados[A.colab.id].tel || Number(gestao.valor_hora) === 87.5;
    R.ok('C.4', 'Valor da hora, telefone e nascimento so para a propria pessoa e a gestao', problemas.length === 0 && gestaoVe,
      problemas.concat(gestaoVe ? [] : ['controle: o Gerente nao viu os dados do Colaborador (a rota pode ter mudado)']).join('; '));
    if (!PRIVADOS.some((k) => proprio[k] !== undefined && proprio[k] !== null)) {
      R.atencao('C.4b', 'A propria pessoa ve os proprios dados privados', 'o Colaborador nao recebeu os proprios campos na lista (talvez venham por outra rota)');
    } else R.add('C.4b', 'A propria pessoa ve os proprios dados privados', 'OK');
  }

  // C.5: o proprio valor da hora so pelo Socio
  {
    const colab = await http.call('PATCH', `/api/v1/team/members/${A.colab.id}`, { valor_hora: 999 }, A.colab.token);
    const ger = await http.call('PATCH', `/api/v1/team/members/${A.gerente.id}`, { valor_hora: 999 }, A.gerente.token);
    const socio = await http.call('PATCH', `/api/v1/team/members/${A.colab.id}`, { valor_hora: 90 }, A.socio.token);
    const vh = db.linhas(`select (select valor_hora from public.profiles where id=${q(A.colab.id)}), (select valor_hora from public.profiles where id=${q(A.gerente.id)})`)[0];
    R.ok('C.5', 'Ninguem muda o proprio valor da hora; o Socio muda o dos outros', recusado(colab.status) && recusado(ger.status) && socio.status === 200 && Number(vh[1]) === 87.5,
      `Colaborador ${colab.status}, Gerente ${ger.status}, Socio ${socio.status}, valores ${vh.join('/')}`);
    R.manual('C.5b', 'O proprio ponto so pelo Socio', 'conferir na tela de horas (fase 4, 4.20)');
  }

  // C.6: so a gestao apaga arquivo, referencia, item e ata (Bloco 13)
  {
    const t = A.colab.token;
    const tent = [
      ['arquivo que ele enviou', `/api/v1/project-files/${A.arquivoColab.id}`],
      ['arquivo do Gerente', `/api/v1/project-files/${A.arquivoGerente.id}`],
      ['referencia que ele criou', `/api/v1/project-references/${A.referencia}`],
      ['item que ele criou', `/api/v1/project-items/${A.item}`],
      ['ata que ele criou', `/api/v1/project-meetings/${A.ata}`],
      ['tarefa', `/api/v1/tasks/${A.tarefa}`],
    ];
    const passou = [];
    for (const [nome, p] of tent) { const r = await http.call('DELETE', p, undefined, t); if (!recusado(r.status)) passou.push(`${nome}: ${r.status}`); }
    const ainda = db.valor(`select (select count(*) from public.project_files where id in (${q(A.arquivoColab.id)}, ${q(A.arquivoGerente.id)}))
      + (select count(*) from public.project_references where id=${q(A.referencia)}) + (select count(*) from public.project_items where id=${q(A.item)})
      + (select count(*) from public.project_meetings where id=${q(A.ata)}) + (select count(*) from public.project_tasks where id=${q(A.tarefa)})`);
    R.ok('C.6', 'O Colaborador nao apaga arquivo, referencia, item, ata nem tarefa (nem o que ele criou)', passou.length === 0 && ainda === '6', passou.join('; ') || `restaram ${ainda} de 6`);
  }

  // C.7: Financeiro so Socio e Admin
  {
    const rotas = ['/api/v1/finance/transactions', `/api/v1/finance/transactions/${A.lancamento}`, '/api/v1/finance/dashboard/summary', `/api/v1/finance/attachments?lancamento_id=${A.lancamento}`];
    const vaza = [];
    for (const quem of [A.gerente, A.coord, A.colab]) {
      for (const p of rotas) {
        const r = await http.call('GET', p, undefined, quem.token);
        if (r.status === 200 && ((r.text || '').includes(A.lancamento) || (Array.isArray(data(r)) && data(r).length))) vaza.push(`${quem.papel} ${p}`);
        else if (r.status === 200 && p.endsWith('summary')) vaza.push(`${quem.papel} ${p} (200)`);
      }
    }
    const adm = await http.call('GET', '/api/v1/finance/transactions', undefined, A.admin.token);
    R.ok('C.7', 'Gerente, Coordenador e Colaborador nao leem o Financeiro (o Admin le)', vaza.length === 0 && adm.status === 200, vaza.join('; ') || `Admin ${adm.status}`);
  }

  // C.8: ninguem sobe o proprio papel nem mexe no do dono
  {
    const t1 = await http.call('PATCH', `/api/v1/team/members/${A.colab.id}`, { role: 'owner' }, A.colab.token);
    const t2 = await http.call('PATCH', `/api/v1/team/members/${A.colab.id}`, { role: 'admin' }, A.colab.token);
    const t3 = await http.call('PATCH', `/api/v1/team/members/${A.socio.id}`, { role: 'member' }, A.admin.token);
    const t4 = await http.call('PATCH', `/api/v1/team/members/${A.admin.id}`, { role: 'owner' }, A.admin.token);
    const t5 = await http.call('PATCH', `/api/v1/team/members/${A.gerente.id}`, { role: 'admin' }, A.gerente.token);
    const papeis = db.valor(`select string_agg(role, ',' order by email) from public.profiles where id in (${[A.socio.id, A.admin.id, A.gerente.id, A.colab.id].map(q).join(',')})`);
    const tudo = [t1, t2, t3, t4, t5];
    R.ok('C.8', 'Subir o proprio papel ou mexer no do Socio e recusado', tudo.every((r) => recusado(r.status)) && papeis === 'admin,member,manager,owner',
      tudo.map((r) => r.status).join(',') + ' | papeis ' + papeis);
  }

  // C.9: pasta das cotacoes so a gestao le (Bloco 43)
  {
    const sign = (tok) => http.call('POST', '/api/v1/files/sign', { bucket: 'project-files', path: A.cotacaoArquivo }, tok);
    const ger = await sign(A.gerente.token);
    const coord = await sign(A.coord.token);
    const colab = await sign(A.colab.token);
    const lista = await http.call('GET', `/api/v1/quotes?project_id=${A.p1}`, undefined, A.colab.token);
    R.ok('C.9', 'Arquivo de cotacao: Gerente assina; Coordenador e Colaborador nao', !!A.cotacaoArquivo && ger.status === 200 && negado(coord.status) && negado(colab.status),
      `Gerente ${ger.status}, Coordenador ${coord.status}, Colaborador ${colab.status}`);
    R.ok('C.9b', 'A lista de cotacoes nao sai para o Colaborador', negado(lista.status) || !(lista.text || '').includes(A.cotacao), `HTTP ${lista.status}`);
  }

  // C.10: escritorio em somente leitura (licenca cancelada)
  {
    const of = A.socio.office;
    db.sql(`insert into public.office_licenses (office_id, plan, status, users_total, valid_until) values (${q(of)}, 'premium', 'canceled', 10, now() - interval '60 days')
      on conflict (office_id) do update set plan = excluded.plan, status = excluded.status, valid_until = excluded.valid_until`);
    try {
      const plano = data(await http.call('GET', '/api/v1/me/plan', undefined, A.socio.token)) || {};
      const cria = await http.call('POST', '/api/v1/clients', { name: 'Cliente em somente leitura' }, A.socio.token);
      const edita = await http.call('PATCH', `/api/v1/tasks/${A.tarefa}`, { content: 'mudou em somente leitura' }, A.socio.token);
      const envia = await http.upload(`/api/v1/project-references/upload?project_id=${A.p1}&name=ro.png`, require('../lib/arquivos.cjs').PNG, 'image/png', A.socio.token);
      const le = await http.call('GET', '/api/v1/projects', undefined, A.socio.token);
      const gravou = db.valor(`select (select count(*) from public.clients where name = 'Cliente em somente leitura') + (select count(*) from public.project_tasks where id=${q(A.tarefa)} and content <> 'Tarefa Seg')`);
      R.ok('C.10', 'Licenca vencida: le tudo e nao grava nada', recusado(cria.status) && recusado(edita.status) && recusado(envia.status) && le.status === 200 && gravou === '0',
        `plano ${JSON.stringify(plano).slice(0, 120)}; criar ${cria.status} ${cria.json && cria.json.code}, editar ${edita.status}, enviar ${envia.status}, ler ${le.status}, gravou ${gravou}`);
    } finally {
      db.sql(`delete from public.office_licenses where office_id = ${q(of)}`);
    }
  }

  R.manual('C.2', 'Telas proibidas pelo endereco', 'guarda de rota da tela (fase 7, 7.2 a 7.10); a API ja e conferida acima');
};
