import { api } from '../lib/apiClient.ts';
import { humanizeDbMessage } from '../utils/dbRoleMessage.ts';

// Item 4 (decisões do Pedro, 09/12/2026; Bloco 54) — quem é sócio do escritório: o Titular e os Administradores com a chave
// do Titular ligada, ativos e não pendentes. GET /api/v1/team/socios (função office_socios() do banco) devolve só os ids, para
// qualquer pessoa ativa do escritório (a Equipe, o topo da página e o Financeiro usam).

export interface SociosResult {
  /** os ids dos sócios (o Titular primeiro) */
  ids: string[];
  /** false = a leitura falhou (a tela fica como antes: sem "Sócio" fora do Titular) */
  available: boolean;
}

export const socioService = {
  async listSocios(): Promise<{ success: boolean; data: SociosResult; error?: string }> {
    const res = await api.get<{ profile_id: string }[]>('/api/v1/team/socios');
    if (!res.success) {
      console.error('❌ socioService.listSocios:', res.error);
      return { success: false, data: { ids: [], available: false }, error: humanizeDbMessage(res.error) };
    }
    const ids = (res.data || []).map((r) => r.profile_id).filter(Boolean);
    return { success: true, data: { ids, available: true } };
  },
};
