import { api } from '../lib/apiClient.ts';

// ============================================================================
// projectReferencesService — Gerencia imagens de referência de projetos.
// Storage: bucket 'project-files', path: <projectId>/referencias/<timestamp>_<name>
// DB:      tabela 'project_references' (project_id, url, name, size)
//
// Etapa 3 da migração de leitura sem autenticação (Item 1 da auditoria de
// segurança) — uploadReference() para de gravar getPublicUrl() completa em
// `url`; grava só o storagePath. deleteReference() usa a versão
// compartilhada de extractStoragePath (storageUrls.ts), tolerante a URL
// completa legada OU path puro novo — funciona com os dois formatos sem
// diferenciação no código chamador.
//
// ⚠️ Coluna `url` na tabela mantém o nome (sem alteração de schema nesta
// etapa) mas passa a guardar um path de Storage, não mais uma URL completa
// — ProjectReferencesCard.tsx (Etapa 2) já lê esse campo assumindo os dois
// formatos possíveis, então nenhuma mudança é necessária lá.
// ============================================================================

export interface ProjectReference {
    id: string;
    project_id: string;
    url: string;
    name: string;
    size: number;
    created_at: string;
    /** Item 270: quem anexou — apaga quem anexou ou manager+ */
    created_by: string | null;
}

// Item 270 (#65): referência só sai pelas mãos de quem a anexou (ou manager+); o banco recusa sem erro (0 linhas).
const REFERENCE_NO_PERMISSION = 'Sem permissão: só quem anexou esta referência (ou owner, admin e manager) apaga.';

export const projectReferencesService = {

    // ── GET ───────────────────────────────────────────────────────────────────
    async getReferences(projectId: string): Promise<{ success: boolean; data?: ProjectReference[]; error?: string }> {
        const res = await api.get<ProjectReference[]>('/api/v1/project-references', { project_id: projectId });
        return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error };
    },

    // ── UPLOAD ────────────────────────────────────────────────────────────────
    async uploadReference(
        projectId: string,
        file: File
    ): Promise<{ success: boolean; data?: ProjectReference; error?: string }> {
        const res = await api.upload<ProjectReference>('/api/v1/project-references/upload', file, { project_id: projectId, name: file.name });
        return res.success ? { success: true, data: res.data } : { success: false, error: res.error };
    },

    // ── DELETE ────────────────────────────────────────────────────────────────
    async deleteReference(
        id: string,
        _url: string
    ): Promise<{ success: boolean; error?: string }> {
        const res = await api.del(`/api/v1/project-references/${id}`);
        if (res.success) return { success: true };
        return { success: false, error: res.status === 403 ? REFERENCE_NO_PERMISSION : res.error };
    },
};
