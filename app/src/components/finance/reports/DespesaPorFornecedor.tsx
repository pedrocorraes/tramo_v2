import React, { useMemo, useState, useEffect } from 'react';
import { Truck, ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import { useReportData } from '../../../hooks/useReportData';
import reportService, { PagoFilter, separarForaDre } from '../../../services/reportService';
import MetricCard from './MetricCard';
import EmptyState from './EmptyState';
import LoadErrorBanner from '../../ui/LoadErrorBanner.tsx';
import { SUPPLIERS_MENU_PATH } from '../../../utils/clientsMenuLabel.ts';
import { linhaRelatorio, zebraRelatorio } from '../../../utils/reportRows.ts';

// Item 298 (D7, resposta 8): "Despesa por Fornecedor" — as despesas com fornecedor (lancamentos.fornecedor_id; desde o Bloco 49, gravado pela Despesa ligada ao fornecedor),
// agrupadas por fornecedor com os projetos aninhados; o irmão do Receita por Fornecedor, só do ano.

interface ReportProps {
  year: number;
  onDataUpdate?: (data: any[]) => void;
  pagoFilter?: PagoFilter;
}

const formatCurrency = (v: number) => v === 0 ? 'R$ 0,00' : `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatNumber = (v: number) => v === 0 ? '0,00' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatPercent = (v: number) => `${Math.round(v)}%`;

const DespesaPorFornecedor: React.FC<ReportProps> = ({ year, onDataUpdate, pagoFilter = 'recebido' }) => {
  const { despesas, categoriasDespesas, loading, error, refreshData } = useReportData(year);
  const [expandedFornecedores, setExpandedFornecedores] = useState<Set<string>>(new Set());
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Item 298: o grupo Fora da DRE fica à parte
  const { dentro, foraDre } = useMemo(() => separarForaDre(despesas, categoriasDespesas), [despesas, categoriasDespesas]);

  const dadosFornecedores = useMemo(
    () => reportService.agruparReceitasPorFornecedorMensal(dentro as any[], year, pagoFilter),
    [dentro, year, pagoFilter],
  );

  const totais = useMemo(() => {
    const total = dadosFornecedores.reduce((s, f) => s + f.totalAno, 0);
    const maiorFornecedor = dadosFornecedores[0]?.fornecedorNome || '-';
    const maiorValor = dadosFornecedores[0]?.totalAno || 0;
    return { total, maiorFornecedor, maiorValor };
  }, [dadosFornecedores]);

  const exportData = useMemo(() => dadosFornecedores.map(f => ({
    'Fornecedor': f.fornecedorNome, 'Total Ano': f.totalAno, '%': `${Math.round(f.percentual)}%`
  })), [dadosFornecedores]);

  useEffect(() => { if (onDataUpdate) onDataUpdate(exportData); }, [exportData, onDataUpdate]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refreshData();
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

  if (dadosFornecedores.length === 0 && !loading) {
    return <EmptyState message="Nenhuma despesa com fornecedor encontrada para o ano/filtro selecionado" description={`Para a despesa entrar aqui, escolha o fornecedor como Despesa ao lançar (os fornecedores do cadastro, em ${SUPPLIERS_MENU_PATH}, aparecem na lista com o caminhão).`} />;
  }

  return (
    <div className="space-y-6 print:space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <MetricCard title="Total pago a fornecedores" value={formatCurrency(totais.total)} icon={Truck} iconColor="text-red-600" iconBgColor="bg-red-100" />
        <MetricCard title="Maior Fornecedor" value={formatCurrency(totais.maiorValor)} subtitle={totais.maiorFornecedor} icon={Truck} iconColor="text-red-600" iconBgColor="bg-red-100" />
      </div>
      {foraDre > 0 && (
        <p className="text-xs text-gray-500">Fora da DRE (aportes, retiradas, empréstimos, transferências): {formatCurrency(foraDre)} — não entra neste relatório.</p>
      )}

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-gray-200 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-0">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Despesa por Fornecedor</h3>
            <p className="text-sm text-gray-500 mt-1">O que foi pago a cada fornecedor do cadastro (a Despesa ligada a ele). Clique num fornecedor para ver os projetos.</p>
          </div>
          <button onClick={handleRefresh} disabled={isRefreshing || loading} className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50">
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} /> Atualizar
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-600" /></div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-red-600 text-white">
                <th className="py-3 px-4 text-left font-semibold">Fornecedor</th>
                <th className="py-3 px-4 text-right font-semibold">Total Ano</th>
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

export default DespesaPorFornecedor;
