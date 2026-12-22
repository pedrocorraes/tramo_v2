import { api } from '../lib/apiClient.ts';
import { asPostgrest } from '../lib/serviceResult.ts';
import { isOpenProposalProject } from '../utils/proposalAccess.ts';

export interface Proposal {
    id?: string;
    project_id: string;
    escopo?: string;
    valor?: number | null;
    prazo?: string;
    condicoes_pagamento?: string;
    /** Item 265 (#54): trava do "Fechar Contrato" — gravada só pelo banco (closeProposal), nunca pelo upsert. */
    closed_at?: string | null;
    closed_by?: string | null;
}

/** Item 265 (#54): o que o modal do "Fechar Contrato" mostra antes de confirmar. */
export interface ClosePreview {
    /** proposta já fechada (closed_at preenchido) — o fechamento não roda de novo */
    isClosed: boolean;
    closedAt: string | null;
    /** rascunho do pré-dimensionamento salvo (mesma regra do zíper: lista não vazia) */
    hasDraft: boolean;
    /** briefings do projeto: 0 = cria, 1 = completa só o vazio, 2+ = não mexe (Q-265.2) */
    briefingCount: number;
    briefingTemplateId: string | null;
    briefingTemplateName: string | null;
    /** fases além de "Geral" e tarefas — com qualquer uma, o template não é aplicado (Q-54.3) */
    structure: { phases: number; tasks: number };
    /** Item 295.3: o Valor Total Estimado da proposta (project_proposals.valor) e o Valor Contratado atual (projects.budget) */
    valor: number | null;
    currentBudget: number | null;
}

export type CloseProposalResult =
    | { success: true; closedAt: string }
    | { success: false; alreadyClosed?: boolean; error: string };

const ALREADY_CLOSED = 'Este contrato já foi fechado.';

const proposalService = {
  // Item 275.8 (H do 274.14): gravações que as telas faziam direto no banco — a MESMA chamada e a MESMA resposta
  // ({ data, error }) de antes; quem chama trata o resultado como já tratava (sem mudar comportamento).
  insertQuickProposalRaw(row: { project_id: string; briefing_template_id: string | null; briefing_template_name: string | null }): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    // owner/admin/manager; a API grava so os campos enviados e o projeto tem so UMA proposta (PUT)
    return api.put(`/api/v1/projects/${row.project_id}/proposal`, { briefing_template_id: row.briefing_template_id, briefing_template_name: row.briefing_template_name }).then(asPostgrest);
  },
  // `projectId` e preciso na API (a proposta e do projeto, nao tem rota por id da proposta)
  updateBriefingDraftRaw(_proposalId: string, draft: any, projectId?: string): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    if (!projectId) return Promise.resolve({ data: null, error: { message: 'Projeto não informado para salvar o rascunho.' } });
    return api.put(`/api/v1/projects/${projectId}/proposal`, { briefing_draft: draft }).then(asPostgrest);
  },
  /** O rascunho de briefing da proposta do projeto (e o modelo escolhido), sem esconder o erro de leitura: `null` = nao ha proposta. */
  getBriefingDraftState(projectId: string): PromiseLike<{ data: { id: string; briefing_draft: any; briefing_template_id: string | null; briefing_template_name: string | null } | null; error: { message: string; code?: string } | null }> {
    return api.get<any>(`/api/v1/projects/${projectId}/proposal`).then((res) => {
      const r = asPostgrest(res);
      const d = r.data;
      return { data: d ? { id: d.id, briefing_draft: d.briefing_draft ?? null, briefing_template_id: d.briefing_template_id ?? null, briefing_template_name: d.briefing_template_name ?? null } : null, error: r.error };
    });
  },
  insertBriefingDraftRaw(projectId: string, draft: any): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    return api.put(`/api/v1/projects/${projectId}/proposal`, { briefing_draft: draft }).then(asPostgrest);
  },

    /** A proposta do projeto; leitura que falha é erro (sem proposta: data null). */
    async readByProjectId(projectId: string): Promise<{ success: true; data: Proposal | null } | { success: false; error: string }> {
        const res = await api.get<Proposal | null>(`/api/v1/projects/${projectId}/proposal`);
        if (!res.success) return { success: false, error: res.error || 'Erro ao ler a proposta.' };
        return { success: true, data: res.data || null };
    },

    /**
     * Item 295 / V1-47 (Bloco 28): o Fechar Contrato leva o valor da proposta ao Valor Contratado, se ele está vazio. O gatilho
     * do banco já faz isso ao fechar a proposta; aqui só confere e, se ainda estiver vazio, grava. copied = o valor levado.
     */
    async copyValueToContract(projectId: string): Promise<{ success: true; copied: number | null } | { success: false; error: string }> {
        const positive = (v: unknown): number | null => {
            const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : NaN;
            return Number.isFinite(n) && n > 0 ? n : null;
        };
        const proposal = await this.readByProjectId(projectId);
        if (!proposal.success) return proposal;
        const valor = positive((proposal.data as { valor?: unknown } | null)?.valor);
        if (valor === null) return { success: true, copied: null };
        const project = await api.get<{ budget?: number | string | null }>(`/api/v1/projects/${projectId}`);
        if (!project.success || !project.data) return { success: false, error: project.error || 'o projeto não foi encontrado' };
        const atual = positive(project.data.budget);
        if (atual !== null) return { success: true, copied: atual === valor ? valor : null };
        const res = await api.patch(`/api/v1/projects/${projectId}`, { budget: valor });
        if (!res.success) return { success: false, error: res.error || 'o banco não gravou o Valor Contratado' };
        return { success: true, copied: valor };
    },

    /**
     * Fetch a proposal by project ID. Returns null if not found.
     */
    async getByProjectId(projectId: string): Promise<Proposal | null> {
        // sem proposta = null (200); team/member recebem 403 (so owner/admin/manager leem o conteudo) e o front trata como "sem proposta"
        const res = await api.get<Proposal | null>(`/api/v1/projects/${projectId}/proposal`);
        if (!res.success) {
            if (res.status !== 403) console.error('[proposalService] getByProjectId error:', res.error);
            return null;
        }
        return res.data || null;
    },

    /**
     * Item 265 (#54): propostas (abertas e fechadas) de uma lista de projetos — a coluna "Propostas"
     * do quadro de projetos só considera as abertas.
     */
    async listByProjectIds(projectIds: string[]): Promise<Array<{ project_id: string; closed_at: string | null }>> {
        if (projectIds.length === 0) return [];
        // so a situacao (sem o conteudo), para qualquer papel; ids em lotes por causa do tamanho da URL
        const res = await api.getChunked<{ project_id: string; closed_at: string | null }>('/api/v1/proposals/status', 'project_ids', projectIds, 100);
        if (!res.success) {
            console.error('[proposalService] listByProjectIds error:', res.error);
            return [];
        }
        return res.data || [];
    },

    /**
     * Item 269 (#64): o projeto abre hoje como proposta? Mesma regra da página do projeto
     * (`isOpenProposalProject`) — o quadro e o Gantt do projeto mandam a proposta para a página dela.
     */
    async isOpenProposal(projectId: string, crmStages: string[]): Promise<boolean> {
        // a situacao (sem o conteudo) vale para qualquer papel; a regra de "proposta aberta" continua a do front
        const res = await api.get<{ status: string | null; stage: string | null; has_proposal: boolean; closed_at: string | null }>(`/api/v1/projects/${projectId}/proposal-state`);
        if (!res.success || !res.data) {
            if (res.status !== 404) console.error('❌ proposalService.isOpenProposal:', res.error);
            return false;
        }
        const { status, stage, has_proposal, closed_at } = res.data;
        return isOpenProposalProject({ status, stage }, has_proposal ? { closed_at } : null, crmStages);
    },

    /**
     * Item 269 (#64): ids dos projetos do escritório que hoje abrem como proposta (mesma regra) —
     * para quem está abaixo de manager não ver propostas no modal de tarefa nem nos links.
     */
    async getOpenProposalProjectIds(_officeId: string, crmStages: string[]): Promise<Set<string>> {
        {
            const res = await api.get<{ projects: { id: string; status: string | null; stage: string | null }[]; proposals: { project_id: string; closed_at: string | null }[] }>('/api/v1/proposals/overview');
            if (!res.success || !res.data) {
                console.error('❌ proposalService.getOpenProposalProjectIds:', res.error);
                return new Set();
            }
            const byProject = new Map(res.data.proposals.map(r => [r.project_id, { closed_at: r.closed_at }]));
            const ids = new Set<string>();
            for (const p of res.data.projects) {
                if (isOpenProposalProject(p, byProject.get(p.id) ?? null, crmStages)) ids.add(p.id);
            }
            return ids;
        }
    },

    /**
     * Upsert a proposal record. Uses project_id as the unique key.
     * Item 265: closed_at/closed_by nunca vão por aqui — fechar é só pelo closeProposal.
     */
    async upsert(proposal: Proposal): Promise<{ success: boolean; data?: Proposal; error?: string }> {
        const { closed_at: _closedAt, closed_by: _closedBy, ...payload } = proposal;
        // a rota e do projeto (PUT grava so os campos enviados); id e project_id nao vao no corpo
        const { project_id, id: _id, ...fields } = payload;
        const res = await api.put<Proposal>(`/api/v1/projects/${project_id}/proposal`, fields);
        if (!res.success) {
            console.error('[proposalService] upsert error:', res.error);
            return { success: false, error: res.error };
        }
        return { success: true, data: res.data };
    },

    /**
     * Item 265 (#54): fecha o contrato uma única vez. O banco grava a hora e o autor (trava
     * trg_project_proposals_close_guard, só owner/admin/manager) e, no mesmo comando, o status
     * "Em Andamento" e o início do projeto se vazio (trg_project_proposals_on_close).
     * Projeto em tela de proposta sem linha em project_proposals: a linha é criada antes (nasce aberta).
     */
    async closeProposal(projectId: string): Promise<CloseProposalResult> {
        // uma transacao so no servidor (linha, hora, autor, status e inicio do projeto); a recusa vem com a mensagem pronta
        const res = await api.post<{ closed_at: string }>(`/api/v1/projects/${projectId}/proposal/close`);
        if (res.success && res.data) return { success: true, closedAt: res.data.closed_at };
        if (res.code === 'CONTRACT-CLOSED') return { success: false, alreadyClosed: true, error: ALREADY_CLOSED };
        return { success: false, error: res.error || 'Erro ao fechar o contrato.' };
    },

    /**
     * Item 265 (#54, Q-54.4): o que vai acontecer no "Fechar Contrato" — lido antes de abrir o resumo.
     */
    async getClosePreview(projectId: string): Promise<{ success: boolean; data?: ClosePreview; error?: string }> {
        const res = await api.get<{
            is_closed: boolean; closed_at: string | null; has_draft: boolean; briefing_count: number;
            briefing_template_id: string | null; briefing_template_name: string | null; structure: { phases: number; tasks: number };
        }>(`/api/v1/projects/${projectId}/proposal/close-preview`);
        if (!res.success || !res.data) return { success: false, error: res.error || 'Erro ao preparar o fechamento do contrato.' };
        const d = res.data;
        // Item 295.3 (v1): o valor da proposta e o Valor Contratado de agora, para o aviso do Fechar Contrato
        const num = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
        const [proposal, project] = await Promise.all([this.getByProjectId(projectId), api.get<{ budget?: number | string | null }>(`/api/v1/projects/${projectId}`)]);
        return {
            success: true,
            data: {
                isClosed: d.is_closed,
                closedAt: d.closed_at ?? null,
                hasDraft: d.has_draft,
                briefingCount: d.briefing_count,
                briefingTemplateId: d.briefing_template_id ?? null,
                briefingTemplateName: d.briefing_template_name ?? null,
                structure: d.structure,
                valor: num((proposal as { valor?: unknown } | null)?.valor),
                currentBudget: project.success ? num(project.data?.budget) : null,
            },
        };
    },
};

export { proposalService };
