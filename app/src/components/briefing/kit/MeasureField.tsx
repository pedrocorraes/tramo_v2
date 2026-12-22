import React from 'react';

export interface MeasureFieldProps {
  /** Rótulo FIXO, sempre visível (BUG-2.6). */
  label: React.ReactNode;
  value: string | number | undefined | null;
  onChange: (value: string) => void;
  /** Unidade sufixada ao campo: "m", "cm", "lugares", "m²"… */
  unit?: string;
  /** Só exemplo, nunca substitui o rótulo. */
  placeholder?: string;
  /** `decimal` (padrão) para medidas, `numeric` para contagens. */
  inputMode?: 'decimal' | 'numeric' | 'text';
  type?: 'text' | 'number';
  min?: number;
  max?: number;
  step?: number;
  /** Item 302 (ajuste 2): limite de dígitos dos campos de lugares (digitados, sem setas) */
  maxLength?: number;
  disabled?: boolean;
  /** Rótulo à esquerda do campo, na mesma linha. */
  inline?: boolean;
  /** Largura do input (classe Tailwind). Padrão w-20. */
  widthClass?: string;
  className?: string;
  id?: string;
}

/**
 * MeasureField — campo de medida/contagem com rótulo fixo e unidade visível.
 * Substitui os inputs que só tinham placeholder ("Lug.", "Alt.", "Ex: 2").
 */
export const MeasureField: React.FC<MeasureFieldProps> = ({
  label,
  value,
  onChange,
  unit,
  placeholder,
  inputMode = 'decimal',
  type = 'text',
  min,
  max,
  step,
  maxLength,
  disabled,
  inline,
  widthClass = 'w-20',
  className,
  id,
}) => {
  const input = (
    <span className="inline-flex items-center gap-1.5">
      <input
        id={id}
        type={type}
        inputMode={inputMode}
        value={value === null || value === undefined ? '' : String(value)}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        min={min}
        max={max}
        step={step}
        maxLength={maxLength}
        pattern={maxLength !== undefined ? '[0-9]*' : undefined}
        data-typed-qty={maxLength !== undefined ? true : undefined}
        disabled={disabled}
        className={`${widthClass} rounded-md border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900 placeholder:text-gray-300 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 disabled:bg-gray-50`}
      />
      {unit && <span className="text-xs text-gray-500">{unit}</span>}
    </span>
  );

  if (inline) {
    return (
      <label className={`inline-flex items-center gap-2 ${className || ''}`}>
        <span className="text-xs font-medium text-gray-500">{label}</span>
        {input}
      </label>
    );
  }

  return (
    <label className={`flex flex-col gap-1 ${className || ''}`}>
      <span className="text-xs font-medium text-gray-500">{label}</span>
      {input}
    </label>
  );
};

export default MeasureField;
