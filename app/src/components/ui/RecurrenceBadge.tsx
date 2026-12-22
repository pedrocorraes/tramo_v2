import React from 'react';
import { Repeat } from 'lucide-react';
import { recurrenceLabel, isOccurrenceOverdue, occurrenceDateLabel } from '../../utils/recurrenceView.ts';

// Item 274.28: selo do cartão de tarefa recorrente — "Repete toda semana" (no lugar do ícone sozinho do Item 146)
// Item 275.10: com `dueDate`, mostra também a data da repetição (em vermelho quando atrasada) e, com `extraOverdue`,
// o selo "+N atrasadas" — as atrasadas da série além da mostrada (um cartão por série)
interface RecurrenceBadgeProps {
  frequency?: string | null;
  size?: number;
  className?: string;
  dueDate?: string | null;
  extraOverdue?: number;
  done?: boolean;
}

const RecurrenceBadge: React.FC<RecurrenceBadgeProps> = ({ frequency, size = 10, className = '', dueDate, extraOverdue, done }) => {
  const label = recurrenceLabel(frequency);
  const badge = (
    <span
      title={`Tarefa recorrente — ${label.toLowerCase()}. Aparece uma repetição por vez; todas estão no Calendário.`}
      className={`inline-flex items-center gap-1 rounded-full bg-primary-50 px-1.5 py-0.5 text-[10px] font-medium text-primary-600 whitespace-nowrap ${dueDate === undefined ? className : ''}`}
    >
      <Repeat size={size} className="flex-shrink-0" />
      {label}
    </span>
  );
  if (dueDate === undefined) return badge;
  const dateText = occurrenceDateLabel(dueDate);
  const late = !done && isOccurrenceOverdue(dueDate);
  return (
    <span className={`inline-flex flex-wrap items-center gap-1 ${className}`}>
      {badge}
      {dateText && (
        <span
          title={`Repetição de ${occurrenceDateLabel(dueDate, true)}${late ? ' — atrasada' : ''}`}
          className={`text-[10px] whitespace-nowrap ${late ? 'font-bold text-red-600' : 'font-medium text-gray-500'}`}
        >
          {dateText}
        </span>
      )}
      {!done && !!extraOverdue && extraOverdue > 0 && (
        <span
          title={`A série tem mais ${extraOverdue} ${extraOverdue === 1 ? 'repetição atrasada' : 'repetições atrasadas'} além desta — todas estão no Calendário.`}
          className="inline-flex items-center rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-red-600 whitespace-nowrap"
        >
          +{extraOverdue} {extraOverdue === 1 ? 'atrasada' : 'atrasadas'}
        </span>
      )}
    </span>
  );
};

export default RecurrenceBadge;
