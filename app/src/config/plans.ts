// Item 276.1 (Parte E, E1/E5) — CATÁLOGO de planos, funções e limites do Tramo.
// Regras (E8): toda chave de função existe SÓ aqui; as telas só perguntam `usePlan().has('chave')` ou usam
// `<Protect feature="chave">` / `<RouteGuard feature="chave">`; nenhum limite vira constante em página.
// O catálogo é o "o que existe e o padrão"; a fonte viva do plano de cada escritório é o planService (E2-bis).

export type PlanId = 'basic' | 'pro' | 'premium';

export const PLAN_ORDER: PlanId[] = ['basic', 'pro', 'premium'];

export const PLAN_LABELS: Record<PlanId, string> = {
  basic: 'Basic',
  pro: 'Pro',
  premium: 'Premium',
};

export type FeatureKey =
  // todos os planos
  | 'time_tracking'            // cronômetro, ponto, hora manual, jornada
  | 'project_gantt'            // cronograma do projeto
  | 'briefing_standard'        // briefing padrão
  | 'finance_basic'            // dashboard financeiro, categorias, receitas, despesas, anexos, fluxo de caixa, a receber e a pagar, configuração
  | 'construction'             // aba Obra interna: etapas, andamento e atas
  | 'project_files'            // aba Arquivos interna
  // Pro e Premium
  | 'time_cost_analysis'       // aba Horas, desempenho, custo, margem, valor/hora
  | 'portfolio_gantt'          // Cronograma Geral
  | 'briefing_custom_templates'// modelos de briefing personalizados (novo, personalizar, duplicar)
  | 'finance_budget'           // Orçamento e metas
  | 'finance_reports_advanced' // relatórios além de Fluxo de Caixa e A Receber/A Pagar
  | 'finance_dre'              // DRE
  | 'client_portal'            // portal do cliente (marca Tramo)
  | 'portal_files'             // aba Arquivos no portal
  | 'portal_finance'           // Financeiro/recibos no portal
  | 'construction_diary'       // diário de obra
  | 'construction_templates'   // roteiros de obra
  | 'office_sectors'           // Escritório / setores
  | 'suppliers'                // fornecedores
  | 'project_quotes'           // Cotações do projeto e a lista de setores das cotações (Item 305, Bloco 43 — plan_features no Pro e no Premium)
  // só Premium
  | 'crm_funnel'               // proposta rápida, funil de vendas e propostas
  | 'pre_sizing'               // pré-dimensionamento
  | 'metrics'                  // Métricas
  | 'builder_portal'           // portal do construtor
  | 'portal_construction'      // aba Obra no portal (obra compartilhada com o cliente)
  | 'white_label';             // tema e logo do escritório (sistema, portal e impressão)

export type LimitKey = 'max_users' | 'max_guests_client' | 'max_guests_builder';

/** Nome de cada função como aparece para a pessoa (cadeado e página "Conhecer os planos"). */
export const FEATURE_LABELS: Record<FeatureKey, string> = {
  time_tracking: 'Captura de horas (cronômetro, ponto, hora manual e jornada)',
  project_gantt: 'Cronograma do projeto',
  briefing_standard: 'Briefing padrão',
  finance_basic: 'Financeiro básico (receitas, despesas, fluxo de caixa, a receber e a pagar)',
  construction: 'Aba Obra do projeto (etapas, andamento e atas)',
  project_files: 'Arquivos do projeto',
  time_cost_analysis: 'Análise de horas (desempenho, custo, margem e valor/hora)',
  portfolio_gantt: 'Cronograma Geral',
  briefing_custom_templates: 'Modelos de briefing personalizados',
  finance_budget: 'Orçamento e metas',
  finance_reports_advanced: 'Relatórios avançados',
  finance_dre: 'DRE',
  client_portal: 'Portal do cliente',
  portal_files: 'Arquivos no portal do cliente',
  portal_finance: 'Financeiro no portal do cliente (recibos)',
  construction_diary: 'Diário de obra',
  construction_templates: 'Roteiros de obra',
  office_sectors: 'Escritório (setores)',
  suppliers: 'Fornecedores',
  project_quotes: 'Cotações',
  crm_funnel: 'Proposta rápida e funil de vendas',
  pre_sizing: 'Pré-dimensionamento',
  metrics: 'Métricas',
  builder_portal: 'Portal do construtor',
  portal_construction: 'Obra compartilhada no portal',
  white_label: 'Tema e logo do escritório',
};

const BASIC_FEATURES: FeatureKey[] = [
  'time_tracking', 'project_gantt', 'briefing_standard', 'finance_basic', 'construction', 'project_files',
];
const PRO_ONLY: FeatureKey[] = [
  'time_cost_analysis', 'portfolio_gantt', 'briefing_custom_templates', 'finance_budget', 'finance_reports_advanced',
  'finance_dre', 'client_portal', 'portal_files', 'portal_finance', 'construction_diary', 'construction_templates',
  'office_sectors', 'suppliers', 'project_quotes',
];
const PREMIUM_ONLY: FeatureKey[] = [
  'crm_funnel', 'pre_sizing', 'metrics', 'builder_portal', 'portal_construction', 'white_label',
];

/** O que cada plano inclui (cada plano herda o anterior). */
export const PLAN_FEATURES: Record<PlanId, FeatureKey[]> = {
  basic: [...BASIC_FEATURES],
  pro: [...BASIC_FEATURES, ...PRO_ONLY],
  premium: [...BASIC_FEATURES, ...PRO_ONLY, ...PREMIUM_ONLY],
};

/**
 * Limites do catálogo (Q-0.4, Q-LIC.1). `null` = sem limite.
 * Item 277: o banco tem a mesma tabela (`plan_limits`) e vale ela; `max_users` aqui é a base do plano — com licença
 * vale o `users_total` dela (já somado com pacotes). Usado pelo seletor de teste e pela reserva do planService.
 * Mudou aqui, muda também no banco (`plan_features` / `plan_limits`, por Bloco). Convidados por projeto não vêm na licença.
 */
export const PLAN_LIMITS: Record<PlanId, Record<LimitKey, number | null>> = {
  basic: { max_users: 2, max_guests_client: 0, max_guests_builder: 0 },
  pro: { max_users: 5, max_guests_client: 2, max_guests_builder: 0 },
  premium: { max_users: 10, max_guests_client: 2, max_guests_builder: 1 },
};

export const LIMIT_LABELS: Record<LimitKey, string> = {
  max_users: 'Usuários (equipe)',
  max_guests_client: 'Clientes no portal, por projeto',
  max_guests_builder: 'Construtores no portal, por projeto',
};

export const planHas = (plan: PlanId, feature: FeatureKey): boolean => PLAN_FEATURES[plan].includes(feature);

/** O plano mais baixo que inclui a função — é o que o cadeado diz ("Disponível no plano Pro"). */
export const minPlanFor = (feature: FeatureKey): PlanId =>
  PLAN_ORDER.find((p) => planHas(p, feature)) ?? 'premium';

/** As funções que entram em cada plano além do anterior (para a página "Conhecer os planos"). */
export const PLAN_ADDITIONS: Record<PlanId, FeatureKey[]> = {
  basic: [...BASIC_FEATURES],
  pro: [...PRO_ONLY],
  premium: [...PREMIUM_ONLY],
};
