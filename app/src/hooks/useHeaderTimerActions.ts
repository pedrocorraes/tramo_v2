import { useCallback, useEffect, useRef, useState } from 'react';
import { timeLogService, OpenTimer, HeaderPausedTask } from '../services/timeLogService.ts';
import { dayResumeService } from '../services/dayResumeService.ts';
import { workShiftService } from '../services/workShiftService.ts';
import { projectTaskService, ProjectTask } from '../services/projectTaskService.ts';
import { isLongTimer } from '../utils/dayGuard.ts';
import { notifyDayStateChanged, requestLongTimerReview, showTimerNotice, TIMER_STARTED_EVENT, PAUSE_CHOICE_EVENT, PauseChoiceRequest } from '../utils/dayStateEvents.ts';
import { systemDialogs } from '../utils/systemDialogs.ts';

// Item 278.8: com `endedShiftId`, é a janela do fim do dia (o dia já foi encerrado; traz o "Desfazer encerramento")
export type PauseChoiceInfo = PauseChoiceRequest;

interface HeaderTimerActionsOptions {
  /** Item 278.8: a tarefa pausada que está no cabeçalho agora (a da pergunta ao retomar o dia) */
  pausedTask?: HeaderPausedTask | null;
  /** Item 278.8: o banco recusou o play da tarefa do cabeçalho (sem acesso) — ela sai do cabeçalho */
  onContinueRefused?: (task: HeaderPausedTask) => void;
}

// Item 234/B/C — ações do cronômetro no Header, compartilhadas pelo chip (HeaderTimer) e pelo menu do dia
// (WorkShiftWidget): "Pausar tarefa" com a escolha opcional de status, abrir a tarefa no modal e retomar o dia.
// Item 278.8: "Continuar" a tarefa pausada que ficou no cabeçalho.
export const useHeaderTimerActions = (timer: OpenTimer | null, options: HeaderTimerActionsOptions = {}) => {
  const [choice, setChoice] = useState<PauseChoiceInfo | null>(null);
  const [taskToOpen, setTaskToOpen] = useState<ProjectTask | null>(null);
  const [continuing, setContinuing] = useState(false);
  // Item 278.8: "Travada" pede o motivo antes de gravar — guarda a janela de pausa para voltar a ela se cancelar
  const [blockedAsk, setBlockedAsk] = useState<PauseChoiceInfo | null>(null);
  // Item 278.8 (b): "Voltar para a tarefa X?" depois de retomar o dia
  const [resumeQuestion, setResumeQuestion] = useState<HeaderPausedTask | null>(null);
  const { onContinueRefused } = options;
  const pausedTaskRef = useRef<HeaderPausedTask | null>(null);
  pausedTaskRef.current = options.pausedTask ?? null;

  // Um play em qualquer tarefa responde a pergunta (a pessoa já escolheu)
  useEffect(() => {
    const onTimerStarted = () => setResumeQuestion(null);
    window.addEventListener(TIMER_STARTED_EVENT, onTimerStarted);
    return () => window.removeEventListener(TIMER_STARTED_EVENT, onTimerStarted);
  }, []);

  // Item 278.8 (f) — "Encerrar o dia" com tarefa rodando (menu do dia ou "Antes de sair"): o dia e a tarefa já fecharam
  // no clique; aqui só abre a janela de pausa com o status (fechar = a tarefa continua como está)
  useEffect(() => {
    const onRequest = (e: Event) => {
      const detail = (e as CustomEvent<PauseChoiceRequest>).detail;
      if (detail?.taskId) setChoice(detail);
    };
    window.addEventListener(PAUSE_CHOICE_EVENT, onRequest);
    return () => window.removeEventListener(PAUSE_CHOICE_EVENT, onRequest);
  }, []);

  // "Pausar tarefa" (pausa MANUAL): para na hora e oferece a escolha de status (fechar = manter)
  const pauseTaskOnly = useCallback(async () => {
    if (!timer) return;
    // Cronômetro longo: ajuste pelo modal do DayGuard (fluxo de "esquecido" — sem pergunta de status)
    if (isLongTimer(timer.start_time)) {
      requestLongTimerReview(timer);
      return;
    }
    try {
      const stopped = await timeLogService.stopTimer(timer.id);
      setChoice({
        taskId: timer.task_id,
        title: timer.task_title,
        status: timer.task_status,
        minutes: stopped.duration_minutes
      });
    } catch (err: any) {
      console.error('❌ Erro ao pausar a tarefa:', err);
      void systemDialogs.alert('Erro ao pausar a tarefa: ' + (err?.message || err));
    }
  }, [timer]);

  const openTask = useCallback(async (taskId: string) => {
    const res = await projectTaskService.getTaskById(taskId);
    if (res.success && res.data) setTaskToOpen(res.data);
  }, []);

  const keepStatus = useCallback(() => setChoice(null), []);

  // Item 278.8 (f) — "Desfazer encerramento", dentro da janela do fim do dia: reabre o período; o cronômetro não volta
  // sozinho (a tarefa fica pausada no cabeçalho, com o "Continuar")
  const undoEndDay = useCallback(async () => {
    const shiftId = choice?.endedShiftId;
    setChoice(null);
    if (!shiftId) return;
    try {
      await workShiftService.reopenShift(shiftId);
      showTimerNotice('Dia reaberto. A tarefa ficou pausada no cabeçalho.');
    } catch (err: any) {
      console.error('❌ Erro ao desfazer o encerramento do dia:', err);
      showTimerNotice('Não foi possível desfazer: ' + (err?.message || 'tente novamente.'));
    }
  }, [choice]);

  const markDone = useCallback(async () => {
    if (!choice) return;
    const { taskId } = choice;
    setChoice(null);
    const res = await projectTaskService.updateTask(taskId, { status: 'done', task_status: 'done', completed: true });
    if (!res.success) void systemDialogs.alert('Erro ao concluir a tarefa: ' + (res as any).error);
    notifyDayStateChanged(); // Item 278.8: a tarefa concluída sai do cabeçalho na hora
  }, [choice]);

  // "Travada" — Item 278.8: pede o motivo ANTES de gravar, na janela única das outras telas (272.7). Cancelar não grava
  // nada e volta para a janela de pausa (que fechada = a tarefa continua como está); Travar grava status e motivo juntos.
  const markBlocked = useCallback(() => {
    if (!choice) return;
    setBlockedAsk(choice);
    setChoice(null);
  }, [choice]);

  const cancelBlocked = useCallback(() => {
    const previous = blockedAsk;
    setBlockedAsk(null);
    if (previous) setChoice(previous);
  }, [blockedAsk]);

  const confirmBlocked = useCallback(async (reason: string) => {
    const ask = blockedAsk;
    setBlockedAsk(null);
    if (!ask) return;
    const res = await projectTaskService.updateTask(ask.taskId, { status: 'blocked', task_status: 'blocked', blocked_reason: reason || null });
    if (!res.success) {
      void systemDialogs.alert('Erro ao travar a tarefa: ' + (res as any).error);
      return;
    }
    notifyDayStateChanged(); // Item 278.8: a tarefa travada sai do cabeçalho na hora
  }, [blockedAsk]);

  // Item 278.8: ao fechar a tarefa aberta pelo cabeçalho, o cabeçalho relê (o status pode ter mudado na janela)
  const closeTask = useCallback(() => { setTaskToOpen(null); notifyDayStateChanged(); }, []);

  // Item 278.8 (a) — "Continuar" a tarefa do cabeçalho (as conferências ficam no serviço)
  const continueTask = useCallback(async (task: HeaderPausedTask) => {
    setContinuing(true);
    try {
      const result = await dayResumeService.continueHeaderTask(task.taskId);
      if (result === 'refused') onContinueRefused?.(task);
    } finally {
      setContinuing(false);
    }
  }, [onContinueRefused]);

  // Item 278.8 (b) — retoma o dia e, se há tarefa pausada no cabeçalho (a última cronometrada no dia, Em andamento ou
  // Em revisão, sem o ✕ — inclusive a pausada à mão antes do intervalo), pergunta "Voltar para a tarefa X?"
  const resumeDay = useCallback(async () => {
    const task = pausedTaskRef.current;
    try {
      await workShiftService.resumeDay();
      if (task) setResumeQuestion(task);
    } catch (err) {
      console.error('❌ Erro ao retomar o dia:', err);
      void systemDialogs.alert('Erro ao retomar o dia.');
    }
  }, []);

  const answerResume = useCallback((yes: boolean) => {
    const task = resumeQuestion;
    setResumeQuestion(null);
    if (yes && task) void continueTask(task);
  }, [resumeQuestion, continueTask]);

  return { choice, taskToOpen, continuing, resumeQuestion, blockedAsk, pauseTaskOnly, openTask, keepStatus, undoEndDay, markDone, markBlocked, cancelBlocked, confirmBlocked, closeTask, resumeDay, continueTask, answerResume };
};
