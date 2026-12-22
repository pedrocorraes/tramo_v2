import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { officeRoleLabelsService } from '../services/officeRoleLabelsService.ts';
import {
  applyRoleLabelOverrides,
  currentRoleLabels,
  DEFAULT_ROLE_LABELS,
  roleLabel,
  rolePlural,
  type LabeledRole,
  type RoleLabel,
  type RoleLabelOverrides,
} from '../utils/roleLabels.ts';

// Item 274.21 — nomes dos papéis do escritório: lidos depois do login e de novo ao voltar para a aba (Item 300) (offices.role_labels), aplicados na fonte
// única (utils/roleLabels) e expostos pelo hook useRoleLabels(). `available` = o banco já tem o campo (Bloco 274-C);
// sem ele, padrões em português e sem edição. O convidado do portal não tem escritório: padrões.

interface RoleLabelsContextType {
  labels: Record<LabeledRole, RoleLabel>;
  overrides: RoleLabelOverrides | null;
  available: boolean;
  label: (role: string | null | undefined) => string;
  plural: (role: string | null | undefined) => string;
  save: (overrides: RoleLabelOverrides | null) => Promise<{ success: boolean; error?: string }>;
}

const RoleLabelsContext = createContext<RoleLabelsContextType | undefined>(undefined);

export const RoleLabelsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading } = useAuth();
  const officeId = user && !user.is_guest ? user.office_id ?? null : null;
  const [overrides, setOverrides] = useState<RoleLabelOverrides | null>(null);
  const [available, setAvailable] = useState(false);
  const [version, setVersion] = useState(0); // muda a cada troca de nomes → quem usa o hook re-renderiza
  const overridesJsonRef = useRef('null'); // Item 300: os nomes em vigor, para a releitura comparar
  useEffect(() => { overridesJsonRef.current = JSON.stringify(overrides ?? null); }, [overrides]);

  useEffect(() => {
    if (isLoading) return;
    let cancelled = false;
    if (!officeId) {
      applyRoleLabelOverrides(null);
      setOverrides(null);
      setAvailable(false);
      setVersion((v) => v + 1);
      return;
    }
    officeRoleLabelsService.get(officeId).then((res) => {
      if (cancelled) return;
      applyRoleLabelOverrides(res.data);
      setOverrides(res.data);
      setAvailable(res.success && res.available);
      setVersion((v) => v + 1);
    });
    return () => { cancelled = true; };
  }, [officeId, isLoading]);

  // Item 300 (R4-25): os nomes eram lidos só ao entrar — quem já estava com o Tramo aberto só via a troca ao recarregar.
  // Agora relê ao voltar para a aba (no máx. 1 leitura a cada 30 s, como o papel — Item 241) e aplica se mudou.
  useEffect(() => {
    if (isLoading || !officeId) return;
    let lastRun = Date.now();
    const reload = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastRun < 30_000) return;
      lastRun = Date.now();
      officeRoleLabelsService.get(officeId).then((res) => {
        // leitura que falhou não troca nada; nomes iguais também não
        if (!res.success || JSON.stringify(res.data ?? null) === overridesJsonRef.current) return;
        applyRoleLabelOverrides(res.data);
        setOverrides(res.data);
        setVersion((v) => v + 1);
      });
    };
    window.addEventListener('focus', reload);
    document.addEventListener('visibilitychange', reload);
    return () => {
      window.removeEventListener('focus', reload);
      document.removeEventListener('visibilitychange', reload);
    };
  }, [officeId, isLoading]);

  const save = useCallback(async (next: RoleLabelOverrides | null) => {
    if (!officeId) return { success: false, error: 'Sem escritório.' };
    const res = await officeRoleLabelsService.save(officeId, next);
    if (res.success) {
      applyRoleLabelOverrides(next);
      setOverrides(next);
      setVersion((v) => v + 1);
    }
    return res;
  }, [officeId]);

  const value = useMemo<RoleLabelsContextType>(
    () => ({ labels: currentRoleLabels(), overrides, available, label: roleLabel, plural: rolePlural, save }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [overrides, available, save, version]
  );

  return <RoleLabelsContext.Provider value={value}>{children}</RoleLabelsContext.Provider>;
};

const FALLBACK: RoleLabelsContextType = {
  labels: DEFAULT_ROLE_LABELS,
  overrides: null,
  available: false,
  label: roleLabel,
  plural: rolePlural,
  save: async () => ({ success: false, error: 'Indisponível fora do sistema.' }),
};

/** Nomes dos papéis em vigor. Fora do provider (ex.: tela de impressão) devolve os padrões. */
export const useRoleLabels = (): RoleLabelsContextType => useContext(RoleLabelsContext) ?? FALLBACK;
