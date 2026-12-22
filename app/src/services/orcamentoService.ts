import { api } from '../lib/apiClient.ts';

export interface Orcamento {
  id: string;
  user_id: string;
  office_id: string; // Novo campo
  item: string;
  valor_previsto: number;
  mes: number;
  ano: number;
  categoria_id: string;
  cliente_id?: string | null;
  fornecedor_id?: string | null;
  projeto_id?: string | null;
  tipo: 'receita' | 'despesa';
  ativo: boolean;
  recorrente?: boolean;
  parcelas?: number | null;
  parcela_atual?: number;
  dia_vencimento?: number;
  data_inicio?: string | null;
  observacao?: string | null;
  created_at: string;
  categoria?: {
    name: string;
    cor: string;
    icone: string;
  };
  cliente?: {
    id: string;
    name: string;
    email?: string;
  } | null;
  fornecedor?: {
    id: string;
    name: string;
  } | null;
  projeto?: {
    id: string;
    title: string;
    cliente_id?: string;
    cliente?: {
      id: string;
      name: string;
    } | null;
  } | null;
}

const orcamentoService = {
  async getOrcamentos(ano?: number, mes?: number): Promise<{ success: boolean; data?: Orcamento[]; error?: string }> {
    // com ano E mes: as recorrentes ativas que ja comecaram + as especificas do mes, sem repetir (a uniao roda no servidor)
    const res = await api.get<Orcamento[]>('/api/v1/finance/budgets', ano && mes ? { ano, mes } : undefined);
    return res.success ? { success: true, data: transformOrcamentos(res.data || []) } : { success: false, error: res.error };
  }
};

// Funções de Transformação
function transformOrcamento(orcamento: any): Orcamento {
  if (!orcamento) return orcamento;
  return {
    ...orcamento,
    cliente: orcamento.cliente ? {
      id: orcamento.cliente.id,
      name: orcamento.cliente.name || '',
      email: orcamento.cliente.email
    } : null,
    projeto: orcamento.projeto ? {
      id: orcamento.projeto.id,
      title: orcamento.projeto.title || '',
      cliente_id: orcamento.projeto.cliente_id,
      cliente: orcamento.projeto.cliente
    } : null
  };
}

function transformOrcamentos(orcamentos: any[]): Orcamento[] {
  return orcamentos.map(transformOrcamento);
}

export { orcamentoService };