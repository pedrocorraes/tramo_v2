import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { timeLogService, OpenTimer } from '../services/timeLogService.ts';
import { workShiftService, WorkShift } from '../services/workShiftService.ts';
import { userPreferencesService } from '../services/userPreferencesService.ts';
import { officeSettingsService } from '../services/officeSettingsService.ts';
import { teamService } from '../services/teamService.ts';
import { REVIEW_LONG_TIMER_EVENT, requestPauseChoice } from '../utils/dayStateEvents.ts';
import { ReadFailedError } from '../services/readFailure.ts';
import {
  DEFAULT_EXIT_WARNING_INTERVAL_MIN, endOfBusinessDay, isLongTimer, isSameLocalDay, localDateKey, suggestedStaleMinutes
} from '../utils/dayGuard.ts';

export type DayGuardModal =
  | { kind: 'stale-timer'; timer: OpenTimer; elapsedMin: number; suggestedMin: number }
  | { kind: 'stale-shift'; shift: WorkShift; suggestedEnd: Date }
  | { kind: 'greeting' }
  | { kind: 'exit'; timers: OpenTimer[]; shift: WorkShift | null };

// Prevenção de cronômetro/dia esquecidos — 3 camadas: (1) cronômetro/turno esquecido ao abrir,
// (2) "Bom dia" na 1ª abertura do dia, (3) aviso ao sair (exit intent).
// Item 284.1: as leituras avisam quando falham (ReadFailedError) — com a leitura falhando nenhuma janela é aberta.
export const useDayGuard = () => {
  const { user, isLoading } = useAuth();
  const userId = user?.id;
  const officeId = user?.office_id;
  const enabled = !!user && !isLoading && !user.is_guest && user.role !== 'client';

  const [modal, setModal] = useState<DayGuardModal | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const modalRef = useRef<DayGuardModal | null>(null);
  const evaluatingRef = useRef(false);
  const greetedOnRef = useRef<string | null | undefined>(undefined); // undefined = ainda não lido
  // Aviso de saída configurado pelo owner/admin/manager para esta pessoa (padrão: ligado, 30 min)
  const exitSettingsRef = useRef({ enabled: true, intervalMin: DEFAULT_EXIT_WARNING_INTERVAL_MIN });
  modalRef.current = modal;

  const fetchState = useCallback(async () => {
    const [timers, day] = await Promise.all([
      timeLogService.getMyOpenTimers(),
      workShiftService.getDayStatus()
    ]);
    // Pausa (intervalo) NÃO é turno aberto: sem aviso de saída, sem "dia esquecido"
    const shift = day.state === 'working' ? day.shift : null;
    return { timers, shift, day };
  }, []);

  const markGreeted = useCallback(async () => {
    if (!userId || !officeId) return;
    const today = localDateKey(new Date());
    if (greetedOnRef.current === today) return;
    // Item 283.4: ao abrir o app com o dia já iniciado, lê antes — se já está registrado hoje, não regrava
    if (greetedOnRef.current === undefined) {
      const prefs = await userPreferencesService.getDailyPreferences(userId, officeId);
      if (!prefs.success) return; // Item 284.1: sem conseguir ler, não regrava (fica para a próxima)
      greetedOnRef.current = prefs?.data?.lastGreetingDate ?? null;
      if (greetedOnRef.current === today) return;
    }
    greetedOnRef.current = today;
    await userPreferencesService.updateDailyPreferences(userId, officeId, { lastGreetingDate: today });
  }, [userId, officeId]);

  // Camadas 1 e 2 — ao abrir o app e ao voltar o foco da aba
  const evaluate = useCallback(async () => {
    if (!enabled || !userId || modalRef.current || evaluatingRef.current) return;
    evaluatingRef.current = true;
    try {
      const { timers, shift, day } = await fetchState();
      const now = new Date();
      const endHour = officeId ? (await officeSettingsService.getBusinessHours(officeId)).end_hour : 20;

      // 1a) cronômetro esquecido: ligado em dia anterior, ou há mais de 8h (limite único em utils/dayGuard.ts)
      for (const timer of timers) {
        if (isLongTimer(timer.start_time, now)) {
          // sugestão = até o fim do expediente do dia em que foi ligado (mesmo critério do auto-stop, Item 228)
          const { elapsedMin, suggestedMin } = suggestedStaleMinutes(timer.start_time, now, endHour);
          setModal({ kind: 'stale-timer', timer, elapsedMin, suggestedMin });
          return;
        }
      }

      // 1b) dia (turno) aberto de um dia para o outro
      if (shift && !isSameLocalDay(new Date(shift.started_at), now)) {
        const started = new Date(shift.started_at);
        const minEnd = new Date(started.getTime() + 60000);
        let suggestedEnd = endOfBusinessDay(started, endHour);
        if (suggestedEnd < minEnd) suggestedEnd = minEnd;
        if (suggestedEnd > now) suggestedEnd = now;
        setModal({ kind: 'stale-shift', shift, suggestedEnd });
        return;
      }

      // 2) Bom dia — só sem turno aberto, fora de pausa (intervalo) e se ainda não foi resolvido hoje
      if (shift || day.state === 'paused') { void markGreeted(); return; } // dia iniciado por outro caminho (widget) ou em pausa
      if (greetedOnRef.current === undefined) {
        const prefs = officeId ? await userPreferencesService.getDailyPreferences(userId, officeId) : null;
        // Item 284.1: leitura que falhou não decide nada (antes podia abrir o "Bom dia" de novo)
        if (prefs && !prefs.success) throw new ReadFailedError('preferências do dia', prefs.error);
        greetedOnRef.current = prefs?.data?.lastGreetingDate ?? null;
      }
      if (greetedOnRef.current !== localDateKey(now) && !modalRef.current) {
        setModal({ kind: 'greeting' });
      }
    } catch (err) {
      console.error('❌ DayGuard (abertura):', err);
    } finally {
      evaluatingRef.current = false;
    }
  }, [enabled, userId, officeId, fetchState, markGreeted]);

  useEffect(() => {
    if (!enabled) return;
    evaluate();
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      // Modal de saída aberto e a página voltou a ficar visível: a pessoa só trocou de aba
      // (equivale a "Continuar"). Vale só para o modal de saída.
      if (modalRef.current?.kind === 'exit') {
        setError(null);
        modalRef.current = null;
        setModal(null);
      }
      evaluate();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [enabled, evaluate]);

  // Item 234 — pedido de ajuste de cronômetro longo (Play no modal da tarefa ou Pausar no Header)
  useEffect(() => {
    if (!enabled) return;
    const onReview = async (e: Event) => {
      const timer = (e as CustomEvent<OpenTimer>).detail;
      if (!timer || modalRef.current) return;
      try {
        const endHour = officeId ? (await officeSettingsService.getBusinessHours(officeId)).end_hour : 20;
        const { elapsedMin, suggestedMin } = suggestedStaleMinutes(timer.start_time, new Date(), endHour);
        setError(null);
        setModal({ kind: 'stale-timer', timer, elapsedMin, suggestedMin });
      } catch (err) {
        console.error('❌ DayGuard (ajuste de cronômetro longo):', err);
      }
    };
    window.addEventListener(REVIEW_LONG_TIMER_EVENT, onReview);
    return () => window.removeEventListener(REVIEW_LONG_TIMER_EVENT, onReview);
  }, [enabled, officeId]);

  // Lê a configuração do aviso de saída ao montar e ao voltar o foco da aba
  useEffect(() => {
    if (!enabled) return;
    const load = () => { teamService.getMyExitWarningSettings().then(s => { exitSettingsRef.current = s; }); };
    load();
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [enabled]);

  // Camada 3 — exit intent (mouse sai pela parte de cima da janela), no intervalo configurado (padrão 30 min)
  useEffect(() => {
    if (!enabled || !userId) return;
    const storageKey = `tramo:exit-warned-at:${userId}`;
    const root = document.documentElement;

    const onLeave = async (e: MouseEvent) => {
      if (e.clientY > 0 || e.relatedTarget) return;
      if (modalRef.current) return;
      if (!exitSettingsRef.current.enabled) return; // desligado para esta pessoa (o esquecido ao abrir continua)
      let last = 0;
      try { last = Number(localStorage.getItem(storageKey) || 0); } catch { /* storage bloqueado */ }
      if (Date.now() - last < exitSettingsRef.current.intervalMin * 60 * 1000) return;

      try {
        const { timers, shift } = await fetchState(); // servidor: cobre timer iniciado em outra aba/dispositivo
        if (timers.length === 0 && !shift) return;
        if (modalRef.current) return;
        try { localStorage.setItem(storageKey, String(Date.now())); } catch { /* ignore */ }
        setError(null);
        setModal({ kind: 'exit', timers, shift });
      } catch (err) {
        console.error('❌ DayGuard (saída):', err);
      }
    };

    root.addEventListener('mouseleave', onLeave);
    return () => root.removeEventListener('mouseleave', onLeave);
  }, [enabled, userId, fetchState]);

  const run = useCallback(async (fn: () => Promise<void>, reevaluate = false) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      modalRef.current = null;
      setModal(null);
      if (reevaluate) await evaluate();
    } catch (err: any) {
      console.error('❌ DayGuard:', err);
      setError(err?.message || 'Não foi possível concluir. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }, [evaluate]);

  const actions = {
    stopStaleTimer: (timer: OpenTimer, minutes: number) =>
      run(() => timeLogService.stopTimer(timer.id, minutes).then(() => undefined), true),
    deleteStaleTimer: (timer: OpenTimer) =>
      run(() => timeLogService.deleteLog(timer.id), true),
    closeStaleShift: (shift: WorkShift, endedAt: Date) =>
      run(() => workShiftService.clockOut(shift.id, endedAt), true),
    startDay: () =>
      run(async () => { await workShiftService.clockIn(); await markGreeted(); }),
    dismissGreeting: () =>
      run(() => markGreeted()),
    // "Pausar tarefa": o dia continua contando. Pausa automática → nunca pergunta o status.
    pauseTaskOnly: (timers: OpenTimer[]) =>
      run(async () => { for (const t of timers) await timeLogService.stopTimer(t.id); }),
    // "Pausar o dia (intervalo)": pausa o dia E a tarefa (turno fechado como 'pause')
    pauseDay: (shift: WorkShift, timers: OpenTimer[]) =>
      run(async () => {
        for (const t of timers) await timeLogService.stopTimer(t.id);
        await workShiftService.pauseDay(shift.id);
      }),
    // "Encerrar o dia": a tarefa e o dia fecham no clique. Item 278.8 (f): com a tarefa rodando, logo depois a janela
    // de pausa do cabeçalho pergunta o status (fechar = continua como está) e traz o "Desfazer encerramento"; sem
    // tarefa rodando, o aviso "Dia encerrado." com "Desfazer"
    endDay: (shift: WorkShift, timers: OpenTimer[]) =>
      run(async () => {
        const stopped: { timer: OpenTimer; minutes: number }[] = [];
        for (const t of timers) {
          const result = await timeLogService.stopTimer(t.id);
          stopped.push({ timer: t, minutes: result.duration_minutes });
        }
        if (stopped.length === 0) {
          await workShiftService.endDayWithUndo(shift.id);
          return;
        }
        await workShiftService.clockOut(shift.id);
        const last = stopped[stopped.length - 1];
        requestPauseChoice({ taskId: last.timer.task_id, title: last.timer.task_title, status: last.timer.task_status, minutes: last.minutes, endedShiftId: shift.id });
      }),
    // "Decidir depois" / "Continuar": fecha sem fazer nada (o esquecido reaparece no próximo foco)
    close: () => { setError(null); setModal(null); }
  };

  return { modal, busy, error, actions };
};

export type DayGuardActions = ReturnType<typeof useDayGuard>['actions'];
