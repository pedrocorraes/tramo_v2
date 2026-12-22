import React, { useState, useEffect } from 'react';
import { X, DollarSign, TrendingUp, Clock, CheckCircle, Edit2, Save } from 'lucide-react';
import { projectFinanceService, ProjectFinanceSummary } from '../../services/projectFinanceService';
import { formatCurrency } from '../../utils/currency';
import { systemDialogs } from '../../utils/systemDialogs.ts';

interface ProjectFinanceModalProps {
  projectId: string;
  projectName: string;
  onClose: () => void;
  onUpdate?: () => void;
}

const ProjectFinanceModal: React.FC<ProjectFinanceModalProps> = ({
  projectId,
  projectName,
  onClose,
  onUpdate
}) => {
  const [summary, setSummary] = useState<ProjectFinanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);

  useEffect(() => {
    loadData();
  }, [projectId]);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await projectFinanceService.getProjectFinancialSummary(projectId);
      if (result.success && result.data) {
        setSummary(result.data);
        setBudgetInput(result.data.totalContratado.toString());
      } else {
        setError(result.error || 'Erro ao carregar dados financeiros');
      }
    } catch (err) {
      setError('Erro ao carregar dados financeiros');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveBudget = async () => {
    const budget = parseFloat(budgetInput);
    if (isNaN(budget) || budget < 0) {
      void systemDialogs.alert('Por favor, insira um valor válido');
      return;
    }

    setSavingBudget(true);
    const result = await projectFinanceService.updateProjectBudget(projectId, budget);

    if (result.success) {
      await loadData();
      setEditingBudget(false);
      if (onUpdate) onUpdate();
    } else {
      void systemDialogs.alert(result.error || 'Erro ao atualizar orçamento');
    }
    setSavingBudget(false);
  };

  const handleToggleReceived = async (receitaId: string, currentStatus: boolean) => {
    const result = await projectFinanceService.updateReceiptStatus(receitaId, !currentStatus);

    if (result.success) {
      await loadData();
      if (onUpdate) onUpdate();
    } else {
      void systemDialogs.alert(result.error || 'Erro ao atualizar status');
    }
  };

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div className="bg-white rounded-lg p-8 max-w-4xl w-full mx-4">
          <div className="flex items-center justify-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500"></div>
          </div>
          <p className="text-center mt-4 text-gray-600">Carregando dados financeiros...</p>
        </div>
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div className="bg-white rounded-lg p-8 max-w-md w-full mx-4">
          <div className="text-center">
            <p className="text-red-600 mb-4">{error || 'Erro ao carregar dados'}</p>
            <button
              onClick={onClose}
              className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    );
  }

  const totalParcelas = summary.totalRecebido + summary.totalAReceber;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-5xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-gray-900">Situação Financeira</h2>
            <p className="text-sm text-gray-600 mt-1">{projectName}</p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Cards de Resumo */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-primary-50 rounded-lg p-4 border border-primary-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-primary-600 font-medium">Total Contratado</span>
                <DollarSign size={20} className="text-primary-600" />
              </div>
              {editingBudget ? (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.01"
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(e.target.value)}
                    className="w-full px-2 py-1 text-lg font-bold text-gray-900 border border-gray-300 rounded"
                    disabled={savingBudget}
                  />
                  <button
                    onClick={handleSaveBudget}
                    disabled={savingBudget}
                    className="p-1 text-green-600 hover:bg-green-50 rounded"
                    title="Salvar"
                  >
                    <Save size={18} />
                  </button>
                  <button
                    onClick={() => {
                      setEditingBudget(false);
                      setBudgetInput(summary.totalContratado.toString());
                    }}
                    disabled={savingBudget}
                    className="p-1 text-gray-600 hover:bg-gray-100 rounded"
                    title="Cancelar"
                  >
                    <X size={18} />
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-bold text-gray-900">
                    {formatCurrency(summary.totalContratado)}
                  </span>
                  <button
                    onClick={() => setEditingBudget(true)}
                    className="p-1 text-primary-600 hover:bg-primary-100 rounded"
                    title="Editar valor"
                  >
                    <Edit2 size={16} />
                  </button>
                </div>
              )}
            </div>

            <div className="bg-green-50 rounded-lg p-4 border border-green-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-green-600 font-medium">Total Recebido</span>
                <CheckCircle size={20} className="text-green-600" />
              </div>
              <span className="text-2xl font-bold text-gray-900">
                {formatCurrency(summary.totalRecebido)}
              </span>
            </div>

            <div className="bg-yellow-50 rounded-lg p-4 border border-yellow-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-yellow-600 font-medium">Total a Receber</span>
                <Clock size={20} className="text-yellow-600" />
              </div>
              <span className="text-2xl font-bold text-gray-900">
                {formatCurrency(summary.totalAReceber)}
              </span>
            </div>

            <div className="bg-primary-50 rounded-lg p-4 border border-primary-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-primary-600 font-medium">% Recebido</span>
                <TrendingUp size={20} className="text-primary-600" />
              </div>
              <span className="text-2xl font-bold text-gray-900">
                {summary.percentualRecebido.toFixed(1)}%
              </span>
            </div>
          </div>

          {/* Barra de Progresso */}
          <div className="bg-white rounded-lg border border-gray-200 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700">Progresso Financeiro</span>
              <span className="text-sm text-gray-600">
                {formatCurrency(summary.totalRecebido)} de {formatCurrency(summary.totalContratado)}
              </span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-4">
              <div
                className="bg-green-500 h-4 rounded-full transition-all duration-300"
                style={{ width: `${Math.min(summary.percentualRecebido, 100)}%` }}
              />
            </div>
            {summary.saldoRestante > 0 && (
              <p className="text-sm text-gray-600 mt-2">
                Saldo restante: <span className="font-semibold">{formatCurrency(summary.saldoRestante)}</span>
              </p>
            )}
          </div>

          {/* Tabela de Parcelas/Receitas */}
          <div className="bg-white rounded-lg border border-gray-200">
            <div className="px-4 py-3 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">
                Receitas do Projeto ({summary.parcelas.length})
              </h3>
            </div>

            {summary.parcelas.length === 0 ? (
              <div className="p-8 text-center text-gray-500">
                Nenhuma receita vinculada a este projeto
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase">Data</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase">Descrição</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-700 uppercase">Valor</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-700 uppercase">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {summary.parcelas.map((parcela) => (
                      <tr key={parcela.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm text-gray-900">
                          {new Date(parcela.data + 'T00:00:00').toLocaleDateString('pt-BR')}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-900 uppercase">
                          {parcela.descricao}
                        </td>
                        <td className="px-4 py-3 text-sm font-medium text-gray-900 text-right">
                          {formatCurrency(parcela.valor)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            onClick={() => handleToggleReceived(parcela.id, parcela.recebido)}
                            className="group relative"
                          >
                            <input
                              type="checkbox"
                              checked={parcela.recebido}
                              onChange={() => { }}
                              className="w-5 h-5 text-green-600 rounded focus:ring-2 focus:ring-green-500 cursor-pointer"
                            />
                            <span className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-2 py-1 bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                              {parcela.recebido ? 'Marcar como não recebido' : 'Marcar como recebido'}
                            </span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-gray-50 border-t-2 border-gray-300">
                    <tr>
                      <td colSpan={2} className="px-4 py-3 text-sm font-semibold text-gray-900">
                        Total
                      </td>
                      <td className="px-4 py-3 text-sm font-bold text-gray-900 text-right">
                        {formatCurrency(totalParcelas)}
                      </td>
                      <td className="px-4 py-3"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          {/* Mensagem se não houver orçamento definido */}
          {summary.totalContratado === 0 && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <p className="text-sm text-yellow-800">
                <strong>Dica:</strong> Defina o valor total do contrato para ter um controle mais preciso do progresso financeiro do projeto.
                Clique no ícone de edição ao lado de "Total Contratado" para definir o valor.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4 flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProjectFinanceModal;
