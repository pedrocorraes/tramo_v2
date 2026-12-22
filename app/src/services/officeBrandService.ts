import { api } from '../lib/apiClient.ts';
import { asPostgrest } from '../lib/serviceResult.ts';
import { checkUploadFile } from '../utils/fileAcceptance.ts';
import { extractStoragePath } from './storageUrls.ts';

/** O limite do bucket "logos" (Item 261: 2 MB; PNG, JPEG, SVG e WEBP — o perfil "logo" da regra de arquivos). */
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;

/** Item 272.1: a marca do escritório do usuário interno (cor, logo e nome) — lida uma vez, pelo ThemeContext. */
export interface OfficeBrand {
  office_id: string;
  primary_color: string | null;
  logo_url: string | null;
  name: string | null;
}

export const officeBrandService = {
  // Item 275.8 (H do 274.14): gravações que as telas faziam direto no banco — a MESMA chamada e a MESMA resposta
  // ({ data, error }) de antes; quem chama trata o resultado como já tratava (sem mudar comportamento).
  updateOfficeRaw(_officeId: string, fields: Record<string, unknown>): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    // Modo API: o escritorio vem do token (so owner/admin gravam; campo fora da lista e recusado)
    return api.patch('/api/v1/office', fields).then(asPostgrest);
  },

  /** Dados cadastrais do escritorio da pessoa (tela de Configuracoes): nome, CNPJ, endereco e logo. `data: null` = sem escritorio. */
  async getMyOfficeDetails(): Promise<{ success: boolean; data: { name: string | null; cnpj: string | null; address: string | null; logo_url: string | null } | null; error?: string }> {
    const res = await api.get<any>('/api/v1/office');
    if (!res.success) return res.status === 404 ? { success: true, data: null } : { success: false, data: null, error: res.error };
    return { success: true, data: { name: res.data?.name ?? null, cnpj: res.data?.cnpj ?? null, address: res.data?.address ?? null, logo_url: res.data?.logo_url ?? null } };
  },

  /**
   * Item 286 — envia a logo (bucket "logos": PNG, JPEG, SVG ou WEBP até 2 MB) e devolve o endereço público. O endereço só
   * vai para offices.logo_url no "Salvar Dados" (Item 271.27).
   * Regra de arquivos (10/11/2026): o service confere o tipo pelo conteúdo (perfil "logo") e o limite de 2 MB antes de
   * enviar — vale para o recorte e para o arquivo "sem cortar"; a API confere de novo. `rejected` marca a recusa da regra.
   */
  async uploadLogo(_userId: string, body: Blob & { name?: string }): Promise<{ success: boolean; url?: string; error?: string; rejected?: boolean }> {
    const check = await checkUploadFile(body, 'logo', { maxBytes: LOGO_MAX_BYTES });
    if (!check.ok) return { success: false, error: check.message, rejected: true };
    const ext = check.kind === 'jpeg' ? 'jpg' : check.kind;
    const typed = body.type === check.mime ? body : new Blob([body], { type: check.mime });
    const res = await api.upload<{ url: string }>('/api/v1/files/logos', typed, { name: `logo.${ext}` });
    if (!res.success || !res.data?.url) return { success: false, error: res.error || 'Erro no envio da logo.', rejected: res.status === 415 || res.status === 422 };
    return { success: true, url: res.data.url };
  },

  /**
   * V1-41 (prevenção, 09/11/2026) — apaga do armazenamento uma logo que deixou de ser usada: a antiga, depois do "Salvar
   * Dados", e a enviada que não foi salva. A API só apaga a enviada por alguém do escritório e que nenhum escritório usa.
   * Falhar não desfaz nada.
   */
  async removeLogoFile(_userId: string, url: string | null): Promise<void> {
    const path = extractStoragePath(url, 'logos');
    if (!path || path.includes('/')) return;
    const res = await api.del('/api/v1/files/logos', { path });
    if (!res.success) console.warn('⚠️ officeBrandService.removeLogoFile: a logo ficou no armazenamento:', res.error);
  },

  /** Sem escritório (perfil sem office_id) devolve data: null — não é erro. */
  async getMyOfficeBrand(_userId: string): Promise<{ success: boolean; data: OfficeBrand | null; error?: string }> {
    const res = await api.get<{ id: string; primary_color?: string | null; logo_url?: string | null; name?: string | null }>('/api/v1/office');
    // quem nao tem escritorio (convidado do portal) nao e erro
    if (!res.success) return res.status === 404 || res.status === 403 ? { success: true, data: null } : { success: false, data: null, error: res.error || 'Erro ao ler a marca do escritório.' };
    if (!res.data?.id) return { success: true, data: null };
    return { success: true, data: { office_id: res.data.id, primary_color: res.data.primary_color ?? null, logo_url: res.data.logo_url ?? null, name: res.data.name ?? null } };
  },
};
