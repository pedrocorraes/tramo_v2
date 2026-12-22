import React, { useMemo, useState, useEffect } from 'react';
import { Truck, ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import { useReportData } from '../../../hooks/useReportData';
import reportService, { PagoFilter, separarForaDre } from '../../../services/reportService';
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

// Item 278.5 (roadmap 175): "Este ano" ou "Todo o Projeto" (todos os anos), como em Receita por Projeto
type ViewScope = 'ano' | 'projeto';

const formatCurrency = (v: number) => v === 0 ? 'R$ 0,00' : `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatNumber = (v: number) => v === 0 ? '0,00' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatPercent = (v: number) => `${Math.round(v)}%`;

const ReceitaPorFornecedor: React.FC<ReportProps> = ({ year, onDataUpdate, pagoFilter = 'recebido' }) => {
  const { receitas, categoriasReceitas, loading, error, refreshData } = useReportData(year);
  const [expandedFornecedores, setExpandedFornecedores] = useState<Set<string>>(new Set());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [viewScope, setViewScope] = useState<ViewScope>('ano');

  // Todos os anos: busca uma vez (só quando o modo é usado pela primeira vez), pelo serviço — como em Receita por Projeto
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
  const totalLabel = viewScope === 'projeto' ? 'Total' : 'Total Ano';

  const dadosFornecedores = useMemo(() => {
    const receitasParaUsar = viewScope === 'projeto' ? (allTimeReceitas || []) : receitas;
    // Item 298: Fora da DRE à parte
    return reportService.agruparReceitasPorFornecedorMensal(separarForaDre(receitasParaUsar as any[], categoriasReceitas).dentro, viewScope === 'projeto' ? null : year, pagoFilter);
  }, [receitas, allTimeReceitas, viewScope, categoriasReceitas, year, pagoFilter]);

  const totais = useMemo(() => {
    const total = dadosFornecedores.reduce((s, f) => s + f.totalAno, 0);
    const maiorFornecedor = dadosFornecedores[0]?.fornecedorNome || '-';
    const maiorValor = dadosFornecedores[0]?.totalAno || 0;
    return { total, maiorFornecedor, maiorValor };
  }, [dadosFornecedores]);

  const exportData = useMemo(() => dadosFornecedores.map(f => ({
    'Fornecedor': f.fornecedorNome, [viewScope === 'projeto' ? 'Total (todos os anos)' : 'Total Ano']: f.totalAno, '%': `${Math.round(f.percentual)}%`
  })), [dadosFornecedores, viewScope]);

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

  const toggleFornecedor = (id: string) => {
    setExpandedFornecedores(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  // Item 298 (D2): leitura que falhou mostra a faixa, nunca um relatório vazio
  if (error) return <LoadErrorBanner what={error} onRetry={refreshData} />;

  if (dadosFornecedores.length === 0 && !isLoadingCurrent && !(viewScope === 'projeto' && allTimeError)) {
    return (
      <div className="space-y-4">
        {/* Item 278.5: sem dados, o botão do outro modo continua à vista */}
        <div className="flex justify-end">
          <button onClick={() => setViewScope(viewScope === 'ano' ? 'projeto' : 'ano')} className="px-3 py-2 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50">
            {viewScope === 'ano' ? 'Ver Todo o Projeto' : 'Ver Este ano'}
          </button>
        </div>
        <EmptyState message={viewScope === 'ano' ? 'Nenhuma receita de fornecedor encontrada para o ano/filtro selecionado' : 'Nenhuma receita de fornecedor encontrada em nenhum ano para o filtro selecionado'} />
      </div>
    );
  }

  return (
    <div className="space-y-6 print:space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <MetricCard title="Total por Fornecedores" value={formatCurrency(totais.total)} icon={Truck} iconColor="text-amber-600" iconBgColor="bg-amber-100" />
        <MetricCard title="Maior Fornecedor" value={formatCurrency(totais.maiorValor)} subtitle={totais.maiorFornecedor} icon={Truck} iconColor="text-amber-600" iconBgColor="bg-amber-100" />
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        {/* Item 283.8: no celular o título em cima e os botões embaixo (saíam cortados) */}
        <div className="px-4 sm:px-6 py-4 border-b border-gray-200 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-0">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Receita por Fornecedor</h3>
            <p className="text-sm text-gray-500 mt-1">Clique num fornecedor para ver os projetos.</p>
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
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-green-600 text-white">
                <th className="py-3 px-4 text-left font-semibold">Fornecedor</th>
                <th className="py-3 px-4 text-right font-semibold">{totalLabel}</th>
                <th className="py-3 px-4 text-right font-semibold">%</th>
              </tr>
            </thead>
            <tbody>
              {dadosFornecedores.map((f, index) => {
                const isExpanded = expandedFornecedores.has(f.fornecedorId);
                return (
                  <React.Fragment key={f.fornecedorId}>
                    <tr className={`${linhaRelatorio(zebraRelatorio(index), { clicavel: true, aberta: isExpanded })} border-b border-gray-200`} onClick={() => toggleFornecedor(f.fornecedorId)}>
                      <td className="py-3 px-4 text-sm text-gray-900 font-medium">
                        <div className="flex items-center gap-2">
                          {isExpanded ? <ChevronDown className="w-4 h-4 text-gray-500" /> : <ChevronRight className="w-4 h-4 text-gray-500" />}
                          {f.fornecedorNome}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-900 text-right font-semibold">{formatNumber(f.totalAno)}</td>
                      <td className="py-3 px-4 text-sm text-gray-700 text-right">{formatPercent(f.percentual)}</td>
                    </tr>
                    {isExpanded && f.projetos.map((p, pIndex) => (
                      <tr key={`${f.fornecedorId}-${p.projetoId || pIndex}`} className={`${linhaRelatorio('item')} border-b border-gray-100`}>
                        <td className="py-2 px-4 text-sm text-gray-600 pl-10">- {p.projetoNome}</td>
                        <td className="py-2 px-4 text-sm text-gray-700 text-right font-medium">{formatNumber(p.totalAno)}</td>
                        <td className="py-2 px-4 text-sm text-gray-500 text-right">-</td>
                      </tr>
                    ))}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default ReceitaPorFornecedor;
