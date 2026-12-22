import { api } from '../lib/apiClient.ts';

// B2 (11/11/2026, v1): o nome do projeto de uma tarefa que a pessoa NÃO lê (a proposta, depois do Bloco 37) — a função
// task_project_titles do banco, por POST /api/v1/hours/task-titles. As leituras de horas da API já trazem o nome
// preenchido; este service fica para as telas do v1 que perguntam à parte.

export interface TaskProjectTitle {
  task_id: string;
  project_id: string;
  nome: string;
  is_proposal: boolean;
  archived: boolean;
}

export type TaskProjectTitles = ReadonlyMap<string, TaskProjectTitle>;

type TitlesResult =
  | { success: true; data: Map<string, TaskProjectTitle>; missing: boolean }
  | { success: false; error: string; data: Map<string, TaskProjectTitle>; missing: boolean };

const IDS_PER_CALL = 200;
const EMPTY: Map<string, TaskProjectTitle> = new Map();

export const taskProjectTitleService = {
  /** No v2 a função sempre existe (migration 011). */
  isKnownMissing(): boolean {
    return false;
  },

  async getTitles(taskIds: readonly string[]): Promise<TitlesResult> {
    const unique = Array.from(new Set(taskIds.filter(Boolean)));
    const out = new Map<string, TaskProjectTitle>();
    for (let i = 0; i < unique.length; i += IDS_PER_CALL) {
      const res = await api.post<Partial<TaskProjectTitle>[]>('/api/v1/hours/task-titles', { task_ids: unique.slice(i, i + IDS_PER_CALL) });
      if (!res.success) {
        console.error('❌ task_project_titles:', res.error);
        return { success: false, error: res.error || 'erro desconhecido', data: out, missing: false };
      }
      for (const row of res.data || []) {
        if (!row || !row.task_id || !row.project_id) continue;
        out.set(String(row.task_id), {
          task_id: String(row.task_id),
          project_id: String(row.project_id),
          nome: (row.nome ?? '').toString().trim(),
          is_proposal: row.is_proposal === true,
          archived: row.archived === true,
        });
      }
    }
    return { success: true, data: out, missing: false };
  },

  async getTitlesMap(taskIds: readonly string[]): Promise<TaskProjectTitles> {
    const res = await this.getTitles(taskIds);
    return res.data.size > 0 ? res.data : EMPTY;
  },
};
