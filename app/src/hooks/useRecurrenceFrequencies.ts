import { useEffect, useMemo, useState } from 'react';
import { taskRecurrenceService } from '../services/taskRecurrenceService.ts';

// Item 274.28: frequência das séries que aparecem na tela (para o selo "Repete toda semana"). Relê só quando muda o
// conjunto de séries; se a leitura falhar, o selo mostra só "Repete".
export const useRecurrenceFrequencies = (tasks: { recurrence_id?: string | null }[]): Record<string, string> => {
  const key = useMemo(
    () => Array.from(new Set(tasks.map((t) => t.recurrence_id).filter((id): id is string => !!id))).sort().join(','),
    [tasks]
  );
  const [map, setMap] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    taskRecurrenceService.getFrequencies(key.split(',')).then((res) => {
      if (!cancelled && res.success && res.data) setMap((prev) => ({ ...prev, ...res.data }));
    });
    return () => { cancelled = true; };
  }, [key]);
  return map;
};
