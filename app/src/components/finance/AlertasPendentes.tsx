import React from 'react';
import { ArrowDownCircle, ArrowUpCircle } from 'lucide-react';
import { CategoriaAgrupada } from '../../services/financeiroService';

interface AlertasPendentesProps {
  despesas: CategoriaAgrupada[];
  receitas: CategoriaAgrupada[];
  totalDespesas: number;
  totalReceitas: number;
  qtdDespesas: number;
  qtdReceitas: number;
}

const formatarMoeda = (valor: number): string => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(valor);
};

const AlertasPendentes: React.FC<AlertasPendentesProps> = ({
  despesas,
  receitas,
  totalDespesas,
  totalReceitas,
  qtdDespesas,
  qtdReceitas
}) => {
  const hasDespesas = despesas.length > 0;
  const hasReceitas = receitas.length > 0;
  const hasAnyData = hasDespesas || hasReceitas;

  if (!hasAnyData) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6">
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200 bg-red-50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ArrowUpCircle className="text-red-600" size={20} />
              <h3 className="font-semibold text-gray-900">Contas a Pagar</h3>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold text-red-600">
                {formatarMoeda(totalDespesas)}
              </p>
              <p className="text-xs text-gray-500">{qtdDespesas} pendente(s)</p>
            </div>
          </div>
        </div>

        <div className="p-4">
          {hasDespesas ? (
            <div className="space-y-2">
              {despesas.map((categoria) => (
                <div
                  key={categoria.categoria_id}
                  className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-2 h-2 rounded-full flex-shrink-0 bg-red-500" />
                    <span className="font-medium text-gray-900 truncate">
                      {categoria.categoria_nome}
                    </span>
                    <span className="text-xs text-gray-500 bg-gray-200 px-2 py-0.5 rounded-full flex-shrink-0">
                      {categoria.quantidade}
                    </span>
                  </div>
                  <span className="font-semibold text-red-600 flex-shrink-0 ml-2">
                    {formatarMoeda(categoria.total)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-500 text-center py-4">
              Nenhuma conta a pagar pendente
            </p>
          )}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200 bg-emerald-50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ArrowDownCircle className="text-emerald-600" size={20} />
              <h3 className="font-semibold text-gray-900">Contas a Receber</h3>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold text-emerald-600">
                {formatarMoeda(totalReceitas)}
              </p>
              <p className="text-xs text-gray-500">{qtdReceitas} pendente(s)</p>
            </div>
          </div>
        </div>

        <div className="p-4">
          {hasReceitas ? (
            <div className="space-y-2">
              {receitas.map((categoria) => (
                <div
                  key={categoria.categoria_id}
                  className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-2 h-2 rounded-full flex-shrink-0 bg-emerald-500" />
                    <span className="font-medium text-gray-900 truncate">
                      {categoria.categoria_nome}
                    </span>
                    <span className="text-xs text-gray-500 bg-gray-200 px-2 py-0.5 rounded-full flex-shrink-0">
                      {categoria.quantidade}
                    </span>
                  </div>
                  <span className="font-semibold text-emerald-600 flex-shrink-0 ml-2">
                    {formatarMoeda(categoria.total)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-500 text-center py-4">
              Nenhuma conta a receber pendente
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default AlertasPendentes;
