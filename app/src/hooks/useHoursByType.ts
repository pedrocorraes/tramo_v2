import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { hoursByTypeService } from '../services/hoursByTypeService.ts';
import type { TypedLog } from '../utils/hoursByType.ts';

// Item 287 — os registros de horas de um período, com o tipo da tarefa. personId: uma pessoa (desempenho); null: o
// escritório inteiro (Equipe → Horas por tipo — só owner/admin/manager chegam lá). Espera o login; a resposta de um
// período antigo que chega depois de trocar de mês é ignorada. Falha → error (a tela avisa; os números somem).

interface Options {
  personId: string | null;
  from: Date;
  to: Date;
  enabled?: boolean;
}

export const useHoursByType = ({ personId, from, to, enabled = true }: Options) => {
  const { user, isLoading: authLoading } = useAuth();
  const officeId = user?.office_id;
  const fromIso = from.toISOString();
  const toIso = to.toISOString();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [logs, setLogs] = useState<TypedLog[]>([]);
  const seqRef = useRef(0);

  const load = useCallback(async () => {
    if (!enabled || authLoading || !officeId) return;
    const seq = ++seqRef.current;
    setLoading(true);
    setError(null);
    const res = await hoursByTypeService.getLogs(officeId, fromIso, toIso, personId);
    if (seq !== seqRef.current) return;
    if (!res.success) {
      setError('as horas por tipo');
      setLoading(false);
      return;
    }
    setLogs(res.data);
    setLoading(false);
  }, [enabled, authLoading, officeId, fromIso, toIso, personId]);

  useEffect(() => { load(); }, [load]);

  return { loading, error, logs, reload: load };
};
