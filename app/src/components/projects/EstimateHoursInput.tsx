import React from 'react';
import { estimateAfterHoursInput, estimateAfterMinutesInput, splitEstimate } from '../../utils/estimateHours.ts';

// Item 240 — campo de Meta/Estimativa em horas e minutos ("1 h 50 min"), compartilhado pelo TaskDetailsModal (TimeTrackerCard)
// e pelo editor de templates (TemplateTaskModal). O valor é SEMPRE horas decimais (como no banco); só a tela é h + min.
// Comportamento idêntico ao do modal da tarefa: campo vazio vale 0; minutos acima de 59 ficam em 59 (não "viram" hora).

interface EstimateHoursInputProps {
  value: number;                         // horas decimais (ex.: 1.83 = 1h50)
  onChange: (decimalHours: number) => void;
  disabled?: boolean;
  idPrefix: string;                      // ids/names: `${idPrefix}-hours` e `${idPrefix}-minutes`
  className?: string;                    // wrapper
  hoursInputClassName?: string;
  minutesInputClassName?: string;
  labelClassName?: string;
}

const EstimateHoursInput: React.FC<EstimateHoursInputProps> = ({
  value, onChange, disabled = false, idPrefix, className, hoursInputClassName, minutesInputClassName, labelClassName
}) => {
  const { hours, minutes } = splitEstimate(value);

  return (
    <div className={className}>
      <input
        id={`${idPrefix}-hours`}
        name={`${idPrefix}-hours`}
        type="number"
        min="0"
        value={hours}
        onChange={(e) => onChange(estimateAfterHoursInput(value, e.target.value))}
        disabled={disabled}
        className={hoursInputClassName}
      />
      <label htmlFor={`${idPrefix}-hours`} className={labelClassName}>h</label>
      <input
        id={`${idPrefix}-minutes`}
        name={`${idPrefix}-minutes`}
        type="number"
        min="0"
        max="59"
        value={minutes}
        onChange={(e) => onChange(estimateAfterMinutesInput(value, e.target.value))}
        disabled={disabled}
        className={minutesInputClassName}
      />
      <label htmlFor={`${idPrefix}-minutes`} className={labelClassName}>min</label>
    </div>
  );
};

export default EstimateHoursInput;
