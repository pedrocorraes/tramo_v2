// Item 299 (parte 10) — as cores dos gráficos do Financeiro, fonte única. Receita, recebido e entradas SEMPRE no verde;
// despesa, pago e saídas SEMPRE no vermelho — os mesmos green-500 / red-500 do Tailwind da lista de Categorias (borda das
// receitas e das despesas) e do gráfico do Painel. O que não é receita nem despesa (Dinheiro em Caixa, Meta, saldo
// projetado, a linha do zero) usa a tinta neutra (hooks/useChartInk.ts) ou o cinza neutro abaixo.
//
// Os mesmos valores no claro e no escuro: escurecer o verde no modo escuro aproximaria o par para quem não distingue
// vermelho e verde (conferido no validador de paleta: verde-500 × vermelho-500 dá ΔE 7,4 deutan — aceito com legenda,
// caixinha e tabela, que todos os relatórios têm; verde-600 × vermelho-500 cai para 3,7).

export type TipoFinanceiro = 'receita' | 'despesa';

export const COR_RECEITA = '#22c55e'; // green-500
export const COR_DESPESA = '#ef4444'; // red-500
/** o que não é receita nem despesa e não é linha (ex.: a barra da Meta, a linha do zero) — gray-400 */
export const COR_NEUTRA = '#9ca3af';

export const corDoTipo = (tipo: TipoFinanceiro): string => (tipo === 'receita' ? COR_RECEITA : COR_DESPESA);

// As fatias de uma pizza por categoria: tons da mesma cor (Tailwind 500, 900, 400, 700, 300 e 800), na ordem em que
// duas fatias vizinhas — inclusive a última e a primeira — ficam sempre bem diferentes (ΔE ≥ 17 também para daltônicos).
// Seis tons: a pizza mostra até seis categorias e junta o resto em "Outras" (cinza).
const TONS_RECEITA = ['#22c55e', '#14532d', '#4ade80', '#15803d', '#86efac', '#166534'];
const TONS_DESPESA = ['#ef4444', '#7f1d1d', '#f87171', '#b91c1c', '#fca5a5', '#991b1b'];

export const tonsDoTipo = (tipo: TipoFinanceiro): string[] => (tipo === 'receita' ? TONS_RECEITA : TONS_DESPESA);
export const MAX_FATIAS = TONS_RECEITA.length;
