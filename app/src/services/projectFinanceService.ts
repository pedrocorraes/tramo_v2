import { api } from '../lib/apiClient.ts';

export interface ProjectFinanceSummary {
  projectId: string;
  projectName: string;
  totalContratado: number;
  totalRecebido: number;
  totalAReceber: number;
  percentualRecebido: number;
  saldoRestante: number;
  parcelas: ProjectInstallment[];
}

export interface ProjectInstallment {
  id: string;
  data: string;
  valor: number;
  recebido: boolean;
  descricao: string;
  notaFiscal: string | null;
}

export const projectFinanceService = {
  async getProjectFinancialSummary(projectId: string, _guestMode = false): Promise<{
    success: boolean;
    data?: ProjectFinanceSummary;
    error?: string
  }> {
    // equipe (owner/admin) e convidado do projeto: quem decide o que cada um enxerga e o banco; `guestMode` nao e mais necessario
    const res = await api.get<{
      project_id: string; project_name: string; total_contratado: number; total_recebido: number; total_a_receber: number;
      percentual_recebido: number; saldo_restante: number;
      parcelas: { id: string; data: string; valor: number; recebido: boolean; descricao: string; nota_fiscal: string | null }[];
    }>(`/api/v1/finance/projects/${projectId}/summary`);
    if (!res.success || !res.data) {
      return { success: false, error: res.status === 404 ? 'Projeto não encontrado' : 'Erro ao buscar resumo financeiro do projeto' };
    }
    const d = res.data;
    return {
      success: true,
      data: {
        projectId: d.project_id,
        projectName: d.project_name,
        totalContratado: d.total_contratado,
        totalRecebido: d.total_recebido,
        totalAReceber: d.total_a_receber,
        percentualRecebido: d.percentual_recebido,
        saldoRestante: d.saldo_restante,
        parcelas: d.parcelas.map((p) => ({ id: p.id, data: p.data, valor: p.valor, recebido: p.recebido, descricao: p.descricao, notaFiscal: p.nota_fiscal }))
      }
    };
  },

  // Valor Contratado vazio = null (o campo fica em branco)
  async updateProjectBudget(projectId: string, budget: number | null): Promise<{
    success: boolean;
    error?: string
  }> {
    const res = await api.patch(`/api/v1/projects/${projectId}`, { budget });
    return res.success ? { success: true } : { success: false, error: 'Erro ao atualizar orçamento do projeto' };
  },

  async updateReceiptStatus(receitaId: string, recebido: boolean): Promise<{
    success: boolean;
    error?: string
  }> {
    const res = await api.patch(`/api/v1/finance/transactions/${receitaId}`, { pago: recebido });
    return res.success ? { success: true } : { success: false, error: 'Erro ao atualizar status' };
  }
};