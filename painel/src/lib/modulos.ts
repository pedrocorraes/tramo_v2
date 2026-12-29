// Os módulos do Tramo, na ordem da tabela de planos ("Tramo — Planos"). Aqui não se decide o que cada plano inclui:
// só onde cada função aparece na tela e por quais palavras ela é achada. As chaves são as do catálogo (tabela
// resources); chave nova que ainda não esteja aqui cai em "Outras".

export interface Modulo {
  nome: string;
  /** na ordem da tabela; as que estão em todos os planos ficam no meio das outras */
  chaves: string[];
}

export const MODULOS: Modulo[] = [
  {
    nome: 'Tarefas e projetos',
    chaves: [
      'dashboard', 'my_tasks', 'personal_kanban', 'calendar', 'projects', 'task_center', 'pipeline', 'project_gantt', 'portfolio_gantt',
      'process_templates', 'recurring_tasks', 'loose_tasks', 'project_lifecycle', 'project_records', 'project_files',
    ],
  },
  { nome: 'Horas', chaves: ['time_tracking', 'time_cost_analysis'] },
  { nome: 'Briefing', chaves: ['briefing_standard', 'briefing_custom_templates'] },
  { nome: 'Obra', chaves: ['construction', 'construction_diary', 'construction_templates'] },
  { nome: 'Cotações', chaves: ['project_quotes'] },
  { nome: 'Vendas', chaves: ['crm_funnel', 'pre_sizing', 'metrics'] },
  { nome: 'Escritório', chaves: ['clients', 'suppliers', 'team', 'office_sectors', 'settings', 'white_label', 'dark_mode', 'help_center', 'mobile_use'] },
  { nome: 'Financeiro', chaves: ['finance_basic', 'project_finance', 'finance_budget', 'finance_reports_advanced', 'finance_dre'] },
  { nome: 'Portal do cliente', chaves: ['client_portal', 'portal_files', 'portal_finance', 'portal_construction', 'builder_portal'] },
];

/** Planejadas e ainda não programadas: não há o que marcar. */
export const EM_BREVE = ['Comparação das cotações pela IA', 'Integração com nuvem (Google Drive, Dropbox, OneDrive)', 'Melhorias do pré-dimensionamento', 'Voltar ao roteiro padrão', 'Assistente de IA do Tramo', 'App de celular'];

/** Palavras que a pessoa pode digitar e que não estão no nome da função. */
export const TAMBEM_CHAMADA: Record<string, string> = {
  project_gantt: 'gantt planejado realizado',
  portfolio_gantt: 'gantt linha do tempo todos os projetos',
  time_tracking: 'captura de horas cronometro ponto jornada',
  time_cost_analysis: 'desempenho custo margem valor hora',
  briefing_custom_templates: 'personalizar duplicar modelo',
  construction: 'acompanhamento da obra etapas atas',
  construction_diary: 'notas fotos',
  construction_templates: 'cronograma de obra modelo',
  project_quotes: 'orcamentos fornecedores comparar',
  crm_funnel: 'propostas proposta rapida comercial etapas do funil fechar contrato crm',
  pre_sizing: 'area util bruta',
  metrics: 'indicadores',
  suppliers: 'fornecedores no financeiro despesa',
  office_sectors: 'setores atas dos setores',
  white_label: 'tema logo cor marca',
  finance_basic: 'receitas despesas categorias fluxo de caixa a receber a pagar',
  finance_budget: 'orcamento metas programados',
  finance_reports_advanced: 'relatorios por categoria cliente projeto',
  finance_dre: 'demonstrativo resultado',
  client_portal: 'convidado cliente',
  portal_files: 'baixar documentos',
  portal_finance: 'recibos pagamentos',
  portal_construction: 'obra no portal diario',
  builder_portal: 'construtor obra convidado',
};

/** Quem recusa a função fora do plano: o servidor (e a tela), só a tela, ou ninguém. `todos` = está em todos os planos. */
export type Trava = 'servidor' | 'portal' | 'tela' | 'nenhuma' | 'todos';

/**
 * A rotina do front que cada função afeta: `rotina` é o componente em app/src (com a rota, quando é uma página) e `onde`
 * é o caminho na tela. É programada no Tramo (conferido em 29/12/2026), por isso aqui só se consulta. Quem renomear o
 * componente ou mudar a trava no Tramo muda também esta lista.
 */
export const ROTINAS: Record<string, { rotina: string; onde: string; trava: Trava }> = {
  dashboard: { rotina: 'Dashboard (/dashboard)', onde: 'Menu › Dashboard', trava: 'todos' },
  my_tasks: { rotina: 'UserKanban (/my-tasks)', onde: 'Menu › Minhas Tarefas', trava: 'todos' },
  personal_kanban: { rotina: 'PersonalKanbanBoard, em UserKanban (/my-tasks)', onde: 'Menu › Minhas Tarefas › Meu Kanban', trava: 'todos' },
  calendar: { rotina: 'GlobalCalendar (/calendar)', onde: 'Menu › Calendário', trava: 'todos' },
  projects: { rotina: 'Projects (/projects), ProjectBoard (/projects/:id/board)', onde: 'Menu › Meus Projetos, e o quadro de cada projeto', trava: 'todos' },
  task_center: { rotina: 'TaskCenter (/projects/tasks)', onde: 'Menu › Central de Tarefas', trava: 'todos' },
  pipeline: { rotina: 'Pipeline (/pipeline), ProjectPipeline', onde: 'Menu › Pipeline', trava: 'todos' },
  process_templates: { rotina: 'TaskTemplatesList (/projects/templates), TemplateEditor', onde: 'Menu › Processos e Templates', trava: 'todos' },
  recurring_tasks: { rotina: 'TaskDetailsModal, RecurrenceBadge', onde: 'Janela da tarefa › repetição', trava: 'todos' },
  loose_tasks: { rotina: 'TaskDetailsModal, NotificationBell', onde: 'Janela da tarefa sem projeto, e o sino no topo', trava: 'todos' },
  project_lifecycle: { rotina: 'ProjectDetailsView (/projects/:id), Projects', onde: 'Projeto › Recolher para acompanhamento, e Arquivar', trava: 'todos' },
  project_records: { rotina: 'ProjectItemsCard, ProjectReferencesCard, ProjectMeetingMinutes', onde: 'Projeto › Documentos', trava: 'todos' },
  project_gantt: { rotina: 'ScheduleTimeline, em ProjectDetailsView', onde: 'Projeto › Cronograma', trava: 'nenhuma' },
  portfolio_gantt: { rotina: 'GlobalGantt (/timeline)', onde: 'Menu › Cronograma Geral', trava: 'tela' },
  project_files: { rotina: 'ProjectFilesTab, em ProjectDetailsView', onde: 'Projeto › Arquivos', trava: 'nenhuma' },
  time_tracking: { rotina: 'HeaderTimer, WorkShiftWidget, WorkShiftFormModal', onde: 'Cronômetro, ponto, hora manual e jornada', trava: 'nenhuma' },
  time_cost_analysis: { rotina: 'ProjectTimeDashboard, MemberPerformanceView, TeamManagement, DashboardFinanceiro', onde: 'Projeto › Horas, custo na Equipe e margem no Dashboard Financeiro', trava: 'tela' },
  briefing_standard: { rotina: 'Briefings (/briefings), BriefingView', onde: 'Menu › Briefings', trava: 'nenhuma' },
  briefing_custom_templates: { rotina: 'Briefings (/briefings), ProjectDetailsView', onde: 'Menu › Briefings › Novo Modelo, Personalizar e Duplicar', trava: 'servidor' },
  construction: { rotina: 'ProjectConstructionTracker, em ProjectDetailsView', onde: 'Projeto › Obra', trava: 'nenhuma' },
  construction_diary: { rotina: 'ProjectConstructionTracker, em ProjectDetailsView', onde: 'Projeto › Obra › Diário de obra', trava: 'servidor' },
  construction_templates: { rotina: 'ConstructionTemplatesList, ConstructionTemplateEditor, ProjectConstructionTracker', onde: 'Menu › Processos e Templates › Roteiros de obra, e Aplicar Roteiro na obra', trava: 'servidor' },
  project_quotes: { rotina: 'ProjectCotacoesTab, SetoresDoEscritorioTab', onde: 'Projeto › Cotações, e os setores em Processos e Templates', trava: 'servidor' },
  crm_funnel: { rotina: 'Clients, Pipeline, ProposalDetailsView, CrmFunnelEditor', onde: 'Nova Proposta Rápida, propostas no Pipeline e Funil de Vendas em Processos e Templates', trava: 'servidor' },
  pre_sizing: { rotina: 'ProposalDetailsView', onde: 'Proposta › Pré-dimensionamento', trava: 'tela' },
  metrics: { rotina: 'Metricas (/metricas)', onde: 'Menu › Métricas', trava: 'tela' },
  clients: { rotina: 'Clients (/clients), ClientsList, ClientDetails', onde: 'Menu › Clientes', trava: 'todos' },
  suppliers: { rotina: 'SuppliersList, em Clients (/clients)', onde: 'Menu › Clientes e Fornecedores › Fornecedores', trava: 'servidor' },
  team: { rotina: 'TeamManagement (/team)', onde: 'Menu › Equipe', trava: 'todos' },
  office_sectors: { rotina: 'Escritorio (/escritorio), SectorBoard', onde: 'Menu › Escritório', trava: 'servidor' },
  settings: { rotina: 'Settings (/settings)', onde: 'Menu › Configurações', trava: 'todos' },
  white_label: { rotina: 'Settings (/settings), ThemeContext, LogoCropperModal', onde: 'Configurações › Aparência e Logo, portal e impressão do briefing', trava: 'servidor' },
  dark_mode: { rotina: 'AppearanceModeSelector, em Header', onde: 'Menu do usuário › Aparência', trava: 'todos' },
  help_center: { rotina: 'Ajuda (/ajuda), HelpDrawer', onde: 'Ajuda, no topo', trava: 'todos' },
  mobile_use: { rotina: 'MobileNav', onde: 'O Tramo aberto no celular', trava: 'todos' },
  finance_basic: { rotina: 'DashboardFinanceiro (/financeiro), Categorias, Receitas, Despesas, Relatorios', onde: 'Menu › Financeiro › Dashboard, Categorias, Receitas, Despesas e Relatórios', trava: 'nenhuma' },
  project_finance: { rotina: 'ProjectFinanceModal, em ProjectDetailsView e ClientDetails', onde: 'Projeto › Financeiro, e na ficha do cliente', trava: 'todos' },
  finance_budget: { rotina: 'Orcamentos (/financeiro/orcamento)', onde: 'Menu › Financeiro › Orçamento', trava: 'servidor' },
  finance_reports_advanced: { rotina: 'Relatorios (/financeiro/relatorios)', onde: 'Menu › Financeiro › Relatórios (orçamento, receitas e despesas)', trava: 'tela' },
  finance_dre: { rotina: 'DRE, em Relatorios (/financeiro/relatorios)', onde: 'Menu › Financeiro › Relatórios › DRE', trava: 'tela' },
  client_portal: { rotina: 'GuestProjects (/guest), GuestProjectView, ProjectGuestsModal', onde: 'Projeto › + Convidado, e o portal do cliente', trava: 'portal' },
  portal_files: { rotina: 'ProjectFilesTab, em GuestProjectView', onde: 'Portal do cliente › Arquivos', trava: 'portal' },
  portal_finance: { rotina: 'GuestProjectView (/guest/project/:projectId)', onde: 'Portal do cliente › Financeiro (recibos)', trava: 'portal' },
  portal_construction: { rotina: 'GuestProjectView (/guest/project/:projectId)', onde: 'Portal do cliente › Obra', trava: 'portal' },
  builder_portal: { rotina: 'ProjectGuestsModal, GuestProjectView', onde: 'Projeto › + Convidado (construtor), e o portal do construtor', trava: 'portal' },
};

/** O que acontece no app quando a função fica fora do plano. */
export const EFEITO: Record<Trava, string> = {
  servidor: 'Fora do plano, a tela mostra o cadeado e o servidor recusa criar. O que já existe continua guardado.',
  portal: 'Fora do plano, a tela esconde e o servidor recusa o acesso do convidado.',
  tela: 'Fora do plano, a tela mostra o cadeado ou esconde. O servidor não confere.',
  nenhuma: 'O app ainda não trava esta função: fora do plano, ela continua aberta para todos.',
  todos: 'Está em todos os planos: não há o que ligar ou desligar.',
};

export const semTrava = (chave: string) => ROTINAS[chave]?.trava === 'nenhuma';

/** Os módulos com as funções que o catálogo trouxe; chave que não está em MODULOS vai para "Outras". */
export function porModulo<T extends { key: string }>(funcoes: T[]): Array<{ nome: string; funcoes: T[] }> {
  const porChave = new Map(funcoes.map((f) => [f.key, f]));
  const conhecidas = new Set(MODULOS.flatMap((x) => x.chaves));
  const grupos = MODULOS.map((x) => ({ nome: x.nome, funcoes: x.chaves.flatMap((k) => porChave.get(k) ?? []) }));
  const outras = funcoes.filter((f) => !conhecidas.has(f.key));
  return outras.length ? [...grupos, { nome: 'Outras', funcoes: outras }] : grupos;
}

/** Minúsculas e sem acento, para "orcamento" achar "Orçamento". */
export const simplificar = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Todas as palavras digitadas precisam estar no texto, em qualquer ordem. */
export const acha = (texto: string, busca: string) => {
  const onde = simplificar(texto);
  return simplificar(busca).split(/\s+/).filter(Boolean).every((p) => onde.includes(p));
};

/** Tudo por que uma função pode ser procurada: nome, texto, outros nomes, módulo e a rotina do front. */
export const textoDeBusca = (f: { key: string; label: string; description: string }, modulo: string) =>
  [f.label, f.description, TAMBEM_CHAMADA[f.key], modulo, ROTINAS[f.key]?.rotina].filter(Boolean).join(' ');
