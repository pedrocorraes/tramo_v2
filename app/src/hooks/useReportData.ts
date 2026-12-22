import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { sessionService } from '../services/sessionService.ts';
import { lancamentoService, Lancamento } from '../services/lancamentoService';
import { orcamentoService, Orcamento } from '../services/orcamentoService';
import { categoryService, Categoria } from '../services/categoryService';
import { metasService, MetaFinanceira } from '../services/metasService';
import { joinWithE } from '../utils/plural.ts';
import { drePeriodService } from '../services/drePeriodService.ts';
import type { DrePeriodos } from '../utils/dreGroups.ts';

interface UseReportDataResult {
  lancamentos: Lancamento[];
  receitas: Lancamento[];
  despesas: Lancamento[];
  orcamentos: Orcamento[];
  orcamentosReceitas: Orcamento[];
  orcamentosDespesas: Orcamento[];
  metas: MetaFinanceira[];
  metasReceitas: MetaFinanceira[];
  metasDespesas: MetaFinanceira[];
  categoriasReceitas: Categoria[];
  categoriasDespesas: Categoria[];
  /** Bloco 58: os períodos da linha da DRE da pessoa (só com { drePeriodos: true }; vazio sem o bloco no banco) */
  drePeriodos: DrePeriodos;
  loading: boolean;
  /** Item 298 (D2): o que não carregou ("os lançamentos e as metas"); nulo = tudo ok. O relatório mostra a faixa. */
  error: string | null;
  refreshData: () => Promise<void>;
}

export const useReportData = (selectedYear: number, opcoes?: { drePeriodos?: boolean }): UseReportDataResult => {
  const comPeriodos = opcoes?.drePeriodos === true;
  const [drePeriodos, setDrePeriodos] = useState<DrePeriodos>(new Map());
  const { user } = useAuth();
  const [lancamentos, setLancamentos] = useState<Lancamento[]>([]);
  const [orcamentos, setOrcamentos] = useState<Orcamento[]>([]);
  const [metas, setMetas] = useState<MetaFinanceira[]>([]);
  const [categoriasReceitas, setCategoriasReceitas] = useState<Categoria[]>([]);
  const [categoriasDespesas, setCategoriasDespesas] = useState<Categoria[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // 1. SEGURANÇA: Busca o Office ID antes de tudo
      const officeId = await sessionService.getOfficeId(user.id);

      if (!officeId) {
        throw new Error("Usuário sem escritório vinculado. Acesso negado aos relatórios.");
      }

      // 2. Busca dados em paralelo
      const [
        lancamentosResult,
        orcamentosResult,
        metasResult,
        categoriasReceitasResult,
        categoriasDespesasResult
      ] = await Promise.all([
        lancamentoService.getLancamentos(selectedYear),
        orcamentoService.getOrcamentos(),
        metasService.getMetasByYear(selectedYear),
        categoryService.getCategoriesByType('receita'),
        categoryService.getCategoriesByType('despesa')
      ]);
      // Bloco 58: os períodos da linha da DRE das pessoas, junto com as categorias (só a DRE pede)
      const periodosResult = comPeriodos ? await drePeriodService.listar() : null;

      // 3. PROCESSAMENTO COM BLINDAGEM (Safety Net)
      // Mesmo que o serviço traga dados, filtramos novamente na memória para garantir.

      // Item 298 (D2): o que não carregou vira a faixa "Não foi possível carregar …" no relatório — nunca um relatório
      // vazio ("Nenhuma receita encontrada") por cima de uma leitura que falhou. Os dados da leitura que falhou saem
      // da tela (poderiam ser de outro ano).
      const failed: string[] = [];

      // --- Lançamentos ---
      if (lancamentosResult.success && lancamentosResult.data) {
        // Filtra apenas do escritório atual
        const safeLancamentos = lancamentosResult.data.filter((l: any) => l.office_id === officeId);
        setLancamentos(safeLancamentos);
      } else {
        setLancamentos([]);
        failed.push('os lançamentos');
      }

      // --- Orçamentos ---
      if (orcamentosResult.success && orcamentosResult.data) {
        const safeOrcamentos = orcamentosResult.data
          .filter((o: any) => o.office_id === officeId) // Filtro de Segurança
          .filter((o: Orcamento) => {
            if (o.recorrente) return true;
            return o.ano === selectedYear;
          });
        setOrcamentos(safeOrcamentos);
      } else {
        setOrcamentos([]);
        failed.push('os lançamentos previstos');
      }

      // --- Metas ---
      if (metasResult.success && metasResult.data) {
        const safeMetas = metasResult.data.filter((m: any) => m.office_id === officeId); // Filtro de Segurança
        setMetas(safeMetas);
      } else {
        setMetas([]);
        failed.push('as metas');
      }

      // --- Categorias (Permite Sistema + Escritório) ---
      // Categorias geralmente podem ser globais (sistema) ou personalizadas (escritório)
      const filterCategories = (cats: Categoria[]) => {
        return cats.filter((c: any) => c.office_id === officeId || c.is_system === true || !c.office_id);
      };

      if (categoriasReceitasResult.success && categoriasReceitasResult.data) {
        setCategoriasReceitas(filterCategories(categoriasReceitasResult.data));
      }

      if (categoriasDespesasResult.success && categoriasDespesasResult.data) {
        setCategoriasDespesas(filterCategories(categoriasDespesasResult.data));
      }
      if (!categoriasReceitasResult.success || !categoriasDespesasResult.success) failed.push('as categorias');
      // Bloco 58: a leitura que falhou não vira "sem histórico" (a DRE mostraria o passado na linha de hoje): a faixa
      if (periodosResult) {
        if (periodosResult.success) setDrePeriodos(periodosResult.data.periodos);
        else failed.push('o histórico da linha da DRE das pessoas');
      }

      setError(failed.length > 0 ? joinWithE(failed) : null);
    } catch (err: any) {
      console.error('Error loading report data:', err);
      setError('os relatórios');
    } finally {
      setLoading(false);
    }
  }, [user, selectedYear, comPeriodos]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Memoização para performance
  const receitas = useMemo(() => lancamentos.filter(l => l.tipo === 'receita'), [lancamentos]);
  const despesas = useMemo(() => lancamentos.filter(l => l.tipo === 'despesa'), [lancamentos]);

  const orcamentosReceitas = useMemo(() => orcamentos.filter(o => o.tipo === 'receita'), [orcamentos]);
  const orcamentosDespesas = useMemo(() => orcamentos.filter(o => o.tipo === 'despesa'), [orcamentos]);

  const metasReceitas = useMemo(() => metas.filter(m => m.tipo === 'receita'), [metas]);
  const metasDespesas = useMemo(() => metas.filter(m => m.tipo === 'despesa'), [metas]);

  return {
    lancamentos,
    receitas,
    despesas,
    orcamentos,
    orcamentosReceitas,
    orcamentosDespesas,
    metas,
    metasReceitas,
    metasDespesas,
    categoriasReceitas,
    categoriasDespesas,
    drePeriodos,
    loading,
    error,
    refreshData: loadData
  };
};