import { api } from '../lib/apiClient.ts';

// ============================================================================
// projectMeetingService.ts — atas de reunião do projeto (project_meetings)
// Item 270 (#65): saiu de dentro do ProjectMeetingMinutes. Criar ata é de owner/admin/manager e de quem está
// na equipe do projeto (can_work_on_project no banco); alterar e apagar, de manager+ e do autor (Q-270.10,
// created_by DEFAULT auth.uid()); o banco recusa alterar e apagar sem erro (0 linhas) — aqui vira aviso.
// ============================================================================

export interface ProjectMeeting {
    id: string;
    project_id: string;
    title: string;
    date: string;
    content: string;
    /** Item 270 (Q-270.10): quem criou — atas antigas, sem autor, só manager+ muda */
    created_by: string | null;
}

const MEETING_NO_PERMISSION_CREATE = 'Sem permissão para criar ata neste projeto — só quem está na equipe do projeto e owner, admin e manager criam.';
const MEETING_NO_PERMISSION_CHANGE = 'Sem permissão para mudar esta ata — só quem a criou e owner, admin e manager mudam (as atas antigas, sem autor, só owner, admin e manager).';

export const projectMeetingService = {
    async listByProject(projectId: string): Promise<{ success: boolean; data?: ProjectMeeting[]; error?: string }> {
        const res = await api.get<ProjectMeeting[]>(`/api/v1/projects/${projectId}/meetings`);
        return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error || 'Erro ao carregar as atas.' };
    },

    /** Cria (sem id) ou altera (com id) uma ata. */
    async save(
        projectId: string,
        meetingId: string | null,
        fields: { title: string; date: string; content: string },
    ): Promise<{ success: boolean; error?: string }> {
        const res = meetingId
            ? await api.patch(`/api/v1/project-meetings/${meetingId}`, fields)
            : await api.post(`/api/v1/projects/${projectId}/meetings`, fields);
        if (res.success) return { success: true };
        if (res.status === 403) return { success: false, error: meetingId ? MEETING_NO_PERMISSION_CHANGE : MEETING_NO_PERMISSION_CREATE };
        return { success: false, error: res.error || 'Erro ao salvar a ata.' };
    },

    async remove(meetingId: string): Promise<{ success: boolean; error?: string }> {
        const res = await api.del(`/api/v1/project-meetings/${meetingId}`);
        if (res.success) return { success: true };
        return { success: false, error: res.status === 403 || res.status === 404 ? MEETING_NO_PERMISSION_CHANGE : (res.error || 'Erro ao excluir a ata.') };
    },
};
