// Q-D.11 / BUG-1 (Item 269, 16/10/2026): agendar uma tarefa em Standby tira ela do Standby — vira "A Fazer".
// Standby = tarefa prevista, fora de ação (Item 267); tarefa de template continua nascendo Standby até ser agendada.

export const isStandbyTask = (task: { status?: string | null; task_status?: string | null }): boolean =>
  task.status === 'standby' || task.task_status === 'standby';

/** Campos de status a gravar junto com o agendamento: `todo` nas duas colunas se a tarefa estava em Standby. */
export const leaveStandbyOnSchedule = (
  task: { status?: string | null; task_status?: string | null },
): { status?: string; task_status?: string } =>
  isStandbyTask(task) ? { status: 'todo', task_status: 'todo' } : {};
