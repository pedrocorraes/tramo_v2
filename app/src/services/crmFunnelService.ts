import { api } from '../lib/apiClient.ts';
import { currentUser } from '../lib/currentUser.ts';

// ── Defaults ──────────────────────────────────────────────────────────────────
export const DEFAULT_CRM_STAGES: string[] = [
    'Contato Inicial',
    'Reunião',
    'Elaboração',
    'Apresentação',
    'Negociação',
    'Aguardando Aprovação',
];

// Item 271.26 (#46-F): o funil deixa de viver no navegador de cada pessoa (chave abaixo) e passa a ser lido e gravado
// na tabela office_crm_funnel (Item 260: office_id PK, stages jsonb, updated_by; leitura do escritório, gravação
// owner/admin/manager). A chave antiga é apagada ao carregar. Escritório sem linha → etapas padrão.
const LEGACY_STORAGE_KEY = (officeId: string) => `crm_funnel_stages_${officeId}`;

const cleanStages = (stages: unknown): string[] =>
    Array.isArray(stages) ? stages.filter((s): s is string => typeof s === 'string' && s.trim() !== '').map((s) => s.trim()) : [];

// ── Service ───────────────────────────────────────────────────────────────────
export const crmFunnelService = {
    /**
     * Etapas do funil do escritório, lidas de office_crm_funnel (Item 271.26). Sem linha ou sem escritório
     * (convidado do portal), as etapas padrão.
     */
    async loadStages(): Promise<string[]> {
        const officeId = currentUser.get()?.officeId;
        if (!officeId) return DEFAULT_CRM_STAGES;
        try { localStorage.removeItem(LEGACY_STORAGE_KEY(officeId)); } catch { /* sem localStorage */ }
        const res = await api.get<{ stages?: unknown }>('/api/v1/office/crm-funnel');
        if (!res.success) return DEFAULT_CRM_STAGES;
        const stages = cleanStages(res.data?.stages);
        return stages.length > 0 ? stages : DEFAULT_CRM_STAGES;
    },

    /**
     * Grava as etapas do funil do escritório em office_crm_funnel (owner/admin/manager — a RLS recusa os demais).
     */
    /** As propostas da etapa `from` (sem diferenciar maiúsculas) passam para `to` — a etapa renomeada ou removida no editor. */
    async moveProposalsStage(from: string, to: string): Promise<{ success: boolean; moved?: number; error?: string }> {
        const res = await api.post<{ moved: number }>('/api/v1/office/crm-funnel/move', { from, to });
        return res.success ? { success: true, moved: res.data?.moved ?? 0 } : { success: false, error: res.error };
    },

    /** Quantas propostas abertas (não perdidas) estão na etapa — o aviso antes de remover ou renomear a etapa. */
    async countOpenProposalsInStage(stage: string): Promise<{ success: boolean; count?: number; error?: string }> {
        const res = await api.get<any[]>('/api/v1/projects', { include_lost: true });
        if (!res.success) return { success: false, error: res.error };
        const alvo = stage.trim().toLowerCase();
        const count = (res.data || []).filter((p) => p.status === 'Proposta' && !p.lost && String(p.stage || '').trim().toLowerCase() === alvo).length;
        return { success: true, count };
    },

    async saveStages(stages: string[]): Promise<{ success: boolean; error?: string }> {
        const clean = cleanStages(stages);
        if (clean.length === 0) return { success: false, error: 'O funil precisa de pelo menos uma etapa.' };
        const res = await api.put('/api/v1/office/crm-funnel', { stages: clean });
        if (res.success) return { success: true };
        return { success: false, error: res.status === 403 ? 'Só owner, admin e manager alteram o funil do escritório.' : (res.error || 'Erro ao salvar o funil.') };
    },
};
