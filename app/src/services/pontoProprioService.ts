import { api } from '../lib/apiClient.ts';
import { humanizeDbMessage } from '../utils/dbRoleMessage.ts';

// Item 6 (decisões do Pedro, 09/12/2026; Bloco 55) — "Pode corrigir o próprio ponto" (profiles.pode_corrigir_ponto). É dado de
// gestão: quem configura a pessoa liga e desliga (a engrenagem da Equipe, PATCH /team/members/:id), ninguém liga para si, e o
// banco zera ao arquivar e ao trocar de papel. A leitura vem com o perfil (GET /team/members/:id).

export interface PontoProprio {
  /** id → interruptor ligado */
  byId: Record<string, boolean>;
  /** false = a leitura falhou */
  available: boolean;
}

interface PerfilComPonto { id: string; pode_corrigir_ponto?: boolean | null }

export const pontoProprioService = {
  /** No v2 a coluna sempre existe (migration 014). */
  knownAvailable: (): boolean | null => true,

  /** O interruptor das pessoas (as do escritório de quem está logado). */
  async listar(ids: string[]): Promise<{ success: boolean; data: PontoProprio; error?: string }> {
    const vazio: PontoProprio = { byId: {}, available: false };
    if (ids.length === 0) return { success: true, data: { byId: {}, available: true } };
    const byId: Record<string, boolean> = {};
    if (ids.length === 1) {
      const res = await api.get<PerfilComPonto>(`/api/v1/team/members/${ids[0]}`);
      if (!res.success) {
        console.error('❌ pontoProprioService.listar:', res.error);
        return { success: false, data: vazio, error: humanizeDbMessage(res.error) };
      }
      if (res.data) byId[res.data.id] = res.data.pode_corrigir_ponto === true;
      return { success: true, data: { byId, available: true } };
    }
    // várias pessoas: a lista dos ativos do escritório (os arquivados nunca têm o interruptor ligado)
    const res = await api.get<PerfilComPonto[]>('/api/v1/team/members');
    if (!res.success) {
      console.error('❌ pontoProprioService.listar:', res.error);
      return { success: false, data: vazio, error: humanizeDbMessage(res.error) };
    }
    const quero = new Set(ids);
    (res.data || []).forEach((p) => { if (quero.has(p.id)) byId[p.id] = p.pode_corrigir_ponto === true; });
    return { success: true, data: { byId, available: true } };
  },
};
