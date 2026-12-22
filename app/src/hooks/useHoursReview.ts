import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { hoursReviewService, HoursReviewPerson, HoursReviewTaskInfo } from '../services/hoursReviewService.ts';
import { userPreferencesService } from '../services/userPreferencesService.ts';
import { findHoursToReview, HoursReviewItem } from '../utils/hoursReview.ts';
import { HOURS_REVIEW } from '../config/hoursReview.ts';

// Item 285 — "Horas a conferir": carrega os registros do período, aplica os critérios (utils/hoursReview.ts) e cuida do
// "Está certo" (user_preferences.preferences.hoursReview.dismissed — vale só para quem marcou).
// personId: uma pessoa (Meu Painel, desempenho); null: o escritório inteiro (Visão da Equipe — só owner/admin/manager).

interface Options {
  personId: string | null;
  periodDays: number;
  enabled?: boolean;
}

export const useHoursReview = ({ personId, periodDays, enabled = true }: Options) => {
  const { user, isLoading: authLoading } = useAuth();
  const userId = user?.id;
  const officeId = user?.office_id;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [all, setAll] = useState<HoursReviewItem[]>([]);
  const [people, setPeople] = useState<Map<string, HoursReviewPerson>>(new Map());
  const [tasks, setTasks] = useState<Map<string, HoursReviewTaskInfo>>(new Map());
  const [dismissed, setDismissed] = useState<string[]>([]);
  const dismissedRef = useRef<string[]>([]);
  const seqRef = useRef(0);
  // Item 285 (ajuste C): de qual pessoa/período é o resultado guardado — quem usa o resultado ao trocar de aba (o
  // Dashboard) não mostra os números da aba anterior enquanto a leitura nova não chega
  const currentKey = `${personId ?? 'equipe'}:${periodDays}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!enabled || authLoading || !userId || !officeId) return;
    const seq = ++seqRef.current;
    setLoading(true);
    setError(null);
    const since = new Date(Date.now() - periodDays * 86_400_000).toISOString();
    const [logsRes, prefsRes] = await Promise.all([
      hoursReviewService.getLogs(officeId, since, personId),
      userPreferencesService.getHoursReviewPreferences(userId, officeId),
    ]);
    if (seq !== seqRef.current) return;
    if (!logsRes.success) {
      setError('os registros de horas');
      setLoading(false);
      return;
    }
    const ids = new Set(logsRes.data.map((l) => l.user_id).filter(Boolean) as string[]);
    if (personId) ids.add(personId);
    const peopleRes = await hoursReviewService.getPeople(officeId, Array.from(ids));
    if (seq !== seqRef.current) return;
    if (!peopleRes.success) {
      setError('a equipe');
      setLoading(false);
      return;
    }
    const peopleMap = new Map(peopleRes.data.map((p) => [p.id, p]));
    const items = findHoursToReview(logsRes.data, new Map(peopleRes.data.map((p) => [p.id, p.dias_trabalho])));
    const taskIds = items.map((i) => i.log.task_id).filter(Boolean) as string[];
    const tasksRes = taskIds.length > 0 ? await hoursReviewService.getTasks(taskIds) : { success: true as const, data: [] };
    if (seq !== seqRef.current) return;
    if (!tasksRes.success) {
      setError('as tarefas dos registros');
      setLoading(false);
      return;
    }
    // preferências que não leram = nenhum "Está certo" nesta abertura (mostra tudo; nada é gravado por cima)
    const saved = prefsRes.success ? prefsRes.data?.dismissed || [] : [];
    dismissedRef.current = saved;
    setDismissed(saved);
    setPeople(peopleMap);
    setTasks(new Map(tasksRes.data.map((t) => [t.id, t])));
    setAll(items);
    setLoadedKey(`${personId ?? 'equipe'}:${periodDays}`);
    setLoading(false);
  }, [enabled, authLoading, userId, officeId, personId, periodDays]);

  useEffect(() => {
    load();
  }, [load]);

  const saveDismissed = useCallback(async (next: string[]) => {
    if (!userId || !officeId) return 'Sem sessão.';
    const previous = dismissedRef.current;
    dismissedRef.current = next;
    setDismissed(next);
    const res = await userPreferencesService.updateHoursReviewPreferences(userId, officeId, { dismissed: next });
    if (!res.success) {
      dismissedRef.current = previous;
      setDismissed(previous);
      return res.error || 'Não foi possível guardar.';
    }
    return null;
  }, [userId, officeId]);

  /** "Está certo" — some da lista de quem marcou. Devolve a mensagem de erro, ou null. */
  const dismiss = useCallback((item: HoursReviewItem) => {
    const next = [...dismissedRef.current.filter((k) => k !== item.key), item.key].slice(-HOURS_REVIEW.maxDismissed);
    return saveDismissed(next);
  }, [saveDismissed]);

  const undismiss = useCallback((item: HoursReviewItem) => {
    return saveDismissed(dismissedRef.current.filter((k) => k !== item.key));
  }, [saveDismissed]);

  const { items, dismissedItems } = useMemo(() => {
    const set = new Set(dismissed);
    return { items: all.filter((i) => !set.has(i.key)), dismissedItems: all.filter((i) => set.has(i.key)) };
  }, [all, dismissed]);

  const strongCount = items.filter((i) => !i.light).length;
  const lightCount = items.length - strongCount;

  /** o resultado guardado é da pessoa/período pedidos agora (falso enquanto a leitura nova não chega) */
  const isCurrent = loadedKey === currentKey;

  return { loading, error, items, dismissedItems, strongCount, lightCount, people, tasks, reload: load, dismiss, undismiss, isCurrent };
};
