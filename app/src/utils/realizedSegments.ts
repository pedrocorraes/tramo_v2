import { localISODate, parseTimestamp } from './dateOnly.ts';

// Item 301 (parte 4b) — o REALIZADO de uma tarefa nos cronogramas, montado pelas horas lançadas (task_time_logs), no
// lugar do "resultado falso" (antes a barra da tarefa concluída ficava cheia em todo o agendamento, como se o trabalho
// tivesse sido feito ali). Os dias com horas formam pedaços: dias seguidos — ou separados só por sábado e domingo — viram
// um pedaço só; a tarefa que voltou para revisão mostra dois (ou mais) pedaços.

export interface TimeLogLite {
  task_id: string | null;
  start_time: string | null;
  end_time: string | null;
  duration_minutes: number | null;
}

export interface RealizedSegment {
  /** primeiro e último dia do pedaço ('YYYY-MM-DD', dia local) */
  startDay: string;
  endDay: string;
  minutes: number;
  /** dias com horas dentro do pedaço */
  days: number;
}

export interface RealizedSummary {
  segments: RealizedSegment[];
  minutes: number;
  days: number;
}

/** Minutos de um registro: a duração gravada; o cronômetro aberto conta até agora */
export const logMinutes = (log: TimeLogLite, now: Date = new Date()): number => {
  if (log.end_time) {
    if (log.duration_minutes && log.duration_minutes > 0) return log.duration_minutes;
    const ms = parseTimestamp(log.end_time).getTime() - parseTimestamp(log.start_time).getTime();
    return ms > 0 ? Math.round(ms / 60000) : 0;
  }
  if (!log.start_time) return 0;
  const ms = now.getTime() - parseTimestamp(log.start_time).getTime();
  return ms > 0 ? Math.round(ms / 60000) : 0;
};

const addDays = (dayKey: string, n: number): string => {
  const d = new Date(`${dayKey}T12:00:00`);
  d.setDate(d.getDate() + n);
  return localISODate(d);
};

const isWeekend = (dayKey: string): boolean => {
  const wd = new Date(`${dayKey}T12:00:00`).getDay();
  return wd === 0 || wd === 6;
};

/** Os dias entre `a` e `b` (exclusive) são só sábado e domingo — ou não há nenhum */
const onlyWeekendBetween = (a: string, b: string): boolean => {
  for (let d = addDays(a, 1); d < b; d = addDays(d, 1)) {
    if (!isWeekend(d)) return false;
  }
  return true;
};

/** Os pedaços do realizado de cada tarefa, a partir dos registros de horas (o dia é o do início do registro) */
export const buildRealizedByTask = (logs: TimeLogLite[], now: Date = new Date()): Map<string, RealizedSummary> => {
  const perTask = new Map<string, Map<string, number>>();
  logs.forEach((log) => {
    if (!log.task_id || !log.start_time) return;
    const minutes = logMinutes(log, now);
    if (minutes <= 0) return;
    const day = localISODate(parseTimestamp(log.start_time));
    const days = perTask.get(log.task_id) || new Map<string, number>();
    days.set(day, (days.get(day) || 0) + minutes);
    perTask.set(log.task_id, days);
  });
  const out = new Map<string, RealizedSummary>();
  perTask.forEach((days, taskId) => {
    const keys = Array.from(days.keys()).sort();
    const segments: RealizedSegment[] = [];
    keys.forEach((day) => {
      const last = segments[segments.length - 1];
      if (last && onlyWeekendBetween(last.endDay, day)) {
        last.endDay = day;
        last.minutes += days.get(day) || 0;
        last.days += 1;
      } else {
        segments.push({ startDay: day, endDay: day, minutes: days.get(day) || 0, days: 1 });
      }
    });
    out.set(taskId, {
      segments,
      minutes: segments.reduce((s, x) => s + x.minutes, 0),
      days: keys.length,
    });
  });
  return out;
};
