import { api } from '../lib/apiClient.ts';

// ============================================================================
// INTERFACE
// ============================================================================

export interface TaskCollaborator {
    id: string;
    task_id: string;
    user_id: string;
    created_at: string;
    // teamMembers (TaskDetailsModal.tsx) só traz ativos — sem isso, colaborador
    // arquivado virava "Usuário removido" (rótulo errado: sugere exclusão, não
    // arquivamento).
    profile?: { full_name: string; avatar_url?: string | null; is_active?: boolean | null };
}

// ============================================================================
// SERVICE
// ============================================================================

export const taskCollaboratorService = {
    /**
     * Item 306 (Bloco 21, resposta 4): as tarefas (entre `taskIds`) em que a pessoa é colaboradora — o colaborador conta
     * como o responsável, e a Lista do projeto libera nelas o status e a prioridade. Lotes de 100 ids (a URL não estoura);
     * uma leitura que falha devolve o conjunto vazio (a linha só fica travada, como antes).
     */
    async listMyCollaborationTaskIds(userId: string, taskIds: string[]): Promise<Set<string>> {
        const mine = new Set<string>();
        for (let i = 0; i < taskIds.length; i += 200) {
            const res = await api.post<string[]>('/api/v1/hours/collaborations', { user_id: userId, task_ids: taskIds.slice(i, i + 200) });
            if (!res.success) {
                console.error('❌ Erro ao ler as colaborações da pessoa:', res.error);
                return new Set<string>();
            }
            (res.data || []).forEach((id) => mine.add(id));
        }
        return mine;
    },

    /**
     * Get all collaborators for a specific task
     */
    async getCollaborators(taskId: string): Promise<{ success: boolean; data?: TaskCollaborator[]; error?: string }> {
        // a API ja devolve cada colaborador com o perfil (inclusive arquivado: o rotulo "Arquivado" depende de is_active)
        const res = await api.get<TaskCollaborator[]>(`/api/v1/tasks/${taskId}/collaborators`);
        return res.success ? { success: true, data: res.data || [] } : { success: false, error: 'Erro ao buscar colaboradores: ' + (res.error || '') };
    },

    /**
     * Set collaborators for a task (replaces all existing collaborators)
     */
    async setCollaborators(taskId: string, userIds: string[]): Promise<{ success: boolean; error?: string }> {
        // substitui todos numa transacao so: se nao puder, nada muda (o front apagava e depois inseria)
        const res = await api.put(`/api/v1/tasks/${taskId}/collaborators`, { user_ids: userIds });
        return res.success ? { success: true } : { success: false, error: 'Erro ao adicionar colaboradores: ' + (res.error || '') };
    },

    /**
     * Add a single collaborator to a task
     */
    async addCollaborator(taskId: string, userId: string): Promise<{ success: boolean; data?: TaskCollaborator; error?: string }> {
        const res = await api.post<TaskCollaborator>(`/api/v1/tasks/${taskId}/collaborators`, { user_id: userId });
        return res.success ? { success: true, data: res.data } : { success: false, error: 'Erro ao adicionar colaborador: ' + (res.error || '') };
    },

    /**
     * Remove a single collaborator from a task
     */
    async removeCollaborator(taskId: string, userId: string): Promise<{ success: boolean; error?: string }> {
        const res = await api.del(`/api/v1/tasks/${taskId}/collaborators/${userId}`);
        return res.success ? { success: true } : { success: false, error: 'Erro ao remover colaborador: ' + (res.error || '') };
    }
};