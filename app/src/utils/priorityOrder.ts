import { normalizePriority, type PriorityKey } from './priorityColors.ts';

// Item 294 — a ordem das prioridades nas listas: Urgente, Alta, Média, Baixa. Nunca ordenar pelo texto: no banco
// `priority` é texto, e em ordem decrescente fica urgent, medium, low, high (a Alta por último — Item 293).

export const PRIORITY_RANK: Record<PriorityKey, number> = { urgent: 4, high: 3, medium: 2, low: 1 };

/** Peso da prioridade (Urgente 4 … Baixa 1); sem prioridade, 0. */
export const priorityRank = (p?: string | null): number => (p ? PRIORITY_RANK[normalizePriority(p)] : 0);

/** Para `sort`: a mais prioritária primeiro. */
export const comparePriorityDesc = (a: { priority?: string | null }, b: { priority?: string | null }): number =>
  priorityRank(b.priority) - priorityRank(a.priority);
