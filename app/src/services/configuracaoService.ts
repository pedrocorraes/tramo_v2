import { api } from '../lib/apiClient.ts';

// ============================================================================
// INTERFACES
// ============================================================================

export interface ConfiguracaoFinanceira {
  id: string;
  user_id: string;
  office_id?: string; // Novo campo
  data_inicio: string | null;
  saldo_inicial: number;
  created_at: string;
  updated_at: string;
}

export interface ConfiguracaoInput {
  data_inicio: string | null;
  saldo_inicial: number;
}

// ============================================================================
// SERVICE
// ============================================================================

export const configuracaoService = {
  async getConfiguracao(): Promise<{ success: boolean; data?: ConfiguracaoFinanceira; error?: string }> {
    // owner/admin; o escritorio sem configuracao devolve null
    const res = await api.get<ConfiguracaoFinanceira | null>('/api/v1/finance/config');
    return res.success ? { success: true, data: res.data || undefined } : { success: false, error: res.error || 'Erro ao buscar configuração' };
  },

  async salvarConfiguracao(input: ConfiguracaoInput): Promise<{ success: boolean; data?: ConfiguracaoFinanceira; error?: string }> {
    if (input.saldo_inicial === undefined || input.saldo_inicial === null) {
      return { success: false, error: 'Saldo inicial é obrigatório' };
    }
    // UMA configuracao por escritorio: salvar de varias telas ao mesmo tempo nao duplica
    const res = await api.put<ConfiguracaoFinanceira>('/api/v1/finance/config', { saldo_inicial: input.saldo_inicial, data_inicio: input.data_inicio });
    return res.success ? { success: true, data: res.data } : { success: false, error: res.error || 'Erro ao salvar configuração' };
  },
};