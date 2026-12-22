import { api } from '../lib/apiClient.ts';
import { checkUploadFile } from '../utils/fileAcceptance.ts';

/** O limite de cada foto do diário de obra (o mesmo que a tela conferia antes do envio). */
export const CONSTRUCTION_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
import { extractStoragePath } from './storageUrls';
import { type ProjectAuthorKind } from './projectGuestService.ts';

// ============================================================================
// Etapa 10 da migração de leitura sem autenticação (Item 1 da auditoria de
// segurança) — uploadConstructionImage() para de devolver getPublicUrl()
// completa (campo `url` mantido, conteúdo muda pra path puro — mesmo
// padrão "nome mantido, semântica muda" das Etapas 3/5/7). addNote()/
// updateNote() não precisaram de mudança — são passthrough puro do array
// `image_urls` recebido, e ProjectConstructionTracker.tsx (Etapa 9) já
// envia paths puros (editImages via handleSaveEdit, e agora também
// handleSubmitNote via uploadConstructionImage). deleteConstructionImage()
// e deleteNote() usam a versão compartilhada de extractStoragePath
// (storageUrls.ts) em vez das duas extrações inline duplicadas que
// existiam aqui.
//
// project_construction_notes tem 0 linhas hoje (confirmado na Etapa 9) —
// sem dado legado a converter, diferente de project_items.
// ============================================================================

const BUCKET_NAME = 'construction_media';

// Item 270 (#65): Obra (etapas, roteiro e diário) é de owner/admin/manager e de quem está na equipe do projeto;
// a nota, só o autor ou manager+ altera e apaga. O banco recusa alterar e apagar sem erro (0 linhas).
const OBRA_NO_PERMISSION = 'Sem permissão para editar a obra deste projeto — só quem está na equipe do projeto e owner, admin e manager editam.';
const NOTE_NO_PERMISSION = 'Sem permissão para mudar esta nota — só quem escreveu e owner, admin e manager mudam.';

// ============================================================================
// INTERFACES
// ============================================================================

export type StageStatus = 'pending' | 'in_progress' | 'completed' | 'blocked';

export interface ProjectConstructionStage {
    id: string;
    project_id: string;
    office_id: string;
    name: string;
    order_index: number;
    status: StageStatus;
    start_date?: string | null;
    end_date?: string | null;
    created_at: string;
    updated_at: string;
}

export interface ProjectConstructionNote {
    id: string;
    project_id: string;
    office_id: string;
    stage_id?: string | null;
    user_id: string;
    content: string;
    image_urls: string[];
    created_at: string;
    updated_at: string;
    // Montado por attachNoteAuthors (profiles + função project_guest_authors, Item 263)
    author?: {
        full_name: string;
        avatar_url?: string | null;
        /** Item 263 (#37): 'team' = equipe do escritório; 'client' | 'builder' = convidado do portal. */
        kind?: ProjectAuthorKind;
    };
}

export type UpdateStageParams = Partial<Pick<
    ProjectConstructionStage,
    'name' | 'order_index' | 'status' | 'start_date' | 'end_date'
>>;

export type AddNoteParams = {
    project_id: string;
    stage_id?: string | null;
    content: string;
    image_urls?: string[];
};

// ============================================================================
// SERVICE
// ============================================================================

export const projectConstructionTrackerService = {

    // ── STAGES ────────────────────────────────────────────────────────────────

    /**
     * Instantiate a construction template into a project.
     * Copies all template stages as live project stages with status 'pending'.
     *
     * IDEMPOTENT: If stages already exist for this project, returns them
     * without inserting duplicates.
     */
    async instantiateTemplate(
        projectId: string,
        templateId: string
    ): Promise<{ success: boolean; data?: ProjectConstructionStage[]; error?: string }> {
        // idempotente e com trava por projeto no servidor: 5 telas ao mesmo tempo copiam o roteiro UMA vez so
        const res = await api.post<ProjectConstructionStage[]>('/api/v1/construction/stages/instantiate', { project_id: projectId, template_id: templateId });
        if (res.success) return { success: true, data: res.data || [] };
        if (res.status === 403) return { success: false, error: OBRA_NO_PERMISSION };
        return { success: false, error: res.error || 'Erro ao instanciar roteiro de obra' };
    },

    /**
     * Get all live stages for a project, ordered by order_index.
     * guestMode: skips office_id lookup — RLS secures the query server-side.
     */
    async getProjectStages(
        projectId: string,
        _guestMode?: boolean
    ): Promise<{ success: boolean; data?: ProjectConstructionStage[]; error?: string }> {
        // equipe e convidado ativo; quem decide e o banco (guestMode nao e mais necessario)
        const res = await api.get<ProjectConstructionStage[]>('/api/v1/construction/stages', { project_id: projectId });
        return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error || 'Erro ao carregar etapas da obra' };
    },

    /**
     * Add a new stage directly to a project (not from a template).
     * Useful when the architect needs a project-specific stage.
     */
    async addProjectStage(
        projectId: string,
        name: string,
        orderIndex?: number
    ): Promise<{ success: boolean; data?: ProjectConstructionStage; error?: string }> {
        // sem order_index entra depois da ultima (conta com trava no servidor: 5 etapas ao mesmo tempo ganham 5 posicoes)
        const res = await api.post<ProjectConstructionStage>('/api/v1/construction/stages', { project_id: projectId, name: name.trim(), order_index: orderIndex });
        if (res.success) return { success: true, data: res.data };
        return { success: false, error: res.status === 403 ? OBRA_NO_PERMISSION : (res.error || 'Erro ao adicionar etapa') };
    },

    /**
     * Generic update for a project stage (name, order, status, dates).
     * guestMode: skips getOfficeId — RLS secures the query server-side.
     * guestOfficeId: passed explicitly by the caller (from user.office_id in AuthContext).
     */
    async updateProjectStage(
        stageId: string,
        updates: UpdateStageParams,
        guestMode?: boolean,
        _guestOfficeId?: string
    ): Promise<{ success: boolean; data?: ProjectConstructionStage; error?: string }> {
        // o convidado so muda o STATUS (o servidor recusa o resto antes de chegar ao banco); o updated_at e do servidor
        const res = await api.patch<ProjectConstructionStage>(`/api/v1/construction/stages/${stageId}`, updates);
        if (res.success) return { success: true, data: res.data };
        if (res.status === 403 || res.status === 404) return { success: false, error: guestMode ? 'Sem permissão para alterar esta etapa.' : OBRA_NO_PERMISSION };
        return { success: false, error: res.error || 'Erro ao atualizar etapa' };
    },

    /**
     * Convenience alias: update only the status (and optionally start/end dates).
     * Delegates to updateProjectStage.
     */
    async updateStageStatus(
        stageId: string,
        updates: Pick<UpdateStageParams, 'status' | 'start_date' | 'end_date'>,
        guestMode?: boolean,
        guestOfficeId?: string
    ): Promise<{ success: boolean; data?: ProjectConstructionStage; error?: string }> {
        return projectConstructionTrackerService.updateProjectStage(stageId, updates, guestMode, guestOfficeId);
    },

    /**
     * Delete a project stage.
     * Notes anchored to this stage will have their stage_id set to NULL (ON DELETE SET NULL).
     */
    async deleteProjectStage(
        stageId: string
    ): Promise<{ success: boolean; error?: string }> {
        // as notas da etapa ficam, sem etapa
        const res = await api.del(`/api/v1/construction/stages/${stageId}`);
        if (res.success) return { success: true };
        return { success: false, error: res.status === 403 || res.status === 404 ? OBRA_NO_PERMISSION : (res.error || 'Erro ao excluir etapa') };
    },

    // ── STORAGE ───────────────────────────────────────────────────────────────

    /**
     * Upload a single image to the construction_media bucket.
     * Uses a sanitized, collision-resistant filename — never trusts raw file.name.
     * Returns só o path (não mais URL pública) para embedding em image_urls[]
     * — a leitura (ProjectConstructionTracker.tsx) resolve uma signed URL
     * sob demanda a partir dele. Campo `url` mantido por compatibilidade
     * com o chamador (handleSubmitNote), só o conteúdo muda.
     */
    async uploadConstructionImage(
        projectId: string,
        file: File
    ): Promise<{ success: boolean; url?: string; error?: string }> {
        // imagem no corpo (ate 10 MB); o caminho leva o id de quem enviou (e como o servidor sabe quem pode apagar)
        // Regra de arquivos (10/11/2026): confere o tipo pelo conteúdo (perfil "imagens") e o limite de 10 MB antes de enviar
        const check = await checkUploadFile(file, 'imagens', { maxBytes: CONSTRUCTION_IMAGE_MAX_BYTES });
        if (!check.ok) return { success: false, error: check.message };
        const typed = file.type === check.mime ? file : new Blob([file], { type: check.mime });
        const ext = check.kind === 'jpeg' ? 'jpg' : check.kind;
        const res = await api.upload<{ path: string }>('/api/v1/construction/images/upload', typed, { project_id: projectId, name: file.name || `foto.${ext}` });
        return res.success && res.data ? { success: true, url: res.data.path } : { success: false, error: res.error || 'Erro ao fazer upload da imagem' };
    },

    // ── NOTES (DIARY) ─────────────────────────────────────────────────────────

    /**
     * Add a diary note to a project, optionally anchored to a stage.
     * guestMode: skips office_id lookup via profiles — RLS secures the query server-side.
     * guestOfficeId: REQUIRED when guestMode=true so the insert payload has office_id.
     */
    async addNote(
        params: AddNoteParams,
        guestMode?: boolean,
        _guestOfficeId?: string
    ): Promise<{ success: boolean; data?: ProjectConstructionNote; error?: string }> {
        // autor e escritorio vem do servidor; a resposta ja traz o author { full_name, avatar_url, kind }
        const res = await api.post<ProjectConstructionNote>('/api/v1/construction/notes', {
            project_id: params.project_id,
            stage_id: params.stage_id ?? undefined,
            content: params.content,
            image_urls: params.image_urls ?? [],
        });
        if (res.success) return { success: true, data: res.data };
        if (!guestMode && res.code === 'OBRA-NO-PERMISSION') return { success: false, error: OBRA_NO_PERMISSION };
        return { success: false, error: res.error || 'Erro ao adicionar nota' };
    },

    /**
     * Update a diary note's content, stage link, or image_urls.
     */
    async updateNote(
        noteId: string,
        updates: { content?: string; stage_id?: string | null; image_urls?: string[] }
    ): Promise<{ success: boolean; data?: ProjectConstructionNote; error?: string }> {
        // so o autor (ou manager+) muda; as fotos que saem da nota saem do disco DEPOIS de o banco aceitar
        const res = await api.patch<ProjectConstructionNote>(`/api/v1/construction/notes/${noteId}`, updates);
        if (res.success) return { success: true, data: res.data };
        return { success: false, error: res.code === 'NOTE-NO-PERMISSION' || res.status === 404 ? NOTE_NO_PERMISSION : (res.error || 'Erro ao editar nota') };
    },

    /**
     * Delete a single image from the construction_media bucket.
     * imageUrlOrPath pode ser um storage path puro (dado novo) ou uma URL
     * pública completa (formato antigo) — extractStoragePath lida com os
     * dois formatos.
     */
    async deleteConstructionImage(
        imageUrlOrPath: string
    ): Promise<{ success: boolean; error?: string }> {
        const apiPath = extractStoragePath(imageUrlOrPath, BUCKET_NAME);
        if (!apiPath) return { success: true }; // nao e nosso caminho: ignora em silencio
        // so foto SOLTA (que nenhuma nota usa); quem enviou ou manager+
        const res = await api.del('/api/v1/construction/images', { path: apiPath });
        return res.success ? { success: true } : { success: false, error: res.error || 'Erro ao excluir imagem' };
    },

    /**
     * Get all diary notes for a project, joined with author profile.
     * Optionally filtered by stage_id.
     * Ordered by created_at DESC (newest first).
     */
    async getProjectNotes(
        projectId: string,
        stageId?: string | null,
        _guestMode?: boolean
    ): Promise<{ success: boolean; data?: ProjectConstructionNote[]; error?: string }> {
        // mais novas primeiro, cada uma com o author numa consulta so (equipe, cliente ou construtor)
        const res = await api.get<ProjectConstructionNote[]>('/api/v1/construction/notes', { project_id: projectId, stage_id: stageId || undefined });
        return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error || 'Erro ao carregar diário de obra' };
    },

    /**
     * Delete a diary note.
     * Also removes any attached images from storage before deleting the row.
     */
    async deleteNote(
        noteId: string
    ): Promise<{ success: boolean; error?: string }> {
        // a linha sai primeiro e as fotos do disco depois, no servidor
        const res = await api.del(`/api/v1/construction/notes/${noteId}`);
        if (res.success) return { success: true };
        return { success: false, error: res.code === 'NOTE-NO-PERMISSION' || res.status === 404 ? NOTE_NO_PERMISSION : (res.error || 'Erro ao excluir nota') };
    },
};
