// Item 283.3 — datas de DIA (sem hora) sem passar pelo fuso. Em Brasília (UTC-3):
// - `new Date().toISOString().split('T')[0]` é o dia em UTC: depois das 21h já é "amanhã";
// - `new Date('2026-10-23')` é a meia-noite UTC, e mostrada no horário local vira 22/10.
// Estas funções leem e escrevem o dia como texto, sem conversão de fuso.
import { format } from 'date-fns';

/** 'YYYY-MM-DD' do dia LOCAL de uma data (hoje, por padrão) */
export const localISODate = (d: Date = new Date()): string => format(d, 'yyyy-MM-dd');

/** O dia ('YYYY-MM-DD') de um valor gravado como dia: 'YYYY-MM-DD' ou a meia-noite UTC desse dia
 *  ('2026-10-23T00:00:00+00:00', como fica uma data salva numa coluna timestamptz). '' se não for data. */
export const storedDayISO = (value?: string | null): string => {
  const m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : '';
};

/** dd/MM/aaaa de um valor gravado como dia (ver storedDayISO), sem converter para o fuso */
export const formatStoredDay = (value?: string | null): string => {
  const iso = storedDayISO(value);
  return iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '';
};

/** Date na meia-noite LOCAL de um dia gravado (para format/date-fns e comparações), ou null */
export const storedDayToLocalDate = (value?: string | null): Date | null => {
  const iso = storedDayISO(value);
  if (!iso) return null;
  return new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
};

/** O dia gravado já terminou no fuso local (prazo vencido: só a partir do dia SEGUINTE ao prazo) */
export const isStoredDayPast = (value?: string | null, now: Date = new Date()): boolean => {
  const iso = storedDayISO(value);
  return !!iso && iso < localISODate(now);
};

// ── Agendamento de tarefa (project_tasks.start_date / due_date, timestamptz) ─────────────────────────────────────────
// "Dia todo" é gravado como a meia-noite UTC do dia (convenção do TaskDetailsModal); tarefa com hora é um instante real.

/** Lê um timestamp do Supabase ('2026-10-23 12:00:00+00' ou ISO) sem depender do navegador */
export const parseTimestamp = (raw?: string | null): Date => new Date(String(raw || '').trim().replace(' ', 'T').replace(/\+00$/, '+00:00'));

const isUtcMidnight = (d: Date): boolean =>
  d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0;

/** O dia de calendário de um agendamento: "Dia todo" → o dia gravado; com hora → o dia local do instante */
export const taskDayKey = (raw?: string | null): string => {
  const d = parseTimestamp(raw);
  if (isNaN(d.getTime())) return '';
  if (isUtcMidnight(d)) return d.toISOString().slice(0, 10);
  return localISODate(d);
};

/** Quando um agendamento termina de verdade (ms): "Dia todo" termina no fim daquele dia local, não às 21h da véspera */
export const scheduleEndMs = (raw?: string | null): number => {
  const d = parseTimestamp(raw);
  if (isNaN(d.getTime())) return NaN;
  if (isUtcMidnight(d)) return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1).getTime();
  return d.getTime();
};

/** Date local para DESENHAR um agendamento (Gantt): "Dia todo" → meia-noite local do dia gravado; com hora → o instante */
export const taskDisplayDate = (raw?: string | null): Date => {
  const d = parseTimestamp(raw);
  if (isNaN(d.getTime()) || !isUtcMidnight(d)) return d;
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};

/** O valor gravado é um "Dia todo" (meia-noite UTC) */
export const isAllDayStamp = (raw?: string | null): boolean => {
  const d = parseTimestamp(raw);
  return !isNaN(d.getTime()) && isUtcMidnight(d);
};

/** Item 300 (R4-19): o mesmo agendamento noutro dia, SEM perder a hora — "Dia todo" continua dia todo ('YYYY-MM-DD');
 *  com hora, a mesma hora local no dia novo (antes o Cronograma gravava só o dia e a tarefa virava "Dia todo"). */
export const moveTaskStampToDay = (raw: string | null | undefined, newDayKey: string): string => {
  if (!raw || isAllDayStamp(raw)) return newDayKey;
  const d = parseTimestamp(raw);
  if (isNaN(d.getTime())) return newDayKey;
  const [y, m, dd] = newDayKey.split('-').map(Number);
  return new Date(y, m - 1, dd, d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()).toISOString();
};

