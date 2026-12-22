import React, { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import type { DayGuardModal, DayGuardActions } from '../../hooks/useDayGuard.ts';
import type { OpenTimer } from '../../services/timeLogService.ts';
import { greetingFor, localDateKey } from '../../utils/dayGuard.ts';

const formatMinutes = (mins: number) => `${Math.floor(mins / 60)}h ${mins % 60}m`;

// Esc enquanto o modal está aberto = ação "neutra" de cada modal (onEscape). Listener em captura,
// registrado só enquanto o modal existe (removido ao fechar) e que consome o Esc — assim um modal
// do app por baixo (ex.: TaskDetailsModal) não fecha junto. Não afeta nenhum outro modal do app.
const ModalShell: React.FC<{ title: string; onEscape: () => void; children: React.ReactNode }> = ({ title, onEscape, children }) => {
  const escapeRef = useRef(onEscape);
  escapeRef.current = onEscape;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      escapeRef.current();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 space-y-4">
        <h2 className="text-base font-bold text-gray-900">{title}</h2>
        {children}
      </div>
    </div>
  );
};

const ErrorLine: React.FC<{ error: string | null }> = ({ error }) =>
  error ? <p className="text-xs text-red-600 font-medium">{error}</p> : null;

const btnPrimary = 'px-4 py-2 text-sm font-bold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50';
const btnSecondary = 'px-4 py-2 text-sm font-medium border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 disabled:opacity-50';
const btnDanger = 'px-4 py-2 text-sm font-medium border border-red-200 text-red-600 rounded-lg hover:bg-red-50 disabled:opacity-50';

// ---- Cronômetro esquecido ---- (Esc: "Voltar" na confirmação de apagar; senão "Decidir depois")
// Item 284.5: pergunta a HORA em que a pessoa parou (antes: "Quanto tempo você trabalhou de fato?", em horas e minutos).
// Sugestão = o fim do expediente do dia em que o cronômetro foi ligado (office_business_hours), ou agora, se for antes;
// a resposta vira o fim do registro (stopTimer com a duração até essa hora). Nada muda no banco.
const StaleTimerModal: React.FC<{
  timer: OpenTimer; elapsedMin: number; suggestedMin: number; busy: boolean; error: string | null;
  onStop: (timer: OpenTimer, minutes: number) => void;
  onDelete: (timer: OpenTimer) => void;
  onLater: () => void;
}> = ({ timer, suggestedMin, busy, error, onStop, onDelete, onLater }) => {
  const started = new Date(timer.start_time);
  const suggestedEnd = new Date(started.getTime() + suggestedMin * 60000);
  const [day, setDay] = useState(localDateKey(suggestedEnd));
  const [time, setTime] = useState(format(suggestedEnd, 'HH:mm'));
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const stoppedAt = new Date(`${day}T${time || '00:00'}:00`);
  const minutes = Math.round((stoppedAt.getTime() - started.getTime()) / 60000);
  const valid = !isNaN(stoppedAt.getTime()) && minutes >= 1 && stoppedAt.getTime() <= Date.now();

  const submit = () => {
    if (!valid) {
      setLocalError(`Informe uma hora depois de ${format(started, "dd/MM 'às' HH:mm")} e que já tenha passado.`);
      return;
    }
    setLocalError(null);
    onStop(timer, minutes);
  };

  const handleEscape = () => {
    if (busy) return;
    if (confirmingDelete) setConfirmingDelete(false);
    else onLater();
  };

  return (
    <ModalShell title="Cronômetro esquecido" onEscape={handleEscape}>
      <p className="text-sm text-gray-700">
        Seu cronômetro de <strong>"{timer.task_title}"</strong> ficou ligado desde{' '}
        <strong>{format(started, "dd/MM 'às' HH:mm", { locale: ptBR })}</strong>. Que horas você parou?
      </p>
      {confirmingDelete ? (
        <div className="space-y-3">
          {/* Item 299 (D1, resposta 2): diz a duração e de quem antes de apagar */}
          <p className="text-sm font-medium text-red-700">
            Apagar o seu cronômetro de "{timer.task_title}" — {formatMinutes(Math.max(0, Math.round((Date.now() - started.getTime()) / 60000)))} desde {format(started, "dd/MM 'às' HH:mm", { locale: ptBR })}? Esse tempo será perdido e não dá para desfazer.
          </p>
          <ErrorLine error={error} />
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => onDelete(timer)} className={btnDanger}>Sim, apagar</button>
            <button type="button" disabled={busy} onClick={() => setConfirmingDelete(false)} className={btnSecondary}>Voltar</button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm text-gray-700">
            <input
              type="date"
              aria-label="Dia em que parou"
              value={day}
              min={localDateKey(started)}
              max={localDateKey(new Date())}
              onChange={(e) => setDay(e.target.value)}
              className="px-2 py-1.5 border border-gray-200 rounded-lg"
            />
            <span>às</span>
            <input
              type="time"
              aria-label="Hora em que parou"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-28 px-2 py-1.5 border border-gray-200 rounded-lg"
            />
          </div>
          <p className="text-xs text-gray-500">
            {valid ? <>Fica registrado: <strong>{formatMinutes(minutes)}</strong> de trabalho nesta tarefa.</> : 'A hora precisa ser depois do início e já ter passado.'}
          </p>
          <ErrorLine error={localError || error} />
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={submit} className={btnPrimary}>{busy ? 'Salvando...' : 'Salvar e parar'}</button>
            <button type="button" disabled={busy} onClick={() => setConfirmingDelete(true)} className={btnDanger}>Apagar tempo</button>
            <button type="button" disabled={busy} onClick={onLater} className="px-2 py-2 text-xs text-gray-400 hover:text-gray-600">Decidir depois</button>
          </div>
        </>
      )}
    </ModalShell>
  );
};

// ---- Dia (turno) esquecido ---- (Esc: "Decidir depois")
const StaleShiftModal: React.FC<{
  startedAt: string; suggestedEnd: Date; busy: boolean; error: string | null;
  onClose: (endedAt: Date) => void;
  onLater: () => void;
}> = ({ startedAt, suggestedEnd, busy, error, onClose, onLater }) => {
  const [time, setTime] = useState(format(suggestedEnd, 'HH:mm'));
  const [localError, setLocalError] = useState<string | null>(null);
  const started = new Date(startedAt);

  const submit = () => {
    // encerra no dia em que o turno foi iniciado
    const endedAt = new Date(`${localDateKey(started)}T${time}:00`);
    if (isNaN(endedAt.getTime()) || endedAt.getTime() <= started.getTime() || endedAt.getTime() > Date.now()) {
      setLocalError('Informe um horário depois do início do dia e que já tenha passado.');
      return;
    }
    setLocalError(null);
    onClose(endedAt);
  };

  return (
    <ModalShell title="Seu dia ficou aberto" onEscape={() => { if (!busy) onLater(); }}>
      <p className="text-sm text-gray-700">
        Seu dia de <strong>{format(started, 'dd/MM', { locale: ptBR })}</strong> foi iniciado às{' '}
        <strong>{format(started, 'HH:mm')}</strong> e não foi encerrado. A que horas você encerrou?
      </p>
      <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="px-2 py-1.5 border border-gray-200 rounded-lg text-sm" />
      <ErrorLine error={localError || error} />
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={submit} className={btnPrimary}>{busy ? 'Salvando...' : 'Encerrar esse dia'}</button>
        <button type="button" disabled={busy} onClick={onLater} className="px-2 py-2 text-xs text-gray-400 hover:text-gray-600">Decidir depois</button>
      </div>
    </ModalShell>
  );
};

// ---- Bom dia ---- (Esc: "Agora não", marca como resolvido hoje)
const GreetingModal: React.FC<{
  name: string; busy: boolean; error: string | null; onStart: () => void; onDismiss: () => void;
}> = ({ name, busy, error, onStart, onDismiss }) => (
  <ModalShell title={`${greetingFor(new Date())}, ${name}!`} onEscape={() => { if (!busy) onDismiss(); }}>
    <p className="text-sm text-gray-700">Vamos iniciar o dia?</p>
    <ErrorLine error={error} />
    <div className="flex gap-2">
      <button type="button" disabled={busy} onClick={onStart} className={btnPrimary}>{busy ? 'Iniciando...' : 'Iniciar Dia'}</button>
      <button type="button" disabled={busy} onClick={onDismiss} className={btnSecondary}>Agora não</button>
    </div>
  </ModalShell>
);

// ---- Aviso ao sair ---- (Esc = "Continuar como está")
// Três ações com nomes explícitos (Item 234): "Pausar tarefa" (o dia continua), "Pausar o dia (intervalo)"
// (pausa o dia e a tarefa) e "Encerrar o dia" (encerra o expediente e SEMPRE pausa a tarefa, sem pergunta).
const ExitOption: React.FC<{ title: string; hint: string; primary?: boolean; disabled: boolean; onClick: () => void }> = ({ title, hint, primary, disabled, onClick }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`w-full text-left px-4 py-2.5 rounded-lg border disabled:opacity-50 ${primary ? 'bg-primary-600 border-primary-600 text-white hover:bg-primary-700' : 'bg-white border-gray-200 text-gray-800 hover:bg-gray-50'}`}
  >
    <span className="block text-sm font-bold">{title}</span>
    <span className={`block text-xs ${primary ? 'text-white/80' : 'text-gray-500'}`}>{hint}</span>
  </button>
);

const ExitModal: React.FC<{
  timers: OpenTimer[]; hasShift: boolean; busy: boolean; error: string | null;
  onPauseTask: () => void;
  onPauseDay: () => void;
  onEndDay: () => void;
  onContinue: () => void;
}> = ({ timers, hasShift, busy, error, onPauseTask, onPauseDay, onEndDay, onContinue }) => {
  const taskText = timers.length === 1
    ? `a tarefa "${timers[0].task_title}"`
    : `${timers.length} tarefas`;
  const hasTask = timers.length > 0;

  return (
    <ModalShell title="Antes de sair" onEscape={() => { if (!busy) onContinue(); }}>
      <p className="text-sm text-gray-700">
        {hasTask && <>Você está com {taskText} em andamento (cronômetro ligado).</>}
        {hasTask && hasShift && ' '}
        {hasShift && 'Seu dia está em andamento e continua contando.'}
      </p>
      <ErrorLine error={error} />
      <div className="space-y-2">
        {hasTask && (
          <ExitOption primary title="Pausar tarefa" hint="O dia continua contando" disabled={busy} onClick={onPauseTask} />
        )}
        {hasShift && (
          <ExitOption title="Pausar o dia (intervalo)" hint={hasTask ? 'Pausa o dia e a tarefa' : 'Pausa o dia'} disabled={busy} onClick={onPauseDay} />
        )}
        {hasShift && (
          <ExitOption title="Encerrar o dia" hint={hasTask ? 'Encerra o expediente e pausa a tarefa' : 'Encerra o expediente'} disabled={busy} onClick={onEndDay} />
        )}
        <button type="button" disabled={busy} onClick={onContinue} className={`${btnSecondary} w-full`}>Continuar como está</button>
      </div>
    </ModalShell>
  );
};

// ---- Entrada ----
const DayGuardModals: React.FC<{
  modal: DayGuardModal | null; busy: boolean; error: string | null; actions: DayGuardActions; userName: string;
}> = ({ modal, busy, error, actions, userName }) => {
  if (!modal) return null;
  const firstName = (userName || '').split(' ')[0] || 'tudo bem';

  switch (modal.kind) {
    case 'stale-timer':
      return <StaleTimerModal key={modal.timer.id} timer={modal.timer} elapsedMin={modal.elapsedMin} suggestedMin={modal.suggestedMin}
        busy={busy} error={error} onStop={actions.stopStaleTimer} onDelete={actions.deleteStaleTimer} onLater={actions.close} />;
    case 'stale-shift':
      return <StaleShiftModal key={modal.shift.id} startedAt={modal.shift.started_at} suggestedEnd={modal.suggestedEnd}
        busy={busy} error={error} onClose={(d) => actions.closeStaleShift(modal.shift, d)} onLater={actions.close} />;
    case 'greeting':
      return <GreetingModal name={firstName} busy={busy} error={error} onStart={actions.startDay} onDismiss={actions.dismissGreeting} />;
    case 'exit':
      return <ExitModal timers={modal.timers} hasShift={!!modal.shift} busy={busy} error={error}
        onPauseTask={() => actions.pauseTaskOnly(modal.timers)}
        onPauseDay={() => modal.shift && actions.pauseDay(modal.shift, modal.timers)}
        onEndDay={() => modal.shift && actions.endDay(modal.shift, modal.timers)}
        onContinue={actions.close} />;
    default:
      return null;
  }
};

export default DayGuardModals;
