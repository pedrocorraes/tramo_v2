import React, { useMemo, useState, useEffect } from 'react';
import { Users, ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import { useReportData } from '../../../hooks/useReportData';
import reportService, { PagoFilter, separarForaDre, ReceitaClienteMensal } from '../../../services/reportService';
import MetricCard from './MetricCard';
import EmptyState from './EmptyState';
import LoadErrorBanner from '../../ui/LoadErrorBanner.tsx';
import { linhaRelatorio, zebraRelatorio } from '../../../utils/reportRows.ts';

// 1. Interface padronizada
interface ReportProps {
  year: number;
  onDataUpdate?: (data: any[]) => void;
  pagoFilter?: PagoFilter; // Item 298 (D8): seletor único Pagos / Pendentes / Todos
}

type ViewMode = 'mes' | 'trimestre';

const MESES_HEADER = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const TRIMESTRES_HEADER = ['T1', 'T2', 'T3', 'T4'];

const formatCurrency = (value: number): string => {
  if (value === 0) return 'R$ 0,00';
  return `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const formatNumber = (value: number): string => {
  if (value === 0) return '0,00';
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const formatPercent = (value: number): string => {
  return `${Math.round(value)}%`;
};

const getTrimestreValues = (meses: number[]): number[] => {
  return [
    meses[0] + meses[1] + meses[2],
    meses[3] + meses[4] + meses[5],
    meses[6] + meses[7] + meses[8],
    meses[9] + meses[10] + meses[11]
  ];
};

const ReceitaPorCliente: React.FC<ReportProps> = ({ year, onDataUpdate, pagoFilter = 'recebido' }) => {
  // 2. Usa o ano da prop
  const { receitas, categoriasReceitas, loading, error, refreshData } = useReportData(year);
  const [viewMode, setViewMode] = useState<ViewMode>('mes');
  const [expandedClients, setExpandedClients] = useState<Set<string>>(new Set());
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Item 298: Fora da DRE à parte; seletor único (D8)
  const { dentro, foraDre } = useMemo(() => separarForaDre(receitas, categoriasReceitas), [receitas, categoriasReceitas]);
  const dadosClientes = useMemo(() => {
    return reportService.agruparReceitasPorClienteMensal(dentro as any[], categoriasReceitas, year, pagoFilter);
  }, [dentro, categoriasReceitas, year, pagoFilter]);

  const totais = useMemo(() => {
    const total = dadosClientes.reduce((sum, c) => sum + c.totalAno, 0);
    const ticketMedio = dadosClientes.length > 0 ? total / dadosClientes.length : 0;
    const maiorReceita = dadosClientes[0]?.totalAno || 0;
    const maiorCliente = dadosClientes[0]?.clienteNome || '-';
    return { total, ticketMedio, maiorReceita, maiorCliente };
  }, [dadosClientes]);

  // 3. Prepara dados para exportação
  const exportData = useMemo(() => {
    const rows: Record<string, string | number>[] = [];
    dadosClientes.forEach(c => {
      const row: Record<string, string | number> = { 'Cliente': c.clienteNome };
      if (viewMode === 'mes') {
        MESES_HEADER.forEach((mes, i) => {
          row[mes] = c.meses[i];
        });
      } else {
        const trimestres = getTrimestreValues(c.meses);
        TRIMESTRES_HEADER.forEach((tri, i) => {
          row[tri] = trimestres[i];
        });
      }
      row['Total Ano'] = c.totalAno;
      row['%'] = `${Math.round(c.percentual)}%`;
      rows.push(row);
    });
    return rows;
  }, [dadosClientes, viewMode]);

  // 4. Envia para o pai
  useEffect(() => {
    if (onDataUpdate) {
      onDataUpdate(exportData);
    }
  }, [exportData, onDataUpdate]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refreshData();
    setIsRefreshing(false);
  };

  const toggleClient = (clienteKey: string) => {
    const newExpanded = new Set(expandedClients);
    if (newExpanded.has(clienteKey)) {
      newExpanded.delete(clienteKey);
    } else {
      newExpanded.add(clienteKey);
    }
    setExpandedClients(newExpanded);
  };

  const renderClientRow = (cliente: ReceitaClienteMensal, index: number) => {
    const clienteKey = cliente.clienteKey; // Item 298 (R5-31): avulsos com nomes diferentes não se juntam mais
    const isExpanded = expandedClients.has(clienteKey);
    const hasProjects = cliente.projetos.length > 0;
    const values = viewMode === 'mes' ? cliente.meses : getTrimestreValues(cliente.meses);

    return (
      <React.Fragment key={clienteKey}>
        <tr
          className={`${linhaRelatorio(zebraRelatorio(index), { clicavel: hasProjects, aberta: isExpanded })} border-b border-gray-200`}
          onClick={() => hasProjects && toggleClient(clienteKey)}
        >
          <td className={`py-3 px-4 text-sm text-gray-900 font-medium sticky left-0 bg-inherit`}>
            <div className="flex items-center gap-2">
              {hasProjects ? (
                isExpanded ? (
                  <ChevronDown className="w-4 h-4 text-gray-500 flex-shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-gray-500 flex-shrink-0" />
                )
              ) : (
                <span className="w-4" />
              )}
              <span className="truncate">{cliente.clienteNome}</span>
            </div>
          </td>
          {values.map((val, i) => (
            <td key={i} className="py-3 px-3 text-sm text-gray-700 text-right whitespace-nowrap">
              {formatNumber(val)}
            </td>
          ))}
          <td className="py-3 px-4 text-sm text-gray-900 text-right font-semibold whitespace-nowrap">
            {formatNumber(cliente.totalAno)}
          </td>
          <td className="py-3 px-4 text-sm text-gray-700 text-right whitespace-nowrap">
            {formatPercent(cliente.percentual)}
          </td>
        </tr>
        {isExpanded && cliente.projetos.map((projeto, pIndex) => {
          const projetoValues = viewMode === 'mes' ? projeto.meses : getTrimestreValues(projeto.meses);
          return (
            <tr
              key={`${clienteKey}-${projeto.projetoId || pIndex}`}
              className={`${linhaRelatorio('item')} border-b border-gray-100`}
            >
              <td className="py-2 px-4 text-sm text-gray-600 sticky left-0 bg-inherit">
                <div className="flex items-center gap-2 pl-6">
                  <span className="text-gray-400">-</span>
                  {/* Item 298 (ajuste 13): a comissão do projeto numa sub-linha própria, somada no total do cliente */}
                  <span className={`truncate ${projeto.comissao ? 'italic text-amber-700' : ''}`} title={projeto.comissao ? 'Categoria que não entra na saúde do projeto — conta no total do cliente' : undefined}>{projeto.projetoNome}</span>
                </div>
              </td>
              {projetoValues.map((val, i) => (
                <td key={i} className="py-2 px-3 text-sm text-gray-600 text-right whitespace-nowrap">
                  {formatNumber(val)}
                </td>
              ))}
              <td className="py-2 px-4 text-sm text-gray-700 text-right font-medium whitespace-nowrap">
                {formatNumber(projeto.totalAno)}
              </td>
              <td className="py-2 px-4 text-sm text-gray-500 text-right whitespace-nowrap">
                -
              </td>
            </tr>
          );
        })}
      </React.Fragment>
    );
  };

  // Item 298 (D2): leitura que falhou mostra a faixa, nunca um relatório vazio
  if (error) return <LoadErrorBanner what={error} onRetry={refreshData} />;

  if (dadosClientes.length === 0 && !loading) {
    return <EmptyState message="Nenhuma receita encontrada para o ano selecionado" />;
  }

  const headers = viewMode === 'mes' ? MESES_HEADER : TRIMESTRES_HEADER;

  return (
    <div className="space-y-6 print:space-y-4">
      {/* Cards de Métricas */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 print:grid-cols-3 print:gap-4">
        <MetricCard
          title="Total de Receitas"
          value={formatCurrency(totais.total)}
          icon={Users}
          iconColor="text-green-600"
          iconBgColor="bg-green-100"
        />
        <MetricCard
          title="Ticket Médio por Cliente"
          value={formatCurrency(totais.ticketMedio)}
          icon={Users}
          iconColor="text-primary-600"
          iconBgColor="bg-primary-100"
        />
        <MetricCard
          title="Maior Receita"
          value={formatCurrency(totais.maiorReceita)}
          subtitle={totais.maiorCliente}
          icon={Users}
          iconColor="text-emerald-600"
          iconBgColor="bg-emerald-100"
        />
      </div>

      {foraDre > 0 && (
        <p className="text-xs text-gray-500">Fora da DRE (aportes, empréstimos, transferências): {formatCurrency(foraDre)} — não entra neste relatório.</p>
      )}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden print:border print:shadow-none">
        <div className="px-4 sm:px-6 py-4 border-b border-gray-200 print:hidden">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold text-gray-900">Receita por Cliente</h3>
              <p className="text-sm text-gray-500 mt-1">
                As informações são classificadas por receita total ao longo do ano. A comissão vinculada a um projeto aparece numa sub-linha do cliente e conta no total dele; comissão sem projeto fica em "Comissões sem projeto".
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 no-print">
              <div className="flex rounded-lg overflow-hidden border border-gray-300">
                <button
                  onClick={() => setViewMode('mes')}
                  className={`px-4 py-2 text-sm font-medium transition-colors ${viewMode === 'mes'
                    ? 'bg-green-600 text-white'
                    : 'bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                >
                  Mês
                </button>
                <button
                  onClick={() => setViewMode('trimestre')}
                  className={`px-4 py-2 text-sm font-medium transition-colors border-l border-gray-300 ${viewMode === 'trimestre'
                    ? 'bg-green-600 text-white'
                    : 'bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                >
                  Trimestre
                </button>
              </div>
              <button
                onClick={handleRefresh}
                disabled={isRefreshing || loading}
                className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                Atualizar
              </button>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600"></div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-sm">
              <thead>
                <tr className="bg-green-600 text-white print:bg-gray-200 print:text-black">
                  <th className="py-3 px-4 text-left font-semibold sticky left-0 bg-green-600 min-w-[120px] sm:min-w-[200px] print:bg-gray-200">
                    Cliente
                  </th>
                  {headers.map((header) => (
                    <th key={header} className="py-3 px-3 text-right font-semibold min-w-[100px]">
                      {header}
                    </th>
                  ))}
                  <th className="py-3 px-4 text-right font-semibold min-w-[120px]">
                    Total Ano
                  </th>
                  <th className="py-3 px-4 text-right font-semibold min-w-[60px]">
                    %
                  </th>
                </tr>
              </thead>
              <tbody>
                {dadosClientes.map((cliente, index) => renderClientRow(cliente, index))}
              </tbody>
              <tfoot>
                <tr className="bg-gray-100 border-t-2 border-gray-300">
                  <td className="py-3 px-4 text-sm font-bold text-gray-900 sticky left-0 bg-gray-100">
                    TOTAL
                  </td>
                  {(viewMode === 'mes' ? Array(12).fill(0) : Array(4).fill(0)).map((_, i) => {
                    const total = dadosClientes.reduce((sum, c) => {
                      const values = viewMode === 'mes' ? c.meses : getTrimestreValues(c.meses);
                      return sum + values[i];
                    }, 0);
                    return (
                      <td key={i} className="py-3 px-3 text-sm font-semibold text-gray-900 text-right whitespace-nowrap">
                        {formatNumber(total)}
                      </td>
                    );
                  })}
                  <td className="py-3 px-4 text-sm font-bold text-gray-900 text-right whitespace-nowrap">
                    {formatNumber(totais.total)}
                  </td>
                  <td className="py-3 px-4 text-sm font-bold text-gray-900 text-right whitespace-nowrap">
                    100%
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default ReceitaPorCliente;