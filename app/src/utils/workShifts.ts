import { addMonths, differenceInMinutes, eachDayOfInterval, eachWeekOfInterval, endOfMonth, endOfWeek, format, isSameMonth, parseISO, startOfDay, startOfMonth, subDays } from 'date-fns';
import { localDateKey } from './dayGuard.ts';

// Item 237 — contas do ponto (work_shifts): duração, agrupamento por dia e "Saldo da jornada".

interface ShiftTimes {
  started_at: string;
  ended_at: string | null;
}

// Minutos de um período de ponto. Período aberto conta até `now` (mesmo critério do Aproveitamento).
export const shiftMinutes = (shift: ShiftTimes, now: Date = new Date()): number =>
  Math.max(0, differenceInMinutes(shift.ended_at ? parseISO(shift.ended_at) : now, parseISO(shift.started_at)));

export const formatShiftMinutes = (mins: number): string => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return `${h}h${m > 0 ? ` ${m}m` : ''}`;
};

// "+3h20", "−6h", "+20min", "0h"
export const formatSignedMinutes = (mins: number): string => {
  if (mins === 0) return '0h';
  const abs = Math.abs(mins);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const sign = mins < 0 ? '−' : '+';
  if (h === 0) return `${sign}${m}min`;
  return `${sign}${h}h${m > 0 ? String(m).padStart(2, '0') : ''}`;
};

// ---- Histórico agrupado por dia ----

export interface ShiftDay<T extends ShiftTimes> {
  key: string;        // YYYY-MM-DD (dia local do INÍCIO do período)
  date: Date;
  shifts: T[];        // em ordem cronológica
  totalMin: number;
  hasOpen: boolean;
}

export const groupShiftsByDay = <T extends ShiftTimes>(shifts: T[], now: Date = new Date()): ShiftDay<T>[] => {
  const map = new Map<string, ShiftDay<T>>();
  for (const shift of shifts) {
    const start = parseISO(shift.started_at);
    const key = localDateKey(start);
    let day = map.get(key);
    if (!day) {
      day = { key, date: startOfDay(start), shifts: [], totalMin: 0, hasOpen: false };
      map.set(key, day);
    }
    day.shifts.push(shift);
    day.totalMin += shiftMinutes(shift, now);
    if (!shift.ended_at) day.hasOpen = true;
  }
  const days = Array.from(map.values());
  days.forEach(day => day.shifts.sort((a, b) => parseISO(a.started_at).getTime() - parseISO(b.started_at).getTime()));
  return days.sort((a, b) => b.key.localeCompare(a.key));
};

// ---- Cor do VALOR dos indicadores de resultado (título, ícone e rótulo ficam sempre na cor do tema) ----

// Aproveitamento (tarefas ÷ ponto; Item 291: o nome oficial — antes "Eficiência"): verde até 100% (verde fraco abaixo de ~60%); âmbar acima de 100% = mais horas em
// tarefas do que no ponto (provável registro de ponto faltando). Sem ponto: âmbar se há tarefas, neutro se não há nada.
export const efficiencyTone = (percent: number, shiftMin: number, taskMin: number): 'ok' | 'weak' | 'warn' | 'none' => {
  if (shiftMin === 0) return taskMin > 0 ? 'warn' : 'none';
  if (percent > 100) return 'warn';
  return percent < 60 ? 'weak' : 'ok';
};

// Capacidade utilizada: cor normal até 100%, âmbar acima de 100%, vermelho acima de 120% (sobrecarga)
export const capacityTone = (percent: number): 'normal' | 'warn' | 'bad' =>
  percent > 120 ? 'bad' : percent > 100 ? 'warn' : 'normal';

// Saldo da jornada: verde se positivo ou zero; negativo = âmbar, e vermelho só se faltar mais de 10% das horas
// esperadas E mais de 2h (o piso evita pintar de vermelho um atraso pequeno no começo do mês, quando o esperado é pouco)
const BALANCE_RED_MIN_DEFICIT = 120;
export const balanceTone = (balanceMin: number, expectedMin: number): 'ok' | 'warn' | 'bad' => {
  if (balanceMin >= 0) return 'ok';
  const deficit = -balanceMin;
  return deficit > 0.1 * expectedMin && deficit > BALANCE_RED_MIN_DEFICIT ? 'bad' : 'warn';
};

// ---- Saldo da jornada ----

export interface WorkPlan {
  work_capacity?: number | null;     // horas por semana
  dias_trabalho?: number[] | null;   // 0=Domingo … 6=Sábado (mesma convenção de Date.getDay())
}

export type WorkBalance =
  | { status: 'no-plan' }   // sem carga semanal / dias de trabalho cadastrados
  | { status: 'no-days' }   // ainda não há dia completo no período (ex.: dia 1 do mês atual)
  | { status: 'ok'; workedMin: number; expectedMin: number; balanceMin: number; workDays: number };

// Saldo = minutos de ponto − minutos esperados, nos dias COMPLETOS do mês (mês atual: até ontem; hoje ainda
// está acontecendo e faria o saldo parecer negativo no meio do dia). Esperado por dia de trabalho =
// work_capacity ÷ dias_trabalho.length (mesma convenção de taskEstimateService/TaskDetailsModal).
// Período de ponto ABERTO fica de fora (é de hoje, ou esquecido — o DayGuard resolve). Não desconta feriado/férias.
// Fim (exclusivo) dos dias COMPLETOS do mês: mês atual = hoje 00:00 (conta até ontem); mês passado = 1º dia do mês
// seguinte (o mês inteiro); mês futuro ou dia 1 do mês atual = null (nenhum dia completo). O Saldo e a Capacidade
// utilizada usam o mesmo corte (revisão do Item 274, pedido do Pedro).
export const completeDaysCutoff = (month: Date, now: Date = new Date()): Date | null => {
  const monthStart = startOfMonth(month);
  if (monthStart > now) return null;
  const cutoff = isSameMonth(month, now) ? startOfDay(now) : startOfMonth(addMonths(month, 1));
  return cutoff <= monthStart ? null : cutoff;
};

export const computeWorkBalance = (plan: WorkPlan, shifts: ShiftTimes[], month: Date, now: Date = new Date()): WorkBalance => {
  const capacity = plan.work_capacity;
  const weekdays = plan.dias_trabalho;
  if (!capacity || !weekdays || weekdays.length === 0) return { status: 'no-plan' };

  const monthStart = startOfMonth(month);
  const cutoff = completeDaysCutoff(month, now);
  if (!cutoff) return { status: 'no-days' };

  const workSet = new Set(weekdays);
  const workDays = eachDayOfInterval({ start: monthStart, end: subDays(cutoff, 1) })
    .filter(day => workSet.has(day.getDay())).length;
  const expectedMin = Math.round(workDays * (capacity / weekdays.length) * 60);

  const workedMin = shifts
    .filter(shift => shift.ended_at && parseISO(shift.started_at) < cutoff)
    .reduce((sum, shift) => sum + shiftMinutes(shift, now), 0);

  return { status: 'ok', workedMin, expectedMin, balanceMin: workedMin - expectedMin, workDays };
};

// ---- Item 274.19 — capacidade e semanas do mês, pela mesma jornada do Saldo ----

// Minutos esperados entre duas datas (inclusive) pela jornada configurada: dias de trabalho no intervalo ×
// (carga semanal ÷ dias de trabalho por semana). null = jornada não configurada.
export const expectedMinutesBetween = (plan: WorkPlan, start: Date, end: Date): number | null => {
  const capacity = plan.work_capacity;
  const weekdays = plan.dias_trabalho;
  if (!capacity || !weekdays || weekdays.length === 0) return null;
  const from = startOfDay(start);
  const to = startOfDay(end);
  if (to < from) return 0;
  const workSet = new Set(weekdays);
  const workDays = eachDayOfInterval({ start: from, end: to }).filter(day => workSet.has(day.getDay())).length;
  return Math.round(workDays * (capacity / weekdays.length) * 60);
};

export interface WeekHours {
  key: string;        // YYYY-MM-DD do primeiro dia
  label: string;      // "13–19/10" (a semana cortada nos limites do mês: "01–04/10")
  start: Date;
  end: Date;
  shiftMin: number;   // horas de ponto na semana
  taskMin: number;    // horas em tarefas na semana
  expectedMin: number | null; // esperado pela jornada (null = sem jornada)
  isCurrent: boolean; // a semana de hoje
}

interface TaskLogTimes {
  start_time: string;
  duration_minutes?: number | null;
}

// Todas as semanas do mês (segunda a domingo; 4, 5 ou 6), cortadas nos limites do mês — os dados carregados são só
// do mês, então o rótulo mostra exatamente os dias contados. Ponto e tarefas pelo dia do INÍCIO de cada registro.
export const monthWeekHours = (month: Date, shifts: ShiftTimes[], logs: TaskLogTimes[], plan: WorkPlan, now: Date = new Date()): WeekHours[] => {
  const monthStart = startOfMonth(month);
  const monthEnd = endOfMonth(month);
  const weekStarts = eachWeekOfInterval({ start: monthStart, end: monthEnd }, { weekStartsOn: 1 });
  return weekStarts.map(weekStart => {
    const start = weekStart < monthStart ? monthStart : weekStart;
    const rawEnd = endOfWeek(weekStart, { weekStartsOn: 1 });
    const end = rawEnd > monthEnd ? monthEnd : rawEnd;
    const inWeek = (iso: string) => {
      const d = parseISO(iso);
      return d >= start && d <= end;
    };
    const shiftMin = shifts.filter(s => inWeek(s.started_at)).reduce((sum, s) => sum + shiftMinutes(s, now), 0);
    const taskMin = logs.filter(l => inWeek(l.start_time)).reduce((sum, l) => sum + (l.duration_minutes || 0), 0);
    return {
      key: localDateKey(start),
      label: `${format(start, 'dd')}–${format(end, 'dd/MM')}`,
      start,
      end,
      shiftMin,
      taskMin,
      expectedMin: expectedMinutesBetween(plan, start, end),
      isCurrent: now >= start && now <= end
    };
  });
};
