import React, { useMemo, useEffect, useState } from 'react';
import { useIsPhone } from '../../../hooks/useIsMobile.ts';
import { Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import ChartTooltip from '../../ui/ChartTooltip.tsx';
import { TrendingUp, CheckCircle, Tag, ChevronDown, ChevronRight } from 'lucide-react';
import { useReportData } from '../../../hooks/useReportData';
import reportService, { PagoFilter, PAGO_FILTER_LABEL, separarForaDre } from '../../../services/reportService';
import PieWithLegend from '../../ui/PieWithLegend.tsx';
import { corDoTipo, tonsDoTipo, MAX_FATIAS } from '../../../utils/financeChartColors.ts';
import MetricCard from './MetricCard';
import ChartContainer from './ChartContainer';
import EmptyState from './EmptyState';
import LoadErrorBanner from '../../ui/LoadErrorBanner.tsx';
import { linhaRelatorio } from '../../../utils/reportRows.ts';

// 1. Interface padronizada
interface ReportProps {
  year: number;
  onDataUpdate?: (data: any[]) => void;
  pagoFilter?: PagoFilter;
}

const ReceitaPorCategoria: React.FC<ReportProps> = ({ year, onDataUpdate, pagoFilter = 'recebido' }) => {
  // Item 283.8: pizza e eixo do top 5 com medidas de celular (no computador continuam as de sempre)
  const isPhone = useIsPhone();
  // 2. Usa o ano recebido via prop
  const { receitas, categoriasReceitas, loading, error, refreshData } = useReportData(year);

  const [expandedCategorias, setExpandedCategorias] = useState<Set<number>>(new Set());

  const toggleCategoria = (index: number) => {
    setExpandedCategorias(prev => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  // Item 298: o grupo Fora da DRE fica à parte (nem na pizza, nem no ranking, nem no total)
  const { dentro, foraDre } = useMemo(() => separarForaDre(receitas, categoriasReceitas), [receitas, categoriasReceitas]);
  const dadosCategoria = useMemo(() => {
    return reportService.agruparPorCategoria(dentro, categoriasReceitas, year, pagoFilter);
  }, [dentro, categoriasReceitas, year, pagoFilter]);
  const rotulo = pagoFilter === 'a_receber' ? 'a receber' : pagoFilter === 'todos' ? 'recebidas e a receber' : 'recebidas';

  const total = useMemo(() => {
    return dadosCategoria.reduce((sum, cat) => sum + cat.valor, 0);
  }, [dadosCategoria]);

  const top5 = useMemo(() => {
    return dadosCategoria.slice(0, 5);
  }, [dadosCategoria]);

  // 3. Prepara dados para exportação
  const exportData = useMemo(() => {
    return dadosCategoria.map(cat => ({
      'Categoria': cat.categoria,
      'Valor': cat.valor, // Mantive numérico para o Excel
      'Percentual': (cat.percentual / 100) // Mantive decimal para o Excel
    }));
  }, [dadosCategoria]);

  // 4. Envia para o pai
  useEffect(() => {
    if (onDataUpdate) {
      onDataUpdate(exportData);
    }
  }, [exportData, onDataUpdate]);

  // CORREÇÃO DE TIPAGEM: Formatador robusto
  const formatCurrency = (value: number | string | undefined | unknown) => {
    if (typeof value !== 'number') return '';
    return `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
  };

  // Item 298 (D2): leitura que falhou mostra a faixa, nunca um relatório vazio
  if (error) return <LoadErrorBanner what={error} onRetry={refreshData} />;

  if (dadosCategoria.length === 0 && !loading) {
    return <EmptyState message={`Nenhuma receita ${rotulo} encontrada`} />;
  }

  return (
    <div className="space-y-6 print:space-y-4">
      {/* Cards de Métricas */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 print:grid-cols-3 print:gap-4">
        <MetricCard
          title={pagoFilter === 'a_receber' ? 'Total a Receber' : pagoFilter === 'todos' ? 'Total (recebidas + a receber)' : 'Total Recebido'}
          value={formatCurrency(total)}
          icon={CheckCircle}
          iconColor="text-green-600"
          iconBgColor="bg-green-100"
        />
        <MetricCard
          title="Categorias com Receitas"
          value={dadosCategoria.length.toString()}
          icon={Tag}
          iconColor="text-primary-600"
          iconBgColor="bg-primary-100"
        />
        <MetricCard
          title="Maior Categoria"
          value={top5[0] ? top5[0].categoria : '-'}
          icon={TrendingUp}
          iconColor="text-primary-600"
          iconBgColor="bg-primary-100"
          subtitle={top5[0] ? formatCurrency(top5[0].valor) : ''}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 print:grid-cols-2 print:gap-4">
        {/* Gráfico de Pizza */}
        <ChartContainer title={`Distribuição por Categoria (${rotulo})`} loading={loading}>
          {/* Item 298 (D8): a pizza única — rótulo só nas fatias de 3 % ou mais, as menores em "Outras", valor e % na legenda */}
          <PieWithLegend
            data={dadosCategoria.map(c => ({ name: c.categoria, value: c.valor }))}
            colors={tonsDoTipo('receita')}
            maxSlices={MAX_FATIAS}
            formatValue={(v) => formatCurrency(v)}
            height={isPhone ? 220 : 300}
            outerRadius={isPhone ? 75 : 110}
            legendPosition="bottom"
          />
          {foraDre > 0 && (
            <p className="text-xs text-gray-500 mt-3">Fora da DRE (aportes, empréstimos, transferências): {formatCurrency(foraDre)} — não entra na pizza nem no total.</p>
          )}
        </ChartContainer>

        {/* Gráfico de Barras */}
        <ChartContainer title="Top 5 Categorias" loading={loading}>
          <ResponsiveContainer width="100%" height={400}>
            <BarChart data={top5 as any} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis type="number" stroke="#6B7280" style={{ fontSize: '12px' }} />
              <YAxis type="category" dataKey="categoria" stroke="#6B7280" style={{ fontSize: '12px' }} width={isPhone ? 80 : 120} />
              <Tooltip formatter={(value: any) => formatCurrency(value)} content={<ChartTooltip />} />
              {/* Item 295.6: o nome da série na caixinha (antes saía "valor") — o mesmo filtro do relatório */}
              <Bar dataKey="valor" name={PAGO_FILTER_LABEL[pagoFilter]} radius={[0, 4, 4, 0]}>
                {/* Item 299 (parte 10): receita sempre na cor do tipo (antes, a cor gravada na categoria) */}
                {top5.map((_entry, index) => (
                  <Cell key={`cell-${index}`} fill={corDoTipo('receita')} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartContainer>
      </div>

      {/* Tabela de Detalhes */}
      <ChartContainer title="Detalhamento por Categoria" loading={loading}>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Categoria</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Valor</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Percentual</th>
                <th className="text-center py-3 px-4 text-sm font-semibold text-gray-700">Barra</th>
              </tr>
            </thead>
            <tbody>
              {dadosCategoria.map((cat, index) => {
                const isExpanded = expandedCategorias.has(index);
                return (
                  <React.Fragment key={index}>
                    <tr
                      className={`${linhaRelatorio('par', { clicavel: true, aberta: isExpanded })} border-b border-gray-100`}
                      onClick={() => toggleCategoria(index)}
                    >
                      <td className="py-3 px-4 text-sm text-gray-900 font-medium">
                        <div className="flex items-center gap-2">
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-gray-400 flex-shrink-0" />
                          )}
                          {cat.categoria}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-900 text-right font-medium">
                        {formatCurrency(cat.valor)}
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-600 text-right">
                        {cat.percentual.toFixed(2)}%
                      </td>
                      <td className="py-3 px-4">
                        <div className="w-full bg-gray-200 rounded-full h-2">
                          <div
                            className="h-2 rounded-full"
                            style={{ width: `${cat.percentual}%`, backgroundColor: corDoTipo('receita') }}
                          />
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className={linhaRelatorio('sub')}>
                        <td colSpan={4} className="px-4 pb-3">
                          <div className="pl-6 space-y-1.5 pt-1">
                            {cat.detalhes.length === 0 && cat.semSubcategoria === 0 ? (
                              <p className="text-xs text-gray-400 italic py-1">Sem detalhamento disponível</p>
                            ) : (
                              <>
                                {cat.detalhes.map((det, dIndex) => (
                                  <div key={dIndex} className="flex items-center justify-between text-sm py-1">
                                    {/* Item 298 (ajuste 12): Cliente › Projeto pelo vínculo do lançamento (sem "galho antigo") */}
                                    <span className="text-gray-700">{det.label}</span>
                                    <span className="text-gray-900 font-medium">{formatCurrency(det.valor)}</span>
                                  </div>
                                ))}
                                {cat.semSubcategoria > 0 && (
                                  <div className="flex items-center justify-between text-sm py-1 pt-2 mt-1 border-t border-gray-200 text-gray-400 italic">
                                    <span>+ sem subcategoria</span>
                                    <span>{formatCurrency(cat.semSubcategoria)}</span>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </ChartContainer>
    </div>
  );
};

export default ReceitaPorCategoria;