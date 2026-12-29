import { api } from '../lib/apiClient.ts';
import {
  FeatureKey, LimitKey, PlanId, PLAN_FEATURES, PLAN_LIMITS,
} from '../config/plans.ts';

export type LicenseStatus = 'active' | 'trial' | 'past_due' | 'read_only';

export interface OfficePlan {
  office_id: string | null;
  /** o código do plano: um dos de fábrica ou outro, criado no painel administrativo */
  plan: string;
  /** o nome que veio na licença (null no teste grátis e na licença manual: vale o do catálogo) */
  plan_name: string | null;
  /** a situação que vale (o banco já aplica a carência e o somente leitura) */
  status: LicenseStatus;
  /** licença permanente (sem vencimento) */
  permanent: boolean;
  valid_until: string | null;
  /** fim do teste grátis (do Tramo, sem licença, ou o dado pela plataforma) */
  trial_ends_at: string | null;
  /** fim da carência, quando o pagamento está pendente ou a licença venceu */
  grace_ends_at: string | null;
  features: FeatureKey[];
  limits: Record<LimitKey, number | null>;
  /** espaço para arquivos, em GB (null = sem limite; ausente = o painel ainda não informou) */
  storage_gb?: number | null;
  /** de onde veio: a licença do banco, o teste grátis (sem licença), a reserva (o banco não respondeu) ou o seletor de teste */
  source: 'license' | 'trial' | 'fallback' | 'test';
}

/** Reserva quando o banco não responde (e sessão sem escritório): Premium, como era a fonte fixa. */
const DEFAULT_PLAN: PlanId = 'premium';

// ── Override de teste (Item 276.2) — só em desenvolvimento, só neste navegador ───────────────────────────────
const TEST_OVERRIDE_KEY = '@tramo:planTest';
const TEST_HOSTS = ['localhost', '127.0.0.1'];

export const isPlanTestAvailable = (): boolean =>
  import.meta.env.DEV && typeof window !== 'undefined' && TEST_HOSTS.includes(window.location.hostname);

export const readTestOverride = (): PlanId | null => {
  if (!isPlanTestAvailable()) return null;
  try {
    const v = localStorage.getItem(TEST_OVERRIDE_KEY);
    return v === 'basic' || v === 'pro' || v === 'premium' ? v : null;
  } catch {
    return null;
  }
};

export const writeTestOverride = (plan: PlanId | null): void => {
  if (!isPlanTestAvailable()) return;
  try {
    if (plan) localStorage.setItem(TEST_OVERRIDE_KEY, plan);
    else localStorage.removeItem(TEST_OVERRIDE_KEY);
  } catch { /* sem localStorage */ }
};

/** O plano montado só pelo catálogo (seletor de teste e reserva). */
const build = (officeId: string | null, plan: PlanId, source: OfficePlan['source']): OfficePlan => ({
  office_id: officeId,
  plan,
  plan_name: null,
  status: 'active',
  permanent: false,
  valid_until: null,
  trial_ends_at: null,
  grace_ends_at: null,
  features: [...PLAN_FEATURES[plan]],
  limits: { ...PLAN_LIMITS[plan] },
  source,
});

// ── Leitura do banco ─────────────────────────────────────────────────────────────────────────────────────
const KNOWN_FEATURES = new Set<string>(PLAN_FEATURES.premium);
const LIMIT_KEYS: LimitKey[] = ['max_users', 'max_guests_client', 'max_guests_builder'];
const STATUSES: LicenseStatus[] = ['active', 'trial', 'past_due', 'read_only'];

const isPlanId = (v: unknown): v is PlanId => v === 'basic' || v === 'pro' || v === 'premium';

type DbPlan = {
  plan?: unknown;
  plan_name?: unknown;
  source?: unknown;
  effective_status?: unknown;
  permanent?: unknown;
  valid_until?: unknown;
  trial_ends_at?: unknown;
  grace_ends_at?: unknown;
  features?: unknown;
  limits?: Record<string, unknown> | null;
  storage_gb_total?: unknown;
};

const fromDb = (officeId: string, row: DbPlan): OfficePlan | null => {
  if (typeof row.plan !== 'string' || !row.plan) return null;
  // plano criado no painel (código fora dos de fábrica): valem as funções e os limites que o banco devolveu, e só eles
  const plan = row.plan;
  const factory = isPlanId(plan) ? plan : null;
  const features = (Array.isArray(row.features) ? row.features : [])
    .filter((f): f is FeatureKey => typeof f === 'string' && KNOWN_FEATURES.has(f));
  if (import.meta.env.DEV && factory) {
    const catalog = [...PLAN_FEATURES[factory]].sort().join(',');
    if ([...features].sort().join(',') !== catalog) {
      console.warn('⚠️ planService: as funções do plano no banco diferem do src/config/plans.ts', { plan, banco: features });
    }
  }
  const dbLimits = row.limits ?? {};
  const limits = {} as Record<LimitKey, number | null>;
  for (const key of LIMIT_KEYS) {
    // chave ausente no banco = o limite do catálogo, ou o do menor plano num plano novo (nunca "sem limite" por engano);
    // null = sem limite
    if (!(key in dbLimits)) limits[key] = PLAN_LIMITS[factory ?? 'basic'][key];
    else limits[key] = typeof dbLimits[key] === 'number' ? (dbLimits[key] as number) : null;
  }
  // o total da licença (já com os pacotes) vale sobre o do plano
  const storage = typeof row.storage_gb_total === 'number' ? row.storage_gb_total : dbLimits.storage_gb;
  return {
    office_id: officeId,
    plan,
    plan_name: typeof row.plan_name === 'string' && row.plan_name.trim() ? row.plan_name : null,
    status: STATUSES.includes(row.effective_status as LicenseStatus) ? (row.effective_status as LicenseStatus) : 'active',
    permanent: row.permanent === true,
    valid_until: typeof row.valid_until === 'string' ? row.valid_until : null,
    trial_ends_at: typeof row.trial_ends_at === 'string' ? row.trial_ends_at : null,
    grace_ends_at: typeof row.grace_ends_at === 'string' ? row.grace_ends_at : null,
    features,
    limits,
    storage_gb: typeof storage === 'number' || storage === null ? storage : undefined,
    source: row.source === 'license' ? 'license' : 'trial',
  };
};

/** Dias que faltam até a data (arredonda para cima; 0 = termina hoje). Sem data: null. */
export const daysUntil = (iso: string | null): number | null => {
  if (!iso) return null;
  const ms = Date.parse(iso) - Date.now();
  if (Number.isNaN(ms)) return null;
  return Math.max(0, Math.ceil(ms / 86_400_000));
};

const RETRY_DELAY_MS = 800;

/**
 * Lê o plano no banco (uma nova tentativa se falhar).
 * `data: null` = o banco respondeu que esta sessão não vê o plano desse escritório (ex.: convite revogado).
 * Falha de leitura: `success: false` com a reserva em `data` — o PlanContext mantém o plano que já tinha e só usa a
 * reserva quando ainda não havia nenhum (nunca tranca a tela por uma falha momentânea).
 */
// Modo API: a mesma funcao do banco (get_office_plan), pela rota /me/plan. Sem `office_id` e o escritorio da pessoa; com ele, o de um projeto em que ela e
// convidada ativa (o portal). `null` = a sessao nao ve o plano desse escritorio. A forma e a mesma da RPC, entao fromDb nao muda.
const readPlanViaApi = async (officeId: string): Promise<{ data: unknown; error: { message: string } | null }> => {
  const res = await api.get<unknown>('/api/v1/me/plan', { office_id: officeId });
  return res.success ? { data: res.data ?? null, error: null } : { data: null, error: { message: res.error || 'erro ao ler o plano' } };
};

const readOfficePlan = async (officeId: string): Promise<{ success: boolean; data: OfficePlan | null; error?: string }> => {
  let lastError = '';
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
    const { data, error } = await readPlanViaApi(officeId);
    if (!error) {
      if (data === null || data === undefined) return { success: true, data: null };
      const plan = fromDb(officeId, data as DbPlan);
      if (plan) return { success: true, data: plan };
      lastError = 'plano desconhecido devolvido pelo banco';
      break;
    }
    lastError = error.message;
  }
  console.error('❌ planService.getOfficePlan:', lastError);
  return { success: false, data: build(officeId, DEFAULT_PLAN, 'fallback'), error: lastError };
};

export const planService = {
  /** O plano de um escritório (função `get_office_plan` do banco). Sem escritório devolve o plano padrão. */
  async getOfficePlan(officeId: string | null | undefined): Promise<{ success: boolean; data: OfficePlan | null; error?: string }> {
    // O override de teste vale para qualquer plano lido neste navegador (inclusive o do portal), com os limites
    // do catálogo do plano escolhido — assim dá para testar os limites de usuários e convidados
    const override = readTestOverride();
    if (override) return { success: true, data: build(officeId ?? null, override, 'test') };
    if (!officeId) return { success: true, data: build(null, DEFAULT_PLAN, 'fallback') };
    return readOfficePlan(officeId);
  },

  /** O plano de vários escritórios de uma vez (o portal lista projetos de escritórios diferentes). */
  async getOfficePlans(officeIds: string[]): Promise<{ success: boolean; data: Map<string, OfficePlan>; error?: string }> {
    const ids = Array.from(new Set(officeIds));
    const results = await Promise.all(ids.map((id) => planService.getOfficePlan(id)));
    const map = new Map<string, OfficePlan>();
    results.forEach((res, i) => { if (res.data) map.set(ids[i], res.data); });
    const failed = results.find((res) => !res.success);
    return failed ? { success: false, data: map, error: failed.error } : { success: true, data: map };
  },};
