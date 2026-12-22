import React, { useMemo, useState, useEffect } from 'react';
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import ChartTooltip from '../../ui/ChartTooltip.tsx';
import { useChartInk } from '../../../hooks/useChartInk.ts';
// Item 299 (parte 10): receita no verde e despesa no vermelho das categorias; a meta na tinta neutra
import { COR_RECEITA, COR_DESPESA } from '../../../utils/financeChartColors.ts';
import { TrendingUp, TrendingDown, AlertTriangle } from 'lucide-react';
import { useReportData } from '../../../hooks/useReportData';
import reportService from '../../../services/reportService';
import DonutChart from './DonutChart';
import LoadErrorBanner from '../../ui/LoadErrorBanner.tsx';

// 1. Interface padronizada (Recebe ano e função de exportação)
interface ReportProps {
  year: number;
  onDataUpdate?: (data: any[]) => void;
}

const formatCurrency = (value: number | undefined): string => {
  if (typeof value !== 'number') return '';
  return `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
};

const OrcamentoGeral: React.FC<ReportProps> = ({ year, onDataUpdate }) => {
  const chartInk = useChartInk(); // Item 295.6: a linha "Meta" legível no claro e no escuro
  // 2. Hook buscando dados com office_id
  const {
    receitas,
    despesas,
    metasReceitas,
    metasDespesas,
    categoriasReceitas,
    categoriasDespesas,
    error,
    refreshData,
  } = useReportData(year);

  const [selectedCategoriaReceita, setSelectedCategoriaReceita] = useState<string | null>(null);
  const [selectedCategoriaDespesa, setSelectedCategoriaDespesa] = useState<string | null>(null);

  const currentMonth = new Date().getMonth() + 1;
  const isCurrentYear = year === new Date().getFullYear();

  // --- CORREÇÃO AQUI ---
  // Removemos o argumento 'receita' e 'despesa' que estava sobrando
  // Item 298 (D5, R5-23): realizado pelos pagos na data do pagamento; o filtro de categoria vale pela categoria raiz
  const orcamentoReceitasMes = useMemo(() => {
    return reportService.calcularMetaVsRealizadoPorMes(
      metasReceitas,
      receitas,
      year,
      selectedCategoriaReceita, // Passamos direto a categoria opcional
      categoriasReceitas
    );
  }, [metasReceitas, receitas, year, selectedCategoriaReceita, categoriasReceitas]);

  const orcamentoDespesasMes = useMemo(() => {
    return reportService.calcularMetaVsRealizadoPorMes(
      metasDespesas,
      despesas,
      year,
      selectedCategoriaDespesa, // Passamos direto a categoria opcional
      categoriasDespesas
    );
  }, [metasDespesas, despesas, year, selectedCategoriaDespesa, categoriasDespesas]);
  // ---------------------

  // Item 298 (R5-23): os totais vão até o mês atual (no ano corrente) — somar a meta dos meses futuros fazia o % cair
  // sem motivo; a meta dos meses que ainda vêm fica numa linha à parte. Ajuste 5: sem meta no mês não há % — o mês
  // sem meta fica fora do total e do %, e o realizado dele vai numa nota ("fora do %")
  const ateOMes = isCurrentYear ? currentMonth : 12;
  const somarTotais = (meses: typeof orcamentoReceitasMes) => {
    const decorridos = meses.filter(m => m.mesNum <= ateOMes);
    const comMeta = decorridos.filter(m => m.temMeta);
    const semMeta = decorridos.filter(m => !m.temMeta);
    const futuros = meses.filter(m => m.mesNum > ateOMes && m.temMeta);
    const orcadoTotal = comMeta.reduce((sum, m) => sum + m.orcado, 0);
    const realizadoTotal = comMeta.reduce((sum, m) => sum + m.realizado, 0);
    const diferenca = realizadoTotal - orcadoTotal;
    const percentual = orcadoTotal > 0 ? (realizadoTotal / orcadoTotal) * 100 : 0;
    const metaGeralNaoDividida = comMeta.some(m => m.metaGeralNaoDividida);
    const orcadoFuturo = futuros.reduce((sum, m) => sum + m.orcado, 0);
    return {
      orcadoTotal, realizadoTotal, diferenca, percentual, metaGeralNaoDividida, orcadoFuturo,
      temMeta: comMeta.length > 0,
      mesesSemMeta: semMeta.map(m => m.mesAbrev),
      realizadoSemMeta: semMeta.reduce((sum, m) => sum + m.realizado, 0),
    };
  };
  // Item 298 (ajuste 5): no gráfico a linha da meta só existe nos meses com meta
  const linhaMeta = (meses: typeof orcamentoReceitasMes) => meses.map(m => ({ ...m, orcado: m.temMeta ? m.orcado : null }));
  const totaisReceitas = useMemo(() => somarTotais(orcamentoReceitasMes), [orcamentoReceitasMes, ateOMes]); // eslint-disable-line react-hooks/exhaustive-deps
  const totaisDespesas = useMemo(() => somarTotais(orcamentoDespesasMes), [orcamentoDespesasMes, ateOMes]); // eslint-disable-line react-hooks/exhaustive-deps
  const rotuloPeriodo = isCurrentYear ? `até ${orcamentoReceitasMes[currentMonth - 1]?.mes || ''}` : 'no ano';

  // 3. Preparação de dados para EXPORTAÇÃO (Excel)
  const exportData = useMemo(() => {
    const receitasExport = orcamentoReceitasMes.map(m => ({
      'Tipo': 'Receita',
      'Mes': m.mes,
      'Meta': m.orcado,
      'Realizado': m.realizado,
      'Diferenca': m.diferenca,
      '% Atingido': (m.percentual / 100)
    }));

    const despesasExport = orcamentoDespesasMes.map(m => ({
      'Tipo': 'Despesa',
      'Mes': m.mes,
      'Meta': m.orcado,
      'Realizado': m.realizado,
      'Diferenca': m.diferenca,
      '% Atingido': (m.percentual / 100)
    }));

    return [...receitasExport, ...despesasExport];
  }, [orcamentoReceitasMes, orcamentoDespesasMes]);

  // 4. Envia dados para o pai
  useEffect(() => {
    if (onDataUpdate) {
      onDataUpdate(exportData);
    }
  }, [exportData, onDataUpdate]);

  const isFutureMonth = (mesNum: number): boolean => {
    return isCurrentYear && mesNum > currentMonth;
  };

  const getReceitaStatusColor = (percentual: number, orcado: number) => {
    if (orcado === 0) return 'text-gray-400';
    if (percentual >= 100) return 'text-green-600';
    if (percentual >= 90) return 'text-amber-600';
    return 'text-red-600';
  };

  const getDespesaStatusColor = (percentual: number, orcado: number) => {
    if (orcado === 0) return 'text-gray-400';
    if (percentual <= 90) return 'text-green-600';
    if (percentual <= 100) return 'text-amber-600';
    return 'text-red-600';
  };

  const getReceitaStatusIcon = (percentual: number, orcado: number) => {
    if (orcado === 0) return null;
    if (percentual >= 100) return <TrendingUp className="w-3 h-3" />;
    if (percentual >= 90) return <AlertTriangle className="w-3 h-3" />;
    return <TrendingDown className="w-3 h-3" />;
  };

  const getDespesaStatusIcon = (percentual: number, orcado: number) => {
    if (orcado === 0) return null;
    if (percentual <= 90) return <TrendingDown className="w-3 h-3" />;
    if (percentual <= 100) return <AlertTriangle className="w-3 h-3" />;
    return <TrendingUp className="w-3 h-3" />;
  };

  // Item 298 (D2): leitura que falhou mostra a faixa, nunca um relatório vazio
  if (error) return <LoadErrorBanner what={error} onRetry={refreshData} />;

  return (
    <div className="space-y-6 print:space-y-4">
      {/* Legenda de Status */}
      {/* Item 283.8: a legenda quebra linha no celular (as etiquetas saíam cortadas) */}
      <div className="flex justify-between items-center print:hidden">
        <div className="flex flex-wrap md:flex-nowrap items-center gap-4">
          <div className="flex flex-wrap md:flex-nowrap items-center gap-2 text-xs text-gray-500">
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-green-50 text-green-600">
              <TrendingUp className="w-3 h-3" /> Meta atingida
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-50 text-amber-600">
              <AlertTriangle className="w-3 h-3" /> Alerta (90-100%)
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-50 text-red-600">
              <TrendingDown className="w-3 h-3" /> Abaixo da meta
            </span>
            {/* Item 298 (ajuste 5): sem meta no mês não há % — o programado é informação própria, nunca meta */}
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-gray-100 text-gray-600">
              Sem meta — o mês fica fora do %
            </span>
          </div>
        </div>
      </div>

      {/* Item 283.8: os dois blocos um embaixo do outro no celular e no computador estreito (lado a lado a partir de 1280 px) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:gap-6 print:grid-cols-2 print:gap-4">
        {/* BLOCO RECEITAS */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6 print:border print:shadow-none">
          <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-0 mb-4 sm:mb-6">
            <h3 className="text-lg font-semibold text-gray-900">Receita</h3>
            <select
              value={selectedCategoriaReceita || ''}
              onChange={(e) => setSelectedCategoriaReceita(e.target.value || null)}
              className="w-full sm:w-auto text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white focus:ring-2 focus:ring-primary-500 focus:border-primary-500 print:hidden"
            >
              <option value="">Todas as categorias</option>
              {categoriasReceitas.filter(cat => !cat.parent_id).map((cat) => (
                <option key={cat.id} value={cat.id}>{cat.name}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-6 mb-6">
            <div className="flex-shrink-0">
              <DonutChart
                percentage={totaisReceitas.percentual}
                color={COR_RECEITA}
                label={selectedCategoriaReceita
                  ? categoriasReceitas.find(c => c.id === selectedCategoriaReceita)?.name || 'Categoria'
                  : 'Receita - % da Meta'}
                size={160}
              />
            </div>

            <div className="w-full sm:w-auto sm:flex-1 space-y-2 sm:space-y-3">
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-600 mb-1">Meta de Receita ({rotuloPeriodo})</p>
                {/* Item 298 (ajuste 5): sem meta não há meta nem % — o programado não entra aqui */}
                <p className={`text-lg font-bold ${totaisReceitas.temMeta ? 'text-gray-900' : 'text-gray-500'}`}>
                  {totaisReceitas.temMeta ? formatCurrency(totaisReceitas.orcadoTotal) : 'Sem meta'}
                </p>
                {totaisReceitas.orcadoFuturo > 0 && <p className="text-[11px] text-gray-500 mt-1">Meses que ainda vêm: {formatCurrency(totaisReceitas.orcadoFuturo)}</p>}
                {totaisReceitas.metaGeralNaoDividida && <p className="text-[11px] text-amber-700 mt-1">Meta geral do mês (não dividida por categoria)</p>}
                {totaisReceitas.temMeta && totaisReceitas.mesesSemMeta.length > 0 && <p className="text-[11px] text-gray-500 mt-1">Sem meta em {totaisReceitas.mesesSemMeta.join(', ')} — fora do total e do %</p>}
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-600 mb-1">Realizado{totaisReceitas.mesesSemMeta.length > 0 && totaisReceitas.temMeta ? ' nos meses com meta' : ''} ({rotuloPeriodo})</p>
                <p className="text-lg font-bold text-gray-900">{formatCurrency(totaisReceitas.temMeta ? totaisReceitas.realizadoTotal : totaisReceitas.realizadoSemMeta)}</p>
                {totaisReceitas.temMeta && totaisReceitas.realizadoSemMeta > 0 && <p className="text-[11px] text-gray-500 mt-1">Nos meses sem meta: {formatCurrency(totaisReceitas.realizadoSemMeta)} (fora do %)</p>}
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-600 mb-1">Diferença (R$)</p>
                <p className={`text-lg font-bold ${totaisReceitas.diferenca >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {formatCurrency(totaisReceitas.diferenca)}
                </p>
              </div>
            </div>
          </div>

          <div className="mb-4">
            <ResponsiveContainer width="100%" height={250}>
              <ComposedChart data={linhaMeta(orcamentoReceitasMes)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="mesAbrev" stroke="#6B7280" style={{ fontSize: '11px' }} />
                <YAxis stroke="#6B7280" style={{ fontSize: '11px' }} />
                <Tooltip
                  content={<ChartTooltip />}
                  formatter={(value: any) => formatCurrency(Number(value))}
                />
                <Bar dataKey="realizado" fill={COR_RECEITA} name="Realizado" radius={[4, 4, 0, 0]} />
                <Line
                  type="monotone"
                  dataKey="orcado"
                  stroke={chartInk}
                  strokeWidth={2}
                  name="Meta"
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-2 px-2 text-xs font-semibold text-gray-700">Mês</th>
                  <th className="text-right py-2 px-2 text-xs font-semibold text-gray-700">Meta</th>
                  <th className="text-right py-2 px-2 text-xs font-semibold text-gray-700">Realizado</th>
                  <th className="text-right py-2 px-2 text-xs font-semibold text-gray-700">Diferença</th>
                  <th className="text-center py-2 px-2 text-xs font-semibold text-gray-700">%</th>
                </tr>
              </thead>
              <tbody>
                {orcamentoReceitasMes.map((mes) => {
                  const isFuture = isFutureMonth(mes.mesNum);
                  const statusColor = isFuture ? 'text-gray-400' : getReceitaStatusColor(mes.percentual, mes.orcado);
                  const statusIcon = isFuture ? null : getReceitaStatusIcon(mes.percentual, mes.orcado);

                  return (
                    <tr key={mes.mesNum} className={`border-b border-gray-100 ${isFuture ? '' : 'hover:bg-gray-50'}`}>
                      <td className={`py-2 px-2 font-medium ${isFuture ? 'text-gray-400' : 'text-gray-900'}`}>{mes.mes}</td>
                      <td className={`py-2 px-2 text-right ${isFuture ? 'text-gray-400' : 'text-gray-900'}`}>
                        {/* Item 298 (ajuste 5): mês sem meta mostra "Sem meta" e fica sem diferença nem % */}
                        {mes.temMeta ? formatCurrency(mes.orcado) : <span className="text-gray-400">Sem meta</span>}
                      </td>
                      <td className={`py-2 px-2 text-right ${isFuture ? 'text-gray-400' : 'text-gray-900'}`}>{formatCurrency(mes.realizado)}</td>
                      <td className={`py-2 px-2 text-right font-medium ${statusColor}`}>{mes.temMeta ? formatCurrency(mes.diferenca) : '—'}</td>
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-1 w-16 justify-end">
                          {mes.temMeta && statusIcon}
                          <span className={`text-xs ${statusColor}`}>{mes.temMeta ? `${mes.percentual.toFixed(0)}%` : '—'}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* BLOCO DESPESAS */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6 print:border print:shadow-none">
          <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-0 mb-4 sm:mb-6">
            <h3 className="text-lg font-semibold text-gray-900">Despesas</h3>
            <select
              value={selectedCategoriaDespesa || ''}
              onChange={(e) => setSelectedCategoriaDespesa(e.target.value || null)}
              className="w-full sm:w-auto text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white focus:ring-2 focus:ring-red-500 focus:border-red-500 print:hidden"
            >
              <option value="">Todas as categorias</option>
              {categoriasDespesas.filter(cat => !cat.parent_id).map((cat) => (
                <option key={cat.id} value={cat.id}>{cat.name}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-6 mb-6">
            <div className="flex-shrink-0">
              <DonutChart
                percentage={totaisDespesas.percentual}
                color={COR_DESPESA}
                label={selectedCategoriaDespesa
                  ? categoriasDespesas.find(c => c.id === selectedCategoriaDespesa)?.name || 'Categoria'
                  : 'Despesas - % da Meta'}
                size={160}
              />
            </div>

            <div className="w-full sm:w-auto sm:flex-1 space-y-2 sm:space-y-3">
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-600 mb-1">Meta de Despesas ({rotuloPeriodo})</p>
                {/* Item 298 (ajuste 5): sem meta não há meta nem % — o programado não entra aqui */}
                <p className={`text-lg font-bold ${totaisDespesas.temMeta ? 'text-gray-900' : 'text-gray-500'}`}>
                  {totaisDespesas.temMeta ? formatCurrency(totaisDespesas.orcadoTotal) : 'Sem meta'}
                </p>
                {totaisDespesas.orcadoFuturo > 0 && <p className="text-[11px] text-gray-500 mt-1">Meses que ainda vêm: {formatCurrency(totaisDespesas.orcadoFuturo)}</p>}
                {totaisDespesas.metaGeralNaoDividida && <p className="text-[11px] text-amber-700 mt-1">Meta geral do mês (não dividida por categoria)</p>}
                {totaisDespesas.temMeta && totaisDespesas.mesesSemMeta.length > 0 && <p className="text-[11px] text-gray-500 mt-1">Sem meta em {totaisDespesas.mesesSemMeta.join(', ')} — fora do total e do %</p>}
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-600 mb-1">Realizado{totaisDespesas.mesesSemMeta.length > 0 && totaisDespesas.temMeta ? ' nos meses com meta' : ''} ({rotuloPeriodo})</p>
                <p className="text-lg font-bold text-gray-900">{formatCurrency(totaisDespesas.temMeta ? totaisDespesas.realizadoTotal : totaisDespesas.realizadoSemMeta)}</p>
                {totaisDespesas.temMeta && totaisDespesas.realizadoSemMeta > 0 && <p className="text-[11px] text-gray-500 mt-1">Nos meses sem meta: {formatCurrency(totaisDespesas.realizadoSemMeta)} (fora do %)</p>}
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-600 mb-1">Diferença (R$)</p>
                <p className={`text-lg font-bold ${totaisDespesas.diferenca <= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {formatCurrency(totaisDespesas.diferenca)}
                </p>
              </div>
            </div>
          </div>

          <div className="mb-4">
            <ResponsiveContainer width="100%" height={250}>
              <ComposedChart data={linhaMeta(orcamentoDespesasMes)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="mesAbrev" stroke="#6B7280" style={{ fontSize: '11px' }} />
                <YAxis stroke="#6B7280" style={{ fontSize: '11px' }} />
                <Tooltip
                  content={<ChartTooltip />}
                  formatter={(value: any) => formatCurrency(Number(value))}
                />
                <Bar dataKey="realizado" fill={COR_DESPESA} name="Realizado" radius={[4, 4, 0, 0]} />
                <Line
                  type="monotone"
                  dataKey="orcado"
                  stroke={chartInk}
                  strokeWidth={2}
                  name="Meta"
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-2 px-2 text-xs font-semibold text-gray-700">Mês</th>
                  <th className="text-right py-2 px-2 text-xs font-semibold text-gray-700">Meta</th>
                  <th className="text-right py-2 px-2 text-xs font-semibold text-gray-700">Realizado</th>
                  <th className="text-right py-2 px-2 text-xs font-semibold text-gray-700">Diferença</th>
                  <th className="text-center py-2 px-2 text-xs font-semibold text-gray-700">%</th>
                </tr>
              </thead>
              <tbody>
                {orcamentoDespesasMes.map((mes) => {
                  const isFuture = isFutureMonth(mes.mesNum);
                  const statusColor = isFuture ? 'text-gray-400' : getDespesaStatusColor(mes.percentual, mes.orcado);
                  const statusIcon = isFuture ? null : getDespesaStatusIcon(mes.percentual, mes.orcado);

                  return (
                    <tr key={mes.mesNum} className={`border-b border-gray-100 ${isFuture ? '' : 'hover:bg-gray-50'}`}>
                      <td className={`py-2 px-2 font-medium ${isFuture ? 'text-gray-400' : 'text-gray-900'}`}>{mes.mes}</td>
                      <td className={`py-2 px-2 text-right ${isFuture ? 'text-gray-400' : 'text-gray-900'}`}>
                        {/* Item 298 (ajuste 5): mês sem meta mostra "Sem meta" e fica sem diferença nem % */}
                        {mes.temMeta ? formatCurrency(mes.orcado) : <span className="text-gray-400">Sem meta</span>}
                      </td>
                      <td className={`py-2 px-2 text-right ${isFuture ? 'text-gray-400' : 'text-gray-900'}`}>{formatCurrency(mes.realizado)}</td>
                      <td className={`py-2 px-2 text-right font-medium ${statusColor}`}>{mes.temMeta ? formatCurrency(mes.diferenca) : '—'}</td>
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-1 w-16 justify-end">
                          {mes.temMeta && statusIcon}
                          <span className={`text-xs ${statusColor}`}>{mes.temMeta ? `${mes.percentual.toFixed(0)}%` : '—'}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrcamentoGeral;