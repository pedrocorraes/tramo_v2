import { HOURS_REVIEW } from '../config/hoursReview.ts';

// Item 285 — "Horas a conferir": dado os registros de horas, quais merecem uma conferida e por quê. Função pura (sem
// banco, sem tela). Os limites ficam em config/hoursReview.ts.
//   (a) cronômetro parado com mais de 10 h
//   (b) cronômetro que atravessa a noite (começa num dia e termina em outro, no horário de São Paulo)
//   (c) cronômetro ainda aberto há mais de 10 h
//   (d) dois cronômetros da mesma pessoa ao mesmo tempo
//   (e) lançamento manual com mais de 8 h
//   (f) aviso leve: sábado/domingo ou fora dos dias de trabalho da pessoa (profiles.dias_trabalho)
// Lançamento manual não tem hora de verdade (o app grava início ao meio-dia do dia escolhido e fim = início + duração),
// por isso (a), (b) e (d) valem só para cronômetro; para o manual vale (e).

export interface ReviewLog {
  id: string;
  task_id: string | null;
  user_id: string | null;
  start_time: string;
  end_time: string | null;
  duration_minutes: number | null;
  is_manual: boolean | null;
  /** Item 309: o setor e o nome da tarefa de setor já excluída (task_id nulo) — colunas do Bloco 15 */
  setor_id?: string | null;
  tarefa_nome?: string | null;
  setor?: { name: string | null } | null;
}

export type HoursReviewReasonCode = 'long_timer' | 'overnight' | 'open_timer' | 'overlap' | 'long_manual' | 'off_day';

export interface HoursReviewReason {
  code: HoursReviewReasonCode;
  label: string;
  /** aviso leve (fim de semana / fora dos dias de trabalho) — não entra na contagem principal */
  light: boolean;
}

export interface HoursReviewItem {
  log: ReviewLog;
  reasons: HoursReviewReason[];
  /** todos os motivos são leves */
  light: boolean;
  /** minutos do registro (aberto: até agora) */
  minutes: number;
  /** chave do "Está certo": se o registro mudar depois, ele volta a aparecer */
  key: string;
}

const WEEKDAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const WEEKDAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: HOURS_REVIEW.timeZone,
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23',
});

/** Data e hora no fuso de São Paulo, qualquer que seja o fuso do aparelho */
export const spParts = (d: Date) => {
  const p: Record<string, string> = {};
  for (const part of partsFormatter.formatToParts(d)) p[part.type] = part.value;
  return {
    dayKey: `${p.year}-${p.month}-${p.day}`,
    weekday: WEEKDAY_INDEX[p.weekday] ?? d.getDay(),
    date: `${p.day}/${p.month}`,
    time: `${p.hour}:${p.minute}`,
  };
};

/** "43h 36min" / "35min" */
export const formatReviewMinutes = (mins: number): string => {
  const m = Math.max(0, Math.round(mins));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r}min`;
  return r === 0 ? `${h}h` : `${h}h ${String(r).padStart(2, '0')}min`;
};

export const reviewLogMinutes = (log: ReviewLog, nowMs: number): number => {
  if (!log.end_time) return (nowMs - new Date(log.start_time).getTime()) / 60000;
  if (typeof log.duration_minutes === 'number') return log.duration_minutes;
  return (new Date(log.end_time).getTime() - new Date(log.start_time).getTime()) / 60000;
};

export const reviewKey = (log: ReviewLog): string => `${log.id}:${log.duration_minutes ?? ''}:${log.end_time ?? 'aberto'}`;

export const weekdayName = (weekday: number): string => WEEKDAY_NAMES[weekday] ?? '';

/**
 * Os registros que merecem conferência, com o motivo de cada um. `workDaysByUser`: dias de trabalho de cada pessoa
 * (0 = domingo … 6 = sábado; ausente/vazio = sem regra além do fim de semana). Ordem: os de motivo forte primeiro,
 * depois os leves; dentro de cada grupo, do mais recente para o mais antigo.
 */
export const findHoursToReview = (
  logs: ReviewLog[],
  workDaysByUser: Map<string, number[] | null | undefined>,
  nowMs: number = Date.now(),
): HoursReviewItem[] => {
  const reasons = new Map<string, HoursReviewReason[]>();
  const add = (id: string, r: HoursReviewReason) => {
    const list = reasons.get(id) || [];
    if (!list.some((x) => x.code === r.code)) list.push(r);
    reasons.set(id, list);
  };

  for (const log of logs) {
    const start = new Date(log.start_time);
    const s = spParts(start);
    const minutes = reviewLogMinutes(log, nowMs);

    if (!log.end_time) {
      // (c) e (b) com o cronômetro ainda aberto
      if (minutes > HOURS_REVIEW.openTimerHours * 60) {
        add(log.id, { code: 'open_timer', label: `Cronômetro aberto há ${formatReviewMinutes(minutes)} (mais de ${HOURS_REVIEW.openTimerHours} h)`, light: false });
      }
      if (s.dayKey !== spParts(new Date(nowMs)).dayKey) {
        add(log.id, { code: 'overnight', label: `Aberto desde ${s.date} ${s.time} — atravessou a noite`, light: false });
      }
    } else if (log.is_manual) {
      // (e)
      if (minutes > HOURS_REVIEW.longManualHours * 60) {
        add(log.id, { code: 'long_manual', label: `Lançamento manual de ${formatReviewMinutes(minutes)} (mais de ${HOURS_REVIEW.longManualHours} h)`, light: false });
      }
    } else {
      // (a) e (b)
      if (minutes > HOURS_REVIEW.longTimerHours * 60) {
        add(log.id, { code: 'long_timer', label: `Cronômetro de ${formatReviewMinutes(minutes)} (mais de ${HOURS_REVIEW.longTimerHours} h)`, light: false });
      }
      const e = spParts(new Date(log.end_time));
      if (s.dayKey !== e.dayKey) {
        add(log.id, { code: 'overnight', label: `Atravessa a noite (${s.date} ${s.time} → ${e.date} ${e.time})`, light: false });
      }
    }

    // (f) aviso leve — vale também para o manual (a data é a que a pessoa escolheu)
    const workDays = log.user_id ? workDaysByUser.get(log.user_id) : null;
    if (s.weekday === 0 || s.weekday === 6) {
      add(log.id, { code: 'off_day', label: `No fim de semana (${weekdayName(s.weekday)} ${s.date})`, light: true });
    } else if (workDays && workDays.length > 0 && !workDays.includes(s.weekday)) {
      add(log.id, { code: 'off_day', label: `Fora dos dias de trabalho da pessoa (${weekdayName(s.weekday)} ${s.date})`, light: true });
    }
  }

  // (d) cronômetros da mesma pessoa ao mesmo tempo (o aberto conta até agora)
  const byUser = new Map<string, ReviewLog[]>();
  for (const log of logs) {
    if (log.is_manual || !log.user_id) continue;
    const list = byUser.get(log.user_id) || [];
    list.push(log);
    byUser.set(log.user_id, list);
  }
  const minOverlapMs = HOURS_REVIEW.overlapMinMinutes * 60000;
  for (const list of byUser.values()) {
    const spans = list
      .map((log) => ({ log, a: new Date(log.start_time).getTime(), b: log.end_time ? new Date(log.end_time).getTime() : nowMs }))
      .sort((x, y) => x.a - y.a);
    for (let i = 0; i < spans.length; i++) {
      for (let j = i + 1; j < spans.length && spans[j].a < spans[i].b; j++) {
        const overlap = Math.min(spans[i].b, spans[j].b) - spans[j].a;
        if (overlap <= minOverlapMs) continue;
        const other = (x: typeof spans[number]) => {
          const p = spParts(new Date(x.a));
          const q = x.log.end_time ? spParts(new Date(x.b)).time : 'agora';
          return `${p.date} ${p.time}–${q}`;
        };
        add(spans[i].log.id, { code: 'overlap', label: `Ao mesmo tempo que outro cronômetro da pessoa (${other(spans[j])})`, light: false });
        add(spans[j].log.id, { code: 'overlap', label: `Ao mesmo tempo que outro cronômetro da pessoa (${other(spans[i])})`, light: false });
      }
    }
  }

  const items: HoursReviewItem[] = [];
  for (const log of logs) {
    const list = reasons.get(log.id);
    if (!list || list.length === 0) continue;
    items.push({ log, reasons: list, light: list.every((r) => r.light), minutes: reviewLogMinutes(log, nowMs), key: reviewKey(log) });
  }
  items.sort((x, y) => (Number(x.light) - Number(y.light)) || (new Date(y.log.start_time).getTime() - new Date(x.log.start_time).getTime()));
  return items;
};
