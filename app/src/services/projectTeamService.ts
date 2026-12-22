import { api } from '../lib/apiClient.ts';

// ============================================================================
// projectTeamService.ts — Item 270 (#65): equipe autorizada do projeto ("Add Equipe")
// Tabela project_team_members (Bloco A): só team e member do escritório entram (gatilho
// trg_project_team_members_guard, que também copia o office_id do projeto); ler é o escritório,
// incluir e remover é owner/admin/manager (RLS).
// ============================================================================

export interface ProjectTeamMember {
    id: string;
    project_id: string;
    user_id: string;
    added_by: string | null;
    created_at: string;
}

const NO_PERMISSION = 'Sem permissão: só owner, admin e manager mudam a equipe do projeto.';

// Vários componentes da página do projeto perguntam a mesma coisa ao abrir — uma consulta por
// projeto e pessoa a cada 30 s; incluir ou remover alguém limpa o cache daquele projeto.
const MEMBER_CACHE_MS = 30_000;
const memberCache = new Map<string, { at: number; promise: Promise<boolean> }>();
const clearMemberCache = (projectId: string) => {
    for (const key of Array.from(memberCache.keys())) {
        if (key.startsWith(`${projectId}:`)) memberCache.delete(key);
    }
};

export const projectTeamService = {
    async listByProject(projectId: string): Promise<{ success: boolean; data?: ProjectTeamMember[]; error?: string }> {
        const res = await api.get<ProjectTeamMember[]>(`/api/v1/projects/${projectId}/team`);
        return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error || 'Erro ao ler a equipe do projeto.' };
    },

    /** A pessoa está na equipe autorizada do projeto? Falha de leitura = não (a tela esconde, o banco decide). */
    isMember(projectId: string, userId: string, _officeId: string): Promise<boolean> {
        const key = `${projectId}:${userId}`;
        const cached = memberCache.get(key);
        if (cached && Date.now() - cached.at < MEMBER_CACHE_MS) return cached.promise;

        const promise = (async () => {
            const res = await api.get<ProjectTeamMember[]>(`/api/v1/projects/${projectId}/team`);
            if (!res.success) {
                console.error('❌ projectTeamService.isMember:', res.error);
                memberCache.delete(key);
                return false;
            }
            return (res.data || []).some((m) => m.user_id === userId);
        })();
        memberCache.set(key, { at: Date.now(), promise });
        return promise;
    },

    /** Projetos do escritório em que a pessoa está na equipe autorizada (Minhas Tarefas). Falha de leitura = nenhum. */
    async listMyProjectIds(_userId: string, _officeId: string): Promise<Set<string>> {
        // "os meus": a pessoa vem do token
        const res = await api.get<string[]>('/api/v1/me/team-projects');
        if (!res.success) {
            console.error('❌ projectTeamService.listMyProjectIds:', res.error);
            return new Set();
        }
        return new Set(res.data || []);
    },

    async addMember(projectId: string, userId: string): Promise<{ success: boolean; error?: string }> {
        const res = await api.post(`/api/v1/projects/${projectId}/team`, { user_id: userId });
        if (res.success) {
            clearMemberCache(projectId);
            return { success: true };
        }
        // 422 traz a mensagem do gatilho do banco (ex.: so team e member entram)
        return { success: false, error: res.status === 409 ? 'Essa pessoa já está na equipe do projeto.' : res.status === 403 ? NO_PERMISSION : (res.error || 'Erro ao incluir na equipe do projeto.') };
    },

    async removeMember(projectId: string, userId: string): Promise<{ success: boolean; error?: string }> {
        const res = await api.del(`/api/v1/projects/${projectId}/team/${userId}`);
        if (res.success) {
            clearMemberCache(projectId);
            return { success: true };
        }
        return { success: false, error: res.status === 403 || res.status === 404 ? NO_PERMISSION : (res.error || 'Erro ao remover da equipe do projeto.') };
    },
};
