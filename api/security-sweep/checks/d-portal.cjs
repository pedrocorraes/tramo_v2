'use strict';
// Bloco D: portal do cliente convidado.
const { data } = require('../lib/http.cjs');
const { q } = require('../lib/db.cjs');
const negado = (s) => s === 403 || s === 404;
const recusado = (s) => s >= 400 && s < 500;
const CAMPOS_INTERNOS = ['valor_hora', 'phone', 'data_nascimento', 'cpf', 'rg', 'cnpj', 'expected_margin', 'encrypted_password'];

// Procura campos internos com valor em qualquer nivel do JSON.
function camposInternos(obj, achados = [], caminho = '') {
  if (Array.isArray(obj)) obj.forEach((x, i) => camposInternos(x, achados, `${caminho}[${i}]`));
  else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (CAMPOS_INTERNOS.includes(k) && v !== null && v !== '' && v !== undefined) achados.push(`${caminho}.${k}`);
      camposInternos(v, achados, `${caminho}.${k}`);
    }
  }
  return achados;
}

module.exports = async function blocoD(ctx) {
  const { http, db, fx, R } = ctx;
  const { A } = fx;
  const g = A.convidado.token;
  R.secao('D. Portal do cliente');

  // D.1
  {
    const meus = await http.call('GET', '/api/v1/guest/projects', undefined, g);
    const p2 = await http.call('GET', `/api/v1/guest/projects/${A.p2}`, undefined, g);
    const internos = [
      ['GET', `/api/v1/projects/${A.p2}`], ['GET', `/api/v1/projects/${A.p2}/meetings`], ['GET', '/api/v1/projects'], ['GET', `/api/v1/tasks?project_id=${A.p1}`], ['GET', '/api/v1/team/members'],
      ['GET', '/api/v1/clients'], ['GET', '/api/v1/finance/transactions'], ['GET', `/api/v1/project-files/folders?project_id=${A.p2}`],
    ];
    const abriu = [];
    for (const [m, p] of internos) {
      const r = await http.call(m, p, undefined, g);
      if (!(negado(r.status) || (r.status === 200 && (data(r) === null || (Array.isArray(data(r)) && data(r).length === 0))))) abriu.push(`${p}: ${r.status}`);
    }
    const lista = data(meus) || [];
    const soP1 = Array.isArray(lista) && lista.length === 1 && JSON.stringify(lista).includes(A.p1);
    R.ok('D.1', 'O convidado so ve o projeto do convite e nada interno', soP1 && (negado(p2.status) || data(p2) === null) && abriu.length === 0,
      `projetos ${Array.isArray(lista) ? lista.length : '?'}, P2 ${p2.status}; ${abriu.join('; ')}`);
  }

  // D.2: convite cancelado e convite de outro e-mail
  {
    let r = await http.call('POST', '/api/v1/project-guests', { project_id: A.p1, email: fx.email('cliente-cancelado'), name: 'Cancelado Seg', access_level: 'client' }, A.socio.token);
    const cancelado = data(r) || {};
    await http.call('POST', `/api/v1/project-guests/${cancelado.id}/revoke`, {}, A.socio.token);
    const conta = await fx.cadastrar('cliente-cancelado', 'Cancelado Seg');
    const c1 = await http.call('POST', `/api/v1/invites/${cancelado.invite_token}/claim`, {}, conta.token);
    r = await http.call('POST', '/api/v1/project-guests', { project_id: A.p1, email: fx.email('cliente-outro'), name: 'Outro Seg', access_level: 'client' }, A.socio.token);
    const outro = data(r) || {};
    const c2 = await http.call('POST', `/api/v1/invites/${outro.invite_token}/claim`, {}, A.convidado.token);
    const det = await http.call('GET', `/api/v1/invites/${outro.invite_token}`);
    const detVaza = ['office_id', 'project_id', '"id"'].filter((k) => (det.text || '').includes(k));
    R.ok('D.2', 'Convite cancelado e convite de outro e-mail nao dao acesso', c1.json && c1.json.code === 'INVITE-REVOKED' && c2.json && c2.json.code === 'INVITE-EMAIL-MISMATCH',
      `cancelado ${c1.status} ${c1.json && c1.json.code}; outro e-mail ${c2.status} ${c2.json && c2.json.code}`);
    R.ok('D.2b', 'Os detalhes publicos do convite nao trazem ids', det.status === 200 && detVaza.length === 0, `HTTP ${det.status}; ${detVaza.join(',')}`);
    if (outro.id) await http.call('POST', `/api/v1/project-guests/${outro.id}/revoke`, {}, A.socio.token);
  }

  // D.3: o plano decide os arquivos do portal (Bloco 10)
  {
    const assinar = () => http.call('POST', '/api/v1/files/sign', { bucket: 'project-files', path: A.arquivoGerente.file_path }, g);
    const premium = await assinar();
    db.sql(`insert into public.office_licenses (office_id, plan, status, users_total, valid_until) values (${q(A.socio.office)}, 'basic', 'active', 10, now() + interval '300 days')
      on conflict (office_id) do update set plan = excluded.plan, status = excluded.status, valid_until = excluded.valid_until`);
    let basic;
    try { basic = await assinar(); } finally { db.sql(`delete from public.office_licenses where office_id = ${q(A.socio.office)}`); }
    R.ok('D.3', 'Arquivo do projeto no portal: abre no plano do teste (Premium) e e recusado no Basic', premium.status === 200 && negado(basic.status),
      `Premium ${premium.status}, Basic ${basic.status}`);
  }

  // D.4: nenhuma resposta do portal traz campo interno com valor
  {
    const rotas = ['/api/v1/guest/me', '/api/v1/guest/projects', `/api/v1/guest/projects/${A.p1}`, `/api/v1/guest/projects/${A.p1}/documents`,
      `/api/v1/project-files/folders?project_id=${A.p1}`, `/api/v1/project-items?project_id=${A.p1}`, `/api/v1/project-references?project_id=${A.p1}`,
      `/api/v1/construction/stages?project_id=${A.p1}`, `/api/v1/construction/notes?project_id=${A.p1}`, `/api/v1/construction/authors?project_id=${A.p1}`,
      `/api/v1/finance/projects/${A.p1}/summary`, `/api/v1/me/plan?office_id=${A.socio.office}`, `/api/v1/projects/${A.p1}`,
      `/api/v1/projects/${A.p1}/meetings`, `/api/v1/projects/${A.p1}/team`];
    const achados = [];
    const emails = [A.gerente.email, A.colab.email, A.coord.email, A.socio.email];
    for (const p of rotas) {
      const r = await http.call('GET', p, undefined, g);
      if (r.status !== 200) continue;
      const k = camposInternos(r.json);
      if (k.length) achados.push(`${p}: ${k.slice(0, 4).join(', ')}`);
      const e = emails.filter((x) => (r.text || '').includes(x));
      if (e.length) achados.push(`${p}: e-mail da equipe`);
    }
    R.ok('D.4', `${rotas.length} respostas do portal sem dado interno (valor da hora, telefone, CPF, margem, e-mail da equipe)`, achados.length === 0, achados.join('; '));
  }

  // D.5: o convidado muda so o status da etapa
  {
    const st = await http.call('PATCH', `/api/v1/construction/stages/${A.etapa}`, { status: 'in_progress' }, g);
    const nome = await http.call('PATCH', `/api/v1/construction/stages/${A.etapa}`, { name: 'Hack' }, g);
    const datas = await http.call('PATCH', `/api/v1/construction/stages/${A.etapa}`, { start_date: '2026-01-01' }, g);
    const apaga = await http.call('DELETE', `/api/v1/construction/stages/${A.etapa}`, undefined, g);
    const linha = db.linhas(`select name, status, coalesce(start_date::text,'') from public.project_construction_stages where id = ${q(A.etapa)}`)[0] || [];
    R.ok('D.5', 'O convidado muda o status da etapa, mas nao o nome, as datas nem apaga', st.status === 200 && recusado(nome.status) && recusado(datas.status) && recusado(apaga.status) && linha[0] === 'Etapa Seg' && !linha[2],
      `status ${st.status}, nome ${nome.status}, datas ${datas.status}, apagar ${apaga.status}; no banco ${linha.join(' | ')}`);
  }
};
