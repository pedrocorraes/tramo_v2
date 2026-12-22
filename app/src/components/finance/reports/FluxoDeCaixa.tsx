import React, { useMemo, useEffect } from 'react';
import { Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Line, ComposedChart } from 'recharts';
import ChartTooltip from '../../ui/ChartTooltip.tsx';
import { useChartInk } from '../../../hooks/useChartInk.ts';
// Item 299 (parte 10): receita no verde e despesa no vermelho das categorias; o caixa na tinta neutra
import { COR_RECEITA, COR_DESPESA } from '../../../utils/financeChartColors.ts';
import { useFluxoDeCaixa } from '../../../hooks/useFluxoDeCaixa.ts';
import LoadErrorBanner from '../../ui/LoadErrorBanner.tsx';
import { formatStoredDay } from '../../../utils/dateOnly.ts';
import { usePrinting } from '../../../hooks/usePrinting.ts';

// Item 298 (D1): o Fluxo de Caixa é por caixa — só lançamentos pagos, no dia, mês e ANO do pagamento (sem data de
// pagamento, o vencimento). Nada pago antes da data de início do controle entra; os meses inteiros anteriores a ela
// ficam marcados "antes do início" e fora do acumulado. O grupo "Fora da DRE" (aportes, retiradas, empréstimos,
// transferências) fica à parte: Receita e Despesas sem ele, uma coluna própria, e o Caixa com tudo.

// Interface atualizada: Agora recebe o ano E uma função para enviar dados
interface ReportProps {
  year: number;
  onDataUpdate?: (data: any[]) => void;
}

const FluxoDeCaixa: React.FC<ReportProps> = ({ year, onDataUpdate }) => {
  const chartInk = useChartInk(); // Item 295.6: a linha "Dinheiro em Caixa" legível no claro e no escuro
  // 13/11/2026: na impressão do navegador o gráfico é desenhado com a largura da folha A4 (180 mm ≈ 680 px), não a da tela
  const imprimindo = usePrinting();
  // a conta do Fluxo de Caixa (13/11/2026: num hook só, o mesmo da folha de impressão do "Exportar PDF")
  const { fluxoData, totais, temForaDre, temAntesDoInicio, chartData, dataInicio, error, cfgError, retry } = useFluxoDeCaixa(year);

  // 3. Prepara os dados de exportação (Excel)
  const exportData = useMemo(() => {
    return fluxoData.map(mes => ({
      'Mês': mes.mes,
      'Receita': mes.antesDoInicio ? null : mes.receitas,
      'Despesas': mes.antesDoInicio ? null : mes.despesas,
      'Resultado': mes.antesDoInicio ? null : mes.saldo,
      'Fora da DRE': mes.antesDoInicio ? null : mes.foraDre,
      'Caixa no mês': mes.antesDoInicio ? null : mes.caixaMes,
      'Dinheiro em Caixa': mes.antesDoInicio ? null : mes.saldoAcumulado
    }));
  }, [fluxoData]);

  // 4. Envia os dados para a página principal sempre que mudarem
  useEffect(() => {
    if (onDataUpdate) {
      onDataUpdate(exportData);
    }
  }, [exportData, onDataUpdate]);

  const formatCurrency = (value: number | undefined | string) => {
    if (typeof value !== 'number') return '';
    return `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
  };

  // Item 298 (D2): leitura que falhou mostra a faixa, nunca um relatório vazio
  if (error || cfgError) {
    return (
      <LoadErrorBanner
        what={[error, cfgError].filter(Boolean).join(' e ')}
        onRetry={retry}
      />
    );
  }

  const cardClass = 'bg-white rounded-lg shadow-sm border border-gray-200 p-4 text-center print:p-2 print:shadow-none';
  const valueClass = 'text-sm sm:text-xl font-bold whitespace-nowrap sm:whitespace-normal print:text-base print:whitespace-nowrap';
  // as séries do gráfico (as mesmas na tela e na folha)
  const series = [
    <CartesianGrid key="g" strokeDasharray="3 3" stroke="#f0f0f0" />,
    <XAxis key="x" dataKey="mesAbrev" stroke="#6B7280" style={{ fontSize: '12px' }} />,
    <YAxis key="y" stroke="#6B7280" style={{ fontSize: '12px' }} />,
    <Tooltip key="t" content={<ChartTooltip />} formatter={formatCurrency} />,
    <Legend key="l" wrapperStyle={{ fontSize: '12px' }} />,
    <Bar key="r" dataKey="receitas" fill={COR_RECEITA} name="Receita" radius={[4, 4, 0, 0]} isAnimationActive={!imprimindo} />,
    <Bar key="d" dataKey="despesas" fill={COR_DESPESA} name="Despesas" radius={[4, 4, 0, 0]} isAnimationActive={!imprimindo} />,
    <Line key="c" type="monotone" dataKey="saldoAcumulado" stroke={chartInk} strokeWidth={2} name="Dinheiro em Caixa" dot={{ fill: chartInk, r: 3 }} connectNulls={false} isAnimationActive={!imprimindo} />,
  ];

  return (
    <div className="space-y-6 print:space-y-4">
      <p className="text-xs text-gray-500">
        Por caixa: só o que foi pago, no mês do pagamento{dataInicio ? `, a partir de ${formatStoredDay(dataInicio)} (data de início do controle)` : ''}.
        {temForaDre ? ' Aportes, retiradas, empréstimos e transferências (Fora da DRE) ficam à parte: não entram em Receita nem em Despesas, só no Caixa.' : ''}
      </p>

      {/* Cards de Resumo */}
      <div className={`grid grid-cols-2 lg:grid-cols-3 gap-4 print:grid-cols-3 print:gap-2 ${temForaDre ? 'xl:grid-cols-6' : 'xl:grid-cols-5'}`}>
        <div className={cardClass}>
          <p className="text-xs text-gray-600 mb-2">Dinheiro em Caixa Inicial</p>
          <p className={`${valueClass} text-gray-900`}>{formatCurrency(totais.caixaInicial)}</p>
        </div>
        <div className={cardClass}>
          <p className="text-xs text-gray-600 mb-2">Receita Total</p>
          <p className={`${valueClass} text-gray-900`}>{formatCurrency(totais.totalReceitas)}</p>
        </div>
        <div className={cardClass}>
          <p className="text-xs text-gray-600 mb-2">Total Despesas</p>
          <p className={`${valueClass} text-gray-900`}>{formatCurrency(totais.totalDespesas)}</p>
        </div>
        <div className={cardClass}>
          <p className="text-xs text-gray-600 mb-2">Resultado</p>
          <p className={`${valueClass} ${totais.resultado >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {formatCurrency(totais.resultado)}
          </p>
        </div>
        {temForaDre && (
          <div className={cardClass}>
            <p className="text-xs text-gray-600 mb-2">Fora da DRE</p>
            <p className={`${valueClass} text-gray-700`}>{formatCurrency(totais.totalForaDre)}</p>
          </div>
        )}
        <div className={cardClass}>
          <p className="text-xs text-gray-600 mb-2">Dinheiro em Caixa Final</p>
          <p className={`${valueClass} ${totais.caixaFinal >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {formatCurrency(totais.caixaFinal)}
          </p>
        </div>
      </div>

      {/* Gráfico */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 print:p-2 print:shadow-none print:break-inside-avoid">
        <div className="flex items-center justify-between mb-4 print:mb-2">
          <h3 className="text-lg font-semibold text-gray-900 print:text-sm">Receitas & Despesas ({year})</h3>
        </div>
        {imprimindo ? (
          <ComposedChart data={chartData} width={660} height={280}>{series}</ComposedChart>
        ) : (
          <ResponsiveContainer width="100%" height={400}>
            <ComposedChart data={chartData}>{series}</ComposedChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Tabela Detalhada */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden print:border">
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full text-sm print:text-[10px] [&_td]:print:px-1.5 [&_td]:print:py-1 [&_th]:print:px-1.5 [&_th]:print:py-1.5 [&_td]:print:whitespace-nowrap">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 print:bg-gray-100">
                <th className="text-left py-3 px-4 font-semibold text-gray-700">Mês</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">Receita</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">Despesas</th>
                <th className="text-right py-3 px-4 font-semibold text-gray-700">Resultado</th>
                {temForaDre && <th className="text-right py-3 px-4 font-semibold text-gray-700">Fora da DRE</th>}
                {temForaDre && <th className="text-right py-3 px-4 font-semibold text-gray-700">Caixa no mês</th>}
                <th className="text-right py-3 px-4 font-semibold text-gray-700">Caixa</th>
              </tr>
            </thead>
            <tbody>
              {fluxoData.map((mes) => mes.antesDoInicio ? (
                <tr key={mes.mesNum} className="border-b border-gray-100 text-gray-400 italic">
                  <td className="py-2 px-4 font-medium">{mes.mes}</td>
                  <td className="py-2 px-4 text-right" colSpan={temForaDre ? 5 : 3}>antes do início do controle</td>
                  <td className="py-2 px-4 text-right">—</td>
                </tr>
              ) : (
                <tr key={mes.mesNum} className="border-b border-gray-100">
                  <td className="py-2 px-4 text-gray-900 font-medium">{mes.mes}</td>
                  <td className="py-2 px-4 text-right">{formatCurrency(mes.receitas)}</td>
                  <td className="py-2 px-4 text-right">{formatCurrency(mes.despesas)}</td>
                  <td className={`py-2 px-4 text-right font-medium ${mes.saldo >= 0 ? 'text-green-600' : 'text-red-600'}`}>{formatCurrency(mes.saldo)}</td>
                  {temForaDre && <td className="py-2 px-4 text-right text-gray-700">{mes.foraDre === 0 ? '—' : formatCurrency(mes.foraDre)}</td>}
                  {temForaDre && <td className={`py-2 px-4 text-right font-medium ${mes.caixaMes >= 0 ? 'text-green-600' : 'text-red-600'}`}>{formatCurrency(mes.caixaMes)}</td>}
                  <td className={`py-2 px-4 text-right font-medium ${mes.saldoAcumulado >= 0 ? 'text-green-600' : 'text-red-600'}`}>{formatCurrency(mes.saldoAcumulado)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {temAntesDoInicio && (
          <p className="px-4 py-2 text-xs text-gray-500 border-t border-gray-100">
            Os meses anteriores à data de início do controle ({dataInicio ? formatStoredDay(dataInicio) : ''}) não entram no caixa: o saldo inicial já é o dinheiro no banco nessa data. A DRE mostra o histórico deles.
          </p>
        )}
      </div>
    </div>
  );
};

export default FluxoDeCaixa;
