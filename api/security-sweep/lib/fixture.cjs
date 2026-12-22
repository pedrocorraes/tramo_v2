'use strict';
// O cenario de teste: dois escritorios criados pela API, com todas as pessoas e um pouco de cada tipo de dado.
// Tudo usa e-mails seg.<execucao>.<papel>@exemplo.com e sai no fim (limpar), a nao ser com --manter.
const { data } = require('./http.cjs');
const { PNG, PDF } = require('./arquivos.cjs');
const { q } = require('./db.cjs');

const SENHA = 'Seg#Teste2026';

function erroPrep(etapa, r) {
  return new Error(`preparacao falhou em "${etapa}": HTTP ${r && r.status} ${r && r.text ? r.text.slice(0, 300) : ''}`);
}

function criar(ctx, run) {
  const { http, mail, db } = ctx;
  const email = (papel) => `seg.${run}.${papel}@exemplo.com`;
  const vistos = new Set();

  async function entrar(conta) {
    const r = await http.call('POST', '/api/v1/auth/login', { email: conta.email, password: conta.senha });
    if (r.status !== 200) throw erroPrep('login ' + conta.email, r);
    conta.token = r.json.data.access_token;
    conta.refresh = r.json.data.refresh_token;
    return conta;
  }

  // Cadastro, link do Mailpit (com a senha, regra S13) e login.
  async function cadastrar(papel, nome) {
    const conta = { papel, email: email(papel), senha: SENHA, nome };
    let r = await http.call('POST', '/api/v1/auth/register', { email: conta.email, password: SENHA, name: nome });
    if (r.status !== 201) throw erroPrep('cadastro ' + papel, r);
    const m = await mail.esperar(conta.email, 'Confirme', vistos);
    if (!m) throw new Error('preparacao: o e-mail de confirmacao de ' + conta.email + ' nao chegou ao Mailpit');
    r = await http.call('POST', '/api/v1/auth/verify-email', { token: mail.token(m), password: SENHA });
    if (r.status !== 200) throw erroPrep('confirmar ' + papel, r);
    await entrar(conta);
    const me = data(await http.call('GET', '/api/v1/me', undefined, conta.token));
    conta.id = me && me.user ? me.user.id : null;
    conta.office = me && me.user ? me.user.office_id : null;
    return conta;
  }

  async function convidar(dono, papel, role, nome) {
    const r = await http.call('POST', '/api/v1/team/invitations', { email: email(papel), role, full_name: nome }, dono.token);
    if (r.status !== 201) throw erroPrep('convite ' + papel, r);
    return cadastrar(papel, nome);
  }

  const fx = { run, email, SENHA, entrar, cadastrar, convidar, vistos };

  fx.montar = async function montar() {
    const A = {};
    const B = {};
    A.socio = await cadastrar('socio-a', 'Socio A Seg');
    A.admin = await convidar(A.socio, 'admin-a', 'admin', 'Admin A Seg');
    A.gerente = await convidar(A.socio, 'gerente-a', 'manager', 'Gerente A Seg');
    A.coord = await convidar(A.socio, 'coord-a', 'team', 'Coordenador A Seg');
    A.colab = await convidar(A.socio, 'colab-a', 'member', 'Colaborador A Seg');
    B.socio = await cadastrar('socio-b', 'Socio B Seg');
    B.senha = await convidar(B.socio, 'senha-b', 'member', 'Troca Senha B Seg');
    B.bloq = await convidar(B.socio, 'bloq-b', 'member', 'Bloqueio B Seg');
    B.arq = await convidar(B.socio, 'arq-b', 'member', 'Arquivada B Seg');
    fx.A = A; fx.B = B;
    // dados pessoais nos perfis (para o C.4 conferir que nao vazam): direto no banco, so nas contas do cenario
    // (valores diferentes por pessoa, para saber de quem e o dado que aparecer)
    A.privados = {};
    [[A.gerente, '11911110001', '1980-01-02'], [A.coord, '11922220002', '1985-03-04'], [A.colab, '11933330003', '1990-05-06']].forEach(([p, tel, nasc]) => {
      A.privados[p.id] = { tel, nasc, nome: p.papel };
      db.sql(`update public.profiles set valor_hora = 87.5, phone = ${q(tel)}, data_nascimento = ${q(nasc)} where id = ${q(p.id)}`);
    });

    const T = A.socio.token;
    let r = await http.call('POST', '/api/v1/clients', { name: 'Cliente Seg A' }, T);
    if (r.status !== 201) throw erroPrep('cliente A', r);
    A.cliente = data(r).id;
    r = await http.call('POST', '/api/v1/projects', { title: 'Seg P1', client_id: A.cliente }, T);
    if (r.status !== 201) throw erroPrep('projeto P1', r);
    A.p1 = data(r).id;
    r = await http.call('POST', '/api/v1/projects', { title: 'Seg P2 (sem equipe)', client_id: A.cliente }, T);
    if (r.status !== 201) throw erroPrep('projeto P2', r);
    A.p2 = data(r).id;
    for (const pessoa of [A.coord, A.colab]) {
      r = await http.call('POST', `/api/v1/projects/${A.p1}/team`, { user_id: pessoa.id }, T);
      if (r.status !== 201) throw erroPrep('equipe do P1', r);
    }
    A.colunaGeral = db.valor(`select id from public.project_columns where project_id = ${q(A.p1)} and is_general`);
    r = await http.call('POST', '/api/v1/tasks', { content: 'Tarefa Seg', project_id: A.p1, column_id: A.colunaGeral, assignee_id: A.colab.id }, T);
    if (r.status !== 201) throw erroPrep('tarefa', r);
    A.tarefa = data(r).id;
    A.colunaGeralP2 = db.valor(`select id from public.project_columns where project_id = ${q(A.p2)} and is_general`);
    r = await http.call('POST', '/api/v1/tasks', { content: 'Tarefa Seg P2', project_id: A.p2, column_id: A.colunaGeralP2 }, T);
    if (r.status !== 201) throw erroPrep('tarefa P2', r);
    A.tarefaP2 = data(r).id;

    r = await http.call('POST', '/api/v1/project-files/folders', { project_id: A.p1, name: 'Seg' }, T);
    if (r.status !== 201) throw erroPrep('pasta', r);
    A.pasta = data(r).id;
    r = await http.upload(`/api/v1/project-files/upload?project_id=${A.p1}&folder_id=${A.pasta}&name=planta.pdf`, PDF, 'application/pdf', A.gerente.token);
    if (r.status !== 201) throw erroPrep('arquivo do Gerente', r);
    A.arquivoGerente = data(r);
    r = await http.upload(`/api/v1/project-files/upload?project_id=${A.p1}&folder_id=${A.pasta}&name=esboco.png`, PNG, 'image/png', A.colab.token);
    if (r.status !== 201) throw erroPrep('arquivo do Colaborador', r);
    A.arquivoColab = data(r);
    r = await http.upload(`/api/v1/project-references/upload?project_id=${A.p1}&name=referencia.png`, PNG, 'image/png', A.colab.token);
    if (r.status !== 201) throw erroPrep('referencia', r);
    A.referencia = data(r).id;
    r = await http.call('POST', '/api/v1/project-items', { project_id: A.p1, name: 'Item Seg' }, A.colab.token);
    if (r.status !== 201) throw erroPrep('item', r);
    A.item = data(r).id;
    r = await http.call('POST', `/api/v1/projects/${A.p1}/meetings`, { title: 'Ata Seg', date: '2026-11-10T14:00:00-03:00', content: 'Pauta' }, A.colab.token);
    if (r.status !== 201) throw erroPrep('ata', r);
    A.ata = data(r).id;

    r = await http.call('POST', '/api/v1/quote-sectors', { name: 'Setor Seg' }, A.gerente.token);
    if (r.status !== 201) throw erroPrep('setor das cotacoes', r);
    const setor = data(r).id;
    r = await http.call('POST', '/api/v1/suppliers', { name: 'Fornecedor Seg' }, A.gerente.token);
    if (r.status !== 201) throw erroPrep('fornecedor', r);
    const fornecedor = data(r).id;
    r = await http.call('POST', '/api/v1/quotes', { project_id: A.p1, sector_id: setor, supplier_id: fornecedor, amount: 100, requested_on: '2026-11-10' }, A.gerente.token);
    if (r.status !== 201) throw erroPrep('cotacao', r);
    A.cotacao = data(r).id;
    r = await http.put(`/api/v1/quotes/${A.cotacao}/file?name=cotacao.pdf`, PDF, 'application/pdf', A.gerente.token);
    if (r.status >= 300) throw erroPrep('arquivo da cotacao', r);
    A.cotacaoArquivo = db.valor(`select file_path from public.project_quotes where id = ${q(A.cotacao)}`);

    r = await http.call('GET', '/api/v1/finance/categories?tipo=despesa', undefined, T);
    const cat = (data(r) || [])[0];
    if (!cat) throw erroPrep('categoria de despesa', r);
    r = await http.call('POST', '/api/v1/finance/transactions', { descricao: 'Lancamento Seg', valor: 10, tipo: 'despesa', data_transacao: '2026-11-10', categoria_id: cat.id }, T);
    if (r.status !== 201) throw erroPrep('lancamento', r);
    A.lancamento = data(r).id;
    r = await http.upload(`/api/v1/finance/attachments/upload?lancamento_id=${A.lancamento}&name=comprovante.pdf`, PDF, 'application/pdf', T);
    if (r.status !== 201) throw erroPrep('comprovante', r);
    A.anexo = data(r);

    r = await http.call('POST', '/api/v1/construction/stages', { project_id: A.p1, name: 'Etapa Seg' }, T);
    if (r.status !== 201) throw erroPrep('etapa da obra', r);
    A.etapa = data(r).id;

    // convidado do portal (cliente) no P1
    r = await http.call('POST', '/api/v1/project-guests', { project_id: A.p1, email: email('cliente-a'), name: 'Cliente Portal Seg', access_level: 'client' }, T);
    if (r.status !== 201) throw erroPrep('convite do portal', r);
    A.conviteToken = data(r).invite_token;
    A.conviteId = data(r).id;
    A.convidado = await cadastrar('cliente-a', 'Cliente Portal Seg');
    r = await http.call('POST', `/api/v1/invites/${A.conviteToken}/claim`, {}, A.convidado.token);
    if (r.status !== 200) throw erroPrep('aceite do convite do portal', r);

    // B tambem tem um projeto, para as listas
    r = await http.call('POST', '/api/v1/clients', { name: 'Cliente Seg B' }, B.socio.token);
    B.cliente = data(r) && data(r).id;
    r = await http.call('POST', '/api/v1/projects', { title: 'Seg B1', client_id: B.cliente }, B.socio.token);
    B.p1 = data(r) && data(r).id;
    return fx;
  };

  // Apaga o que o cenario criou (desta execucao, ou de todas com --limpar). So linhas que apontam para os ids do cenario.
  fx.limpar = function limpar(todas) {
    const padrao = todas ? 'seg.%@exemplo.com' : `seg.${run}.%@exemplo.com`;
    const ids = db.linhas(
      `select 'u', id from auth.users where email like ${q(padrao)} ` +
      `union all select 'o', p.office_id from public.profiles p where p.email like ${q(padrao)} and p.office_id is not null ` +
      `and p.office_id not in (select office_id from public.profiles where email not like ${q(padrao)} and office_id is not null) ` +
      `union all select 'p', pr.id from public.projects pr join public.profiles p on p.office_id = pr.office_id where p.email like ${q(padrao)} and p.role = 'owner'`);
    if (!ids.length) return { linhas: 0 };
    // arquivos no volume: pasta do projeto, pasta do usuario nos anexos e os avatares/logos com o id do usuario no nome
    const projetos = ids.filter((x) => x[0] === 'p').map((x) => x[1]);
    const usuarios = ids.filter((x) => x[0] === 'u').map((x) => x[1]);
    const rm = [];
    for (const p of projetos) rm.push(`/data/files/project-files/${p}`, `/data/files/construction_media/${p}`);
    for (const u of usuarios) rm.push(`/data/files/lancamento-anexos/${u}`, `/data/files/avatars/${u}-*`, `/data/files/logos/${u}-*`);
    if (rm.length) { try { db.noContainerApi('rm -rf ' + rm.join(' ')); } catch (e) { /* container parado */ } }
    // banco: em replica (sem gatilhos), apaga toda linha que aponta para um id do cenario, em qualquer coluna uuid,
    // repetindo ate nada mais sair. Ids de outras pessoas nunca entram na lista.
    const lista = [...new Set(ids.map((x) => x[1]))].map(q).join(',');
    db.sql(`set session_replication_role = replica;
create temp table seg_del(id uuid primary key);
insert into seg_del select unnest(array[${lista}]::uuid[]) on conflict do nothing;
do $$
declare t record; n bigint; total bigint; volta int := 0;
begin
  loop
    total := 0; volta := volta + 1;
    for t in
      select c.table_schema as s, c.table_name as tb, c.column_name as col,
        exists (select 1 from information_schema.columns k where k.table_schema = c.table_schema and k.table_name = c.table_name and k.column_name = 'id' and k.data_type = 'uuid') as tem_id
      from information_schema.columns c
      join information_schema.tables x on x.table_schema = c.table_schema and x.table_name = c.table_name and x.table_type = 'BASE TABLE'
      where c.table_schema in ('public', 'auth') and c.data_type = 'uuid'
    loop
      if t.tem_id and t.col <> 'id' then
        execute format('insert into seg_del select id from %I.%I where %I in (select id from seg_del) on conflict do nothing', t.s, t.tb, t.col);
      end if;
      execute format('delete from %I.%I where %I in (select id from seg_del)', t.s, t.tb, t.col);
      get diagnostics n = row_count; total := total + n;
    end loop;
    exit when total = 0 or volta >= 12;
  end loop;
end $$;`);
    return { linhas: ids.length };
  };

  return fx;
}

module.exports = { criar, SENHA };
