import { useEffect, useState } from 'react';
import { useSocios } from '../contexts/SociosContext.tsx';
import { teamService } from '../services/teamService.ts';

// Item 1 (Bloco 56): os sócios do escritório (a lista de office_socios, contexts/SociosContext) com o nome de cada um (a
// leitura da Equipe que já existe), na ordem da lista (o Titular primeiro). Para a coluna Cliente / Fornecedor das Entradas e
// das programações. Leitura que falhou não troca nada.
export interface SocioComNome { id: string; nome: string }

export const useSociosComNome = (): SocioComNome[] => {
  const { ids } = useSocios();
  const [socios, setSocios] = useState<SocioComNome[]>([]);
  useEffect(() => {
    if (ids.length === 0) { setSocios([]); return; }
    let cancelled = false;
    teamService.getProfiles().then((res) => {
      if (cancelled || !res.success || !res.data) return;
      const porId = new Map((res.data as { id: string; full_name?: string | null; email?: string | null }[]).map(p => [p.id, (p.full_name || p.email || '').trim()]));
      setSocios(ids.filter(id => porId.has(id)).map(id => ({ id, nome: porId.get(id) || '' })));
    });
    return () => { cancelled = true; };
  }, [ids]);
  return socios;
};
