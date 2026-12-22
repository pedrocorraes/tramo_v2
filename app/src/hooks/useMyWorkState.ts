import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { timeLogService, OpenTimer, HeaderPausedTask } from '../services/timeLogService.ts';
import { workShiftService, DayStatus } from '../services/workShiftService.ts';
import { userPreferencesService } from '../services/userPreferencesService.ts';
import { ReadFailedError, isReadFailure } from '../services/readFailure.ts';
import { DAY_STATE_EVENT } from '../utils/dayStateEvents.ts';
import { useLiveRefresh } from './useLiveRefresh.ts';

const EMPTY_DAY: DayStatus = { state: 'none', shift: null, workedBeforeMs: 0, lastEndedAt: null };

// Item 284.1 — depois de uma leitura que falhou, tenta de novo nestes intervalos (depois disso, a recarga de 60 s e a
// volta da internet continuam valendo)
const RETRY_DELAYS_MS = [5_000, 15_000, 30_000];

// Item 234/B — estado do dia e do cronômetro de tarefa da PRÓPRIA pessoa, para o Header (chip do cronômetro,
// "Dia em pausa") e o widget do dia. Item 278.8: mais a tarefa pausada que fica no cabeçalho enquanto o dia está ligado
// (a última cronometrada no dia, Em andamento ou Em revisão, não arquivada, sem o ✕). Atualiza ao abrir, a cada evento
// tramo:day-state-changed (play, pausa, dia) e pela atualização automática do 278.1 (ao voltar para a aba ou para a
// janela, a cada 60 s só com a aba visível e — Item 284.1 — quando a internet volta).
// Item 284.1: uma leitura que FALHA não muda nada na tela (antes o cartão sumia e o botão do dia virava "Iniciar Dia");
// tenta de novo em 5 s, 15 s e 30 s.
export const useMyWorkState = (enabled: boolean) => {
  const { user } = useAuth();
  const userId = user?.id;
  const officeId = user?.office_id;
  const [timer, setTimer] = useState<OpenTimer | null>(null);
  const [day, setDay] = useState<DayStatus>(EMPTY_DAY);
  const [pausedTask, setPausedTask] = useState<HeaderPausedTask | null>(null);
  // descarta a resposta de uma leitura que começou antes de outra (ou antes de um ✕)
  const seqRef = useRef(0);
  const retryTimerRef = useRef<number | null>(null);
  const retryCountRef = useRef(0);
  const refreshRef = useRef<() => Promise<void>>(async () => {});

  const clearRetry = () => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  };

  const refresh = useCallback(async () => {
    const seq = ++seqRef.current;
    clearRetry();
    try {
      const [timers, status] = await Promise.all([
        timeLogService.getMyOpenTimers(),
        workShiftService.getDayStatus()
      ]);
      // Com o índice por pessoa só existe 1; se houver mais (legado), mostra o mais recente
      const current = timers.length > 0 ? timers[timers.length - 1] : null;

      let paused: HeaderPausedTask | null = null;
      // (c) dia encerrado ou não iniciado: nada no cabeçalho
      if (!current && (status.state === 'working' || status.state === 'paused')) {
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        const since = status.lastEndedAt && new Date(status.lastEndedAt) > startOfToday ? status.lastEndedAt : startOfToday.toISOString();
        const prefs = userId && officeId ? await userPreferencesService.getDailyPreferences(userId, officeId) : null;
        // sem as preferências não dá para saber se a pessoa tirou a tarefa do cabeçalho (✕)
        if (prefs && !prefs.success) throw new ReadFailedError('preferências do dia', prefs.error);
        paused = await timeLogService.getMyHeaderPausedTask(since, prefs?.data?.headerTaskDismissedLogId);
      }

      if (seq !== seqRef.current) return;
      retryCountRef.current = 0;
      setTimer(current);
      setDay(status);
      setPausedTask(paused);
    } catch (err) {
      if (seq !== seqRef.current) return;
      // a tela continua com o último estado conhecido; nova tentativa em seguida
      if (isReadFailure(err)) console.warn('⚠️ useMyWorkState: leitura falhou, mantendo o estado anterior —', err.what);
      else console.error('❌ useMyWorkState:', err);
      if (retryCountRef.current < RETRY_DELAYS_MS.length) {
        const delay = RETRY_DELAYS_MS[retryCountRef.current];
        retryCountRef.current += 1;
        retryTimerRef.current = window.setTimeout(() => {
          retryTimerRef.current = null;
          // com a aba escondida não lê: a volta para a aba relê sozinha
          if (document.visibilityState === 'visible') void refreshRef.current();
        }, delay);
      }
    }
  }, [userId, officeId]);
  refreshRef.current = refresh;

  // ✕ — tira a tarefa do cabeçalho agora e guarda nas preferências da pessoa (vale em todos os aparelhos)
  const dismissPausedTask = useCallback(async (logId: string) => {
    seqRef.current++;
    setPausedTask(prev => (prev && prev.logId === logId ? null : prev));
    if (!userId || !officeId) return;
    const res = await userPreferencesService.updateDailyPreferences(userId, officeId, { headerTaskDismissedLogId: logId });
    if (!res.success) console.error('❌ Não foi possível guardar o ✕ da tarefa do cabeçalho:', res.error);
  }, [userId, officeId]);

  useEffect(() => {
    if (!enabled) return;
    refresh();
    window.addEventListener(DAY_STATE_EVENT, refresh);
    return () => window.removeEventListener(DAY_STATE_EVENT, refresh);
  }, [enabled, refresh]);

  useEffect(() => () => clearRetry(), []);

  // Item 278.8: a mesma atualização automática das outras telas (278.1)
  useLiveRefresh(['tasks', 'time_logs', 'work_shifts'], refresh, { enabled });

  return { timer, day, pausedTask, refresh, dismissPausedTask };
};
