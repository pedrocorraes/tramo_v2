import React, { useMemo, useState } from 'react';
import { ChevronDown, PieChart } from 'lucide-react';
import { endOfMonth, startOfMonth } from 'date-fns';
import LoadErrorBanner from '../ui/LoadErrorBanner.tsx';
import { useHoursByType } from '../../hooks/useHoursByType.ts';
import { useHoursTypeColorVars } from '../../hooks/useHoursTypeColorVars.ts';
import { costsByType, summarizeHoursByType, totalTypeMinutes } from '../../utils/hoursByType.ts';
import { avisoSemValorNaData, valorHoraNaData, type HourlyRatePeriod } from '../../utils/valorHoraPeriodo.ts';
import { HOURS_TYPE_HINT, HoursByTypeDetail, HoursTypeBar, HoursTypeLegend } from './HoursByType.tsx';
import TaskWindowLayer from './TaskWindowLayer.tsx';

// Item 287 — no desempenho de uma pessoa (Equipe → Ver Desempenho e Horas; Meu Perfil → desempenho): as horas do mês
// em projetos, no Escritório e em avulsas, com a %, e o detalhe ao abrir. Horas: todos os planos (captura); custo por
// tipo só com a análise de horas (time_cost_analysis, Pro+) e o valor/hora da pessoa — a mesma regra do "Custo do período".
// Ajuste B: o detalhe abre projeto e setor com as tarefas; tocar numa tarefa abre a janela da tarefa (aba Tempo) por cima
// do desempenho (z-[9999]); ao fechar, as horas são lidas de novo.
// Valor/hora por período (Bloco 34): o custo é registro a registro, pelo valor/hora da pessoa na data de cada um
// (utils/valorHoraPeriodo.ts); 0 ou vazio = "sem valor/hora", nunca R$ 0,00.

interface Props {
  personId: string;
  month: Date;
  /** o valor/hora de hoje da pessoa (profiles.valor_hora) — vale quando ela não tem nenhum período */
  valorHora: number | null;
  /** Bloco 34: os períodos da pessoa (vazio = sem período, usa valorHora); undefined = o histórico ainda está sendo
   *  lido (o custo espera); null = o histórico não pôde ser lido (o custo não aparece, com o aviso) */
  periodos?: HourlyRatePeriod[] | null;
  showCost: boolean;
}

const HoursByTypeSection: React.FC<Props> = ({ personId, month, valorHora, periodos, showCost }) => {
  const [open, setOpen] = useState(false);
  const colorVars = useHoursTypeColorVars();
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const { loading, error, logs, reload } = useHoursByType({ personId, from: startOfMonth(month), to: endOfMonth(month) });
  const summary = useMemo(() => summarizeHoursByType(logs), [logs]);
  const total = totalTypeMinutes(summary.minutes);
  const historyFailed = periodos === null;
  const typeCosts = useMemo(
    () => (showCost && Array.isArray(periodos) ? costsByType(logs, (_, dia) => valorHoraNaData(periodos, valorHora, dia)) : null),
    [showCost, logs, periodos, valorHora]
  );

  return (
    <div className="mb-6 rounded-xl border border-primary-100 bg-white p-4 shadow-sm" title={HOURS_TYPE_HINT} style={colorVars}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-primary-600">
          <PieChart size={14} />
          <span className="text-[10px] font-bold uppercase">Onde foi o tempo</span>
        </div>
        {!error && !loading && total > 0 && (
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex items-center gap-1 text-xs font-medium text-primary-700 hover:underline">
            {open ? 'Esconder detalhe' : 'Ver detalhe'}
            <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>
      {error ? (
        <LoadErrorBanner what={error} onRetry={reload} />
      ) : loading ? (
        <p className="text-sm text-gray-400">Carregando…</p>
      ) : total === 0 ? (
        <p className="text-sm text-gray-400">Nenhuma hora em tarefas neste mês.</p>
      ) : (
        <>
          <HoursTypeBar minutes={summary.minutes} />
          <div className="mt-3"><HoursTypeLegend minutes={summary.minutes} costs={typeCosts ? typeCosts.costs : null} /></div>
          {typeCosts && typeCosts.semValor > 0 && typeCosts.comValor > 0 && (
            <p className="mt-2 text-[11px] text-amber-700" data-valor-hora-aviso>O custo não inclui {avisoSemValorNaData(typeCosts.semValor)}.</p>
          )}
          {showCost && historyFailed && (
            <p className="mt-2 text-[11px] text-gray-500">Não foi possível ler o histórico do valor/hora — o custo por tipo não aparece.</p>
          )}
          {open && (
            <div className="mt-4 border-t border-gray-100 pt-4">
              <HoursByTypeDetail summary={summary} columns={1} onOpenTask={setOpenTaskId} />
              <p className="mt-3 text-[11px] text-gray-400">{HOURS_TYPE_HINT}</p>
            </div>
          )}
        </>
      )}
      <TaskWindowLayer taskId={openTaskId} layerClassName="z-[9999]" onClose={() => { setOpenTaskId(null); reload(); }} />
    </div>
  );
};

export default HoursByTypeSection;
