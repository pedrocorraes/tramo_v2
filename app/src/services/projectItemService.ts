import { api } from '../lib/apiClient.ts';
import { managementLabels } from '../utils/roleLabels.ts';
import { humanizeDbMessage } from '../utils/dbRoleMessage.ts';
import { checkUploadFile, type FileCheckOk } from '../utils/fileAcceptance.ts';
import { PROJECT_FILES_MAX_BYTES } from '../utils/projectFileTypes.ts';
import { extractStoragePath } from './storageUrls.ts';

// ============================================================================
// projectItemService.ts — Eletros e mobiliário (project_items: id, project_id, name, dimensions, notes, link_url, image_url)
// Item 302 (v1): cada item tem várias fotos, na pasta project-files/<projeto>/itens/<item>/; a primeira é a capa
// (image_url). Na API: /api/v1/project-items (o item), .../photos (listar, enviar e tirar uma foto), .../cover (a capa) e
// .../briefing-item (tirar o item do projeto e do briefing). Quem altera o item (quem cadastrou ou a gestão) é o banco.
// ============================================================================

const BUCKET_NAME = 'project-files';

const ITEM_NO_PERMISSION = () => `Sem permissão: só quem cadastrou este item (ou a gestão: ${managementLabels()}) altera.`;
const ITEM_NO_PERMISSION_DELETE = () => `Sem permissão: só a gestão (${managementLabels()}) remove itens de Eletros e mobiliário.`;

// Item 270 (R2b): a foto que o armazenamento recusa não some em silêncio — o item é gravado sem ela e a tela avisa por quê.
const photoUploadWarning = (message: string | undefined, isUpdate: boolean): string => {
    const prefix = isUpdate
        ? 'As alterações foram salvas, mas a foto nova não foi enviada'
        : 'O item foi salvo, mas a foto não foi enviada';
    const m = (message || '').toLowerCase();
    if (m.includes('row-level security') || m.includes('unauthorized') || m.includes('permission')) {
        return `${prefix}: sem permissão para guardar fotos neste projeto.`;
    }
    if (m.includes('mime type')) return `${prefix}: esse tipo de arquivo não é aceito.`;
    if (m.includes('maximum allowed size') || m.includes('too large')) return `${prefix}: o arquivo passa do limite de 25 MB.`;
    return `${prefix}${message ? ` (${message})` : ''}.`;
};

// a recusa da API no texto que photoUploadWarning sabe traduzir
const apiPhotoMessage = (res: { status: number; error?: string }): string => {
    if (res.status === 413) return 'maximum allowed size';
    if (res.status === 415) return 'mime type';
    if (res.status === 403) return 'permission';
    return res.error || '';
};

export interface ProjectItem {
    id: string;
    project_id: string;
    name: string;
    dimensions: string | null;
    notes: string | null;
    link_url: string | null;
    image_url: string | null;
    created_at: string;
    /** Item 270: quem criou (DEFAULT auth.uid() no banco) — altera e apaga quem criou ou manager+ */
    created_by: string | null;
}

export interface CreateProjectItemParams {
    projectId: string;
    name: string;
    dimensions?: string;
    notes?: string;
    linkUrl?: string;
    /** Item 302 (ajuste 9): as fotos, na ordem — a primeira é a capa (`image_url`); todas vão para a pasta do item */
    imageFiles?: File[];
}

export interface UpdateProjectItemParams {
    projectId: string;
    name?: string;
    dimensions?: string;
    notes?: string;
    linkUrl?: string;
    /** Item 302 (ajuste 9): fotos novas (entram no fim) */
    addPhotos?: File[];
    /** Item 302 (ajuste 9): paths das fotos que saem (inclusive a capa, se for o caso) */
    removePhotos?: string[];
    /** Item 302 (ajuste 9): as fotos que o item tinha ao abrir, na ordem (capa primeiro) — decide a capa nova */
    existingPhotos?: string[];
    /** a capa gravada (`image_url`) ao abrir */
    existingImageUrl?: string | null;
}

/** Item 302 (ajuste 9): a pasta das fotos de um item */
export const itemPhotoFolder = (projectId: string, itemId: string) => `${projectId}/itens/${itemId}`;

/**
 * Regra de arquivos (10/11/2026): confere cada foto pelo conteúdo (perfil "imagens", limite do bucket) antes de gravar
 * qualquer coisa. Devolve a mensagem da primeira recusa (com o nome na frente) ou o tipo detectado de cada uma.
 */
const checkPhotos = async (files: File[]): Promise<{ error?: string; checks: FileCheckOk[] }> => {
    const checks: FileCheckOk[] = [];
    for (const file of files) {
        const check = await checkUploadFile(file, 'imagens', { maxBytes: PROJECT_FILES_MAX_BYTES });
        if (!check.ok) return { error: file.name ? `${file.name}: ${check.message}` : check.message, checks };
        checks.push(check);
    }
    return { checks };
};

/** Envia as fotos para a pasta do item, na ordem; devolve os caminhos gravados e o item como ficou (a capa). */
const uploadPhotos = async (itemId: string, files: File[], checks: FileCheckOk[]): Promise<{ paths: string[]; item?: ProjectItem; error?: string }> => {
    const paths: string[] = [];
    let item: ProjectItem | undefined;
    for (let i = 0; i < files.length; i++) {
        const check = checks[i];
        const ext = check.kind === 'jpeg' ? 'jpg' : check.kind;
        const body = files[i].type === check.mime ? files[i] : new Blob([files[i]], { type: check.mime });
        const res = await api.upload<{ path: string; item: ProjectItem }>(`/api/v1/project-items/${itemId}/photos`, body, { name: `foto.${ext}` });
        if (!res.success || !res.data) {
            console.error('❌ [projectItemService] photo upload error:', res.error);
            return { paths, item, error: apiPhotoMessage(res) };
        }
        paths.push(res.data.path);
        item = res.data.item;
    }
    return { paths, item };
};

/** Tira as fotos da pasta do item; devolve quantas saíram. */
const removePhotos = async (itemId: string, paths: string[]): Promise<number> => {
    let removed = 0;
    for (const path of paths.filter(Boolean)) {
        const res = await api.del(`/api/v1/project-items/${itemId}/photos`, { path });
        if (res.success) removed++;
    }
    return removed;
};

export const projectItemService = {
    /** Os itens do projeto, do mais antigo para o mais novo (a equipe do escritório e o convidado cliente). */
    async getItems(projectId: string): Promise<{ success: boolean; data?: ProjectItem[]; error?: string }> {
        const res = await api.get<ProjectItem[]>('/api/v1/project-items', { project_id: projectId });
        return res.success ? { success: true, data: res.data ?? [] } : { success: false, error: res.error };
    },

    /** Cria o item e, depois, as fotos (a primeira vira a capa). Foto recusada não perde o item: a tela avisa. */
    async createItem(params: CreateProjectItemParams): Promise<{ success: boolean; data?: ProjectItem; error?: string; warning?: string }> {
        const { projectId, name, dimensions, notes, linkUrl, imageFiles } = params;
        const files = (imageFiles ?? []).filter(Boolean);
        const checked = await checkPhotos(files);
        if (checked.error) return { success: false, error: checked.error };

        const created = await api.post<ProjectItem>('/api/v1/project-items', {
            project_id: projectId,
            name,
            dimensions: dimensions ?? undefined,
            notes: notes ?? undefined,
            link_url: linkUrl ?? undefined,
        });
        if (!created.success || !created.data) return { success: false, error: created.error };
        if (files.length === 0) return { success: true, data: created.data };
        const up = await uploadPhotos(created.data.id, files, checked.checks);
        return { success: true, data: up.item ?? created.data, warning: up.error ? photoUploadWarning(up.error, false) : undefined };
    },

    /** Item 302 (v1): vários itens de uma vez (a lista do briefing), numa transação. */
    async createItems(projectId: string, items: { name: string; dimensions?: string; notes?: string }[]): Promise<{ success: boolean; data?: ProjectItem[]; error?: string }> {
        if (items.length === 0) return { success: true, data: [] };
        const res = await api.post<ProjectItem[]>('/api/v1/project-items/batch', { project_id: projectId, items });
        return res.success ? { success: true, data: res.data ?? [] } : { success: false, error: res.error };
    },

    /** Altera o item: os campos, as fotos novas (no fim), as que saem e a capa (a primeira que fica). */
    async updateItem(itemId: string, params: UpdateProjectItemParams): Promise<{ success: boolean; data?: ProjectItem; error?: string; warning?: string }> {
        const { name, dimensions, notes, linkUrl, addPhotos, removePhotos: removeList, existingPhotos, existingImageUrl } = params;
        let warning: string | undefined;
        const adds = (addPhotos ?? []).filter(Boolean);
        const removeSet = new Set((removeList ?? []).filter(Boolean));
        const checked = await checkPhotos(adds);
        if (checked.error) return { success: false, error: checked.error };

        // os campos primeiro: sem permissão, nada mais acontece
        const fields: Record<string, unknown> = {};
        if (name !== undefined) fields.name = name;
        if (dimensions !== undefined) fields.dimensions = dimensions;
        if (notes !== undefined) fields.notes = notes;
        if (linkUrl !== undefined) fields.link_url = linkUrl;
        let current: ProjectItem | undefined;
        if (Object.keys(fields).length > 0) {
            const patched = await api.patch<ProjectItem>(`/api/v1/project-items/${itemId}`, fields);
            if (!patched.success) return { success: false, error: patched.status === 403 || patched.status === 404 ? ITEM_NO_PERMISSION() : humanizeDbMessage(patched.error) };
            current = patched.data;
        }

        let added: string[] = [];
        if (adds.length > 0) {
            const up = await uploadPhotos(itemId, adds, checked.checks);
            added = up.paths;
            if (up.item) current = up.item;
            if (up.error) warning = photoUploadWarning(up.error, true);
        }

        // a capa depois desta gravação: a primeira foto que fica
        const capaAtual = extractStoragePath(existingImageUrl ?? null, BUCKET_NAME) || null;
        const kept = (existingPhotos ?? (capaAtual ? [capaAtual] : [])).filter((p) => !removeSet.has(p));
        const capaNova = [...kept, ...added][0] ?? null;
        if (removeSet.size > 0) {
            const removed = await removePhotos(itemId, Array.from(removeSet));
            if (removed < removeSet.size) warning = warning ?? `As alterações foram salvas, mas ${removeSet.size - removed === 1 ? 'uma foto não pôde ser apagada' : `${removeSet.size - removed} fotos não puderam ser apagadas`}.`;
        }
        if (capaNova !== (current ? extractStoragePath(current.image_url, BUCKET_NAME) || null : capaAtual)) {
            const cover = await api.put<ProjectItem>(`/api/v1/project-items/${itemId}/cover`, { path: capaNova });
            if (cover.success && cover.data) current = cover.data;
            else if (cover.status === 403) return { success: false, error: ITEM_NO_PERMISSION() };
            else warning = warning ?? 'As alterações foram salvas, mas a capa não ficou registrada.';
        }
        return { success: true, data: current, warning };
    },

    /** Item 302 (ajuste 9): as fotos do item, a capa primeiro. */
    async listPhotos(item: Pick<ProjectItem, 'id' | 'project_id' | 'image_url'>): Promise<{ success: boolean; paths: string[]; error?: string }> {
        const capa = extractStoragePath(item.image_url, BUCKET_NAME) || null;
        const res = await api.get<{ paths: string[] }>(`/api/v1/project-items/${item.id}/photos`);
        if (!res.success || !res.data) return { success: false, paths: capa ? [capa] : [], error: res.error };
        return { success: true, paths: res.data.paths };
    },

    /** Tira o item (e as fotos dele, no servidor). Só a gestão. */
    async deleteItem(itemId: string, _imageUrl?: string | null, _projectId?: string | null): Promise<{ success: boolean; error?: string }> {
        const res = await api.del(`/api/v1/project-items/${itemId}`);
        if (res.success) return { success: true };
        return { success: false, error: res.status === 403 || res.status === 404 ? ITEM_NO_PERMISSION_DELETE() : res.error };
    },

    /** Item 302 (v1): tira o item do projeto e do briefing (função delete_briefing_item) e as fotos dele. */
    async deleteBriefingItem(itemId: string, _imageUrl?: string | null, _projectId?: string | null): Promise<{ success: boolean; error?: string }> {
        const res = await api.del(`/api/v1/project-items/${itemId}/briefing-item`);
        if (res.success) return { success: true };
        return { success: false, error: humanizeDbMessage(res.error) || 'Não foi possível remover o item.' };
    },
};
