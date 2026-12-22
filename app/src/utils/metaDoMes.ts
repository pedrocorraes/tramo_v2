// Item 298 (D5) — a conta ÚNICA da meta do mês, usada pela página Orçamento, pelos cartões "Meta / % da Meta"
// de Receitas e Despesas e pelo Orçamento Geral:
// • Meta = a meta do mês (geral, ou a soma das metas por categoria). Item 298 (ajuste 5): SEM META NÃO HÁ % — o
//   programado (os lançamentos previstos do mês, pelo vencimento) é informação própria e nunca faz as vezes da meta
//   (desfaz a substituição do Item 172).
// • Realizado = só os PAGOS, pela DATA DO PAGAMENTO no mês (D1). Com meta por categoria, só os pagos cujas categorias
//   raiz têm meta (R5-21: o % não mistura o que não foi orçado).
// • Saldo: receita = realizado − meta; despesa = meta − realizado.
import type { Lancamento } from '../services/lancamentoService';
import type { MetaFinanceira } from '../services/metasService';
import type { Categoria } from '../services/categoryService';

export interface MetaDoMes {
  /** a meta definida no mês (geral, ou a soma das metas por categoria); 0 sem meta */
  meta: number;
  /** há meta definida neste mês — sem ela não há % (o programado nunca faz as vezes da meta) */
  temMeta: boolean;
  /** os lançamentos previstos do mês, pelo vencimento */
  programado: number;
  /** pagos pela data do pagamento no mês (só das categorias com meta, quando a meta é por categoria) */
  realizado: number;
  percentual: number;
  saldo: number;
  tipoMeta: 'geral' | 'por_categoria' | null;
}

export const raizDe = (categoriaId: string | null | undefined, categorias: Categoria[]): Categoria | undefined => {
  if (!categoriaId) return undefined;
  const byId = new Map(categorias.map(c => [c.id, c]));
  let atual = byId.get(categoriaId);
  let guard = 0;
  while (atual && atual.parent_id && guard < 10) {
    const pai = byId.get(atual.parent_id);
    if (!pai) break;
    atual = pai;
    guard++;
  }
  return atual;
};

/** O valor da meta definida (geral ou soma por categoria); 0 sem meta. */
export const valorDaMeta = (meta: MetaFinanceira | null | undefined): number => {
  if (!meta) return 0;
  if (meta.tipo_meta === 'geral') return Number(meta.valor_meta_geral) || 0;
  return (meta.metas_categorias || []).reduce((sum, mc) => sum + (Number(mc.valor_meta) || 0), 0);
};

export const calcularMetaDoMes = (opts: {
  tipo: 'receita' | 'despesa';
  meta: MetaFinanceira | null | undefined;
  /** os lançamentos do mês pelo vencimento (a lista), do tipo */
  lancamentosDoMes: Lancamento[];
  /** os pagos com a data do pagamento no mês, do tipo */
  pagosNoMes: Lancamento[];
  categorias: Categoria[];
}): MetaDoMes => {
  const { tipo, meta, lancamentosDoMes, pagosNoMes, categorias } = opts;
  const programado = lancamentosDoMes
    .filter(l => l.tipo === tipo && l.orcamento_origem_id)
    .reduce((sum, l) => sum + Number(l.valor), 0);

  const metaValor = valorDaMeta(meta);
  const temMeta = !!meta;

  const comMeta = meta?.tipo_meta === 'por_categoria'
    ? new Set((meta.metas_categorias || []).map(mc => mc.categoria_id))
    : null;
  const realizado = pagosNoMes
    .filter(l => l.tipo === tipo && l.pago)
    .filter(l => !comMeta || comMeta.has(raizDe(l.categoria_id, categorias)?.id || ''))
    .reduce((sum, l) => sum + Number(l.valor), 0);

  const percentual = metaValor > 0 ? (realizado / metaValor) * 100 : 0;
  const saldo = tipo === 'receita' ? realizado - metaValor : metaValor - realizado;
  return { meta: metaValor, temMeta, programado, realizado, percentual, saldo, tipoMeta: meta?.tipo_meta || null };
};

/** Cor do andamento: receita quer chegar à meta; despesa quer ficar abaixo do limite (≤ 90% verde, ≤ 100% âmbar, acima vermelho). */
export const corDoAndamento = (tipo: 'receita' | 'despesa', percentual: number, temMeta: boolean): 'verde' | 'ambar' | 'vermelho' | 'neutro' => {
  if (!temMeta) return 'neutro';
  if (tipo === 'despesa') return percentual <= 90 ? 'verde' : percentual <= 100 ? 'ambar' : 'vermelho';
  return percentual >= 100 ? 'verde' : percentual >= 90 ? 'ambar' : 'vermelho';
};
