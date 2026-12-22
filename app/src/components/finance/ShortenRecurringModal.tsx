import React, { useState } from 'react';
import { X, Calendar, AlertTriangle } from 'lucide-react';

interface ShortenRecurringModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (options: ShortenOptions) => void;
  tipo: 'receita' | 'despesa';
  monthsToRemove: { month: number; year: number; label: string }[];
  lancamentosInPeriod: { total: number; paid: number; unpaid: number };
  loading?: boolean;
}

export type DeleteMode = 'keep_all' | 'delete_unpaid';

export interface ShortenOptions {
  deleteMode: DeleteMode;
}

const ShortenRecurringModal: React.FC<ShortenRecurringModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  tipo,
  monthsToRemove,
  lancamentosInPeriod,
  loading = false
}) => {
  const [deleteMode, setDeleteMode] = useState<DeleteMode>('keep_all');

  if (!isOpen) return null;

  const tipoLabel = tipo === 'receita' ? 'Receita' : 'Despesa';
  const pagoLabel = tipo === 'receita' ? 'recebidos' : 'pagos';

  const handleConfirm = () => {
    onConfirm({ deleteMode });
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
        <div className={`flex items-center justify-between p-6 border-b ${tipo === 'receita' ? 'bg-green-50' : 'bg-red-50'}`}>
          <div className="flex items-center space-x-3">
            <Calendar className={`w-6 h-6 ${tipo === 'receita' ? 'text-green-600' : 'text-red-600'}`} />
            <h2 className="text-xl font-bold text-gray-900">
              Alterar Início da {tipoLabel} Recorrente
            </h2>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="flex items-start space-x-3 p-4 bg-amber-50 border border-amber-200 rounded-lg">
            <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-amber-900">
                Você está movendo o início para um mês posterior.
              </p>
              <p className="text-sm text-amber-700 mt-1">
                Existem {lancamentosInPeriod.total} lançamento{lancamentosInPeriod.total > 1 ? 's' : ''} no período que será "abandonado".
              </p>
              <div className="mt-2">
                <p className="text-sm text-amber-700">
                  Meses afetados:
                </p>
                <div className="flex flex-wrap gap-2 mt-2">
                  {monthsToRemove.map((m, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-1 text-xs font-medium rounded bg-amber-100 text-amber-800"
                    >
                      {m.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {lancamentosInPeriod.total > 0 && (
            <div className="space-y-4">
              <div className="border rounded-lg p-4">
                <h3 className="font-medium text-gray-900 mb-2">Resumo dos lançamentos no período:</h3>
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div className="p-2 bg-gray-50 rounded">
                    <p className="text-lg font-semibold text-gray-900">{lancamentosInPeriod.total}</p>
                    <p className="text-xs text-gray-600">Total</p>
                  </div>
                  <div className="p-2 bg-green-50 rounded">
                    <p className="text-lg font-semibold text-green-700">{lancamentosInPeriod.paid}</p>
                    <p className="text-xs text-green-600">{tipo === 'receita' ? 'Recebidos' : 'Pagos'}</p>
                  </div>
                  <div className="p-2 bg-amber-50 rounded">
                    <p className="text-lg font-semibold text-amber-700">{lancamentosInPeriod.unpaid}</p>
                    <p className="text-xs text-amber-600">Pendentes</p>
                  </div>
                </div>
              </div>

              <div className="border rounded-lg p-4">
                <h3 className="font-medium text-gray-900 mb-3">O que fazer com os lançamentos do período?</h3>
                <div className="space-y-3">
                  <label className="flex items-start space-x-3 cursor-pointer p-2 rounded hover:bg-gray-50">
                    <input
                      type="radio"
                      name="deleteMode"
                      checked={deleteMode === 'keep_all'}
                      onChange={() => setDeleteMode('keep_all')}
                      className={`mt-0.5 w-4 h-4 ${tipo === 'receita' ? 'text-green-600' : 'text-red-600'} border-gray-300 focus:ring-offset-0`}
                    />
                    <div>
                      <span className="text-sm font-medium text-gray-900">Manter todos os lançamentos existentes</span>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {/* Item 298 (R5-15, resposta 6): dizem a verdade — continuam vinculados */}
                        Os lançamentos ficam como estão e continuam vinculados a esta programação; só o início dela muda.
                      </p>
                    </div>
                  </label>

                  {lancamentosInPeriod.unpaid > 0 && (
                    <label className="flex items-start space-x-3 cursor-pointer p-2 rounded hover:bg-gray-50">
                      <input
                        type="radio"
                        name="deleteMode"
                        checked={deleteMode === 'delete_unpaid'}
                        onChange={() => setDeleteMode('delete_unpaid')}
                        className={`mt-0.5 w-4 h-4 ${tipo === 'receita' ? 'text-green-600' : 'text-red-600'} border-gray-300 focus:ring-offset-0`}
                      />
                      <div>
                        <span className="text-sm font-medium text-gray-900">Excluir apenas lançamentos pendentes</span>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {lancamentosInPeriod.unpaid} {lancamentosInPeriod.unpaid > 1 ? 'lançamentos pendentes serão excluídos' : 'lançamento pendente será excluído'}. Os {pagoLabel} serão mantidos.
                        </p>
                      </div>
                    </label>
                  )}
                </div>
              </div>
            </div>
          )}

          {lancamentosInPeriod.total === 0 && (
            <div className="p-4 bg-gray-50 rounded-lg text-center">
              <p className="text-sm text-gray-600">
                Não há lançamentos no período. A data de início será atualizada.
              </p>
            </div>
          )}

          <div className="flex justify-end space-x-3 pt-4 border-t">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
              disabled={loading}
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={loading}
              className={`px-6 py-2 rounded-lg text-white transition-colors ${
                tipo === 'receita'
                  ? 'bg-green-600 hover:bg-green-700'
                  : 'bg-red-600 hover:bg-red-700'
              } disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              {loading ? 'Processando...' : 'Confirmar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ShortenRecurringModal;
