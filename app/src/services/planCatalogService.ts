import { api } from '../lib/apiClient.ts';
import {
  BaseKey, FeatureKey, ShownLimitKey, BASE_TEXTS, FEATURE_TEXTS, PLAN_FEATURES, PLAN_LABELS, PLAN_LIMITS, PLAN_ORDER,
} from '../config/plans.ts';

// O catálogo de planos como o painel administrativo o publicou (GET /api/v1/plans): o nome de cada plano, o que ele inclui,
// os limites e o texto de cada função. É daqui que saem "Conhecer os planos" e o "Disponível no plano X" do cadeado.
// Se a leitura falhar, valem o catálogo e os textos de fábrica (config/plans.ts).

export interface CatalogPlan {
  code: string;
  name: string;
  sort: number;
  on_sale: boolean;
  features: FeatureKey[];
  /** null = sem limite; ausente = o catálogo não definiu */
  limits: Partial<Record<ShownLimitKey, number | null>>;
}

export interface PlanCatalog {
  plans: CatalogPlan[];
  texts: Partial<Record<FeatureKey | BaseKey, { label: string; description: string }>>;
}

const LIMIT_KEYS: ShownLimitKey[] = ['max_users', 'max_guests_client', 'max_guests_builder', 'storage_gb'];
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isFeature = (v: unknown): v is FeatureKey => typeof v === 'string' && Object.prototype.hasOwnProperty.call(FEATURE_TEXTS, v);
const isBase = (v: unknown): v is BaseKey => typeof v === 'string' && Object.prototype.hasOwnProperty.call(BASE_TEXTS, v);

export const DEFAULT_CATALOG: PlanCatalog = {
  plans: PLAN_ORDER.map((id, i) => ({
    code: id, name: PLAN_LABELS[id], sort: i + 1, on_sale: true, features: [...PLAN_FEATURES[id]], limits: { ...PLAN_LIMITS[id] },
  })),
  texts: {},
};

const parsePlan = (raw: unknown): CatalogPlan | null => {
  if (!isObject(raw) || typeof raw.plan !== 'string' || !raw.plan) return null;
  const dbLimits = isObject(raw.limits) ? raw.limits : {};
  const limits: CatalogPlan['limits'] = {};
  for (const key of LIMIT_KEYS) if (key in dbLimits) limits[key] = typeof dbLimits[key] === 'number' ? (dbLimits[key] as number) : null;
  return {
    code: raw.plan,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : raw.plan,
    sort: typeof raw.sort === 'number' ? raw.sort : 0,
    on_sale: raw.on_sale === true,
    features: Array.isArray(raw.features) ? raw.features.filter(isFeature) : [],
    limits,
  };
};

/** Os textos que o painel mandou ([{key, label, description}]), só das funções que o app conhece. */
export const parseTexts = (raw: unknown): PlanCatalog['texts'] => {
  const texts: PlanCatalog['texts'] = {};
  for (const f of Array.isArray(raw) ? raw : []) {
    if (isObject(f) && (isFeature(f.key) || isBase(f.key)) && typeof f.label === 'string' && f.label.trim()) {
      texts[f.key] = { label: f.label, description: typeof f.description === 'string' ? f.description : '' };
    }
  }
  return texts;
};

const parseCatalog = (raw: unknown): PlanCatalog | null => {
  if (!isObject(raw) || !Array.isArray(raw.plans)) return null;
  const plans = raw.plans.map(parsePlan).filter((p): p is CatalogPlan => p !== null).sort((a, b) => a.sort - b.sort);
  if (plans.length === 0) return null;
  return { plans, texts: parseTexts(raw.features) };
};

export const planCatalogService = {
  async get(): Promise<{ success: boolean; data?: PlanCatalog; error?: string }> {
    const res = await api.get<unknown>('/api/v1/plans');
    const data = res.success ? parseCatalog(res.data) : null;
    if (data) return { success: true, data };
    console.error('❌ planCatalogService.get:', res.error || 'catálogo vazio ou inválido');
    return { success: false, error: res.error || 'catálogo vazio ou inválido' };
  },
};

export const featureText = (catalog: Pick<PlanCatalog, 'texts'>, feature: FeatureKey | BaseKey): { label: string; description: string } =>
  catalog.texts[feature] ?? (isBase(feature) ? BASE_TEXTS[feature] : FEATURE_TEXTS[feature]);

/** O primeiro plano à venda, na ordem do painel, que inclui a função. Nenhum: null. */
export const firstPlanWith = (catalog: PlanCatalog, feature: FeatureKey): CatalogPlan | null =>
  catalog.plans.find((p) => p.on_sale && p.features.includes(feature)) ?? null;
