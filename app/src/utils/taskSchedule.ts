// Item 271.2 (#59): "Atrasado" (fora do agendamento) considera TODO o agendamento da tarefa — o principal
// (project_tasks.due_date) e os blocos adicionais (task_time_blocks.end_time, Item 199). Antes só o due_date
// contava, e uma tarefa com um bloco ainda no futuro aparecia atrasada. O Prazo Final (deadline_date) é outro aviso.
import { format } from 'date-fns';
import { scheduleEndMs, taskDisplayDate } from './dateOnly.ts';

/** Fim do último agendamento: due_date ou o último bloco, o que vier por último; nulo sem agendamento. */
export const getScheduleEnd = (dueDate?: string | null, lastBlockEnd?: string | null): string | null => {
  if (!dueDate && !lastBlockEnd) return null;
  if (!dueDate) return lastBlockEnd ?? null;
  if (!lastBlockEnd) return dueDate;
  const a = scheduleEndMs(dueDate);
  const b = new Date(lastBlockEnd).getTime();
  if (isNaN(a)) return lastBlockEnd;
  if (isNaN(b)) return dueDate;
  return b > a ? lastBlockEnd : dueDate;
};

/** Item 271 rev2 (271.2): só vale a pena consultar os blocos adicionais de quem tem o agendamento PRINCIPAL já no
 *  passado e não está concluída — para as outras tarefas o resultado de "Atrasado" é false de qualquer jeito
 *  (sem agendamento principal não há bloco adicional; com o principal no futuro, o fim é futuro). */
export const needsBlockCheck = (
  task: { due_date?: string | null },
  isDone: boolean,
  now: Date = new Date(),
): boolean => {
  if (isDone || !task.due_date) return false;
  const t = scheduleEndMs(task.due_date); // Item 283.3: "Dia todo" termina no fim do dia, não às 21h da véspera
  return !isNaN(t) && t < now.getTime();
};

/** O último agendamento já ficou para trás e a tarefa não está concluída — "A reagendar" desde o Item 288/290/291.4
 *  (antes "Atrasado", que agora é só o Prazo final passado). */
export const isOutOfSchedule = (
  task: { due_date?: string | null; last_block_end?: string | null },
  isDone: boolean,
  now: Date = new Date(),
): boolean => {
  if (isDone) return false;
  const end = getScheduleEnd(task.due_date, task.last_block_end);
  if (!end) return false;
  const t = end === task.due_date ? scheduleEndMs(end) : new Date(end).getTime(); // Item 283.3 ("Dia todo")
  return !isNaN(t) && t < now.getTime();
};

// ── Item 291.4: "A reagendar" (regra do Item 288/290) — a mesma nas Prioridades do Dashboard, na Central de Tarefas, na
// lista de tarefas do projeto e em Meus Projetos. "Atrasado" fica só para o Prazo final (deadline_date) passado.

export interface RescheduleTarget {
  due_date?: string | null;
  last_block_end?: string | null;
  start_date?: string | null;
  revision_count?: number | null;
}

/** As tarefas cujos blocos adicionais precisam ser lidos para o "A reagendar": as de agendamento principal no passado
 *  (needsBlockCheck) e as em revisão sem o agendamento principal (zerado ao entrar em revisão — Item 225; os antigos
 *  ficam como blocos). */
export const needsRescheduleCheck = (
  task: { due_date?: string | null; revision_count?: number | null },
  isDone: boolean,
  now: Date = new Date(),
): boolean => needsBlockCheck(task, isDone, now) || (!isDone && !task.due_date && (task.revision_count ?? 0) > 0);

/** O motivo do "A reagendar" — "Agendamento terminou em 21/10" e, na revisão sem agendamento novo,
 *  "Agendamento terminou em 21/10 · em Revisão 02 — sem agendamento para esta rodada"; null quando não é para reagendar. */
export const rescheduleReason = (task: RescheduleTarget, isDone: boolean, now: Date = new Date()): string | null => {
  if (!isOutOfSchedule(task, isDone, now)) return null;
  const end = getScheduleEnd(task.due_date, task.last_block_end);
  const revisionGap = !task.start_date && !task.due_date && (task.revision_count ?? 0) > 0 ? (task.revision_count as number) : null;
  return `Agendamento terminou em ${end ? format(taskDisplayDate(end), 'dd/MM') : '—'}`
    + (revisionGap ? ` · em Revisão ${String(revisionGap).padStart(2, '0')} — sem agendamento para esta rodada` : '');
};

// Trava "não agendar sem responsável" (Bloco 25; decisão do Pedro de 08/11/2026, A.3): a pergunta do "Remover responsável"
// numa tarefa agendada (início e fim ou agendamento a mais desta rodada) — a mesma na janela, na Lista e na Central
export const REMOVER_RESPONSAVEL_MSG = 'Tirar o responsável? A tarefa também será desagendada (datas e agendamentos).';
