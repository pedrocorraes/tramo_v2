import { useCallback, useEffect, useState } from 'react';
import { teamPresenceService, PresenceRow } from '../services/teamPresenceService.ts';

const POLL_MS = 90_000;

// Item 234/E — dados do bloco "Equipe agora" do Dashboard. Atualiza ao voltar o foco da aba e a cada 90 s
// (só enquanto `enabled`: owner/admin/manager, na aba "Visão da Equipe"). Sem escritório/sem permissão = não consulta.
export const useTeamPresence = (officeId: string | undefined, enabled: boolean) => {
  const [rows, setRows] = useState<PresenceRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  const load = useCallback(async () => {
    if (!officeId) return;
    const result = await teamPresenceService.getTeamPresence(officeId);
    if (result.success && result.data) {
      setRows(result.data);
      setError(null);
      setUpdatedAt(new Date());
    } else {
      setError(result.error || 'Não foi possível carregar.');
    }
  }, [officeId]);

  useEffect(() => {
    if (!enabled || !officeId) return;
    let cancelled = false;
    setLoading(true);
    load().finally(() => { if (!cancelled) setLoading(false); });

    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    const id = setInterval(onVisible, POLL_MS);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(id);
    };
  }, [enabled, officeId, load]);

  return { rows, loading, error, updatedAt, reload: load };
};
