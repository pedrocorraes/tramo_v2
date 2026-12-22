import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, PieChart } from 'lucide-react';
import { addMonths, endOfMonth, format, isSameMonth, startOfMonth } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import LoadErrorBanner from '../ui/LoadErrorBanner.tsx';
import { useHoursByType } from '../../hooks/useHoursByType.ts';
import { useHoursTypeColorVars } from '../../hooks/useHoursTypeColorVars.ts';
import {
  HoursByTypeSummary, TypeCosts, TypeMinutes, TypedLog, ValorNaData, costsByPerson, costsByType, emptyTypeMinutes,
  formatTypeMinutes, minutesByPerson, summarizeHoursByType, totalTypeCosts, totalTypeMinutes,
} from '../../utils/hoursByType.ts';
import { avisoSemValorNaData, valorHoraNaData } from '../../utils/valorHoraPeriodo.ts';
import { EMPTY_HOURLY_RATES, HourlyRatesByProfile, hourlyRateService } from '../../services/hourlyRateService.ts';
import { HOURS_TYPE_HINT, HoursByTypeDetail, HoursTypeBar, HoursTypeLegend, formatBRL } from '../hours/HoursByType.tsx';
import TaskWindowLayer from '../hours/TaskWindowLayer.tsx';
import { useViewMemory } from '../../hooks/useViewMemory.ts';

// Item 287 — Equipe → aba "Horas por tipo" (owner/admin/manager — a página já é só deles): as horas do mês de cada
// pessoa em projetos, no Escritório e em avulsas, e o total do escritório. O período é o MÊS, como no desempenho de cada
// pessoa (os números batem com o "Horas em tarefas" de lá); a busca da Equipe filtra as pessoas da lista (o total é
// sempre do escritório inteiro). "Desempenho do mês" abre o desempenho da pessoa no mesmo mês. Custo por tipo: só com a
// análise de horas no plano (time_cost_analysis, Pro+) e para quem tem valor/hora.
// Ajuste B: o detalhe (do escritório e de cada pessoa) abre projeto e setor com as tarefas; tocar numa tarefa abre a
// janela da tarefa (aba Tempo); ao fechar, as horas são lidas de novo.
// Valor/hora por período (Bloco 34): o custo é registro a registro, pelo valor/hora de cada pessoa na data de cada
// registro (o histórico de todas as pessoas é lido uma vez — hourlyRateService; sem a tabela, profiles.valor_hora, como
// hoje); 0 ou vazio = "sem valor/hora" (aviso), nunca R$ 0,00.

export interface HoursPerson {
  id: string;
  full_name: string | null;
  email: string;
  valor_hora?: number | null;
  archived: boolean;
}

interface Props {
  people: HoursPerson[];
  matches: (person: HoursPerson) => boolean;
  searchActive: boolean;
  showCost: boolean;
  onOpenPerson: (personId: string, month: Date) => void;
}

interface Row {
  key: string;
  person: HoursPerson | null;
  minutes: TypeMinutes;
}

type RatesStatus = 'loading' | 'ok' | 'error';

const PersonHoursRow: React.FC<{
  row: Row;
  showCost: boolean;
  /** Bloco 34: o custo por tipo da pessoa (null = sem a análise ou o histórico não carregou) */
  cost: TypeCosts | null;
  summary: HoursByTypeSummary | null;
  onOpenPerformance?: () => void;
  onOpenTask: (taskId: string) => void;
}> = ({ row, showCost, cost, summary, onOpenPerformance, onOpenTask }) => {
  const [open, setOpen] = useState(false);
  const total = totalTypeMinutes(row.minutes);
  const totalCost = cost ? totalTypeCosts(cost) : null;
  const name = row.person ? (row.person.full_name || row.person.email) : 'Pessoa não encontrada';
  return (
    <div className="w-full rounded-xl border border-gray-200 bg-white p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-sm font-semibold text-gray-800" title={name}>
          {name}
          {row.person?.archived && <span className="ml-1.5 text-[10px] font-medium uppercase text-gray-400">arquivada</span>}
        </span>
        <span className="shrink-0 text-right">
          {total > 0
            ? <span className="block text-sm font-bold text-gray-900">{formatTypeMinutes(total)}</span>
            : <span className="block text-xs text-gray-400">Sem horas no mês</span>}
          {showCost && total > 0 && cost && (
            totalCost !== null
              ? <span className="block text-[11px] text-gray-500">{formatBRL(totalCost)}{cost.semValor > 0 && <span className="text-amber-700" data-valor-hora-aviso> · {avisoSemValorNaData(cost.semValor)}</span>}</span>
              : <span className="block text-[11px] text-amber-700" data-valor-hora-aviso>sem valor/hora</span>
          )}
        </span>
      </div>
      {total > 0 && (
        <>
          <HoursTypeBar minutes={row.minutes} className="mt-2" />
          <div className="mt-2"><HoursTypeLegend minutes={row.minutes} compact /></div>
        </>
      )}
      {((total > 0 && summary) || onOpenPerformance) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium">
          {total > 0 && summary && (
            <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex items-center gap-1 text-primary-700 hover:underline">
              {open ? 'Esconder detalhe' : 'Ver detalhe'}
              <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
          )}
          {onOpenPerformance && (
            <button type="button" onClick={onOpenPerformance} title="Abrir o desempenho desta pessoa neste mês" className="text-gray-600 hover:underline">
              Desempenho do mês
            </button>
          )}
        </div>
      )}
      {open && summary && (
        <div className="mt-3 border-t border-gray-100 pt-3">
          <HoursByTypeDetail summary={summary} columns={1} onOpenTask={onOpenTask} />
        </div>
      )}
    </div>
  );
};

const TeamHoursByType: React.FC<Props> = ({ people, matches, searchActive, showCost, onOpenPerson }) => {
  // Item 304: voltando de um projeto aberto pela janela da tarefa, o mesmo mês e o detalhe como estava
  const [month, setMonth] = useViewMemory<Date>('equipe:horasTipoMes', () => startOfMonth(new Date()));
  const [open, setOpen] = useViewMemory('equipe:horasTipoDetalhe', false);
  const colorVars = useHoursTypeColorVars();
  const isCurrentMonth = isSameMonth(month, new Date());
  const { loading, error, logs, reload } = useHoursByType({ personId: null, from: startOfMonth(month), to: endOfMonth(month) });

  const [openTaskId, setOpenTaskId] = useState<string | null>(null);

  // Bloco 34: o histórico do valor/hora de todas as pessoas da lista (uma leitura; só com a análise de horas no plano)
  const [rates, setRates] = useState<{ data: HourlyRatesByProfile; status: RatesStatus }>({ data: EMPTY_HOURLY_RATES, status: 'loading' });
  const peopleIdsKey = useMemo(() => people.map((p) => p.id).sort().join(','), [people]);
  const loadRates = useCallback(async () => {
    if (!showCost) return;
    setRates((prev) => ({ ...prev, status: 'loading' }));
    const res = await hourlyRateService.listForProfiles(peopleIdsKey ? peopleIdsKey.split(',') : []);
    // leitura que falhou não vira "sem período": o custo não aparece e a tela oferece tentar de novo
    setRates(res.success ? { data: res.data, status: 'ok' } : { data: EMPTY_HOURLY_RATES, status: 'error' });
  }, [showCost, peopleIdsKey]);
  useEffect(() => { loadRates(); }, [loadRates]);

  const summary = useMemo(() => summarizeHoursByType(logs), [logs]);
  const perPerson = useMemo(() => minutesByPerson(logs), [logs]);
  // o detalhe de cada pessoa (os mesmos registros, separados por quem lançou)
  const summaryByPerson = useMemo(() => {
    const byUser = new Map<string, TypedLog[]>();
    logs.forEach((l) => { const k = l.user_id || ''; byUser.set(k, [...(byUser.get(k) ?? []), l]); });
    return new Map(Array.from(byUser.entries()).map(([k, list]) => [k, summarizeHoursByType(list)]));
  }, [logs]);
  const total = totalTypeMinutes(summary.minutes);
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const nameOf = (id: string) => { const p = byId.get(id); return p ? (p.full_name || p.email) : 'Pessoa não encontrada'; };

  // Bloco 34: o valor/hora de cada pessoa na data de cada registro — os períodos dela ou, sem nenhum, o valor de hoje
  const costsReady = showCost && rates.status === 'ok';
  const valorNaData = useMemo<ValorNaData>(
    () => (userId, dia) => valorHoraNaData(rates.data.byProfile[userId], byId.get(userId)?.valor_hora, dia),
    [rates.data, byId]
  );
  // Custo do escritório por tipo: registro a registro; os registros sem valor/hora na data ficam fora, com o aviso
  const office = useMemo(() => (costsReady ? costsByType(logs, valorNaData) : null), [costsReady, logs, valorNaData]);
  const costByPerson = useMemo(() => (costsReady ? costsByPerson(logs, valorNaData) : null), [costsReady, logs, valorNaData]);

  // Quem lançou hora no mês (inclusive arquivadas), depois quem está ativo e não lançou; a busca filtra a lista
  const rows = useMemo(() => {
    const withHours: Row[] = Array.from(perPerson.entries())
      .filter(([, m]) => totalTypeMinutes(m) > 0)
      .map(([id, m]) => ({ key: id || 'sem-pessoa', person: byId.get(id) ?? null, minutes: m }))
      .sort((a, b) => totalTypeMinutes(b.minutes) - totalTypeMinutes(a.minutes));
    const without: Row[] = people
      .filter((p) => !p.archived && !(totalTypeMinutes(perPerson.get(p.id) ?? emptyTypeMinutes()) > 0))
      .sort((a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email, 'pt-BR'))
      .map((p) => ({ key: p.id, person: p, minutes: emptyTypeMinutes() }));
    return [...withHours, ...without].filter((r) => (r.person ? matches(r.person) : !searchActive));
  }, [perPerson, byId, people, matches, searchActive]);

  const monthLabel = format(month, 'MMMM yyyy', { locale: ptBR });

  return (
    <div className="space-y-4" style={colorVars}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-fit items-center gap-3 rounded-lg border border-gray-200 bg-white px-2 py-1">
          <button type="button" onClick={() => setMonth((m) => addMonths(m, -1))} className="rounded p-1 text-gray-500 transition-colors hover:bg-gray-100" aria-label="Mês anterior">
            <ChevronLeft size={18} />
          </button>
          <span className="min-w-[120px] text-center text-sm font-bold capitalize text-gray-700">{monthLabel}</span>
          <button type="button" onClick={() => setMonth((m) => addMonths(m, 1))} disabled={isCurrentMonth} className="rounded p-1 text-gray-500 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-30" aria-label="Próximo mês">
            <ChevronRight size={18} />
          </button>
        </div>
        <p className="max-w-xl text-xs text-gray-500">{HOURS_TYPE_HINT}</p>
      </div>

      {error ? (
        <LoadErrorBanner what={error} onRetry={reload} />
      ) : loading ? (
        <div className="rounded-xl border border-gray-200 bg-white py-10 text-center text-sm text-gray-400">Carregando…</div>
      ) : (
        <>
          {/* O escritório inteiro */}
          <div className="rounded-xl border border-primary-100 bg-white p-4 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-primary-600">
                <PieChart size={14} />
                <span className="text-[10px] font-bold uppercase">Escritório — todas as pessoas</span>
              </div>
              <span className="text-sm font-bold text-gray-900">{total > 0 ? formatTypeMinutes(total) : 'Nenhuma hora em tarefas neste mês'}</span>
            </div>
            {total > 0 && (
              <>
                <HoursTypeBar minutes={summary.minutes} />
                <div className="mt-3"><HoursTypeLegend minutes={summary.minutes} costs={office ? office.costs : null} /></div>
                {office && office.semValor > 0 && office.comValor > 0 && (
                  <p className="mt-2 text-[11px] text-amber-700" data-valor-hora-aviso>
                    O custo não inclui {avisoSemValorNaData(office.semValor)} (Equipe → engrenagem da pessoa).
                  </p>
                )}
                {showCost && rates.status === 'error' && (
                  <p className="mt-2 text-[11px] text-gray-500">
                    Não foi possível ler o histórico do valor/hora — o custo não aparece.{' '}
                    <button type="button" onClick={loadRates} className="font-medium text-primary-700 hover:underline">Tentar de novo</button>
                  </p>
                )}
                <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mt-3 flex items-center gap-1 text-xs font-medium text-primary-700 hover:underline">
                  {open ? 'Esconder detalhe' : 'Ver detalhe do escritório'}
                  <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && <div className="mt-3 border-t border-gray-100 pt-3"><HoursByTypeDetail summary={summary} onOpenTask={setOpenTaskId} personName={nameOf} /></div>}
              </>
            )}
          </div>

          {/* Por pessoa */}
          {rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-200 bg-white py-8 text-center text-sm text-gray-500">
              {searchActive ? 'Ninguém com esse nome ou e-mail.' : 'Ninguém na equipe.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2">
              {rows.map((row) => (
                <PersonHoursRow
                  key={row.key}
                  row={row}
                  showCost={showCost}
                  cost={costByPerson?.get(row.key === 'sem-pessoa' ? '' : row.key) ?? null}
                  summary={summaryByPerson.get(row.key === 'sem-pessoa' ? '' : row.key) ?? null}
                  onOpenPerformance={row.person ? () => onOpenPerson(row.person!.id, month) : undefined}
                  onOpenTask={setOpenTaskId}
                />
              ))}
            </div>
          )}
          {searchActive && <p className="text-[11px] text-gray-400">A busca filtra a lista de pessoas; o total de cima é sempre do escritório inteiro.</p>}
        </>
      )}
      <TaskWindowLayer taskId={openTaskId} onClose={() => { setOpenTaskId(null); reload(); }} />
    </div>
  );
};

export default TeamHoursByType;
