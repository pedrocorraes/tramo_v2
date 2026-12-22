// Cenas do módulo "Briefings" (briefings). O briefing é o da demonstração (Residência Albuquerque, docs/ajuda/demo_traco_vivo.md).
// Nada aqui grava: a edição é só aberta (o salvamento automático só grava depois de uma alteração, e nada é alterado);
// as janelas são só abertas. Os modelos de teste do Traço Vivo ("MODELO B", "(cópia)"…) ficam fora da lista só na
// leitura, e as perguntas aprendidas do modelo do sistema são fingidas na leitura.
const JANELA = '.fixed.inset-0';
const BRIEFING = 'd95df66e-6e20-4795-b7d9-aa7301e6af66';
const RESIDENCIA_ALBUQUERQUE = '791809be-4b08-4ff5-b82e-0ac414edf23a';
const CAFE_VERTICE = '9207eda9-9e05-4335-9811-bab9ff62d53d'; // sem briefing
// o briefing lido pelo formulário, com uma alteração só na leitura (Rodada 6: o Lavatório externo marcado no Banheiro social)
const COM_LAVATORIO = (t) => {
  t.fingirLeitura(/\/rest\/v1\/briefings\?/, () => ({ transformar: (b) => { const f = (x) => (x && x.data && x.data.social && x.data.social.banheiroSocial ? { ...x, data: { ...x.data, social: { ...x.data.social, banheiroSocial: { ...x.data.social.banheiroSocial, lavatorioExterno: true } } } } : x); return Array.isArray(b) ? b.map(f) : f(b); } }));
};
const MODELO_SISTEMA = '00000000-0000-0000-0000-000000000001';
const MODELO_DE_TESTE = /teste|^MODELO [A-Z]$|\(cópia( \d+)?\)$/i; // "Teste Kit" (testes do kit de 02/11), "MODELO C" e as cópias de teste ficam fora, só na leitura
const iso = (d) => d.toISOString();
const diasAtras = (n) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(11, 0, 0, 0); return d; };
const SEM_TESTE = (t) => {
  // o briefing da Loja Aurora criado nos testes do Pedro em 31/10/2026 (modelo "MODELO C") fica fora, só na leitura
  t.fingirLeitura(/\/rest\/v1\/briefings\?/, () => ({ transformar: (b) => (Array.isArray(b) ? b.filter((x) => !(x && String(x.id).startsWith('a3390d15'))) : b) }));
  t.fingirLeitura(/\/rest\/v1\/briefing_templates\?/, () => ({ transformar: (b) => (Array.isArray(b) ? b.filter((x) => !(x && MODELO_DE_TESTE.test(String(x.name || '')))) : b) }));
};
const APRENDIDAS = (t) => {
  const lista = [
    { id: '00000000-0000-4000-8000-0000000000d1', template_id: MODELO_SISTEMA, pergunta: 'Há previsão de home office permanente para alguém da família?', uses_count: 5, last_used_at: iso(diasAtras(3)) },
    { id: '00000000-0000-4000-8000-0000000000d2', template_id: MODELO_SISTEMA, pergunta: 'Os clientes pretendem receber hóspedes com frequência?', uses_count: 3, last_used_at: iso(diasAtras(9)) },
    { id: '00000000-0000-4000-8000-0000000000d3', template_id: MODELO_SISTEMA, pergunta: 'Alguma restrição do condomínio para a fachada?', uses_count: 2, last_used_at: iso(diasAtras(20)) },
  ];
  lista.contagem = lista.length; // a contagem do botão (HEAD) e a lista (GET) saem da mesma resposta fingida
  t.fingirLeitura(/\/rest\/v1\/office_learned_questions\?/, (url) => (decodeURIComponent(url).includes(MODELO_SISTEMA) ? lista : undefined));
};
const EDICAO = (setor) => `/briefings/${BRIEFING}/edit?section=${setor}`;

export default [
  {
    artigo: 'briefings-o-que-e', nome: '01-setor-social', papel: 'admin', larguras: [1280], rota: EDICAO('social'),
    altura: 900, espera: 5000,
    recorte: 'principal',
  },
  {
    // Item 302: um briefing por projeto — o botão só existe no projeto SEM briefing (o Café Vértice; a Residência Albuquerque já tem)
    artigo: 'briefings-criar', nome: '01-criar-briefing', papel: 'admin', larguras: [1280], rota: `/projects/${CAFE_VERTICE}?tab=documentos`,
    altura: 900, espera: 4500, leituras: SEM_TESTE,
    antes: async (t) => {
      await t.pagina.evaluate(() => { const b = Array.from(document.querySelectorAll('main button')).find((x) => /Criar briefing/.test(x.innerText)); if (b) { b.scrollIntoView({ block: 'center' }); b.click(); } });
      await t.esperarTexto('Escolha o modelo', 8000);
    },
    depois: async (t) => { await t.esc(); },
    recorte: 'janela',
  },
  {
    artigo: 'briefings-preencher', nome: '01-salvar', papel: 'admin', larguras: [1280], rota: EDICAO('questionario'),
    altura: 900, espera: 5000,
    destaque: [{ texto: 'Salvar e Fechar', seta: 'baixo', escopo: 'main' }, { texto: 'Salvar final', seta: 'cima', escopo: 'main' }],
    recorte: 'principal',
  },
  {
    artigo: 'briefings-ler-imprimir', nome: '01-leitura', papel: 'admin', larguras: [1280], rota: `/briefings/${BRIEFING}?section=geral`,
    altura: 900, espera: 5000,
    recorte: 'principal',
  },
  {
    artigo: 'briefings-ler-imprimir', nome: '02-impressao', papel: 'admin', larguras: [1280], rota: `/print/briefing?briefingId=${BRIEFING}`,
    altura: 1250, espera: 7000,
    antes: async (t) => { await t.pagina.evaluate(() => { window.print = () => {}; }); await t.esperarTexto('BRIEFING DE PROJETO', 15000); }, // o título é maiúsculas por CSS
    recorte: '.bp-sheet',
  },
  {
    artigo: 'briefings-modelos', nome: '01-modelos-disponiveis', papel: 'admin', larguras: [1280], rota: '/briefings',
    altura: 900, espera: 4500, leituras: SEM_TESTE,
    recorte: 'principal',
  },
  {
    artigo: 'briefings-perguntas-aprendidas', nome: '01-perguntas-aprendidas', papel: 'admin', larguras: [1280], rota: '/briefings',
    altura: 900, espera: 4500, leituras: (t) => { SEM_TESTE(t); APRENDIDAS(t); },
    antes: async (t) => { await t.clicarTexto('Perguntas aprendidas', 'main', 900); await t.esperarTexto('Perguntas aprendidas —', 8000); },
    depois: async (t) => { await t.esc(); },
    recorte: 'janela',
  },

  // ---- Rodada 6 (Item 302) ----
  {
    // a janela Novo Briefing com um projeto que já tem briefing ("já tem briefing" e Abrir)
    artigo: 'briefings-criar', nome: '02-ja-tem-briefing', papel: 'admin', larguras: [1280], rota: '/briefings',
    altura: 900, espera: 4500, leituras: SEM_TESTE,
    antes: async (t) => {
      await t.clicarTexto('Usar Modelo', 'main', 1500); await t.esperarTexto('Novo Briefing', 8000);
      await t.preencher('Buscar cliente...', 'Helena', JANELA); await t.esperar(1000);
      await t.clicarTexto('Helena e Rodrigo Albuquerque', JANELA, 1500);
      await t.clicarTexto('Selecionar Projeto', JANELA, 800); await t.esperarTexto('já tem briefing', 8000); // a lista de projetos abre pelo campo
    },
    depois: async (t) => { await t.esc(); },
    destaque: { texto: 'Abrir', seta: 'esquerda', escopo: JANELA },
    recorte: 'janela',
  },
  {
    // a caixinha "já possui" no chip Geladeira (Cozinha › Refrigeração) do briefing da demonstração
    artigo: 'briefings-preencher', nome: '02-ja-possui', papel: 'admin', larguras: [1280], rota: EDICAO('servico'),
    altura: 1000, espera: 5000,
    antes: async (t) => { await t.clicarTexto('Refrigeração', 'main', 900); await t.rolarAte('Geladeira'); },
    destaque: { seletor: 'button[data-ja-possui="true"]', seta: 'direita', escopo: 'main', folga: 6 },
    recorte: { texto: 'Cozinha', ancestral: 3, escopo: 'main' },
  },
  {
    // a pergunta da cuba do lavatório externo (o Lavatório externo marcado só na leitura; a Cuba já está marcada)
    artigo: 'briefings-preencher', nome: '03-lavatorio-externo', papel: 'admin', larguras: [1280], rota: EDICAO('social'),
    altura: 1000, espera: 5000, leituras: COM_LAVATORIO,
    antes: async (t) => { await t.rolarAte('Lavatório externo'); await t.esperar(400); },
    destaque: { texto: 'A cuba marcada é a do lavatório externo?', ancestral: 1, seta: 'esquerda', escopo: 'main', folga: 6 },
    recorte: { texto: 'Banheiro social', ancestral: 3, escopo: 'main' },
  },
  {
    // a leitura com o clique: a janela do item (a Geladeira, que está em Eletros e mobiliário)
    artigo: 'briefings-ler-imprimir', nome: '03-item-na-leitura', papel: 'admin', larguras: [1280], rota: `/briefings/${BRIEFING}?section=servico`,
    altura: 900, espera: 5000,
    antes: async (t) => { await t.clicarTexto('Geladeira', 'main', 1800); await t.esperarTexto('do briefing', 8000); },
    depois: async (t) => { await t.esc(); },
    recorte: 'tela',
  },
  {
    // o card Kit banheiro no construtor (Personalizar o modelo do sistema — a cópia só nasce em Salvar Modelo, que não é clicado)
    artigo: 'briefings-kit-banheiro', nome: '01-kit-banheiro', papel: 'admin', larguras: [1280], rota: '/briefings',
    altura: 1100, espera: 4500, leituras: SEM_TESTE,
    antes: async (t) => {
      await t.clicarTexto('Personalizar', 'main', 1500); await t.esperarTexto('CONSTRUTOR DE MODELO', 8000); // título maiúsculo por CSS
      await t.clicarTexto('Privativo', 'main', 1500); await t.esperarTexto('Kit banheiro', 8000);
      await t.rolarAte('Aparece quando'); await t.esperar(500);
    },
    depois: async (t) => { await t.pagina.evaluate(() => { const b = Array.from(document.querySelectorAll('button[title="Voltar"]')).find((x) => x.getBoundingClientRect().width > 0); if (b) b.click(); }); await t.esperar(800); await t.esc(); },
    recorte: { texto: 'Kit banheiro', ancestral: 3, escopo: 'main' },
  },
  // ---- Versão nova (13/12/2026) ----
  // Item 3 (Bloco 57): a linha "Continuação do briefing de…" na leitura — a ligação é fingida só na leitura (o briefing da
  // demonstração não foi copiado de outro): o nome do projeto de origem guardado no briefing, sem link; nada é gravado.
  {
    artigo: 'briefings-ler-imprimir', nome: '04-continuacao', papel: 'admin', larguras: [1280], rota: `/briefings/${BRIEFING}?section=geral`,
    altura: 700, espera: 5000,
    leituras: (t) => {
      t.fingirLeitura(/\/rest\/v1\/briefings\?/, () => ({ transformar: (b) => { const f = (x) => (x && x.id === BRIEFING ? { ...x, continued_from_project_name: 'Residência Albuquerque — Arquitetura' } : x); return Array.isArray(b) ? b.map(f) : f(b); } }));
    },
    antes: async (t) => { await t.esperarTexto('Continuação do briefing de', 10000); },
    destaque: { seletor: '[data-briefing-ligacao]', folga: 6, escopo: 'main' },
    recorte: 'principal',
  },
];
