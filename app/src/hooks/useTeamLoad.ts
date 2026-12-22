import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ProfileRecord } from '../services/teamService.ts';
import { taskTimeBlockService } from '../services/taskTimeBlockService.ts';
import { officeSettingsService } from '../services/officeSettingsService.ts';
import { computeTeamLoad, isChecklistEntry, isLoadOpen, loadPeriod, LoadBlock, LoadTask, PersonLoad } from '../utils/teamLoad.ts';

// Item 288 — a carga da equipe (utils/teamLoad.ts) com o que falta ler: os blocos de agendamento das tarefas abertas e o
// horário do escritório (para agendamento que atravessa dias). Leitura que falha → error (a tela avisa; não mostra
// uma carga calculada sem os blocos). O período recomeça a cada dia (hoje + os dias da janela).

interface Options {
  tasks: LoadTask[];
  people: ProfileRecord[];
  windowDays: number;
  officeId: string | null | undefined;
  enabled: boolean;
}

export const useTeamLoad = ({ tasks, people, windowDays, officeId, enabled }: Options) => {
  const [blocks, setBlocks] = useState<Map<string, LoadBlock[]> | null>(null);
  const [businessHours, setBusinessHours] = useState<{ start_hour: number; end_hour: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const seqRef = useRef(0);

  // as tarefas que podem ter horas: abertas, fora do Standby, sem os itens de checklist
  const openIds = useMemo(
    () => tasks.filter((t) => !isChecklistEntry(t) && isLoadOpen(t)).map((t) => t.id).sort(),
    [tasks],
  );
  const idsKey = openIds.join(',');

  const load = useCallback(async () => {
    if (!enabled || !officeId) return;
    const seq = ++seqRef.current;
    setLoading(true);
    setError(null);
    const [blocksRes, hoursRes] = await Promise.all([
      taskTimeBlockService.getBlocksByTask(openIds),
      officeSettingsService.readBusinessHours(officeId),
    ]);
    if (seq !== seqRef.current) return;
    if (!blocksRes.success || !hoursRes.success) {
      setError('a carga da equipe');
      setLoading(false);
      return;
    }
    setBlocks(blocksRes.data);
    setBusinessHours(hoursRes.data);
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, officeId, idsKey]);

  useEffect(() => { load(); }, [load]);

  const period = useMemo(() => loadPeriod(windowDays), [windowDays]);
  const byPerson = useMemo<Map<string, PersonLoad> | null>(() => {
    if (!blocks || !businessHours) return null;
    return computeTeamLoad({ tasks, blocksByTask: blocks, people, period, businessHours });
  }, [tasks, blocks, businessHours, people, period]);

  return { loading: loading || (!byPerson && !error), error, period, byPerson, reload: load };
};
