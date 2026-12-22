import { api } from '../lib/apiClient.ts';

// Item 274.6: comentários da tarefa pelo serviço (antes a janela da tarefa lia e gravava direto no banco — regra 4 do
// CLAUDE.md; A7/G9 da varredura). Toda gravação filtra pelo escritório (regra 7).

export interface TaskComment {
  id: string;
  task_id: string;
  user_id: string;
  office_id?: string | null;
  content: string;
  created_at: string;
  user?: { full_name: string; avatar_url?: string };
}

const NO_PERMISSION = 'Só quem escreveu o comentário pode alterá-lo ou apagá-lo.';

export const taskCommentService = {
  async list(taskId: string): Promise<{ success: boolean; data?: TaskComment[]; error?: string }> {
    const res = await api.get<TaskComment[]>(`/api/v1/tasks/${taskId}/comments`);
    return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error || 'Erro ao carregar os comentários' };
  },

  async add(taskId: string, content: string): Promise<{ success: boolean; error?: string }> {
    const res = await api.post(`/api/v1/tasks/${taskId}/comments`, { content: content.trim() });
    if (res.success) return { success: true };
    return { success: false, error: res.status === 403 ? 'Sem permissão para comentar nesta tarefa.' : (res.error || 'Erro ao enviar o comentário') };
  },

  /** Só o autor altera (policy de UPDATE); 0 linhas = o banco não deixou. */
  async update(commentId: string, content: string): Promise<{ success: boolean; error?: string }> {
    const res = await api.patch(`/api/v1/task-comments/${commentId}`, { content: content.trim() });
    if (res.success) return { success: true };
    return { success: false, error: res.status === 403 || res.status === 404 ? NO_PERMISSION : (res.error || 'Erro ao editar o comentário') };
  },

  /** Só o autor apaga (policy de DELETE); 0 linhas = o banco não deixou. */
  async remove(commentId: string): Promise<{ success: boolean; error?: string }> {
    const res = await api.del(`/api/v1/task-comments/${commentId}`);
    if (res.success) return { success: true };
    return { success: false, error: res.status === 403 || res.status === 404 ? NO_PERMISSION : (res.error || 'Erro ao apagar o comentário') };
  },
};
