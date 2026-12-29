import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { planService, OfficePlan, isPlanTestAvailable, readTestOverride, writeTestOverride } from '../services/planService.ts';
import { planCatalogService, DEFAULT_CATALOG, featureText, firstPlanWith, PlanCatalog } from '../services/planCatalogService.ts';
import { BaseKey, FeatureKey, LimitKey, PlanId } from '../config/plans.ts';

// Item 276.1 (Parte E, E2) — o plano do escritório da sessão. Carrega depois do `isLoading` do useAuth (nunca decide
// com o plano ainda não carregado), relê ao voltar para a aba (no máximo a cada 30 s, como o papel — Item 241) e
// quando o override de teste muda (276.2). Convidado do portal: o plano é POR ESCRITÓRIO DO PROJETO — usar
// `useOfficePlan(office_id)` nas telas do portal; aqui `plan` fica nulo.

interface PlanContextValue {
  /** o código do plano (pode ser um criado no painel administrativo) */
  plan: string | null;
  info: OfficePlan | null;
  isLoading: boolean;
  /** o plano inclui a função (todas, quando for uma lista)? */
  has: (feature: FeatureKey | FeatureKey[]) => boolean;
  /** limite do plano (null = sem limite) */
  limit: (key: LimitKey) => number | null;
  planLabel: string;
  /** os planos e os textos das funções como estão no painel administrativo */
  catalog: PlanCatalog;
  featureText: (feature: FeatureKey | BaseKey) => { label: string; description: string };
  /** nome do primeiro plano à venda que inclui a função (null = nenhum) */
  planWith: (feature: FeatureKey) => string | null;
  refresh: () => Promise<void>;
  /** Item 276.2: override de teste (só em desenvolvimento, por navegador) */
  testAvailable: boolean;
  testOverride: PlanId | null;
  setTestOverride: (plan: PlanId | null) => void;
  /** muda a cada troca do override — as telas do portal reler o plano do escritório do projeto */
  version: number;
}

const PlanContext = createContext<PlanContextValue | undefined>(undefined);

const REFOCUS_MIN_MS = 30_000;

export const PlanProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading: authLoading } = useAuth();
  // Revisão do 276: o plano fica guardado junto com "de quem" ele é (pessoa + escritório). Só conta como carregando
  // quando essa identidade muda (login, troca de pessoa ou de escritório) — a renovação da sessão (o login recria o
  // objeto do usuário mais ou menos de hora em hora e ao voltar para a aba) e a releitura ao focar não apagam o plano
  // nem fazem as telas se montarem de novo; o plano novo entra no lugar do antigo de uma vez.
  const identity = user && !user.is_guest ? `${user.id}|${user.office_id ?? ''}` : null;
  const officeId = user && !user.is_guest ? (user.office_id ?? null) : null;
  const [loaded, setLoaded] = useState<{ identity: string | null; info: OfficePlan | null } | null>(null);
  const [catalog, setCatalog] = useState<PlanCatalog>(DEFAULT_CATALOG);
  const [testOverride, setTestOverrideState] = useState<PlanId | null>(() => readTestOverride());
  const [version, setVersion] = useState(0);
  const lastLoadRef = useRef(0);

  const load = useCallback(async () => {
    if (!identity) {
      setLoaded({ identity: null, info: null });
      return;
    }
    // o catálogo só muda textos: não segura a tela, e se falhar fica o que já estava
    void planCatalogService.get().then((c) => { if (c.data) setCatalog(c.data); });
    const res = await planService.getOfficePlan(officeId);
    // erro de leitura: mantém o plano que já estava; sem nenhum ainda, usa a reserva do planService (Item 277 —
    // nunca tranca a tela por uma falha momentânea)
    setLoaded((prev) => (res.success ? { identity, info: res.data } : prev && prev.identity === identity ? prev : { identity, info: res.data }));
    lastLoadRef.current = Date.now();
  }, [identity, officeId]);

  useEffect(() => {
    if (authLoading) return;
    void load();
  }, [authLoading, load, version]);

  const isLoading = authLoading || !loaded || loaded.identity !== identity;
  const info = !isLoading && loaded ? loaded.info : null;

  // relê ao focar a aba (≤ 1 vez a cada 30 s)
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastLoadRef.current < REFOCUS_MIN_MS) return;
      void load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  const setTestOverride = useCallback((plan: PlanId | null) => {
    writeTestOverride(plan);
    setTestOverrideState(readTestOverride());
    setVersion((v) => v + 1);
  }, []);

  const value = useMemo<PlanContextValue>(() => ({
    plan: info?.plan ?? null,
    info,
    isLoading,
    has: (feature) => {
      if (!info) return false;
      const list = Array.isArray(feature) ? feature : [feature];
      return list.every((f) => info.features.includes(f));
    },
    limit: (key) => (info ? info.limits[key] ?? null : null),
    planLabel: info ? info.plan_name ?? catalog.plans.find((p) => p.code === info.plan)?.name ?? info.plan : '—',
    catalog,
    featureText: (feature) => featureText(catalog, feature),
    planWith: (feature) => firstPlanWith(catalog, feature)?.name ?? null,
    refresh: load,
    testAvailable: isPlanTestAvailable(),
    testOverride,
    setTestOverride,
    version,
  }), [info, isLoading, catalog, load, testOverride, setTestOverride, version]);

  return <PlanContext.Provider value={value}>{children}</PlanContext.Provider>;
};

export const usePlan = (): PlanContextValue => {
  const ctx = useContext(PlanContext);
  if (!ctx) throw new Error('usePlan must be used within a PlanProvider');
  return ctx;
};

/**
 * O plano de UM escritório qualquer — para o portal, onde o plano é o do escritório do projeto aberto (E2-bis, item 4).
 * Mesma fonte (planService) e as mesmas perguntas (`has`, `limit`).
 */
export const useOfficePlan = (officeId: string | null | undefined) => {
  const { version } = usePlan();
  // Revisão do 276: o plano guardado leva o escritório a que pertence; trocou o escritório, conta como carregando já no
  // mesmo render (antes havia um render com o plano anterior — ou nenhum — e a tela decidia errado: marca piscando,
  // projeto do portal tratado como sem acesso)
  const [loaded, setLoaded] = useState<{ officeId: string; info: OfficePlan | null } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!officeId) return;
    planService.getOfficePlan(officeId).then((res) => {
      if (cancelled) return;
      setLoaded((prev) => (res.success ? { officeId, info: res.data } : prev && prev.officeId === officeId ? prev : { officeId, info: res.data }));
    });
    return () => { cancelled = true; };
  }, [officeId, version]);

  const isLoading = !!officeId && (!loaded || loaded.officeId !== officeId);
  const info = officeId && !isLoading && loaded ? loaded.info : null;

  return useMemo(() => ({
    info,
    isLoading,
    plan: info?.plan ?? null,
    has: (feature: FeatureKey | FeatureKey[]): boolean => {
      if (!info) return false;
      const list = Array.isArray(feature) ? feature : [feature];
      return list.every((f) => info.features.includes(f));
    },
    limit: (key: LimitKey): number | null => (info ? info.limits[key] ?? null : null),
  }), [info, isLoading]);
};

/** Os planos de vários escritórios (a lista de projetos do portal mistura escritórios). */
export const useOfficePlans = (officeIds: string[]) => {
  const { version } = usePlan();
  const key = Array.from(new Set(officeIds)).sort().join(',');
  // Revisão do 276: carregando calculado na hora pela lista de escritórios (antes, ao chegar a lista do portal, um render
  // ainda sem os planos mostrava "Nenhum projeto disponível")
  const [loaded, setLoaded] = useState<{ key: string; plans: Map<string, OfficePlan> } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const ids = key ? key.split(',') : [];
    if (ids.length === 0) return;
    planService.getOfficePlans(ids).then((res) => {
      if (cancelled) return;
      setLoaded((prev) => (res.success ? { key, plans: res.data } : prev && prev.key === key ? prev : { key, plans: res.data }));
    });
    return () => { cancelled = true; };
  }, [key, version]);

  const isLoading = !!key && (!loaded || loaded.key !== key);
  const plans = useMemo(() => (key && !isLoading && loaded ? loaded.plans : new Map<string, OfficePlan>()), [key, isLoading, loaded]);

  return useMemo(() => ({
    plans,
    isLoading,
    officeHas: (officeId: string, feature: FeatureKey): boolean => !!plans.get(officeId)?.features.includes(feature),
  }), [plans, isLoading]);
};
