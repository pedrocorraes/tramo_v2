import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { projectTeamService } from '../services/projectTeamService.ts';

const EMPTY: ReadonlySet<string> = new Set();

// Item 270 (Q-270.11 e Q-270.3): projetos em que a pessoa logada está na equipe autorizada ("Add Equipe").
// Lido uma vez por montagem (quem entra ou sai de uma equipe vê a mudança no próximo carregamento).
// `enabled = false` (ex.: manager+, que vê tudo) não consulta e devolve vazio.
export const useMyAuthorizedProjectIds = (enabled: boolean = true): { ids: ReadonlySet<string>; isLoading: boolean } => {
  const { user, isLoading: authLoading } = useAuth();
  const userId = user?.id || null;
  const officeId = user?.office_id || null;
  const shouldLoad = enabled && !authLoading && !!userId && !!officeId && !user?.is_guest;
  const [ids, setIds] = useState<ReadonlySet<string>>(EMPTY);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  useEffect(() => {
    if (!shouldLoad || !userId || !officeId) {
      setIds(EMPTY);
      setLoadedFor(null);
      return;
    }
    let cancelled = false;
    projectTeamService.listMyProjectIds(userId, officeId).then(result => {
      if (cancelled) return;
      setIds(result);
      setLoadedFor(userId);
    });
    return () => { cancelled = true; };
  }, [shouldLoad, userId, officeId]);

  return { ids, isLoading: authLoading || (shouldLoad && loadedFor !== userId) };
};
