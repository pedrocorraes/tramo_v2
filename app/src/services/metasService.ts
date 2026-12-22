import { api } from '../lib/apiClient.ts';

export interface MetaFinanceira {
  id: string;
  user_id: string;
  office_id: string;
  ano: number;
  mes: number;
  tipo: 'receita' | 'despesa';
  tipo_meta: 'geral' | 'por_categoria';
  valor_meta_geral: number;
  created_at: string;
  updated_at: string;
  metas_categorias?: MetaCategoria[];
}

export interface MetaCategoria {
  id: string;
  meta_id: string;
  categoria_id: string;
  valor_meta: number;
  created_at: string;
  categoria?: {
    name: string;
    cor: string;
    icone: string;
  };
}

export interface CreateMetaParams {
  ano: number;
  mes: number;
  tipo: 'receita' | 'despesa';
  tipo_meta: 'geral' | 'por_categoria';
  valor_meta_geral?: number;
  metas_categorias?: {
    categoria_id: string;
    valor_meta: number;
  }[];
}

export interface ProgressoMeta {
  meta_id: string;
  tipo_meta: 'geral' | 'por_categoria';
  valor_meta_total: number;
  valor_realizado: number;
  percentual_atingido: number;
  saldo: number;
  categorias?: {
    categoria_id: string;
    categoria_nome: string;
    categoria_cor: string;
    valor_meta: number;
    valor_realizado: number;
    percentual_atingido: number;
    saldo: number;
  }[];
}

const metasService = {
  async getMeta(ano: number, mes: number, tipo: 'receita' | 'despesa'): Promise<{ success: boolean; data?: MetaFinanceira; error?: string }> {
    const res = await api.get<MetaFinanceira | null>('/api/v1/finance/goals/one', { ano, mes, tipo });
    return res.success ? { success: true, data: res.data || undefined } : { success: false, error: res.error };
  },

  // --- NOVA FUNÇÃO ADICIONADA PARA O HOOK DE RELATÓRIOS ---
  async getMetasByYear(ano: number): Promise<{ success: boolean; data?: MetaFinanceira[]; error?: string }> {
    const res = await api.get<MetaFinanceira[]>('/api/v1/finance/goals', { ano });
    return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error };
  },
  // --------------------------------------------------------

  async createOrUpdateMeta(params: CreateMetaParams): Promise<{ success: boolean; data?: MetaFinanceira; error?: string }> {
    // a meta e as linhas por categoria entram numa transacao so (o front gravava a meta e depois as linhas)
    const res = await api.put<MetaFinanceira>('/api/v1/finance/goals', params);
    return res.success ? { success: true, data: res.data } : { success: false, error: res.error };
  },

  async deleteMeta(id: string): Promise<{ success: boolean; error?: string }> {
    const res = await api.del(`/api/v1/finance/goals/${id}`);
    return res.success ? { success: true } : { success: false, error: res.error };
  },

  async calcularProgresso(
    ano: number,
    mes: number,
    tipo: 'receita' | 'despesa',
    lancamentos: any[],
    apenasPagos: boolean = true
  ): Promise<{ success: boolean; data?: ProgressoMeta; error?: string }> {
    try {
      const metaResult = await this.getMeta(ano, mes, tipo);

      if (!metaResult.success || !metaResult.data) {
        return { success: false, error: 'Meta não encontrada' };
      }

      const meta = metaResult.data;
      const lancamentosFiltrados = apenasPagos
        ? lancamentos.filter(l => l.pago === true)
        : lancamentos;
      const totalRealizado = lancamentosFiltrados.reduce((sum, l) => sum + Number(l.valor), 0);

      if (meta.tipo_meta === 'geral') {
        const valorMeta = meta.valor_meta_geral;
        const percentual = valorMeta > 0 ? (totalRealizado / valorMeta) * 100 : 0;
        const saldo = tipo === 'receita' ? totalRealizado - valorMeta : valorMeta - totalRealizado;

        return {
          success: true,
          data: {
            meta_id: meta.id,
            tipo_meta: 'geral',
            valor_meta_total: valorMeta,
            valor_realizado: totalRealizado,
            percentual_atingido: percentual,
            saldo
          }
        };
      } else {
        const categoriasProgresso = (meta.metas_categorias || []).map(mc => {
          const lancamentosCategoria = lancamentosFiltrados.filter(l => l.categoria_id === mc.categoria_id);
          const valorRealizado = lancamentosCategoria.reduce((sum, l) => sum + Number(l.valor), 0);
          const percentual = mc.valor_meta > 0 ? (valorRealizado / mc.valor_meta) * 100 : 0;
          const saldo = tipo === 'receita' ? valorRealizado - mc.valor_meta : mc.valor_meta - valorRealizado;

          return {
            categoria_id: mc.categoria_id,
            categoria_nome: mc.categoria?.name || '',
            categoria_cor: mc.categoria?.cor || '#3B82F6',
            valor_meta: mc.valor_meta,
            valor_realizado: valorRealizado,
            percentual_atingido: percentual,
            saldo
          };
        });

        const valorMetaTotal = categoriasProgresso.reduce((sum, c) => sum + c.valor_meta, 0);
        const percentualTotal = valorMetaTotal > 0 ? (totalRealizado / valorMetaTotal) * 100 : 0;
        const saldoTotal = tipo === 'receita' ? totalRealizado - valorMetaTotal : valorMetaTotal - totalRealizado;

        return {
          success: true,
          data: {
            meta_id: meta.id,
            tipo_meta: 'por_categoria',
            valor_meta_total: valorMetaTotal,
            valor_realizado: totalRealizado,
            percentual_atingido: percentualTotal,
            saldo: saldoTotal,
            categorias: categoriasProgresso
          }
        };
      }
    } catch (error: any) {
      console.error('Error calculating progresso:', error);
      return { success: false, error: error.message };
    }
  },

  async copiarMetaMesAnterior(
    anoDestino: number,
    mesDestino: number,
    tipo: 'receita' | 'despesa'
  ): Promise<{ success: boolean; data?: MetaFinanceira; error?: string }> {
    // janeiro olha dezembro do ano anterior; "nao ha meta anterior" volta como erro com mensagem
    const res = await api.post<MetaFinanceira>('/api/v1/finance/goals/copy-previous', { ano: anoDestino, mes: mesDestino, tipo });
    return res.success ? { success: true, data: res.data } : { success: false, error: res.status === 404 ? 'Meta do mês anterior não encontrada' : res.error };
  }
};

export { metasService };