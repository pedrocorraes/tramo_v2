import React, { useEffect, useState } from 'react';
import { ChevronDown, Pause, Play, Square } from 'lucide-react';
import { format } from 'date-fns';
import { workShiftService, DayStatus } from '../../services/workShiftService.ts';
import { timeLogService } from '../../services/timeLogService.ts';
import { formatClock, formatTimerMinutes } from '../../utils/dayGuard.ts';
import { requestPauseChoice, showTimerNotice } from '../../utils/dayStateEvents.ts';
import { chipClasses } from './headerChipStyles.ts';
import { isReadFailure } from '../../services/readFailure.ts';
import { systemDialogs } from '../../utils/systemDialogs.ts';
import { useHoverDismiss } from '../../hooks/useHoverDismiss.ts';

// Item de menu com título + linha explicando o efeito (textos explícitos: sempre dizer O QUE é pausado)
const MenuItem: React.FC<{ title: string; hint: string; icon: React.ReactNode; disabled: boolean; onClick: () => void }> = ({ title, hint, icon, disabled, onClick }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className="w-full flex items-start gap-3 px-3 py-2.5 text-left rounded-lg hover:bg-gray-50 disabled:opacity-50 transition-colors"
  >
    <span className="mt-0.5 text-gray-500">{icon}</span>
    <span className="flex flex-col">
      <span className="text-sm font-bold text-gray-800">{title}</span>
      <span className="text-xs text-gray-500">{hint}</span>
    </span>
  </button>
);

interface WorkShiftWidgetProps {
  day: DayStatus;              // estado do dia vindo do Header (useMyWorkState)
  hasOpenTimer: boolean;       // há cronômetro de tarefa ligado (liga a opção "Pausar tarefa")
  onPauseTask: () => void;     // "Pausar tarefa" (mesmo fluxo do chip do Header, com escolha de status)
  onResumeDay: () => void;
  /** Item 295.1: há uma tarefa no centro do cabeçalho (cronômetro ou tarefa pausada) — os rótulos do dia só aparecem a
   *  partir de 1280 px e os textos dos botões a partir de 1536 px, para as duas cápsulas caberem sem se sobrepor */
  compact?: boolean;
}

// Item 234/F — botão do dia, no MESMO visual do chip do cronômetro da tarefa (headerChipStyles.ts): só o conteúdo
// muda (rótulo "Dia em andamento" + tempo; ponto FIXO — o pulsar é exclusivo do cronômetro de tarefa). Ações com
// nomes explícitos:
//   "Pausar tarefa"            → o dia continua contando
//   "Pausar o dia (intervalo)" → pausa o dia e a tarefa (turno fechado como 'pause')
//   "Encerrar o dia"           → encerra o expediente e pausa a tarefa no mesmo clique (turno fechado como 'end'); com a
//                                tarefa rodando, logo depois abre a janela de pausa com o status e o "Desfazer
//                                encerramento" (Item 278.8 f); sem tarefa rodando, o aviso "Dia encerrado." com "Desfazer"
// Sem confirm nativo: a escolha no menu já é a confirmação. Em pausa: "Retomar o dia" (abre novo turno; o cronômetro NÃO volta sozinho) e "Encerrar o dia"
// (troca o motivo do último turno para 'end', sem abrir turno novo). Compacto no celular — único caminho de
// pausar/encerrar o dia lá.
const WorkShiftWidget: React.FC<WorkShiftWidgetProps> = ({ day, hasOpenTimer, onPauseTask, onResumeDay, compact = false }) => {
  // Item 295.1: com a tarefa no centro, rótulos e textos dos botões só nas telas largas (o tempo e os ícones ficam sempre)
  const labelsCls = compact ? 'hidden xl:flex' : 'hidden md:flex';
  const [menuOpen, setMenuOpen] = useState(false);
  // Item 297: "Opções do dia" fecha sozinho como o menu da foto (~400 ms depois de o mouse sair da cápsula e do menu;
  // Esc também; clique fora como antes; no celular nada muda)
  const menuHover = useHoverDismiss(menuOpen, () => setMenuOpen(false));
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const shiftId = day.shift?.id;

  // Contador do dia = turnos já fechados hoje + turno aberto (não zera depois de uma pausa)
  useEffect(() => {
    if (day.state !== 'working') return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [day.state, shiftId]);

  const elapsedSeconds = day.state === 'working' && day.shift
    ? (day.workedBeforeMs + (now - new Date(day.shift.started_at).getTime())) / 1000
    : 0;

  // O estado volta pelo evento tramo:day-state-changed (useMyWorkState) — nada de setState local do turno
  const run = async (fn: () => Promise<void>, errorMessage: string) => {
    setBusy(true);
    try {
      await fn();
    } catch (error) {
      console.error('❌ ' + errorMessage, error);
      // Item 284.1: sem conexão, a leitura dos cronômetros falha ANTES de mexer em qualquer coisa (antes o dia pausava
      // ou encerrava sem parar o cronômetro que estava rodando)
      void systemDialogs.alert(isReadFailure(error) ? `${errorMessage} ${error.message}` : errorMessage);
    } finally {
      setBusy(false);
    }
  };

  // Pausa os cronômetros de tarefa abertos (pausa automática, sem pergunta de status)
  const stopOpenTimers = async () => {
    const timers = await timeLogService.getMyOpenTimers();
    const stopped: { taskId: string; title: string; status?: string | null; minutes: number }[] = [];
    for (const t of timers) {
      const result = await timeLogService.stopTimer(t.id);
      stopped.push({ taskId: t.task_id, title: t.task_title, status: t.task_status, minutes: result.duration_minutes });
    }
    return stopped;
  };

  const handleStart = () => run(async () => { await workShiftService.clockIn(); }, 'Erro ao iniciar o dia.');

  const handlePauseTask = () => {
    setMenuOpen(false);
    onPauseTask();
  };

  const handlePauseDay = async () => {
    setMenuOpen(false);
    if (!day.shift) return;
    const currentShiftId = day.shift.id;
    await run(async () => {
      const stopped = await stopOpenTimers();
      await workShiftService.pauseDay(currentShiftId);
      showTimerNotice(
        'Dia pausado (intervalo).' +
        (stopped.length > 0 ? ` Tarefa "${stopped[0].title}" também pausada (${formatTimerMinutes(stopped[0].minutes)}).` : '')
      );
    }, 'Erro ao pausar o dia.');
  };

  // Sem confirm nativo: o clique no menu já é a confirmação. Item 278.8 (f): a tarefa e o dia fecham no clique; com a
  // tarefa rodando, a janela de pausa pergunta o status (fechar = continua como está) e traz o "Desfazer encerramento";
  // sem tarefa rodando (inclusive a já pausada), o aviso "Dia encerrado." com "Desfazer", como antes
  const handleEndDay = async () => {
    setMenuOpen(false);
    if (!day.shift) return;
    const currentShiftId = day.shift.id;
    await run(async () => {
      const stopped = await stopOpenTimers();
      if (stopped.length === 0) {
        await workShiftService.endDayWithUndo(currentShiftId);
        return;
      }
      await workShiftService.clockOut(currentShiftId);
      const last = stopped[stopped.length - 1]; // com o índice por pessoa só há 1; legado: o mais recente
      requestPauseChoice({ taskId: last.taskId, title: last.title, status: last.status, minutes: last.minutes, endedShiftId: currentShiftId });
    }, 'Erro ao encerrar o dia.');
  };

  // Encerrar a partir da PAUSA: só troca o motivo do último turno ('pause' → 'end'); Desfazer volta para a pausa
  const handleEndPausedDay = async () => {
    if (!day.shift) return;
    const currentShiftId = day.shift.id;
    await run(() => workShiftService.endPausedDayWithUndo(currentShiftId), 'Erro ao encerrar o dia.');
  };

  const handleResume = () => run(async () => { await onResumeDay(); }, 'Erro ao retomar o dia.');

  // ---- Sem dia iniciado (ou dia já encerrado hoje) ----
  if (day.state === 'none' || day.state === 'ended') {
    return (
      <button
        type="button"
        onClick={handleStart}
        disabled={busy}
        title="Iniciar o dia"
        className="flex items-center gap-2 h-11 bg-gray-800 hover:bg-gray-700 disabled:opacity-60 text-white px-3 md:px-4 rounded-full text-sm font-bold shadow-md transition-all active:scale-95"
      >
        <div className="w-2 h-2 rounded-full bg-green-400"></div>
        <span className="hidden md:inline">Iniciar Dia</span>
        <span className="md:hidden sr-only">Iniciar Dia</span>
      </button>
    );
  }

  // ---- Dia em pausa (intervalo): "Dia em pausa · desde HH:MM" — Item 278.8-b: a pílula neutra da tarefa pausada, com o
  // âmbar só no ponto (pulsando) e no texto; Retomar e Encerrar como botões neutros, iguais ao "Continuar" ----
  if (day.state === 'paused') {
    const amber = chipClasses('amber');
    const pausedSince = day.shift?.ended_at ? format(new Date(day.shift.ended_at), 'HH:mm') : '';
    return (
      <div className={amber.box} title={`Dia em pausa desde ${pausedSince}`}>
        {/* No celular o texto da pausa fica no centro do Header (HeaderTimer); aqui só os botões */}
        <span className="relative hidden md:flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
          <span className={amber.ping} />
          <span className={amber.dot} />
        </span>
        <span className={`${labelsCls} flex-col min-w-0 text-left`}>
          <span className={amber.title}>Dia em pausa</span>
          <span className={amber.sub}>desde {pausedSince}</span>
        </span>
        <button
          type="button"
          onClick={handleResume}
          disabled={busy}
          title="Retomar o dia"
          aria-label="Retomar o dia"
          className={amber.pill}
        >
          <Play size={14} fill="currentColor" />
          <span className={compact ? 'hidden 2xl:inline' : 'hidden md:inline'}>Retomar o dia</span>
        </button>
        <button
          type="button"
          onClick={handleEndPausedDay}
          disabled={busy}
          title="Encerrar o dia"
          aria-label="Encerrar o dia"
          className={amber.pill}
        >
          <Square size={12} fill="currentColor" />
          <span className={compact ? 'hidden 2xl:inline' : 'hidden lg:inline'}>Encerrar o dia</span>
        </button>
      </div>
    );
  }

  // ---- Dia em andamento: tom do tema (primary-*), ponto FIXO ----
  const chip = chipClasses('primary');
  const startedAt = day.shift ? format(new Date(day.shift.started_at), 'HH:mm') : '';
  return (
    <div className="relative">
      {/* aberto, a cápsula fica acima da camada que fecha o menu no clique fora (z-40) — senão ela a cobre e o menu
          fecharia com o mouse parado em cima (Item 297, igual ao botão da foto) */}
      <div className={`${chip.box} ${menuOpen ? 'relative z-50' : ''}`} title={`Dia em andamento desde ${startedAt}`} {...menuHover}>
        <span className={chip.dot} aria-hidden="true" />
        <span className={`${labelsCls} flex-col min-w-0 text-left`}>
          <span className={chip.title}>Dia em andamento</span>
          <span className={chip.sub}>desde {startedAt}</span>
        </span>
        <span className={`${chip.time} hidden sm:inline`}>{formatClock(elapsedSeconds)}</span>
        <button
          type="button"
          onClick={() => setMenuOpen(v => !v)}
          disabled={busy}
          title="Dia em andamento — pausar ou encerrar"
          aria-label="Dia em andamento — pausar ou encerrar"
          aria-expanded={menuOpen}
          className={chip.pill}
        >
          <ChevronDown size={14} className={`transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
          <span className={compact ? 'hidden 2xl:inline' : 'hidden lg:inline'}>Opções do dia</span>
        </button>
      </div>

      {menuOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
          <div className="absolute right-0 top-full mt-2 w-72 bg-white rounded-xl shadow-xl border border-gray-100 z-50 p-1" {...menuHover}>
            {hasOpenTimer && (
              <MenuItem
                title="Pausar tarefa"
                hint="O dia continua contando"
                icon={<Pause size={16} />}
                disabled={busy}
                onClick={handlePauseTask}
              />
            )}
            <MenuItem
              title="Pausar o dia (intervalo)"
              hint={hasOpenTimer ? 'Pausa o dia e a tarefa' : 'Pausa o dia'}
              icon={<Pause size={16} />}
              disabled={busy}
              onClick={handlePauseDay}
            />
            <MenuItem
              title="Encerrar o dia"
              hint={hasOpenTimer ? 'Encerra o expediente e pausa a tarefa' : 'Encerra o expediente'}
              icon={<Square size={14} fill="currentColor" />}
              disabled={busy}
              onClick={handleEndDay}
            />
          </div>
        </>
      )}
    </div>
  );
};

export default WorkShiftWidget;
