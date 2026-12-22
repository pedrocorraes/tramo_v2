import { api } from '../lib/apiClient.ts';

// Item 304 (v1) — as tarefas da fase Geral da proposta: ao marcar a proposta como perdida, as tarefas abertas da Geral
// são arquivadas com a data da perda (archived_at = lost_at); ao restaurar, voltam as arquivadas com aquela data.
// Na API: /api/v1/proposal-tasks (uma transação por operação; só a gestão).

export interface GeneralColumn {
  id: string;
  title: string;
  order_index: number | null;
}

type Result<T> = { success: true; data: T } | { success: false; error: string };

type GeneralInfo = { column: GeneralColumn | null; archived: number };

const readGeneral = async (projectId: string): Promise<Result<GeneralInfo>> => {
  const res = await api.get<GeneralInfo>(`/api/v1/proposal-tasks/${projectId}`);
  if (!res.success || !res.data) return { success: false, error: res.error || 'Não foi possível ler a fase Geral.' };
  return { success: true, data: res.data };
};

export const proposalTasksService = {
  /** A fase Geral do projeto (null = o projeto não tem). */
  async getGeneralColumn(projectId: string): Promise<Result<GeneralColumn | null>> {
    const r = await readGeneral(projectId);
    return r.success ? { success: true, data: r.data.column } : r;
  },

  /** A fase Geral do projeto. No v2 ela nasce com o projeto (gatilho do banco) e a API não a apaga. */
  async ensureGeneralColumn(projectId: string): Promise<Result<GeneralColumn>> {
    const r = await this.getGeneralColumn(projectId);
    if (!r.success) return r;
    if (!r.data) return { success: false, error: 'A fase Geral deste projeto não foi encontrada.' };
    return { success: true, data: r.data };
  },

  /** Quantas tarefas da Geral estão arquivadas. */
  async countArchivedGeneralTasks(projectId: string, _generalColumnId: string): Promise<Result<number>> {
    const r = await readGeneral(projectId);
    return r.success ? { success: true, data: r.data.archived } : r;
  },

  /** Arquiva as tarefas abertas da Geral com a data da perda. */
  async archiveOpenGeneralTasks(projectId: string, lostAt: string): Promise<Result<{ archived: number }>> {
    const res = await api.post<{ archived: number }>(`/api/v1/proposal-tasks/${projectId}/archive`, { lost_at: lostAt });
    if (!res.success) return { success: false, error: res.error || 'Não foi possível guardar as tarefas da proposta.' };
    return { success: true, data: { archived: res.data?.archived ?? 0 } };
  },

  /** Volta as tarefas da Geral arquivadas com aquela data da perda. */
  async restoreGeneralTasks(projectId: string, lostAt: string): Promise<Result<{ restored: number }>> {
    const res = await api.post<{ restored: number }>(`/api/v1/proposal-tasks/${projectId}/restore`, { lost_at: lostAt });
    if (!res.success) return { success: false, error: res.error || 'Não foi possível restaurar as tarefas da proposta.' };
    return { success: true, data: { restored: res.data?.restored ?? 0 } };
  },
};
