import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pause } from 'lucide-react';
import { format } from 'date-fns';
import type { OpenTimer, HeaderPausedTask } from '../../services/timeLogService.ts';
import type { DayStatus } from '../../services/workShiftService.ts';
import { projectTaskService, ProjectTask } from '../../services/projectTaskService.ts';
import type { PauseChoiceInfo } from '../../hooks/useHeaderTimerActions.ts';
import { formatClock } from '../../utils/dayGuard.ts';
import PauseStatusChoice from '../projects/PauseStatusChoice.tsx';
import BlockedReasonPrompt from '../projects/modals/BlockedReasonPrompt.tsx';
import { chipClasses } from './headerChipStyles.ts';
import { PROJECT_UNAVAILABLE } from '../../utils/projectLabel.ts'; // B2: tarefa com projeto que não se lê e sem nome pela função
import HeaderPausedTaskChip from './HeaderPausedTaskChip.tsx';
import ResumeTaskQuestion from './ResumeTaskQuestion.tsx';
import TaskDetailsModal from '../projects/modals/TaskDetailsModal.tsx';

// Segundos desde start_time, contados no navegador (1 s)
const useElapsedSeconds = (startIso?: string | null) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!startIso) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [startIso]);
  return startIso ? Math.max(0, Math.floor((now - new Date(startIso).getTime()) / 1000)) : 0;
};

interface HeaderTimerProps {
  timer: OpenTimer | null;
  day: DayStatus;
  pausedTask: HeaderPausedTask | null;   // Item 278.8: a tarefa pausada que ficou no cabeçalho
  continuing: boolean;
  resumeQuestion: HeaderPausedTask | null; // Item 278.8 (b): "Voltar para a tarefa X?" ao retomar o dia
  choice: PauseChoiceInfo | null;
  blockedAsk: PauseChoiceInfo | null;     // Item 278.8: "Travada" esperando o motivo
  taskToOpen: ProjectTask | null;
  onPauseTask: () => void;
  onOpenTask: (taskId: string) => void;
  onKeepStatus: () => void;
  onUndoEndDay: () => void;
  onMarkDone: () => void;
  onMarkBlocked: () => void;
  onCloseTask: () => void;
  onContinueTask: (task: HeaderPausedTask) => void;
  onDismissTask: (task: HeaderPausedTask) => void;
  onAnswerResume: (yes: boolean) => void;
  onCancelBlocked: () => void;
  onConfirmBlocked: (reason: string) => void;
}

// Item 234/B — centro do Header: cronômetro da tarefa (ponto pulsante, tarefa + projeto, tempo ao vivo,
// "Pausar tarefa"). Sem cronômetro o espaço fica vazio, como sempre foi — exceto no celular com o dia em pausa,
// onde o aviso âmbar "Dia em pausa HH:MM" ocupa o centro (no desktop o próprio botão do dia mostra a pausa).
// Celular: versão compacta (ponto, tempo, pausar). Visual padronizado com o botão do dia (headerChipStyles.ts);
// respeita o tema do escritório (cores primary-*).
// Item 278.8 (a) — sem cronômetro, a tarefa pausada continua no centro enquanto o dia estiver ligado (em andamento ou
// em pausa), cinza, com "Continuar" e ✕. No celular, com o dia em pausa, o centro fica com o aviso "Dia em pausa".
const HeaderTimer: React.FC<HeaderTimerProps> = ({
  timer, day, pausedTask, continuing, resumeQuestion, choice, blockedAsk, taskToOpen,
  onPauseTask, onOpenTask, onKeepStatus, onUndoEndDay, onMarkDone, onMarkBlocked, onCloseTask, onContinueTask, onDismissTask, onAnswerResume, onCancelBlocked, onConfirmBlocked
}) => {
  const elapsed = useElapsedSeconds(timer?.start_time);
  const pausedSince = day.state === 'paused' && day.shift?.ended_at ? new Date(day.shift.ended_at) : null;
  const chip = chipClasses('primary');
  const pausedChip = chipClasses('amber');

  return (
    <div className="relative flex justify-center min-w-0 max-w-full">
      {timer && (
        <div className={chip.box}>
          {/* Ponto que PULSA: cronômetro de tarefa ligado (o do dia em pausa também pulsa, em âmbar — Item 278.8-b) */}
          <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
            <span className={chip.ping} />
            <span className={chip.dot} />
          </span>

          <button
            type="button"
            onClick={() => onOpenTask(timer.task_id)}
            title={`Abrir a tarefa: ${timer.task_title}`}
            className="hidden md:flex flex-col min-w-0 text-left"
          >
            <span className={chip.title}>{timer.task_title}</span>
            {/* B2 (11/11/2026): o nome do projeto que não se lê vem da função do banco; sem ela, "Projeto indisponível" (antes
                a tarefa de projeto sem nome aparecia como "Escritório", o que engana) */}
            <span className={chip.sub}>{timer.project_name || (timer.project_id ? PROJECT_UNAVAILABLE : 'Escritório')}</span>
          </button>

          <span className={chip.time}>{formatClock(elapsed)}</span>

          <button
            type="button"
            onClick={onPauseTask}
            title="Pausar tarefa (o dia continua contando)"
            aria-label="Pausar tarefa"
            className={chip.pill}
          >
            <Pause size={14} fill="currentColor" />
            <span className="hidden lg:inline">Pausar tarefa</span>
          </button>
        </div>
      )}

      {!timer && pausedTask && (day.state === 'working' || day.state === 'paused') && (
        <HeaderPausedTaskChip
          task={pausedTask}
          busy={continuing}
          className={day.state === 'paused' ? 'hidden md:flex' : ''}
          onOpen={onOpenTask}
          onContinue={onContinueTask}
          onDismiss={onDismissTask}
        />
      )}

      {/* Dia em pausa: aviso só informativo, na pílula neutra com o ponto âmbar pulsando (Item 278.8-b). Retomar/Encerrar
          o dia ficam no botão do dia. No celular o texto vem aqui (o botão do dia fica compacto). */}
      {!timer && pausedSince && (
        <div className={`${pausedChip.box} md:hidden`} title="O dia e a tarefa estão pausados">
          <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
            <span className={pausedChip.ping} />
            <span className={pausedChip.dot} />
          </span>
          <span className={pausedChip.title}>Dia em pausa</span>
          <span className={`${pausedChip.time} mr-1.5`}>{format(pausedSince, 'HH:mm')}</span>
        </div>
      )}

      {resumeQuestion && !timer && (
        <ResumeTaskQuestion title={resumeQuestion.title} onAnswer={onAnswerResume} />
      )}

      {choice && (
        <PauseStatusChoice
          variant="popover"
          title={choice.title}
          minutes={choice.minutes}
          status={choice.status}
          onKeep={onKeepStatus}
          onDone={onMarkDone}
          onBlocked={onMarkBlocked}
          dayEnded={!!choice.endedShiftId}
          onUndoEndDay={onUndoEndDay}
        />
      )}

      {/* Item 278.8: motivo do travamento antes de gravar (a janela única, 272.7) — no body, acima do Header */}
      {blockedAsk && createPortal(
        <BlockedReasonPrompt taskTitle={blockedAsk.title} onCancel={onCancelBlocked} onConfirm={onConfirmBlocked} />,
        document.body
      )}

      {/* Portal pro final do document.body (mesmo padrão do NotificationBell: o Header tem o próprio contexto de
          empilhamento). Montado só quando há uma tarefa aberta — sem instância ociosa do modal. */}
      {taskToOpen && createPortal(
        <TaskDetailsModal
          isOpen
          onClose={onCloseTask}
          task={taskToOpen}
          hideDelete={!!taskToOpen.project_id}
          // Item 275.4: devolvem o resultado — recusa → a janela avisa e continua aberta
          onUpdate={(id, updates) => projectTaskService.updateTask(id, updates)}
          onDelete={async (id) => { const r = await projectTaskService.deleteTask(id); if (r.success) onCloseTask(); return r; }}
          onSave={onCloseTask}
        />,
        document.body
      )}
    </div>
  );
};

export default HeaderTimer;
