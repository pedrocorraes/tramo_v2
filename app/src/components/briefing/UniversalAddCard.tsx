import React from 'react';
import { Plus } from 'lucide-react';
import { INPUT_CLASS } from './kit/index.ts';

interface UniversalAddCardProps {
  isShowing: boolean;
  inputValue: string;
  onToggle: () => void;
  onChange: (value: string) => void;
  onAdd: () => void;
  onCancel: () => void;
  buttonText?: string;
  inputLabel?: string;
  placeholder?: string;
  confirmButtonText?: string;
}

/** Card tracejado "Adicionar…" usado nas listas de ambientes/elementos personalizados. */
const UniversalAddCard: React.FC<UniversalAddCardProps> = ({
  isShowing,
  inputValue,
  onToggle,
  onChange,
  onAdd,
  onCancel,
  buttonText = 'Adicionar item',
  inputLabel = 'Novo item',
  placeholder = 'Nome do item…',
  confirmButtonText = 'Adicionar',
}) => {
  if (isShowing) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-gray-500">{inputLabel}</span>
          <input
            type="text"
            placeholder={placeholder}
            value={inputValue}
            onChange={(e) => onChange(e.target.value)}
            className={`${INPUT_CLASS} w-full`}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter' && inputValue.trim()) onAdd();
              if (e.key === 'Escape') onCancel();
            }}
          />
        </label>
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-md px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100">
            Cancelar
          </button>
          <button
            type="button"
            onClick={onAdd}
            disabled={!inputValue.trim()}
            className="rounded-md bg-primary-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {confirmButtonText}
          </button>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onToggle}
      className="group flex min-h-[88px] w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-gray-300 p-4 text-sm font-medium text-gray-500 transition-colors hover:border-primary-400 hover:bg-primary-50/40 hover:text-primary-700"
    >
      <span className="rounded-full bg-gray-100 p-1.5 group-hover:bg-primary-100">
        <Plus size={16} />
      </span>
      {buttonText}
    </button>
  );
};

export default React.memo(UniversalAddCard);
