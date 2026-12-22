// Cenas do módulo "Financeiro e relatórios" (financeiro). Ids da demonstração: docs/ajuda/demo_traco_vivo.md. Nada aqui
// grava: as linhas rápidas são preenchidas e nunca salvas; as janelas são só abertas (o roteiro de prints recusa gravações).
// Sobras de teste do Traço Vivo (café, Arroz, salários de R$ 1 a R$ 80, programações de teste…) ficam fora SÓ NA LEITURA,
// pelos ids; julho de 2026 (o mês do exemplo dos artigos) não tem sobras e é mostrado inteiro ou numa lista curta.
const JANELA = '.fixed.inset-0';
const COBERTURA = 'ebbf94e3-0787-4022-8034-b01d5ec04447';
const SOBRAS = new Set(['4421ab37', 'a870bc9e', '18efe2e2', '49fc9aa4', '45db6486', 'a8c6e45f', '23a85f6b', '547b5ce8', 'ad51faa5', 'f62063ad', 'e09bb4a7', '57f7ee77', 'c334e388', '3b1871d1', '9c3fbb4a', '5a5658f1', '7ba7e1fa', 'fff18fbe', '5acb98d3', '6cd0fa95', '21dc3e68', '65fb4995', '336618f3', 'b26e54dc', '824ce319', '565ff01f', 'da78cfab', 'afef02e6', '2518a3ab', 'e6d7ff57', 'd6d8ccde', 'c93f96bb', '1740c41c', 'dad18019', 'ba497538', '3a5562e2', 'd1a0f5c9', 'b7960a94', '52a28558', '436aa04a', '6bfef689', '9ed0dd4b', '9bfb5741', '5e2ab427', '31a9a38f', '37ad82a2', '252941e5', '2ee003b5', '651d7819', '96adb87c', '411585b4', '69da39d2', '196141b2', '480ad197', '2113388c', '00eb5182', 'bc1ed0ec']);
const CATS_TESTE = new Set(['69c5e045', '28254265', 'd60b81e3', '57bed23d', '1e9e1f73', 'e9696506', 'cba401ee', 'bc8a8c79', '119ba4e6', '2dfcf9ab', '0cc28558', '8b19aee8', '68beb44a', '9daf7cb9', 'c6b6ea0c', '20cb1d92', '74879cd2', '953e2121', 'ec492aea', '90e5fdb7', 'e76ad5d2', 'a3e01715', '8a17e30f', 'a1eec996', '73c9ca6b', '9a5f9d70', 'ef5219ca', 'd25f836e', '281d74ad', 'f640af4f', '6c7f82ae', 'f0987246', '8058afd9', 'f6ef0445', 'd9683908', '9159a2b5']);
// julho de 2026 numa lista curta, para a linha rápida caber no print
const RECEITAS_JUL = new Set(['2fee1ba1', 'b81d71d7', 'af26e653', '206c6423', 'f5660800', '0d2fd7ce']);
const DESPESAS_JUL = new Set(['2b583696', '321548e7', '97d0ad8c', 'b1c2849f', '1489844d', 'd2f7e42b', '8a6f8daf']);
// as regras programadas de teste (R$ 1.000 por mês para duas pessoas e para um cliente; a parcelada "Marina e Thiago")
// também ficam fora da leitura — senão a tela tenta gerar o mês delas, a gravação é recusada e aparece a faixa de erro
const REGRAS_TESTE = new Set(['16572fc9', 'efaedf86', '5c88a231', 'bfdaac47']);
const id8 = (x) => String((x && x.id) || '').slice(0, 8);
const semRegrasTeste = (t) => { t.fingirLeitura(/\/rest\/v1\/orcamentos\?/, () => ({ transformar: (b) => (Array.isArray(b) ? b.filter((x) => !REGRAS_TESTE.has(id8(x))) : b) })); };
// A configuração do Financeiro do Traço Vivo mudou num teste do Pedro em 13/11/2026 (o início dos lançamentos de 01/04/2026 para
// 01/03/2025; a margem de "Geral, 30%" para "Por Categoria"): os textos e os exemplos dos artigos são da configuração de antes,
// que as cenas fingem SÓ NA LEITURA (nada muda no banco).
const CONFIG_DE_ANTES = (t) => {
  t.fingirLeitura(/\/rest\/v1\/configuracoes_financeiras\?/, () => ({ transformar: (b) => {
    const f = (x) => (x && 'data_inicio' in x ? { ...x, data_inicio: '2026-04-01' } : x);
    return Array.isArray(b) ? b.map(f) : f(b);
  } }));
  t.fingirLeitura(/\/rest\/v1\/offices\?/, () => ({ transformar: (b) => {
    const f = (x) => (x && 'margin_mode' in x ? { ...x, margin_mode: 'geral', default_expected_margin: 30 } : x);
    return Array.isArray(b) ? b.map(f) : f(b);
  } }));
};
const SEM_SOBRAS = (t) => {
  semRegrasTeste(t);
  CONFIG_DE_ANTES(t);
  t.fingirLeitura(/\/rest\/v1\/lancamentos\?/, () => ({ transformar: (b) => (Array.isArray(b) ? b.filter((x) => !SOBRAS.has(id8(x))) : b) }));
};
const SO_JULHO = (keep) => (t) => {
  semRegrasTeste(t);
  CONFIG_DE_ANTES(t);
  t.fingirLeitura(/\/rest\/v1\/lancamentos\?/, () => ({ transformar: (b) => (Array.isArray(b) ? b.filter((x) => keep.has(id8(x)) || !String(x.data_transacao || '').startsWith('2026-07')).filter((x) => !SOBRAS.has(id8(x))) : b) }));
};
const SEM_CATS_TESTE = (t) => {
  t.fingirLeitura(/\/rest\/v1\/transaction_categories\?/, () => ({ transformar: (b) => (Array.isArray(b) ? b.filter((x) => !CATS_TESTE.has(id8(x))) : b) }));
};
// preenche a linha rápida (a linha vazia do fim) de Receitas ou Despesas; nunca salva
// Colunas da linha rápida (índice da célula): Receitas = Data 0 · Cliente/Fornecedor 1 · Projeto 2 · Categoria 3 · Valor 4 · Recebido 5 · Observação 6.
// Despesas (desde o Bloco 49, 13/11/2026: o fornecedor é a própria Despesa, sem a coluna Fornecedor) = Data 0 · Despesa 1 · Categoria 2 · Item 3 · Projeto 4 · Valor 5 · Pago 6 · Observação 7.
// A categoria é texto com sugestões desde o Item 298 (ajuste 7): modo 'enter' (o Enter escolhe a igual ao texto); não há mais <select>.
// Ordem nas Receitas (Item 298, ajuste 7 — cliente ↔ projeto): o PROJETO primeiro (ele preenche o cliente e a categoria); com o cliente já
// escolhido, digitar outro projeto dele e dar Enter escolhe o primeiro da lista, não o digitado. Fornecedor e projeto não ficam juntos na
// linha de hoje: o projeto depois do fornecedor põe o cliente no lugar dele, e o fornecedor depois do projeto apaga o projeto ao sair do
// campo (R5-5) — a comissão da cena vai sem projeto (achados no relatório).
async function linhaRapida(t, tipo, celulas) {
  const p = t.pagina;
  const sel = tipo === 'receita' ? 'button[title="Salvar receita"]' : 'button[title="Salvar"]';
  const row = await p.evaluateHandle((sel) => Array.from(document.querySelectorAll('main tr')).find((tr) => tr.querySelector(sel) && tr.querySelector('button[title="Limpar campos"]') && tr.querySelector('input')), sel);
  if (!row.asElement()) throw new Error('linha rápida não achada');
  await row.evaluate((tr) => tr.scrollIntoView({ block: 'center' }));
  for (const [idx, valor, modo] of celulas) {
    if (modo === 'select') {
      await row.evaluate((tr, idx, text) => { const s = tr.querySelectorAll('td')[idx]?.querySelector('select'); if (!s) return; const o = Array.from(s.options).find((x) => x.text.trim() === text) || Array.from(s.options).find((x) => x.text.trim().startsWith(text)); if (!o) return; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, o.value); s.dispatchEvent(new Event('change', { bubbles: true })); }, idx, valor);
      await t.esperar(250); continue;
    }
    if (modo === 'check') {
      await row.evaluate((tr, idx, on) => { const cb = tr.querySelectorAll('td')[idx]?.querySelector('input[type="checkbox"]'); if (cb && cb.checked !== on) cb.click(); }, idx, valor);
      await t.esperar(250); continue;
    }
    const el = (await row.evaluateHandle((tr, idx) => tr.querySelectorAll('td')[idx]?.querySelector('input:not([type="hidden"]), textarea') || null, idx)).asElement();
    if (!el) continue;
    await el.click({ clickCount: 3 }); await el.press('Backspace'); await el.type(String(valor), { delay: 8 }); await t.esperar(500);
    if (modo === 'enter') await p.keyboard.press('Enter');
    else if (modo === 'blur') { await p.keyboard.press('Escape'); await p.keyboard.press('Tab'); await t.esperar(700); }
    else await p.keyboard.press('Escape');
    // o texto digitado fica visível desde o começo (o campo rola para o fim enquanto se digita)
    await el.evaluate((e) => { try { e.setSelectionRange(0, 0); } catch { /* select */ } e.scrollLeft = 0; });
    await t.esperar(250);
  }
  await row.evaluate((tr) => { tr.scrollIntoView({ block: 'center' }); let q = tr.parentElement; while (q) { if (q.scrollLeft) q.scrollLeft = 0; q = q.parentElement; } });
  await p.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
  await t.esperar(400);
}
const abaRelatorio = (nome, esperar) => async (t) => { await t.clicarTexto(nome, 'main nav', 1200); await t.esperarTexto(esperar, 10000); await t.esperar(800); };
const RELATORIOS = '/financeiro/relatorios';

export default [
  // ---- relatórios ----
  { artigo: 'financeiro-relatorios', nome: '01-relatorios', papel: 'admin', larguras: [1280], rota: RELATORIOS, altura: 900, espera: 5000, leituras: SEM_SOBRAS, recorte: 'principal' },
  { artigo: 'financeiro-fluxo-de-caixa', nome: '01-fluxo-de-caixa', papel: 'admin', larguras: [1280], rota: RELATORIOS, altura: 1350, espera: 5000, leituras: SEM_SOBRAS, antes: async (t) => { await t.esperarTexto('Dinheiro em Caixa Inicial', 10000); }, recorte: 'principal' },
  { artigo: 'financeiro-a-receber-a-pagar', nome: '01-a-receber-a-pagar', papel: 'admin', larguras: [1280], rota: RELATORIOS, altura: 1200, espera: 5000, leituras: SEM_SOBRAS, antes: abaRelatorio('A Receber & A Pagar', 'Previsão de Recebimentos'), recorte: 'principal' },
  { artigo: 'financeiro-dre', nome: '01-dre', papel: 'admin', larguras: [1280], rota: RELATORIOS, altura: 950, espera: 5000, leituras: SEM_SOBRAS, antes: abaRelatorio('DRE', 'Demonstração do Resultado'), recorte: 'principal' },
  { artigo: 'financeiro-relatorios-receitas', nome: '01-receita-por-categoria', papel: 'admin', larguras: [1280], rota: RELATORIOS, altura: 1300, espera: 5000, leituras: SEM_SOBRAS, antes: abaRelatorio('Receita por Categoria', 'Detalhamento por Categoria'), recorte: 'principal' },
  { artigo: 'financeiro-relatorios-despesas', nome: '01-despesas-por-itens', papel: 'admin', larguras: [1280], rota: RELATORIOS, altura: 1300, espera: 5000, leituras: SEM_SOBRAS, antes: abaRelatorio('Despesa por Item', 'Despesa por Item'), recorte: 'principal' },
  { artigo: 'financeiro-relatorios-orcamento', nome: '01-orcamento-geral', papel: 'admin', larguras: [1280], rota: RELATORIOS, altura: 1400, espera: 5000, leituras: SEM_SOBRAS, antes: abaRelatorio('Orçamento Geral', 'Meta de Receita'), recorte: 'principal' },

  // a regra (g) do Pedro (13/11/2026): os exemplos de julho e dos relatórios com o print logo ali
  { artigo: 'financeiro-fluxo-de-caixa', nome: '02-julho', papel: 'admin', larguras: [1280], rota: RELATORIOS, altura: 1500, espera: 5000, leituras: SEM_SOBRAS,
    antes: async (t) => { await t.esperarTexto('Julho', 15000); await t.rolarAte('Julho'); await t.esperar(800); }, recorte: 'main table' },
  { artigo: 'financeiro-dre', nome: '02-julho', papel: 'admin', larguras: [1280], rota: RELATORIOS, altura: 1500, espera: 5000, leituras: SEM_SOBRAS,
    antes: async (t) => { await abaRelatorio('DRE', 'Lucro')(t); await t.rolarAte('Lucro'); await t.esperar(800); }, recorte: 'main table' },
  { artigo: 'financeiro-relatorios-receitas', nome: '02-receita-por-cliente', papel: 'admin', larguras: [1280], rota: RELATORIOS, altura: 1300, espera: 5000, leituras: SEM_SOBRAS,
    antes: async (t) => {   // por trimestre (o total do ano à vista) e com a linha de Helena e Rodrigo aberta (os projetos deles)
      await abaRelatorio('Receita por Cliente', 'Albuquerque')(t); await t.clicarTexto('Trimestre', 'main', 1500);
      await t.clicarTexto('Helena e Rodrigo Albuquerque', 'main table', 1500); await t.esperar(600);
    }, recorte: 'principal' },
  { artigo: 'financeiro-relatorios-despesas', nome: '02-despesa-por-projeto', papel: 'admin', larguras: [1280], rota: RELATORIOS, altura: 1300, espera: 5000, leituras: SEM_SOBRAS,
    antes: abaRelatorio('Despesa por Projeto', 'Café Vértice'), recorte: 'principal' },
  // as linhas dos relatórios no modo escuro (13/11/2026): Despesa por Projeto com o cliente do Café Vértice aberto
  { artigo: 'financeiro-relatorios', nome: '02-escuro', papel: 'admin', larguras: [1280], rota: RELATORIOS, altura: 1100, espera: 5000, escuro: true, leituras: SEM_SOBRAS,
    antes: async (t) => { await abaRelatorio('Despesa por Projeto', 'Café Vértice')(t); await t.clicarTexto('Café Vértice Ltda.', 'main table', 1500).catch(() => {}); await t.clicarTexto('Café Vértice — interiores', 'main table', 1500).catch(() => {}); await t.esperar(600); },
    recorte: 'principal' },
  { artigo: 'financeiro-relatorios-orcamento', nome: '02-orcamento-por-categoria', papel: 'admin', larguras: [1280], rota: RELATORIOS, altura: 1620, espera: 5000, leituras: SEM_SOBRAS,
    antes: abaRelatorio('Orçamento p/ Categoria', 'Projeto de Arquitetura'), recorte: 'principal' },
  { artigo: 'financeiro-fornecedores', nome: '02-receita-por-fornecedor', papel: 'admin', larguras: [1280], rota: RELATORIOS, altura: 760, espera: 5000, leituras: SEM_SOBRAS,
    antes: abaRelatorio('Receita por Fornecedor', 'Marcenaria Horizonte'), recorte: 'principal' },

  // ---- painel e configuração ----
  { artigo: 'financeiro-painel', nome: '01-painel', papel: 'admin', larguras: [1280], rota: '/financeiro', altura: 1500, espera: 5000, leituras: SEM_SOBRAS, antes: async (t) => { await t.esperarTexto('Top Despesas do Mês', 10000); }, recorte: 'principal' },
  { artigo: 'financeiro-comecar', nome: '01-configuracao-inicial', papel: 'admin', larguras: [1280], rota: '/financeiro', altura: 1000, espera: 5000, leituras: SEM_SOBRAS,
    antes: async (t) => { await t.clicarTexto('Configuração Inicial', 'main', 1500); await t.esperarTexto('Data de Início dos Lançamentos', 10000); await t.esperar(600); },
    depois: async (t) => { await t.esc(); }, recorte: 'janela' },
  { artigo: 'financeiro-margem', nome: '01-margem', papel: 'admin', larguras: [1280], rota: '/financeiro', altura: 1000, espera: 5000, leituras: SEM_SOBRAS,
    antes: async (t) => { await t.clicarTexto('Configuração Inicial', 'main', 1500); await t.esperarTexto('Margem de Lucro Esperada', 10000); await t.escolher('Modo de configuração', 'Por Categoria', JANELA); await t.esperarTexto('Projeto de Arquitetura', 8000); await t.esperar(500); },
    depois: async (t) => { await t.esc(); }, destaque: { campo: 'Modo de configuração', escopo: JANELA, seta: 'baixo' }, recorte: 'janela' },

  // ---- receitas ----
  { artigo: 'financeiro-receitas', nome: '01-linha-rapida', papel: 'admin', larguras: [1280], rota: '/financeiro/receitas', altura: 1000, espera: 5000, leituras: SO_JULHO(RECEITAS_JUL),
    antes: async (t) => {
      await t.clicarTexto('JUL', 'main', 2500);
      await linhaRapida(t, 'receita', [[0, '28', 'esc'], [2, 'Cobertura Bosque Alto', 'enter'], [4, '9000', 'esc'], [5, true, 'check'], [6, 'Parcela 4/4 — Cobertura Bosque Alto', 'esc']]);
    },
    destaque: { seletor: 'button[title="Salvar receita"]', seta: 'esquerda' }, recorte: 'principal' },
  // a caixinha "Entra na saúde do projeto?" (Bloco 48): um reembolso da Cobertura Bosque Alto, desmarcado
  { artigo: 'financeiro-receitas', nome: '02-saude-do-projeto', papel: 'admin', larguras: [1280], rota: '/financeiro/receitas', altura: 1000, espera: 5000, leituras: SO_JULHO(RECEITAS_JUL),
    antes: async (t) => {
      await t.clicarTexto('JUL', 'main', 2500);
      await linhaRapida(t, 'receita', [[0, '30', 'esc'], [2, 'Cobertura Bosque Alto', 'enter'], [4, '380', 'esc'], [5, true, 'check'], [6, 'Reembolso da plotagem do executivo', 'esc']]);
      await t.pagina.evaluate(() => { const tr = Array.from(document.querySelectorAll('main tr')).find((x) => x.querySelector('button[title="Salvar receita"]') && x.querySelector('button[title="Limpar campos"]')); const cb = tr && tr.querySelectorAll('td')[2].querySelector('input[type="checkbox"]'); if (cb && cb.checked) cb.click(); });
      await t.esperar(400);
    },
    destaque: { seletor: 'main tr:has(button[title="Limpar campos"]) td:nth-child(3) label', seta: 'baixo' }, recorte: 'principal' },
  { artigo: 'financeiro-fornecedores', nome: '01-comissao', papel: 'admin', larguras: [1280], rota: '/financeiro/receitas', altura: 1000, espera: 5000, leituras: SO_JULHO(RECEITAS_JUL),
    antes: async (t) => {
      await t.clicarTexto('JUL', 'main', 2500);
      // Item 303: fornecedor e projeto juntos na linha (o projeto depois do fornecedor não troca o fornecedor pelo cliente)
      await linhaRapida(t, 'receita', [[0, '20', 'esc'], [1, 'Marcenaria Horizonte', 'enter'], [2, 'Cobertura Bosque Alto', 'enter'], [3, 'Comissões de fornecedores', 'enter'], [4, '1250', 'esc'], [5, true, 'check'], [6, 'Comissão sobre a marcenaria da cobertura', 'esc']]);
    },
    destaque: { seletor: 'button[title="Salvar receita"]', seta: 'esquerda' }, recorte: 'principal' },
  { artigo: 'financeiro-editar-lancamento', nome: '01-edicao-na-linha', papel: 'admin', larguras: [1280], rota: '/financeiro/receitas', altura: 1000, espera: 5000, leituras: SO_JULHO(RECEITAS_JUL),
    antes: async (t) => {
      await t.clicarTexto('JUL', 'main', 2500);
      await t.pagina.evaluate(() => { const tr = Array.from(document.querySelectorAll('main tr')).find((x) => /PARCELA 1\/4/i.test(x.innerText)); const b = tr && tr.querySelector('button[title="Editar"]'); if (b) b.click(); });
      await t.esperarTexto('Data do recebimento', 8000); await t.esperar(600);
      await t.pagina.evaluate(() => { const l = Array.from(document.querySelectorAll('main label')).find((x) => /Data do recebimento/.test(x.innerText)); if (l) l.scrollIntoView({ block: 'center' }); });
      await t.esperar(400);
    },
    recorte: 'principal' },
  { artigo: 'financeiro-celular', nome: '01-receitas-no-celular', papel: 'admin', larguras: [390], rota: '/financeiro/receitas', espera: 5000, leituras: SEM_SOBRAS,
    // o mês da demonstração (outubro/2026): a tela abre no mês atual
    antes: async (t) => { for (let i = 0; i < 14; i++) { if (await t.pagina.evaluate(() => { const s = document.querySelector('select[aria-label="Mês"]'); return !!s && /outubro de 2026/i.test(s.options[s.selectedIndex].text); })) break; await t.clicar('main button[aria-label="Mês anterior"]', 700).catch(() => {}); } await t.esperar(1200); },
    recorte: 'tela' },

  // ---- despesas ----
  { artigo: 'financeiro-despesas', nome: '01-linha-rapida', papel: 'admin', larguras: [1280], rota: '/financeiro/despesas', altura: 1000, espera: 5000, leituras: SO_JULHO(DESPESAS_JUL),
    antes: async (t) => {
      await t.clicarTexto('JUL', 'main', 2500);
      await linhaRapida(t, 'despesa', [[0, '8', 'esc'], [1, 'Maquetes e impressões', 'blur'], [2, 'Custos de projetos', 'enter'], [3, 'Plotagem', 'blur'], [4, 'Residência Albuquerque', 'enter'], [5, '180', 'esc'], [6, true, 'check'], [7, 'Plotagem do estudo preliminar', 'esc']]);
    },
    destaque: { seletor: 'main tr:has(button[title="Limpar campos"]) input[type="checkbox"]', seta: 'esquerda' }, recorte: 'principal' },
  { artigo: 'financeiro-despesas', nome: '02-confirmacao', papel: 'admin', larguras: [1280], rota: '/financeiro/despesas', altura: 1000, espera: 5000, leituras: SO_JULHO(DESPESAS_JUL),
    antes: async (t) => {
      await t.clicarTexto('JUL', 'main', 2500);
      await linhaRapida(t, 'despesa', [[0, '15', 'esc'], [1, 'Seguro do escritório', 'blur'], [2, 'Operacionais e Administrativos', 'enter'], [3, 'Apólice anual', 'blur'], [5, '1890', 'esc'], [6, true, 'check'], [7, 'Seguro contra incêndio — anual', 'esc']]);
      await t.pagina.evaluate(() => { const tr = Array.from(document.querySelectorAll('main tr')).find((x) => x.querySelector('button[title="Limpar campos"]') && x.querySelector('input') && x.querySelector('input').value); const b = tr && tr.querySelector('button[title="Salvar"]'); if (b) b.click(); });
      await t.esperarTexto('Será criada a despesa nova', 8000); await t.esperar(500);
    },
    depois: async (t) => { await t.clicarTexto('Voltar e corrigir', JANELA, 500).catch(() => {}); }, recorte: 'janela' },
  // o fornecedor como Despesa (Bloco 49): a lista da Despesa em Custos de projetos — as Despesas comuns, a Gráfica Plotar (o
  // exemplo criado pela tela só para os prints e apagado depois) com o caminhão
  { artigo: 'financeiro-despesas', nome: '03-despesa-fornecedor', papel: 'admin', larguras: [1280], rota: '/financeiro/despesas', altura: 1000, espera: 5000, leituras: SO_JULHO(DESPESAS_JUL),
    antes: async (t) => {
      await t.clicarTexto('JUL', 'main', 2500);
      await linhaRapida(t, 'despesa', [[0, '22', 'esc'], [2, 'Custos de projetos', 'enter']]);
      const el = (await t.pagina.evaluateHandle(() => { const tr = Array.from(document.querySelectorAll('main tr')).find((x) => x.querySelector('button[title="Limpar campos"]') && x.querySelector('input')); return tr && tr.querySelectorAll('td')[1].querySelector('input'); })).asElement();
      await el.click(); await t.esperarTexto('Gráfica Plotar', 8000); await t.esperar(600);
    },
    destaque: { texto: 'Gráfica Plotar', seta: 'esquerda' }, recorte: 'principal' },
  // o nome de um fornecedor digitado à mão numa categoria comum: "Usar o do cadastro" (a pergunta vem antes de gravar)
  { artigo: 'financeiro-despesas', nome: '04-usar-o-do-cadastro', papel: 'admin', larguras: [1280], rota: '/financeiro/despesas', altura: 1000, espera: 5000, leituras: SO_JULHO(DESPESAS_JUL),
    antes: async (t) => {
      await t.clicarTexto('JUL', 'main', 2500);
      await linhaRapida(t, 'despesa', [[0, '25', 'esc'], [2, 'Custos de projetos', 'enter'], [1, 'Marcenaria Horizonte', 'esc'], [3, 'Prateleira', 'blur'], [5, '640', 'esc'], [6, true, 'check']]);
      await t.pagina.evaluate(() => { const tr = Array.from(document.querySelectorAll('main tr')).find((x) => x.querySelector('button[title="Limpar campos"]') && x.querySelector('input') && x.querySelector('input').value); const b = tr && tr.querySelector('button[title="Salvar"]'); if (b) b.click(); });
      await t.esperarTexto('Usar o do cadastro', 8000); await t.esperar(500);
    },
    depois: async (t) => { await t.clicarTexto('Voltar e corrigir', JANELA, 500).catch(() => {}); }, recorte: 'janela' },
  { artigo: 'financeiro-pago-recebido', nome: '01-hoje-ou-na-data-prevista', papel: 'admin', larguras: [1280], rota: '/financeiro/despesas', altura: 1000, espera: 5000,
    leituras: (t) => {
      // a internet de 10/10 (relançada à mão em 30/10, sem programação) aparece como programada e pendente só na leitura,
      // para a pergunta "hoje ou na data prevista" abrir (a gravação é recusada)
      semRegrasTeste(t);
      t.fingirLeitura(/\/rest\/v1\/lancamentos\?/, () => ({ transformar: (b) => (Array.isArray(b) ? b.filter((x) => !SOBRAS.has(id8(x))).map((x) => (id8(x) === 'a7cb60f6' ? { ...x, pago: false, data_pagamento: null, orcamento_origem_id: x.orcamento_origem_id || '00000000-0000-4000-8000-00000000a7cb' } : x)) : b) }));
    },
    antes: async (t) => {
      await t.clicarTexto('OUT', 'main', 2500);
      await t.pagina.evaluate(() => { const tr = Array.from(document.querySelectorAll('main tr')).find((x) => /INTERNET E TELEFONE/i.test(x.innerText) && /10\/10\/2026/.test(x.innerText)); const cb = tr && Array.from(tr.querySelectorAll('input[type="checkbox"]')).find((c) => !c.disabled); if (cb) cb.click(); });
      await t.esperarTexto('na data prevista', 8000); await t.esperar(500);
    },
    depois: async (t) => { await t.esc(); }, recorte: 'janela' },
  { artigo: 'financeiro-anexos', nome: '01-anexos', papel: 'admin', larguras: [1280], rota: '/financeiro/despesas', altura: 1000, espera: 5000, leituras: SO_JULHO(DESPESAS_JUL),
    antes: async (t) => {
      await t.clicarTexto('JUL', 'main', 2500);
      await t.pagina.evaluate(() => { const tr = Array.from(document.querySelectorAll('main tr')).find((x) => /HONORÁRIOS CONTÁBEIS — JULHO/i.test(x.innerText)); const b = tr && tr.querySelector('button[title="Ver anexos"]'); if (b) b.click(); });
      await t.esperarTexto('Adicionar Anexo', 8000); await t.esperar(800);
    },
    recorte: 'janela' },

  // ---- orçamento ----
  { artigo: 'financeiro-programados', nome: '01-novo-lancamento-previsto', papel: 'admin', larguras: [1280], rota: '/financeiro/orcamento', altura: 1100, espera: 5000, leituras: SEM_SOBRAS,
    antes: async (t) => {
      await t.clicarTexto('Despesas', 'main', 1200); await t.clicarTexto('JUL', 'main', 2000);
      await t.clicarTexto('Novo Lançamento Previsto', 'main', 1200); await t.esperarTexto('Novo Lançamento Previsto - Despesa', 8000);
      await t.escolher('Categoria', 'Operacionais e Administrativos', JANELA);
      await t.preencher('Digite ou selecione a despesa...', 'Internet e telefone', JANELA); await t.esc();
      await t.preencher('Digite ou selecione o item...', 'Plano de internet', JANELA); await t.esc();
      await t.preencher('0,00', '249,90', JANELA);
      await t.pagina.evaluate(() => { const cb = document.querySelector('.fixed.inset-0 #recorrente'); if (cb && !cb.checked) cb.click(); });
      await t.pagina.evaluate(() => { const d = document.querySelector('.fixed.inset-0 input[type="date"]'); if (!d) return; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(d, '2026-07-10'); d.dispatchEvent(new Event('input', { bubbles: true })); d.dispatchEvent(new Event('change', { bubbles: true })); });
      await t.preencher('Adicione observações sobre este lançamento previsto...', 'Plano de internet do escritório — débito automático', JANELA);
      await t.esperar(400);
    },
    depois: async (t) => { await t.esc(); }, recorte: 'janela' },
  { artigo: 'financeiro-orcamento-metas', nome: '01-definir-meta', papel: 'admin', larguras: [1280], rota: '/financeiro/orcamento', altura: 1100, espera: 5000, leituras: SEM_SOBRAS,
    antes: async (t) => {
      await t.clicarTexto('Receitas', 'main', 1200); await t.clicarTexto('JUL', 'main', 2500);
      await t.esperarTexto('Editar Meta', 10000); await t.clicarTexto('Editar Meta', 'main', 1200); await t.esperarTexto('Valores por Categoria', 8000); await t.esperar(500);
    },
    depois: async (t) => { await t.esc(); }, recorte: 'janela' },

  // a conferência do Pedro (13/11/2026): o exemplo de julho do artigo com o print do resultado (o Realizado, o % e o Progresso Realizado)
  { artigo: 'financeiro-orcamento-metas', nome: '02-resultado-julho', papel: 'admin', larguras: [1280], rota: '/financeiro/orcamento', altura: 2600, espera: 5000, leituras: SEM_SOBRAS,
    antes: async (t) => {
      // a primeira leitura (o mês atual) termina antes de trocar de mês: trocando no meio, os números do mês atual chegavam depois
      // e ficavam sob o título de julho (defeito da tela, anotado no relatório de 13/11)
      await t.esperarTexto('Progresso Geral', 15000).catch(() => {}); await t.esperar(3000);
      await t.clicarTexto('Receitas', 'main', 2500); await t.clicarTexto('JUL', 'main', 4000);
      await t.esperarTexto('Progresso Realizado', 10000);
      await t.esperarTexto('110.250,00', 15000); await t.esperar(1200);   // o realizado de julho (os pagos chegam depois do cartão)
    },
    // o cartão da meta inteiro: os números do mês, o Progresso Geral, a Cobertura do Programado e o Progresso Realizado
    recorte: { texto: 'Meta de Receitas - Julho/2026', ancestral: 4, escopo: 'main' } },

  // ---- categorias, projeto ----
  // o Traço Vivo limpo (Bloco 50): abertas pela setinha Fornecedores (só de fornecedores) e, em cascata (14/11/2026), as
  // Comissões de fornecedores e a Marcenaria Horizonte dentro delas (a primeira "Abrir Marcenaria Horizonte" é a das receitas)
  { artigo: 'financeiro-categorias', nome: '01-categorias', papel: 'admin', larguras: [1280], rota: '/financeiro/categorias', altura: 1100, espera: 5000,
    antes: async (t) => {
      await t.esperarTexto('Categorias Financeiras', 8000);
      for (const n of ['Comissões de fornecedores', 'Marcenaria Horizonte', 'Fornecedores']) {
        await t.pagina.evaluate((n) => { const bt = document.querySelector(`main button[aria-label="Abrir ${n}"]`); if (bt) bt.click(); }, n);
        await t.esperar(700);
      }
    },
    recorte: 'principal' },
  { artigo: 'financeiro-categorias', nome: '02-vincular-a-fornecedor', papel: 'admin', larguras: [1280], rota: '/financeiro/categorias', altura: 1000, espera: 5000,
    antes: async (t) => {
      await t.esperarTexto('Categorias Financeiras', 8000);
      await t.pagina.evaluate(() => { const linhas = Array.from(document.querySelectorAll('main div')).filter((d) => d.querySelector(':scope > button[title="Editar"]') || d.querySelector('button[title="Editar"]')); const alvo = linhas.reverse().find((d) => Array.from(d.querySelectorAll('span')).some((sp) => sp.innerText.trim() === 'Fornecedores')); const b = alvo && alvo.querySelector('button[title="Editar"]'); if (b) b.click(); });
      await t.esperarTexto('Vincular a fornecedor', 8000); await t.esperar(500);
    },
    depois: async (t) => { await t.esc(); }, destaque: { texto: 'Vincular a fornecedor', escopo: JANELA, seta: 'esquerda' }, recorte: 'janela' },
  // a ficha do fornecedor (o recibo em Clientes e Fornecedores › Fornecedores): o pago e a comissão por projeto
  { artigo: 'financeiro-fornecedores', nome: '03-ficha', papel: 'admin', larguras: [1280], rota: '/clients', altura: 900, espera: 5000,
    antes: async (t) => {
      await t.clicarTexto('Fornecedores', 'main', 1500); await t.esperarTexto('Novo Fornecedor', 10000); await t.esperar(2500);
      await t.pagina.evaluate(() => { const tr = Array.from(document.querySelectorAll('main tr')).find((x) => /Marcenaria Horizonte/.test(x.innerText)); const b = tr && tr.querySelector('button[title="Pago e recebido, por projeto"]'); if (b) b.click(); });
      await t.esperarTexto('O que o escritório pagou', 8000); await t.esperarTexto('Total', 10000); await t.esperar(1200);
    },
    depois: async (t) => { await t.esc(); }, recorte: 'janela' },
  { artigo: 'financeiro-valor-contratado', nome: '01-financeiro-do-projeto', papel: 'admin', larguras: [1280], rota: `/projects/${COBERTURA}`, altura: 1000, espera: 5000,
    antes: async (t) => { await t.clicarTexto('Financeiro', 'main', 1500); await t.esperarTexto('Financeiro do Projeto', 10000); await t.esperarTexto('Histórico de Receitas', 10000); await t.esperar(800); },
    depois: async (t) => { await t.esc(); }, recorte: 'janela' },
  // ---- Versão nova (13/12/2026) ----
  // Item 4 (Blocos 54 e 58): a linha da DRE da conta de teste (Sócio desde 13/12/2026, de verdade no Traço Vivo) — Equipe aberta,
  // o "(desde …)" e a janela do lápis com o Histórico; a janela só mostra, nada é gravado.
  { artigo: 'financeiro-categorias', nome: '03-linha-com-historico', papel: 'admin', larguras: [1280], rota: '/financeiro/categorias', altura: 1000, espera: 5000,
    antes: async (t) => {
      await t.esperarTexto('Categorias Financeiras', 8000);
      await t.pagina.evaluate(() => { const bt = document.querySelector('main button[aria-label="Abrir Equipe"]'); if (bt) bt.click(); });
      await t.esperar(900);
      await t.pagina.evaluate(() => {
        const d = document.querySelector('[data-dre-desde]'); if (!d) return;
        let el = d; while (el && !el.querySelector('button[title^="O nome e a linha"], button[title^="O nome segue"]')) el = el.parentElement;
        const bt = el && el.querySelector('button[title^="O nome e a linha"], button[title^="O nome segue"]'); if (bt) bt.click();
      });
      await t.esperarTexto('Linha da DRE desta pessoa', 8000); await t.esperar(500);
    },
    depois: async (t) => { await t.esc(); }, destaque: { seletor: '[data-dre-historico]', folga: 6, escopo: JANELA }, recorte: 'janela' },
  // Item 1 (Bloco 56): o aporte do sócio — a categoria "Aportes dos sócios" na linha rápida e a lista do Cliente / Fornecedor só com
  // os sócios (etiqueta SÓCIO); nunca salva.
  { artigo: 'financeiro-receitas', nome: '03-aporte-do-socio', papel: 'admin', larguras: [1280], rota: '/financeiro/receitas', altura: 1000, espera: 5000, leituras: SO_JULHO(RECEITAS_JUL),
    antes: async (t) => {
      await t.clicarTexto('JUL', 'main', 2500);
      await linhaRapida(t, 'receita', [[0, '20', 'esc'], [3, 'Aportes dos sócios', 'enter'], [4, '15000', 'esc']]);
      const el = (await t.pagina.evaluateHandle(() => { const tr = Array.from(document.querySelectorAll('main tr')).find((x) => x.querySelector('button[title="Salvar receita"]') && x.querySelector('button[title="Limpar campos"]')); return tr ? tr.querySelectorAll('td')[1].querySelector('input') : null; })).asElement();
      if (el) { await el.click(); await t.esperar(900); }
    },
    recorte: 'principal' },
];
