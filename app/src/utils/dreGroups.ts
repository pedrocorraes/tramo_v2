// Item 271.22 (#47-F): grupos da DRE v1 por caixa (B.5-bis da investigação; coluna transaction_categories.dre_group,
// Item 260). A raiz da categoria define o grupo; a subcategoria pode sobrepor; nula = herda a raiz; raiz nula =
// "não classificada" (a DRE mostra à parte, sem chutar um grupo).
import type { Categoria } from '../services/categoryService.ts';

export type DreGroup =
  | 'receita_bruta'
  | 'deducao'
  | 'custo_direto'
  | 'remuneracao_socios'
  | 'despesa_operacional'
  | 'financeiro'
  | 'fora_dre';

export const DRE_GROUPS: Array<{ key: DreGroup; label: string; tipo: 'receita' | 'despesa' | 'ambos' }> = [
  { key: 'receita_bruta', label: 'Receita bruta', tipo: 'receita' },
  { key: 'deducao', label: 'Deduções e impostos sobre a receita', tipo: 'despesa' },
  { key: 'custo_direto', label: 'Custos diretos (dos projetos)', tipo: 'despesa' },
  { key: 'remuneracao_socios', label: 'Remuneração dos sócios', tipo: 'despesa' },
  { key: 'despesa_operacional', label: 'Despesas operacionais', tipo: 'despesa' },
  { key: 'financeiro', label: 'Resultado financeiro (juros, tarifas, rendimentos)', tipo: 'ambos' },
  { key: 'fora_dre', label: 'Fora da DRE (aporte, empréstimo, retirada, transferência)', tipo: 'ambos' },
];

export const dreGroupLabel = (key?: string | null): string =>
  DRE_GROUPS.find((g) => g.key === key)?.label || 'Não classificada';

/**
 * Bloco 58 (decisões do Pedro, 11/12/2026): a linha da DRE da pessoa com vigência. Cada troca de Sócio anota "a partir de tal
 * dia, a linha desta categoria é tal" (transaction_category_dre_periods; '-infinity' = desde sempre); a coluna dre_group da
 * categoria continua sendo a linha de HOJE. Por categoria, os períodos em ordem (o "desde sempre" primeiro).
 */
export interface DrePeriodo { desde: string; dre_group: string | null; motivo?: string | null }
export type DrePeriodos = Map<string, DrePeriodo[]>;

/** O período "desde sempre" (no banco, '-infinity'): qualquer valor que não começa com um dia 'AAAA-MM-DD'. */
export const ehDesdeSempre = (desde: string | null | undefined): boolean => !/^\d{4}-\d{2}-\d{2}/.test(String(desde || ''));

/** Os períodos em ordem: o "desde sempre" primeiro, depois pelo dia. */
export const ordenarPeriodos = (lista: DrePeriodo[]): DrePeriodo[] =>
  [...lista].sort((a, b) => (ehDesdeSempre(a.desde) ? -1 : ehDesdeSempre(b.desde) ? 1 : a.desde.slice(0, 10).localeCompare(b.desde.slice(0, 10))));

export interface DreOpcoes {
  /** o dia ('AAAA-MM-DD'; a data de caixa do lançamento) — sem ele, a linha de hoje */
  data?: string | null;
  periodos?: DrePeriodos | null;
}

/** A linha própria de UMA categoria (sem subir): numa data, a do último período que começa até ela; sem data ou sem
 *  períodos, a coluna dre_group (a de hoje). A mesma conta da função do banco dre_group_na_data. */
export const linhaPropria = (categoria: Pick<Categoria, 'id' | 'dre_group'>, opcoes?: DreOpcoes): string | null => {
  const dia = opcoes?.data ? String(opcoes.data).slice(0, 10) : null;
  const lista = dia ? opcoes?.periodos?.get(categoria.id) : undefined;
  if (!dia || !lista || lista.length === 0) return categoria.dre_group || null;
  let linha: string | null = null;
  for (const p of lista) {
    if (ehDesdeSempre(p.desde) || p.desde.slice(0, 10) <= dia) linha = p.dre_group || null;
    else break;
  }
  return linha;
};

/** Grupo efetivo de uma categoria: o dela, senão o da raiz (sobe pelos parent_id); nulo = não classificada.
 *  Bloco 58: com a data e os períodos, a linha da pessoa que valia naquela data (a DRE passa a data de caixa). */
export const resolveDreGroup = (categoriaId: string | null | undefined, categorias: Categoria[], opcoes?: DreOpcoes): DreGroup | null => {
  if (!categoriaId) return null;
  const byId = new Map(categorias.map((c) => [c.id, c]));
  let current = byId.get(categoriaId);
  let guard = 0;
  while (current && guard < 10) {
    const linha = linhaPropria(current, opcoes);
    if (linha) return linha as DreGroup;
    current = current.parent_id ? byId.get(current.parent_id) : undefined;
    guard++;
  }
  return null;
};
