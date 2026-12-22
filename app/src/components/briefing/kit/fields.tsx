import React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useBriefingField } from './BriefingFieldContext.tsx';
import { OptionChip } from './OptionChip.tsx';
import { OptionGroup, OptionGroupProps } from './OptionGroup.tsx';
import { ChoiceChips } from './ChoiceChips.tsx';
import { MeasureField } from './MeasureField.tsx';
import { NotesField } from './NotesField.tsx';
import { parseSeatsInput, stripUnit } from '../../../utils/briefingCompat.ts';

/*
 * Campos "ligados" do kit do briefing v2: cada um recebe um `path` e lê/grava
 * pelo BriefingFieldProvider do setor. Substituem SimpleItem/QuantityItem/
 * ComplexItem/SelectItem/TextItem e os renderizadores locais dos formulários.
 */

export const INPUT_CLASS =
  'rounded-md border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900 placeholder:text-gray-300 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 disabled:bg-gray-50';
export const MINI_CLASS =
  'h-6 rounded border border-gray-300 bg-white px-1.5 text-xs text-gray-800 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 disabled:bg-gray-50';

export type Option = string | { value: string; label: string };
const optValue = (o: Option) => (typeof o === 'string' ? o : o.value);
const optLabel = (o: Option) => (typeof o === 'string' ? o : o.label);

export interface BoundProps {
  path: string;
  label: React.ReactNode;
  /** Path do "oculto no modelo", quando diferente de `path`. */
  hiddenPath?: string;
  className?: string;
  disabled?: boolean;
}

const useBound = (path: string, hiddenPath?: string) => {
  const f = useBriefingField();
  const hp = hiddenPath || path;
  const hidden = f.isHidden(hp);
  return {
    f,
    hp,
    hidden,
    hide: f.shouldHide(hp),
    disabled: f.isDisabled(hp),
    chipProps: {
      builder: f.isTemplateBuilder,
      hidden,
      onToggleHidden: () => f.toggleHidden(hp),
    },
  };
};

/** Olho de ocultar no construtor, para campos com rótulo próprio. */
export const HideToggle: React.FC<{ path: string; size?: number }> = ({ path, size = 13 }) => {
  const f = useBriefingField();
  if (!f.isTemplateBuilder) return null;
  const hidden = f.isHidden(path);
  return (
    <button
      type="button"
      onClick={() => f.toggleHidden(path)}
      className={`rounded p-0.5 align-middle ${hidden ? 'text-gray-500' : 'text-gray-300 hover:text-primary-600'}`}
      title={hidden ? 'Mostrar no modelo' : 'Ocultar no modelo'}
      tabIndex={-1}
    >
      {hidden ? <EyeOff size={size} /> : <Eye size={size} />}
    </button>
  );
};

const FieldLabel: React.FC<{ label: React.ReactNode; path: string; hidden: boolean }> = ({ label, path, hidden }) => (
  <span className={`inline-flex items-center gap-1 text-xs font-medium text-gray-500 ${hidden ? 'line-through' : ''}`}>
    {label}
    <HideToggle path={path} />
  </span>
);

/** Checkbox simples (booleano ou objeto `{ ativo }`) como chip. */
export const Check: React.FC<BoundProps & { children?: React.ReactNode; tail?: React.ReactNode }> = ({
  path,
  label,
  hiddenPath,
  className,
  disabled,
  children,
  tail,
}) => {
  const { f, hide, chipProps, disabled: dis } = useBound(path, hiddenPath);
  if (hide) return null;
  const value = f.read(path);
  const isObj = typeof value === 'object' && value !== null && 'ativo' in value;
  const checked = isObj ? !!value.ativo : !!value;
  return (
    <OptionChip
      label={label}
      checked={checked}
      disabled={disabled || dis}
      className={className}
      id={f.htmlId('chk', path)}
      onChange={(c) => (isObj ? f.updateFormData(path, { ...value, ativo: c }) : f.updateFormData(path, c))}
      tail={tail}
      {...chipProps}
    >
      {children}
    </OptionChip>
  );
};

/** `<select>` compacto ligado a um path (dentro de chips). */
export const MiniSelect: React.FC<{
  path: string;
  options: readonly Option[];
  placeholder?: string;
  numeric?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}> = ({ path, options, placeholder = 'Selecione…', numeric, disabled, ariaLabel, className }) => {
  const f = useBriefingField();
  const value = f.read(path);
  return (
    <select
      value={value === undefined || value === null ? '' : String(value)}
      onChange={(e) => {
        const v = e.target.value;
        f.updateFormData(path, numeric ? (v === '' ? '' : Number(v)) : v);
      }}
      disabled={disabled || f.readOnly}
      aria-label={ariaLabel}
      className={`${MINI_CLASS} ${className || ''}`}
    >
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={optValue(o)} value={optValue(o)}>
          {optLabel(o)}
        </option>
      ))}
    </select>
  );
};

/**
 * Chip + quantidade SEMPRE ao lado (`{ ativo, quantidade }`).
 * Item 302 (ajuste 2 dos testes do Pedro): `typed` (os campos de LUGARES — mesa, balcão, hidromassagem) é um campo para
 * DIGITAR: começa vazio, sem setas e sem o limite de 12; aceita um inteiro de 1 a 99 (`parseSeatsInput`). Antes começava
 * em 1 e parava em 12, e a pessoa ficava em dúvida se tinha gravado.
 */
export const CheckQty: React.FC<
  BoundProps & { max?: number; min?: number; qtyField?: string; unit?: string; typed?: boolean; children?: React.ReactNode; tail?: React.ReactNode }
> = ({ path, label, hiddenPath, className, disabled, max = 99, min = 1, qtyField = 'quantidade', unit, typed, children, tail }) => {
  const { f, hide, chipProps, disabled: dis } = useBound(path, hiddenPath);
  if (hide) return null;
  const value = f.read(path);
  const checked = !!value?.ativo;
  const qty = value?.[qtyField];
  return (
    <OptionChip
      label={label}
      checked={checked}
      disabled={disabled || dis}
      className={className}
      id={f.htmlId('qty', path)}
      onChange={(c) => f.updateFormData(`${path}.ativo`, c)}
      tail={tail}
      {...chipProps}
    >
      <span className="inline-flex items-center gap-1">
        <span className="text-[10px] text-gray-400">×</span>
        {typed ? (
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={2}
            aria-label={unit ? `Quantidade de ${unit}` : 'Quantidade'}
            value={qty === undefined || qty === null ? '' : String(qty)}
            onChange={(e) => f.updateFormData(`${path}.${qtyField}`, parseSeatsInput(e.target.value))}
            disabled={disabled || dis}
            className={`${MINI_CLASS} w-10 text-center`}
            data-typed-qty
          />
        ) : (
          <input
            type="number"
            min={min}
            max={max}
            inputMode="numeric"
            aria-label="Quantidade"
            value={qty === undefined || qty === null ? 1 : qty}
            onChange={(e) => {
              const n = parseInt(e.target.value, 10);
              f.updateFormData(`${path}.${qtyField}`, Number.isNaN(n) ? 1 : n);
            }}
            disabled={disabled || dis}
            className={`${MINI_CLASS} w-12`}
          />
        )}
        {unit && <span className="text-[10px] text-gray-400">{unit}</span>}
      </span>
      {children}
    </OptionChip>
  );
};

/** Chip + `<select>` ao lado, que aparece quando marcado (`{ ativo, tipo }`). */
export const CheckSelect: React.FC<
  BoundProps & {
    options: readonly Option[];
    field?: string;
    placeholder?: string;
    numeric?: boolean;
    children?: React.ReactNode;
    tail?: React.ReactNode;
  }
> = ({ path, label, hiddenPath, className, disabled, options, field = 'tipo', placeholder, numeric, children, tail }) => {
  const { f, hide, chipProps, disabled: dis } = useBound(path, hiddenPath);
  if (hide) return null;
  const value = f.read(path);
  const checked = !!value?.ativo;
  return (
    <OptionChip
      label={label}
      checked={checked}
      disabled={disabled || dis}
      className={className}
      id={f.htmlId('sel', path)}
      onChange={(c) => f.updateFormData(`${path}.ativo`, c)}
      tail={tail}
      {...chipProps}
    >
      <MiniSelect
        path={`${path}.${field}`}
        options={options}
        placeholder={placeholder}
        numeric={numeric}
        disabled={disabled || dis}
        ariaLabel={typeof label === 'string' ? label : undefined}
      />
      {children}
    </OptionChip>
  );
};

/** Chip + texto curto ao lado (`{ ativo, texto }`). */
export const CheckText: React.FC<BoundProps & { field?: string; placeholder?: string; widthClass?: string; tail?: React.ReactNode }> = ({
  path,
  label,
  hiddenPath,
  className,
  disabled,
  field = 'texto',
  placeholder,
  widthClass = 'w-40',
  tail,
}) => {
  const { f, hide, chipProps, disabled: dis } = useBound(path, hiddenPath);
  if (hide) return null;
  const value = f.read(path);
  const checked = !!value?.ativo;
  return (
    <OptionChip
      label={label}
      checked={checked}
      disabled={disabled || dis}
      className={className}
      id={f.htmlId('txt', path)}
      onChange={(c) => f.updateFormData(`${path}.ativo`, c)}
      tail={tail}
      {...chipProps}
    >
      <input
        type="text"
        value={value?.[field] || ''}
        onChange={(e) => f.updateFormData(`${path}.${field}`, e.target.value)}
        placeholder={placeholder}
        disabled={disabled || dis}
        aria-label={typeof label === 'string' ? label : undefined}
        className={`${MINI_CLASS} ${widthClass}`}
      />
    </OptionChip>
  );
};

/**
 * Chip com sub-opções (`{ ativo, … }`): fechado, flui com os outros chips;
 * marcado, ocupa a linha inteira e mostra os filhos indentados.
 */
export const CheckGroup: React.FC<BoundProps & { children: React.ReactNode; tail?: React.ReactNode }> = ({
  path,
  label,
  hiddenPath,
  className,
  disabled,
  children,
  tail,
}) => {
  const { f, hide, hidden, chipProps, disabled: dis } = useBound(path, hiddenPath);
  if (hide) return null;
  const value = f.read(path);
  const checked = !!value?.ativo;
  const chip = (
    <OptionChip
      label={label}
      checked={checked}
      disabled={disabled || dis}
      id={f.htmlId('cpx', path)}
      onChange={(c) => f.updateFormData(`${path}.ativo`, c)}
      className={!checked ? className : undefined}
      tail={tail}
      {...chipProps}
    />
  );
  const open = checked && (!hidden || !f.isTemplateBuilder);
  if (!open) return chip;
  return (
    <div className={`basis-full ${className || ''}`}>
      <div>{chip}</div>
      <div className="ml-3 mt-2 flex flex-wrap items-start gap-2 border-l-2 border-primary-100 pl-3">{children}</div>
    </div>
  );
};

/** Escolha entre opções fixas (uma ou várias), como chips. */
export const Choice: React.FC<{
  path: string;
  label?: React.ReactNode;
  options: readonly Option[];
  multiple?: boolean;
  hiddenPath?: string;
  className?: string;
  disabled?: boolean;
}> = ({ path, label, options, multiple, hiddenPath, className, disabled }) => {
  const { f, hide, chipProps, disabled: dis } = useBound(path, hiddenPath);
  if (hide) return null;
  const value = f.read(path);
  if (multiple) {
    return (
      <ChoiceChips
        multiple
        label={label}
        options={options}
        value={Array.isArray(value) ? value : []}
        onChange={(next) => f.updateFormData(path, next)}
        disabled={disabled || dis}
        className={className}
        {...chipProps}
      />
    );
  }
  return (
    <ChoiceChips
      label={label}
      options={options}
      value={value === undefined || value === null ? '' : String(value)}
      onChange={(next) => f.updateFormData(path, next)}
      disabled={disabled || dis}
      className={className}
      {...chipProps}
    />
  );
};

/** Grupo com rótulo pequeno; com `path`, ganha o olho de ocultar o grupo inteiro. */
export const Group: React.FC<Omit<OptionGroupProps, 'builder' | 'hidden' | 'onToggleHidden'> & { path?: string }> = ({
  path,
  ...rest
}) => {
  const f = useBriefingField();
  if (path && f.shouldHide(path)) return null;
  return (
    <OptionGroup
      {...rest}
      builder={!!path && f.isTemplateBuilder}
      hidden={path ? f.isHidden(path) : false}
      onToggleHidden={path ? () => f.toggleHidden(path) : undefined}
    />
  );
};

/** Texto livre com rótulo fixo (input ou textarea). */
export const TextField: React.FC<
  BoundProps & { placeholder?: string; type?: string; multiline?: boolean; rows?: number; widthClass?: string }
> = ({ path, label, hiddenPath, className, disabled, placeholder, type = 'text', multiline, rows = 2, widthClass = 'w-full' }) => {
  const { f, hp, hide, hidden, disabled: dis } = useBound(path, hiddenPath);
  if (hide) return null;
  const value = f.read(path);
  const text = value === undefined || value === null ? '' : String(value);
  return (
    <label className={`flex flex-col gap-1 ${hidden ? 'opacity-50' : ''} ${className || ''}`}>
      <FieldLabel label={label} path={hp} hidden={hidden} />
      {multiline ? (
        <textarea
          value={text}
          rows={rows}
          onChange={(e) => f.updateFormData(path, e.target.value)}
          placeholder={placeholder}
          disabled={disabled || dis}
          className={`${INPUT_CLASS} ${widthClass} resize-y`}
        />
      ) : (
        <input
          type={type}
          value={text}
          onChange={(e) => f.updateFormData(path, e.target.value)}
          placeholder={placeholder}
          disabled={disabled || dis}
          className={`${INPUT_CLASS} ${widthClass}`}
        />
      )}
    </label>
  );
};

/** `<select>` nativo com rótulo fixo — só para listas longas; para poucas opções use `Choice`. */
export const SelectField: React.FC<BoundProps & { options: readonly Option[]; placeholder?: string; widthClass?: string }> = ({
  path,
  label,
  hiddenPath,
  className,
  disabled,
  options,
  placeholder = 'Selecione…',
  widthClass = 'w-full',
}) => {
  const { f, hp, hide, hidden, disabled: dis } = useBound(path, hiddenPath);
  if (hide) return null;
  const value = f.read(path);
  return (
    <label className={`flex flex-col gap-1 ${hidden ? 'opacity-50' : ''} ${className || ''}`}>
      <FieldLabel label={label} path={hp} hidden={hidden} />
      <select
        value={value === undefined || value === null ? '' : String(value)}
        onChange={(e) => f.updateFormData(path, e.target.value)}
        disabled={disabled || dis}
        className={`${INPUT_CLASS} ${widthClass}`}
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={optValue(o)} value={optValue(o)}>
            {optLabel(o)}
          </option>
        ))}
      </select>
    </label>
  );
};

/**
 * Medida/contagem com rótulo fixo e unidade (BUG-2.6), ligada a um path.
 * Item 302 (ajuste 2): `seats` (os campos de LUGARES — mesa da gourmet, ilha/península, hidromassagem do lazer) é
 * digitado: começa vazio, sem setas, inteiro de 1 a 99 (`parseSeatsInput`).
 */
export const Measure: React.FC<
  BoundProps & {
    unit?: string;
    numeric?: boolean;
    placeholder?: string;
    min?: number;
    max?: number;
    inline?: boolean;
    widthClass?: string;
    /** Valores antigos gravados com a unidade ("1,40m") aparecem sem ela no campo. */
    compatUnit?: boolean;
    seats?: boolean;
  }
> = ({ path, label, hiddenPath, className, disabled, unit, numeric, placeholder, min, max, inline, widthClass, compatUnit, seats }) => {
  const { f, hp, hide, hidden, disabled: dis } = useBound(path, hiddenPath);
  if (hide) return null;
  const raw = f.read(path);
  const shown = unit && compatUnit ? stripUnit(raw, unit) : raw;
  if (seats) {
    return (
      <MeasureField
        label={<FieldLabel label={label} path={hp} hidden={hidden} />}
        value={shown}
        unit={unit}
        placeholder={placeholder}
        type="text"
        inputMode="numeric"
        maxLength={2}
        inline={inline}
        widthClass={widthClass ?? 'w-12'}
        disabled={disabled || dis}
        className={`${hidden ? 'opacity-50' : ''} ${className || ''}`}
        id={f.htmlId('mea', path)}
        onChange={(v) => f.updateFormData(path, parseSeatsInput(v))}
      />
    );
  }
  return (
    <MeasureField
      label={<FieldLabel label={label} path={hp} hidden={hidden} />}
      value={shown}
      unit={unit}
      placeholder={placeholder}
      type={numeric ? 'number' : 'text'}
      inputMode={numeric ? 'numeric' : 'decimal'}
      min={min}
      max={max}
      inline={inline}
      widthClass={widthClass}
      disabled={disabled || dis}
      className={`${hidden ? 'opacity-50' : ''} ${className || ''}`}
      id={f.htmlId('mea', path)}
      onChange={(v) => {
        if (numeric) {
          const n = parseInt(v, 10);
          f.updateFormData(path, v === '' || Number.isNaN(n) ? '' : n);
        } else {
          f.updateFormData(path, v);
        }
      }}
    />
  );
};

/** Observações: um campo por card (ou por grupo grande). */
export const Notes: React.FC<{
  path: string;
  label?: React.ReactNode;
  placeholder?: string;
  rows?: number;
  hiddenPath?: string;
  className?: string;
}> = ({ path, label, placeholder, rows, hiddenPath, className }) => {
  const { f, hide, chipProps } = useBound(path, hiddenPath);
  if (hide) return null;
  const value = f.read(path);
  return (
    <NotesField
      label={label}
      value={value === undefined || value === null ? '' : String(value)}
      onChange={(v) => f.updateFormData(path, v)}
      placeholder={placeholder}
      rows={rows}
      disabled={f.readOnly}
      className={className}
      {...chipProps}
    />
  );
};
