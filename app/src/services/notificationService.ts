import { api } from '../lib/apiClient.ts';
import { PROJECT_UNAVAILABLE } from '../utils/projectLabel.ts';
import { taskProjectTitleService } from './taskProjectTitleService.ts';
import { taskActivityService, ActivityEvent } from './taskActivityService';

// ============================================================================
// INTERFACES
// ============================================================================

export interface AppNotification {
    id: string;
    office_id: string;
    recipient_id: string;
    event_type: string;
    task_id: string | null;
    task_title: string;
    project_id: string;
    /** Item 278.4: nome do projeto da notificação (nulo = tarefa avulsa, de Escritório ou projeto apagado) */
    project_name: string | null;
    /** B2 (11/11/2026): o nome veio da função do banco — o projeto não se lê; o sino nunca abre a página dele */
    project_hidden?: boolean;
    actor_id: string | null;
    actor_name: string;
    payload: Record<string, any>;
    is_read: boolean;
    created_at: string;
}

// ============================================================================
// SERVICE
// ============================================================================

export const notificationService = {
    async getMyNotifications(limit = 20): Promise<{ success: boolean; data?: AppNotification[]; error?: string }> {
        // uma chamada: a API ja devolve o nome de quem agiu, do projeto e dos responsaveis citados
        const res = await api.get<AppNotification[]>('/api/v1/notifications', { limit });
        if (!res.success) return { success: false, error: res.error };
        const rows = res.data || [];
        // B2 (v1): o projeto que a pessoa não lê (a proposta) — o nome pela função do banco, pela tarefa; sem ele, "Projeto indisponível"
        const semNome = rows.filter((r) => r.project_id && !r.project_name && r.task_id).map((r) => r.task_id as string);
        const titles = semNome.length > 0 ? await taskProjectTitleService.getTitlesMap(semNome) : null;
        return {
            success: true,
            data: rows.map((r) => {
                if (!r.project_id || r.project_name) return r;
                const titled = r.task_id ? titles?.get(r.task_id) : undefined;
                return { ...r, project_name: titled?.nome || PROJECT_UNAVAILABLE, project_hidden: !!titled };
            }),
        };
    },

    // Query leve pro polling do badge — só a contagem, não a lista inteira.
    async getUnreadCount(): Promise<{ success: boolean; data?: number; error?: string }> {
        const res = await api.get<{ count: number }>('/api/v1/notifications/unread-count');
        return res.success ? { success: true, data: res.data?.count ?? 0 } : { success: false, error: res.error };
    },

    async markAsRead(notificationId: string): Promise<{ success: boolean; error?: string }> {
        const res = await api.post(`/api/v1/notifications/${notificationId}/read`);
        return res.success ? { success: true } : { success: false, error: res.error };
    },

    async markAllAsRead(): Promise<{ success: boolean; error?: string }> {
        const res = await api.post('/api/v1/notifications/read-all');
        return res.success ? { success: true } : { success: false, error: res.error };
    },

    async clearReadNotifications(): Promise<{ success: boolean; error?: string }> {
        const res = await api.del('/api/v1/notifications/read');
        return res.success ? { success: true } : { success: false, error: res.error };
    },

    // Reaproveita a MESMA lógica de tradução de taskActivityService.translateActivityEvent
    // (não duplica nenhum dos 6 casos) — AppNotification já carrega o mesmo formato de
    // payload (enriquecido com *_name acima) e event_type que ActivityEvent espera.
    translateNotification(n: AppNotification): string {
        return taskActivityService.translateActivityEvent(n as ActivityEvent);
    },

    // Segunda linha da notificação: o nome da tarefa — ou, no resumo de reagendamentos (Item 238), os nomes de todas
    getTaskSummary(n: AppNotification): string {
        const tasks = n.payload?.tasks;
        if (n.event_type === 'rescheduled_digest' && Array.isArray(tasks) && tasks.length > 1) {
            return tasks.map((t: { title?: string }) => t.title).filter(Boolean).join(', ');
        }
        return n.task_title;
    },
};
