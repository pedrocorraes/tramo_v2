import { api } from '../lib/apiClient.ts';
import { PROJECT_UNAVAILABLE } from '../utils/projectLabel.ts';
import { profilePrivateService } from './profilePrivateService.ts';
import type { ReviewLog } from '../utils/hoursReview.ts';

// A conferência de horas (Dashboard, card "Horas a conferir"): os registros desde uma data e os cronômetros abertos, as
// pessoas (com a jornada e o telefone, este só para quem pode vê-lo) e as tarefas com o nome do projeto. Na API cada
// leitura é uma chamada só (/api/v1/hours).

export interface HoursReviewPerson {
  id: string;
  full_name: string | null;
  dias_trabalho: number[] | null;
  phone: string | null;
  is_active: boolean | null;
}

export interface HoursReviewTaskInfo {
  id: string;
  title: string;
  project_id: string | null;
  project_name: string | null;
}

type Result<T> = { success: true; data: T } | { success: false; error: string };

const chunk = <T,>(list: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};

export const hoursReviewService = {
  /** Os registros que começaram desde `sinceIso` e os cronômetros abertos (de qualquer data). */
  async getLogs(_officeId: string, sinceIso: string, userId?: string | null): Promise<Result<ReviewLog[]>> {
    const res = await api.get<ReviewLog[]>('/api/v1/hours/logs', { from: sinceIso, user_id: userId || undefined, open: 1 });
    if (!res.success) return { success: false, error: res.error || 'Erro ao ler os registros de horas.' };
    return { success: true, data: res.data || [] };
  },

  /** As pessoas dos registros (inclusive arquivadas), com a jornada e os campos privados que quem está logado pode ver. */
  async getPeople(_officeId: string, ids: string[]): Promise<Result<HoursReviewPerson[]>> {
    try {
      const out: HoursReviewPerson[] = [];
      for (const part of chunk(Array.from(new Set(ids)), 200)) {
        const res = await api.post<HoursReviewPerson[]>('/api/v1/hours/people', { ids: part });
        if (!res.success) return { success: false, error: res.error || 'Erro ao ler a equipe.' };
        out.push(...(await profilePrivateService.merge((res.data || []).map((p) => ({ ...p, phone: null })))));
      }
      return { success: true, data: out };
    } catch (e: any) {
      return { success: false, error: e?.message || 'Erro ao ler a equipe.' };
    }
  },

  /** As tarefas dos registros, com o nome do projeto (o que a pessoa não lê vem da função do banco). */
  async getTasks(taskIds: string[]): Promise<Result<HoursReviewTaskInfo[]>> {
    const out: HoursReviewTaskInfo[] = [];
    for (const part of chunk(Array.from(new Set(taskIds)), 200)) {
      const res = await api.post<{ id: string; content: string | null; project_id: string | null; project_name: string | null }[]>('/api/v1/hours/tasks', { task_ids: part });
      if (!res.success) return { success: false, error: res.error || 'Erro ao ler as tarefas.' };
      out.push(...(res.data || []).map((t) => ({
        id: t.id,
        title: (t.content || '').trim() || 'Tarefa sem título',
        project_id: t.project_id,
        project_name: t.project_id ? t.project_name || PROJECT_UNAVAILABLE : null,
      })));
    }
    return { success: true, data: out };
  },
};
