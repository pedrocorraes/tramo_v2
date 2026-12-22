import { api } from '../lib/apiClient.ts';
import type { PessoaMinutos } from '../utils/horasLancadas.ts';

// Item 299 (D1) — as horas lançadas nas janelas de exclusão: quanto, de quem, e se há cronômetro ligado. Na API: as
// horas das tarefas por POST /api/v1/hours/by-tasks (com o nome de quem lançou) e "há hora" por GET /hours/has-hours
// (a função task_has_time_logs, que conta também as horas que a pessoa não lê — o `hidden`).

export interface TaskHours {
  taskId: string;
  minutes: number;
  people: PessoaMinutos[];
  /** há horas que quem está logado não lê (de outra pessoa, para o Colaborador) */
  hidden: boolean;
  /** cronômetro ligado agora */
  running: boolean;
}

export interface SectorKeptHours {
  minutes: number;
  people: PessoaMinutos[];
  hidden: boolean;
  records: number;
}

const CHUNK = 200;

type LogRow = { task_id: string; user_id: string | null; user_name: string | null; start_time: string; end_time: string | null; duration_minutes: number | null };

const minutesOf = (log: { start_time: string; end_time: string | null; duration_minutes: number | null }, now: number): number => {
  if (log.end_time) return log.duration_minutes || 0;
  const started = new Date(log.start_time).getTime();
  return isNaN(started) ? 0 : Math.max(0, Math.round((now - started) / 60000));
};

const nomeDe = (log: { user_id: string | null; user_name: string | null }) =>
  log.user_id ? log.user_name || 'pessoa sem nome' : 'pessoa que saiu do escritório';

export const taskHoursService = {
  /** Há hora lançada na tarefa (inclusive as que quem está logado não lê)? null = não foi possível conferir. */
  async taskHasHours(taskId: string): Promise<boolean | null> {
    const res = await api.get<{ has_hours: boolean }>('/api/v1/hours/has-hours', { task_id: taskId });
    if (!res.success) {
      console.error('❌ taskHoursService.taskHasHours:', res.error);
      return null;
    }
    return res.data?.has_hours === true;
  },

  /** As tarefas da lista que têm hora lançada. */
  async tasksWithHours(taskIds: string[]): Promise<{ success: true; ids: Set<string> } | { success: false; error: string }> {
    const ids = Array.from(new Set(taskIds.filter(Boolean)));
    const out = new Set<string>();
    for (let i = 0; i < ids.length; i += 10) {
      const lote = ids.slice(i, i + 10);
      const respostas = await Promise.all(lote.map((id) => this.taskHasHours(id)));
      for (let k = 0; k < lote.length; k++) {
        if (respostas[k] === null) return { success: false, error: 'não foi possível conferir as horas lançadas' };
        if (respostas[k]) out.add(lote[k]);
      }
    }
    return { success: true, ids: out };
  },

  /**
   * As horas de cada tarefa (só as que têm), por pessoa. Com `confirmHidden`, as tarefas sem horas visíveis são conferidas
   * pela função do banco: se ela disser que há, a tarefa entra com `hidden`.
   */
  async getTasksHours(taskIds: string[], { confirmHidden = false }: { confirmHidden?: boolean } = {}): Promise<{ success: true; data: Map<string, TaskHours> } | { success: false; error: string }> {
    const ids = Array.from(new Set(taskIds.filter(Boolean)));
    const data = new Map<string, TaskHours>();
    if (ids.length === 0) return { success: true, data };
    const logs: LogRow[] = [];
    for (let i = 0; i < ids.length; i += CHUNK) {
      const res = await api.post<LogRow[]>('/api/v1/hours/by-tasks', { task_ids: ids.slice(i, i + CHUNK) });
      if (!res.success) {
        console.error('❌ taskHoursService.getTasksHours:', res.error);
        return { success: false, error: res.error || 'não foi possível ler as horas lançadas' };
      }
      logs.push(...(res.data || []));
    }
    const now = Date.now();
    for (const log of logs) {
      const atual = data.get(log.task_id) || { taskId: log.task_id, minutes: 0, people: [], hidden: false, running: false };
      const min = minutesOf(log, now);
      atual.minutes += min;
      if (!log.end_time) atual.running = true;
      const pessoa = atual.people.find((x) => x.userId === log.user_id);
      if (pessoa) pessoa.minutes += min;
      else atual.people.push({ userId: log.user_id, name: nomeDe(log), minutes: min });
      data.set(log.task_id, atual);
    }
    if (confirmHidden) {
      const semNada = ids.filter((id) => !data.has(id));
      const conferidas = await this.tasksWithHours(semNada);
      if (!conferidas.success) return { success: false, error: conferidas.error };
      for (const id of conferidas.ids) data.set(id, { taskId: id, minutes: 0, people: [], hidden: true, running: false });
    }
    return { success: true, data };
  },

  /** Item 309: as horas que ficaram no setor (das tarefas de setor já excluídas); null = nenhuma. */
  async getSectorKeptHours(sectorId: string): Promise<{ success: true; data: SectorKeptHours | null } | { success: false; error: string }> {
    const res = await api.get<Omit<LogRow, 'task_id'>[]>('/api/v1/hours/by-sector', { sector_id: sectorId });
    if (!res.success) {
      console.error('❌ taskHoursService.getSectorKeptHours:', res.error);
      return { success: false, error: res.error || 'não foi possível ler as horas do setor' };
    }
    const logs = res.data || [];
    if (logs.length === 0) return { success: true, data: null };
    const now = Date.now();
    const out: SectorKeptHours = { minutes: 0, people: [], hidden: false, records: logs.length };
    for (const log of logs) {
      const min = minutesOf(log, now);
      out.minutes += min;
      const pessoa = out.people.find((x) => x.userId === log.user_id);
      if (pessoa) pessoa.minutes += min;
      else out.people.push({ userId: log.user_id, name: nomeDe(log), minutes: min });
    }
    return { success: true, data: out };
  },
};
