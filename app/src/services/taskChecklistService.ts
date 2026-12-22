import { api } from '../lib/apiClient.ts';

export interface ChecklistItem {
    id: string;
    task_id: string;
    content: string;
    completed: boolean;
    assignee_id?: string | null; // Garantindo que aceite null
    order_index: number;
    user_id: string;
    created_at: string;
    /** Bloco 21 (v1): quem criou o item (o autor apaga; o Coordenador não apaga o dos outros) */
    created_by?: string | null;
}

export interface CreateChecklistItemParams {
    task_id: string;
    content: string;
    assignee_id?: string;
    order_index?: number;
}

// Revisão do Item 274 (18/10/2026): as gravações NÃO filtram por office_id — o item de checklist nasce sem escritório
// (createChecklistItem não grava e nenhum gatilho preenche), então o filtro do 274.14 (G3) recusava marcar, editar,
// apagar e reordenar quase todos os itens. O isolamento é do banco: as policies usam can_edit_task(task_id).
// Filtrar por escritório aqui depende de um gatilho que preencha task_checklists.office_id (proposta na revisão).

export const taskChecklistService = {
    // --- MÉTODOS ORIGINAIS (Mantidos da sua lógica) ---

    async getChecklistItems(taskId: string): Promise<{ success: boolean; data?: ChecklistItem[]; error?: string }> {
        const res = await api.get<ChecklistItem[]>(`/api/v1/tasks/${taskId}/checklist`);
        return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error };
    },

    async createChecklistItem(params: CreateChecklistItemParams): Promise<{ success: boolean; data?: ChecklistItem; error?: string }> {
        // o item vai para o fim sozinho; autor e escritorio vem do token
        const res = await api.post<ChecklistItem>(`/api/v1/tasks/${params.task_id}/checklist`, { content: params.content, assignee_id: params.assignee_id, order_index: params.order_index });
        return res.success ? { success: true, data: res.data } : { success: false, error: res.error };
    },

    async updateChecklistItem(id: string, params: { content?: string; completed?: boolean; assignee_id?: string | null }): Promise<{ success: boolean; data?: ChecklistItem; error?: string }> {
        const res = await api.patch<ChecklistItem>(`/api/v1/checklist-items/${id}`, params);
        if (res.success) return { success: true, data: res.data };
        return { success: false, error: res.status === 403 || res.status === 404 ? 'Sem permissão para alterar este item.' : res.error };
    },

    async toggleChecklistItem(id: string, completed: boolean, _userId: string): Promise<{ success: boolean; data?: ChecklistItem; error?: string }> {
        // quem pode marcar (responsavel do item, equipe da tarefa, manager+) e decidido pelo banco; sem as 4 consultas de antes
        const res = await api.patch<ChecklistItem>(`/api/v1/checklist-items/${id}`, { completed });
        if (res.success) return { success: true, data: res.data };
        return { success: false, error: res.status === 403 || res.status === 404 ? 'Você não tem permissão para marcar/desmarcar este item.' : res.error };
    },

    async deleteChecklistItem(id: string): Promise<{ success: boolean; error?: string }> {
        const res = await api.del(`/api/v1/checklist-items/${id}`);
        if (res.success) return { success: true };
        return { success: false, error: res.status === 403 || res.status === 404 ? 'Sem permissão para apagar este item.' : res.error };
    },

    async assignChecklistItem(itemId: string, assigneeId: string | null): Promise<{ success: boolean; data?: ChecklistItem; error?: string }> {
        return this.updateChecklistItem(itemId, { assignee_id: assigneeId });
    },

    // --- MÉTODOS DE COMPATIBILIDADE (Aliases) ---
    // Estes métodos servem para que o CalendarTaskModal e TaskDetailsModal funcionem sem precisar reescrevê-los

    async addItem(taskId: string, content: string) {
        return this.createChecklistItem({ task_id: taskId, content });
    },

    async toggleItem(itemId: string, completed: boolean, userId: string) {
        return this.toggleChecklistItem(itemId, completed, userId);
    },

    async deleteItem(itemId: string) {
        return this.deleteChecklistItem(itemId);
    },

    // --- PERSIST\u00caNCIA DE REORDENAÇÃO VIA DnD ---
    // Persiste o order_index de cada item em paralelo.
    // A coluna order_index JÁ EXISTE na tabela task_checklists (confirmado).
    // taskId: a API reordena a lista de UMA tarefa, tudo ou nada (so no modo API)
    async batchUpdateChecklistOrder(items: { id: string; order_index: number }[], taskId?: string): Promise<{ success: boolean; error?: string }> {
        if (!taskId) return { success: false, error: 'Tarefa não informada para reordenar o checklist.' };
        const res = await api.post(`/api/v1/tasks/${taskId}/checklist/reorder`, { items });
        if (res.success) return { success: true };
        return { success: false, error: res.status === 403 || res.status === 404 ? 'Sem permissão para reordenar este checklist.' : res.error };
    }
};
