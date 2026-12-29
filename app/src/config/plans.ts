// Item 276.1 (Parte E, E1/E5) — CATÁLOGO de planos, funções e limites do Tramo.
// Regras (E8): toda chave de função existe SÓ aqui; as telas só perguntam `usePlan().has('chave')` ou usam
// `<Protect feature="chave">` / `<RouteGuard feature="chave">`; nenhum limite vira constante em página.
// O catálogo é o "o que existe e o padrão"; a fonte viva do plano de cada escritório é o planService (E2-bis).

// O painel administrativo pode criar outros planos e mudar os textos das funções: na tela, o nome, o que cada plano inclui e
// o texto de cada função vêm do planCatalogService (o que o painel publicou). Os textos e a tabela daqui são a reserva.

/** Os planos de fábrica. O plano de um escritório pode ter outro código (criado no painel): ver OfficePlan.plan. */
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

/** Nome e "o que é" de cada função: a reserva para quando o catálogo do painel ainda não trouxe os textos. */
export const FEATURE_TEXTS: Record<FeatureKey, { label: string; description: string }> = {
  time_tracking: { label: 'Cronômetro, ponto e jornada', description: 'Registro das horas trabalhadas, hora manual e jornada de cada pessoa.' },
  project_gantt: { label: 'Cronograma do projeto', description: 'O planejado contra o realizado de cada projeto.' },
  briefing_standard: { label: 'Briefing padrão', description: 'O formulário de briefing do Tramo, com impressão em A4 e a lista de eletros gerada a partir dele.' },
  finance_basic: { label: 'Financeiro básico', description: 'O Painel, receitas e despesas com anexos, categorias, Fluxo de Caixa (com PDF) e A Receber / A Pagar.' },
  construction: { label: 'Acompanhamento da obra', description: 'As etapas, o andamento e as atas da obra, para a equipe.' },
  project_files: { label: 'Arquivos do projeto', description: 'A pasta de arquivos do projeto, para a equipe.' },
  time_cost_analysis: { label: 'Análise de horas', description: 'Desempenho, custo, valor/hora com histórico e margem de cada projeto.' },
  portfolio_gantt: { label: 'Cronograma Geral', description: 'Todos os projetos numa linha do tempo.' },
  briefing_custom_templates: { label: 'Modelos de briefing personalizados', description: 'Criar, personalizar e duplicar os próprios modelos de briefing.' },
  finance_budget: { label: 'Orçamento: metas e lançamentos programados', description: 'Metas por categoria e lançamentos que se repetem.' },
  finance_reports_advanced: { label: 'Relatórios avançados', description: 'Relatórios por orçamento, categoria, cliente, projeto, item e fornecedor.' },
  finance_dre: { label: 'DRE', description: 'O demonstrativo de resultado do escritório.' },
  client_portal: { label: 'Portal do cliente', description: 'O cliente acompanha os documentos do projeto.' },
  portal_files: { label: 'Arquivos no portal', description: 'O cliente recebe e baixa os arquivos do projeto.' },
  portal_finance: { label: 'Recibos no portal', description: 'O cliente vê os recibos do que pagou.' },
  construction_diary: { label: 'Diário de obra', description: 'Notas e fotos da obra.' },
  construction_templates: { label: 'Roteiros de obra', description: 'Cronogramas de obra prontos para aplicar nos projetos, com um roteiro padrão para começar.' },
  office_sectors: { label: 'Setores e atas dos setores', description: 'Os setores do escritório, as tarefas de cada setor e as atas das reuniões.' },
  suppliers: { label: 'Fornecedores', description: 'O cadastro de fornecedores, com tipos e ficha de cada um, e a ligação deles com o Financeiro.' },
  project_quotes: { label: 'Cotações do projeto', description: 'Comparar os orçamentos dos fornecedores por setor, dentro de cada projeto.' },
  crm_funnel: { label: 'Funil de vendas e propostas', description: 'Proposta Rápida, propostas comerciais, etapas do funil, Quadro Geral da proposta e Fechar Contrato.' },
  pre_sizing: { label: 'Pré-dimensionamento', description: 'Área útil e área bruta dentro da proposta.' },
  metrics: { label: 'Métricas', description: 'Os indicadores do escritório.' },
  builder_portal: { label: 'Portal do construtor', description: 'O construtor acompanha e atualiza as etapas da obra.' },
  portal_construction: { label: 'Obra no portal', description: 'O cliente acompanha as etapas e o diário da obra.' },
  white_label: { label: 'Tema e logo do escritório', description: 'A cor e a logo do escritório no sistema, no portal e na impressão do briefing.' },
};

/**
 * O que está em todos os planos: nenhum plano liga ou desliga, por isso não é FeatureKey. A chave só serve para o texto
 * editado no painel administrativo chegar aqui (os mesmos textos estão na migration 023 da tramo-admin).
 */
export const BASE_TEXTS = {
  dashboard: { label: 'Dashboard', description: 'A tela inicial, com tarefas, avisos e aniversários.' },
  my_tasks: { label: 'Minhas Tarefas', description: 'As tarefas de cada pessoa, em quadro.' },
  personal_kanban: { label: 'Meu Kanban', description: 'Um quadro pessoal que só o dono vê, com horário, repetição e etiquetas; aparece no Calendário.' },
  calendar: { label: 'Calendário', description: 'Os agendamentos e os prazos da equipe.' },
  projects: { label: 'Projetos e quadro do projeto', description: 'Fases, tarefas e o Quadro Geral de cada projeto.' },
  task_center: { label: 'Central de Tarefas', description: 'Todas as tarefas de todos os projetos num só lugar.' },
  pipeline: { label: 'Pipeline', description: 'Os projetos por etapa. As propostas aparecem com o Funil de vendas.' },
  process_templates: { label: 'Modelos de processo', description: 'Modelos de Arquitetura e Interiores prontos e os modelos do escritório; o projeto novo já nasce com as tarefas, descrições e estimativas.' },
  recurring_tasks: { label: 'Tarefas recorrentes', description: 'Tarefas que se repetem sozinhas.' },
  loose_tasks: { label: 'Tarefas avulsas e notificações', description: 'Tarefas fora de projeto e os avisos para a equipe.' },
  project_lifecycle: { label: 'Ciclo do projeto', description: 'Recolher tarefas, acompanhamento e arquivar o projeto.' },
  project_records: { label: 'Eletros, referências e atas do projeto', description: 'A lista de eletros, as referências e as atas de reunião de cada projeto.' },
  clients: { label: 'Clientes', description: 'O cadastro de clientes.' },
  team: { label: 'Equipe', description: 'Convites, papéis, jornada e cores da equipe.' },
  settings: { label: 'Configurações', description: 'Dados do escritório, categorias e assinatura.' },
  dark_mode: { label: 'Modo escuro', description: 'Tema claro, escuro ou o do sistema.' },
  help_center: { label: 'Central de Ajuda', description: 'Artigos que explicam cada tela do Tramo.' },
  mobile_use: { label: 'Uso no celular', description: 'Consulta pelo celular, com o ícone do Tramo na tela de início.' },
  project_finance: { label: 'Financeiro do projeto e do cliente', description: 'O financeiro de cada projeto e de cada cliente, com a saúde do projeto.' },
};
export type BaseKey = keyof typeof BASE_TEXTS;

/** Os módulos da tabela "Tramo — Planos", na ordem dela. `base` = está em todos os planos. */
export type ModuleRow = { feature: FeatureKey } | { base: BaseKey };
export const PLAN_MODULES: Array<{ name: string; rows: ModuleRow[] }> = [
  {
    name: 'Tarefas e projetos',
    rows: [
      { base: 'dashboard' },
      { base: 'my_tasks' },
      { base: 'personal_kanban' },
      { base: 'calendar' },
      { base: 'projects' },
      { base: 'task_center' },
      { base: 'pipeline' },
      { feature: 'project_gantt' },
      { feature: 'portfolio_gantt' },
      { base: 'process_templates' },
      { base: 'recurring_tasks' },
      { base: 'loose_tasks' },
      { base: 'project_lifecycle' },
      { base: 'project_records' },
      { feature: 'project_files' },
    ],
  },
  { name: 'Horas', rows: [{ feature: 'time_tracking' }, { feature: 'time_cost_analysis' }] },
  { name: 'Briefing', rows: [{ feature: 'briefing_standard' }, { feature: 'briefing_custom_templates' }] },
  { name: 'Obra', rows: [{ feature: 'construction' }, { feature: 'construction_diary' }, { feature: 'construction_templates' }] },
  { name: 'Cotações', rows: [{ feature: 'project_quotes' }] },
  { name: 'Vendas', rows: [{ feature: 'crm_funnel' }, { feature: 'pre_sizing' }, { feature: 'metrics' }] },
  {
    name: 'Escritório',
    rows: [
      { base: 'clients' },
      { feature: 'suppliers' },
      { base: 'team' },
      { feature: 'office_sectors' },
      { base: 'settings' },
      { feature: 'white_label' },
      { base: 'dark_mode' },
      { base: 'help_center' },
      { base: 'mobile_use' },
    ],
  },
  {
    name: 'Financeiro',
    rows: [
      { feature: 'finance_basic' },
      { base: 'project_finance' },
      { feature: 'finance_budget' },
      { feature: 'finance_reports_advanced' },
      { feature: 'finance_dre' },
    ],
  },
  {
    name: 'Portal do cliente',
    rows: [{ feature: 'client_portal' }, { feature: 'portal_files' }, { feature: 'portal_finance' }, { feature: 'portal_construction' }, { feature: 'builder_portal' }],
  },
];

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

/** Os limites que as telas de planos mostram. O armazenamento só vem do painel (não há valor de fábrica). */
export type ShownLimitKey = LimitKey | 'storage_gb';
export const SHOWN_LIMITS: Array<{ key: ShownLimitKey; label: string; description: string }> = [
  { key: 'max_users', label: 'Usuários (equipe)', description: 'Só a equipe conta: convidados e colaboradores arquivados não contam.' },
  { key: 'max_guests_client', label: 'Clientes no portal, por projeto', description: 'Acesso do cliente ao portal do projeto.' },
  { key: 'max_guests_builder', label: 'Construtores no portal, por projeto', description: 'Acesso do construtor ao portal da obra.' },
  { key: 'storage_gb', label: 'Armazenamento', description: 'Espaço para os arquivos do escritório.' },
];

/** null = sem limite; ausente ou zero = o plano não tem. */
export const formatLimit = (key: ShownLimitKey, value: number | null | undefined): string => {
  if (value === null) return 'sem limite';
  if (!value) return '—';
  return key === 'storage_gb' ? `${value.toLocaleString('pt-BR')} GB` : String(value);
};
