import { localDateKey } from './dayGuard.ts';

// Item 275.10 (decisão do Pedro, 19/10/2026): como as séries recorrentes aparecem nas listas (Minhas Tarefas, Central —
// cartões e backlog — e Prioridades do Dashboard): UM cartão por série — a repetição pendente (não concluída) mais
// antiga. Se houver atrasadas, o cartão leva o selo "+N atrasadas" (N = atrasadas além da mostrada) e a data em vermelho.
// Ao concluir, a seguinte assume o lugar. O Calendário não usa esta regra (lá cada repetição fica no seu dia).
// Substitui o 274.28 ("a próxima e todas as atrasadas"), que enchia a lista quando a série atrasava.
// Item 294 (27/10/2026): a repetição em revisão (ou que voltou da revisão sem agendamento novo) nunca fica escondida —
// ao entrar em revisão ela perde a data (o agendamento vencido vira registro, Item 225) e ia para o fim da fila, atrás
// da próxima repetição com data. Agora ela tem o seu próprio cartão e não ocupa o lugar da série.

export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly';

export interface RecurrenceViewItem {
  id?: string;
  recurrence_id?: string | null;
  completed?: boolean | null;
  due_date?: string | null;
  content?: string | null;
  assignee_id?: string | null;
  is_checklist_item?: boolean;
  is_checklist?: boolean;
  status?: string | null;
  task_status?: string | null;
  revision_count?: number | null;
}

const isUtcMidnight = (d: Date) =>
  d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0;

/** Repetição atrasada: a data já passou. Dia inteiro (gravado à meia-noite UTC) só fica atrasado a partir do dia seguinte. */
export const isOccurrenceOverdue = (dueDate: string | null | undefined, now: Date = new Date()): boolean => {
  if (!dueDate) return false;
  const d = new Date(dueDate);
  if (isNaN(d.getTime())) return false;
  if (isUtcMidnight(d)) return d.toISOString().slice(0, 10) < localDateKey(now);
  return d.getTime() < now.getTime();
};

/** A série do cartão. Item de checklist de uma tarefa recorrente forma a sua própria série (o mesmo item em cada repetição). */
export const recurrenceGroupKey = (t: RecurrenceViewItem): string | null => {
  if (!t.recurrence_id) return null;
  if (t.is_checklist_item || t.is_checklist) {
    return `${t.recurrence_id}|chk|${(t.content || '').trim().toLowerCase()}|${t.assignee_id || ''}`;
  }
  return t.recurrence_id;
};

/** Item 294: repetição na rodada de revisão — em Revisão, ou já passou por revisão e está sem agendamento (a data foi
 *  limpa ao entrar em revisão). Fica sempre visível, fora da regra de um cartão por série. */
export const isRevisionRoundOccurrence = (t: RecurrenceViewItem): boolean =>
  (t.status || t.task_status) === 'review' || ((t.revision_count ?? 0) > 0 && !t.due_date);

export interface SeriesCardsView<T> {
  /** A lista sem as repetições escondidas (o resto passa intacto e na mesma ordem). */
  list: T[];
  /** Por id do cartão mostrado: quantas atrasadas a série tem além dele (só quando há). */
  extraOverdue: Map<string, number>;
}

/** De cada série, só a repetição pendente mais antiga (sem data vai para o fim); conta as atrasadas escondidas. A
 *  repetição em revisão fica à parte, sempre visível (Item 294). */
export const keepOneCardPerSeries = <T extends RecurrenceViewItem>(list: T[], now: Date = new Date()): SeriesCardsView<T> => {
  const groups = new Map<string, T[]>();
  for (const t of list) {
    if (t.completed) continue;
    if (isRevisionRoundOccurrence(t)) continue;
    const key = recurrenceGroupKey(t);
    if (!key) continue;
    const g = groups.get(key);
    if (g) g.push(t);
    else groups.set(key, [t]);
  }
  const hidden = new Set<T>();
  const extraOverdue = new Map<string, number>();
  groups.forEach((group) => {
    const sorted = [...group].sort((a, b) => {
      const at = a.due_date ? new Date(a.due_date).getTime() : Infinity;
      const bt = b.due_date ? new Date(b.due_date).getTime() : Infinity;
      return at - bt;
    });
    const [shown, ...rest] = sorted;
    rest.forEach((t) => hidden.add(t));
    const overdueBesides = rest.filter((t) => isOccurrenceOverdue(t.due_date, now)).length;
    if (shown.id && overdueBesides > 0 && isOccurrenceOverdue(shown.due_date, now)) extraOverdue.set(shown.id, overdueBesides);
  });
  return { list: hidden.size > 0 ? list.filter((t) => !hidden.has(t)) : list, extraOverdue };
};

/** A data da repetição para o cartão ("21/10"); dia inteiro (meia-noite UTC) usa o dia gravado, sem o fuso. */
export const occurrenceDateLabel = (dueDate: string | null | undefined, withYear = false): string => {
  if (!dueDate) return '';
  const d = new Date(dueDate);
  if (isNaN(d.getTime())) return '';
  const day = isUtcMidnight(d) ? d.getUTCDate() : d.getDate();
  const month = (isUtcMidnight(d) ? d.getUTCMonth() : d.getMonth()) + 1;
  const year = isUtcMidnight(d) ? d.getUTCFullYear() : d.getFullYear();
  const dm = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`;
  return withYear ? `${dm}/${year}` : dm;
};

/** "Repete toda semana" — o texto do selo. */
export const recurrenceLabel = (frequency?: string | null): string => {
  if (frequency === 'daily') return 'Repete todo dia';
  if (frequency === 'weekly') return 'Repete toda semana';
  if (frequency === 'monthly') return 'Repete todo mês';
  return 'Repete';
};
