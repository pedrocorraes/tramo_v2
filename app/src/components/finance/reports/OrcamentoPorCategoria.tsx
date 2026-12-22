import React, { useMemo, useEffect } from 'react';
import { useIsPhone } from '../../../hooks/useIsMobile.ts';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import ChartTooltip from '../../ui/ChartTooltip.tsx';
import { COR_NEUTRA, corDoTipo } from '../../../utils/financeChartColors.ts';
import { Target } from 'lucide-react';
import { useReportData } from '../../../hooks/useReportData';
import reportService from '../../../services/reportService';
import MetricCard from './MetricCard';
import ChartContainer from './ChartContainer';
import EmptyState from './EmptyState';
import LoadErrorBanner from '../../ui/LoadErrorBanner.tsx';

// 1. Interface Padronizada
interface ReportProps {
  year: number;
  onDataUpdate?: (data: any[]) => void;
}

const OrcamentoPorCategoria: React.FC<ReportProps> = ({ year, onDataUpdate }) => {
  // Item 283.8: medidas de celular no gráfico (no computador continuam as de sempre)
  const isPhone = useIsPhone();
  // 2. Usa o ano da prop
  const {
    receitas,
    despesas,
    metasReceitas,
    metasDespesas,
    categoriasReceitas,
    categoriasDespesas,
    loading,
    error,
    refreshData
  } = useReportData(year);

  // Item 298 (ajuste 5): compara as METAS POR CATEGORIA (a soma dos meses do período, definidas em Orçamento) com o
  // realizado — pagos pela data do pagamento nos mesmos meses. Categoria sem meta não aparece; a meta geral (um valor só
  // para o mês) não se divide por categoria e fica fora; o programado é informação própria, nunca meta (desfaz o R5-22,
  // que comparava com o programado). No ano corrente o período vai até o mês atual (a mesma régua do Orçamento Geral).
  const currentMonth = new Date().getMonth() + 1;
  const isCurrentYear = year === new Date().getFullYear();
  const ateOMes = isCurrentYear ? currentMonth : 12;
  const MESES_ABREV = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const rotuloPeriodo = isCurrentYear ? `até ${MESES_ABREV[currentMonth - 1]}` : 'do ano';
  const dados = useMemo(() => {
    const r = reportService.compararMetasPorCategoria(metasReceitas, receitas, categoriasReceitas, year, ateOMes);
    const d = reportService.compararMetasPorCategoria(metasDespesas, despesas, categoriasDespesas, year, ateOMes);
    return [...r, ...d].sort((a, b) => b.orcado - a.orcado);
  }, [metasReceitas, metasDespesas, receitas, despesas, categoriasReceitas, categoriasDespesas, year, ateOMes]);

  const despesasAcima = useMemo(() => dados.filter(d => d.tipo === 'despesa' && d.percentual > 100).length, [dados]);
  const receitasAbaixo = useMemo(() => dados.filter(d => d.tipo === 'receita' && d.percentual < 100).length, [dados]);

  // 3. Prepara dados para exportação
  const exportData = useMemo(() => {
    return dados.map(d => ({
      'Categoria': d.categoria,
      'Meses com meta': d.meses.join(', '),
      'Meta': d.orcado,
      'Realizado': d.realizado,
      'Diferença': d.diferenca,
      'Percentual': (d.percentual / 100) // Formato decimal para Excel
    }));
  }, [dados]);

  // 4. Envia para o pai
  useEffect(() => {
    if (onDataUpdate) {
      onDataUpdate(exportData);
    }
  }, [exportData, onDataUpdate]);

  // CORREÇÃO: Formatador tipado corretamente
  const formatCurrency = (value: number | string | undefined | unknown) => {
    if (typeof value !== 'number') return '';
    return `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
  };

  // Item 298 (D2): leitura que falhou mostra a faixa, nunca um relatório vazio
  if (error) return <LoadErrorBanner what={error} onRetry={refreshData} />;

  if (dados.length === 0 && !loading) {
    return <EmptyState message="Nenhuma meta por categoria neste ano" description="Defina metas por categoria em Orçamento. A meta geral (um valor só para o mês) não se divide por categoria e não entra aqui; o programado é informação própria, não meta." />;
  }

  return (
    <div className="space-y-6 print:space-y-4">
      <p className="text-xs text-gray-500">
        Meta = a soma das metas por categoria dos meses {rotuloPeriodo} (definidas em Orçamento). Realizado = só o que foi pago, pela data do pagamento, nos meses em que a categoria tem meta (os outros ficam fora do %). Categoria sem meta não aparece; a meta geral do mês não se divide por categoria e fica fora.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 print:grid-cols-3 print:gap-4">
        <MetricCard
          title="Categorias com meta"
          value={dados.length.toString()}
          icon={Target}
          iconColor="text-primary-600"
          iconBgColor="bg-primary-100"
        />
        <MetricCard
          title="Despesas acima da meta"
          value={despesasAcima.toString()}
          icon={Target}
          iconColor="text-red-600"
          iconBgColor="bg-red-100"
          subtitle="Categorias de despesa que passaram da meta"
        />
        <MetricCard
          title="Receitas abaixo da meta"
          value={receitasAbaixo.toString()}
          icon={Target}
          iconColor="text-amber-600"
          iconBgColor="bg-amber-100"
          subtitle="Categorias de receita que ainda não chegaram à meta"
        />
      </div>

      <ChartContainer
        title="Meta vs Realizado por Categoria"
        loading={loading}
      >
        <ResponsiveContainer width="100%" height={isPhone ? 360 : 500}>
          <BarChart data={dados} layout="vertical" margin={isPhone ? { top: 5, right: 8, left: 0, bottom: 5 } : { top: 5, right: 30, left: 20, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis type="number" stroke="#6B7280" style={{ fontSize: '12px' }} />
            {/* Aumentei a largura do YAxis para caber nomes longos de categoria */}
            <YAxis type="category" dataKey="categoria" stroke="#6B7280" style={{ fontSize: '11px' }} width={isPhone ? 96 : 180} />
            <Tooltip formatter={(value: any) => formatCurrency(value)} content={<ChartTooltip />} />
            {/* Item 299 (parte 10): a meta na cor neutra; o realizado na cor do tipo — receita verde, despesa vermelha
                (antes verde/vermelho queria dizer "dentro/fora da meta", e uma despesa dentro da meta saía verde). Dentro ou
                fora da meta: os cartões de cima e o percentual no Detalhamento, embaixo. */}
            <Bar dataKey="orcado" fill={COR_NEUTRA} name="Meta" radius={[0, 4, 4, 0]} />
            <Bar dataKey="realizado" name="Realizado" radius={[0, 4, 4, 0]}>
              {dados.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={corDoTipo(entry.tipo === 'receita' ? 'receita' : 'despesa')} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 mt-2 text-xs text-gray-600">
          <li className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: COR_NEUTRA }} />Meta</li>
          <li className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: corDoTipo('receita') }} />Realizado — receita</li>
          <li className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: corDoTipo('despesa') }} />Realizado — despesa</li>
        </ul>
      </ChartContainer>

      <ChartContainer title="Detalhamento" loading={loading}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 print:bg-gray-100">
                <th className="text-left py-3 px-4 font-semibold text-gray-700">Categoria</th>
                <th className="text-left py-3 px-4 font-semibold text-gray-700" title="Os meses em que a categoria tem meta — o realizado conta só neles">Meses com meta</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">Meta</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">Realizado</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">Diferença</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">%</th>
              </tr>
            </thead>
            <tbody>
              {dados.map((d, index) => (
                <tr key={`${d.tipo}-${d.categoriaId}-${index}`} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-3 px-4 text-gray-900 font-medium">{d.categoria}</td>
                  <td className="py-3 px-4 text-gray-600 text-xs">{d.meses.join(', ')}</td>
                  <td className="py-3 px-4 text-gray-600 text-right">
                    {formatCurrency(d.orcado)}
                  </td>
                  <td className="py-3 px-4 text-gray-900 text-right font-medium">
                    {formatCurrency(d.realizado)}
                  </td>
                  <td className={`py-3 px-4 text-right font-medium ${
                    (d.tipo === 'receita' ? d.diferenca < 0 : d.diferenca > 0) ? 'text-red-600' : 'text-green-600'
                  }`}>
                    {formatCurrency(d.diferenca)}
                  </td>
                  <td className={`py-3 px-4 text-right font-semibold ${
                    (d.tipo === 'receita' ? d.percentual < 100 : d.percentual > 100) ? 'text-red-600' : 'text-green-600'
                  }`}>
                    {d.percentual.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartContainer>
    </div>
  );
};

export default OrcamentoPorCategoria;