import React from 'react';
import { dayMonthBR } from '../../utils/paymentDate.ts';

// Item 272.30: janela do sistema ao marcar pago/recebido um lançamento programado quando hoje não é a data prevista

interface PaymentDateChoiceModalProps {
  tipo: 'receita' | 'despesa';
  today: string;
  scheduled: string;
  onChoose: (date: string) => void;
  onCancel: () => void;
}

const PaymentDateChoiceModal: React.FC<PaymentDateChoiceModalProps> = ({ tipo, today, scheduled, onChoose, onCancel }) => {
  const verb = tipo === 'receita' ? 'Recebido' : 'Pago';
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-50 p-4"
      role="dialog"
      aria-modal="true"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel();
      }}
    >
      <div className="w-full max-w-sm rounded-lg bg-white shadow-xl">
        <div className="p-5">
          <p className="text-sm text-gray-800">
            {verb} hoje ({dayMonthBR(today)}) ou na data prevista ({dayMonthBR(scheduled)})?
          </p>
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-200 px-5 py-3">
          <button
            type="button"
            onClick={() => onChoose(scheduled)}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
          >
            Na data prevista ({dayMonthBR(scheduled)})
          </button>
          <button
            type="button"
            onClick={() => onChoose(today)}
            autoFocus
            className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700"
          >
            {verb} hoje ({dayMonthBR(today)})
          </button>
        </div>
      </div>
    </div>
  );
};

export default PaymentDateChoiceModal;
