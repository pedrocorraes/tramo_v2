import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { socioService } from '../services/socioService.ts';

// Item 4 (09/12/2026; Bloco 54) — os sócios do escritório (os ids, de office_socios()), lidos depois do login e de novo ao
// voltar para a aba (no máx. 1 leitura a cada 30 s, como os nomes dos papéis). A Equipe, o topo da página e o Financeiro
// usam. Leitura que falhou não troca nada (a tela fica com o que tinha). O convidado do portal não tem escritório: vazio.

interface SociosContextType {
  ids: string[];
  /** false = o Bloco 54 ainda não está no banco */
  available: boolean;
  isSocio: (profileId: string | null | undefined) => boolean;
  reload: () => Promise<void>;
}

const SociosContext = createContext<SociosContextType | undefined>(undefined);

export const SociosProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading } = useAuth();
  const officeId = user && !user.is_guest ? user.office_id ?? null : null;
  const [ids, setIds] = useState<string[]>([]);
  const [available, setAvailable] = useState(false);
  const idsJsonRef = useRef('[]');

  const reload = useCallback(async () => {
    if (isLoading || !officeId) return;
    const res = await socioService.listSocios();
    if (!res.success) return;
    const json = JSON.stringify(res.data.ids);
    setAvailable(res.data.available);
    if (json === idsJsonRef.current) return;
    idsJsonRef.current = json;
    setIds(res.data.ids);
  }, [officeId, isLoading]);

  useEffect(() => {
    if (isLoading) return;
    if (!officeId) {
      idsJsonRef.current = '[]';
      setIds([]);
      setAvailable(false);
      return;
    }
    void reload();
  }, [officeId, isLoading, reload]);

  useEffect(() => {
    if (isLoading || !officeId) return;
    let lastRun = Date.now();
    const onFocus = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastRun < 30_000) return;
      lastRun = Date.now();
      void reload();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [officeId, isLoading, reload]);

  const value = useMemo<SociosContextType>(() => {
    const set = new Set(ids);
    return { ids, available, isSocio: (id) => !!id && set.has(id), reload };
  }, [ids, available, reload]);

  return <SociosContext.Provider value={value}>{children}</SociosContext.Provider>;
};

const FALLBACK: SociosContextType = { ids: [], available: false, isSocio: () => false, reload: async () => {} };

/** Os sócios do escritório. Fora do provider (impressão, portal) devolve a lista vazia. */
export const useSocios = (): SociosContextType => useContext(SociosContext) ?? FALLBACK;
