import { api } from '../lib/apiClient.ts';
import { humanizeDbMessage } from '../utils/dbRoleMessage.ts';
import { roleLabel } from '../utils/roleLabels.ts';

// V1-31 (Bloco 33) — a chave do Sócio Titular: /api/v1/admin-keys (tabela office_admin_keys: admin_id, office_id, ligada).
// Item 4 (09/12/2026, Bloco 54): a chave é o que faz um Administrador ser **Sócio**. O Titular liga e desliga pela escolha
// Sócio / Administrador (na troca de papel da engrenagem e no convite); quem é sócio, para todos, vem de
// GET /team/socios (services/socioService.ts). Antes: com a chave, o Sócio-administrador fazia na
// Equipe tudo o que o Titular faz (menos a assinatura, a titularidade e a ficha do próprio Titular). Nasce desligada.
// Leitura: o Titular lê todas as linhas do escritório; o Administrador só a própria; os outros, nenhuma.
// Gravação: só o Titular (o banco recusa com o código so_titular; chave_sem_destino = a pessoa não é Administrador
// ativo). A chave desliga sozinha no banco quando a pessoa muda de papel ou é arquivada.

export interface OfficeAdminKey {
  admin_id: string;
  office_id: string;
  ligada: boolean;
  updated_at?: string | null;
  updated_by?: string | null;
}

export interface AdminKeys {
  /** admin_id → ligada (só as linhas que quem está logado pode ler) */
  byAdminId: Record<string, boolean>;
  /** false = a leitura falhou: nenhuma chave vale */
  available: boolean;
}

export const EMPTY_ADMIN_KEYS: AdminKeys = { byAdminId: {}, available: false };

const noPermission = () => `Nada foi gravado: só ${roleLabel('owner')} escolhe quem é Sócio.`;

export const adminKeyService = {
  /** As chaves que quem está logado pode ler (o Titular: o escritório; o Administrador: a própria). */
  async listKeys(_officeId?: string | null): Promise<{ success: boolean; data: AdminKeys; error?: string }> {
    const res = await api.get<OfficeAdminKey[]>('/api/v1/admin-keys');
    if (!res.success) {
      console.error('❌ adminKeyService.listKeys:', res.error);
      return { success: false, data: { ...EMPTY_ADMIN_KEYS }, error: humanizeDbMessage(res.error) };
    }
    const byAdminId: Record<string, boolean> = {};
    (res.data || []).forEach((k) => { byAdminId[k.admin_id] = k.ligada === true; });
    return { success: true, data: { byAdminId, available: true } };
  },

  /** Faz ou desfaz um Sócio — liga ou desliga a chave de um Administrador (só o Titular). Grava e confere que gravou. */
  async setKey(adminId: string, _officeId: string, ligada: boolean): Promise<{ success: boolean; error?: string }> {
    const res = await api.put(`/api/v1/admin-keys/${adminId}`, { ligada });
    if (res.success) return { success: true };
    if (res.code === 'so_titular' || res.status === 403) return { success: false, error: noPermission() };
    if (res.code === 'chave_sem_destino') return { success: false, error: `Só um ${roleLabel('admin')} ativo deste escritório pode ser Sócio.` };
    console.error('❌ adminKeyService.setKey:', res.error);
    return { success: false, error: humanizeDbMessage(res.error) };
  },
};
