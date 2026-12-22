import React, { useState } from 'react';
import { X, Calendar, Info } from 'lucide-react';

interface ChangeDueDayModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (options: ChangeDueDayOptions) => void;
  tipo: 'receita' | 'despesa';
  originalDay: number;
  newDay: number;
  hasPaidLancamentos: boolean;
  loading?: boolean;
}

export type DueDayScope = 'current_only' | 'current_and_future' | 'all';

export interface ChangeDueDayOptions {
  scope: DueDayScope;
  includePaid: boolean;
}

const ChangeDueDayModal: React.FC<ChangeDueDayModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  tipo,
  originalDay,
  newDay,
  hasPaidLancamentos,
  loading = false
}) => {
  const [scope, setScope] = useState<DueDayScope>('current_and_future');
  const [includePaid, setIncludePaid] = useState(false);

  if (!isOpen) return null;

  const pagoLabel = tipo === 'receita' ? 'recebidos' : 'pagos';

  const handleConfirm = () => {
    onConfirm({ scope, includePaid });
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
        <div className={`flex items-center justify-between p-6 border-b ${tipo === 'receita' ? 'bg-green-50' : 'bg-red-50'}`}>
          <div className="flex items-center space-x-3">
            <Calendar className={`w-6 h-6 ${tipo === 'receita' ? 'text-green-600' : 'text-red-600'}`} />
            <h2 className="text-xl font-bold text-gray-900">
              Alterar Dia de Vencimento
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
                Você alterou o dia de vencimento de {originalDay} para {newDay}.
              </p>
            </div>
          </div>

          <div className="border rounded-lg p-4">
            <h3 className="font-medium text-gray-900 mb-3">Como aplicar esta alteração?</h3>
            <div className="space-y-3">
              <label className="flex items-start space-x-3 cursor-pointer p-2 rounded hover:bg-gray-50">
                <input
                  type="radio"
                  name="scope"
                  checked={scope === 'current_only'}
                  onChange={() => setScope('current_only')}
                  className={`mt-0.5 w-4 h-4 ${tipo === 'receita' ? 'text-green-600' : 'text-red-600'} border-gray-300 focus:ring-offset-0`}
                />
                <div>
                  <span className="text-sm font-medium text-gray-900">Apenas este lançamento</span>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Altera somente este lançamento individual. Os demais permanecem inalterados.
                  </p>
                </div>
              </label>

              <label className="flex items-start space-x-3 cursor-pointer p-2 rounded hover:bg-gray-50">
                <input
                  type="radio"
                  name="scope"
                  checked={scope === 'current_and_future'}
                  onChange={() => setScope('current_and_future')}
                  className={`mt-0.5 w-4 h-4 ${tipo === 'receita' ? 'text-green-600' : 'text-red-600'} border-gray-300 focus:ring-offset-0`}
                />
                <div>
                  <span className="text-sm font-medium text-gray-900">Este e todos os futuros</span>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Altera o dia de vencimento deste lançamento e de todos os futuros da mesma programação.
                  </p>
                </div>
              </label>

              <label className="flex items-start space-x-3 cursor-pointer p-2 rounded hover:bg-gray-50">
                <input
                  type="radio"
                  name="scope"
                  checked={scope === 'all'}
                  onChange={() => setScope('all')}
                  className={`mt-0.5 w-4 h-4 ${tipo === 'receita' ? 'text-green-600' : 'text-red-600'} border-gray-300 focus:ring-offset-0`}
                />
                <div>
                  <span className="text-sm font-medium text-gray-900">Todos os lançamentos</span>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Altera o dia de vencimento de todos os lançamentos (passados e futuros).
                  </p>
                </div>
              </label>
            </div>
          </div>

          {hasPaidLancamentos && (scope === 'current_and_future' || scope === 'all') && (
            <div className="border rounded-lg p-4 border-amber-200 bg-amber-50">
              <div className="flex items-start space-x-2 mb-3">
                <Info className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-medium text-amber-900">Lançamentos já {pagoLabel}</h3>
                  <p className="text-sm text-amber-700 mt-1">
                    Existem lançamentos já {pagoLabel} nesta programação.
                  </p>
                </div>
              </div>
              <label className="flex items-center space-x-3 cursor-pointer ml-7">
                <input
                  type="checkbox"
                  checked={includePaid}
                  onChange={(e) => setIncludePaid(e.target.checked)}
                  className={`w-4 h-4 ${tipo === 'receita' ? 'text-green-600' : 'text-red-600'} border-gray-300 rounded focus:ring-offset-0`}
                />
                <span className="text-sm text-amber-800">
                  Incluir lançamentos já {pagoLabel} na alteração
                </span>
              </label>
            </div>
          )}

          <div className="flex items-start space-x-3 p-4 bg-primary-50 border border-primary-200 rounded-lg">
            <Info className="w-5 h-5 text-primary-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm text-primary-900">
                Os lançamentos serão movidos para o dia <strong>{newDay}</strong> de cada mês.
              </p>
              <p className="text-xs text-primary-700 mt-1">
                Exemplo: {newDay}/Jan, {newDay}/Fev, {newDay}/Mar...
              </p>
            </div>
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

export default ChangeDueDayModal;
