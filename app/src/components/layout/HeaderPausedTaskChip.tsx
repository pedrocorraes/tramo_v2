import React from 'react';
import { Play, X } from 'lucide-react';
import type { HeaderPausedTask } from '../../services/timeLogService.ts';
import { formatTimerMinutes } from '../../utils/dayGuard.ts';
import { chipClasses } from './headerChipStyles.ts';
import { PROJECT_UNAVAILABLE } from '../../utils/projectLabel.ts'; // B2: tarefa com projeto que não se lê e sem nome pela função

interface HeaderPausedTaskChipProps {
  task: HeaderPausedTask;
  busy: boolean;
  className?: string;
  onOpen: (taskId: string) => void;
  onContinue: (task: HeaderPausedTask) => void;
  onDismiss: (task: HeaderPausedTask) => void;
}

// Item 278.8 (a) — a tarefa pausada fica no cabeçalho enquanto o dia está ligado: mesmo formato do chip do cronômetro,
// em cinza e sem o ponto pulsando; "Continuar" religa o cronômetro e o ✕ tira a tarefa do cabeçalho.
const HeaderPausedTaskChip: React.FC<HeaderPausedTaskChipProps> = ({ task, busy, className = '', onOpen, onContinue, onDismiss }) => {
  const chip = chipClasses('gray');
  return (
    <div className={`${chip.box} ${className}`}>
      <span className={chip.dot} aria-hidden="true" />

      <button
        type="button"
        onClick={() => onOpen(task.taskId)}
        title={`Abrir a tarefa: ${task.title}`}
        className="hidden md:flex flex-col min-w-0 text-left"
      >
        <span className={chip.title}>{task.title}</span>
        {/* B2 (11/11/2026): o nome do projeto que não se lê vem da função do banco; sem ela, "Projeto indisponível" */}
        <span className={chip.sub}>{task.projectName || (task.projectId ? PROJECT_UNAVAILABLE : 'Escritório')} · pausada</span>
      </button>

      {task.minutesToday > 0 && (
        <span className={`${chip.time} hidden sm:inline`} title="Cronometrado hoje nesta tarefa">
          <span className="font-sans text-xs font-medium mr-1">hoje</span>{formatTimerMinutes(task.minutesToday)}
        </span>
      )}

      <button
        type="button"
        onClick={() => onContinue(task)}
        disabled={busy}
        title={`Continuar: ${task.title}`}
        aria-label="Continuar a tarefa"
        className={chip.pill}
      >
        <Play size={14} fill="currentColor" />
        <span className="hidden lg:inline">Continuar</span>
      </button>
      <button
        type="button"
        onClick={() => onDismiss(task)}
        disabled={busy}
        title="Tirar do cabeçalho"
        aria-label="Tirar a tarefa do cabeçalho"
        className="shrink-0 p-1.5 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100 disabled:opacity-60"
      >
        <X size={14} />
      </button>
    </div>
  );
};

export default HeaderPausedTaskChip;
