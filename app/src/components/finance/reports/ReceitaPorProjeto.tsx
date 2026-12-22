import React, { useMemo, useState, useEffect } from 'react';
import { FolderOpen, RefreshCw } from 'lucide-react';
import { useReportData } from '../../../hooks/useReportData';
import reportService, { PagoFilter, separarForaDre, FORA_DA_SAUDE } from '../../../services/reportService';
import { lancamentoService } from '../../../services/lancamentoService';
import MetricCard from './MetricCard';
import EmptyState from './EmptyState';
import LoadErrorBanner from '../../ui/LoadErrorBanner.tsx';
import { linhaRelatorio, zebraRelatorio } from '../../../utils/reportRows.ts';

interface ReportProps {
  year: number;
  onDataUpdate?: (data: any[]) => void;
  pagoFilter?: PagoFilter;
}

type ViewScope = 'ano' | 'projeto';

const formatCurrency = (v: number) => v === 0 ? 'R$ 0,00' : `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatNumber = (v: number) => v === 0 ? '0,00' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const ReceitaPorProjeto: React.FC<ReportProps> = ({ year, onDataUpdate, pagoFilter = 'recebido' }) => {
  const { receitas, categoriasReceitas, loading, error, refreshData } = useReportData(year);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [viewScope, setViewScope] = useState<ViewScope>('ano');

  // Cache do fetch "todos os anos" — busca uma vez (lazy, só quando o modo é
  // usado pela primeira vez), não a cada troca de ano/pagoFilter. Via service
  // (lancamentoService.getAllReceitas(), paginado e já filtrado por
  // tipo='receita' na query — CLAUDE.md §7), nunca consulta direta aqui.
  const [allTimeReceitas, setAllTimeReceitas] = useState<any[] | null>(null);
  const [loadingAllTime, setLoadingAllTime] = useState(false);
  const [allTimeError, setAllTimeError] = useState<string | null>(null);

  useEffect(() => {
    if (viewScope === 'projeto' && allTimeReceitas === null && !loadingAllTime && !allTimeError) {
      setLoadingAllTime(true);
      lancamentoService.getAllReceitas().then(result => {
        if (result.success && result.data) {
          setAllTimeReceitas(result.data);
        } else {
          setAllTimeError(result.error || 'Erro ao carregar dados de todos os anos');
        }
        setLoadingAllTime(false);
      });
    }
  }, [viewScope, allTimeReceitas, loadingAllTime, allTimeError]);

  const isLoadingCurrent = viewScope === 'projeto' ? loadingAllTime : loading;

  const dadosProjetos = useMemo(() => {
    const receitasParaUsar = viewScope === 'projeto' ? (allTimeReceitas || []) : receitas;
    const yearParam = viewScope === 'projeto' ? null : year;
    // Item 298: Fora da DRE à parte
    return reportService.agruparReceitasPorProjetoMensal(separarForaDre(receitasParaUsar as any[], categoriasReceitas).dentro, categoriasReceitas, yearParam, pagoFilter);
  }, [receitas, allTimeReceitas, viewScope, categoriasReceitas, year, pagoFilter]);

  // Item 298 (ajuste 13, correção do Pedro): a comissão vinculada a um projeto aparece numa sub-linha do projeto
  // ("Comissão (fora da saúde do projeto)") e o total do projeto soma projeto + comissão; a comissão sem projeto fica na
  // linha "Comissões sem projeto". (As colunas por categoria excluída saíram.)
  const comissoesDe = (p: (typeof dadosProjetos)[number]) => p.categoriasExcluidas.reduce((s, c) => s + c.totalAno, 0);
  const totais = useMemo(() => {
    const total = dadosProjetos.reduce((s, p) => s + p.totalGeral, 0);
    const receitaProjeto = dadosProjetos.filter(p => !p.isSemProjeto && !p.isComissoesSemProjeto).reduce((s, p) => s + p.honorarios.totalAno, 0); // Item 298 (R5-31): sem a linha Sem Projeto
    const comissoes = dadosProjetos.reduce((s, p) => s + comissoesDe(p), 0);
    const semProjeto = dadosProjetos.find(p => p.isSemProjeto)?.totalGeral || 0;
    return { total, receitaProjeto, comissoes, semProjeto };
  }, [dadosProjetos]);

  const exportData = useMemo(() => {
    return dadosProjetos.map(p => ({
      'Projeto': p.projetoNome,
      'Cliente': p.clienteNome,
      'Receita do projeto': p.honorarios.totalAno,
      'Comissão (fora da saúde do projeto)': comissoesDe(p),
      'Total': p.totalGeral,
    } as Record<string, string | number>));
  }, [dadosProjetos]);

  useEffect(() => { if (onDataUpdate) onDataUpdate(exportData); }, [exportData, onDataUpdate]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    if (viewScope === 'projeto') {
      setAllTimeError(null);
      const result = await lancamentoService.getAllReceitas();
      if (result.success && result.data) {
        setAllTimeReceitas(result.data);
      } else {
        setAllTimeError(result.error || 'Erro ao carregar dados de todos os anos');
      }
    } else {
      await refreshData();
    }
    setIsRefreshing(false);
  };

  // Item 298 (D2): leitura que falhou mostra a faixa, nunca um relatório vazio
  if (error) return <LoadErrorBanner what={error} onRetry={refreshData} />;

  if (dadosProjetos.length === 0 && !isLoadingCurrent && !(viewScope === 'projeto' && allTimeError)) {
    return <EmptyState message="Nenhuma receita encontrada para o ano/filtro selecionado" />;
  }

  return (
    <div className="space-y-6 print:space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        <MetricCard title="Total (todos os projetos)" value={formatCurrency(totais.total)} icon={FolderOpen} iconColor="text-green-600" iconBgColor="bg-green-100" />
        <MetricCard title="Receita dos projetos (saúde do projeto)" value={formatCurrency(totais.receitaProjeto)} icon={FolderOpen} iconColor="text-primary-600" iconBgColor="bg-primary-100" />
        <MetricCard title="Comissões (fora da saúde do projeto)" value={formatCurrency(totais.comissoes)} icon={FolderOpen} iconColor="text-amber-600" iconBgColor="bg-amber-100" subtitle="Com projeto, na sub-linha dele; sem projeto, em “Comissões sem projeto”" />
        <MetricCard title="Sem Projeto" value={formatCurrency(totais.semProjeto)} icon={FolderOpen} iconColor="text-gray-500" iconBgColor="bg-gray-100" />
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Receita por Projeto</h3>
            <p className="text-sm text-gray-500 mt-1">A receita do projeto e, numa sub-linha, a comissão (categoria que não entra na saúde do projeto) — o Total soma as duas.</p>
            {viewScope === 'projeto' && (
              <p className="text-xs text-amber-600 mt-1">Somando todos os anos — o filtro de ano do topo não se aplica neste modo.</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="flex rounded-lg overflow-hidden border border-gray-300 text-sm">
              <button
                onClick={() => setViewScope('ano')}
                className={`px-3 py-2 font-medium transition-colors ${viewScope === 'ano' ? 'bg-green-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
              >
                Este ano
              </button>
              <button
                onClick={() => setViewScope('projeto')}
                className={`px-3 py-2 font-medium transition-colors border-l border-gray-300 ${viewScope === 'projeto' ? 'bg-green-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
              >
                Todo o Projeto
              </button>
            </div>
            <button onClick={handleRefresh} disabled={isRefreshing || isLoadingCurrent} className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} /> Atualizar
            </button>
          </div>
        </div>

        {viewScope === 'projeto' && allTimeError ? (
          <div className="p-12 text-center">
            <p className="text-red-600 font-medium">Erro ao carregar dados de todos os anos.</p>
            <p className="text-sm text-gray-500 mt-1">{allTimeError}</p>
            <p className="text-sm text-gray-500 mt-2">Clique em "Atualizar" para tentar novamente.</p>
          </div>
        ) : isLoadingCurrent ? (
          <div className="flex items-center justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-sm">
              <thead>
                <tr className="bg-green-600 text-white">
                  <th className="py-3 px-4 text-left font-semibold sticky left-0 bg-green-600 min-w-[120px] sm:min-w-[200px]">Projeto</th>
                  <th className="py-3 px-4 text-left font-semibold min-w-[160px]">Cliente</th>
                  <th className="py-3 px-3 text-right font-semibold min-w-[130px]" title="Receitas que entram na saúde do projeto; na sub-linha, a comissão">
                    Receita
                  </th>
                  <th className="py-3 px-4 text-right font-semibold min-w-[120px]" title="Receita do projeto + comissão">Total</th>
                </tr>
              </thead>
              <tbody>
                {dadosProjetos.map((p, index) => {
                  const especial = p.isSemProjeto || p.isComissoesSemProjeto;
                  const fundo = especial ? `${linhaRelatorio('sub')} italic` : linhaRelatorio(zebraRelatorio(index));
                  return (
                    <React.Fragment key={p.projetoId || `${p.isComissoesSemProjeto ? 'comissoes' : 'sem-projeto'}-${index}`}>
                      <tr className={`border-b border-gray-200 ${fundo}`}>
                        <td className="py-3 px-4 text-sm text-gray-900 font-medium sticky left-0 bg-inherit">{p.projetoNome}</td>
                        <td className="py-3 px-4 text-sm text-gray-600">{p.clienteNome}</td>
                        <td className="py-3 px-3 text-sm text-gray-700 text-right">{p.isComissoesSemProjeto ? '' : formatNumber(p.honorarios.totalAno)}</td>
                        <td className="py-3 px-4 text-sm text-gray-900 text-right font-semibold">{formatNumber(p.totalGeral)}</td>
                      </tr>
                      {/* Item 298 (ajuste 13): a comissão do projeto numa sub-linha; em "Comissões sem projeto", uma por categoria */}
                      {p.categoriasExcluidas.map(c => (
                        <tr key={`${p.projetoId || p.projetoNome}-${c.categoriaId}`} className={`border-b border-gray-100 ${fundo}`}>
                          <td className="py-2 px-4 text-xs text-amber-700 italic sticky left-0 bg-inherit pl-8" title={c.categoriaId === FORA_DA_SAUDE ? 'Receitas do projeto desmarcadas em "Entra na saúde do projeto?" — contam no Total' : 'Categoria que não entra na saúde do projeto — conta no Total'}>
                            {p.isComissoesSemProjeto ? c.categoriaNome : c.categoriaId === FORA_DA_SAUDE ? c.categoriaNome : `Comissão (fora da saúde do projeto) · ${c.categoriaNome}`}
                          </td>
                          <td className="py-2 px-4" />
                          <td className="py-2 px-3 text-xs text-amber-700 text-right italic">{formatNumber(c.totalAno)}</td>
                          <td className="py-2 px-4" />
                        </tr>
                      ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-gray-100 border-t-2 border-gray-300">
                  <td className="py-3 px-4 text-sm font-bold text-gray-900 sticky left-0 bg-gray-100" colSpan={2}>TOTAL</td>
                  <td className="py-3 px-3 text-sm font-semibold text-gray-900 text-right" title="Receita dos projetos (sem a linha Sem Projeto) + comissões">{formatNumber(totais.receitaProjeto)}{totais.comissoes > 0 ? ` + ${formatNumber(totais.comissoes)}` : ''}</td>
                  <td className="py-3 px-4 text-sm font-bold text-gray-900 text-right">{formatNumber(totais.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default ReceitaPorProjeto;
