import { isRevisionRoundOccurrence, isOccurrenceOverdue, type RecurrenceViewItem } from './recurrenceView.ts';

// Item 301 (parte 5) — no quadro do setor (Escritório), as repetições de uma tarefa ficam num cartão só, como em Minhas
// Tarefas: à mostra, a próxima repetição pendente (a mais antiga ainda aberta; sem nenhuma aberta, a última concluída),
// com o selo da série e quantas há; abrir o cartão mostra as repetições. A repetição na rodada de revisão fica no seu
// próprio cartão (Item 294). Os cartões ficam na ordem do quadro (a do primeiro membro de cada série).

export interface SectorCardItem extends RecurrenceViewItem {
  id: string;
  order_index?: number | null;
}

export interface SectorCard<T extends SectorCardItem> {
  /** id do cartão (o draggableId): o da tarefa, ou "serie:<recurrence_id>" */
  key: string;
  shown: T;
  /** as repetições do cartão, pela data (sem data no fim); cartão comum = só a tarefa */
  members: T[];
  isSeries: boolean;
  pending: number;
  /** repetições pendentes atrasadas além da mostrada */
  extraOverdue: number;
}

const dueMs = (t: SectorCardItem) => (t.due_date ? new Date(t.due_date).getTime() : Infinity);
const isDone = (t: SectorCardItem) => !!t.completed || (t.status || t.task_status) === 'done';

export const buildSectorCards = <T extends SectorCardItem>(columnTasks: T[], now: Date = new Date()): SectorCard<T>[] => {
  const sorted = [...columnTasks].sort((a, b) => (a.order_index || 0) - (b.order_index || 0));
  const groups = new Map<string, T[]>();
  const order: string[] = [];
  sorted.forEach((t) => {
    const key = t.recurrence_id && !isRevisionRoundOccurrence(t) ? `serie:${t.recurrence_id}` : t.id;
    const g = groups.get(key);
    if (g) g.push(t);
    else { groups.set(key, [t]); order.push(key); }
  });
  return order.map((key) => {
    const members = [...(groups.get(key) || [])].sort((a, b) => dueMs(a) - dueMs(b));
    const pendentes = members.filter((t) => !isDone(t));
    const shown = pendentes[0] || members[members.length - 1];
    const isSeries = key.startsWith('serie:');
    const extraOverdue = isSeries && isOccurrenceOverdue(shown.due_date, now)
      ? pendentes.filter((t) => t !== shown && isOccurrenceOverdue(t.due_date, now)).length
      : 0;
    return { key, shown, members, isSeries, pending: pendentes.length, extraOverdue };
  });
};
