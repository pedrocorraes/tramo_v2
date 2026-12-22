import type { ProjectTask } from '../services/projectTaskService';
import { taskDisplayDate, isAllDayStamp, storedDayISO, formatStoredDay, localISODate, parseTimestamp } from './dateOnly.ts';
import { taskStatusLabel } from './taskStatusLabel.ts';
import { formatHoras } from './horasLancadas.ts';
import type { RealizedSummary } from './realizedSegments.ts';

// Item 301 (parte 4) — as linhas dos cronogramas só leitura (Cronograma do projeto e Cronograma Geral): em cada tarefa,
// o PLANEJADO (o agendamento atual — barra clara) e o REALIZADO (pelas horas lançadas — barra cheia, em pedaços).
// Concluída sem horas: só o planejado, com a marca de concluída.

export type ScheduleView = 'day' | 'week' | 'month';

export interface ScheduleTaskRow {
  kind: 'task';
  id: string;
  name: string;
  projectId: string | null;
  plannedStart: Date | null;
  plannedEnd: Date | null;
  allDay: boolean;
  realized: RealizedSummary | null;
  done: boolean;
  doneAt: Date | null;
  color: string;
  statusLabel: string;
  /** Prazo final ('YYYY-MM-DD') */
  deadlineDay: string | null;
}

export interface ScheduleProjectRow {
  kind: 'project';
  id: string;
  name: string;
  /** projects.progress (só do banco; nulo = sem tarefa fora da Geral) */
  progress: number | null;
}

export type ScheduleRow = ScheduleTaskRow | ScheduleProjectRow;

const HOUR = 60 * 60 * 1000;

/** Cor do status (as mesmas da janela da tarefa) */
export const scheduleStatusColor = (status?: string | null, done?: boolean): string => {
  if (done || status === 'done') return '#00c875';
  if (status === 'stuck' || status === 'blocked') return '#e2445c';
  if (status === 'doing' || status === 'in_progress') return '#fdab3d';
  if (status === 'review') return '#0073ea';
  return '#9ca3af';
};

export const buildTaskRow = (t: ProjectTask, realized: RealizedSummary | null | undefined): ScheduleTaskRow => {
  const raw = t as ProjectTask & { task_status?: string | null; completed?: boolean | null; completed_at?: string | null; deadline_date?: string | null };
  const status = raw.status || raw.task_status || 'standby';
  const done = status === 'done' || raw.completed === true;
  let plannedStart: Date | null = null;
  let plannedEnd: Date | null = null;
  let allDay = true;
  if (t.start_date) {
    plannedStart = taskDisplayDate(t.start_date);
    plannedEnd = t.due_date ? taskDisplayDate(t.due_date) : new Date(plannedStart);
    allDay = isAllDayStamp(t.start_date) && (!t.due_date || isAllDayStamp(t.due_date));
    if (allDay) {
      plannedStart = new Date(plannedStart.getFullYear(), plannedStart.getMonth(), plannedStart.getDate());
      plannedEnd = new Date(plannedEnd.getFullYear(), plannedEnd.getMonth(), plannedEnd.getDate() + 1);
    } else if (plannedEnd.getTime() <= plannedStart.getTime()) {
      plannedEnd = new Date(plannedStart.getTime() + HOUR);
    }
  }
  return {
    kind: 'task',
    id: t.id,
    name: t.content,
    projectId: t.project_id ?? null,
    plannedStart,
    plannedEnd,
    allDay,
    realized: realized && realized.segments.length ? realized : null,
    done,
    doneAt: raw.completed_at ? parseTimestamp(raw.completed_at) : null,
    color: scheduleStatusColor(status, done),
    statusLabel: taskStatusLabel(status),
    deadlineDay: raw.deadline_date ? storedDayISO(raw.deadline_date) : null,
  };
};

/** Quando a linha começa (para ordenar): o planejado, senão o primeiro dia de trabalho, senão a conclusão */
export const rowStart = (r: ScheduleTaskRow): number => {
  if (r.plannedStart) return r.plannedStart.getTime();
  if (r.realized) return new Date(`${r.realized.segments[0].startDay}T00:00:00`).getTime();
  if (r.doneAt) return r.doneAt.getTime();
  return Number.MAX_SAFE_INTEGER;
};

/** Começo e fim de tudo o que a linha desenha (planejado, realizado e a marca de concluída) */
export const rowSpan = (r: ScheduleTaskRow): { start: number; end: number } | null => {
  const points: number[] = [];
  if (r.plannedStart && r.plannedEnd) points.push(r.plannedStart.getTime(), r.plannedEnd.getTime());
  r.realized?.segments.forEach((s) => {
    points.push(new Date(`${s.startDay}T00:00:00`).getTime());
    const end = new Date(`${s.endDay}T00:00:00`);
    end.setDate(end.getDate() + 1);
    points.push(end.getTime());
  });
  if (!points.length && r.doneAt) points.push(r.doneAt.getTime());
  if (!points.length) return null;
  return { start: Math.min(...points), end: Math.max(...points) };
};

const dm = (dayKey: string): string => `${dayKey.slice(8, 10)}/${dayKey.slice(5, 7)}`;
const dmDate = (d: Date): string => dm(localISODate(d));
const hm = (d: Date): string => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** "Planejado: 03/11 – 07/11 · Realizado: 04/11 – 06/11 e 12/11 (7h30 em 4 dias)" */
export const describeTaskRow = (r: ScheduleTaskRow): string => {
  const parts: string[] = [r.name, `Status: ${r.statusLabel}`];
  if (r.plannedStart && r.plannedEnd) {
    if (r.allDay) {
      const last = new Date(r.plannedEnd.getTime() - 1);
      const a = dmDate(r.plannedStart);
      const b = dmDate(last);
      parts.push(`Planejado: ${a === b ? a : `${a} – ${b}`}`);
    } else {
      const sameDay = localISODate(r.plannedStart) === localISODate(r.plannedEnd);
      parts.push(`Planejado: ${dmDate(r.plannedStart)} ${hm(r.plannedStart)} – ${sameDay ? '' : `${dmDate(r.plannedEnd)} `}${hm(r.plannedEnd)}`);
    }
  } else {
    parts.push('Planejado: sem agendamento');
  }
  if (r.realized) {
    const pedacos = r.realized.segments.map((s) => (s.startDay === s.endDay ? dm(s.startDay) : `${dm(s.startDay)} – ${dm(s.endDay)}`));
    const lista = pedacos.length <= 1 ? pedacos[0] : `${pedacos.slice(0, -1).join(', ')} e ${pedacos[pedacos.length - 1]}`;
    parts.push(`Realizado: ${lista} (${formatHoras(r.realized.minutes)} em ${r.realized.days} ${r.realized.days === 1 ? 'dia' : 'dias'})`);
  } else {
    parts.push('Realizado: sem horas lançadas');
  }
  if (r.done) parts.push(r.doneAt ? `Concluída em ${dmDate(r.doneAt)}` : 'Concluída');
  if (r.deadlineDay) parts.push(`Prazo final: ${formatStoredDay(r.deadlineDay)}`);
  return parts.join('\n');
};

/** "◀ ▶" dos cronogramas: um passo por escala (Dia 7 dias, Semana 4 semanas, Mês 3 meses) — Item 271.13 e Item 303 */
export const stepScheduleDate = (date: Date, view: ScheduleView, direction: -1 | 1): Date => {
  const next = new Date(date);
  if (view === 'day') next.setDate(next.getDate() + 7 * direction);
  else if (view === 'week') next.setDate(next.getDate() + 28 * direction);
  else next.setMonth(next.getMonth() + 3 * direction);
  return next;
};
