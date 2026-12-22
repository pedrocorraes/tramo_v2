import { api } from '../lib/apiClient.ts';
import { managementLabels } from '../utils/roleLabels.ts';

const FOLDER_NO_PERMISSION = () => `Sem permissão: a gestão (${managementLabels()}) exclui qualquer pasta; quem criou a pasta exclui só se ela estiver vazia.`;

// ============================================================================
// TYPES
//
// Etapa 5 da migração de leitura sem autenticação (Item 1 da auditoria de
// segurança) — uploadFile() para de gravar getPublicUrl() completa em
// `file_path`; grava só o storagePath. deleteFile() usa a versão
// compartilhada de extractStoragePath (storageUrls.ts) em vez da extração
// inline duplicada que existia aqui — tolerante a URL completa legada OU
// path puro novo. ProjectFilesTab.tsx (Etapa 4) já lê `file_path` assumindo
// os dois formatos, então nenhuma mudança é necessária lá.
// ============================================================================

export interface ProjectFile {
    id: string;
    project_id: string;
    folder_id: string;
    name: string;
    file_path: string;   // storage path (pós-Etapa 5) — pode conter URL pública legada em linhas antigas
    file_type: string;   // MIME type, e.g. 'image/jpeg', 'application/pdf'
    file_size: number;   // bytes
    created_at: string;
    /** Item 270: quem enviou — apaga quem enviou ou manager+ */
    created_by: string | null;
}

export interface ProjectFolder {
    id: string;
    project_id: string;
    name: string;
    created_at: string;
    /** Item 270: quem criou a pasta (pastas antigas: sem autor) */
    created_by: string | null;
    files: ProjectFile[];
}

// Item 270 (#65): arquivo só sai pelas mãos de quem o enviou (ou manager+); o banco recusa sem erro (0 linhas).
const FILE_NO_PERMISSION = 'Sem permissão: só quem enviou este arquivo (ou owner, admin e manager) apaga.';

// ============================================================================
// SERVICE
// ============================================================================

export const projectFilesService = {

    /**
     * Fetch all folders (with their files) for a project.
     * No office_id filter — project_id is the authoritative scope for guests too.
     */
    async getFoldersWithFiles(projectId: string): Promise<ProjectFolder[]> {
        // pastas ja com os arquivos (equipe do escritorio e convidado ativo leem)
        const res = await api.get<ProjectFolder[]>('/api/v1/project-files/folders', { project_id: projectId });
        if (!res.success) {
            console.error('[projectFilesService] getFolders:', res.error);
            return [];
        }
        return res.data || [];
    },

    /**
     * Create a new folder for the project.
     */
    async createFolder(
        projectId: string,
        name: string,
    ): Promise<{ success: boolean; error?: string }> {
        const res = await api.post('/api/v1/project-files/folders', { project_id: projectId, name: name.trim() });
        return res.success ? { success: true } : { success: false, error: res.error };
    },

    /**
     * Upload a file to Storage and persist its metadata in project_files.
     */
    async uploadFile(
        projectId: string,
        folderId: string,
        file: File,
    ): Promise<{ success: boolean; error?: string }> {
        // corpo bruto + tipo + nome original; o servidor escolhe o caminho no disco, confere tipo/tamanho/conteudo e grava linha e arquivo juntos
        const res = await api.upload('/api/v1/project-files/upload', file, { project_id: projectId, folder_id: folderId, name: file.name });
        return res.success ? { success: true } : { success: false, error: res.error };
    },

    /**
     * Delete a file from Storage and remove its metadata row.
     * filePath pode ser um storage path puro (dado novo) ou uma URL pública
     * completa (dado legado) — extractStoragePath lida com os dois formatos.
     */
    async deleteFile(
        fileId: string,
        _filePath: string,
    ): Promise<{ success: boolean; error?: string }> {
        // a linha sai primeiro e o arquivo depois, no servidor; so quem enviou (ou manager+) apaga
        const res = await api.del(`/api/v1/project-files/${fileId}`);
        if (res.success) return { success: true };
        return { success: false, error: res.status === 403 ? FILE_NO_PERMISSION : res.error };
    },

    /** Item 299 (v1): o que a exclusão da pasta leva — os arquivos e quem os enviou. */
    async getFolderDeleteImpact(folderId: string): Promise<{
        success: boolean;
        files?: Pick<ProjectFile, 'id' | 'name' | 'file_path' | 'created_by'>[];
        uploaders?: { id: string | null; name: string; count: number }[];
        error?: string;
    }> {
        const res = await api.get<{ files: Pick<ProjectFile, 'id' | 'name' | 'file_path' | 'created_by'>[]; uploaders: { id: string | null; name: string; count: number }[] }>(`/api/v1/project-files/folders/${folderId}/delete-impact`);
        if (!res.success || !res.data) return { success: false, error: res.error };
        return { success: true, files: res.data.files || [], uploaders: (res.data.uploaders || []).map((u) => ({ ...u, count: Number(u.count) || 0 })) };
    },

    /**
     * Item 299 (v1): exclui a pasta com os arquivos — numa transação no servidor: se algum arquivo não pode sair (sem
     * permissão), nada sai; os arquivos saem do disco depois.
     */
    async deleteFolderWithFiles(folderId: string, _files: Pick<ProjectFile, 'id' | 'file_path'>[]): Promise<{ success: boolean; error?: string; warning?: string }> {
        const res = await api.del(`/api/v1/project-files/folders/${folderId}`, { with_files: true });
        if (res.success) return { success: true };
        return { success: false, error: res.status === 404 ? FOLDER_NO_PERMISSION() : res.error };
    },

    /** Exclui a pasta vazia (com arquivo, recusa e diz quantos). */
    async deleteFolder(folderId: string): Promise<{ success: boolean; error?: string; fileCount?: number }> {
        const res = await api.del<{ file_count?: number }>(`/api/v1/project-files/folders/${folderId}`);
        if (res.success) return { success: true };
        if (res.code === 'FOLDER-NOT-EMPTY') return { success: false, fileCount: res.data?.file_count, error: res.error };
        return { success: false, error: res.status === 404 ? FOLDER_NO_PERMISSION() : res.error };
    },
};
