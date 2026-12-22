import { api } from '../lib/apiClient.ts';
import type { ProjectTask } from './projectTaskService';

// O Cronograma Geral (GlobalGantt, reescrito pelo Pedro): os projetos em andamento e as tarefas que aparecem no período.
// Na API: GET /api/v1/projects, GET /api/v1/tasks?project_ids= (o período é filtrado aqui) e GET /api/v1/tasks?ids=.

export interface GanttProject {
  id: string;
  nome_project: string;
  status: string | null;
  progress: number | null;
}

const PROJECTS_PER_CALL = 200;
const TASKS_PER_CALL = 200;

const day = (iso: string | null | undefined): number => (iso ? new Date(iso).getTime() : NaN);

export const globalGanttService = {
  /** Os projetos que aparecem no Cronograma: não são proposta, nem perdidos, nem arquivados; em ordem de nome. */
  async getActiveProjects(): Promise<{ success: true; data: GanttProject[] } | { success: false; error: string }> {
    const res = await api.get<any[]>('/api/v1/projects', { include_lost: true });
    if (!res.success) return { success: false, error: res.error || 'Não foi possível ler os projetos.' };
    const rows = (res.data || [])
      .filter((p) => p.status !== 'Proposta' && !p.lost && !p.archived)
      .map((p) => ({ id: p.id, nome_project: p.nome_project || p.title || '', status: p.status ?? null, progress: p.progress ?? null }));
    rows.sort((a, b) => (a.nome_project || '').localeCompare(b.nome_project || '', 'pt-BR'));
    return { success: true, data: rows };
  },

  /** As tarefas pelos ids (para reler as que mudaram). */
  async getTasksByIds(ids: string[]): Promise<{ success: true; data: ProjectTask[] } | { success: false; error: string }> {
    const res = await api.getChunked<ProjectTask>('/api/v1/tasks', 'ids', ids, TASKS_PER_CALL);
    if (!res.success) return { success: false, error: res.error || 'Não foi possível ler as tarefas.' };
    return { success: true, data: res.data || [] };
  },

  /**
   * As tarefas dos projetos que aparecem entre fromIso e toIso: as agendadas que cruzam o período (com início e prazo) e
   * as concluídas sem início, pela data de conclusão no período.
   */
  async getTasksInPeriod(projectIds: string[], fromIso: string, toIso: string): Promise<{ success: true; data: ProjectTask[] } | { success: false; error: string }> {
    const res = await api.getChunked<ProjectTask>('/api/v1/tasks', 'project_ids', projectIds, PROJECTS_PER_CALL);
    if (!res.success) return { success: false, error: res.error || 'Não foi possível ler as tarefas.' };
    const from = day(fromIso);
    const to = day(toIso);
    const out = (res.data || []).filter((t: any) => {
      if (t.start_date && t.due_date) return day(t.start_date) <= to && day(t.due_date) >= from;
      if (t.completed === true && !t.start_date && t.completed_at) return day(t.completed_at) >= from && day(t.completed_at) <= to;
      return false;
    });
    return { success: true, data: out };
  },
};
