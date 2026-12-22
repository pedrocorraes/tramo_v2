import React from 'react';
import { Check, Eye, EyeOff } from 'lucide-react';

export interface OptionChipProps {
  label: React.ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Conteúdo extra que aparece dentro do chip quando marcado (quantidade, select, texto). */
  children?: React.ReactNode;
  /** Item 302: o que fica no FIM do chip marcado, depois do conteúdo extra (a marca "já possui"); fora do <label>. */
  tail?: React.ReactNode;
  disabled?: boolean;
  /** Modo construtor de modelo: mostra o olho para ocultar o item. */
  builder?: boolean;
  hidden?: boolean;
  onToggleHidden?: () => void;
  title?: string;
  className?: string;
  id?: string;
}

/**
 * OptionChip — a unidade básica do briefing v2: um checkbox desenhado como
 * chip. Substitui as caixas inteiras de SimpleItem/renderSimpleCheckbox.
 * O conteúdo extra (quantidade, select…) fica FORA do <label>, para o clique
 * nele não desmarcar o chip.
 */
export const OptionChip: React.FC<OptionChipProps> = ({
  label,
  checked,
  onChange,
  children,
  tail,
  disabled,
  builder,
  hidden,
  onToggleHidden,
  title,
  className,
  id,
}) => {
  if (hidden && !builder) return null;

  const isDisabled = disabled || (builder && hidden);

  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded-full border text-sm leading-5 transition-colors focus-within:ring-2 focus-within:ring-primary-300',
        checked
          ? 'border-primary-500 bg-primary-50 text-primary-800'
          : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400 hover:bg-gray-50',
        hidden ? 'border-dashed opacity-50' : '',
        isDisabled ? 'opacity-60' : '',
        children && checked ? 'pl-2.5 pr-1.5 py-0.5' : 'px-2.5 py-1',
        className || '',
      ].join(' ')}
      title={title}
    >
      {/* `relative`: o checkbox sr-only é `position: absolute`; sem um pai posicionado, o seu bloco
          contentor é o documento, ele escapa do `overflow-hidden` do Layout, estica a altura rolável
          da página e, ao receber foco no clique, faz a JANELA rolar (cabeçalho e menu somem). */}
      <label className={`relative inline-flex items-center gap-1.5 ${isDisabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
        <input
          id={id}
          type="checkbox"
          className="sr-only"
          checked={checked}
          disabled={isDisabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        {checked ? (
          <Check size={14} className="shrink-0 text-primary-600" aria-hidden />
        ) : (
          <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-gray-300" aria-hidden />
        )}
        <span className={hidden ? 'line-through' : ''}>{label}</span>
      </label>

      {checked && children}
      {checked && tail}

      {builder && onToggleHidden && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleHidden();
          }}
          className={`ml-0.5 rounded-full p-0.5 ${hidden ? 'text-gray-500' : 'text-gray-300 hover:text-primary-600'}`}
          title={hidden ? 'Mostrar no modelo' : 'Ocultar no modelo'}
          tabIndex={-1}
        >
          {hidden ? <EyeOff size={12} /> : <Eye size={12} />}
        </button>
      )}
    </span>
  );
};

export default OptionChip;
