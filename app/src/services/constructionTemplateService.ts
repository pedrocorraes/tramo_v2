import { api } from '../lib/apiClient.ts';

// ============================================================================
// INTERFACES
// ============================================================================

export interface ConstructionTemplateStage {
    id: string;
    construction_template_id: string;
    name: string;
    order_index: number;
    /** Item 305, Bloco 53: o "Concluído quando" e o "Vale para" (só no roteiro; a aba Obra não os leva) */
    concluido_quando?: string | null;
    vale_para?: string | null;
    created_at: string;
    updated_at: string;
}

export interface ConstructionTemplate {
    id: string;
    name: string;
    description: string;
    office_id: string;
    user_id: string;
    created_at: string;
    updated_at: string;
    stages?: ConstructionTemplateStage[];
    /** Item 305, Bloco 53: a cópia padrão do escritório (do roteiro do sistema) — não se exclui, só se edita */
    is_default?: boolean;
    /** Item 300 (R4-23): quantas etapas o roteiro tem (lido na lista) */
    stage_count?: number;
}

// ============================================================================
// SERVICE
// ============================================================================

export const constructionTemplateService = {

    /**
     * List all construction templates belonging to the current user's office.
     */
    async getTemplates(): Promise<{ success: boolean; data?: ConstructionTemplate[]; error?: string }> {
        const res = await api.get<ConstructionTemplate[]>('/api/v1/construction-templates');
        return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error || 'Erro ao carregar templates de obra' };
    },

    /**
     * Get a single construction template by ID, including its stages ordered by order_index.
     */
    async getTemplateById(id: string): Promise<{ success: boolean; data?: ConstructionTemplate; error?: string; notFound?: boolean }> {
        // a API ja devolve o modelo com as etapas por order_index (outro escritorio = 404)
        const res = await api.get<ConstructionTemplate>(`/api/v1/construction-templates/${id}`);
        if (res.success) return { success: true, data: res.data };
        return res.status === 404
            ? { success: false, error: 'Template de obra não encontrado', notFound: true }
            : { success: false, error: res.error || 'Erro ao carregar template de obra' };
    },

    /**
     * Item 305, Bloco 53: a cópia padrão do roteiro do sistema para o escritório, na primeira vez que a gestão abre a página
     * dos roteiros (o banco decide: só a gestão, com os roteiros no plano, fora do somente leitura; uma vez só). Devolve o id
     * da cópia padrão ou nulo (nada a fazer).
     */
    async ensureDefaultTemplate(): Promise<{ success: boolean; data?: string | null; error?: string }> {
        const res = await api.post<{ id: string | null }>('/api/v1/construction-templates/ensure-default');
        if (!res.success) {
            console.error('⚠️ Error ensuring the default construction template:', res.error);
            return { success: false, error: res.error || 'Erro ao preparar o roteiro padrão' };
        }
        return { success: true, data: res.data?.id ?? null };
    },

    /**
     * Item 305, Bloco 53: duplica um roteiro do escritório (também a cópia padrão), com as etapas, o "Concluído quando" e o
     * "Vale para". A cópia nasce comum. O banco confere quem pode (a gestão), o plano e o somente leitura.
     */
    async duplicateTemplate(id: string, name: string): Promise<{ success: boolean; data?: string; error?: string }> {
        const res = await api.post<{ id: string }>(`/api/v1/construction-templates/${id}/duplicate`, { name });
        if (!res.success || !res.data?.id) return { success: false, error: res.error || 'Erro ao duplicar o roteiro' };
        return { success: true, data: res.data.id };
    },

    /**
     * Create a new construction template linked to the current user's office.
     */
    async createTemplate(
        templateData: Pick<ConstructionTemplate, 'name' | 'description'>
    ): Promise<{ success: boolean; data?: ConstructionTemplate; error?: string }> {
        const res = await api.post<ConstructionTemplate>('/api/v1/construction-templates', { name: templateData.name, description: templateData.description || '' });
        return res.success ? { success: true, data: res.data } : { success: false, error: res.error || 'Erro ao criar template de obra' };
    },

    /**
     * Update the name and/or description of a construction template.
     * Enforces office_id guard for security.
     */
    async updateTemplate(
        id: string,
        updates: Partial<Pick<ConstructionTemplate, 'name' | 'description'>>
    ): Promise<{ success: boolean; data?: ConstructionTemplate; error?: string }> {
        const res = await api.patch<ConstructionTemplate>(`/api/v1/construction-templates/${id}`, updates);
        return res.success ? { success: true, data: res.data } : { success: false, error: res.error || 'Erro ao atualizar template de obra' };
    },

    /**
     * Delete a construction template. Stages are removed automatically via CASCADE.
     * Enforces office_id guard for security.
     */
    async deleteTemplate(id: string): Promise<{ success: boolean; error?: string }> {
        // as etapas saem junto (CASCADE no banco)
        const res = await api.del(`/api/v1/construction-templates/${id}`);
        return res.success ? { success: true } : { success: false, error: res.error || 'Erro ao excluir template de obra' };
    },

    /**
     * Sync stages for a construction template using the Update-by-Delete pattern.
     * Deletes all existing stages and inserts the new ordered set in a single operation.
     * This is the safest approach for reordering and bulk editing.
     */
    async syncStages(
        templateId: string,
        stages: Array<Pick<ConstructionTemplateStage, 'name' | 'order_index' | 'concluido_quando' | 'vale_para'> & { id?: string }>
    ): Promise<{ success: boolean; data?: ConstructionTemplateStage[]; error?: string }> {
        // numa transacao so e validando TUDO antes de apagar as etapas antigas (o front apagava e depois inseria)
        const res = await api.put<ConstructionTemplateStage[]>(`/api/v1/construction-templates/${templateId}/stages`, {
            stages: stages.map((s, index) => ({ id: s.id, name: s.name, order_index: s.order_index ?? index, concluido_quando: s.concluido_quando ?? '', vale_para: s.vale_para ?? '' })),
        });
        return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error || 'Erro ao sincronizar etapas do template' };
    },
};
