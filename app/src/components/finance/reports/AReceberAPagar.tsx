import React, { useMemo, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import ChartTooltip from '../../ui/ChartTooltip.tsx';
// Item 299 (parte 10)
import { COR_RECEITA, COR_DESPESA } from '../../../utils/financeChartColors.ts';
import { useReportData } from '../../../hooks/useReportData';
import reportService from '../../../services/reportService';
import LoadErrorBanner from '../../ui/LoadErrorBanner.tsx';
import { localISODate } from '../../../utils/dateOnly.ts';
import { dataDeVencimento, vencimentoNoAno } from '../../../utils/dataDeCaixa.ts';

// Item 298 (D1): "A Receber & A Pagar" é o que VAI ACONTECER — só os lançamentos pendentes, pelo vencimento. O que já
// foi pago está no Fluxo de Caixa (os cartões "Recebidos"/"Pagas" e a rosca "% recebido" saíram daqui).

// 1. Interface padronizada (Recebe ano e função de exportação)
interface ReportProps {
  year: number;
  onDataUpdate?: (data: any[]) => void;
}

const AReceberAPagar: React.FC<ReportProps> = ({ year, onDataUpdate }) => {
  // 2. Removemos useReportYear e usamos a prop 'year'
  const { receitas, despesas, error, refreshData } = useReportData(year);
  const hoje = localISODate();

  const pendenciasMes = useMemo(() => {
    // CORREÇÃO DE TIPAGEM 1: Forçamos a tipagem com 'as any[]'
    return reportService.calcularPendenciasPorMes(receitas as any[], despesas as any[], year);
  }, [receitas, despesas, year]);

  const totaisReceitas = useMemo(() => {
    const pendentes = receitas.filter(r => !r.pago && vencimentoNoAno(r, year));
    const vencido = pendentes.filter(r => dataDeVencimento(r) < hoje).reduce((sum, r) => sum + Number(r.valor), 0);
    const aVencer = pendentes.filter(r => dataDeVencimento(r) >= hoje).reduce((sum, r) => sum + Number(r.valor), 0);
    return { total: vencido + aVencer, vencido, aVencer, quantidade: pendentes.length };
  }, [receitas, year, hoje]);

  const totaisDespesas = useMemo(() => {
    const pendentes = despesas.filter(d => !d.pago && vencimentoNoAno(d, year));
    const vencido = pendentes.filter(d => dataDeVencimento(d) < hoje).reduce((sum, d) => sum + Number(d.valor), 0);
    const aVencer = pendentes.filter(d => dataDeVencimento(d) >= hoje).reduce((sum, d) => sum + Number(d.valor), 0);
    return { total: vencido + aVencer, vencido, aVencer, quantidade: pendentes.length };
  }, [despesas, year, hoje]);

  // 3. Preparação de dados para EXPORTAÇÃO (Excel)
  const exportData = useMemo(() => {
    return [
      { Categoria: 'RECEITAS', 'Status': 'A Receber', Valor: totaisReceitas.total },
      { Categoria: 'RECEITAS', 'Status': 'Vencido', Valor: totaisReceitas.vencido },
      { Categoria: 'DESPESAS', 'Status': 'A Pagar', Valor: totaisDespesas.total },
      { Categoria: 'DESPESAS', 'Status': 'Vencido', Valor: totaisDespesas.vencido },
    ];
  }, [totaisReceitas, totaisDespesas]);

  // 4. Envia dados para o pai
  useEffect(() => {
    if (onDataUpdate) {
      onDataUpdate(exportData);
    }
  }, [exportData, onDataUpdate]);

  // CORREÇÃO DE TIPAGEM 2: Formatador aceita undefined
  const formatCurrency = (value: number | undefined | string) => {
    if (typeof value !== 'number') return '';
    return `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
  };

  // Item 298 (D2): leitura que falhou mostra a faixa, nunca um relatório vazio
  if (error) return <LoadErrorBanner what={error} onRetry={refreshData} />;

  const bloco = (
    titulo: string,
    totais: { total: number; vencido: number; aVencer: number; quantidade: number },
    rotulo: string,
    cor: string,
    dataKey: 'aReceber' | 'aPagar',
    nomeBarra: string,
    tituloGrafico: string,
  ) => (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6 print:border print:shadow-none">
      <h3 className="text-lg font-semibold text-gray-900 mb-6 border-b pb-2">{titulo}</h3>

      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3 sm:gap-4 mb-4 sm:mb-6">
        <div className="flex items-baseline justify-between gap-2 sm:block sm:text-center">
          <p className="text-xs text-gray-600 mb-1">{rotulo}</p>
          <p className="text-lg font-bold text-gray-900">{formatCurrency(totais.total)}</p>
        </div>
        <div className="flex items-baseline justify-between gap-2 sm:block sm:text-center">
          <p className="text-xs text-gray-600 mb-1">Vencido</p>
          <p className={`text-lg font-bold ${totais.vencido > 0 ? 'text-red-600' : 'text-gray-900'}`}>{formatCurrency(totais.vencido)}</p>
        </div>
        <div className="flex items-baseline justify-between gap-2 sm:block sm:text-center">
          <p className="text-xs text-gray-600 mb-1">A vencer</p>
          <p className="text-lg font-bold text-gray-900">{formatCurrency(totais.aVencer)}</p>
        </div>
      </div>
      <p className="text-xs text-gray-500 mb-4">
        {totais.quantidade === 0
          ? `Nenhum lançamento pendente em ${year}.`
          : `${totais.quantidade} ${totais.quantidade === 1 ? 'lançamento pendente' : 'lançamentos pendentes'} em ${year}, pelo vencimento.`}
      </p>

      <div>
        <h4 className="text-sm font-semibold text-gray-700 mb-3">{tituloGrafico}</h4>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={pendenciasMes}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="mesAbrev" stroke="#6B7280" style={{ fontSize: '11px' }} />
            <YAxis stroke="#6B7280" style={{ fontSize: '11px' }} />
            <Tooltip
              content={<ChartTooltip />}
              formatter={formatCurrency}
            />
            <Bar dataKey={dataKey} fill={cor} name={nomeBarra} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );

  return (
    <div className="space-y-6 print:space-y-4">
      <p className="text-xs text-gray-500">
        Só o que ainda não foi pago, pelo vencimento. O que já foi recebido ou pago está no Fluxo de Caixa.
      </p>
      {/* Container Principal dividido em 2 colunas — Item 283.8: um embaixo do outro no celular e no computador estreito
          (lado a lado só a partir de 1280 px; abaixo disso os valores encavalavam) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:gap-6 print:grid-cols-2 print:gap-4">
        {bloco('Receitas', totaisReceitas, 'A Receber', COR_RECEITA, 'aReceber', 'A Receber', 'Previsão de Recebimentos')}
        {bloco('Despesas', totaisDespesas, 'A Pagar', COR_DESPESA, 'aPagar', 'A Pagar', 'Previsão de Pagamentos')}
      </div>
    </div>
  );
};

export default AReceberAPagar;
