import { api } from '../lib/apiClient.ts';
import { lancamentoDescricao } from '../utils/lancamentoLabel.ts';
import { localISODate } from '../utils/dateOnly.ts';
import { lancamentoService } from './lancamentoService.ts';
import { chaveMes, dataDeCaixa, dataDeVencimento, pagoNoMesDeCaixa, primeiroDiaDoMes, ultimoDiaDoMes } from '../utils/dataDeCaixa.ts';
import { resolveDreGroup } from '../utils/dreGroups.ts';
import { categoryService, type Categoria } from './categoryService.ts';

// Item 298 (D1, D2 e o ajuste do Painel):
// • O que JÁ ACONTECEU (Receitas/Despesas do Mês, comparativo, gráfico de 6 meses, Top Despesas, Saldo Atual) são só os
//   pagos, pela data do pagamento (sem ela, o vencimento). O Saldo Atual vai do saldo inicial (o dinheiro no banco na
//   data de início) até HOJE — nada pago antes da data de início e nada com data futura.
// • O que VAI ACONTECER (A Receber/A Pagar do mês, Contas a Pagar/Receber, Projeção) são só os pendentes, pelo vencimento.
// • O grupo "Fora da DRE" (aportes, retiradas, empréstimos, transferências) não entra em Receitas/Despesas do Mês, no
//   comparativo, no gráfico nem no Top Despesas — aparece numa linha à parte; o Saldo Atual e a Projeção contam tudo.
// • Um erro de leitura é erro (a tela mostra a faixa), nunca zero. Modo API: a lista vem inteira do servidor (sem o corte
//   de 1.000), com os filtros de caixa (cash_from/cash_to) e de vencimento (due_from/due_to) aplicados lá.

// ============================================================================
// INTERFACES
// ============================================================================

export interface ResumoFinanceiro {
  totalReceitas: number;
  totalDespesas: number;
  saldo: number;
  comparativoMesAnterior: {
    receitas: number;
    despesas: number;
  };
  /** Item 298: o grupo Fora da DRE pago no mês, com sinal (entradas − saídas); 0 = nada */
  foraDreMes: number;
  /** a data de início do controle (saldo inicial = o dinheiro no banco nela) */
  dataInicio: string | null;
}

export interface PendenciasResumo {
  aReceber: number;
  aPagar: number;
  qtdAReceber: number;
  qtdAPagar: number;
}

export interface ProjecaoFluxoCaixa {
  data: string;
  saldoProjetado: number;
  entradas: number;
  saidas: number;
}

export interface TopDespesaItem {
  id: string;
  descricao: string;
  categoria_nome: string;
  valor: number;
  data_transacao: string;
}

export interface GraficoMensal {
  mes: string;
  receitas: number;
  despesas: number;
}

export interface CategoriaAgrupada {
  categoria_id: string;
  categoria_nome: string;
  total: number;
  quantidade: number;
}

export interface AlertasEstruturados {
  despesas: CategoriaAgrupada[];
  receitas: CategoriaAgrupada[];
  totalDespesas: number;
  totalReceitas: number;
  qtdDespesas: number;
  qtdReceitas: number;
}

interface LancamentoLido {
  id: string;
  tipo: 'receita' | 'despesa';
  valor: number | string;
  data_transacao: string;
  data_pagamento: string | null;
  pago: boolean;
  categoria_id: string | null;
  descricao: string;
  observacao?: string | null;
  categoria: { id: string; name: string; parent_id: string | null; dre_group: string | null } | null;
}

interface ConfiguracaoLida {
  saldo_inicial: number | null;
  data_inicio: string | null;
}

/** Lê os lançamentos do escritório com os filtros da API (owner/admin); erro de leitura é erro. */
const fetchLancamentos = async (filtros: Record<string, string | undefined>): Promise<LancamentoLido[]> => {
  const res = await api.get<LancamentoLido[]>('/api/v1/finance/transactions', filtros);
  if (!res.success) throw new Error(res.error || 'Não foi possível ler os lançamentos.');
  return res.data || [];
};

/** Pagos com a DATA DE CAIXA (pagamento; sem ela, o vencimento) entre `de` e `ate`, inclusive. */
const fetchPagosPorCaixa = (de: string, ate: string) =>
  fetchLancamentos({ status: 'pago', cash_from: de, cash_to: ate });

/** Pendentes com o VENCIMENTO entre `de` (opcional) e `ate`, inclusive. */
const fetchPendentesPorVencimento = (de: string | null, ate: string) =>
  fetchLancamentos({ status: 'pendente', due_from: de || undefined, due_to: ate });

const fetchConfiguracao = async (): Promise<ConfiguracaoLida | null> => {
  const res = await api.get<ConfiguracaoLida | null>('/api/v1/finance/config');
  if (!res.success) throw new Error(res.error || 'Não foi possível ler a configuração do Financeiro.');
  return res.data || null;
};

const fetchCategorias = async (): Promise<Categoria[]> => {
  const res = await categoryService.getCategories();
  if (!res.success) throw new Error(res.error || 'Não foi possível ler as categorias.');
  return res.data || [];
};

const valorDe = (l: { valor: number | string }) => parseFloat(String(l.valor)) || 0;

const somarPorTipo = (lista: LancamentoLido[]) =>
  lista.reduce(
    (acc, l) => {
      const valor = valorDe(l);
      if (l.tipo === 'receita') acc.receitas += valor;
      else if (l.tipo === 'despesa') acc.despesas += valor;
      return acc;
    },
    { receitas: 0, despesas: 0 }
  );

/** Saldo Atual: saldo inicial + o que passou pelo caixa da data de início até hoje (Item 298, D1). */
const calcularSaldoAtual = async (configuracao: ConfiguracaoLida | null): Promise<number> => {
  const saldoInicial = Number(configuracao?.saldo_inicial) || 0;
  const passou = await lancamentoService.getSaldoPagoPorCaixa(localISODate(), configuracao?.data_inicio || null);
  if (!passou.success || !passou.data) throw new Error(passou.error || 'Não foi possível ler o caixa.');
  return saldoInicial + passou.data.receitas - passou.data.despesas;
};

// ============================================================================
// SERVICES
// ============================================================================

export const getResumoFinanceiro = async (): Promise<ResumoFinanceiro> => {
  const hoje = new Date();
  const mesAtual = hoje.getMonth() + 1;
  const anoAtual = hoje.getFullYear();
  const mesPassado = mesAtual === 1 ? 12 : mesAtual - 1;
  const anoPassado = mesAtual === 1 ? anoAtual - 1 : anoAtual;

  const [configuracao, categorias, pagos] = await Promise.all([
    fetchConfiguracao(),
    fetchCategorias(),
    fetchPagosPorCaixa(primeiroDiaDoMes(anoPassado, mesPassado), ultimoDiaDoMes(anoAtual, mesAtual)),
  ]);
  const saldoAtual = await calcularSaldoAtual(configuracao);

  const comCategoria = pagos.filter(l => l.categoria);
  const foraDre = (l: LancamentoLido) => resolveDreGroup(l.categoria_id, categorias) === 'fora_dre';
  const doMesAtual = comCategoria.filter(l => pagoNoMesDeCaixa(l, anoAtual, mesAtual));
  const doMesPassado = comCategoria.filter(l => pagoNoMesDeCaixa(l, anoPassado, mesPassado));

  const totaisMesAtual = somarPorTipo(doMesAtual.filter(l => !foraDre(l)));
  const totaisMesPassado = somarPorTipo(doMesPassado.filter(l => !foraDre(l)));
  const foraDreTotais = somarPorTipo(doMesAtual.filter(foraDre));

  return {
    totalReceitas: totaisMesAtual.receitas,
    totalDespesas: totaisMesAtual.despesas,
    saldo: saldoAtual,
    comparativoMesAnterior: {
      receitas: totaisMesPassado.receitas,
      despesas: totaisMesPassado.despesas
    },
    foraDreMes: foraDreTotais.receitas - foraDreTotais.despesas,
    dataInicio: configuracao?.data_inicio || null,
  };
};

export const getGraficoReceitasDespesas = async (meses: number = 6): Promise<GraficoMensal[]> => {
  const hoje = new Date();
  const primeiro = new Date(hoje.getFullYear(), hoje.getMonth() - (meses - 1), 1);
  const [categorias, pagos] = await Promise.all([
    fetchCategorias(),
    fetchPagosPorCaixa(primeiroDiaDoMes(primeiro.getFullYear(), primeiro.getMonth() + 1), ultimoDiaDoMes(hoje.getFullYear(), hoje.getMonth() + 1)),
  ]);
  const uteis = pagos.filter(l => l.categoria && resolveDreGroup(l.categoria_id, categorias) !== 'fora_dre');

  const resultado: GraficoMensal[] = [];
  for (let i = meses - 1; i >= 0; i--) {
    const data = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
    const mes = data.getMonth() + 1;
    const ano = data.getFullYear();
    const totais = somarPorTipo(uteis.filter(l => pagoNoMesDeCaixa(l, ano, mes)));
    resultado.push({
      mes: data.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }),
      receitas: totais.receitas,
      despesas: totais.despesas
    });
  }

  return resultado;
};

export const getPendenciasResumo = async (): Promise<PendenciasResumo> => {
  const hoje = new Date();
  const mesAtual = hoje.getMonth() + 1;
  const anoAtual = hoje.getFullYear();

  const pendentes = (await fetchPendentesPorVencimento(primeiroDiaDoMes(anoAtual, mesAtual), ultimoDiaDoMes(anoAtual, mesAtual)))
    .filter(l => l.categoria);

  const receitas = pendentes.filter(l => l.tipo === 'receita');
  const despesas = pendentes.filter(l => l.tipo === 'despesa');

  return {
    aReceber: receitas.reduce((sum, l) => sum + valorDe(l), 0),
    aPagar: despesas.reduce((sum, l) => sum + valorDe(l), 0),
    qtdAReceber: receitas.length,
    qtdAPagar: despesas.length
  };
};

export const getProjecaoFluxoCaixa = async (dias: number = 30): Promise<{
  projecao: ProjecaoFluxoCaixa[];
  saldoAtual: number;
  saldoMinimo: number;
  dataSaldoMinimo: string;
  /** Item 298 (ajuste 6, corrige a resposta 9): projeção prudente — o que já venceu A PAGAR entra hoje (vai sair);
   *  o que já venceu A RECEBER não entra na linha (não dá para contar com ele) e fica só no aviso "fora da projeção" */
  vencidos: { entradas: number; saidas: number };
}> => {
  const hoje = new Date();
  const hojeStr = localISODate(hoje); // Item 283.3: o dia local (depois das 21h o UTC já é amanhã)
  const dataFim = new Date(hoje);
  dataFim.setDate(hoje.getDate() + dias);
  const dataFimStr = localISODate(dataFim);

  const configuracao = await fetchConfiguracao();
  const saldoAtual = await calcularSaldoAtual(configuracao);

  // pendentes até o fim da janela — inclusive os já vencidos (a pagar entra no dia de hoje; a receber fica fora da linha)
  const pendentes = (await fetchPendentesPorVencimento(null, dataFimStr)).filter(l => l.categoria);

  const projecao: ProjecaoFluxoCaixa[] = [];
  let saldoProjetado = saldoAtual;
  let saldoMinimo = saldoAtual;
  let dataSaldoMinimo = hojeStr;
  const vencidos = { entradas: 0, saidas: 0 };

  for (let i = 0; i <= dias; i++) {
    const data = new Date(hoje);
    data.setDate(hoje.getDate() + i);
    const dataStr = localISODate(data);

    // Item 298 (ajuste 6): hoje leva as despesas já vencidas (vão sair); a receita vencida NÃO entra na linha
    const lancamentosDia = pendentes.filter(l => {
      const venc = dataDeVencimento(l);
      return i === 0 ? (venc === dataStr || (venc < dataStr && l.tipo === 'despesa')) : venc === dataStr;
    });

    const entradas = lancamentosDia.filter(l => l.tipo === 'receita').reduce((sum, l) => sum + valorDe(l), 0);
    const saidas = lancamentosDia.filter(l => l.tipo === 'despesa').reduce((sum, l) => sum + valorDe(l), 0);
    if (i === 0) {
      vencidos.entradas = pendentes.filter(l => l.tipo === 'receita' && dataDeVencimento(l) < dataStr).reduce((sum, l) => sum + valorDe(l), 0);
      vencidos.saidas = lancamentosDia.filter(l => l.tipo === 'despesa' && dataDeVencimento(l) < dataStr).reduce((sum, l) => sum + valorDe(l), 0);
    }

    saldoProjetado = saldoProjetado + entradas - saidas;

    if (saldoProjetado < saldoMinimo) {
      saldoMinimo = saldoProjetado;
      dataSaldoMinimo = dataStr;
    }

    if (i % 5 === 0 || i === dias || entradas > 0 || saidas > 0) {
      projecao.push({
        data: data.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }),
        saldoProjetado,
        entradas,
        saidas
      });
    }
  }

  return { projecao, saldoAtual, saldoMinimo, dataSaldoMinimo, vencidos };
};

export const getTopCategoriasDespesa = async (limit: number = 5): Promise<TopDespesaItem[]> => {
  const hoje = new Date();
  const mesAtual = hoje.getMonth() + 1;
  const anoAtual = hoje.getFullYear();

  const [categorias, pagos] = await Promise.all([
    fetchCategorias(),
    fetchPagosPorCaixa(primeiroDiaDoMes(anoAtual, mesAtual), ultimoDiaDoMes(anoAtual, mesAtual)),
  ]);

  return pagos
    .filter(l => l.tipo === 'despesa' && l.categoria && resolveDreGroup(l.categoria_id, categorias) !== 'fora_dre')
    .filter(l => dataDeCaixa(l).startsWith(chaveMes(anoAtual, mesAtual)))
    .map(l => ({
      id: l.id,
      descricao: lancamentoDescricao(l) || l.descricao, // Item 271.8 (BUG-26)
      categoria_nome: l.categoria?.name || 'Sem categoria',
      valor: valorDe(l),
      data_transacao: l.data_transacao
    }))
    .sort((a, b) => b.valor - a.valor)
    .slice(0, limit);
};

interface CategoriaDB {
  id: string;
  name: string;
  parent_id: string | null;
}

const findRootCategory = (categoriaId: string, categorias: CategoriaDB[]): CategoriaDB | undefined => {
  const categoria = categorias.find(c => c.id === categoriaId);
  if (!categoria) return undefined;
  if (!categoria.parent_id) return categoria;
  return findRootCategory(categoria.parent_id, categorias);
};

export const getAlertasEstruturados = async (): Promise<AlertasEstruturados> => {
  const hoje = new Date();
  const seteDiasDepois = new Date(hoje);
  seteDiasDepois.setDate(hoje.getDate() + 7);

  const [lancamentosPendentes, todasCategorias] = await Promise.all([
    fetchPendentesPorVencimento(null, localISODate(seteDiasDepois)),
    fetchCategorias(),
  ]);

  const categorias: CategoriaDB[] = todasCategorias as unknown as CategoriaDB[];
  const despesasMap = new Map<string, CategoriaAgrupada>();
  const receitasMap = new Map<string, CategoriaAgrupada>();

  lancamentosPendentes.forEach(l => {
    if (!l.categoria || !l.categoria_id) return;

    const rootCategory = findRootCategory(l.categoria_id, categorias);
    if (!rootCategory) return;

    const map = l.tipo === 'despesa' ? despesasMap : receitasMap;
    const rootId = rootCategory.id;

    if (!map.has(rootId)) {
      map.set(rootId, {
        categoria_id: rootId,
        categoria_nome: rootCategory.name,
        total: 0,
        quantidade: 0
      });
    }

    const categoria = map.get(rootId)!;
    categoria.total += valorDe(l);
    categoria.quantidade += 1;
  });

  const sortByTotal = (a: CategoriaAgrupada, b: CategoriaAgrupada) => b.total - a.total;

  const despesas = Array.from(despesasMap.values()).sort(sortByTotal);
  const receitas = Array.from(receitasMap.values()).sort(sortByTotal);

  const totalDespesas = despesas.reduce((sum, cat) => sum + cat.total, 0);
  const totalReceitas = receitas.reduce((sum, cat) => sum + cat.total, 0);
  const qtdDespesas = despesas.reduce((sum, cat) => sum + cat.quantidade, 0);
  const qtdReceitas = receitas.reduce((sum, cat) => sum + cat.quantidade, 0);

  return {
    despesas,
    receitas,
    totalDespesas,
    totalReceitas,
    qtdDespesas,
    qtdReceitas
  };
};
