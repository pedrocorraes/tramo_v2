import React, { useState } from 'react';
import { X, Calendar, Plus, AlertCircle } from 'lucide-react';

interface ExtendRecurringBackwardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (options: ExtendBackwardOptions) => void;
  tipo: 'receita' | 'despesa';
  gapMonths: { month: number; year: number; label: string }[];
  existingLancamentosInGap: number;
  dayChanged: boolean;
  newDay: number;
  loading?: boolean;
}

export interface ExtendBackwardOptions {
  createAsPaid: boolean;
  deleteExistingInGap: boolean;
  updateDayForFuture: boolean;
}

const ExtendRecurringBackwardModal: React.FC<ExtendRecurringBackwardModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  tipo,
  gapMonths,
  existingLancamentosInGap,
  dayChanged,
  newDay,
  loading = false
}) => {
  const [createAsPaid, setCreateAsPaid] = useState(false);
  const [deleteExistingInGap, setDeleteExistingInGap] = useState(false);
  const [updateDayForFuture, setUpdateDayForFuture] = useState(dayChanged);

  if (!isOpen) return null;

  const tipoLabel = tipo === 'receita' ? 'Receita' : 'Despesa';
  const pagoLabel = tipo === 'receita' ? 'recebidos' : 'pagos';

  const handleConfirm = () => {
    onConfirm({
      createAsPaid,
      deleteExistingInGap,
      updateDayForFuture
    });
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
        <div className={`flex items-center justify-between p-6 border-b ${tipo === 'receita' ? 'bg-green-50' : 'bg-red-50'}`}>
          <div className="flex items-center space-x-3">
            <Plus className={`w-6 h-6 ${tipo === 'receita' ? 'text-green-600' : 'text-red-600'}`} />
            <h2 className="text-xl font-bold text-gray-900">
              Estender {tipoLabel} Recorrente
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
          <div className={`flex items-start space-x-3 p-4 rounded-lg ${tipo === 'receita' ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}>
            <Calendar className={`w-5 h-5 flex-shrink-0 mt-0.5 ${tipo === 'receita' ? 'text-green-600' : 'text-red-600'}`} />
            <div>
              <p className={`text-sm font-medium ${tipo === 'receita' ? 'text-green-900' : 'text-red-900'}`}>
                Você está adicionando {gapMonths.length} {gapMonths.length > 1 ? 'meses anteriores' : 'mês anterior'} a esta {tipoLabel.toLowerCase()} recorrente.
              </p>
              <div className="mt-2">
                <p className={`text-sm ${tipo === 'receita' ? 'text-green-700' : 'text-red-700'}`}>
                  Serão criados lançamentos para:
                </p>
                <div className="flex flex-wrap gap-2 mt-2">
                  {gapMonths.map((m, idx) => (
                    <span
                      key={idx}
                      className={`px-2 py-1 text-xs font-medium rounded ${tipo === 'receita' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}
                    >
                      {m.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="border rounded-lg p-4">
              <h3 className="font-medium text-gray-900 mb-3">Como criar os novos lançamentos?</h3>
              <div className="space-y-2">
                <label className="flex items-center space-x-3 cursor-pointer">
                  <input
                    type="radio"
                    name="createStatus"
                    checked={!createAsPaid}
                    onChange={() => setCreateAsPaid(false)}
                    className={`w-4 h-4 ${tipo === 'receita' ? 'text-green-600' : 'text-red-600'} border-gray-300 focus:ring-offset-0`}
                  />
                  <span className="text-sm text-gray-700">Criar como pendentes</span>
                </label>
                <label className="flex items-center space-x-3 cursor-pointer">
                  <input
                    type="radio"
                    name="createStatus"
                    checked={createAsPaid}
                    onChange={() => setCreateAsPaid(true)}
                    className={`w-4 h-4 ${tipo === 'receita' ? 'text-green-600' : 'text-red-600'} border-gray-300 focus:ring-offset-0`}
                  />
                  <span className="text-sm text-gray-700">Criar como {pagoLabel}</span>
                </label>
              </div>
            </div>

            {existingLancamentosInGap > 0 && (
              <div className="border rounded-lg p-4 border-amber-200 bg-amber-50">
                <div className="flex items-start space-x-2 mb-3">
                  <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-medium text-amber-900">Lançamentos Existentes</h3>
                    <p className="text-sm text-amber-700 mt-1">
                      Existem {existingLancamentosInGap} lançamento{existingLancamentosInGap > 1 ? 's' : ''} já existente{existingLancamentosInGap > 1 ? 's' : ''} no período.
                    </p>
                  </div>
                </div>
                <div className="space-y-2 ml-7">
                  <label className="flex items-center space-x-3 cursor-pointer">
                    <input
                      type="radio"
                      name="existingAction"
                      checked={!deleteExistingInGap}
                      onChange={() => setDeleteExistingInGap(false)}
                      className="w-4 h-4 text-amber-600 border-gray-300 focus:ring-offset-0"
                    />
                    <span className="text-sm text-gray-700">Manter como estão</span>
                  </label>
                  <label className="flex items-center space-x-3 cursor-pointer">
                    <input
                      type="radio"
                      name="existingAction"
                      checked={deleteExistingInGap}
                      onChange={() => setDeleteExistingInGap(true)}
                      className="w-4 h-4 text-amber-600 border-gray-300 focus:ring-offset-0"
                    />
                    <span className="text-sm text-gray-700">Excluir lançamentos existentes no período</span>
                  </label>
                </div>
              </div>
            )}

            {dayChanged && (
              <div className="border rounded-lg p-4">
                <h3 className="font-medium text-gray-900 mb-3">Dia de Vencimento</h3>
                <p className="text-sm text-gray-600 mb-3">
                  Você alterou o dia de vencimento para dia {newDay}.
                </p>
                <label className="flex items-center space-x-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={updateDayForFuture}
                    onChange={(e) => setUpdateDayForFuture(e.target.checked)}
                    className={`w-4 h-4 ${tipo === 'receita' ? 'text-green-600' : 'text-red-600'} border-gray-300 rounded focus:ring-offset-0`}
                  />
                  <span className="text-sm text-gray-700">
                    Alterar o dia para {newDay} em todos os lançamentos futuros
                  </span>
                </label>
              </div>
            )}
          </div>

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

export default ExtendRecurringBackwardModal;
