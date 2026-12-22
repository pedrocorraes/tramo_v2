import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback, useMemo, useRef } from 'react';
import { joinWithE } from '../utils/plural.ts';
import { useAuth } from './AuthContext';
import { lancamentoService, Lancamento, CreateLancamentoParams, UpdateLancamentoParams } from '../services/lancamentoService';
import { orcamentoService, Orcamento } from '../services/orcamentoService';
import { categoryService, Categoria } from '../services/categoryService';
import { metasService, MetaFinanceira } from '../services/metasService';
import { pagoNoMesDeCaixa, vencimentoNoMes } from '../utils/dataDeCaixa.ts';
import { calcularMetaDoMes, type MetaDoMes } from '../utils/metaDoMes.ts';
import { resolveDreGroup } from '../utils/dreGroups.ts';

interface LancamentoStats {
  /** recebido/pago no mês pela data do pagamento, SEM as categorias "Fora da DRE" (a mesma conta do Painel) */
  totalRecebido: number;
  totalAReceber: number;
  total: number;
  /** Item 298 (ajuste 1): o recebido/pago no mês em categoria "Fora da DRE" (aportes, retiradas, empréstimos) — fica fora
   *  do cartão, numa nota "+ R$ X fora da DRE" */
  foraDre: number;
}

interface FinanceContextType {
  /** A lista do mês: o extrato pelo vencimento (Item 298, D1) */
  lancamentos: Lancamento[];
  receitas: Lancamento[];
  despesas: Lancamento[];
  /** Item 298 (D1): os pagos com a data do pagamento no mês — o que já aconteceu (cartões e Realizado) */
  pagosNoMesDeCaixa: Lancamento[];
  orcamentos: Orcamento[];
  orcamentosReceitas: Orcamento[];
  orcamentosDespesas: Orcamento[];
  categoriasReceitas: Categoria[];
  categoriasDespesas: Categoria[];
  /** R3 (ajustes do Ralph, 09/11/2026): a criação das categorias padrão e a primeira leitura terminaram — quem monta um
   *  seletor de categorias (Novo Projeto, Proposta Rápida) espera isto e lê a lista daqui, em vez de ler direto e pegar a
   *  lista pela metade. Fica verdadeiro até a pessoa trocar (sair e entrar com outra conta). */
  categoriasProntas: boolean;
  /** Item 274.11: o que não carregou ("os lançamentos, as categorias"); nulo = tudo ok */
  loadError: string | null;
  /** Item 274.25: as partes que falharam, para a tela juntar com as dela ("a, b e c") */
  loadErrorParts: string[];
  selectedYear: number;
  selectedMonth: number;
  loading: boolean;

  // Item 278.3-c: deferListUpdate grava sem pôr na lista; a tela põe depois, de uma vez, com appendLancamentos
  addLancamento: (lancamento: CreateLancamentoParams, options?: { deferListUpdate?: boolean }) => Promise<{ success: boolean; error?: string; data?: Lancamento }>;
  appendLancamentos: (items: Lancamento[]) => void;
  updateLancamento: (id: string, updates: UpdateLancamentoParams) => Promise<{ success: boolean; error?: string }>;

  setSelectedPeriod: (year: number, month: number) => void;
  refreshData: () => Promise<void>;
  refreshCategorias: () => Promise<void>;

  getReceitaStats: (filtro?: (l: Lancamento) => boolean) => LancamentoStats;
  getDespesaStats: (filtro?: (l: Lancamento) => boolean) => LancamentoStats;
  /** Item 298 (D5): a meta do mês e o realizado, pela conta única de utils/metaDoMes.ts */
  getMetaDoMes: (tipo: 'receita' | 'despesa') => MetaDoMes;
}

const FinanceContext = createContext<FinanceContextType | undefined>(undefined);

export const useFinanceContext = () => {
  const context = useContext(FinanceContext);
  if (context === undefined) {
    throw new Error('useFinanceContext must be used within a FinanceProvider');
  }
  return context;
};

interface FinanceProviderProps {
  children: ReactNode;
}

export const FinanceProvider: React.FC<FinanceProviderProps> = ({ children }) => {
  const { user } = useAuth();

  // Item 298 (D1): a leitura do mês traz o que vence no mês E o que foi pago no mês (vencido em outro). A lista
  // (lancamentos) é o extrato do mês — pelo vencimento; o que veio só pelo pagamento fica em pagosNoMesDeCaixa, para
  // os cartões "Recebidas/Pagas" e o Realizado do orçamento.
  const [lancamentosLidos, setLancamentos] = useState<Lancamento[]>([]);
  const [orcamentos, setOrcamentos] = useState<Orcamento[]>([]);
  const [categoriasReceitas, setCategoriasReceitas] = useState<Categoria[]>([]);
  const [categoriasDespesas, setCategoriasDespesas] = useState<Categoria[]>([]);
  const [metaReceita, setMetaReceita] = useState<MetaFinanceira | null>(null);
  const [metaDespesa, setMetaDespesa] = useState<MetaFinanceira | null>(null);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth() + 1);
  const [loading, setLoading] = useState(false);
  // Item 274.11 / 274.25: o que não carregou, em partes; o texto junta com "e" no último ("os lançamentos e as metas")
  const [loadErrorParts, setLoadErrorParts] = useState<string[]>([]);
  const loadError = loadErrorParts.length > 0 ? joinWithE(loadErrorParts) : null;
  // R3 (ajustes do Ralph, 09/11/2026): a criação das padrão e a primeira leitura terminaram; volta a falso só com outra pessoa
  const [categoriasProntas, setCategoriasProntas] = useState(false);
  const userId = user?.id ?? null;
  useEffect(() => { setCategoriasProntas(false); }, [userId]);

  // 13/11/2026 (achado nos prints da Central): trocar de mês (ou de ano) com a leitura anterior ainda a caminho deixava a resposta
  // antiga chegar depois e ficar na tela — os números de novembro sob o título de julho em Orçamentos e Metas. Cada leitura tem
  // um número; só a mais recente grava o estado.
  const loadSeq = useRef(0);
  const loadAllData = useCallback(async () => {
    if (!user || user.is_guest) {
      setLoading(false);
      return;
    }

    const seq = ++loadSeq.current;
    const atual = () => seq === loadSeq.current;
    setLoading(true);
    try {
      // Item 298 (D6): as categorias padrão nascem no primeiro acesso ao Financeiro (antes só ao abrir Categorias) e a
      // raiz Equipe ganha o grupo na DRE — a chamada é barata (uma leitura de offices) e não grava nada de novo.
      // R3: uma só por aba, em lote e só para owner/admin (categoryService.seedDefaultCategories)
      await categoryService.seedDefaultCategories();
      const [
        lancamentosResult,
        orcamentosResult,
        categoriasReceitasResult,
        categoriasDespesasResult,
        metaReceitaResult,
        metaDespesaResult
      ] = await Promise.all([
        lancamentoService.getLancamentos(selectedYear, selectedMonth),
        orcamentoService.getOrcamentos(selectedYear, selectedMonth),
        categoryService.getCategoriesByType('receita'),
        categoryService.getCategoriesByType('despesa'),
        metasService.getMeta(selectedYear, selectedMonth, 'receita'),
        metasService.getMeta(selectedYear, selectedMonth, 'despesa')
      ]);
      if (!atual()) return;   // chegou depois de outra leitura mais nova: descarta

      if (lancamentosResult.success && lancamentosResult.data) {
        setLancamentos(lancamentosResult.data);
      }

      if (orcamentosResult.success && orcamentosResult.data) {
        setOrcamentos(orcamentosResult.data);
      }

      if (categoriasReceitasResult.success && categoriasReceitasResult.data) {
        setCategoriasReceitas(categoriasReceitasResult.data);
      }

      if (categoriasDespesasResult.success && categoriasDespesasResult.data) {
        setCategoriasDespesas(categoriasDespesasResult.data);
      }

      setMetaReceita(metaReceitaResult.success && metaReceitaResult.data ? metaReceitaResult.data : null);
      setMetaDespesa(metaDespesaResult.success && metaDespesaResult.data ? metaDespesaResult.data : null);

      // Item 274.11: o que falhou (antes a tela ficava vazia e só o console sabia)
      const failed: string[] = [];
      if (!lancamentosResult.success) failed.push('os lançamentos');
      if (!orcamentosResult.success) failed.push('os orçamentos');
      if (!categoriasReceitasResult.success || !categoriasDespesasResult.success) failed.push('as categorias');
      if (!metaReceitaResult.success || !metaDespesaResult.success) failed.push('as metas');
      setLoadErrorParts(failed);
    } catch (error) {
      console.error('Error loading finance data:', error);
      if (atual()) setLoadErrorParts(['os dados do Financeiro']);
    } finally {
      if (atual()) {
        setLoading(false);
        setCategoriasProntas(true); // R3: com ou sem erro, a espera acabou (o erro vai em loadErrorParts)
      }
    }
  }, [user, selectedYear, selectedMonth]);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  const lancamentos = useMemo(
    () => lancamentosLidos.filter(l => vencimentoNoMes(l, selectedYear, selectedMonth) || !pagoNoMesDeCaixa(l, selectedYear, selectedMonth)),
    [lancamentosLidos, selectedYear, selectedMonth],
  );
  const pagosNoMesDeCaixa = useMemo(
    () => lancamentosLidos.filter(l => pagoNoMesDeCaixa(l, selectedYear, selectedMonth)),
    [lancamentosLidos, selectedYear, selectedMonth],
  );
  const receitas = useMemo(() => lancamentos.filter(l => l.tipo === 'receita'), [lancamentos]);
  const despesas = useMemo(() => lancamentos.filter(l => l.tipo === 'despesa'), [lancamentos]);
  const orcamentosReceitas = useMemo(() => orcamentos.filter(o => o.tipo === 'receita'), [orcamentos]);
  const orcamentosDespesas = useMemo(() => orcamentos.filter(o => o.tipo === 'despesa'), [orcamentos]);

  // Não recarrega os dados do banco (loadAllData) — sincroniza o estado local
  // direto com o registro que o próprio INSERT/UPDATE já devolve (com joins de
  // categoria/cliente/projeto resolvidos), só depois de confirmado sucesso.
  // Não é otimismo especulativo: nunca mexe no estado antes da resposta do
  // banco. Elimina o flash de loading residual que sobrava mesmo depois da
  // investigação de 17/09/2026 (que só cortou o double-fetch, não o fetch
  // único que ainda restava por chamador).
  const addLancamento = async (params: CreateLancamentoParams, options: { deferListUpdate?: boolean } = {}) => {
    const result = await lancamentoService.createLancamento(params);
    if (result.success && result.data && !options.deferListUpdate) {
      const novo = result.data;
      setLancamentos(prev => [...prev, novo]);
    }
    return result;
  };

  // Item 278.3-c: os lançamentos gravados com deferListUpdate entram na lista de uma vez (um redesenho só)
  const appendLancamentos = (items: Lancamento[]) => {
    if (items.length === 0) return;
    setLancamentos(prev => [...prev, ...items]);
  };

  const updateLancamento = async (id: string, updates: UpdateLancamentoParams) => {
    const result = await lancamentoService.updateLancamento(id, updates);
    if (result.success && result.data) {
      const atualizado = result.data;
      setLancamentos(prev => prev.map(l => (l.id === atualizado.id ? atualizado : l)));
    }
    return result;
  };

  const setSelectedPeriod = (year: number, month: number) => {
    setSelectedYear(year);
    setSelectedMonth(month);
  };

  const refreshData = async () => {
    await loadAllData();
  };

  // R3: estável (useCallback) — o Novo Projeto e a Proposta Rápida a usam em efeitos
  const refreshCategorias = useCallback(async () => {
    if (!user) return;

    try {
      const [categoriasReceitasResult, categoriasDespesasResult] = await Promise.all([
        categoryService.getCategoriesByType('receita'),
        categoryService.getCategoriesByType('despesa')
      ]);

      if (categoriasReceitasResult.success && categoriasReceitasResult.data) {
        setCategoriasReceitas(categoriasReceitasResult.data);
      }

      if (categoriasDespesasResult.success && categoriasDespesasResult.data) {
        setCategoriasDespesas(categoriasDespesasResult.data);
      }
      // a releitura que deu certo tira "as categorias" do aviso de carga; a que falhou o mantém
      if (categoriasReceitasResult.success && categoriasDespesasResult.success) {
        setLoadErrorParts(prev => prev.filter(p => p !== 'as categorias'));
      }
    } catch (error) {
      console.error('Error refreshing categories:', error);
    }
  }, [user]);

  // Item 298 (D1, resposta 10): "Recebidas/Pagas" = pagos no mês pela DATA DO PAGAMENTO (pode incluir um lançamento de
  // outro mês pago neste); "a Receber/a Pagar" = pendentes com vencimento no mês. O filtro é o do projeto da tela (R5-1).
  // Item 298 (ajuste 1): os cartões "Recebidas/Pagas" são iguais ao Painel — os pagos no mês pela data do pagamento, sem
  // as categorias "Fora da DRE" (aportes, retiradas, empréstimos), que vão numa nota à parte
  const somarPagos = useCallback((tipo: 'receita' | 'despesa', filtro: (l: Lancamento) => boolean): { dentro: number; foraDre: number } => {
    const categorias = tipo === 'receita' ? categoriasReceitas : categoriasDespesas;
    let dentro = 0;
    let foraDre = 0;
    for (const l of pagosNoMesDeCaixa) {
      if (l.tipo !== tipo || !filtro(l)) continue;
      if (resolveDreGroup(l.categoria_id, categorias) === 'fora_dre') foraDre += Number(l.valor);
      else dentro += Number(l.valor);
    }
    return { dentro, foraDre };
  }, [pagosNoMesDeCaixa, categoriasReceitas, categoriasDespesas]);

  const getReceitaStats = useCallback((filtro: (l: Lancamento) => boolean = () => true): LancamentoStats => {
    const { dentro: totalRecebido, foraDre } = somarPagos('receita', filtro);
    const totalAReceber = receitas.filter(r => !r.pago && filtro(r)).reduce((sum, r) => sum + Number(r.valor), 0);
    return {
      totalRecebido,
      totalAReceber,
      total: totalRecebido + totalAReceber,
      foraDre,
    };
  }, [receitas, somarPagos]);

  const getDespesaStats = useCallback((filtro: (l: Lancamento) => boolean = () => true): LancamentoStats => {
    const { dentro: totalPago, foraDre } = somarPagos('despesa', filtro);
    const totalAPagar = despesas.filter(d => !d.pago && filtro(d)).reduce((sum, d) => sum + Number(d.valor), 0);
    return {
      totalRecebido: totalPago,
      totalAReceber: totalAPagar,
      total: totalPago + totalAPagar,
      foraDre,
    };
  }, [despesas, somarPagos]);

  // Item 298 (D5): a mesma conta da página Orçamento — meta do mês (ou o programado), realizado pelos pagos no mês pela
  // data do pagamento (antes os cartões de Receitas/Despesas usavam só a meta e o recebido pelo vencimento)
  const getMetaDoMes = useCallback((tipo: 'receita' | 'despesa'): MetaDoMes => calcularMetaDoMes({
    tipo,
    meta: tipo === 'receita' ? metaReceita : metaDespesa,
    lancamentosDoMes: lancamentos,
    pagosNoMes: pagosNoMesDeCaixa,
    categorias: tipo === 'receita' ? categoriasReceitas : categoriasDespesas,
  }), [metaReceita, metaDespesa, lancamentos, pagosNoMesDeCaixa, categoriasReceitas, categoriasDespesas]);

  const value: FinanceContextType = {
    lancamentos,
    receitas,
    despesas,
    pagosNoMesDeCaixa,
    orcamentos,
    orcamentosReceitas,
    orcamentosDespesas,
    categoriasReceitas,
    categoriasDespesas,
    categoriasProntas,
    selectedYear,
    selectedMonth,
    loading,
    loadError,
    loadErrorParts,
    addLancamento,
    appendLancamentos,
    updateLancamento,
    setSelectedPeriod,
    refreshData,
    refreshCategorias,
    getReceitaStats,
    getDespesaStats,
    getMetaDoMes
  };

  return (
    <FinanceContext.Provider value={value}>
      {children}
    </FinanceContext.Provider>
  );
};
