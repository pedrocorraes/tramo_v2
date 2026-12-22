import React from 'react';
import { Eye, EyeOff } from 'lucide-react';

export interface NotesFieldProps {
  value: string | undefined | null;
  onChange: (value: string) => void;
  label?: React.ReactNode;
  placeholder?: string;
  rows?: number;
  disabled?: boolean;
  builder?: boolean;
  hidden?: boolean;
  onToggleHidden?: () => void;
  className?: string;
}

/**
 * NotesField — o campo único de observações de cada card (e de cada grupo
 * grande). Substitui os ~60 <textarea> com classes próprias.
 */
export const NotesField: React.FC<NotesFieldProps> = ({
  value,
  onChange,
  label = 'Observações',
  placeholder = 'Observações…',
  rows = 2,
  disabled,
  builder,
  hidden,
  onToggleHidden,
  className,
}) => {
  if (hidden && !builder) return null;

  return (
    <div className={`${hidden ? 'opacity-50' : ''} ${className || ''}`}>
      <div className="mb-1 flex items-center gap-1">
        <span className={`text-[11px] font-semibold uppercase tracking-wide text-gray-500 ${hidden ? 'line-through' : ''}`}>
          {label}
        </span>
        {builder && onToggleHidden && (
          <button
            type="button"
            onClick={onToggleHidden}
            className={`rounded p-0.5 ${hidden ? 'text-gray-500' : 'text-gray-300 hover:text-primary-600'}`}
            title={hidden ? 'Mostrar no modelo' : 'Ocultar no modelo'}
            tabIndex={-1}
          >
            {hidden ? <EyeOff size={13} /> : <Eye size={13} />}
          </button>
        )}
      </div>
      <textarea
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        placeholder={placeholder}
        disabled={disabled || (builder && hidden)}
        className="w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-300 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 disabled:bg-gray-50"
      />
    </div>
  );
};

export default NotesField;
