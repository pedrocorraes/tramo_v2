import { Lancamento } from './lancamentoService';
import { lancamentoDescricao } from '../utils/lancamentoLabel.ts';
import { chaveMes, dataDeCaixa, pagoNoAnoDeCaixa, pagoNoMesDeCaixa, pagoNoPeriodoDeCaixa, vencimentoNoAno } from '../utils/dataDeCaixa.ts';
import { resolveDreGroup } from '../utils/dreGroups.ts';
import { Orcamento } from './orcamentoService';
import { Categoria } from './categoryService';
import { MetaFinanceira } from './metasService';

type Receita = Lancamento & { tipo: 'receita' };
/** Item 305, Bloco 48: a sub-linha das receitas do projeto desmarcadas ("Entra na saúde do projeto?") em Receita por Projeto */
export const FORA_DA_SAUDE = 'fora-da-saude';
type Despesa = Lancamento & { tipo: 'despesa' };
type OrcamentoReceita = Orcamento & { tipo: 'receita' };
type OrcamentoDespesa = Orcamento & { tipo: 'despesa' };

const MESES_NOMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const MESES_ABREV = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

// Item 298 (D1 + ajuste do Painel): o Fluxo de Caixa é por caixa (pagos, pela data do pagamento), com o grupo "Fora da
// DRE" (aportes, retiradas, empréstimos, transferências) à parte: Receita e Despesas sem ele, uma coluna própria, e o
// Caixa com tudo. Meses anteriores à data de início do controle ficam marcados e fora do acumulado.
export interface FluxoCaixaMes {
  mes: string;
  mesAbrev: string;
  mesNum: number;
  /** receitas pagas no mês, sem o grupo Fora da DRE */
  receitas: number;
  /** despesas pagas no mês, sem o grupo Fora da DRE */
  despesas: number;
  /** receitas − despesas (o resultado do mês, igual ao lucro líquido da DRE quando tudo está classificado) */
  saldo: number;
  /** o grupo Fora da DRE no mês, com sinal (entradas − saídas) */
  foraDre: number;
  /** o que entrou menos o que saiu do caixa no mês: saldo + foraDre */
  caixaMes: number;
  /** o dinheiro em caixa no fim do mês (acumulado, com tudo) */
  saldoAcumulado: number;
  /** o mês inteiro é anterior à data de início do controle: nada dele entra no caixa */
  antesDoInicio: boolean;
}

export interface PendenciasMes {
  mes: string;
  mesAbrev: string;
  mesNum: number;
  aReceber: number;
  aPagar: number;
}

export interface OrcamentoMes {
  mes: string;
  mesAbrev: string;
  mesNum: number;
  orcado: number;
  realizado: number;
  diferenca: number;
  percentual: number;
  /** Item 298 (ajuste 5): há meta definida no mês — sem ela não há % (o programado nunca faz as vezes da meta) */
  temMeta: boolean;
  /** Item 298 (R5-23): com uma categoria escolhida, o mês só tem meta geral — a meta mostrada é a geral, não dividida */
  metaGeralNaoDividida: boolean;
}

export interface OrcamentoRealizado {
  categoriaId: string;
  categoria: string;
  tipo: 'receita' | 'despesa';
  /** Item 298 (ajuste 5): os meses em que a categoria tem meta ("Jul", "Set") — o realizado conta só neles */
  meses: string[];
  orcado: number;
  realizado: number;
  diferenca: number;
  percentual: number;
}

export interface OrcamentoCategoriaMes {
  categoriaId: string;
  categoriaNome: string;
  categoriaCor: string;
  orcado: number;
  realizado: number;
  diferenca: number;
  percentual: number;
}

export interface DetalheCategoriaItem {
  label: string;
  valor: number;
  quantidade: number;
}

export interface CategoriaValor {
  categoria: string;
  valor: number;
  percentual: number;
  cor: string;
  detalhes: DetalheCategoriaItem[];
  semSubcategoria: number;
}

export interface ReceitaCliente {
  clienteNome: string;
  projetoNome: string;
  valor: number;
  quantidade: number;
}

export interface DespesaItem {
  item: string;
  categoria: string;
  valor: number;
  data: string;
  notaFiscal: string;
  pago: boolean;
}

export interface ProjetoReceita {
  projetoId: string | null;
  projetoNome: string;
  meses: number[];
  totalAno: number;
  /** Item 298 (ajuste 13): sub-linha "Comissão (fora da saúde do projeto)" — categoria que não entra na saúde do projeto */
  comissao?: boolean;
}

export interface ReceitaClienteMensal {
  clienteId: string | null;
  /** Item 298 (R5-31): chave única da linha (cliente, avulso pelo nome, categoria fora da saúde ou "sem cliente") */
  clienteKey: string;
  clienteNome: string;
  meses: number[];
  totalAno: number;
  percentual: number;
  projetos: ProjetoReceita[];
}

export interface ItemDespesa {
  itemId: string | null;
  itemNome: string;
  meses: number[];
  totalAno: number;
}

export interface DespesaSubcategoriaMensal {
  despesaId: string | null;
  despesaNome: string;
  categoriaNome: string;
  /** Item 305 (Bloco 49): a Despesa é um fornecedor do cadastro (a linha junta as Despesas dele em todas as categorias) */
  fornecedor?: boolean;
  meses: number[];
  totalAno: number;
  percentual: number;
  itens: ItemDespesa[];
}

export interface ItemDespesaProjeto {
  itemId: string | null;
  itemNome: string;
  meses: number[];
  totalAno: number;
}

export interface DespesaItemProjeto {
  despesaId: string | null;
  despesaNome: string;
  categoriaNome: string;
  meses: number[];
  totalAno: number;
  itens: ItemDespesaProjeto[];
}

export interface DespesaProjetoMensal {
  projetoId: string | null;
  projetoNome: string;
  clienteNome: string;
  meses: number[];
  totalAno: number;
  percentual: number;
  despesas: DespesaItemProjeto[];
}

export interface ProjetoAninhado {
  projetoId: string | null;
  projetoNome: string;
  meses: number[];
  totalAno: number;
  despesas: DespesaItemProjeto[];
}

export interface DespesaClienteProjetoMensal {
  clienteId: string | null;
  clienteNome: string;
  meses: number[];
  totalAno: number;
  percentual: number;
  projetos: ProjetoAninhado[];
}

// Investigação 8, Etapa 4 → Item 298 (D8, R5-31): o seletor único "Pagos / Pendentes / Todos" de todos os relatórios por
// categoria, cliente, projeto, item e fornecedor. 'recebido' = pagos, pela DATA DO PAGAMENTO; 'a_receber' = pendentes,
// pelo vencimento; 'todos' = os dois. O ano e o mês de cada lançamento seguem a mesma regra (utils/dataDeCaixa.ts).
export type PagoFilter = 'recebido' | 'a_receber' | 'todos';

export const PAGO_FILTER_LABEL: Record<PagoFilter, string> = { recebido: 'Pagos', a_receber: 'Pendentes', todos: 'Todos' };

/** O lançamento entra no filtro e no ano (null = qualquer ano)? Pago pela data de caixa; pendente pelo vencimento. */
const passaNoFiltro = (l: { data_transacao: string; pago?: boolean; data_pagamento?: string | null }, year: number | null, filtro: PagoFilter): boolean => {
  if (l.pago) {
    if (filtro === 'a_receber') return false;
    return year === null || pagoNoAnoDeCaixa(l, year);
  }
  if (filtro === 'recebido') return false;
  return year === null || vencimentoNoAno(l, year);
};

/** O mês (0–11) em que o lançamento conta: pago → o do pagamento; pendente → o do vencimento. */
const mesDeReferencia = (l: { data_transacao: string; pago?: boolean; data_pagamento?: string | null }): number =>
  Number((l.pago ? dataDeCaixa(l) : l.data_transacao).slice(5, 7)) - 1;

const selecionarPorFiltro = <T extends { data_transacao: string; pago?: boolean; data_pagamento?: string | null }>(items: T[], year: number | null, filtro: PagoFilter): T[] =>
  items.filter(item => passaNoFiltro(item, year, filtro));

/**
 * Item 298 (ajuste do Painel): o grupo "Fora da DRE" (aportes, retiradas, empréstimos, transferências) fica fora dos
 * relatórios de receita/despesa — nem na pizza, nem no ranking, nem nos totais; o relatório mostra o valor à parte.
 */
export const separarForaDre = <T extends { categoria_id: string; valor: number | string }>(items: T[], categorias: Categoria[]): { dentro: T[]; foraDre: number; foraDreQuantidade: number } => {
  const dentro: T[] = [];
  let foraDre = 0;
  let foraDreQuantidade = 0;
  for (const item of items) {
    if (resolveDreGroup(item.categoria_id, categorias) === 'fora_dre') { foraDre += Number(item.valor); foraDreQuantidade++; }
    else dentro.push(item);
  }
  return { dentro, foraDre, foraDreQuantidade };
};

export interface CategoriaExcluidaProjeto {
  categoriaId: string;
  categoriaNome: string;
  meses: number[];
  totalAno: number;
}

export interface ReceitaProjetoMensal {
  projetoId: string | null;
  projetoNome: string;
  clienteNome: string;
  isSemProjeto: boolean;
  /** Item 298 (ajuste 13): a linha "Comissões sem projeto" (comissões sem vínculo com projeto) */
  isComissoesSemProjeto?: boolean;
  honorarios: { meses: number[]; totalAno: number };
  categoriasExcluidas: CategoriaExcluidaProjeto[];
  totalGeral: number;
  percentual: number;
}

export interface ProjetoFornecedor {
  projetoId: string | null;
  projetoNome: string;
  meses: number[];
  totalAno: number;
}

export interface ReceitaFornecedorMensal {
  fornecedorId: string;
  fornecedorNome: string;
  meses: number[];
  totalAno: number;
  percentual: number;
  projetos: ProjetoFornecedor[];
}

const filterByYear = <T extends { data_transacao: string }>(items: T[], year: number): T[] => {
  return items.filter(item => {
    const [itemYear] = item.data_transacao.split('-').map(Number);
    return itemYear === year;
  });
};

const filterByYearAndMonth = <T extends { data_transacao: string }>(items: T[], year: number, month: number): T[] => {
  return items.filter(item => {
    const [itemYear, itemMonth] = item.data_transacao.split('-').map(Number);
    return itemYear === year && itemMonth === month;
  });
};

// Item 271.20 (#42-F) → Item 298 (D1): a data de caixa é a regra única de utils/dataDeCaixa.ts (pagamento quando pago,
// senão o vencimento); mantida aqui com o nome antigo para quem já importava.
export const caixaDate = dataDeCaixa;

const filterByCaixaMonth = <T extends { data_transacao: string; pago?: boolean; data_pagamento?: string | null }>(items: T[], year: number, month: number): T[] =>
  items.filter(item => pagoNoMesDeCaixa(item, year, month));

const getRootCategory = (categoriaId: string, categorias: Categoria[]): Categoria | undefined => {
  const categoria = categorias.find(c => c.id === categoriaId);
  if (!categoria) return undefined;

  if (!categoria.parent_id) {
    return categoria;
  }

  return getRootCategory(categoria.parent_id, categorias);
};

const getCategoryHierarchy = (categoriaId: string, categorias: Categoria[]): {
  root: Categoria | undefined;
  subcategoria: Categoria | undefined;
  item: Categoria | undefined;
} => {
  const categoria = categorias.find(c => c.id === categoriaId);
  if (!categoria) {
    return { root: undefined, subcategoria: undefined, item: undefined };
  }

  const path: Categoria[] = [];
  let current: Categoria | undefined = categoria;

  while (current) {
    path.unshift(current);
    current = current.parent_id
      ? categorias.find(c => c.id === current!.parent_id)
      : undefined;
  }

  return {
    root: path[0] || undefined,
    subcategoria: path[1] || undefined,
    item: path[2] || undefined
  };
};

/** Item 305: o Item (texto) de um lançamento numa categoria vinculada a fornecedor — vazio quando o texto é o nome do fornecedor */
const textoDoItem = (l: { descricao?: string | null; fornecedor?: { name?: string } | null }): string => {
  const texto = (l.descricao || '').trim();
  return texto && texto.toUpperCase() !== (l.fornecedor?.name || '').trim().toUpperCase() ? texto : '';
};

const detalharCategoria = (
  items: (Receita | Despesa)[],
  categorias: Categoria[]
): { detalhes: DetalheCategoriaItem[]; semSubcategoria: number } => {
  const grupos = new Map<string, DetalheCategoriaItem>();
  let semSubcategoria = 0;

  items.forEach(item => {
    const hierarchy = getCategoryHierarchy(item.categoria_id, categorias);
    const subcategoria = hierarchy.subcategoria;

    // Item 305 (o fornecedor único, 13/11/2026): na categoria vinculada a fornecedor, o lançamento fica na principal, com o
    // fornecedor do cadastro e o Item como texto — o detalhamento é "Fornecedor › Item"
    if (!subcategoria && item.fornecedor_id && hierarchy.root?.link_to_supplier) {
      const fornecedorNome = item.fornecedor?.name || 'Fornecedor';
      const texto = textoDoItem(item);
      const chave = `f:${item.fornecedor_id}|${texto.toUpperCase()}`;
      const atual = grupos.get(chave) || { label: texto ? `${fornecedorNome} › ${texto}` : fornecedorNome, valor: 0, quantidade: 0 };
      atual.valor += Number(item.valor);
      atual.quantidade += 1;
      grupos.set(chave, atual);
      return;
    }

    if (!subcategoria) {
      semSubcategoria += Number(item.valor);
      return;
    }

    // o detalhamento mostra o 2º nível e, dentro dele, o 3º ("Despesa › Item")
    const chave = hierarchy.item ? hierarchy.item.id : subcategoria.id;
    const label = hierarchy.item ? `${subcategoria.name} › ${hierarchy.item.name}` : subcategoria.name;
    const atual = grupos.get(chave) || { label, valor: 0, quantidade: 0 };
    atual.valor += Number(item.valor);
    atual.quantidade += 1;
    grupos.set(chave, atual);
  });

  return {
    detalhes: Array.from(grupos.values()).sort((a, b) => b.valor - a.valor),
    semSubcategoria
  };
};

/**
 * Item 298 (ajuste 12): o detalhe das RECEITAS de uma categoria é por Cliente › Projeto pelo VÍNCULO do lançamento
 * (projeto_id / cliente_id), seja qual for a subcategoria — sem "galho antigo" e sem "+ sem subcategoria"; sem projeto
 * = "Cliente › Sem projeto" (ou só "Sem projeto", sem cliente).
 */
const detalharReceitasPorClienteProjeto = (items: Receita[]): { detalhes: DetalheCategoriaItem[]; semSubcategoria: number } => {
  const grupos = new Map<string, DetalheCategoriaItem>();
  items.forEach(r => {
    const projetoId = r.projeto_id || null;
    const projetoNome = (r.projeto?.nome_project || r.projeto?.title || r.projeto_avulso || '').trim();
    const clienteNome = (r.cliente?.name || r.projeto?.cliente?.name || r.cliente_avulso || '').trim();
    let chave: string;
    let label: string;
    // Item 305 (o fornecedor único): a receita de fornecedor (categoria vinculada) — "Fornecedor › Projeto"
    if (r.fornecedor_id) {
      chave = `f:${r.fornecedor_id}|${projetoId || projetoNome.toLowerCase() || '-'}`;
      label = `${r.fornecedor?.name || 'Fornecedor'} › ${projetoNome || 'Sem projeto'}`;
    } else if (projetoId || projetoNome) {
      chave = projetoId ? `p:${projetoId}` : `pa:${projetoNome.toLowerCase()}`;
      label = clienteNome ? `${clienteNome} › ${projetoNome}` : projetoNome;
    } else if (clienteNome) {
      chave = `c:${(r.cliente_id || clienteNome).toLowerCase()}`;
      label = `${clienteNome} › Sem projeto`;
    } else {
      chave = 'sem-projeto';
      label = 'Sem projeto';
    }
    const atual = grupos.get(chave) || { label, valor: 0, quantidade: 0 };
    atual.valor += Number(r.valor);
    atual.quantidade += 1;
    grupos.set(chave, atual);
  });
  return { detalhes: Array.from(grupos.values()).sort((a, b) => b.valor - a.valor), semSubcategoria: 0 };
};

const DISTINCT_COLORS_RECEITAS = [
  '#059669', '#0891B2', '#0D9488', '#10B981', '#14B8A6',
  '#0EA5E9', '#06B6D4', '#22C55E', '#34D399', '#2DD4BF',
  '#3B82F6', '#6366F1', '#84CC16', '#A3E635', '#4ADE80'
];

const DISTINCT_COLORS_DESPESAS = [
  '#DC2626', '#EA580C', '#D97706', '#F59E0B', '#EF4444',
  '#F97316', '#FB923C', '#FBBF24', '#F87171', '#FCA5A5',
  '#EC4899', '#F472B6', '#E11D48', '#BE185D', '#DB2777'
];

const reportService = {
  /**
   * Item 298 (D1): só pagos, pela data do pagamento (dia, mês e ano); nada pago antes da data de início entra; os meses
   * inteiros anteriores à data de início ficam marcados "antes do início" e fora do acumulado. "Fora da DRE" à parte:
   * Receita e Despesas sem ele, coluna própria, e o Caixa com tudo.
   */
  calcularFluxoCaixa(
    receitas: Receita[],
    despesas: Despesa[],
    year: number,
    saldoInicial: number = 0, // Item 271.7 (BUG-14): o acumulado parte do caixa inicial do ano
    categorias: Categoria[] = [],
    dataInicio?: string | null
  ): FluxoCaixaMes[] {
    const inicio = dataInicio || null;
    const noCaixa = (l: Receita | Despesa) => pagoNoPeriodoDeCaixa(l, inicio, null);
    const receitasAno = receitas.filter(r => pagoNoAnoDeCaixa(r, year) && noCaixa(r));
    const despesasAno = despesas.filter(d => pagoNoAnoDeCaixa(d, year) && noCaixa(d));
    const foraDre = (l: Receita | Despesa) => resolveDreGroup(l.categoria_id, categorias) === 'fora_dre';
    const soma = (lista: (Receita | Despesa)[]) => lista.reduce((sum, l) => sum + Number(l.valor), 0);

    const resultado: FluxoCaixaMes[] = [];
    let saldoAcumulado = saldoInicial;

    for (let mes = 1; mes <= 12; mes++) {
      const antesDoInicio = !!inicio && chaveMes(year, mes) < inicio.slice(0, 7);
      const receitasMes = filterByCaixaMonth(receitasAno, year, mes);
      const despesasMes = filterByCaixaMonth(despesasAno, year, mes);

      const totalReceitas = soma(receitasMes.filter(r => !foraDre(r)));
      const totalDespesas = soma(despesasMes.filter(d => !foraDre(d)));
      const foraDreMes = soma(receitasMes.filter(foraDre)) - soma(despesasMes.filter(foraDre));
      const saldo = totalReceitas - totalDespesas;
      const caixaMes = saldo + foraDreMes;
      if (!antesDoInicio) saldoAcumulado += caixaMes;

      resultado.push({
        mes: MESES_NOMES[mes - 1],
        mesAbrev: MESES_ABREV[mes - 1],
        mesNum: mes,
        receitas: totalReceitas,
        despesas: totalDespesas,
        saldo,
        foraDre: foraDreMes,
        caixaMes,
        saldoAcumulado,
        antesDoInicio
      });
    }

    return resultado;
  },

  calcularPendenciasPorMes(
    receitas: Receita[],
    despesas: Despesa[],
    year: number
  ): PendenciasMes[] {
    const receitasAno = filterByYear(receitas, year);
    const despesasAno = filterByYear(despesas, year);

    const resultado: PendenciasMes[] = [];

    for (let mes = 1; mes <= 12; mes++) {
      const receitasMes = filterByYearAndMonth(receitasAno, year, mes);
      const despesasMes = filterByYearAndMonth(despesasAno, year, mes);

      const aReceber = receitasMes.filter(r => !r.pago).reduce((sum, r) => sum + Number(r.valor), 0);
      const aPagar = despesasMes.filter(d => !d.pago).reduce((sum, d) => sum + Number(d.valor), 0);

      resultado.push({
        mes: MESES_NOMES[mes - 1],
        mesAbrev: MESES_ABREV[mes - 1],
        mesNum: mes,
        aReceber,
        aPagar
      });
    }

    return resultado;
  },

  /**
   * Item 298 (ajuste 5): metas POR CATEGORIA × realizado — a meta de cada categoria raiz somada nos meses do período
   * (1..ateOMes) em que ela tem meta, e os pagos pela data do pagamento SÓ nesses meses (um mês sem meta fica fora do %,
   * como no Orçamento Geral). Categoria sem meta não aparece; a meta geral (um valor só para o mês) não se divide por
   * categoria e fica fora; o programado é informação própria, nunca meta.
   */
  compararMetasPorCategoria(
    metas: MetaFinanceira[],
    lancamentos: Lancamento[],
    categorias: Categoria[],
    year: number,
    ateOMes: number
  ): OrcamentoRealizado[] {
    const porCategoria = new Map<string, { categoriaId: string; categoriaNome: string; tipo: 'receita' | 'despesa'; orcado: number; realizado: number; meses: Set<number> }>();
    for (const meta of metas) {
      if (meta.ano !== year || meta.mes > ateOMes || meta.tipo_meta !== 'por_categoria') continue;
      for (const mc of meta.metas_categorias || []) {
        const atual = porCategoria.get(mc.categoria_id) || {
          categoriaId: mc.categoria_id,
          categoriaNome: categorias.find(c => c.id === mc.categoria_id)?.name || mc.categoria?.name || 'Categoria',
          tipo: meta.tipo,
          orcado: 0,
          realizado: 0,
          meses: new Set<number>(),
        };
        atual.orcado += Number(mc.valor_meta) || 0;
        atual.meses.add(meta.mes);
        porCategoria.set(mc.categoria_id, atual);
      }
    }
    if (porCategoria.size === 0) return [];
    for (const l of lancamentos) {
      const raiz = getRootCategory(l.categoria_id, categorias);
      const alvo = raiz ? porCategoria.get(raiz.id) : undefined;
      if (!alvo || alvo.tipo !== l.tipo || !pagoNoAnoDeCaixa(l, year)) continue;
      for (const mes of alvo.meses) {
        if (pagoNoMesDeCaixa(l, year, mes)) { alvo.realizado += Number(l.valor); break; }
      }
    }
    return Array.from(porCategoria.values())
      .map(({ categoriaId, categoriaNome, tipo, orcado, realizado, meses }) => ({
        categoriaId,
        categoria: categoriaNome,
        tipo,
        meses: Array.from(meses).sort((a, b) => a - b).map(m => MESES_ABREV[m - 1]),
        orcado,
        realizado,
        diferenca: realizado - orcado,
        percentual: orcado > 0 ? (realizado / orcado) * 100 : 0,
      }))
      .sort((a, b) => b.orcado - a.orcado);
  },

  agruparPorCategoria(
    items: (Receita | Despesa)[],
    categorias: Categoria[],
    year: number,
    pagoFilter: PagoFilter = 'recebido'
  ): CategoriaValor[] {
    // Item 298 (D8): pagos pela data do pagamento, pendentes pelo vencimento
    const itemsPagos = selecionarPorFiltro(items, year, pagoFilter);

    const tipo = items.length > 0 ? items[0]?.tipo : 'despesa';
    const distinctColors = tipo === 'receita' ? DISTINCT_COLORS_RECEITAS : DISTINCT_COLORS_DESPESAS;

    const agrupado = new Map<string, { valor: number; categoriaId: string; itens: (Receita | Despesa)[] }>();

    itemsPagos.forEach(item => {
      const rootCategoria = getRootCategory(item.categoria_id, categorias);
      const categoriaId = rootCategoria?.id || 'sem-categoria';

      const atual = agrupado.get(categoriaId) || { valor: 0, categoriaId, itens: [] };
      atual.valor += Number(item.valor);
      atual.itens.push(item);
      agrupado.set(categoriaId, atual);
    });

    const total = Array.from(agrupado.values()).reduce((sum, cat) => sum + cat.valor, 0);

    const categoriasOrdenadas = Array.from(agrupado.entries())
      .map(([categoriaId, { valor, itens }]) => {
        const rootCategoria = categorias.find(c => c.id === categoriaId);
        return {
          categoriaId,
          categoria: rootCategoria?.name || 'Sem categoria',
          valor,
          itens
        };
      })
      .sort((a, b) => b.valor - a.valor);

    return categoriasOrdenadas.map((cat, index) => {
      // Item 298 (ajuste 12): receitas por Cliente › Projeto (vínculo do lançamento); despesas por Despesa › Item
      const { detalhes, semSubcategoria } = tipo === 'receita'
        ? detalharReceitasPorClienteProjeto(cat.itens as Receita[])
        : detalharCategoria(cat.itens, categorias);
      return {
        categoria: cat.categoria,
        valor: cat.valor,
        percentual: total > 0 ? (cat.valor / total) * 100 : 0,
        cor: distinctColors[index % distinctColors.length],
        detalhes,
        semSubcategoria
      };
    });
  },

  detalharCategoria,

  agruparReceitasPorCliente(receitas: Receita[], year: number): ReceitaCliente[] {
    const receitasAno = filterByYear(receitas, year);
    const agrupado = new Map<string, { clienteNome: string; projetoNome: string; valor: number; quantidade: number }>();

    receitasAno.forEach(r => {
      if (!r.projeto_id) return;

      const chave = `${r.projeto_id}`;
      const clienteNome = r.cliente?.name || 'Cliente sem nome';
      const projetoNome = r.projeto?.title || 'Projeto sem nome';

      const atual = agrupado.get(chave) || {
        clienteNome,
        projetoNome,
        valor: 0,
        quantidade: 0
      };

      agrupado.set(chave, {
        clienteNome: atual.clienteNome,
        projetoNome: atual.projetoNome,
        valor: atual.valor + Number(r.valor),
        quantidade: atual.quantidade + 1
      });
    });

    return Array.from(agrupado.entries())
      .map(([_, dados]) => ({
        clienteNome: dados.clienteNome,
        projetoNome: dados.projetoNome,
        valor: dados.valor,
        quantidade: dados.quantidade
      }))
      .sort((a, b) => b.valor - a.valor)
      .slice(0, 10);
  },

  agruparReceitasPorClienteMensal(receitas: Receita[], categorias: Categoria[], year: number, pagoFilter: PagoFilter = 'recebido'): ReceitaClienteMensal[] {
    // Item 298 (ajuste 13, correção do Pedro): a comissão (categoria "não entra na saúde do projeto") vinculada a um
    // projeto fica com o cliente/projeto dela, numa sub-linha "Comissão (fora da saúde do projeto)" — o total do cliente
    // soma projeto + comissão; comissão sem projeto vai para a linha "Comissões sem projeto". (A linha própria por
    // categoria do R5-28 saiu.) D8: seletor único.
    const receitasAno = selecionarPorFiltro(receitas, year, pagoFilter);

    const clientesMap = new Map<string, {
      clienteId: string | null;
      clienteKey: string;
      clienteNome: string;
      meses: number[];
      projetos: Map<string, { projetoId: string | null; projetoNome: string; meses: number[]; comissao: boolean }>;
    }>();

    receitasAno.forEach(r => {
      const root = getRootCategory(r.categoria_id, categorias);
      const projetoId = r.projeto_id || null;
      const projetoAvulso = r.projeto_avulso?.trim() || null;
      const temProjeto = !!(projetoId || projetoAvulso);
      // Item 305, Bloco 48: a receita do projeto desmarcada ("Entra na saúde do projeto?") vai para a sub-linha "fora da
      // saúde do projeto", como a comissão (só com projeto: sem projeto a caixinha não vale)
      const foraPeloLancamento = !root?.exclude_from_project_health && r.entra_saude_projeto === false && temProjeto;
      const comissao = !!root?.exclude_from_project_health || foraPeloLancamento;
      const projetoNome = r.projeto?.title || r.projeto?.nome_project || projetoAvulso || 'Sem Projeto';
      const clienteAvulso = r.cliente_avulso?.trim() || null;

      let clienteId: string | null;
      let clienteKey: string;
      let clienteNome: string;
      if (comissao && !temProjeto) {
        clienteId = null;
        clienteKey = 'comissoes-sem-projeto';
        clienteNome = 'Comissões sem projeto';
      } else {
        clienteId = r.cliente_id || r.projeto?.cliente?.id || null;
        clienteNome = r.cliente?.name || r.projeto?.cliente?.name || clienteAvulso || 'Sem Cliente';
        clienteKey = clienteId || (clienteAvulso ? `avulso:${clienteAvulso.toLowerCase()}` : 'sem-cliente');
      }

      const projetoBase = projetoId || (projetoAvulso ? `avulso:${projetoAvulso.toLowerCase()}` : 'sem-projeto');
      const projetoKey = foraPeloLancamento ? `fora:${projetoBase}` : comissao ? `comissao:${temProjeto ? projetoBase : (root?.id || 'sem-categoria')}` : projetoBase;
      const subNome = foraPeloLancamento
        ? `${projetoNome} — Fora da saúde do projeto`
        : comissao
          ? (temProjeto ? `${projetoNome} — Comissão (fora da saúde do projeto)` : (root?.name || 'Comissão'))
          : projetoNome;

      const mes = mesDeReferencia(r);

      if (!clientesMap.has(clienteKey)) {
        clientesMap.set(clienteKey, {
          clienteId,
          clienteKey,
          clienteNome,
          meses: Array(12).fill(0),
          projetos: new Map()
        });
      }

      const clienteData = clientesMap.get(clienteKey)!;
      clienteData.meses[mes] += Number(r.valor);

      if (!clienteData.projetos.has(projetoKey)) {
        clienteData.projetos.set(projetoKey, {
          projetoId,
          projetoNome: subNome,
          meses: Array(12).fill(0),
          comissao
        });
      }

      const projetoData = clienteData.projetos.get(projetoKey)!;
      projetoData.meses[mes] += Number(r.valor);
    });

    const resultado: ReceitaClienteMensal[] = [];
    let totalGeral = 0;

    clientesMap.forEach((clienteData) => {
      const totalAno = clienteData.meses.reduce((sum, val) => sum + val, 0);
      totalGeral += totalAno;

      const projetos: ProjetoReceita[] = [];
      clienteData.projetos.forEach((projetoData) => {
        const projetoTotal = projetoData.meses.reduce((sum, val) => sum + val, 0);
        projetos.push({
          projetoId: projetoData.projetoId,
          projetoNome: projetoData.projetoNome,
          meses: projetoData.meses,
          totalAno: projetoTotal,
          comissao: projetoData.comissao
        });
      });

      // a comissão logo abaixo do projeto dela
      projetos.sort((a, b) => b.totalAno - a.totalAno);
      const ordenados: ProjetoReceita[] = [];
      for (const pr of projetos.filter(x => !x.comissao)) {
        ordenados.push(pr, ...projetos.filter(x => x.comissao && x.projetoId && x.projetoId === pr.projetoId));
      }
      for (const pr of projetos.filter(x => x.comissao && !ordenados.includes(x))) ordenados.push(pr);
      projetos.splice(0, projetos.length, ...ordenados);

      resultado.push({
        clienteId: clienteData.clienteId,
        clienteKey: clienteData.clienteKey,
        clienteNome: clienteData.clienteNome,
        meses: clienteData.meses,
        totalAno,
        percentual: 0,
        projetos
      });
    });

    resultado.forEach(cliente => {
      cliente.percentual = totalGeral > 0 ? (cliente.totalAno / totalGeral) * 100 : 0;
    });

    resultado.sort((a, b) => b.totalAno - a.totalAno);

    return resultado;
  },

  agruparDespesasPorSubcategoriaMensal(despesas: Despesa[], categorias: Categoria[], year: number, pagoFilter: PagoFilter = 'recebido'): DespesaSubcategoriaMensal[] {
    const despesasAno = selecionarPorFiltro(despesas, year, pagoFilter); // Item 298 (D8)

    const subcategoriasMap = new Map<string, {
      despesaId: string | null;
      despesaNome: string;
      categoriaNome: string;
      fornecedor?: boolean;
      meses: number[];
      itens: Map<string, { itemId: string | null; itemNome: string; meses: number[] }>;
    }>();

    despesasAno.forEach(d => {
      const hierarchy = getCategoryHierarchy(d.categoria_id, categorias);

      let subcategoriaId: string | null;
      let subcategoriaNome: string;
      let categoriaNome: string;
      let itemId: string | null = null;
      let itemNome: string | null = null;

      if (!hierarchy.subcategoria && hierarchy.root?.link_to_supplier && d.fornecedor_id) {
        // Item 305 (o fornecedor único): a categoria vinculada a fornecedor — a Despesa é o fornecedor e o Item, o texto
        categoriaNome = hierarchy.root.name;
        subcategoriaId = `fornecedor:${hierarchy.root.id}:${d.fornecedor_id}`;
        subcategoriaNome = d.fornecedor?.name || 'Fornecedor';
        const texto = textoDoItem(d);
        if (texto) { itemId = `${subcategoriaId}:${texto.toUpperCase()}`; itemNome = texto; }
      } else if (hierarchy.item) {
        categoriaNome = hierarchy.root?.name || 'Sem Categoria';
        subcategoriaId = hierarchy.subcategoria?.id || null;
        subcategoriaNome = hierarchy.subcategoria?.name || 'Sem Subcategoria';
        itemId = hierarchy.item.id;
        itemNome = hierarchy.item.name;
      } else if (hierarchy.subcategoria) {
        categoriaNome = hierarchy.root?.name || 'Sem Categoria';
        subcategoriaId = hierarchy.subcategoria.id;
        subcategoriaNome = hierarchy.subcategoria.name;
      } else if (hierarchy.root) {
        categoriaNome = hierarchy.root.name;
        subcategoriaId = hierarchy.root.id;
        subcategoriaNome = hierarchy.root.name;
      } else {
        categoriaNome = 'Sem Categoria';
        subcategoriaId = 'sem-subcategoria';
        subcategoriaNome = 'Sem Subcategoria';
      }

      // Item 305 (Bloco 49, o modelo confirmado pelo Pedro, 13/11/2026): a Despesa que é um fornecedor do cadastro aparece por
      // fornecedor — as Despesas dele em todas as categorias numa linha só (as categorias juntas), os itens somados pelo nome
      const fornecedorDaDespesa = hierarchy.subcategoria?.supplier_id || null;
      if (fornecedorDaDespesa) {
        subcategoriaId = `fornecedor:${fornecedorDaDespesa}`;
        if (itemNome) itemId = `${subcategoriaId}:${itemNome.trim().toUpperCase()}`;
      }

      const subcategoriaKey = subcategoriaId || 'sem-subcategoria';

      const mes = mesDeReferencia(d);

      if (!subcategoriasMap.has(subcategoriaKey)) {
        subcategoriasMap.set(subcategoriaKey, {
          despesaId: subcategoriaId,
          despesaNome: subcategoriaNome,
          categoriaNome,
          fornecedor: !!fornecedorDaDespesa,
          meses: Array(12).fill(0),
          itens: new Map()
        });
      }

      const subcategoriaData = subcategoriasMap.get(subcategoriaKey)!;
      if (fornecedorDaDespesa && !subcategoriaData.categoriaNome.split(', ').includes(categoriaNome)) {
        subcategoriaData.categoriaNome = `${subcategoriaData.categoriaNome}, ${categoriaNome}`;
      }
      subcategoriaData.meses[mes] += Number(d.valor);

      if (itemId && itemNome) {
        const itemKey = itemId;
        if (!subcategoriaData.itens.has(itemKey)) {
          subcategoriaData.itens.set(itemKey, {
            itemId,
            itemNome,
            meses: Array(12).fill(0)
          });
        }
        const itemData = subcategoriaData.itens.get(itemKey)!;
        itemData.meses[mes] += Number(d.valor);
      }
    });

    const resultado: DespesaSubcategoriaMensal[] = [];
    let totalGeral = 0;

    subcategoriasMap.forEach((subcategoriaData) => {
      const totalAno = subcategoriaData.meses.reduce((sum, val) => sum + val, 0);
      totalGeral += totalAno;

      const itens: ItemDespesa[] = [];
      subcategoriaData.itens.forEach((itemData) => {
        const itemTotal = itemData.meses.reduce((sum, val) => sum + val, 0);
        itens.push({
          itemId: itemData.itemId,
          itemNome: itemData.itemNome,
          meses: itemData.meses,
          totalAno: itemTotal
        });
      });

      itens.sort((a, b) => b.totalAno - a.totalAno);

      resultado.push({
        despesaId: subcategoriaData.despesaId,
        despesaNome: subcategoriaData.despesaNome,
        categoriaNome: subcategoriaData.categoriaNome,
        fornecedor: subcategoriaData.fornecedor,
        meses: subcategoriaData.meses,
        totalAno,
        percentual: 0,
        itens
      });
    });

    resultado.forEach(subcategoria => {
      subcategoria.percentual = totalGeral > 0 ? (subcategoria.totalAno / totalGeral) * 100 : 0;
    });

    resultado.sort((a, b) => b.totalAno - a.totalAno);

    return resultado;
  },

  agruparDespesasPorProjetoMensal(despesas: Despesa[], categorias: Categoria[], year: number, pagoFilter: PagoFilter = 'recebido'): DespesaProjetoMensal[] {
    const despesasAno = selecionarPorFiltro(despesas, year, pagoFilter); // Item 298 (D8)
    const despesasComProjeto = despesasAno.filter(d => d.projeto_id);

    const projetosMap = new Map<string, {
      projetoId: string | null;
      projetoNome: string;
      clienteNome: string;
      meses: number[];
      despesas: Map<string, {
        despesaId: string | null;
        despesaNome: string;
        categoriaNome: string;
        meses: number[];
        itens: Map<string, { itemId: string | null; itemNome: string; meses: number[] }>;
      }>;
    }>();

    despesasComProjeto.forEach(d => {
      const projetoId = d.projeto_id || null;
      const projetoNome = d.projeto?.title || 'Projeto sem nome';
      const clienteNome = d.projeto?.cliente?.name || d.cliente?.name || 'Sem Cliente';
      const projetoKey = projetoId || 'sem-projeto';

      const hierarchy = getCategoryHierarchy(d.categoria_id, categorias);

      let subcategoriaId: string | null;
      let subcategoriaNome: string;
      let categoriaNome: string;
      let itemId: string | null = null;
      let itemNome: string | null = null;

      if (hierarchy.item) {
        categoriaNome = hierarchy.root?.name || 'Sem Categoria';
        subcategoriaId = hierarchy.subcategoria?.id || null;
        subcategoriaNome = hierarchy.subcategoria?.name || 'Sem Subcategoria';
        itemId = hierarchy.item.id;
        itemNome = hierarchy.item.name;
      } else if (hierarchy.subcategoria) {
        categoriaNome = hierarchy.root?.name || 'Sem Categoria';
        subcategoriaId = hierarchy.subcategoria.id;
        subcategoriaNome = hierarchy.subcategoria.name;
      } else if (hierarchy.root) {
        categoriaNome = hierarchy.root.name;
        subcategoriaId = hierarchy.root.id;
        subcategoriaNome = hierarchy.root.name;
      } else {
        categoriaNome = 'Sem Categoria';
        subcategoriaId = 'sem-subcategoria';
        subcategoriaNome = 'Sem Subcategoria';
      }

      const subcategoriaKey = subcategoriaId || 'sem-subcategoria';

      const mes = mesDeReferencia(d);

      if (!projetosMap.has(projetoKey)) {
        projetosMap.set(projetoKey, {
          projetoId,
          projetoNome,
          clienteNome,
          meses: Array(12).fill(0),
          despesas: new Map()
        });
      }

      const projetoData = projetosMap.get(projetoKey)!;
      projetoData.meses[mes] += Number(d.valor);

      if (!projetoData.despesas.has(subcategoriaKey)) {
        projetoData.despesas.set(subcategoriaKey, {
          despesaId: subcategoriaId,
          despesaNome: subcategoriaNome,
          categoriaNome,
          meses: Array(12).fill(0),
          itens: new Map()
        });
      }

      const despesaData = projetoData.despesas.get(subcategoriaKey)!;
      despesaData.meses[mes] += Number(d.valor);

      if (itemId && itemNome) {
        const itemKey = itemId;
        if (!despesaData.itens.has(itemKey)) {
          despesaData.itens.set(itemKey, {
            itemId,
            itemNome,
            meses: Array(12).fill(0)
          });
        }
        const itemData = despesaData.itens.get(itemKey)!;
        itemData.meses[mes] += Number(d.valor);
      }
    });

    const resultado: DespesaProjetoMensal[] = [];
    let totalGeral = 0;

    projetosMap.forEach((projetoData) => {
      const totalAno = projetoData.meses.reduce((sum, val) => sum + val, 0);
      totalGeral += totalAno;

      const despesasArr: DespesaItemProjeto[] = [];
      projetoData.despesas.forEach((despesaData) => {
        const despesaTotal = despesaData.meses.reduce((sum, val) => sum + val, 0);

        const itensArr: ItemDespesaProjeto[] = [];
        despesaData.itens.forEach((itemData) => {
          const itemTotal = itemData.meses.reduce((sum, val) => sum + val, 0);
          itensArr.push({
            itemId: itemData.itemId,
            itemNome: itemData.itemNome,
            meses: itemData.meses,
            totalAno: itemTotal
          });
        });

        itensArr.sort((a, b) => b.totalAno - a.totalAno);

        despesasArr.push({
          despesaId: despesaData.despesaId,
          despesaNome: despesaData.despesaNome,
          categoriaNome: despesaData.categoriaNome,
          meses: despesaData.meses,
          totalAno: despesaTotal,
          itens: itensArr
        });
      });

      despesasArr.sort((a, b) => b.totalAno - a.totalAno);

      resultado.push({
        projetoId: projetoData.projetoId,
        projetoNome: projetoData.projetoNome,
        clienteNome: projetoData.clienteNome,
        meses: projetoData.meses,
        totalAno,
        percentual: 0,
        despesas: despesasArr
      });
    });

    resultado.forEach(projeto => {
      projeto.percentual = totalGeral > 0 ? (projeto.totalAno / totalGeral) * 100 : 0;
    });

    resultado.sort((a, b) => b.totalAno - a.totalAno);

    return resultado;
  },

  agruparDespesasPorClienteProjetoMensal(despesas: Despesa[], categorias: Categoria[], year: number, pagoFilter: PagoFilter = 'recebido'): DespesaClienteProjetoMensal[] {
    const despesasAno = selecionarPorFiltro(despesas, year, pagoFilter); // Item 298 (D8)
    const despesasComProjeto = despesasAno.filter(d => d.projeto_id || d.projeto_avulso);

    const clientesMap = new Map<string, {
      clienteId: string | null;
      clienteNome: string;
      meses: number[];
      projetos: Map<string, {
        projetoId: string | null;
        projetoNome: string;
        meses: number[];
        despesas: Map<string, {
          despesaId: string | null;
          despesaNome: string;
          categoriaNome: string;
          meses: number[];
          itens: Map<string, { itemId: string | null; itemNome: string; meses: number[] }>;
        }>;
      }>;
    }>();

    despesasComProjeto.forEach(d => {
      const clienteId = d.projeto?.cliente_id || d.projeto?.cliente?.id || d.cliente_id || null;
      const clienteNome = d.projeto?.cliente?.name || d.cliente?.name || 'Sem Cliente';
      const clienteKey = clienteId || 'sem-cliente';

      const projetoId = d.projeto_id || null;
      const projetoAvulso = d.projeto_avulso?.trim() || null;
      const projetoNome = d.projeto?.title || projetoAvulso || 'Projeto sem nome';
      const projetoKey = projetoId || (projetoAvulso ? `avulso:${projetoAvulso.toLowerCase()}` : 'sem-projeto');

      const hierarchy = getCategoryHierarchy(d.categoria_id, categorias);

      let subcategoriaId: string | null;
      let subcategoriaNome: string;
      let categoriaNome: string;
      let itemId: string | null = null;
      let itemNome: string | null = null;

      if (hierarchy.item) {
        categoriaNome = hierarchy.root?.name || 'Sem Categoria';
        subcategoriaId = hierarchy.subcategoria?.id || null;
        subcategoriaNome = hierarchy.subcategoria?.name || 'Sem Subcategoria';
        itemId = hierarchy.item.id;
        itemNome = hierarchy.item.name;
      } else if (hierarchy.subcategoria) {
        categoriaNome = hierarchy.root?.name || 'Sem Categoria';
        subcategoriaId = hierarchy.subcategoria.id;
        subcategoriaNome = hierarchy.subcategoria.name;
      } else if (hierarchy.root) {
        categoriaNome = hierarchy.root.name;
        subcategoriaId = hierarchy.root.id;
        subcategoriaNome = hierarchy.root.name;
      } else {
        categoriaNome = 'Sem Categoria';
        subcategoriaId = 'sem-subcategoria';
        subcategoriaNome = 'Sem Subcategoria';
      }

      const subcategoriaKey = subcategoriaId || 'sem-subcategoria';

      const mes = mesDeReferencia(d);

      if (!clientesMap.has(clienteKey)) {
        clientesMap.set(clienteKey, {
          clienteId,
          clienteNome,
          meses: Array(12).fill(0),
          projetos: new Map()
        });
      }

      const clienteData = clientesMap.get(clienteKey)!;
      clienteData.meses[mes] += Number(d.valor);

      if (!clienteData.projetos.has(projetoKey)) {
        clienteData.projetos.set(projetoKey, {
          projetoId,
          projetoNome,
          meses: Array(12).fill(0),
          despesas: new Map()
        });
      }

      const projetoData = clienteData.projetos.get(projetoKey)!;
      projetoData.meses[mes] += Number(d.valor);

      if (!projetoData.despesas.has(subcategoriaKey)) {
        projetoData.despesas.set(subcategoriaKey, {
          despesaId: subcategoriaId,
          despesaNome: subcategoriaNome,
          categoriaNome,
          meses: Array(12).fill(0),
          itens: new Map()
        });
      }

      const despesaData = projetoData.despesas.get(subcategoriaKey)!;
      despesaData.meses[mes] += Number(d.valor);

      if (itemId && itemNome) {
        const itemKey = itemId;
        if (!despesaData.itens.has(itemKey)) {
          despesaData.itens.set(itemKey, {
            itemId,
            itemNome,
            meses: Array(12).fill(0)
          });
        }
        const itemData = despesaData.itens.get(itemKey)!;
        itemData.meses[mes] += Number(d.valor);
      }
    });

    const resultado: DespesaClienteProjetoMensal[] = [];
    let totalGeral = 0;

    clientesMap.forEach((clienteData) => {
      const totalAno = clienteData.meses.reduce((sum, val) => sum + val, 0);
      totalGeral += totalAno;

      const projetos: ProjetoAninhado[] = [];
      clienteData.projetos.forEach((projetoData) => {
        const projetoTotal = projetoData.meses.reduce((sum, val) => sum + val, 0);

        const despesasArr: DespesaItemProjeto[] = [];
        projetoData.despesas.forEach((despesaData) => {
          const despesaTotal = despesaData.meses.reduce((sum, val) => sum + val, 0);

          const itensArr: ItemDespesaProjeto[] = [];
          despesaData.itens.forEach((itemData) => {
            const itemTotal = itemData.meses.reduce((sum, val) => sum + val, 0);
            itensArr.push({
              itemId: itemData.itemId,
              itemNome: itemData.itemNome,
              meses: itemData.meses,
              totalAno: itemTotal
            });
          });

          itensArr.sort((a, b) => b.totalAno - a.totalAno);

          despesasArr.push({
            despesaId: despesaData.despesaId,
            despesaNome: despesaData.despesaNome,
            categoriaNome: despesaData.categoriaNome,
            meses: despesaData.meses,
            totalAno: despesaTotal,
            itens: itensArr
          });
        });

        despesasArr.sort((a, b) => b.totalAno - a.totalAno);

        projetos.push({
          projetoId: projetoData.projetoId,
          projetoNome: projetoData.projetoNome,
          meses: projetoData.meses,
          totalAno: projetoTotal,
          despesas: despesasArr
        });
      });

      projetos.sort((a, b) => b.totalAno - a.totalAno);

      resultado.push({
        clienteId: clienteData.clienteId,
        clienteNome: clienteData.clienteNome,
        meses: clienteData.meses,
        totalAno,
        percentual: 0,
        projetos
      });
    });

    resultado.forEach(cliente => {
      cliente.percentual = totalGeral > 0 ? (cliente.totalAno / totalGeral) * 100 : 0;
    });

    resultado.sort((a, b) => b.totalAno - a.totalAno);

    return resultado;
  },

  obterDespesasDetalhadas(despesas: Despesa[], year: number, limit: number = 20): DespesaItem[] {
    const despesasAno = filterByYear(despesas, year);

    return despesasAno
      .map(d => ({
        item: lancamentoDescricao(d as any) || d.descricao || '', // Item 271.8 (BUG-26)
        categoria: d.categoria?.name || 'Sem categoria',
        valor: Number(d.valor),
        data: d.data_transacao,
        notaFiscal: '',
        pago: d.pago
      }))
      .sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime())
      .slice(0, limit);
  },

  calcularOrcamentoPorCategoriaMes(
    orcamentos: (OrcamentoReceita | OrcamentoDespesa)[],
    realizados: (Receita | Despesa)[],
    categorias: Categoria[],
    year: number,
    mes: number
  ): OrcamentoCategoriaMes[] {
    const orcamentosAtivos = orcamentos.filter(orc => orc.ativo !== false);

    const orcamentosDoMes = orcamentosAtivos.filter(orc => {
      if (orc.recorrente) {
        if (orc.data_inicio) {
          const [inicioAno, inicioMes] = orc.data_inicio.split('-').map(Number);
          if (year < inicioAno || (year === inicioAno && mes < inicioMes)) {
            return false;
          }
        }
        return true;
      }
      return orc.ano === year && orc.mes === mes;
    });

    const realizadosMes = filterByYearAndMonth(realizados, year, mes);

    const categoriasComOrcamento = new Map<string, { orcado: number; realizado: number }>();

    orcamentosDoMes.forEach(orc => {
      const atual = categoriasComOrcamento.get(orc.categoria_id) || { orcado: 0, realizado: 0 };
      atual.orcado += Number(orc.valor_previsto) || 0;
      categoriasComOrcamento.set(orc.categoria_id, atual);
    });

    realizadosMes.forEach(item => {
      if (categoriasComOrcamento.has(item.categoria_id)) {
        const atual = categoriasComOrcamento.get(item.categoria_id)!;
        atual.realizado += Number(item.valor) || 0;
        categoriasComOrcamento.set(item.categoria_id, atual);
      }
    });

    const resultado: OrcamentoCategoriaMes[] = [];

    categoriasComOrcamento.forEach((valores, categoriaId) => {
      const categoria = categorias.find(c => c.id === categoriaId);
      const categoriaNome = categoria?.name || 'Sem Categoria';
      const diferenca = valores.realizado - valores.orcado;
      const percentual = valores.orcado > 0 ? (valores.realizado / valores.orcado) * 100 : 0;

      resultado.push({
        categoriaId,
        categoriaNome: categoriaNome,
        categoriaCor: categoria?.cor || '#6B7280',
        orcado: valores.orcado,
        realizado: valores.realizado,
        diferenca,
        percentual
      });
    });

    return resultado.sort((a, b) => b.orcado - a.orcado);
  },

  /**
   * Item 298 (D5, R5-23): Orçamento Geral mês a mês. Meta = a do mês (geral ou soma por categoria); sem meta, o
   * Programado (previstos do mês, pelo vencimento). Realizado = só os PAGOS, pela data do pagamento. Com uma categoria
   * escolhida, o filtro é pela categoria RAIZ do lançamento (antes comparava com o id exato e zerava as subcategorias);
   * se o mês só tem meta geral, a meta mostrada é a geral, marcada como "não dividida por categoria".
   */
  calcularMetaVsRealizadoPorMes(
    metas: MetaFinanceira[],
    lancamentos: Lancamento[],
    year: number,
    categoriaId: string | null | undefined,
    categorias: Categoria[]
  ): OrcamentoMes[] {
    const daCategoria = (l: Lancamento) => !categoriaId || getRootCategory(l.categoria_id, categorias)?.id === categoriaId;
    const resultado: OrcamentoMes[] = [];

    for (let mes = 1; mes <= 12; mes++) {
      const metaDoMes = metas.find(m => m.mes === mes && m.ano === year);

      let metaValor = 0;
      let metaGeralNaoDividida = false;
      if (metaDoMes) {
        if (categoriaId && metaDoMes.tipo_meta === 'por_categoria') {
          const metaCategoria = metaDoMes.metas_categorias?.find(mc => mc.categoria_id === categoriaId);
          metaValor = Number(metaCategoria?.valor_meta) || 0;
        } else if (metaDoMes.tipo_meta === 'geral') {
          metaValor = Number(metaDoMes.valor_meta_geral) || 0;
          metaGeralNaoDividida = !!categoriaId;
        } else if (metaDoMes.metas_categorias && metaDoMes.metas_categorias.length > 0) {
          metaValor = metaDoMes.metas_categorias.reduce((sum, mc) => sum + (Number(mc.valor_meta) || 0), 0);
        }
      }

      // Item 298 (ajuste 5): sem meta no mês não há meta nenhuma — o programado nunca faz as vezes dela

      // R5-21: com meta por categoria (e sem filtro), o realizado só conta as categorias raiz que têm meta — a mesma
      // regra da página Orçamento (utils/metaDoMes.ts)
      const raizesComMeta = !categoriaId && metaDoMes?.tipo_meta === 'por_categoria'
        ? new Set((metaDoMes.metas_categorias || []).map(mc => mc.categoria_id))
        : null;
      const realizadoPago = lancamentos
        .filter(l => pagoNoMesDeCaixa(l, year, mes) && daCategoria(l))
        .filter(l => !raizesComMeta || raizesComMeta.has(getRootCategory(l.categoria_id, categorias)?.id || ''))
        .reduce((sum, l) => sum + Number(l.valor), 0);

      const diferenca = realizadoPago - metaValor;
      const percentual = metaValor > 0 ? (realizadoPago / metaValor) * 100 : 0;

      resultado.push({
        mes: MESES_NOMES[mes - 1],
        mesAbrev: MESES_ABREV[mes - 1],
        mesNum: mes,
        orcado: metaValor,
        realizado: realizadoPago,
        diferenca,
        percentual,
        temMeta: !!metaDoMes,
        metaGeralNaoDividida
      });
    }

    return resultado;
  },

  // Investigação 8, Etapa 4 — "Receita por Projeto": honorários (categorias SEM
  // exclude_from_project_health) separados das categorias excluídas, uma coluna
  // por categoria excluída usada em QUALQUER projeto. year === null → "Todo o
  // Projeto" (soma todos os anos, ignora o filtro de período).
  agruparReceitasPorProjetoMensal(
    receitas: Receita[],
    categorias: Categoria[],
    year: number | null,
    pagoFilter: PagoFilter = 'recebido'
  ): ReceitaProjetoMensal[] {
    const receitasAno = selecionarPorFiltro(receitas, year, pagoFilter); // Item 298 (D8): pagos pela data do pagamento

    const projetosMap = new Map<string, {
      projetoId: string | null;
      projetoNome: string;
      clienteNome: string;
      isSemProjeto: boolean;
      isComissoesSemProjeto: boolean;
      honorariosMeses: number[];
      categoriasExcluidas: Map<string, { categoriaId: string; categoriaNome: string; meses: number[] }>;
    }>();

    receitasAno.forEach(r => {
      const projetoId = r.projeto_id || null;
      const projetoAvulso = r.projeto_avulso?.trim() || null;
      const root = getRootCategory(r.categoria_id, categorias);
      const isExcluded = !!root?.exclude_from_project_health;
      // Item 298 (ajuste 13): a comissão sem projeto vai para a linha "Comissões sem projeto"; com projeto fica no projeto
      const comissoesSemProjeto = isExcluded && !projetoId && !projetoAvulso;
      const isSemProjeto = !projetoId && !projetoAvulso && !comissoesSemProjeto;
      const projetoNome = comissoesSemProjeto ? 'Comissões sem projeto' : (r.projeto?.nome_project || r.projeto?.title || projetoAvulso || 'Sem Projeto');
      const projetoKey = comissoesSemProjeto ? 'comissoes-sem-projeto' : (projetoId || (projetoAvulso ? `avulso:${projetoAvulso.toLowerCase()}` : 'sem-projeto'));
      const clienteNome = comissoesSemProjeto ? '-' : (r.projeto?.cliente?.name || r.cliente?.name || r.cliente_avulso || (isSemProjeto ? '-' : 'Sem Cliente'));

      const mes = mesDeReferencia(r);

      if (!projetosMap.has(projetoKey)) {
        projetosMap.set(projetoKey, {
          projetoId, projetoNome, clienteNome, isSemProjeto, isComissoesSemProjeto: comissoesSemProjeto,
          honorariosMeses: Array(12).fill(0),
          categoriasExcluidas: new Map()
        });
      }
      const projetoData = projetosMap.get(projetoKey)!;

      // Item 305, Bloco 48: a receita do projeto desmarcada ("Entra na saúde do projeto?") numa sub-linha própria
      const foraPeloLancamento = !isExcluded && r.entra_saude_projeto === false && !!(projetoId || projetoAvulso);
      if (isExcluded && root) {
        if (!projetoData.categoriasExcluidas.has(root.id)) {
          projetoData.categoriasExcluidas.set(root.id, { categoriaId: root.id, categoriaNome: root.name, meses: Array(12).fill(0) });
        }
        projetoData.categoriasExcluidas.get(root.id)!.meses[mes] += Number(r.valor);
      } else if (foraPeloLancamento) {
        if (!projetoData.categoriasExcluidas.has(FORA_DA_SAUDE)) {
          projetoData.categoriasExcluidas.set(FORA_DA_SAUDE, { categoriaId: FORA_DA_SAUDE, categoriaNome: 'Fora da saúde do projeto', meses: Array(12).fill(0) });
        }
        projetoData.categoriasExcluidas.get(FORA_DA_SAUDE)!.meses[mes] += Number(r.valor);
      } else {
        projetoData.honorariosMeses[mes] += Number(r.valor);
      }
    });

    const resultado: ReceitaProjetoMensal[] = [];
    let totalGeral = 0;

    projetosMap.forEach(projetoData => {
      const honorariosTotal = projetoData.honorariosMeses.reduce((s, v) => s + v, 0);
      const categoriasExcluidasArr: CategoriaExcluidaProjeto[] = [];
      let excluidasTotal = 0;
      projetoData.categoriasExcluidas.forEach(cat => {
        const totalAno = cat.meses.reduce((s, v) => s + v, 0);
        excluidasTotal += totalAno;
        categoriasExcluidasArr.push({ ...cat, totalAno });
      });
      categoriasExcluidasArr.sort((a, b) => b.totalAno - a.totalAno);

      const totalProjetoGeral = honorariosTotal + excluidasTotal;
      totalGeral += totalProjetoGeral;

      resultado.push({
        projetoId: projetoData.projetoId,
        projetoNome: projetoData.projetoNome,
        clienteNome: projetoData.clienteNome,
        isSemProjeto: projetoData.isSemProjeto,
        isComissoesSemProjeto: projetoData.isComissoesSemProjeto,
        honorarios: { meses: projetoData.honorariosMeses, totalAno: honorariosTotal },
        categoriasExcluidas: categoriasExcluidasArr,
        totalGeral: totalProjetoGeral,
        percentual: 0
      });
    });

    resultado.forEach(p => { p.percentual = totalGeral > 0 ? (p.totalGeral / totalGeral) * 100 : 0; });
    // "Comissões sem projeto" e "Sem Projeto" sempre por último, mesmo com valor alto — não competem com a listagem
    // "de verdade" de projetos.
    const ordem = (p: ReceitaProjetoMensal) => (p.isSemProjeto ? 2 : p.isComissoesSemProjeto ? 1 : 0);
    resultado.sort((a, b) => ordem(a) - ordem(b) || b.totalGeral - a.totalGeral);
    return resultado;
  },

  // Investigação 8, Etapa 4 — "Receita por Fornecedor": só receitas com
  // fornecedor_id preenchido (por definição, só existe em categorias
  // link_to_supplier), agrupadas por fornecedor com os projetos aninhados.
  // Item 278.5: year = null soma todos os anos ("Todo o Projeto"), como em agruparReceitasPorProjetoMensal
  // Item 298 (D7): a mesma conta serve ao "Despesa por Fornecedor" (lancamentos.fornecedor_id nas despesas)
  agruparReceitasPorFornecedorMensal(
    receitas: (Receita | Despesa)[],
    year: number | null,
    pagoFilter: PagoFilter = 'recebido'
  ): ReceitaFornecedorMensal[] {
    const receitasAno = selecionarPorFiltro(receitas, year, pagoFilter).filter(r => r.fornecedor_id); // Item 298 (D8)

    const fornecedoresMap = new Map<string, {
      fornecedorId: string;
      fornecedorNome: string;
      meses: number[];
      projetos: Map<string, { projetoId: string | null; projetoNome: string; meses: number[] }>;
    }>();

    receitasAno.forEach(r => {
      const fornecedorId = r.fornecedor_id!;
      const fornecedorNome = r.fornecedor?.name || 'Fornecedor';
      const projetoId = r.projeto_id || null;
      const projetoAvulso = r.projeto_avulso?.trim() || null;
      const projetoNome = r.projeto?.nome_project || r.projeto?.title || projetoAvulso || 'Sem Projeto';
      const projetoKey = projetoId || (projetoAvulso ? `avulso:${projetoAvulso.toLowerCase()}` : 'sem-projeto');

      const mes = mesDeReferencia(r);

      if (!fornecedoresMap.has(fornecedorId)) {
        fornecedoresMap.set(fornecedorId, { fornecedorId, fornecedorNome, meses: Array(12).fill(0), projetos: new Map() });
      }
      const fd = fornecedoresMap.get(fornecedorId)!;
      fd.meses[mes] += Number(r.valor);

      if (!fd.projetos.has(projetoKey)) {
        fd.projetos.set(projetoKey, { projetoId, projetoNome, meses: Array(12).fill(0) });
      }
      fd.projetos.get(projetoKey)!.meses[mes] += Number(r.valor);
    });

    const resultado: ReceitaFornecedorMensal[] = [];
    let totalGeral = 0;
    fornecedoresMap.forEach(fd => {
      const totalAno = fd.meses.reduce((s, v) => s + v, 0);
      totalGeral += totalAno;
      const projetos: ProjetoFornecedor[] = [];
      fd.projetos.forEach(p => projetos.push({ ...p, totalAno: p.meses.reduce((s, v) => s + v, 0) }));
      projetos.sort((a, b) => b.totalAno - a.totalAno);
      resultado.push({ fornecedorId: fd.fornecedorId, fornecedorNome: fd.fornecedorNome, meses: fd.meses, totalAno, percentual: 0, projetos });
    });
    resultado.forEach(f => { f.percentual = totalGeral > 0 ? (f.totalAno / totalGeral) * 100 : 0; });
    resultado.sort((a, b) => b.totalAno - a.totalAno);
    return resultado;
  }
};

export default reportService;