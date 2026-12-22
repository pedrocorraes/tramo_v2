import { api } from '../lib/apiClient.ts';
import type { ProjectTask } from './projectTaskService';
import { projectTaskService } from './projectTaskService.ts';
import type { TimeLogLite } from '../utils/realizedSegments.ts';

// O Cronograma (linha do tempo do projeto e o Geral): as horas lançadas que viram o "realizado" das barras e as tarefas
// do projeto. Na API: GET /api/v1/hours/logs (o escritório no período), POST /hours/by-tasks e as rotas de tarefas.

type Result<T> = { success: true; data: T } | { success: false; error: string };

const BATCH = 200;

export const scheduleService = {
  /** As horas do escritório que começaram no período. */
  async getOfficeLogsInPeriod(fromIso: string, toIso: string): Promise<Result<TimeLogLite[]>> {
    const res = await api.get<TimeLogLite[]>('/api/v1/hours/logs', { from: fromIso, to: toIso });
    if (!res.success) return { success: false, error: res.error || 'Não foi possível ler as horas lançadas.' };
    return { success: true, data: (res.data || []).map((l: any) => ({ task_id: l.task_id, start_time: l.start_time, end_time: l.end_time, duration_minutes: l.duration_minutes })) };
  },

  /** As horas das tarefas (todas as datas). */
  async getLogsForTasks(taskIds: string[]): Promise<Result<TimeLogLite[]>> {
    const ids = Array.from(new Set(taskIds.filter(Boolean)));
    const out: TimeLogLite[] = [];
    for (let i = 0; i < ids.length; i += BATCH) {
      const res = await api.post<TimeLogLite[]>('/api/v1/hours/by-tasks', { task_ids: ids.slice(i, i + BATCH) });
      if (!res.success) return { success: false, error: res.error || 'Não foi possível ler as horas lançadas.' };
      out.push(...(res.data || []).map((l: any) => ({ task_id: l.task_id, start_time: l.start_time, end_time: l.end_time, duration_minutes: l.duration_minutes })));
    }
    return { success: true, data: out };
  },

  /** As tarefas do projeto. */
  async getProjectTasks(projectId: string): Promise<Result<ProjectTask[]>> {
    const res = await api.get<ProjectTask[]>('/api/v1/tasks', { project_id: projectId });
    if (!res.success) return { success: false, error: res.error || 'Não foi possível ler as tarefas do projeto.' };
    return { success: true, data: res.data || [] };
  },

  /** Uma tarefa (para abrir a janela a partir da linha do tempo). */
  async getTask(taskId: string): Promise<Result<ProjectTask>> {
    const res = await projectTaskService.getTaskById(taskId);
    if (!res.success || !res.data) return { success: false, error: res.error || 'Tarefa não encontrada.' };
    return { success: true, data: res.data as ProjectTask };
  },
};
