import React from 'react';
import { CLASSIFICATION_LOCKED_HINT } from '../../utils/financeCategories.ts';

// Item 272.24: depois de salvo, a classificação do lançamento fica só para leitura nas janelas de edição

interface LockedFieldProps {
  label: string;
  value?: string | null;
  /** aviso em vermelho embaixo do campo (ex.: categoria guardada que não existe mais) */
  warning?: string | null;
}

export const LockedField: React.FC<LockedFieldProps> = ({ label, value, warning }) => (
  <div>
    <span className="block text-xs font-medium text-gray-500 mb-1">{label}</span>
    <div
      className="px-3 py-2 text-sm text-gray-700 bg-white border border-gray-200 rounded-lg cursor-not-allowed"
      title={CLASSIFICATION_LOCKED_HINT}
    >
      {value && value.trim() ? value : '—'}
    </div>
    {warning && <p className="mt-1 text-xs text-red-600">{warning}</p>}
  </div>
);

export const LockedHint: React.FC = () => (
  <p className="text-xs text-gray-500">{CLASSIFICATION_LOCKED_HINT}</p>
);
