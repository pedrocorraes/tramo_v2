import { api } from '../lib/apiClient.ts';
import { currentUser } from '../lib/currentUser.ts';
import { asPostgrest } from '../lib/serviceResult.ts';
import { mensagemDaExclusao } from './conviteService.ts';

// ============================================================================
// INTERFACES (Mantidas do seu código original)
// ============================================================================

export interface ProfileData {
    full_name?: string;
    role?: string;
    avatar_url?: string;
    office_id?: string;
}

export interface ProfileRecord {
    id: string;
    email: string;
    full_name: string | null;
    avatar_url: string | null;
    role: string | null;
    office_id: string | null;
    created_at: string;
    updated_at: string;
    is_active?: boolean | null;
    archived_at?: string | null;
    is_pending?: boolean | null;
    work_capacity?: number | null;
    valor_hora?: number | null;
    // 0=Domingo, 1=Segunda, ..., 6=Sábado — mesma convenção de Date.getDay(), sem conversão.
    dias_trabalho?: number[] | null;
    // Aviso ao sair do DayGuard (Item 230/231) — só owner/admin/manager alteram (trigger no banco)
    exit_warning_enabled?: boolean | null;
    exit_warning_interval_min?: number | null;
    /** Item 6 (Bloco 55): "Pode corrigir o próprio ponto" (services/pontoProprioService.ts lê; a engrenagem da Equipe grava) */
    pode_corrigir_ponto?: boolean | null;
    // Item 281 (Bloco PE-1): telefone e data de nascimento (AAAA-MM-DD) — a própria pessoa, owner e admin editam
    phone?: string | null;
    data_nascimento?: string | null;
}

// Item 241 — rastro de troca de papel (tabela profile_role_changes, preenchida por trigger no banco)
export interface RoleChangeRecord {
    id: string;
    old_role: string | null;
    new_role: string;
    created_at: string;
    changed_by_name: string | null; // null = SQL Editor / serviço
}

// ============================================================================
// SERVICE
// ============================================================================

export const teamService = {
    /** Item 299 (v1): quantas tarefas abertas a pessoa tem (fora de projeto arquivado; a série conta uma vez) — o aviso ao arquivar. */
    async getOpenTasksCount(profileId: string): Promise<{ success: boolean; data?: number; error?: string }> {
        const res = await api.get<{ count: number }>('/api/v1/hours/open-tasks', { user_id: profileId });
        return res.success ? { success: true, data: res.data?.count ?? 0 } : { success: false, error: res.error };
    },

    // Item 275.8 (H do 274.14): gravações que as telas faziam direto no banco — a MESMA chamada e a MESMA resposta
    // ({ data, error }) de antes; quem chama trata o resultado como já tratava (sem mudar comportamento).
    updateProfileRaw(profileId: string, fields: Record<string, unknown>): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
        // a API carimba o updated_at sozinha e recusa campo fora da lista (400); quem pode mudar o que e do banco
        const { updated_at: _updatedAt, ...body } = fields;
        return api.patch(`/api/v1/team/members/${profileId}`, body).then(asPostgrest);
    },

    /**
     * Get all profiles for the CURRENT USER'S OFFICE
     */
    /** Item 276.6: quantos usuários contam no limite do plano — ativos e convites pendentes do escritório, sem o
     *  papel client (quem está arquivado não conta). */
    async countOfficeUsers(): Promise<{ success: boolean; data?: number; error?: string }> {
        const res = await api.get<{ count: number }>('/api/v1/team/count');
        return res.success ? { success: true, data: res.data?.count ?? 0 } : { success: false, error: res.error || 'Erro ao contar os usuários.' };
    },

    /** Todos os perfis do escritorio, inclusive arquivados (a tarefa e as horas continuam apontando para quem saiu). */
    async getAllOfficeProfiles(): Promise<any[]> {
        const [active, archived] = await Promise.all([
            teamService.getProfiles(),
            // arquivados com nome e avatar, para todo o escritorio (como a RLS de profiles sempre mostrou)
            api.get<ProfileRecord[]>('/api/v1/team/archived', { basic: 1 }).catch(() => ({ success: false, data: [] as ProfileRecord[] })),
        ]);
        const map = new Map<string, any>();
        [...(archived.data || []), ...(active.data || [])].forEach((p: any) => map.set(p.id, p));
        return [...map.values()];
    },

    async getProfiles(): Promise<{ success: boolean; data?: ProfileRecord[]; error?: string }> {
        // so os ativos do escritorio (inclui os convites pendentes), do mais novo para o mais antigo
        const res = await api.get<ProfileRecord[]>('/api/v1/team/members');
        return res.success ? { success: true, data: res.data || [] } : { success: false, error: 'Erro ao buscar perfis: ' + res.error };
    },

    /**
     * Configuração do aviso de saída do usuário logado (DayGuard).
     * Falha/ausência = padrão (ligado, 30 min).
     */
    async getMyExitWarningSettings(): Promise<{ enabled: boolean; intervalMin: number }> {
        const fallback = { enabled: true, intervalMin: 30 };
        const res = await api.get<{ enabled: boolean | null; interval_min: number | null }>('/api/v1/me/exit-warning');
        if (!res.success || !res.data) return fallback;
        return { enabled: res.data.enabled ?? true, intervalMin: res.data.interval_min ?? 30 };
    },

    /**
     * Get current user's profile
     */
    async getCurrentUserProfile(): Promise<{ success: boolean; data?: ProfileRecord; error?: string }> {
        const me = currentUser.get();
        if (!me) return { success: false, error: 'Usuário não autenticado' };
        const res = await api.get<ProfileRecord>(`/api/v1/team/members/${me.id}`);
        if (res.success && res.data) return { success: true, data: res.data };
        return { success: false, error: res.status === 404 ? 'Perfil não encontrado' : 'Erro ao buscar perfil: ' + res.error };
    },

    /**
     * Update a profile
     * Lógica original: Usuário só edita o próprio perfil.
     * Adição de segurança: Verifica office_id para garantir consistência.
     */
    async updateProfile(profileId: string, profileData: ProfileData): Promise<{ success: boolean; data?: ProfileRecord; error?: string }> {
        const me = currentUser.get();
        if (!me) return { success: false, error: 'Usuário não autenticado' };
        if (me.id !== profileId) return { success: false, error: 'Você só pode editar seu próprio perfil' };
        const body: Record<string, unknown> = {};
        if (profileData.full_name !== undefined) body.full_name = profileData.full_name;
        if (profileData.avatar_url !== undefined) body.avatar_url = profileData.avatar_url;
        const res = await api.patch<ProfileRecord>(`/api/v1/team/members/${profileId}`, body);
        return res.success ? { success: true, data: res.data } : { success: false, error: 'Erro ao atualizar perfil: ' + res.error };
    },

    /**
     * Get profile by ID
     * CORREÇÃO DO ERRO DO TYPESCRIPT AQUI
     */
    async getProfileById(profileId: string): Promise<{ success: boolean; data?: ProfileRecord; error?: string }> {
        // o banco entrega o proprio perfil ou o de quem e do mesmo escritorio; senao 404
        const res = await api.get<ProfileRecord>(`/api/v1/team/members/${profileId}`);
        if (res.success && res.data) return { success: true, data: res.data };
        return { success: false, error: res.status === 404 ? 'Perfil não encontrado' : 'Erro ao buscar perfil: ' + res.error };
    },

    /**
     * Invite a new member
     * Lógica original preservada + Vinculação automática ao Office
     */
    async inviteMember(
        email: string,
        role: string,
        fullName?: string,
        _targetOfficeId?: string
    ): Promise<{ success: boolean; error?: string; reactivated?: boolean; id?: string; officeId?: string }> {
        // o escritorio vem do token (targetOfficeId nao vale mais); a API cria o perfil pendente E manda o e-mail de convite
        // (link "Aceitar convite"). Quem este escritorio tinha arquivado volta com o mesmo perfil: 200 em vez de 201
        // (reactivated). Quem nao pode convidar o papel recebe 403 antes de qualquer consulta de e-mail.
        // Item 4: o id e o escritorio do perfil (a chave do Sócio é gravada em seguida, no convite como Sócio)
        const res = await api.post<ProfileRecord>('/api/v1/team/invitations', { email: email.trim(), role, full_name: fullName || undefined });
        if (res.success) return { success: true, reactivated: res.status === 200, id: res.data?.id, officeId: res.data?.office_id ?? undefined };
        if (res.code === 'TEAM-EMAIL-EXISTS') return { success: false, error: 'Este e-mail já está cadastrado' };
        return { success: false, error: res.error || 'Erro ao criar convite' };
    },

    async getTaskCenterOrder(): Promise<Record<string, string[]>> {
        const res = await api.get<Record<string, string[]>>('/api/v1/me/task-center-order');
        return res.success && res.data ? res.data : {};
    },

    async saveTaskCenterOrder(order: Record<string, string[]>): Promise<{ success: boolean; error?: string }> {
        const res = await api.put('/api/v1/me/task-center-order', order);
        return res.success ? { success: true } : { success: false, error: res.error };
    },

    /**
     * Remove a member
     * Lógica original preservada + Segurança de Office
     */
    async getArchivedProfiles(): Promise<{ success: boolean; data?: ProfileRecord[]; error?: string }> {
        // owner/admin/manager (a aba Arquivados da tela de Equipe)
        const res = await api.get<ProfileRecord[]>('/api/v1/team/archived');
        return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error };
    },

    async archiveMember(profileId: string): Promise<{ success: boolean; error?: string }> {
        if (currentUser.get()?.id === profileId) return { success: false, error: 'Você não pode arquivar sua própria conta.' };
        // arquivar tira o acesso na hora e encerra as sessoes da pessoa; a hierarquia de papeis e do banco
        const res = await api.post(`/api/v1/team/members/${profileId}/archive`);
        return res.success ? { success: true } : { success: false, error: res.error };
    },

    async reactivateMember(profileId: string): Promise<{ success: boolean; error?: string }> {
        const res = await api.post(`/api/v1/team/members/${profileId}/reactivate`);
        return res.success ? { success: true } : { success: false, error: res.error };
    },

    async removeMember(profileId: string): Promise<{ success: boolean; error?: string }> {
        if (currentUser.get()?.id === profileId) return { success: false, error: 'Você não pode excluir sua própria conta por aqui.' };
        // so o convite pendente (sem conta) se apaga; quem tem conta se arquiva. Bloco 60: pela funcao excluir_convite (sem
        // novo responsavel; o convite com tarefas passa pela janela, conviteService.excluir)
        const res = await api.del(`/api/v1/team/members/${profileId}`);
        // Bloco 60: nunca a mensagem crua do banco (a ligacao que impede vira a frase em portugues)
        return res.success ? { success: true } : { success: false, error: mensagemDaExclusao({ code: res.code, message: res.error }) };
    },

    // Item 241 — trocar o PAPEL de uma pessoa. Quem pode é decidido pelo banco (guard_profiles_update + profiles_update,
    // Itens 231/232): só owner/admin, nunca o próprio papel, admin só em manager/team/member, e o escritório nunca fica
    // sem owner ativo (guard_last_owner). A tela só esconde o que o banco recusaria.
    /**
     * Item 275.2 (#7, passo 4): transfere a propriedade do escritório pela função do banco transfer_ownership (Item 249) —
     * só o owner ativo; a outra pessoa precisa ser do escritório, ativa, com conta e não cliente; o owner atual passa ao
     * papel escolhido. Tudo é conferido pelo banco; a mensagem dele volta sem o prefixo técnico.
     */
    // Item 4 (Bloco 54): 'socio' = o Titular antigo fica Administrador com a chave ligada (o banco grava a chave)
    async transferOwnership(newOwnerId: string, myNewRole: 'socio' | 'admin' | 'manager' | 'team' | 'member'): Promise<{ success: boolean; error?: string }> {
        // a funcao transfer_ownership do banco confere tudo; a mensagem vem sem o prefixo tecnico
        const res = await api.post('/api/v1/team/transfer-ownership', { new_owner_id: newOwnerId, my_new_role: myNewRole });
        return res.success ? { success: true } : { success: false, error: res.error || 'Não foi possível transferir a propriedade.' };
    },

    async changeMemberRole(profileId: string, newRole: string): Promise<{ success: boolean; error?: string }> {
        if (currentUser.get()?.id === profileId) return { success: false, error: 'Você não pode alterar o seu próprio papel.' };
        // recusa explicita (403/422 com a regra) no lugar das "0 linhas" silenciosas da RLS
        const res = await api.put(`/api/v1/team/members/${profileId}/role`, { role: newRole });
        return res.success ? { success: true } : { success: false, error: res.error || 'Sem permissão para alterar o papel desta pessoa.' };
    },

    // Últimas trocas de papel de uma pessoa (quem mudou, de qual para qual, quando). changed_by → auth.users: nomes
    // em consulta separada. Se a tabela ainda não existe, devolve lista vazia (a tela só não mostra o rastro).
    async getRoleChanges(profileId: string, limit = 5): Promise<{ success: boolean; data?: RoleChangeRecord[]; error?: string }> {
        // os nomes ja vem juntos (inclusive de quem foi arquivado)
        const res = await api.get<RoleChangeRecord[]>(`/api/v1/team/members/${profileId}/role-changes`, { limit });
        return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error };
    }
};