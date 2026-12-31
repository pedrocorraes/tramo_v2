// Assinatura do escritorio. Sao duas APIs:
//  - a do Tramo (apiClient) so gera o link de uso unico (somente o Titular);
//  - a administrativa (/admin-api/v1/gestao) atende a tela: troca o codigo do link por uma sessao curta e usa o token.
// O token fica no sessionStorage da aba: sobrevive ao F5 e a ida e volta a pagina de pagamento, e acaba ao fechar a aba.

import { api } from '../lib/apiClient.ts';

/** Versao dos Termos registrada no aceite. Trocar quando o texto publicado mudar. */
export const TERMS_VERSION = 'minuta-2026-12';

const ADMIN_API_URL: string = String(
  import.meta.env.VITE_ADMIN_API_URL ?? (import.meta.env.DEV ? 'http://127.0.0.1:9300/admin-api/v1' : '/admin-api/v1'),
).replace(/\/+$/, '');

const STORE_KEY = 'tramo:gestao';

export type Cycle = 'monthly' | 'annual';
export type PaymentMethod = 'card' | 'pix' | 'boleto';

export interface Installment { n: number; first_cents: number; other_cents: number }
export interface Installments { max: number; options: Installment[] }

export interface CatalogPlan {
  code: string;
  name: string;
  version: number;
  prices: { monthly: number | null; annual: number | null };
  annual_installments: Installments | null;
  resources: { features: Record<string, boolean>; limits: Record<string, number | null> };
  fits_team: boolean;
}

export interface Catalog {
  current_plan: string | null;
  team: { active_users: number; storage_gb_used: number };
  plans: CatalogPlan[];
  /** as formas de pagamento ligadas no painel administrativo */
  payment_methods?: PaymentMethod[];
  /** dias para desistir da primeira compra com o dinheiro de volta (0 = este escritorio nao tem esse direito) */
  refund_days?: number;
  /** os nomes das funcoes como estao no painel administrativo */
  features?: Array<{ key: string; label: string; description: string }>;
}

export interface OpenInvoice {
  id: string;
  kind: string;
  status: string;
  due_date: string;
  principal_cents: number;
  discount_cents: number;
  /** Mercado Pago em modo de teste (homologacao): paga-se com o comprador de teste, em janela anonima */
  test_payment?: boolean;
}

export interface Subscription {
  id: number;
  status: 'pending' | 'active' | 'past_due' | 'suspended' | 'canceled';
  plan: { code: string; name: string; version: number };
  cycle: Cycle;
  price_cents: number;
  payment_method: PaymentMethod;
  installments: number;
  charge_mode: string;
  period_end: string | null;
  next_charge_date: string | null;
  cancel_at_period_end: boolean;
  coupon: { code: string; duration: string; charges_left: number | null } | null;
  scheduled_change: { effective_at: string; new_price_cents: number | null } | null;
  open_invoice: OpenInvoice | null;
}

export interface Invoice {
  id: string;
  kind: string;
  status: string;
  due_date: string;
  principal_cents: number;
  discount_cents: number;
  fee_cents: number | null;
  interest_cents: number | null;
  paid_cents: number | null;
  paid_at: string | null;
  receipt_url: string | null;
  /** o link de pagamento ja criado, so enquanto a cobranca esta em aberto */
  open_checkout?: { url: string | null; expires_at: string } | null;
}

export interface TaxInvoice {
  id: number;
  invoice_id: string;
  status: string;
  number: string | null;
  amount_cents: number;
  issued_at: string | null;
  pdf_url: string | null;
}

export interface Checkout { url: string | null; pix_code: string | null; boleto_line: string | null }

export interface CheckoutResult {
  amount_cents: number;
  fee_cents: number;
  interest_cents: number;
  checkout: Checkout;
}

/** Uma cobranca de renovacao, para a pagina de pagamento aberta pelo link do e-mail. */
export interface PaymentPage {
  id: string;
  status: string;
  /** false: ja paga ou cancelada, nao ha o que pagar */
  open: boolean;
  office: string;
  plan: string;
  cycle: Cycle;
  due_date: string;
  period_start: string | null;
  period_end: string | null;
  principal_cents: number;
  discount_cents: number;
  /** o valor de hoje, com multa e juros se estiver vencida */
  amount_cents: number;
  fee_cents: number;
  interest_cents: number;
  days_late: number;
  payment_method: PaymentMethod;
  payment_methods: PaymentMethod[];
  /** so no plano anual */
  installments: Installments | null;
}

export interface CouponPreview {
  code: string;
  price_cents: number;
  discount_cents: number;
  first_charge_cents: number;
  duration: 'once' | 'repeating' | 'forever';
  duration_charges: number | null;
  installments?: Installments;
}

export interface CancelPreview {
  kind: 'pending' | 'withdrawal' | 'monthly' | 'annual';
  refund_cents: number;
  access_until: string;
  fee_cents?: number;
}

export interface GestaoSession {
  token: string;
  office: { name: string };
  user: { name: string; email: string };
}

export interface Result<T> { data?: T; error?: string; code?: string; status: number }

export function readGestaoSession(): GestaoSession | null {
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as GestaoSession) : null;
  } catch {
    return null;
  }
}

export function clearGestaoSession(): void {
  try {
    sessionStorage.removeItem(STORE_KEY);
  } catch {
    /* sem armazenamento */
  }
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown, token?: string, area = 'gestao', keepalive = false): Promise<Result<T>> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const res = await fetch(`${ADMIN_API_URL}/${area}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      // o aviso que sai junto com a pessoa precisa terminar depois de a tela fechar
      keepalive,
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.success) return { status: res.status, data: json.data as T };
    return { status: res.status, code: json?.code, error: json?.error || 'Não foi possível falar com a assinatura. Tente de novo em instantes.' };
  } catch {
    return { status: 0, code: 'NETWORK', error: 'Sem conexão. Confira a internet e tente de novo.' };
  }
}

/** A pagina de pagamento da renovacao: sem login, a chave e o id da cobranca que veio no e-mail. */
export const paymentPage = {
  load: (id: string) => call<PaymentPage>('GET', `/${encodeURIComponent(id)}`, undefined, undefined, 'pagamento'),
  pay: (id: string, method: PaymentMethod, installments: number) =>
    call<CheckoutResult>('POST', `/${encodeURIComponent(id)}/pagar`, { payment_method: method, installments }, undefined, 'pagamento'),
};

export const paymentPageUrl = (invoiceId: string) => `/assinatura?pagar=${encodeURIComponent(invoiceId)}`;

// O codigo vale uma vez: o React em modo estrito chama o efeito duas vezes, entao a troca e guardada por codigo.
const exchanges = new Map<string, Promise<Result<GestaoSession>>>();

export function exchangeCode(code: string): Promise<Result<GestaoSession>> {
  let pending = exchanges.get(code);
  if (!pending) {
    pending = call<GestaoSession>('POST', '/sessao', { code }).then((r) => {
      if (r.data) {
        try {
          sessionStorage.setItem(STORE_KEY, JSON.stringify(r.data));
        } catch {
          /* sem armazenamento: vale enquanto a tela estiver aberta */
        }
      }
      return r;
    });
    exchanges.set(code, pending);
  }
  return pending;
}

export const gestao = (token: string) => ({
  /** Quanto tempo na tela e se escolheu algo (docs/METRICAS.md). Uma falha aqui nunca aparece para a pessoa. */
  visit: (seconds: number, chose: boolean, open: boolean) =>
    call<unknown>('POST', '/visita', { seconds, chose, open }, token, 'gestao', true),
  catalog: () => call<Catalog>('GET', '/catalogo', undefined, token),
  subscription: () => call<Subscription | null>('GET', '/assinatura', undefined, token),
  invoices: () => call<Invoice[]>('GET', '/cobrancas', undefined, token),
  taxInvoices: () => call<TaxInvoice[]>('GET', '/notas-fiscais', undefined, token),
  coupon: (code: string, planCode: string, cycle: Cycle) =>
    call<CouponPreview>('POST', '/cupom', { code, plan_code: planCode, cycle }, token),
  contract: (body: {
    plan_code: string;
    cycle: Cycle;
    payment_method: PaymentMethod;
    installments: number;
    accept_terms: boolean;
    terms_version: string;
    coupon_code?: string;
    // checkout null: o cupom cobriu o valor inteiro, a assinatura ja esta ativa e nao ha o que pagar agora
  }) => call<{ checkout: CheckoutResult | null; invoice: { period_end: string | null } }>('POST', '/contratar', body, token),
  pay: (invoiceId: string) => call<CheckoutResult>('POST', `/cobrancas/${invoiceId}/pagar`, {}, token),
  cancelPreview: () => call<CancelPreview>('GET', '/cancelamento', undefined, token),
  /** O motivo e opcional e nunca impede o cancelamento. */
  cancel: (why?: { reason: string; note: string }) => call<CancelPreview>('POST', '/cancelar', why ?? {}, token),
});

/**
 * Pede o link de uso unico a API do Tramo e abre a tela da assinatura. Devolve a falha, se houver. `document`: o CPF ou
 * CNPJ do escritorio, quando a API disse que falta (OFFICE-DOCUMENT); ela confere e grava no cadastro.
 */
export async function openSubscriptionScreen(document?: string): Promise<{ code?: string; message: string } | null> {
  const r = await api.post<{ url: string }>('/api/v1/subscription/management-link', document ? { document } : {});
  if (!r.success || !r.data?.url) return { code: r.code, message: r.error || 'Não foi possível abrir a assinatura agora.' };
  window.location.assign(r.data.url);
  return null;
}
