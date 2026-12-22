import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useCrmFunnel } from '../contexts/CrmFunnelContext.tsx';
import { proposalService } from '../services/proposalService.ts';
import { canSeeProposals } from '../utils/proposalAccess.ts';

const EMPTY: ReadonlySet<string> = new Set();

// Item 269 (#64): projetos em proposta aberta que o usuário NÃO pode abrir (abaixo de manager) — para tirar
// do seletor de projeto e dos links "abrir projeto". Para owner/admin/manager volta vazio e não consulta.
/**
 * As propostas abertas escondidas para quem não é da gestão, e se a leitura já chegou (`ready`): quem decide mostrar ou não
 * algo por esta lista espera o `ready` — senão a coisa aparece por um instante e some (o botão "Projeto" da janela da
 * tarefa, pedido do Pedro de 12/11/2026). Para a gestão (nada a esconder) e com `enabled` falso, `ready` já vem verdadeiro.
 */
export const useHiddenProposals = (enabled: boolean = true): { ids: ReadonlySet<string>; ready: boolean } => {
  const { user, isLoading } = useAuth();
  const { stages } = useCrmFunnel();
  const officeId = user?.office_id;
  const shouldLoad = enabled && !isLoading && !!officeId && !canSeeProposals(user?.role);
  const key = `${officeId || ''}|${stages.join(',')}`;
  const [loaded, setLoaded] = useState<{ key: string; ids: ReadonlySet<string> } | null>(null);

  useEffect(() => {
    if (!shouldLoad || !officeId) {
      setLoaded(null);
      return;
    }
    let cancelled = false;
    proposalService.getOpenProposalProjectIds(officeId, stages).then(result => {
      if (!cancelled) setLoaded({ key, ids: result });
    });
    return () => { cancelled = true; };
  }, [shouldLoad, officeId, stages, key]);

  if (!shouldLoad) return { ids: EMPTY, ready: enabled && !isLoading };
  return loaded && loaded.key === key ? { ids: loaded.ids, ready: true } : { ids: EMPTY, ready: false };
};

export const useHiddenProposalIds = (enabled: boolean = true): ReadonlySet<string> => useHiddenProposals(enabled).ids;
