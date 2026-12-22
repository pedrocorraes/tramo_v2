// Cenas do módulo "Equipe" (equipe). O convite pendente é o da demonstração (docs/ajuda/demo_traco_vivo.md). Nada aqui
// grava: as janelas são só abertas; "papel: 'owner'" finge o Sócio Titular só na leitura do perfil (não há conta de teste
// Sócio). O desempenho usa um mês cheio de ponto e horas fingido na leitura (o mesmo das cenas dos Conceitos).
const JANELA = '.fixed.inset-0';
const OFFICE = 'b44ef148-d3e8-4b82-9d6c-f8a77592e064';
const T_REVISAR = '7daca92a-324f-4195-bd25-97b61d571562';   // Revisar o layout da cozinha (Residência Albuquerque)
const RESIDENCIA_ALBUQUERQUE = '791809be-4b08-4ff5-b82e-0ac414edf23a';
const T_AVULSA = '62cb77b6-9afe-4811-92ce-92353e548ef3';    // Separar os documentos para o contador (avulsa da conta de teste)
const iso = (d) => d.toISOString();
const dec = (u) => { try { return decodeURIComponent(u); } catch { return u; } };
const INICIO_DO_MES = new Date().getDate() < 5;
// volta um mês no desempenho quando o fingimento é do mês anterior (o botão ‹ ao lado do nome do mês)
const MES_DO_FINGIMENTO = async (t) => {
  if (!INICIO_DO_MES) return;
  await t.pagina.evaluate(() => { const span = Array.from(document.querySelectorAll('span.capitalize')).find((s) => /\d{4}/.test(s.innerText)); const b = span && span.previousElementSibling; if (b && b.tagName === 'BUTTON') b.click(); });
  await t.esperar(1800);
};
const MES_CHEIO = (t) => {
  const uid = t.uid();
  // nos primeiros dias do mês não há "mês cheio" ainda: o fingimento usa o mês ANTERIOR inteiro e a cena volta um mês
  // (o desempenho abre no mês atual — Item 300); fora disso, o mês atual até ontem
  const hoje = new Date(); const ref = INICIO_DO_MES ? new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1) : hoje;
  const ano = ref.getFullYear(); const mes = ref.getMonth(); const fim = INICIO_DO_MES ? new Date(ano, mes + 1, 0).getDate() + 1 : hoje.getDate();
  const dias = []; for (let d = 1; d < fim; d++) { const x = new Date(ano, mes, d); if (x.getDay() !== 0 && x.getDay() !== 6) dias.push(d); }
  const em = (d, h, m = 0) => new Date(ano, mes, d, h, m, 0, 0);
  const shifts = []; const logs = []; let n = 0;
  const id = (p) => `00000000-0000-4000-8000-${p}${String(n++).padStart(6, '0')}`;
  for (const [i, d] of dias.entries()) {
    shifts.push({ id: id('c1'), user_id: uid, office_id: OFFICE, started_at: iso(em(d, 8, 30)), ended_at: iso(em(d, 12, 0)), ended_reason: 'pause', is_manual: false, created_by: uid, updated_by: null });
    shifts.push({ id: id('c1'), user_id: uid, office_id: OFFICE, started_at: iso(em(d, 13, 0)), ended_at: iso(em(d, 17, 30)), ended_reason: 'end', is_manual: false, created_by: uid, updated_by: null });
    logs.push({ id: id('c2'), task_id: T_REVISAR, user_id: uid, office_id: OFFICE, start_time: iso(em(d, 9, 0)), end_time: iso(em(d, 14, 30)), duration_minutes: 330, description: null, is_manual: false, revision_number: 0, created_at: iso(em(d, 14, 30)), created_by: uid, updated_by: null,
      task: { id: T_REVISAR, content: 'Revisar o layout da cozinha', project_id: RESIDENCIA_ALBUQUERQUE, column_id: null, project: { nome_project: 'Residência Albuquerque' }, column: null } });
    if (i % 2 === 0) logs.push({ id: id('c2'), task_id: T_AVULSA, user_id: uid, office_id: OFFICE, start_time: iso(em(d, 15, 0)), end_time: iso(em(d, 16, 0)), duration_minutes: 60, description: null, is_manual: false, revision_number: 0, created_at: iso(em(d, 16, 0)), created_by: uid, updated_by: null,
      task: { id: T_AVULSA, content: 'Separar os documentos para o contador', project_id: null, column_id: null, project: null, column: null } });
  }
  t.fingirLeitura(/\/rest\/v1\/work_shifts\?/, (url) => { const u = dec(url); return u.includes(`user_id=eq.${uid}`) && /started_at=gte\./.test(u) && /started_at=lte\./.test(u) ? shifts : undefined; });
  t.fingirLeitura(/\/rest\/v1\/task_time_logs\?/, (url) => { const u = dec(url); return u.includes(`user_id=eq.${uid}`) && /start_time=gte\./.test(u) && /start_time=lte\./.test(u) ? logs : undefined; });
};
// a janela Definir Carga de Trabalho da primeira pessoa que a conta de teste configura
// 13/12/2026 (autorizado pelo Pedro): a conta de teste finge o Sócio Titular (papel 'owner', só na leitura); o Titular de
// verdade do Traço Vivo aparece como Administrador (e Sócio, pela lista do banco) para não haver dois Titulares na tela. Com
// `gerenteVira`, o primeiro Gerente aparece como Administrador (não Sócio), para a escolha Sócio / Administrador. Nada é gravado.
const FINGIR_TITULAR = ({ gerenteVira = false } = {}) => (t) => {
  const uid = t.uid();
  let gerente = null;
  t.fingirLeitura(/\/rest\/v1\/profiles\?/, (url) => (dec(url).includes(`id=eq.${uid}`) ? undefined : {
    transformar: (b) => {
      const f = (x) => {
        if (!x || typeof x !== 'object') return x;
        if (x.role === 'owner' && x.id !== uid) return { ...x, role: 'admin' };
        if (gerenteVira && x.role === 'manager' && (!gerente || gerente === x.id)) { gerente = x.id; return { ...x, role: 'admin' }; }
        return x;
      };
      return Array.isArray(b) ? b.map(f) : f(b);
    },
  }));
};
const ABRIR_CARGA = async (t) => { await t.clicar('main button[title="Configurar Capacidade de Trabalho"]', 900); await t.esperarTexto('Definir Carga de Trabalho', 8000); };


// o histórico do valor/hora da pessoa aberta na engrenagem — só na leitura (a tabela profile_hourly_rates existe desde o
// Bloco 34, mas o Traço Vivo não tem períodos): dois períodos, o de hoje com o valor/hora de hoje da pessoa
const HISTORICO_VALOR_HORA = (t) => {
  const uid = t.uid();
  const ano = new Date().getFullYear();
  t.fingirLeitura(/\/rest\/v1\/profile_hourly_rates\?/, (url) => {
    const u = dec(url);
    if (/select=id&/.test(u) || /limit=1$/.test(u)) return undefined; // a conferência "a tabela existe" segue de verdade
    const m = u.match(/profile_id=(?:in\.\(([^)]*)\)|eq\.([0-9a-f-]+))/);
    const ids = m ? (m[1] ? m[1].split(',') : [m[2]]) : [];
    return ids.flatMap((pid) => [
      { id: `00000000-0000-4000-8000-00000000${pid.slice(0, 2)}a1`, office_id: OFFICE, profile_id: pid, valor_hora: 110, vale_a_partir_de: `${ano - 1}-06-01`, created_at: null, updated_at: null, created_by: uid, updated_by: null },
      { id: `00000000-0000-4000-8000-00000000${pid.slice(0, 2)}a2`, office_id: OFFICE, profile_id: pid, valor_hora: 120, vale_a_partir_de: `${ano}-03-01`, created_at: null, updated_at: null, created_by: uid, updated_by: null },
    ]);
  });
};

export default [
  {
    artigo: 'equipe-adicionar', nome: '01-adicionar', papel: 'admin', larguras: [1280, 390], rota: '/team',
    antes: async (t) => { await t.rolarAte('Adicionar Colaborador'); },
    destaque: ({ mobile }) => ({ texto: 'Adicionar Colaborador', seta: mobile ? undefined : 'esquerda' }),
    recorte: 'principal',
  },
  {
    artigo: 'equipe-adicionar', nome: '02-convite-pendente', papel: 'admin', larguras: [1280, 390], rota: '/team',
    antes: async (t) => { await t.rolarAte('Convite pendente'); },
    destaque: ({ mobile }) => ({ texto: 'Convite pendente', contem: true, ancestral: 3, seta: mobile ? undefined : 'esquerda', folga: 6 }),
    recorte: 'principal',
  },

  // ---- Rodada 4 ----
  {
    artigo: 'equipe-nomes-dos-papeis', nome: '01-nomes-dos-papeis', papel: 'admin', larguras: [1280], rota: '/team',
    espera: 3500,
    antes: async (t) => { await t.clicarTexto('Nomes dos papéis', 'main', 900); await t.esperarTexto('Como cada papel aparece', 8000); },
    depois: async (t) => { await t.esc(); },
    recorte: 'janela',
  },
  {
    artigo: 'equipe-capacidade', nome: '01-definir-carga', papel: 'admin', larguras: [1280], rota: '/team',
    altura: 900, espera: 3500,
    antes: ABRIR_CARGA,
    depois: async (t) => { await t.esc(); },
    recorte: 'janela',
  },
  {
    artigo: 'equipe-contato', nome: '01-contato', papel: 'admin', larguras: [1280], rota: '/team',
    altura: 900, espera: 3500,
    antes: async (t) => { await ABRIR_CARGA(t); await t.rolarAte('Data de nascimento'); },
    depois: async (t) => { await t.esc(); },
    destaque: { texto: 'Contato', ancestral: 1, folga: 6, escopo: JANELA },
    recorte: 'janela',
  },
  {
    artigo: 'equipe-aviso-ao-sair', nome: '01-aviso-ao-sair', papel: 'admin', larguras: [1280], rota: '/team',
    altura: 900, espera: 3500,
    antes: async (t) => { await ABRIR_CARGA(t); await t.rolarAte('Intervalo entre avisos'); },
    depois: async (t) => { await t.esc(); },
    destaque: { texto: 'Aviso ao sair', ancestral: 1, folga: 6, escopo: JANELA },
    recorte: 'janela',
  },
  {
    artigo: 'equipe-desempenho', nome: '01-desempenho', papel: 'admin', larguras: [1280], rota: '/profile',
    altura: 950, espera: 3500, leituras: MES_CHEIO,
    antes: async (t) => { await t.clicarTexto('Meu Desempenho', 'main', 2000); await t.esperarTexto('APROVEITAMENTO', 10000); await MES_DO_FINGIMENTO(t); },
    recorte: 'janela',
  },
  {
    artigo: 'equipe-desempenho', nome: '02-celular', papel: 'admin', larguras: [390], rota: '/profile',
    espera: 3500, leituras: MES_CHEIO,
    antes: async (t) => { await t.clicarTexto('Meu Desempenho', 'main', 2000); await t.esperarTexto('APROVEITAMENTO', 10000); await MES_DO_FINGIMENTO(t); },
    recorte: 'tela',
  },
  {
    artigo: 'equipe-arquivar', nome: '01-arquivar', papel: 'admin', larguras: [1280], rota: '/team',
    altura: 900, espera: 3500,
    antes: async (t) => { await t.clicar('main button[title="Arquivar Colaborador"]', 900); await t.esperarTexto('Arquivar Colaborador?', 8000); },
    depois: async (t) => { await t.esc(); },
    recorte: 'janela',
  },
  {
    artigo: 'equipe-transferir-titularidade', nome: '01-transferir', papel: 'owner', larguras: [1280], rota: '/team',
    altura: 900, espera: 3500, leituras: FINGIR_TITULAR(),
    // 13/12/2026: com uma pessoa escolhida e "Para onde vai o Titular atual?" em Sócio (o padrão); nunca clica em Transferir
    antes: async (t) => {
      await t.clicarTexto('Transferir titularidade', 'main', 900); await t.esperarTexto('Transferir a titularidade', 8000);
      await t.pagina.evaluate(() => { const s = document.querySelector('.fixed.inset-0 select'); if (s && s.options.length > 1) { s.value = s.options[1].value; s.dispatchEvent(new Event('change', { bubbles: true })); } });
      await t.esperar(700);
    },
    depois: async (t) => { await t.esc(); },
    recorte: 'janela',
  },

  // ---- Rodada 6 ----
  {
    // o aviso "Valor/hora não configurado" (ef66929) no cartão de quem está com o valor da hora em 0 ou vazio — só para quem configura
    artigo: 'equipe-capacidade', nome: '02-valor-hora-nao-configurado', papel: 'admin', larguras: [1280], rota: '/team',
    altura: 900, espera: 3500,
    antes: async (t) => { await t.rolarAte('Valor/hora não configurado'); },
    destaque: { texto: 'Valor/hora não configurado', seta: 'esquerda', escopo: 'main' },
    recorte: { texto: 'Valor/hora não configurado', ancestral: 4, escopo: 'main' },
  },

  // ---- Versão nova (11/11/2026) ----
  // (13/12/2026: a cena do interruptor da chave do Titular saiu — a chave virou o Sócio, Item 4; os prints do cartão Sócios e da
  // escolha Sócio / Administrador são só do Titular e o Pedro tira)
  // Valor/hora por período (Bloco 34): o histórico da pessoa da engrenagem é fingido só na leitura (dois períodos, o de hoje
  // igual ao valor/hora de hoje dela); nada é gravado — o formulário é aberto e nunca enviado.
  {
    artigo: 'equipe-valor-hora-historico', nome: '02-historico', papel: 'admin', larguras: [1280], rota: '/team',
    altura: 1000, espera: 3500,
    leituras: HISTORICO_VALOR_HORA,
    antes: async (t) => { await ABRIR_CARGA(t); await t.esperarTexto('Mudar o valor', 8000); await t.rolarAte('Mudar o valor'); },
    depois: async (t) => { await t.esc(); },
    destaque: { seletor: '[data-valor-hora-historico]', folga: 6, escopo: JANELA },
    recorte: 'janela',
  },
  {
    artigo: 'equipe-valor-hora-historico', nome: '01-mudar-o-valor', papel: 'admin', larguras: [1280], rota: '/team',
    altura: 1000, espera: 3500,
    leituras: HISTORICO_VALOR_HORA,
    antes: async (t) => {
      await ABRIR_CARGA(t); await t.esperarTexto('Mudar o valor', 8000);
      await t.clicarTexto('Mudar o valor', JANELA, 700);
      await t.esperarTexto('A partir de quando?', 5000);
      await t.preencher('[data-valor-hora-historico] input:not([type="date"])', '150', JANELA).catch(() => {});
      await t.rolarAte('A partir de quando?');
    },
    depois: async (t) => { await t.esc(); },
    destaque: { texto: 'A partir de quando?', ancestral: 1, folga: 6, escopo: JANELA },
    recorte: 'janela',
  },
  // ---- Versão nova (13/12/2026) ----
  // Bloco 60: a janela da lixeira do convite pendente com uma tarefa agendada, uma sem data e um item — as tarefas e o item são
  // fingidos só na leitura (o convite pendente do Traço Vivo não tem nenhum); a janela é aberta e fechada, nada é gravado.
  {
    artigo: 'equipe-arquivar', nome: '02-excluir-convite', papel: 'admin', larguras: [1280], rota: '/team',
    altura: 900, espera: 3500,
    leituras: (t) => {
      const sel = 'select=id,content,project_id,start_date,due_date,revision_count,status,task_status';
      t.fingirLeitura(/\/rest\/v1\/project_tasks\?/, (url) => {
        const u = dec(url);
        if (u.includes(sel) && u.includes('assignee_id=eq.')) return [
          { id: '00000000-0000-4000-8000-0000000c6001', content: 'Levantamento métrico do imóvel', project_id: RESIDENCIA_ALBUQUERQUE, start_date: '2026-12-15', due_date: '2026-12-15', revision_count: 0, status: 'todo', task_status: 'todo' },
          { id: '00000000-0000-4000-8000-0000000c6002', content: 'Reunião de briefing com o cliente', project_id: RESIDENCIA_ALBUQUERQUE, start_date: null, due_date: null, revision_count: 0, status: 'todo', task_status: 'todo' },
        ];
        return undefined;
      });
      t.fingirLeitura(/\/rest\/v1\/task_checklists\?/, (url) => (dec(url).includes('assignee_id=eq.') ? [{ id: '00000000-0000-4000-8000-0000000c6003', content: 'Medir a cozinha', task_id: T_REVISAR }] : undefined));
    },
    antes: async (t) => { await t.clicar('main button[title="Excluir Convite Pendente"]', 900); await t.esperarTexto('Passar tudo para', 10000); await t.esperar(600); },
    depois: async (t) => { await t.esc(); },
    destaque: { seletor: '[data-excluir-convite-destino]', folga: 6, escopo: JANELA },
    recorte: 'janela',
  },
  // Item 6 (Bloco 55): o interruptor "Pode corrigir o próprio ponto" na engrenagem de uma pessoa que a conta de teste configura
  // (abre as engrenagens até achar uma com o interruptor; o Titular e os Sócios mostram "Corrige sempre"); nada é gravado.
  {
    artigo: 'equipe-corrigir-proprio-ponto', nome: '01-interruptor', papel: 'admin', larguras: [1280], rota: '/team',
    altura: 1000, espera: 3500,
    antes: async (t) => {
      const n = await t.pagina.evaluate(() => document.querySelectorAll('main button[title="Configurar Capacidade de Trabalho"]').length);
      for (let i = 0; i < n; i++) {
        await t.pagina.evaluate((i) => document.querySelectorAll('main button[title="Configurar Capacidade de Trabalho"]')[i].click(), i);
        await t.esperarTexto('Definir Carga de Trabalho', 8000); await t.esperar(1200);
        if (await t.pagina.evaluate(() => !!document.querySelector('[data-ponto-proprio]'))) break;
        await t.esc(); await t.esperar(500);
      }
      await t.pagina.evaluate(() => document.querySelector('[data-ponto-proprio]')?.scrollIntoView({ block: 'center' }));
      await t.esperar(500);
    },
    depois: async (t) => { await t.esc(); },
    destaque: { seletor: '[data-ponto-proprio]', folga: 6, escopo: JANELA },
    recorte: 'janela',
  },
  // ---- 13/12/2026, os prints do Titular (autorizados pelo Pedro: o Titular fingido só no navegador, nada gravado) ----
  {
    artigo: 'equipe-chave-do-titular', nome: '01-cartao-socios', papel: 'owner', larguras: [1280], rota: '/team',
    altura: 900, espera: 3500, leituras: FINGIR_TITULAR(),
    antes: async (t) => { await t.esperarTexto('Adicionar sócio', 10000); await t.esperar(800); },
    destaque: { texto: 'Adicionar sócio', seta: 'baixo', escopo: 'main' },
    recorte: { texto: 'Os donos do escritório', contem: true, ancestral: 4, escopo: 'main' },
  },
  {
    artigo: 'equipe-chave-do-titular', nome: '02-papel-socio', papel: 'owner', larguras: [1280], rota: '/team',
    altura: 1000, espera: 3500, leituras: FINGIR_TITULAR({ gerenteVira: true }),
    antes: async (t) => {
      // a engrenagem do primeiro Administrador (o cartão Administradores: ninguém ali é Sócio)
      await t.pagina.evaluate(() => {
        const h = Array.from(document.querySelectorAll('main h3')).find((x) => x.innerText.trim() === 'Administradores');
        let card = h; for (let i = 0; i < 5 && card; i++) card = card.parentElement; // h3 › título › texto › cabeçalho › cartão
        const bt = card && card.querySelector('button[title="Configurar Capacidade de Trabalho"]'); if (bt) bt.click();
      });
      await t.esperarTexto('Definir Carga de Trabalho', 8000); await t.esperar(1500);
      await t.pagina.evaluate(() => {
        const lab = Array.from(document.querySelectorAll('.fixed.inset-0 label')).find((l) => l.innerText.trim().toUpperCase() === 'PAPEL');
        const sel = lab && lab.parentElement.querySelector('select');
        if (sel) { const o = Array.from(sel.options).find((x) => x.value === 'socio'); if (o) { sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); } }
      });
      await t.esperar(500);
      await t.clicarTexto('Alterar', '.fixed.inset-0', 900);
      await t.esperarTexto('A partir de hoje', 8000); await t.esperar(500);
    },
    depois: async (t) => { await t.esc(); await t.esc(); },
    recorte: 'janela',
  },
];
