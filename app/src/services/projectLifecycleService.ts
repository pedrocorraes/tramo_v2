import { api } from '../lib/apiClient.ts';

// ============================================================================
// Item 266 (R4, D5/D6) — recolher para acompanhamento e reabrir, pelas funções do banco (Bloco G):
// recolher_projeto conclui as tarefas abertas fora da Geral e grava 'Em Obra' (a tela mostra
// "Acompanhamento"); reabrir_projeto volta para 'Em Andamento' sem mexer nas tarefas.
// Só owner, admin e manager — o banco confere (42501); o status errado volta como P0001.
// ============================================================================

// A mesma lista de "concluída" do banco (public.is_done_task_status): a contagem do modal é o que o
// recolher vai concluir — status fora desta lista, em tarefa fora da Geral (inclusive tarefa sem coluna).
const DONE_TASK_STATUSES = ['concluido', 'concluído', 'done', 'finalizado', 'completed', 'feito'];

export const isDoneTaskStatus = (status?: string | null): boolean =>
  DONE_TASK_STATUSES.includes((status || '').trim().toLowerCase());

/** Item 266 (R4b): as tarefas que o recolher vai concluir — o modal mostra os nomes. */
export interface OpenPhaseTasks {
  count: number;
  names: string[];
}

/** Item 266 (R4b, Bloco J): o recolhimento ainda não reaberto do projeto (o último). */
export interface OpenRecolhimento {
  id: string;
  tarefas_concluidas: number;
  recolhido_em: string;
}

/** Item 266 (R4b, Bloco J): o que o reabrir fez com as tarefas do último recolhimento. */
export interface ReaberturaResult {
  total: number;
  devolvidas: number;
  puladas: number;
}

// Modo API: a API devolve o texto das funcoes do banco (403 sem permissao, 404 sem projeto, 422 status errado)
const apiLifecycleError = (res: { status: number; error?: string }, fallback: string): string => {
  switch (res.status) {
    case 403: return 'Sem permissão: só owner, admin ou manager recolhem ou reabrem o projeto.';
    case 422: return 'O status atual do projeto não permite esta ação. Recarregue a página e tente de novo.';
    case 404: return 'Projeto não encontrado.';
    default: return res.error || fallback;
  }
};

export const projectLifecycleService = {
  /** Tarefas abertas fora da Geral — as que o recolher vai concluir (quantas e os nomes). */
  async getOpenPhaseTasks(projectId: string): Promise<{ success: boolean; data?: OpenPhaseTasks; error?: string }> {
    const res = await api.get<OpenPhaseTasks>(`/api/v1/projects/${projectId}/open-phase-tasks`);
    return res.success ? { success: true, data: res.data } : { success: false, error: res.error || 'Erro ao contar as tarefas abertas.' };
  },

  /** Recolhe o projeto Em Andamento para acompanhamento; devolve quantas tarefas o banco concluiu. */
  async recolherProjeto(projectId: string): Promise<{ success: boolean; data?: number; error?: string }> {
    const res = await api.post<{ tasks_completed: number }>(`/api/v1/projects/${projectId}/recolher`);
    return res.success ? { success: true, data: res.data?.tasks_completed ?? 0 } : { success: false, error: apiLifecycleError(res, 'Erro ao recolher o projeto.') };
  },

  /** Item 266 (R4b, Bloco J): o último recolhimento ainda não reaberto (null se não houver). */
  async getOpenRecolhimento(projectId: string): Promise<{ success: boolean; data?: OpenRecolhimento | null; error?: string }> {
    const res = await api.get<OpenRecolhimento | null>(`/api/v1/projects/${projectId}/open-recolhimento`);
    return res.success ? { success: true, data: res.data ?? null } : { success: false, error: res.error || 'Erro ao ler o último recolhimento.' };
  },

  /**
   * Reabre o projeto em acompanhamento: volta para Em Andamento. Com `devolver`, as tarefas que o último
   * recolhimento concluiu e que ninguém alterou depois voltam ao status anterior (Bloco J); sem, ficam concluídas.
   */
  async reabrirProjeto(projectId: string, devolver = false): Promise<{ success: boolean; data?: ReaberturaResult; error?: string }> {
    const res = await api.post<{ tarefas_do_recolhimento?: number; devolvidas?: number; puladas?: number }>(`/api/v1/projects/${projectId}/reabrir`, { devolver });
    if (!res.success) return { success: false, error: apiLifecycleError(res, 'Erro ao reabrir o projeto.') };
    const r = res.data || {};
    return { success: true, data: { total: r.tarefas_do_recolhimento ?? 0, devolvidas: r.devolvidas ?? 0, puladas: r.puladas ?? 0 } };
  },
};
