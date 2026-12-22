// Cenas do módulo "Projetos" (projetos). Ids da demonstração: docs/ajuda/demo_traco_vivo.md.
// Nada aqui grava: janelas abertas e preenchidas nunca são salvas; o que precisaria existir (horas lançadas,
// eletrodomésticos, um projeto sem Template) entra só na leitura, no navegador de teste.
const JANELA = '.fixed.inset-0';
const RESIDENCIA_ALBUQUERQUE = '791809be-4b08-4ff5-b82e-0ac414edf23a';
const COBERTURA_BOSQUE_ALTO = 'ebbf94e3-0787-4022-8034-b01d5ec04447'; // em acompanhamento (recolhido)
const RESIDENCIA_MACHADO = '67570133-abc1-4adb-b247-705b7836760f';   // Valor Contratado R$ 64.000, R$ 48.000 recebidos
const LUCAS = '68a0ae1f-b791-4c0e-a2a2-b905f3b34c98';
const T_REVISAR = '7daca92a-324f-4195-bd25-97b61d571562';     // Revisar o layout da cozinha (conta de teste)
const T_ESTUDO = '0085785c-a928-49ac-aed4-6faf546013de';      // Estudo de implantação e volumetria (Lucas)
const T_LEVANTAMENTO = '1d671788-eb01-4a45-a457-f056e016a5c6'; // Levantamento métrico do terreno/imóvel (Lucas, concluída)
const iso = (d) => d.toISOString();
const diasAtras = (n, h, m = 0) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(h, m, 0, 0); return d; };

// horas lançadas na Residência Albuquerque — só na leitura (a aba Horas e a aba Tempo)
const HORAS = (t) => {
  const uid = t.uid();
  const logs = [
    { id: '00000000-0000-4000-8000-0000000000a1', task_id: T_LEVANTAMENTO, user_id: LUCAS, duration_minutes: 240, start_time: iso(diasAtras(9, 9)), end_time: iso(diasAtras(9, 13)), description: null, is_manual: false, revision_number: 0, created_by: LUCAS, updated_by: null },
    { id: '00000000-0000-4000-8000-0000000000a2', task_id: T_ESTUDO, user_id: LUCAS, duration_minutes: 360, start_time: iso(diasAtras(5, 9)), end_time: iso(diasAtras(5, 15)), description: null, is_manual: false, revision_number: 0, created_by: LUCAS, updated_by: null },
    { id: '00000000-0000-4000-8000-0000000000a3', task_id: T_ESTUDO, user_id: LUCAS, duration_minutes: 120, start_time: iso(diasAtras(2, 14)), end_time: iso(diasAtras(2, 16)), description: 'Ajustes pedidos pelos clientes', is_manual: false, revision_number: 1, created_by: LUCAS, updated_by: null },
    { id: '00000000-0000-4000-8000-0000000000a4', task_id: T_REVISAR, user_id: uid, duration_minutes: 180, start_time: iso(diasAtras(1, 9)), end_time: iso(diasAtras(1, 12)), description: null, is_manual: false, revision_number: 0, created_by: uid, updated_by: null },
  ];
  t.fingirLeitura(/\/rest\/v1\/task_time_logs\?/, (url) => (/task_id=in\./.test(url) ? logs.filter((l) => decodeURIComponent(url).includes(l.task_id)) : undefined));
};
// Rodada 6 (Item 302): a lista "Eletros e mobiliário" da Residência Albuquerque é de verdade (37 itens que o briefing da
// demonstração criou ao sair da edição — docs/ajuda/demo_traco_vivo.md); as cenas abrem o primeiro grupo. Só na leitura:
// o briefing SEM a ligação (para o botão "Importar itens do briefing") e a lista sem a Coifa (para a linha "Fora do card e ainda no briefing").
const ABRIR_GRUPO = async (t, comodo) => {
  await t.rolarAte('Eletros e mobiliário'); await t.esperar(500);
  await t.pagina.evaluate((comodo) => { const g = document.querySelector(comodo ? `[data-eletros-card] [data-comodo="${comodo}"] > button` : '[data-eletros-card] [data-comodo] > button'); if (g && g.getAttribute('aria-expanded') !== 'true') g.click(); }, comodo || null);
  await t.esperar(700);
};
const SEM_LIGACAO = (t) => {
  t.fingirLeitura(/\/rest\/v1\/briefings\?/, () => ({ transformar: (b) => { const f = (x) => (x && x.data && typeof x.data === 'object' ? { ...x, data: Object.fromEntries(Object.entries(x.data).filter(([k]) => k !== 'itensProjeto')) } : x); return Array.isArray(b) ? b.map(f) : f(b); } }));
};
const SEM_COIFA = (t) => {
  t.fingirLeitura(/\/rest\/v1\/project_items\?/, () => ({ transformar: (b) => (Array.isArray(b) ? b.filter((x) => !(x && x.name === 'Coifa')) : b) }));
};
// as tarefas de teste soltas no Traço Vivo ("caso 293" e afins) ficam fora dos prints — só na leitura
const LIXO = (s) => typeof s === 'string' && (s.trim().length < 4 || /^(tarefa|teste|nova|opa)\b/i.test(s.trim()) || /caso 293/i.test(s));
// o motivo de travamento escrito nos testes ("travou", "Teste") vira um motivo realista — só na leitura (revisão da Rodada 3:
// a lista de projetos mostra a tarefa travada com o motivo)
const MOTIVO_DE_TESTE = /^(travou|teste)$/i;
const motivoRealista = (x) => (x && typeof x.blocked_reason === 'string' && MOTIVO_DE_TESTE.test(x.blocked_reason.trim()) ? { ...x, blocked_reason: 'Aguardando a planta aprovada pelo condomínio.' } : x);
// Rodada 4: o projeto "proposta valor" (teste do Pedro, Item 296) fica fora das listas — só na leitura
const PROJETO_DE_TESTE = /^proposta valor$|teste eletros|toledo/i; // + o "Teste Eletros" do Pedro e os projetos Toledo (testes do Item 296), só na leitura
const SEM_LIXO = (t) => {
  t.fingirLeitura(/\/rest\/v1\/project_tasks\?/, () => ({ transformar: (b) => (Array.isArray(b) ? b.filter((x) => !(x && LIXO(x.content))).map(motivoRealista) : motivoRealista(b)) }));
  t.fingirLeitura(/\/rest\/v1\/projects\?/, () => ({ transformar: (b) => (Array.isArray(b) ? b.filter((x) => !(x && (PROJETO_DE_TESTE.test(String(x.title || '')) || PROJETO_DE_TESTE.test(String(x.nome_project || ''))))) : b) }));
  // o Histórico lê os eventos com o título da tarefa gravado na linha
  t.fingirLeitura(/\/rest\/v1\/(task_status_history|task_activity_log)\?/, () => ({ transformar: (b) => (Array.isArray(b) ? b.filter((x) => !(x && LIXO(x.task_title))) : b) }));
};
const HORAS_SEM_LIXO = (t) => { SEM_LIXO(t); HORAS(t); };
// uma ata da conta de teste — só na leitura (não há atas na demonstração), para a lixeira e a pergunta "Excluir esta ata?"
const ATAS = (t) => {
  const uid = t.uid();
  t.fingirLeitura(/\/rest\/v1\/project_meetings\?/, (url) => (url.includes(RESIDENCIA_ALBUQUERQUE) ? [
    { id: '00000000-0000-4000-8000-0000000000c1', project_id: RESIDENCIA_ALBUQUERQUE, office_id: 'b44ef148-d3e8-4b82-9d6c-f8a77592e064', title: 'Reunião de alinhamento — cozinha e área gourmet', date: '2026-10-21', content: '<p>Presentes: Helena, Rodrigo e a equipe do escritório. Decidido: a bancada da cozinha passa para 2,40 m; a coifa fica centralizada no cooktop. Pendente: a altura do armário superior.</p>', created_by: uid, created_at: iso(diasAtras(7, 16)), updated_at: iso(diasAtras(7, 16)) },
  ] : undefined));
};
// o projeto sem Template (template_id vazio) — só na leitura, para o botão Adicionar Template
const SEM_TEMPLATE = (t) => {
  t.fingirLeitura(/\/rest\/v1\/projects\?select=\*&id=eq\./, () => ({ transformar: (b) => (b && typeof b === 'object' && !Array.isArray(b) ? { ...b, template_id: null } : Array.isArray(b) ? b.map((x) => ({ ...x, template_id: null })) : b) }));
};
const PROJETO = `/projects/${RESIDENCIA_ALBUQUERQUE}`;

// As Cotações (13/11/2026): o projeto de teste com cotações de verdade no Traço Vivo se chama "Teste Orçamento" — o nome muda SÓ
// NA LEITURA para um nome de demonstração; as cotações, os setores e os fornecedores são os do banco.
const COTACOES_PROJETO = '605cd135-eb56-468a-9098-57c366647975';
const COTACOES_NOMES = [['Teste Orçamento', 'Residência Moraes'], ['Teste Cliente', 'Mariana Moraes']];
const trocaNomes = (b) => JSON.parse(COTACOES_NOMES.reduce((s, [de, para]) => s.split(de).join(para), JSON.stringify(b)));
// as cotações de demonstração SÓ NA LEITURA (os dados de teste do projeto são pobres): três setores à vista — Marcenaria/Modulado com
// três fornecedores (um fechado), Marmoraria com duas (uma aguardando resposta) e Iluminação com uma; os outros setores, ocultos
const SET = { marm: '87f9ef2a-6a60-4ae0-a11d-9252d358d9f4', ilum: '798dab24-7178-4b45-ab86-e33eb36b440c', marc: '2767f677-00e9-4a7d-a2bd-a4d892ebe288',
  cort: '34c3e900-3b2e-46f8-828e-2a7fa983b452', vidr: '99a07138-dc76-4976-8ef9-79c9f1528f91', movel: '8b980cc8-9049-46f4-8f27-b43e2d6e3bd7', inox: 'c48ad93b-3279-44c8-8ff8-604a3c7b8ed8', novo: 'e6bec76f-2bb8-40b0-bc19-59bad92e77f4' };
const cot = (n, setor, forn, valor, o = {}) => ({ id: `00000000-0000-4000-8000-0000000q00${n}`, sector_id: setor, project_id: COTACOES_PROJETO, supplier_id: null, supplier_name: forn, amount: valor,
  requested_on: '2026-11-03', received_on: valor == null ? null : '2026-11-07', prazo_entrega: null, condicao_pagamento: null, frete: null, notes: null, file_path: null, file_name: null, file_kind: null, file_size: null,
  closed_at: null, created_at: `2026-11-0${3 + (n % 5)}T12:00:00Z`, itens: [], parciais: [], ...o });
const COTACOES_DEMO = [
  cot(1, SET.marc, 'Marcenaria Horizonte', 48500, { prazo_entrega: '45 dias', condicao_pagamento: '40% na assinatura, 60% na entrega', frete: 'Incluso', closed_at: '2026-11-10T15:00:00Z', file_path: 'demo/orcamento.pdf', file_name: 'orcamento-horizonte.pdf', file_kind: 'pdf', file_size: 182000 }),
  cot(2, SET.marc, 'Ateliê Carvalho Móveis', 52900, { prazo_entrega: '60 dias', condicao_pagamento: '3× sem juros', frete: 'R$ 800,00' }),
  cot(3, SET.marc, 'Modulados Prisma', 46200, { prazo_entrega: '75 dias', condicao_pagamento: 'À vista', frete: 'Por conta do cliente' }),
  cot(4, SET.marm, 'Pedras Serra Azul', 18750, { prazo_entrega: '20 dias', condicao_pagamento: '50% + 50%', frete: 'Incluso' }),
  cot(5, SET.marm, 'Marmoraria Bela Vista', null),
  cot(6, SET.ilum, 'Iluminar Luminárias', 9380, { prazo_entrega: '15 dias', condicao_pagamento: 'Cartão em 4×', frete: 'Grátis acima de R$ 5.000' }),
];
const COTACOES = (t) => {
  t.fingirLeitura(/\/rest\/v1\/(projects|clients)\?/, () => ({ transformar: trocaNomes }));
  t.fingirLeitura(/\/rest\/v1\/project_quotes\?/, (url) => (decodeURIComponent(url).includes('project_id=eq.' + COTACOES_PROJETO) ? COTACOES_DEMO : undefined));
  t.fingirLeitura(/\/rest\/v1\/project_quote_hidden_sectors\?/, () => [SET.cort, SET.vidr, SET.movel, SET.inox, SET.novo].map((id) => ({ sector_id: id })));
};

export default [
  {
    artigo: 'projetos-criar', nome: '01-botao-novo-projeto', papel: 'admin', larguras: [1280, 390], rota: '/projects',
    leituras: SEM_LIXO,
    destaque: { texto: 'Novo Projeto', seta: 'baixo' },
    recorte: 'principal',
  },
  {
    artigo: 'projetos-criar', nome: '02-janela-preenchida', papel: 'admin', larguras: [1280, 390], rota: '/projects',
    antes: async (t) => {
      await t.clicarTexto('Novo Projeto');
      await t.preencher('Ex: Reforma Apartamento 402', 'Residência Alto da Serra', JANELA);
      await t.preencher('Buscar cliente...', 'Helena e Rod', JANELA); await t.esperar(900);
      await t.clicarTexto('Helena e Rodrigo Albuquerque', JANELA).catch(() => {});
      await t.escolher('Categoria de Receita', 'Projeto de Arquitetura', JANELA);
      await t.escolher('Modelo de Processo', 'Projeto de Arquitetura', JANELA).catch(() => {});
    },
    destaque: { texto: 'Criar Projeto', seta: 'cima', escopo: JANELA },
    recorte: 'janela',
  },
  {
    artigo: 'projetos-equipe', nome: '01-equipe-do-projeto', papel: 'admin', larguras: [1280, 390], rota: PROJETO,
    espera: 3500,
    antes: async (t) => { await t.clicarTexto('+ Equipe', 'main', 1500); },
    destaque: { texto: 'Na equipe', ancestral: 1, folga: 6, escopo: JANELA },
    recorte: 'janela',
  },

  // ---- Rodada 3 ----
  {
    artigo: 'projetos-lista', nome: '01-lista-com-grupos', papel: 'admin', larguras: [1280], rota: '/projects',
    altura: 900, espera: 4500, leituras: SEM_LIXO,
    recorte: 'tela',
  },
  {
    artigo: 'projetos-lista', nome: '02-celular', papel: 'admin', larguras: [390], rota: '/projects',
    espera: 4500, leituras: SEM_LIXO,
    recorte: 'tela',
  },
  {
    artigo: 'projetos-pagina', nome: '01-cabecalho-e-abas', papel: 'admin', larguras: [1280], rota: PROJETO,
    espera: 4000,
    destaque: [
      { texto: 'Cliente:', numero: 1, contorno: false, escopo: 'main' },
      { texto: 'Processos', numero: 2, contorno: false, escopo: 'main' },
      { texto: '+ Convidado', numero: 3, contorno: false, escopo: 'main' },
      { texto: '+ Equipe', numero: 4, contorno: false, escopo: 'main' },
      { texto: 'Editar Projeto', numero: 5, contorno: false, escopo: 'main' },
    ],
    recorte: { texto: 'Cliente:', ancestral: 3 },
  },
  {
    artigo: 'projetos-pagina', nome: '02-celular', papel: 'admin', larguras: [390], rota: PROJETO,
    leituras: SEM_LIXO, espera: 4000,
    recorte: 'tela',
  },
  {
    artigo: 'projetos-quadro-e-lista', nome: '01-quadro', papel: 'admin', larguras: [1280], rota: `${PROJETO}?tab=processos&view=board`,
    altura: 900, leituras: SEM_LIXO, espera: 4500,
    destaque: { texto: 'Estudo Preliminar', ancestral: 1, folga: 6, escopo: 'main' },
    recorte: 'principal',
  },
  {
    artigo: 'projetos-quadro-e-lista', nome: '02-lista', papel: 'admin', larguras: [1280], rota: `${PROJETO}?tab=processos&view=list`,
    altura: 900, leituras: SEM_LIXO, espera: 4500,
    recorte: 'principal',
  },
  {
    artigo: 'projetos-documentos', nome: '01-aba-documentos', papel: 'admin', larguras: [1280], rota: `${PROJETO}?tab=documentos`,
    altura: 1000, espera: 4500,
    recorte: 'principal',
  },
  {
    artigo: 'projetos-editar', nome: '01-editar-no-cabecalho', papel: 'admin', larguras: [1280], rota: PROJETO,
    espera: 4000,
    destaque: { texto: 'Editar Projeto', seta: 'baixo', escopo: 'main' },
    recorte: { texto: 'Cliente:', ancestral: 3 },
  },
  {
    artigo: 'projetos-recolher-reabrir', nome: '01-recolher', papel: 'admin', larguras: [1280], rota: PROJETO,
    leituras: SEM_LIXO, espera: 4000,
    antes: async (t) => { await t.clicarTexto('Recolher para acompanhamento', 'main', 2500); await t.esperarTexto('Recolher para acompanhamento?', 8000); },
    recorte: 'janela',
  },
  {
    artigo: 'projetos-recolher-reabrir', nome: '02-reabrir', papel: 'admin', larguras: [1280], rota: `/projects/${COBERTURA_BOSQUE_ALTO}`,
    espera: 4000,
    antes: async (t) => { await t.clicarTexto('Reabrir projeto', 'main', 2500); await t.esperarTexto('Reabrir projeto?', 8000); },
    recorte: 'janela',
  },
  {
    artigo: 'projetos-perdida-arquivar-excluir', nome: '01-menu', papel: 'admin', larguras: [1280], rota: '/projects',
    altura: 900, espera: 4500, leituras: SEM_LIXO,
    // o ⋮ da primeira linha do primeiro grupo (Rodada 4: não há mais proposta aberta no Traço Vivo — o grupo Propostas
    // sumiu; o menu de um projeto em andamento tem Arquivar e Excluir, sem Marcar como Perdida)
    antes: async (t) => {
      // o ⋮ da primeira linha de projeto (o menu abre num portal; clique de mouse de verdade, nas coordenadas do botão)
      const box = await t.pagina.evaluate(() => {
        const btn = Array.from(document.querySelectorAll('main [data-project-menu-trigger]')).find((b) => b.closest('tr, [data-project-rows]'));
        if (!btn) return null;
        btn.scrollIntoView({ block: 'center' });
        const r = btn.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      });
      if (box) { await t.esperar(300); await t.pagina.mouse.click(box.x, box.y); }
      await t.esperar(900);
    },
    destaque: [{ seletor: 'div.z-\\[200\\]', seta: 'esquerda', folga: 2 }],
    recorte: 'principal',
  },
  {
    artigo: 'projetos-template-depois', nome: '01-adicionar-template', papel: 'admin', larguras: [1280], rota: PROJETO,
    espera: 4000,
    leituras: SEM_TEMPLATE,
    antes: async (t) => { await t.clicarTexto('Adicionar Template', 'main', 1500); await t.esperarTexto('Aplicar Template', 8000); },
    recorte: 'janela',
  },
  {
    artigo: 'projetos-historico', nome: '01-historico', papel: 'admin', larguras: [1280], rota: `${PROJETO}?tab=processos&view=history`,
    altura: 900, leituras: SEM_LIXO, espera: 5000,
    recorte: 'principal',
  },
  {
    artigo: 'projetos-horas', nome: '01-aba-horas', papel: 'admin', larguras: [1280], rota: `${PROJETO}?tab=processos&view=hours`,
    altura: 900, espera: 5000,
    leituras: HORAS_SEM_LIXO,
    recorte: 'principal',
  },
  {
    artigo: 'projetos-horas', nome: '02-por-atividade', papel: 'admin', larguras: [1280], rota: `${PROJETO}?tab=processos&view=hours`,
    altura: 900, espera: 5000,
    leituras: HORAS_SEM_LIXO,
    antes: async (t) => { await t.rolarAte('Tempo e Custo por Atividade'); await t.clicarTexto('ESTUDO PRELIMINAR', 'main', 900); await t.clicarTexto('Estudo de implantação e volumetria', 'main', 900); await t.rolarAte('Tempo e Custo por Atividade'); },
    recorte: { texto: 'Tempo e Custo por Atividade', ancestral: 3 },
  },
  {
    // revisão da Rodada 3: um projeto com Valor Contratado (o caso comum); o projeto sem valor mostra "—" e "Informe o Valor Contratado"
    artigo: 'projetos-financeiro', nome: '01-financeiro-do-projeto', papel: 'admin', larguras: [1280], rota: `/projects/${RESIDENCIA_MACHADO}?tab=processos`,
    altura: 900, espera: 4000,
    antes: async (t) => { await t.clicarTexto('Financeiro', 'main', 2500); await t.esperarTexto('Financeiro do Projeto', 8000); },
    recorte: 'janela',
  },
  {
    artigo: 'projetos-atas', nome: '01-ata-aberta', papel: 'admin', larguras: [1280], rota: `${PROJETO}?tab=documentos`,
    altura: 900, espera: 4500,
    antes: async (t) => {
      await t.clicarTexto('Nova Ata', 'main', 1500);
      await t.preencher('Título da reunião', 'Reunião de alinhamento — cozinha e área gourmet', JANELA);
      await t.pagina.click('.ql-editor');
      await t.pagina.keyboard.type('Presentes: Helena, Rodrigo e a equipe do escritório. Decidido: a bancada da cozinha passa para 2,40 m; a coifa fica centralizada no cooktop. Pendente: a altura do armário superior.', { delay: 2 });
      await t.esperar(400);
    },
    destaque: { texto: 'Salvar sem fechar', seta: 'cima', escopo: JANELA },
    recorte: 'janela',
  },
  {
    artigo: 'projetos-atas', nome: '02-celular', papel: 'admin', larguras: [390], rota: `${PROJETO}?tab=documentos`,
    espera: 4500,
    antes: async (t) => {
      await t.clicarTexto('Nova Ata', 'main', 1500);
      await t.preencher('Título da reunião', 'Reunião de alinhamento — cozinha', JANELA);
      await t.pagina.click('.ql-editor');
      await t.pagina.keyboard.type('Decidido: a bancada passa para 2,40 m.', { delay: 2 });
      await t.esperar(400);
    },
    recorte: 'tela',
  },
  {
    artigo: 'projetos-referencias-eletros', nome: '01-lista-de-eletros', papel: 'admin', larguras: [1280], rota: `${PROJETO}?tab=documentos`,
    altura: 1100, espera: 4500,
    antes: async (t) => { await ABRIR_GRUPO(t, 'servico.cozinha'); await t.rolarAte('Eletros e mobiliário'); await t.esperar(400); },
    recorte: '[data-eletros-card]',
  },

  // ---- Rodada 4 (manutenção, Item 296): as confirmações são janelas do Tramo ----
  {
    artigo: 'projetos-referencias-eletros', nome: '02-remover-item', papel: 'admin', larguras: [1280], rota: `${PROJETO}?tab=documentos`,
    altura: 1000, espera: 4500,
    antes: async (t) => {
      await ABRIR_GRUPO(t, 'servico.cozinha');
      await t.clicar('[data-eletros-card] button[title="Remover"]', 700);
      await t.esperarTexto('Remover "', 8000);
    },
    depois: async (t) => { await t.esc(); },
    recorte: 'janela',
  },

  // ---- Rodada 6 (Item 302): a lista que nasce do briefing ----
  {
    artigo: 'projetos-eletros-do-briefing', nome: '01-dividir', papel: 'admin', larguras: [1280], rota: `${PROJETO}?tab=documentos`,
    altura: 1000, espera: 4500,
    antes: async (t) => { await ABRIR_GRUPO(t, 'social.salaJantar'); await t.clicarTexto('Dividir', '[data-eletros-card]', 1200); await t.esperarTexto('Dividir "Cadeira"', 8000); },
    depois: async (t) => { await t.esc(); },
    recorte: 'janela',
  },
  {
    artigo: 'projetos-eletros-do-briefing', nome: '02-trazer-itens', papel: 'admin', larguras: [1280], rota: `${PROJETO}?tab=documentos`,
    altura: 1100, espera: 4500, leituras: SEM_LIGACAO,
    antes: async (t) => { await t.rolarAte('Importar itens do briefing'); await t.clicarTexto('Importar itens do briefing', 'main', 2500); await t.esperarTexto('Kit banheiro', 12000); },
    depois: async (t) => { await t.esc(); },
    recorte: 'janela',
  },
  {
    artigo: 'projetos-eletros-do-briefing', nome: '03-apagados-trazer-de-volta', papel: 'admin', larguras: [1280], rota: `${PROJETO}?tab=documentos`,
    altura: 1000, espera: 4500, leituras: SEM_COIFA,
    antes: async (t) => { await t.rolarAte('Fora do card e ainda no briefing'); await t.esperar(400); },
    destaque: { texto: 'Trazer de volta', seta: 'baixo', escopo: 'main' },
    recorte: { texto: 'Fora do card e ainda no briefing', contem: true, ancestral: 2, escopo: 'main' },
  },
  {
    artigo: 'projetos-atas', nome: '03-excluir-ata', papel: 'admin', larguras: [1280], rota: `${PROJETO}?tab=documentos`,
    altura: 1000, espera: 4500,
    leituras: ATAS,
    antes: async (t) => {
      await t.rolarAte('Atas de Reunião'); await t.esperar(500);
      await t.clicar('main button[title="Excluir"]', 700);
      await t.esperarTexto('Excluir esta ata?', 8000);
    },
    depois: async (t) => { await t.esc(); },
    recorte: 'janela',
  },
  {
    artigo: 'projetos-cotacoes', nome: '01-cotacoes', papel: 'admin', larguras: [1280], rota: `/projects/${COTACOES_PROJETO}?tab=cotacoes`,
    altura: 1460, espera: 5000, leituras: COTACOES,
    antes: async (t) => { await t.esperarTexto('Cotações da obra', 15000); await t.esperar(1500); },
    recorte: 'principal',
  },
];
