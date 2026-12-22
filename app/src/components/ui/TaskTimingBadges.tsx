import React from 'react';
import { AlertCircle, CalendarClock } from 'lucide-react';
import { formatStoredDay, isStoredDayPast } from '../../utils/dateOnly.ts';
import { rescheduleReason, type RescheduleTarget } from '../../utils/taskSchedule.ts';

// Item 291.4 (regra do Item 288/290, a mesma do Dashboard): "Atrasado" (vermelho) só com o Prazo final já passado e a
// tarefa aberta; o agendamento inteiro (principal + blocos) já terminado é "A reagendar" (âmbar), com o motivo no
// título. Os dois podem aparecer juntos. Sem nenhum dos dois, não desenha nada.
interface TaskTimingBadgesProps {
  task: RescheduleTarget & { deadline_date?: string | null };
  isDone: boolean;
  /** classes do contêiner (só aparece quando há selo) */
  className?: string;
  /** mostra o motivo ("agendamento terminou em 21/10") ao lado do "A reagendar", não só no título */
  showReason?: boolean;
}

const TaskTimingBadges: React.FC<TaskTimingBadgesProps> = ({ task, isDone, className = 'flex items-center gap-2', showReason = false }) => {
  const overdue = !isDone && isStoredDayPast(task.deadline_date);
  const reason = rescheduleReason(task, isDone);
  if (!overdue && !reason) return null;
  const reasonText = reason ? reason.charAt(0).toLowerCase() + reason.slice(1) : '';
  return (
    <div className={className}>
      {overdue && (
        <span
          title={`O Prazo final (${formatStoredDay(task.deadline_date).slice(0, 5)}) já passou e a tarefa não foi concluída`}
          className="text-[10px] text-red-600 font-bold flex items-center gap-1 whitespace-nowrap"
        >
          <AlertCircle size={10} className="flex-shrink-0" /> Atrasado
        </span>
      )}
      {reason && (
        <span
          title={`A reagendar: ${reasonText}. O último agendamento já terminou e a tarefa não foi concluída.`}
          className={`text-[10px] text-amber-700 font-bold flex items-center gap-1 min-w-0 ${showReason ? '' : 'whitespace-nowrap'}`}
        >
          <CalendarClock size={10} className="flex-shrink-0" />
          {showReason ? <span className="leading-snug">A reagendar · <span className="font-semibold">{reasonText}</span></span> : 'A reagendar'}
        </span>
      )}
    </div>
  );
};

export default TaskTimingBadges;
