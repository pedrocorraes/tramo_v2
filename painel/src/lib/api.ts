// Cliente único da tramo-admin. Toda chamada ao servidor passa por aqui.
//
// - O token fica SÓ em memória (decisão do README da tramo-admin): fechar a aba ou recarregar a página sai do painel.
// - Resposta de sucesso: {success: true, data}. Erro: {success: false, error, code, request_id}; o `error` já vem em
//   português e pode ir direto para a tela, o `code` decide o que fazer.
// - Dinheiro vem em centavos (inteiro). Datas, em UTC no formato AAAA-MM-DDTHH:MM:SSZ.

const BASE = (import.meta.env.VITE_ADMIN_API_URL || '/admin-api/v1').replace(/\/+$/, '');

/** O medidor de desempenho é outro programa, no mesmo domínio da API (lib/medidor.ts). */
export const ENDERECO_DO_MEDIDOR = (import.meta.env.VITE_MEDIDOR_URL || BASE.replace(/\/admin-api\/v1$/, '/medidor/v1')).replace(/\/+$/, '');

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;
  readonly retryAfter?: number;

  constructor(status: number, code: string, message: string, requestId?: string, retryAfter?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.retryAfter = retryAfter;
  }
}

let token: string | null = null;
let aoPerderSessao: (() => void) | null = null;
let aoExigirDuasEtapas: (() => void) | null = null;

export function setToken(valor: string | null): void {
  token = valor;
}

/** Chamado uma vez quando a API diz que a sessão acabou (401 SESSION) com alguém logado. */
export function setSessionLostHandler(fn: (() => void) | null): void {
  aoPerderSessao = fn;
}

/** Chamado quando a API recusa porque o painel passou a exigir a confirmação em duas etapas e a pessoa ainda não ligou. */
export function setTwoFactorRequiredHandler(fn: (() => void) | null): void {
  aoExigirDuasEtapas = fn;
}

interface Envelope<T> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
  request_id?: string;
}

async function request<T>(method: string, path: string, opts: { body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method,
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
      cache: 'no-store',
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ApiError(
      0,
      'NETWORK',
      'Não consegui falar com o servidor do painel. Tente de novo em instantes; se continuar, avise quem cuida do servidor.',
    );
  }

  let json: Envelope<T> | null = null;
  try {
    json = (await res.json()) as Envelope<T>;
  } catch {
    json = null;
  }

  if (!res.ok || !json || json.success === false) {
    const retry = Number(res.headers.get('Retry-After'));
    const err = new ApiError(
      res.status,
      json?.code ?? (res.status === 0 ? 'NETWORK' : 'HTTP'),
      json?.error ?? `O servidor respondeu com erro ${res.status}.`,
      json?.request_id,
      Number.isFinite(retry) && retry > 0 ? retry : undefined,
    );
    if (res.status === 401 && err.code === 'SESSION' && token) aoPerderSessao?.();
    if (err.code === 'TWO-FACTOR-SETUP-REQUIRED' && token) aoExigirDuasEtapas?.();
    throw err;
  }
  return json.data as T;
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) => request<T>('GET', path, { signal }),
  post: <T>(path: string, body?: unknown, signal?: AbortSignal) => request<T>('POST', path, { body: body ?? {}, signal }),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, { body }),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, { body }),
  delete: <T>(path: string) => request<T>('DELETE', path),
};

/* ------------------------------------------------------------------------------------------------------------------ */
/* Tipos do que a API devolve (README da tramo-admin, "Como o catálogo funciona")                                      */
/* ------------------------------------------------------------------------------------------------------------------ */

export interface LoginResult {
  token: string;
  token_type: 'Bearer';
  expires_at: string;
  idle_timeout_minutes: number;
  /** must_change_password: entrou com senha temporária; até trocar, só a troca de senha funciona (403 PASSWORD-CHANGE-REQUIRED). */
  /** must_setup_two_factor: o painel exige a confirmação em duas etapas; até ligar, só as rotas de ligar funcionam. */
  user: { id: number; username: string; display_name: string; must_change_password: boolean; must_setup_two_factor?: boolean };
}

/** Senha certa, falta o código do celular: o bilhete vale 5 minutos e só serve para `loginCode`. */
export interface LoginComCodigo {
  two_factor_required: true;
  ticket: string;
}

export interface Prices {
  monthly: number | null;
  annual: number | null;
}

/** O vínculo de um ciclo com o serviço do Bling, como o Bling respondeu na consulta do cadastro. */
export interface VinculoBling {
  sku: string;
  bling_id: string | null;
  /** O nome do serviço no Bling. */
  name: string;
  /** Quando o Bling foi consultado; vazio = vínculo antigo, nunca conferido. */
  verified_at: string | null;
}

export interface Plan {
  code: string;
  name: string;
  kind: 'plan' | 'pack';
  sort: number;
  on_sale: boolean;
  is_trial_plan: boolean;
  /** O serviço de cada ciclo no Bling (o SKU), para a nota fiscal. Null = ainda não informado. */
  bling_skus: { monthly: VinculoBling | null; annual: VinculoBling | null };
  /** Pacote: os planos em que ele pode ser comprado. */
  targets: string[];
  published: { number: number; published_at: string; prices: Prices } | null;
  draft: { number: number; created_at: string } | null;
  /** À venda de verdade: marcado como à venda E com versão publicada. */
  sellable: boolean;
}

export interface VersionResource {
  key: string;
  label: string;
  /** O que é, em uma frase. */
  description: string;
  kind: 'feature' | 'limit';
  unit: string;
  /** Limite sem registro = indefinido (impede publicar). Função sempre vem definida. */
  defined: boolean;
  enabled: boolean | null;
  value: number | null;
  unlimited: boolean | null;
}

export interface VersionSummary {
  number: number;
  status: 'draft' | 'published' | 'retired';
  note: string | null;
  created_by: string | null;
  created_at: string;
  published_by: string | null;
  published_at: string | null;
  retired_at: string | null;
  prices: Prices;
}

export interface Version extends VersionSummary {
  plan: { code: string; name: string; kind: 'plan' | 'pack' };
  resources: VersionResource[];
}

/* ---- publicação: o que muda, o que impede, o que se escolhe (README, "O impacto" e "Publicar") ---- */

export type Efeito = 'immediately' | 'renewal_after_notice' | 'next_renewal' | 'new_sales_only';
export type PoliticaDePublicacao = 'renewal' | 'keep_existing';

export interface MudancaDoImpacto {
  type: 'price' | 'feature' | 'limit';
  key: string;
  effect: Efeito;
  /** Texto pronto em português: mostrar como está. */
  message: string;
  from: number | boolean | null;
  to: number | boolean | null;
  label?: string;
}

export interface AvisoDoImpacto {
  code: string;
  message: string;
  /** Recursos envolvidos (LIMIT_UNDEFINED, LOWER_PLAN_HAS). */
  resources?: string[];
  plan?: string;
  /** BLING_SKU_MISSING: o ciclo que está sem SKU. */
  cycle?: 'monthly' | 'annual';
}

export interface Impact {
  plan: { code: string; name: string; kind: 'plan' | 'pack' };
  draft_number: number;
  published_number: number | null;
  first_publication: boolean;
  changes: MudancaDoImpacto[];
  summary: Record<Efeito, number>;
  requires_notice: boolean;
  notice_days: { minimum: number; default: number; keep_existing_default: boolean };
  affected_subscriptions: number;
  subscriptions_tracked: boolean;
  /** Não impedem: mostrar e deixar seguir. */
  warnings: AvisoDoImpacto[];
  /** Impedem a publicação. */
  blocking: AvisoDoImpacto[];
  can_publish: boolean;
}

export interface PublishBody {
  policy?: PoliticaDePublicacao;
  notice_days?: number;
  note?: string;
}

export interface PublishResult {
  plan: string;
  number: number;
  published_at: string;
  publication_id: number;
  policy: PoliticaDePublicacao;
  notice_days: number;
  previous_number: number | null;
  impact: Impact;
}

export interface SyncResult {
  event_id: string;
  status: 'delivered' | 'pending' | 'failed';
}

/** Corpo do PATCH do rascunho: tudo opcional, mas o pedido é tudo-ou-nada. */
export interface DraftPatch {
  note?: string;
  /** Centavos; null retira o ciclo. */
  prices?: { monthly?: number | null; annual?: number | null };
  resources?: Array<{ key: string; enabled?: boolean; value?: number; unlimited?: boolean; unset?: boolean }>;
}

export interface PlanPatch {
  name?: string;
  sort?: number;
  on_sale?: boolean;
  is_trial_plan?: boolean;
  /** Só o ciclo enviado muda; texto vazio ou null tira o SKU do ciclo. O servidor consulta o Bling. */
  bling_skus?: { monthly?: string | null; annual?: string | null };
}

export interface NovoPlano {
  code: string;
  name: string;
  kind: 'plan' | 'pack';
  bling_skus: { monthly?: string | null; annual?: string | null };
}

/** O resultado da consulta de um SKU no Bling (só leitura). */
export interface ConsultaSku {
  sku: string;
  found: boolean;
  name: string;
  /** S = serviço; só serviço emite nota de serviço. */
  kind: string;
  service_list: string;
  /** Preço de venda cadastrado no Bling, em centavos; 0 = sem preço. */
  price_cents: number;
  /** Quem já usa este SKU (outro plano ou pacote), ou null. */
  taken_by: { plan: string; cycle: 'monthly' | 'annual' } | null;
  /** Existe no Bling, mas está inativo lá. */
  inactive: boolean;
  /** Existe no Bling, é serviço, está ativo e ninguém usa. */
  usable: boolean;
}

/** A conexão da tramo-admin com o Bling (só leitura). Nunca traz token. */
export interface BlingEstado {
  /** real: consulta o Bling de verdade; sim: o simulador (só SKUs que começam com SIM-). */
  lookup: 'real' | 'sim';
  configured: boolean;
  connected: boolean;
  expires_at: string | null;
  refresh_expires_at: string | null;
  connected_by: string | null;
  connected_at: string | null;
}

/** O link de redirecionamento a cadastrar no aplicativo do Bling: a própria API recebe a volta e conclui a conexão. */
export const blingLinkDeRedirecionamento = () => new URL(`${BASE}/integracoes/bling/callback`, window.location.origin).href;

/** O pedido de venda de teste no Bling: só o pedido, sem nota, contas nem estoque. */
export interface PedidoDeTesteBling {
  id: number;
  status: 'sending' | 'created' | 'failed' | 'unknown' | 'deleted';
  plan_code: string;
  cycle: 'monthly' | 'annual';
  sku: string;
  product_name: string;
  amount_cents: number;
  bling_id: string;
  number: string;
  /** null = o Bling não respondeu a conferência. */
  has_invoice: boolean | null;
  error: string;
  created_by: string;
  created_at: string;
  deleted_at: string | null;
}
export type EstadoDoPedidoDeTeste = BlingEstado & { order: PedidoDeTesteBling | null };

/* ---- assinaturas e cobranças (README da tramo-admin, "Cobrança") ---- */

export type SituacaoAssinatura = 'pending' | 'active' | 'past_due' | 'suspended' | 'canceled';
export type FormaDePagamento = 'card' | 'pix' | 'boleto';

export interface NotaDaCobranca {
  id: number;
  status: 'pending' | 'issued' | 'canceled' | 'review' | 'failed';
  sent_to_city: boolean;
  number: string;
  issued_at: string | null;
  city_sent_at: string | null;
  last_error: string;
  /** espera alguém mandar emitir */
  awaiting_command?: boolean;
  /** nota do Bling simulado: não existe no Bling */
  simulated?: boolean;
}

/** Pedido de venda de teste que o pagamento cria no Bling, só na homologação. */
export interface PedidoDoPagamento {
  status: 'pending' | 'sending' | 'created' | 'failed' | 'unknown';
  number: string;
  error: string;
}

/** O que basta para saber em que passo uma cobrança está. */
export interface PassosDaCobranca {
  order?: PedidoDoPagamento | null;
  status: string;
  paid_at: string | null;
  /** O cupom cobriu o valor inteiro: nasce quitada, sem Mercado Pago e sem nota. */
  free: boolean;
  /** Quando a cobrança foi mandada ao Mercado Pago (o primeiro link). */
  checkout_sent_at: string | null;
  /** A nota fiscal do pagamento; null enquanto não há pagamento. */
  tax: NotaDaCobranca | null;
}

export interface AssinaturaDaLista {
  id: number;
  status: SituacaoAssinatura;
  tramo_office_id: string;
  office_name: string;
  plan_code: string;
  plan_name: string;
  plan_version: number;
  cycle: 'monthly' | 'annual';
  price_cents: number;
  payment_method: FormaDePagamento;
  period_start: string | null;
  period_end: string | null;
  cancel_at_period_end: boolean;
  past_due_since: string | null;
  last_invoice: (PassosDaCobranca & { id: string; due_date: string }) | null;
  created_at: string;
}

export interface CobrancaDaAssinatura extends PassosDaCobranca {
  /** O identificador público (UUID) da cobrança: é a referência no Mercado Pago. */
  id: string;
  kind: string;
  status: 'pending' | 'overdue' | 'paid' | 'canceled' | 'refunded' | 'partially_refunded' | string;
  due_date: string;
  period_start: string | null;
  period_end: string | null;
  principal_cents: number;
  fee_cents: number;
  interest_cents: number;
  paid_cents: number | null;
  paid_at: string | null;
  refunded_cents: number;
  financing_cents: number;
  mp_payment_id: string | null;
  attempts: number;
  charge_mode: string;
  payment_method: FormaDePagamento;
  installments: number;
  /** Desconto de cupom nesta cobrança (principal_cents já vem com ele descontado). */
  discount_cents: number;
  coupon_code: string | null;
  /** Renovação em aberto: a página em que o cliente escolhe como pagar (a mesma do e-mail). */
  pay_url: string | null;
  /** O link de pagamento mais recente; só existe enquanto a cobrança está em aberto. */
  checkout: { url: string; amount_cents: number; expires_at: string | null } | null;
}

export interface Assinatura {
  id: number;
  status: SituacaoAssinatura;
  cycle: 'monthly' | 'annual';
  price_cents: number;
  payment_method: FormaDePagamento;
  installments: number;
  charge_mode: string;
  period_start: string | null;
  period_end: string | null;
  cancel_at_period_end: boolean;
  cancel_reason: string | null;
  past_due_since: string | null;
  started_at: string | null;
  canceled_at: string | null;
  suspended_at: string | null;
  created_at: string;
  customer: { id: number; tramo_office_id: string; name: string; owner_name: string; owner_email: string; document: string; trial_ends_at: string | null };
  plan: { code: string; name: string; version: number; version_id: number };
  /** O cupom usado ao contratar (null = sem cupom). */
  coupon: CupomDaAssinatura | null;
  invoices: CobrancaDaAssinatura[];
  events: Array<{ at: string; kind: string; detail: unknown }>;
  tax_invoices: Array<{ id: number; status: string; amount_cents: number; number: string | null; competence: string | null; attempts: number; last_error: string | null; pdf_url: string | null; sent_to_city: boolean; awaiting_command?: boolean; simulated?: boolean }>;
  refunds: Array<{ id: number; reason: string; status: string; amount_cents: number; mp_payment_id: string; error: string | null; requested_by: string | null; created_at: string }>;
  license: unknown;
}

/* ---- cupons de desconto (README da tramo-admin, "Cupons") ---- */

export type DuracaoDoCupom = 'once' | 'repeating' | 'forever';
export type SituacaoDoCupom = 'active' | 'inactive' | 'scheduled' | 'expired' | 'exhausted';

export interface CupomDaAssinatura {
  id: number;
  code: string;
  description: string;
  kind: 'percent' | 'fixed';
  percent: number | null;
  amount_cents: number | null;
  duration: DuracaoDoCupom;
  duration_charges: number | null;
  /** Cobranças que já tiveram o desconto. */
  charges_used: number;
  /** Quantas ainda terão; null = para sempre. */
  charges_left: number | null;
}

export interface Cupom {
  id: number;
  code: string;
  description: string;
  kind: 'percent' | 'fixed';
  percent: number | null;
  amount_cents: number | null;
  duration: DuracaoDoCupom;
  duration_charges: number | null;
  for_monthly: boolean;
  for_annual: boolean;
  /** Dias (AAAA-MM-DD), inclusive; null = sem data. */
  valid_from: string | null;
  valid_until: string | null;
  max_redemptions: number | null;
  active: boolean;
  /** Vazio = vale em todos os planos. */
  plans: Array<{ code: string; name: string }>;
  /** Usos que valem (sem os devolvidos). */
  redemptions: number;
  /** Usos cuja assinatura chegou a ser paga. */
  paid_redemptions: number;
  /** Desconto dado em cobranças pagas. */
  discount_given_cents: number;
  state: SituacaoDoCupom;
  created_at: string;
  created_by: string;
  updated_at?: string;
  updated_by?: string;
  uses?: UsoDeCupom[];
}

export interface UsoDeCupom {
  subscription_id: number;
  office_name: string;
  plan_code: string;
  plan_name: string;
  cycle: 'monthly' | 'annual';
  subscription_status: SituacaoAssinatura;
  redeemed_at: string;
  /** Contratação que nunca foi paga: o uso voltou a valer. */
  released_at: string | null;
  charges_used: number;
  discount_given_cents: number;
}

export interface NovoCupom {
  code: string;
  description?: string;
  kind: 'percent' | 'fixed';
  percent?: number;
  amount_cents?: number;
  duration: DuracaoDoCupom;
  duration_charges?: number;
  for_monthly?: boolean;
  for_annual?: boolean;
  valid_from?: string | null;
  valid_until?: string | null;
  max_redemptions?: number | null;
  active?: boolean;
  plan_codes?: string[];
}
export type MudancaDeCupom = Partial<Pick<NovoCupom, 'description' | 'for_monthly' | 'for_annual' | 'valid_from' | 'valid_until' | 'max_redemptions' | 'active' | 'plan_codes'>>;

export const listCoupons = (signal?: AbortSignal) => api.get<Cupom[]>('/coupons', signal);
export const getCoupon = (id: number, signal?: AbortSignal) => api.get<Cupom>(`/coupons/${id}`, signal);
export const createCoupon = (body: NovoCupom) => api.post<Cupom>('/coupons', body);
export const updateCoupon = (id: number, body: MudancaDeCupom) => api.patch<Cupom>(`/coupons/${id}`, body);

export interface EstadoDaCobranca {
  billing: boolean;
  /** Fora de produção: existem o simulador e a criação de assinatura de teste. */
  simulation: boolean;
  mercadopago_live: boolean;
}

export interface AssinaturaDeTeste {
  subscription: { id: number; plan: string; cycle: string; status: string };
  invoice: { id: string };
  checkout: { checkout: { url: string } };
  test_office: { tramo_office_id: string; office_name: string; owner_email: string };
}

export interface Conferencia {
  invoice_id: string;
  /** Quantos pagamentos o Mercado Pago tem para esta cobrança. */
  payments: number;
  results: Array<{ result: string; payment_id: string }>;
}

export interface LinkDePagamento {
  amount_cents: number;
  checkout: { url: string; expires_at: string | null };
}

/* ---- auditoria e configurações (README da tramo-admin, "Configurações" e "Auditoria") ---- */

export interface RegistroDeAuditoria {
  id: number;
  at: string;
  username: string;
  action: string;
  entity: string | null;
  entity_id: string | null;
  ip: string | null;
  detail: unknown;
}

export interface RegraDeParcelamento {
  id: number;
  max_installments: number;
  min_installment_cents: number;
  valid_from: string;
  created_by?: string;
  created_at?: string;
  in_force?: boolean;
}

export interface Parcelamento {
  /** A regra que vale agora; null = nenhuma (só 1 parcela). */
  current: RegraDeParcelamento | null;
  rules: RegraDeParcelamento[];
}

export interface Configuracao {
  key: string;
  label: string;
  description: string;
  type: 'integer' | 'boolean' | 'integer_list';
  /** bps (centésimos de por cento: 200 = 2%), dias, centavos ou vazio. */
  unit: string;
  min?: number;
  max?: number;
  default: number | boolean | number[];
  value: number | boolean | number[];
  is_default: boolean;
  updated_at: string | null;
  updated_by: string | null;
}

export interface Empresa {
  legal_name: string;
  trade_name: string;
  cnpj: string;
  email_contact: string;
  email_support: string;
  email_privacy: string;
  dpo_name: string;
  phone: string;
  address_street: string;
  address_city: string;
  address_state: string;
  address_zip: string;
  updated_at: string | null;
  updated_by: string | null;
  /** Campos obrigatórios ainda em branco. */
  missing: string[];
  complete: boolean;
}
export type CampoDaEmpresa = Exclude<keyof Empresa, 'updated_at' | 'updated_by' | 'missing' | 'complete'>;

/* ---- integrações (Mercado Pago, Bling, NFS-e, e-mail) ---- */

export type AmbienteDeIntegracao = 'simulado' | 'homologacao' | 'producao';

export interface CampoDeIntegracao {
  key: string;
  label: string;
  help: string;
  /** money: guardado em centavos; a tela mostra e recebe em reais. */
  kind: 'text' | 'url' | 'number' | 'bool' | 'email' | 'money';
  secret: boolean;
  required: boolean;
  default: string;
  /** null = vale nos dois ambientes; senão o campo só existe nesse (ex.: usuários de teste, só em homologação). */
  only_environment: 'homologacao' | 'producao' | null;
  /** Agrupa os campos na tela ("Credenciais da aplicação", "Usuários de teste"). */
  section: string;
  /** Segredo que pode ser mostrado a pedido (senhas dos usuários de teste); fica registrado na auditoria. */
  revealable: boolean;
}
/** O que está preenchido de um campo: segredo nunca vem, só se está preenchido e os 4 últimos caracteres. */
export interface ValorDeCampo {
  set: boolean;
  value?: string;
  hint?: string;
}
export interface Integracao {
  provider: string;
  label: string;
  description: string;
  environment: AmbienteDeIntegracao;
  /** true = ainda usa as variáveis do servidor (.env); salvar aqui passa a guardar no painel. */
  legacy: boolean;
  allowed_environments: AmbienteDeIntegracao[];
  /** true = "produção" está gravada, mas este servidor não é o de produção: a integração fica no simulado. */
  production_blocked: boolean;
  fields: CampoDeIntegracao[];
  values: Record<'homologacao' | 'producao', Record<string, ValorDeCampo>>;
  /** Campos obrigatórios ainda vazios, por ambiente. */
  missing: Record<'homologacao' | 'producao', string[]>;
  /** Só no e-mail, que não tem ambiente para escolher: caixa de testes, produção ou simulado (desenvolvimento). */
  email_mode?: 'mailpit' | 'producao' | 'simulado';
  email_ready?: boolean;
  /** Conta de envio que o servidor já tem no .env ("usuario em servidor"); '' se nenhuma. */
  server_account?: string;
}
export interface ResumoDeIntegracao {
  provider: string;
  label: string;
  description: string;
  environment: AmbienteDeIntegracao;
  legacy: boolean;
  missing: string[];
  email_mode?: 'mailpit' | 'producao' | 'simulado';
}

export const listIntegrations = (signal?: AbortSignal) => api.get<ResumoDeIntegracao[]>('/integrations', signal);
export const getIntegration = (provider: string, signal?: AbortSignal) => api.get<Integracao>(`/integrations/${encodeURIComponent(provider)}`, signal);
export const putIntegrationValues = (provider: string, env: 'homologacao' | 'producao', values: Record<string, string | null>) =>
  api.put<Integracao>(`/integrations/${encodeURIComponent(provider)}/values/${env}`, { values });
export const revealIntegrationValue = (provider: string, env: 'homologacao' | 'producao', key: string) =>
  api.post<{ key: string; value: string }>(`/integrations/${encodeURIComponent(provider)}/values/${env}/${encodeURIComponent(key)}/reveal`);
export const putIntegrationEnvironment =(provider: string, environment: AmbienteDeIntegracao, confirmProduction = false) =>
  api.put<Integracao>(`/integrations/${encodeURIComponent(provider)}/environment`, { environment, confirm_production: confirmProduction });
export interface PreviaDaNota {
  /** tax_invoice = a nota mais recente de verdade; sample = um exemplo (ainda não há nota). */
  source: 'tax_invoice' | 'sample';
  reference: string;
  environment: AmbienteDeIntegracao;
  max_cents: string;
  amount_cents: number;
  /** true = esta nota passaria do valor máximo do ambiente e NÃO sairia. */
  blocked: boolean;
  body: unknown;
}
export const previewNfse = (signal?: AbortSignal) => api.get<PreviaDaNota>('/integrations/nfse/preview', signal);
export const testIntegration = (provider: string) =>
  api.post<{ ok: boolean | null; message: string }>(`/integrations/${encodeURIComponent(provider)}/test`);

/* ---- modelos dos e-mails de cobrança ---- */

export interface VariavelDeEmail {
  name: string;
  label: string;
}

export interface ModeloDeEmail {
  kind: string;
  label: string;
  /** Quando este e-mail é enviado, em português. */
  sent_when: string;
  variables: VariavelDeEmail[];
  subject: string;
  /** false = alguém já editou; true = ainda é o modelo de fábrica. */
  is_default: boolean;
  updated_at: string | null;
  updated_by: string | null;
}
export interface ModeloDeEmailCompleto extends ModeloDeEmail {
  html: string;
}
export interface PreviaDeEmail {
  subject: string;
  html: string;
  /** Se o modelo em edição tem problema (variável que não existe, script...), o motivo; vazio = pode gravar. */
  warning: string;
}

export const listEmailTemplates = (signal?: AbortSignal) => api.get<ModeloDeEmail[]>('/email-templates', signal);
export const getEmailTemplate = (kind: string, signal?: AbortSignal) => api.get<ModeloDeEmailCompleto>(`/email-templates/${encodeURIComponent(kind)}`, signal);
export const putEmailTemplate = (kind: string, body: { subject: string; html: string }) =>
  api.put<ModeloDeEmailCompleto>(`/email-templates/${encodeURIComponent(kind)}`, body);
export const resetEmailTemplate = (kind: string) => api.post<ModeloDeEmailCompleto>(`/email-templates/${encodeURIComponent(kind)}/reset`);
export const previewEmailTemplate = (kind: string, body: { subject: string; html: string }, signal?: AbortSignal) =>
  api.post<PreviaDeEmail>(`/email-templates/${encodeURIComponent(kind)}/preview`, body, signal);

/** `from` e `to`: dias AAAA-MM-DD, os dois incluídos. */
export const listAudit = (f: { username?: string; action?: string; from?: string; to?: string; before?: number }, signal?: AbortSignal) => {
  const p = new URLSearchParams({ limit: '100' });
  if (f.username) p.set('username', f.username);
  if (f.action) p.set('action', f.action);
  if (f.from) p.set('from', f.from);
  if (f.to) p.set('to', f.to);
  if (f.before) p.set('before_id', String(f.before));
  return api.get<RegistroDeAuditoria[]>(`/audit?${p.toString()}`, signal);
};
export const getInstallmentRules = (signal?: AbortSignal) => api.get<Parcelamento>('/installment-rules', signal);
export const createInstallmentRule = (body: { max_installments: number; min_installment_cents: number; valid_from?: string }) =>
  api.post<Parcelamento>('/installment-rules', body);
export const listSettings = (signal?: AbortSignal) => api.get<Configuracao[]>('/settings', signal);
/** Só as chaves enviadas mudam; null volta ao padrão. Tudo ou nada. */
export const patchSettings = (body: Record<string, number | boolean | number[] | null>) => api.patch<Configuracao[]>('/settings', body);
export const getCompany = (signal?: AbortSignal) => api.get<Empresa>('/company', signal);
export const putCompany = (body: Partial<Record<CampoDaEmpresa, string>>) => api.put<Empresa>('/company', body);

export type TipoDeDestino = 'sftp' | 'ftps' | 'b2';
export type TipoDeDado = 'database' | 'files' | 'redis';
export type Frequencia = 'daily' | 'weekly' | 'monthly';

export interface DestinoDoBackup {
  id: number;
  name: string;
  type: TipoDeDestino;
  host: string;
  port: number;
  username: string;
  folder: string;
  bucket: string;
  key_id: string;
  /** FTP com TLS: o certificado próprio do servidor, confirmado por quem cadastrou. Vazio = certificado comum. */
  cert_pin: string;
  updated_at: string;
  updated_by: string | null;
}

export interface ExecucaoDoBackup {
  id: number;
  item: TipoDeDado | '';
  started_at: string;
  status: 'ok' | 'local' | 'failed';
  file_name: string;
  size_bytes: number;
  sent: boolean;
  protected: boolean;
  error: string;
}

export interface RegraDoBackup {
  item: TipoDeDado;
  enabled: boolean;
  destination_id: number | null;
  frequency: Frequencia;
  keep_local_days: number;
  keep_remote_days: number;
}

/** O certificado que o servidor de destino apresentou, quando o teste parou nele. */
export interface CertificadoDoDestino {
  pin: string;
  sha256: string;
  name: string;
  /** AAAA-MM-DD */
  until: string;
}

/** Pedido do painel ao servidor: testar um destino ou copiar um tipo agora. */
export interface PedidoAoServidor {
  id: number;
  kind: 'test' | 'run';
  item: TipoDeDado | '';
  status: 'pending' | 'running' | 'ok' | 'failed';
  message: string;
  requested_by: string;
  requested_at: string;
  started_at: string | null;
  finished_at: string | null;
  certificate: CertificadoDoDestino | null;
}

export interface SituacaoDoTipo extends RegraDoBackup {
  /** O último "Fazer agora", se foi nas últimas 24 horas. */
  request: PedidoAoServidor | null;
  last_run: ExecucaoDoBackup | null;
  last_ok_at: string | null;
}

export interface PaginaDoBackup {
  items: SituacaoDoTipo[];
  destinations: DestinoDoBackup[];
  runs: ExecucaoDoBackup[];
  alert_email: string;
  password_on_server: boolean | null;
  /** O servidor já tem o programa que atende os pedidos do painel. */
  host_ready: boolean;
  email_real: boolean;
}

export type NovoDestino = Omit<DestinoDoBackup, 'id' | 'updated_at' | 'updated_by'> & { secret: string };

export const getBackup = (signal?: AbortSignal) => api.get<PaginaDoBackup>('/backup', signal);
export const putBackupRules = (body: { alert_email: string; items: RegraDoBackup[] }) => api.put<PaginaDoBackup>('/backup', body);
export const createBackupDestination = (body: NovoDestino) => api.post<PaginaDoBackup>('/backup/destinations', body);
export const updateBackupDestination = (id: number, body: NovoDestino) => api.put<PaginaDoBackup>(`/backup/destinations/${id}`, body);
/** Pede o teste do destino como está na tela; `id` só na edição (senha vazia usa a guardada). */
export const testBackupDestination = (body: NovoDestino & { id?: number }) => api.post<{ id: number }>('/backup/destinations/test', body);
export const getBackupRequest = (id: number, signal?: AbortSignal) => api.get<PedidoAoServidor>(`/backup/requests/${id}`, signal);
export const runBackupItem = (item: TipoDeDado) => api.post<PaginaDoBackup>(`/backup/items/${item}/run`, {});
export const deleteBackupDestination = (id: number) => api.delete<PaginaDoBackup>(`/backup/destinations/${id}`);

/* ------------------------------------------------------------------ onde ficam os arquivos dos clientes */

export type Bucket = 'project-files' | 'construction_media' | 'lancamento-anexos' | 'avatars' | 'logos';
export type Servico = 'r2' | 'b2' | 's3';
export type Transferencia = 'to_external' | 'to_disk' | 'delete_disk' | 'delete_external';

export interface Contagem {
  files: number;
  bytes: number;
  buckets: Partial<Record<Bucket, { files: number; bytes: number }>>;
  error?: undefined;
}

export interface PedidoDeTransferencia {
  id: number;
  direction: Transferencia;
  status: 'requested' | 'running' | 'done' | 'failed' | 'canceled';
  total_files: number;
  total_bytes: number;
  done_files: number;
  done_bytes: number;
  failed_files: number;
  error: string;
  requested_by: string | null;
  requested_at: string;
  finished_at: string | null;
}

export interface ConfigDoArmazenamento {
  provider: Servico;
  endpoint: string;
  region: string;
  bucket: string;
  prefix: string;
  key_id: string;
  has_secret: boolean;
  updated_at: string | null;
  updated_by: string | null;
}

export interface PaginaDosArquivos {
  mode: 'disk' | 'external';
  config: ConfigDoArmazenamento;
  locked: boolean;
  check: { pending: boolean; ok: boolean; done: boolean; message: string; at: string | null };
  usage: { disk: Contagem | null; external: Contagem | { error: string } | null; at: string | null };
  api_seen_at: string | null;
  api_online: boolean;
  transfers: PedidoDeTransferencia[];
  can: Record<Transferencia, boolean>;
  key_available: boolean;
}

export type NovoArmazenamento = Pick<ConfigDoArmazenamento, 'provider' | 'endpoint' | 'region' | 'bucket' | 'prefix' | 'key_id'> & { secret: string };

export const getStorage = (signal?: AbortSignal) => api.get<PaginaDosArquivos>('/storage', signal);
export const putStorage = (body: NovoArmazenamento) => api.put<PaginaDosArquivos>('/storage', body);
export const checkStorage = () => api.post<PaginaDosArquivos>('/storage/check');
export const createTransfer = (direction: Transferencia) => api.post<PaginaDosArquivos>('/storage/transfers', { direction });
export const cancelTransfer = (id: number) => api.post<PaginaDosArquivos>(`/storage/transfers/${id}/cancel`);

export interface Pendencia {
  id: number;
  kind: string;
  status: 'open' | 'resolved';
  customer_id: number | null;
  office_name: string | null;
  tramo_office_id: string | null;
  subscription_id: number | null;
  invoice_id: string | null;
  payment_id: string;
  /** Varia com o tipo; quando há pagamento, traz amount_cents e status. */
  detail: Record<string, unknown>;
  created_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
  resolution: string;
}

export const listExceptions = (status: 'open' | 'resolved' | 'all', signal?: AbortSignal) =>
  api.get<Pendencia[]>(`/exceptions?status=${status}&limit=200`, signal);
export const resolveException = (id: number, note: string) => api.post<{ id: number; status: 'resolved' }>(`/exceptions/${id}/resolve`, { note });
export const refundException = (id: number) => api.post<{ id: number; refund_status: 'done' | 'failed' | string }>(`/exceptions/${id}/refund`);

export const billingStatus =(signal?: AbortSignal) => api.get<EstadoDaCobranca>('/billing/status', signal);
export const listSubscriptions = (filtros: { status?: string; q?: string }, signal?: AbortSignal) => {
  const p = new URLSearchParams();
  if (filtros.status) p.set('status', filtros.status);
  if (filtros.q) p.set('q', filtros.q);
  p.set('limit', '100');
  return api.get<AssinaturaDaLista[]>(`/subscriptions?${p.toString()}`, signal);
};
export const getSubscription = (id: number | string, signal?: AbortSignal) => api.get<Assinatura>(`/subscriptions/${encodeURIComponent(String(id))}`, signal);
export const reconcileInvoice = (invoiceId: string) => api.post<Conferencia>(`/invoices/${encodeURIComponent(invoiceId)}/reconcile`);
export const newInvoiceCheckout = (invoiceId: string) => api.post<LinkDePagamento>(`/invoices/${encodeURIComponent(invoiceId)}/checkout`);
export const createTestSubscription = (body: { plan_code: string; cycle: 'monthly' | 'annual'; payment_method: FormaDePagamento; installments?: number; owner_email?: string; coupon_code?: string }) =>
  api.post<AssinaturaDeTeste>('/sim/test-subscription', body);
export const simPayInvoice = (invoiceId: string) => api.post<unknown>('/sim/mercadopago/pay', { invoice_id: invoiceId });

const rotaPlano = (code: string) => `/plans/${encodeURIComponent(code)}`;

export const getDraft = (code: string, signal?: AbortSignal) => api.get<Version>(`${rotaPlano(code)}/draft`, signal);
export const createDraft = (code: string) => api.post<Version>(`${rotaPlano(code)}/draft`);
export const patchDraft = (code: string, body: DraftPatch) => api.patch<Version>(`${rotaPlano(code)}/draft`, body);
export const deleteDraft = (code: string) => api.delete<{ deleted: boolean }>(`${rotaPlano(code)}/draft`);
export const getImpact = (code: string, signal?: AbortSignal) => api.get<Impact>(`${rotaPlano(code)}/draft/impact`, signal);
export const publishDraft = (code: string, body: PublishBody) => api.post<PublishResult>(`${rotaPlano(code)}/draft/publish`, body);
export const patchPlan = (code: string, body: PlanPatch) => api.patch<Plan>(rotaPlano(code), body);
export const setTargets = (code: string, plans: string[]) => api.put<Plan>(`${rotaPlano(code)}/targets`, { plans });
export const createPlan = (body: NovoPlano) => api.post<Plan>('/plans', body);
export const checkSku = (sku: string, plan: string | undefined, signal?: AbortSignal) =>
  api.post<ConsultaSku>('/bling/skus/check', plan ? { sku, plan } : { sku }, signal);
export const blingStatus = (signal?: AbortSignal) => api.get<BlingEstado>('/integracoes/bling/status', signal);
export const blingConectar = () => api.post<{ url: string }>('/integracoes/bling/conectar');
export const blingAutorizar = (enderecoDeRetorno: string) => api.post<BlingEstado>('/integracoes/bling/autorizar', { return_url: enderecoDeRetorno });
export const getPedidoDeTeste = (signal?: AbortSignal) => api.get<EstadoDoPedidoDeTeste>('/integracoes/bling/pedido-teste', signal);
export const criarPedidoDeTeste = (plan_code: string, cycle: 'monthly' | 'annual') => api.post<EstadoDoPedidoDeTeste>('/integracoes/bling/pedido-teste', { plan_code, cycle });
export const apagarPedidoDeTeste = (id: number) => api.delete<EstadoDoPedidoDeTeste>(`/integracoes/bling/pedido-teste/${id}`);
export const blingDesconectar = () => api.delete<BlingEstado>('/integracoes/bling');
export const syncCatalog = () => api.post<SyncResult>('/catalog/sync');

export const login = (username: string, password: string, signal?: AbortSignal) =>
  api.post<LoginResult | LoginComCodigo>('/auth/login', { username, password }, signal);
export const loginCode = (ticket: string, code: string) => api.post<LoginResult>('/auth/login/code', { ticket, code });
export const logout = () => api.post<{ logged_out: boolean }>('/auth/logout');
export const changePassword = (current_password: string, new_password: string) => api.post<unknown>('/auth/password', { current_password, new_password });

/* ---- confirmação em duas etapas (README da tramo-admin, "Confirmação em duas etapas") ---- */

export interface SituacaoDuasEtapas {
  enabled: boolean;
  enabled_at: string | null;
  recovery_left: number;
  /** O painel exige de todos: a pessoa não pode desligar a própria. */
  required: boolean;
}
export interface SegredoDuasEtapas {
  secret: string;
  /** O conteúdo do código QR. */
  uri: string;
}
interface CodigosDeReserva {
  recovery_codes: string[];
}
export const getTwoFactor = (signal?: AbortSignal) => api.get<SituacaoDuasEtapas>('/auth/two-factor', signal);
export const setupTwoFactor = (password: string) => api.post<SegredoDuasEtapas>('/auth/two-factor/setup', { password });
export const confirmTwoFactor = (code: string) => api.post<CodigosDeReserva>('/auth/two-factor/confirm', { code });
export const newRecoveryCodes = (code: string) => api.post<CodigosDeReserva>('/auth/two-factor/recovery-codes', { code });
export const disableTwoFactor = (password: string, code: string) => api.post<SituacaoDuasEtapas>('/auth/two-factor/disable', { password, code });

export interface RegraDuasEtapas {
  required: boolean;
  updated_at: string | null;
  updated_by: string;
  /** Usuários ativos que ainda não ligaram. */
  users_without: number;
}
export const getTwoFactorPolicy = (signal?: AbortSignal) => api.get<RegraDuasEtapas>('/users/two-factor-policy', signal);
export const setTwoFactorPolicy = (required: boolean) => api.put<RegraDuasEtapas>('/users/two-factor-policy', { required });

/* ---- usuários do painel (README da tramo-admin, "Usuários") ---- */

export interface UsuarioDoPainel {
  id: number;
  username: string;
  display_name: string;
  active: boolean;
  /** Ainda com a senha temporária (não entrou para trocar). */
  must_change_password: boolean;
  /** Usa a confirmação em duas etapas. */
  two_factor: boolean;
  created_by: string;
  created_at: string;
  last_login_at: string | null;
  deactivated_at: string | null;
  password_changed_at: string | null;
  is_me: boolean;
}
/** A senha temporária só vem nesta resposta: mostrar uma vez e não guardar. */
export interface UsuarioComSenha {
  user: UsuarioDoPainel;
  temporary_password: string;
}
export const listUsers = (signal?: AbortSignal) => api.get<UsuarioDoPainel[]>('/users', signal);
export const createUser = (username: string, display_name: string) => api.post<UsuarioComSenha>('/users', { username, display_name });
export const updateUser = (id: number, body: { display_name?: string; active?: boolean }) => api.patch<UsuarioDoPainel>(`/users/${id}`, body);
export const resetUserPassword = (id: number) => api.post<UsuarioComSenha>(`/users/${id}/reset-password`);
/** Para quem perdeu o celular: desliga a confirmação em duas etapas da pessoa. */
export const resetUserTwoFactor = (id: number) => api.post<UsuarioDoPainel>(`/users/${id}/reset-two-factor`);
/** Um item do catálogo. `fixed` = está em todos os planos: nenhum plano liga ou desliga, só o texto se edita. */
export interface Recurso {
  key: string;
  label: string;
  description: string;
  kind: 'feature' | 'limit' | 'fixed';
}
export const listResources = (signal?: AbortSignal) => api.get<Recurso[]>('/resources', signal);
/** Muda o nome e o texto de uma função. Vale para todos os planos e segue para o Tramo sem publicar de novo. */
export const updateResource = (key: string, textos: { label: string; description: string }) =>
  api.patch<{ key: string; label: string; description: string }>(`/resources/${encodeURIComponent(key)}`, textos);
export const listPlans = (signal?: AbortSignal) => api.get<Plan[]>('/plans', signal);
export const getPlan = (code: string, signal?: AbortSignal) => api.get<Plan>(`/plans/${encodeURIComponent(code)}`, signal);
export const listVersions = (code: string, signal?: AbortSignal) =>
  api.get<VersionSummary[]>(`/plans/${encodeURIComponent(code)}/versions`, signal);
export const getVersion = (code: string, number: number, signal?: AbortSignal) =>
  api.get<Version>(`/plans/${encodeURIComponent(code)}/versions/${number}`, signal);

// ---- em qual servidor se está ---------------------------------------------------------------------------------------------
export type AmbienteDoServidor = 'hml' | 'prd' | 'dev';
export interface Servidor {
  /** null = servidor de uma versão anterior, que ainda não informa. */
  ambiente: AmbienteDoServidor | null;
  /** A publicação no ar (AAAAMMDD-HHMM). '' = servidor que não foi publicado; null = versão anterior, que ainda não informa. */
  versao: string | null;
}
/** Sem login: a faixa e a versão aparecem já na tela de entrar. */
export async function getServidor(signal?: AbortSignal): Promise<Servidor> {
  const res = await fetch(BASE.replace(/\/v1$/, '') + '/health', { signal, cache: 'no-store' });
  if (!res.ok) throw new Error(`health ${res.status}`);
  const json = (await res.json()) as Envelope<{ environment?: string; release?: string }>;
  const amb = json.data?.environment;
  return {
    ambiente: amb === 'hml' || amb === 'prd' || amb === 'dev' ? amb : null,
    versao: json.data?.release ?? null,
  };
}
export const getAmbienteDoServidor = (signal?: AbortSignal) => getServidor(signal).then((s) => s.ambiente);

// ---- levar os planos da homologação para a produção ----

export interface PlanoTransferido {
  code: string;
  name: string;
  kind: 'plan' | 'pack';
  action: 'create' | 'update' | 'same' | 'skip';
  /** O que muda: name, sort, sku_monthly, sku_annual, version, targets. */
  changed: string[];
  prices?: Partial<Record<'monthly' | 'annual', number>>;
  prices_before?: Partial<Record<'monthly' | 'annual', number>>;
  warnings: string[];
}
export interface TransferenciaDoCatalogo {
  environment: string;
  applied: boolean;
  plans: PlanoTransferido[];
  texts: number;
}

/** O código que a homologação usa: o endereço desta API (para ninguém digitar) e a chave de uso único. */
export async function gerarCodigoDeRecebimento(): Promise<{ codigo: string; venceEm: string }> {
  const r = await request<{ token: string; expires_at: string }>('POST', '/catalog/receive-code', { body: {} });
  const endereco = new URL(BASE, window.location.origin).href;
  const base64 = btoa(endereco).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return { codigo: `${base64}.${r.token}`, venceEm: r.expires_at };
}

export const transferirCatalogo = (body: { code: string; plans?: string[]; texts: boolean; apply: boolean }) =>
  request<TransferenciaDoCatalogo>('POST', '/catalog/transfer', { body });

// ---- notas fiscais ----

export type EtapaDaNota = 'waiting' | 'to_create' | 'to_send' | 'sent' | 'failed' | 'review' | 'canceled';
export interface NotaFiscal {
  id: number;
  stage: EtapaDaNota;
  office_name: string;
  document: string;
  amount_cents: number;
  number: string;
  external_id: string;
  pdf_url: string;
  attempts: number;
  last_error: string;
  subscription_id: number | null;
  paid_at: string | null;
  next_attempt_at: string | null;
  issued_at: string | null;
  city_sent_at: string | null;
  checked_at: string | null;
}
export interface NotasFiscais {
  counts: Partial<Record<EtapaDaNota, number>>;
  /** false = o Bling é simulado neste servidor. */
  real: boolean;
  can_send: boolean;
  items: NotaFiscal[];
}

export const listNotas = (f: { stage: string; q: string }, signal?: AbortSignal) =>
  request<NotasFiscais>('GET', `/tax-invoices?${new URLSearchParams(f)}`, { signal });
export const acaoDaNota = (id: number, acao: 'retry' | 'refresh' | 'send') => request<NotaFiscal>('POST', `/tax-invoices/${id}/${acao}`, { body: {} });
export const notaEmitidaNoBling = (id: number, number: string) => request<NotaFiscal>('POST', `/tax-invoices/${id}/external`, { body: { number } });

// ---- cobranças de todos os escritórios ----

export type GrupoDeCobranca = 'open' | 'overdue' | 'paid' | 'refunded' | 'canceled';
export interface CobrancaDaLista extends PassosDaCobranca {
  id: string;
  subscription_id: number;
  office_name: string;
  plan_name: string;
  kind: string;
  due_date: string;
  principal_cents: number;
  paid_cents: number | null;
  refunded_cents: number;
  payment_method: FormaDePagamento;
}
export interface Cobrancas {
  /** Seguem a busca e o mês, não a situação escolhida. */
  totals: { received_cents: number; open_cents: number; overdue_cents: number };
  counts: Partial<Record<GrupoDeCobranca, number>>;
  items: CobrancaDaLista[];
}
export const listCobrancas = (f: { group: string; q: string; month: string }, signal?: AbortSignal) =>
  request<Cobrancas>('GET', `/invoices?${new URLSearchParams(f)}`, { signal });

/* ------------------------------------------------------------------ monitor e alertas */

export type Gravidade = 'warning' | 'critical';
export type AreaDoMonitor = 'services' | 'server' | 'access' | 'billing';

export interface ItemConferido {
  key: string;
  area: AreaDoMonitor;
  title: string;
  /** unknown = o servidor não deixou conferir, ou não se aplica aqui. */
  status: 'ok' | Gravidade | 'unknown';
  value: string;
  message: string;
  since: string;
  checked_at: string;
}

export interface AlertaDoMonitor {
  id: number;
  key: string;
  /** Um acontecimento (usuário criado, credencial exibida): avisado uma vez, nunca fica aberto. */
  event: boolean;
  severity: Gravidade;
  title: string;
  detail: string;
  opened_at: string;
  closed_at: string | null;
  notified_at: string | null;
  ack_at: string | null;
  ack_by: string | null;
}

export interface RegrasDoMonitor {
  enabled: boolean;
  alert_email: string;
  min_severity: Gravidade;
  repeat_hours: number;
  notify_actions: boolean;
  disk_percent: number;
  cert_days: number;
  login_failures: number;
  /** Bloqueio automático do endereço que insiste em errar a senha do painel. */
  login_block: boolean;
  login_block_after: number;
  login_block_hours: number;
}

export interface EnderecoBloqueado {
  ip: string;
  /** Tentativas recusadas na hora antes do bloqueio. */
  attempts: number;
  /** Tentativas feitas já bloqueado. */
  hits: number;
  blocked_at: string;
  until_at: string;
}

export interface PaginaDoMonitor {
  settings: RegrasDoMonitor & { last_report_at: string | null; last_run_at: string | null; last_sent_at: string | null; last_error: string };
  checks: ItemConferido[];
  open: AlertaDoMonitor[];
  history: AlertaDoMonitor[];
  blocks: EnderecoBloqueado[];
  email_real: boolean;
  environment: 'dev' | 'hml' | 'prd';
}

export const getMonitor = (signal?: AbortSignal) => api.get<PaginaDoMonitor>('/monitor', signal);
export const getMonitorSummary = (signal?: AbortSignal) => api.get<{ open: number; critical: number }>('/monitor/summary', signal);
export const putMonitorSettings = (body: RegrasDoMonitor) => api.put<PaginaDoMonitor>('/monitor', body);
export const getPasseDoMedidor = () => api.get<{ pass: string; expires_at: string }>('/monitor/pass');
export const runMonitor = () => api.post<PaginaDoMonitor>('/monitor/run');
export const testMonitorEmail = () => api.post<{ sent: boolean }>('/monitor/test');
export const ackMonitorAlert = (id: number) => api.post<PaginaDoMonitor>(`/monitor/alerts/${id}/ack`);
export const liberarEndereco = (ip: string) => api.post<PaginaDoMonitor>('/monitor/blocks/release', { ip });

/* ------------------------------------------------------------------------------------------------------------------ */
/* Uso do sistema, consumo por escritório e contatos (docs/METRICAS.md)                                               */
/* ------------------------------------------------------------------------------------------------------------------ */

export type FaseDoEscritorio = 'trial' | 'not_converted' | 'subscriber' | 'canceled' | 'courtesy';
export type AtividadeDoEscritorio = 'never' | 'active' | 'inactive';
export type Interesse = 'hot' | 'warm' | 'cold' | '';
export type ParouEm = 'payment_generated' | 'saw_plans' | 'email_unconfirmed' | 'never_used' | 'no_project' | 'no_plans_view' | '';
export type Saude = 'risk' | 'attention' | 'healthy' | '';
export type MotivoDeSaude = 'no_access' | 'payment_late' | 'cancel_requested' | 'usage_drop' | 'storage' | 'users' | 'renewal_unpaid';
export type CanalDoContato = 'email' | 'phone' | 'other';
export type ResultadoDoContato = 'sent' | 'no_answer' | 'answered' | 'interested' | 'not_interested' | 'other';

/** O ponto mais adiantado a que o escritório chegou na assinatura. 'plans': só abriu a tela Planos ou o botão Assinar. */
export type NivelDaAssinatura = 'unpaid' | 'started' | 'analyzed' | 'glanced' | 'plans' | '';

export interface EscritorioEmUso {
  checkout: NivelDaAssinatura;
  /** A visita mais longa à tela da assinatura, em segundos; nulo se nunca abriu essa tela. */
  checkout_seconds: number | null;
  checkout_visits: number;
  checkout_at: string | null;
  office_id: string;
  name: string;
  owner_name: string;
  owner_email: string;
  owner_phone: string;
  created_at: string;
  email_confirmed: boolean;
  phase: FaseDoEscritorio;
  activity: AtividadeDoEscritorio;
  last_seen_at: string | null;
  trial_end: string | null;
  days_left: number;
  days_since_end: number;
  use_days: number;
  steps: number;
  projects: number;
  interest: Interesse;
  stopped_at: ParouEm;
  health: Saude;
  reasons: MotivoDeSaude[];
  plan: string | null;
  subscription_status: string;
  monthly_cents: number;
  visits_30: number;
  /** variação da média de acessos por dia útil, em %, contra os 30 dias anteriores; null = sem base */
  usage_change: number | null;
  /** as caixinhas do cadastro: e-mails sobre o uso (obrigatória) e novidades (opcional); null = a tela não perguntou */
  contact_consent: boolean | null;
  contact_consent_at: string | null;
  news_consent: boolean | null;
  /** pediu para parar só as novidades (marcado aqui no painel) */
  news_stopped: boolean;
  users_total: number;
  users_max: number | null;
  users_used_7d: number;
  requests_per_day: number;
  records: number;
  /** quantos registros de cada tipo; vazio até a primeira busca com a API do app atualizada */
  record_counts: RegistrosPorTipo;
  storage_bytes: number;
  storage_limit_bytes: number | null;
  last_contact_at: string | null;
  no_contact: boolean;
}

export type TipoDeRegistro = 'projects' | 'tasks' | 'transactions' | 'clients' | 'briefings' | 'proposals' | 'quotes' | 'suppliers' | 'meetings' | 'hours' | 'comments';
/** total e quantos entraram nos últimos 30 dias */
export type RegistrosPorTipo = Partial<Record<TipoDeRegistro, { total: number; recent: number }>>;

/** Um feriado ou recesso cadastrado; datas aaaa-mm-dd. */
export interface Feriado {
  name: string;
  first_day: string;
  last_day: string;
}

export interface PrazosDeUso {
  /** Até quantos segundos na tela da assinatura conta como "só olhou". */
  glance_seconds: number;
  inactive_days: number;
  risk_days: number;
  storage_margin_percent: number;
  /** espaço de quem está no teste grátis, em GB; 0 = sem limite */
  trial_storage_gb: number;
  /** quanto vale um fim de semana ou feriado nas contas de uso; 0 = não conta */
  offday_weight_percent: number;
  holidays?: Feriado[];
}

export interface PaginaDeUso {
  period: number;
  settings: PrazosDeUso & { synced_at: string | null; sync_error: string };
  funnel: Record<'signup_opened' | 'created' | 'confirmed' | 'used' | 'first_project' | 'invited' | 'saw_plans' | 'subscribed', number>;
  overview: Record<
    | 'trial' | 'trial_ending' | 'not_converted' | 'subscribers' | 'subscribers_active' | 'canceled' | 'courtesy' | 'inactive' | 'risk'
    | 'revenue_at_risk_cents' | 'trials_ended' | 'trials_converted' | 'accesses' | 'contacted' | 'contacted_returned',
    number
  >;
  retention: { months: number; base: number; kept: number }[];
  cancellations: { office_id: string; name: string; canceled_at: string; cause: string; reason: string; note: string }[];
  offices: EscritorioEmUso[];
  /** os contatos do período, do mais novo ao mais antigo */
  contacts: ContatoNaLista[];
  today: { office_id: string; name: string; next_at: string; result: ResultadoDoContato; note: string; by_user: string }[];
  screens: { screen: string; views: number; offices: number; trial: number; not_converted: number; subscriber: number; /** marcada para não entrar na lista */ ignored: boolean }[];
  email_real: boolean;
}

/** O que se soube depois de um contato. */
export type RespostaDoContato = 'answered' | 'interested' | 'not_interested' | 'no_answer';

export interface ContatoFeito {
  id: number;
  office_id: string;
  at: string;
  by_user: string;
  /** o nome de quem registrou (o usuário, se não houver nome) */
  by_name: string;
  /** o recado que foi no e-mail ao cliente; note é a observação interna */
  message: string;
  reply: RespostaDoContato | '';
  reply_on: string | null;
  reply_note: string;
  reply_at: string | null;
  reply_by_name: string;
  channel: CanalDoContato;
  subject: string;
  result: ResultadoDoContato;
  next_at: string | null;
  next_done: boolean;
  note: string;
}

export type ContatoNaLista = ContatoFeito & { name: string; phase: FaseDoEscritorio };

export interface DetalheDeUso {
  /** de quando são os números */
  settings: { synced_at: string | null; sync_error: string };
  /** fins de semana e feriados dos últimos 60 dias (holiday null = só fim de semana) */
  off_days: { day: string; holiday: string | null }[];
  office: EscritorioEmUso & {
    storage: Record<string, number>;
    files: number;
    clients: number;
    tasks: number;
    transactions: number;
    team_size: number;
    errors_30: number;
    requests_30: number;
  };
  days: { day: string; requests: number; errors: number; visits: number; actions: number }[];
  screens: { screen: string; views: number }[];
  /** os pedidos ao servidor nos últimos 30 dias: "GET /tasks/:id" */
  routes: { route: string; requests: number; errors: number }[];
  contacts: ContatoFeito[];
  /** coupon: o texto oferece um cupom, que precisa ser escolhido no envio. */
  templates: { kind: string; label: string; coupon: boolean }[];
  email_real: boolean;
}

export const getUso = (periodo: number, signal?: AbortSignal) => api.get<PaginaDeUso>(`/usage?period=${periodo}`, signal);
export const getUsoDoEscritorio = (id: string, signal?: AbortSignal) => api.get<DetalheDeUso>(`/usage/offices/${encodeURIComponent(id)}`, signal);
export const anotarContato = (id: string, body: { channel: CanalDoContato; result: ResultadoDoContato; next_at: string; subject: string; note: string }) =>
  api.post<DetalheDeUso>(`/usage/offices/${encodeURIComponent(id)}/contacts`, body);
export const registrarResposta = (id: string, contato: number, body: { reply: RespostaDoContato; on: string; note: string; next_at: string }) =>
  api.put<DetalheDeUso>(`/usage/offices/${encodeURIComponent(id)}/contacts/${contato}/reply`, body);
export const emailDeContato = (id: string, body: { kind: string; coupon: string; message: string; note: string; send: boolean }, signal?: AbortSignal) =>
  api.post<{ subject: string; html: string; to: string; sent: boolean }>(`/usage/offices/${encodeURIComponent(id)}/email`, body, signal);
export const contarPagina = (screen: string, ignored: boolean) => api.put<{ screen: string; ignored: boolean }>('/usage/screens', { screen, ignored });
export const marcarSemContato = (id: string, blocked: boolean) => api.put<DetalheDeUso>(`/usage/offices/${encodeURIComponent(id)}/no-contact`, { blocked });
export const pararNovidades = (id: string, stopped: boolean) => api.put<DetalheDeUso>(`/usage/offices/${encodeURIComponent(id)}/news`, { stopped });
export const getPrazosDeUso = (signal?: AbortSignal) => api.get<PrazosDeUso>('/usage/settings', signal);
export const gravarPrazosDeUso = (body: PrazosDeUso) => api.put<{ synced: boolean }>('/usage/settings', body);
export const atualizarUso = () => api.post<{ synced: boolean }>('/usage/sync');

/* ------------------------------------------------------------------------------------------------------------------ */
/* Comunicações e Dashboard                                                                                             */
/* ------------------------------------------------------------------------------------------------------------------ */

/** contact: o que a equipe fez; automatic: e-mail do sistema ao cliente; internal: aviso do sistema para a equipe. */
export type OrigemDaComunicacao = 'contact' | 'automatic' | 'internal';
export type SituacaoDoEnvio = 'sent' | 'pending' | 'failed';

export type Comunicacao =
  | (ContatoFeito & { source: 'contact'; name: string; email_id: number | null })
  | {
      source: 'automatic' | 'internal';
      id: number;
      office_id: string | null;
      name: string;
      at: string;
      subject: string;
      status: SituacaoDoEnvio;
      to_email: string;
      error: string;
      email_id: number | null;
    };

export interface FiltroDeComunicacoes {
  from: string;
  to: string;
  source: string;
  situation: string;
  channel: string;
  user: string;
  q: string;
  page: number;
}

export interface PaginaDeComunicacoes {
  page: number;
  page_size: number;
  total: number;
  /** do período inteiro, sem os outros filtros */
  summary: Record<'contacts' | 'offices' | 'replied' | 'interested' | 'waiting' | 'no_answer' | 'automatic' | 'internal' | 'pending' | 'failed', number>;
  users: { username: string; name: string }[];
  items: Comunicacao[];
}

export const getComunicacoes = (f: FiltroDeComunicacoes, signal?: AbortSignal) =>
  api.get<PaginaDeComunicacoes>(`/communications?${new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '').map(([k, v]) => [k, String(v)]))}`, signal);
export const getEmailEnviado = (id: number, signal?: AbortSignal) =>
  api.get<{ id: number; subject: string; html: string; to_email: string; at: string; status: SituacaoDoEnvio }>(`/communications/emails/${id}`, signal);

/** Cada parte vem null se não deu para ler; as outras continuam valendo. */
export interface DadosDoDashboard {
  traffic:
    | (Record<
        'visits_7' | 'visits_prev_7' | 'active_7' | 'offices' | 'new_7' | 'trial' | 'trial_ending' | 'subscribers' | 'risk' | 'revenue_at_risk_cents' | 'storage_full' | 'follow_ups',
        number
      > & {
        days: { day: string; visits: number; requests: number; errors: number }[];
        off_days: { day: string; holiday: string | null }[];
        synced_at: string | null;
        sync_error: string;
      })
    | null;
  finance:
    | (Record<
        'open_cents' | 'open_count' | 'overdue_cents' | 'overdue_count' | 'recurring_cents' | 'subscriptions' | 'exceptions' | 'notes_waiting' | 'notes_failed',
        number
      > & { months: { month: string; received_cents: number }[] })
    | null;
  communications: Record<'waiting' | 'replied' | 'contacts' | 'failed', number> | null;
  monitor: {
    open: { key: string; severity: Gravidade; title: string; detail: string; opened_at: string; acknowledged: boolean }[];
    ok: number;
    checks: number;
    disk: string | null;
    memory: string | null;
    certificate_days: string | null;
    last_report_at: string | null;
  } | null;
}
export const getDashboard = (signal?: AbortSignal) => api.get<DadosDoDashboard>('/dashboard', signal);
