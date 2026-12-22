import { api } from '../lib/apiClient.ts';
import { resolveSignedUrl } from './storageUrls';

// ============================================================================
// INTERFACES
// ============================================================================

export interface Anexo {
  id: string;
  lancamento_id: string;
  user_id: string;
  office_id: string; // Novo campo
  arquivo_nome: string;
  arquivo_path: string;
  arquivo_tamanho: number;
  arquivo_tipo: string;
  created_at: string;
}

const BUCKET_NAME = 'lancamento-anexos';
export const ANEXO_MAX_BYTES = 5 * 1024 * 1024;
const MAX_FILE_SIZE = ANEXO_MAX_BYTES;
const ALLOWED_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];

function sanitizeFileName(fileName: string): string {
  const lastDotIndex = fileName.lastIndexOf('.');
  const name = lastDotIndex > 0 ? fileName.substring(0, lastDotIndex) : fileName;
  const extension = lastDotIndex > 0 ? fileName.substring(lastDotIndex) : '';

  const sanitized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^_+|_+$/g, '');

  const sanitizedExtension = extension
    .replace(/[^a-zA-Z0-9.]/g, '')
    .toLowerCase();

  return sanitized + sanitizedExtension;
}

// ============================================================================
// SERVICE
// ============================================================================

const anexoService = {
  async uploadAnexo(
    lancamentoId: string,
    file: File
  ): Promise<{ success: boolean; data?: Anexo; error?: string }> {
    // as mesmas recusas de antes, com as mesmas mensagens (o servidor repete tudo e ainda confere o inicio do arquivo)
    if (file.size > MAX_FILE_SIZE) return { success: false, error: 'Arquivo muito grande. Máximo permitido: 5MB' };
    if (!ALLOWED_TYPES.includes(file.type)) return { success: false, error: 'Tipo de arquivo não permitido. Use PDF, PNG ou JPG' };
    const sanitized = sanitizeFileName(file.name);
    if (!sanitized || sanitized.length < 3) return { success: false, error: 'Nome de arquivo inválido. Por favor, renomeie o arquivo.' };
    // corpo bruto; linha e arquivo entram juntos (se o banco recusar, o arquivo e apagado) e so owner/admin envia
    const res = await api.upload<Anexo>('/api/v1/finance/attachments/upload', file, { lancamento_id: lancamentoId, name: file.name });
    return res.success ? { success: true, data: res.data } : { success: false, error: res.error || 'Erro ao salvar informações do anexo' };
  },

  async getAnexosByLancamento(lancamentoId: string): Promise<{ success: boolean; data?: Anexo[]; error?: string }> {
    const res = await api.get<Anexo[]>('/api/v1/finance/attachments', { lancamento_id: lancamentoId });
    return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error };
  },

  async deleteAnexo(anexoId: string): Promise<{ success: boolean; error?: string }> {
    // a linha sai primeiro e o arquivo depois, no servidor; de outro escritorio e 404
    const res = await api.del(`/api/v1/finance/attachments/${anexoId}`);
    if (res.success) return { success: true };
    return { success: false, error: res.status === 404 ? 'Anexo não encontrado ou sem permissão' : res.error };
  },

  async getAnexoUrl(filePath: string): Promise<{ success: boolean; url?: string; error?: string }> {
    return resolveSignedUrl(BUCKET_NAME, filePath, 3600);
  },

  async downloadAnexo(filePath: string, fileName: string): Promise<{ success: boolean; error?: string }> {
    // URL assinada de download (Content-Disposition): o navegador baixa sem sair da pagina
    const signed = await resolveSignedUrl(BUCKET_NAME, filePath, 3600, { download: fileName });
    if (!signed.success || !signed.url) return { success: false, error: signed.error || 'Erro ao baixar o anexo' };
    const link = document.createElement('a');
    link.href = signed.url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return { success: true };
  }
};

export { anexoService };