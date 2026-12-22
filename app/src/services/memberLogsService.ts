import { api } from '../lib/apiClient.ts';
import { fillHiddenProjectNames } from './hoursByTypeService.ts';

// Item 298 (D2, R5-33): as horas de uma pessoa num período, para o Desempenho do membro — uma leitura só na API
// (GET /api/v1/hours/logs), sem o corte de 1.000 linhas do PostgREST.

export interface MemberTimeLog {
  id: string;
  user_id: string;
  task_id: string | null;
  start_time: string;
  end_time: string | null;
  duration_minutes: number | null;
  [key: string]: unknown;
  task?: {
    id: string;
    content: string;
    project_id: string | null;
    column_id: string | null;
    project: { nome_project: string } | null;
    column: { sector_id: string | null; sector: { name: string; color?: string | null } | null } | null;
  } | null;
  /** Item 309: o setor e o nome da tarefa de setor já excluída (task_id nulo) — colunas do Bloco 15 */
  setor_id?: string | null;
  tarefa_nome?: string | null;
  setor?: { name: string; color?: string | null } | null;
}

export const memberLogsService = {
  /** Os registros da pessoa que começaram entre start e end, do mais recente para o mais antigo. */
  async getMemberLogsBetween(userId: string, _officeId: string | null, start: Date, end: Date): Promise<{ success: boolean; data?: MemberTimeLog[]; error?: string }> {
    const res = await api.get<MemberTimeLog[]>('/api/v1/hours/logs', { from: start.toISOString(), to: end.toISOString(), user_id: userId });
    if (!res.success) return { success: false, error: res.error };
    const desc = (res.data || []).slice().reverse();
    return { success: true, data: await fillHiddenProjectNames(desc) };
  },
};
