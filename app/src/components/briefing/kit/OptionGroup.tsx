import React from 'react';
import { Eye, EyeOff } from 'lucide-react';

export interface OptionGroupProps {
  /** Rótulo pequeno em caixa alta acima dos chips. */
  label?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** Modo construtor: olho para ocultar o grupo inteiro. */
  builder?: boolean;
  hidden?: boolean;
  onToggleHidden?: () => void;
  /** `chips` (padrão): os filhos fluem em linha. `stack`: um por linha (campos). */
  layout?: 'chips' | 'stack' | 'grid';
  /** Sub-grupo com algo preenchido: rótulo "ligado" na cor do tema, com um ponto (rodada 2, item 4). */
  filled?: boolean;
}

/**
 * OptionGroup — rótulo pequeno + chips em linha. Substitui os sub-blocos
 * com <h4> e as caixas internas (renderSubSectionCard, renderAguaQuente…).
 */
export const OptionGroup: React.FC<OptionGroupProps> = ({
  label,
  children,
  className,
  builder,
  hidden,
  onToggleHidden,
  layout = 'chips',
  filled,
}) => {
  if (hidden && !builder) return null;

  const body =
    layout === 'chips'
      ? 'flex flex-wrap items-center gap-2'
      : layout === 'grid'
        ? 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3'
        : 'flex flex-col gap-3';

  return (
    <div className={`${hidden ? 'opacity-50' : ''} ${className || ''}`}>
      {(label || (builder && onToggleHidden)) && (
        <div className="mb-1.5 flex items-center gap-1">
          {label && (
            <p
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide ${filled ? 'text-primary-700' : 'text-gray-500'} ${hidden ? 'line-through' : ''}`}
              data-filled={filled ? 'true' : undefined}
            >
              {filled && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary-500" aria-hidden />}
              {label}
            </p>
          )}
          {builder && onToggleHidden && (
            <button
              type="button"
              onClick={onToggleHidden}
              className={`rounded p-0.5 ${hidden ? 'text-gray-500' : 'text-gray-300 hover:text-primary-600'}`}
              title={hidden ? 'Mostrar grupo no modelo' : 'Ocultar grupo no modelo'}
              tabIndex={-1}
            >
              {hidden ? <EyeOff size={13} /> : <Eye size={13} />}
            </button>
          )}
        </div>
      )}
      <div className={body}>{children}</div>
    </div>
  );
};

export default OptionGroup;
