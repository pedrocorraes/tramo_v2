import React from 'react';
import { OptionChip } from './OptionChip.tsx';
import { OptionGroup } from './OptionGroup.tsx';

type Option = string | { value: string; label: string };

interface BaseProps {
  label?: React.ReactNode;
  options: readonly Option[];
  disabled?: boolean;
  className?: string;
  builder?: boolean;
  hidden?: boolean;
  onToggleHidden?: () => void;
}

interface MultipleProps extends BaseProps {
  multiple: true;
  value: string[] | undefined | null;
  onChange: (next: string[]) => void;
}

interface SingleProps extends BaseProps {
  multiple?: false;
  value: string | undefined | null;
  onChange: (next: string) => void;
}

export type ChoiceChipsProps = MultipleProps | SingleProps;

const optionValue = (o: Option) => (typeof o === 'string' ? o : o.value);
const optionLabel = (o: Option) => (typeof o === 'string' ? o : o.label);

/**
 * ChoiceChips — escolha entre opções fixas, desenhada como chips.
 * `multiple` = várias ao mesmo tempo (ex.: função da Ilha);
 * sem `multiple` = uma só (substitui <select> e radio de poucas opções).
 */
export const ChoiceChips: React.FC<ChoiceChipsProps> = (props) => {
  const { label, options, disabled, className, builder, hidden, onToggleHidden } = props;

  const isSelected = (v: string) =>
    props.multiple ? (props.value || []).includes(v) : props.value === v;

  const toggle = (v: string, checked: boolean) => {
    if (props.multiple) {
      const current = props.value || [];
      props.onChange(checked ? [...current.filter((x) => x !== v), v] : current.filter((x) => x !== v));
    } else {
      props.onChange(checked ? v : '');
    }
  };

  return (
    <OptionGroup
      label={label}
      className={className}
      builder={builder}
      hidden={hidden}
      onToggleHidden={onToggleHidden}
    >
      {options.map((o) => {
        const v = optionValue(o);
        return (
          <OptionChip
            key={v}
            label={optionLabel(o)}
            checked={isSelected(v)}
            onChange={(checked) => toggle(v, checked)}
            disabled={disabled}
          />
        );
      })}
    </OptionGroup>
  );
};

export default ChoiceChips;
