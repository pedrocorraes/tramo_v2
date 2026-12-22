import { api } from '../lib/apiClient.ts';
import { checkUploadFile } from '../utils/fileAcceptance.ts';
import { extractStoragePath } from './storageUrls.ts';

/**
 * V1-41 (prevenção, 09/11/2026) — a foto do perfil no armazenamento (bucket "avatars", arquivo "<pessoa>-<instante>.<ext>",
 * nome dado pela API). Antes, cada troca deixava a foto antiga no armazenamento, sem dono.
 */
export const avatarService = {
  /**
   * Envia a foto nova e devolve o endereço público (a página grava no perfil).
   * Regra de arquivos (10/11/2026): o service confere o conteúdo (perfil "imagens") antes de enviar; a API confere de novo.
   * `rejected` marca a recusa da regra (a tela mostra a mensagem como está).
   */
  async upload(_userId: string, body: ArrayBuffer | Blob): Promise<{ success: true; url: string } | { success: false; error: string; rejected?: boolean }> {
    const blob = body instanceof Blob ? body : new Blob([body]);
    const check = await checkUploadFile(blob, 'imagens');
    if (!check.ok) return { success: false, error: check.message, rejected: true };
    const ext = check.kind === 'jpeg' ? 'jpg' : check.kind;
    const typed = blob.type === check.mime ? blob : new Blob([blob], { type: check.mime });
    const res = await api.upload<{ url: string }>('/api/v1/files/avatars', typed, { name: `avatar.${ext}` });
    if (!res.success || !res.data?.url) return { success: false, error: res.error || 'Erro no envio da foto.', rejected: res.status === 415 || res.status === 422 };
    return { success: true, url: res.data.url };
  },

  /**
   * Apaga a foto antiga depois que a nova foi gravada no perfil. A API só apaga a da própria pessoa e nunca a que está no
   * perfil. Falhar aqui não desfaz nada: a foto antiga só fica sem dono.
   */
  async removeOld(_userId: string, oldUrl: string | null, newUrl: string): Promise<void> {
    const oldPath = extractStoragePath(oldUrl, 'avatars');
    const newPath = extractStoragePath(newUrl, 'avatars');
    if (!oldPath || oldPath === newPath || oldPath.includes('/')) return;
    const res = await api.del(`/api/v1/files/avatars`, { path: oldPath });
    if (!res.success) console.warn('⚠️ avatarService.removeOld: a foto antiga ficou no armazenamento:', res.error);
  },
};
