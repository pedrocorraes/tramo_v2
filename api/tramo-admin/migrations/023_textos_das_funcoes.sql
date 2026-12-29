-- tramo-admin 023: o nome e o "o que e" de cada funcao passam a ser editados no painel (PATCH /resources/{key}) e vao para o
-- Tramo no evento catalog.published. Aqui entram os textos da tabela "Tramo - Planos". A chave nunca muda: e ela que o app
-- confere. So troca o texto que ainda e o da carga inicial (002).

UPDATE resources r SET label = x.label, description = x.description
FROM (VALUES
  ('time_tracking', 'Captura de horas (cronômetro, ponto, hora manual e jornada)', 'Cronômetro, ponto, hora manual e jornada.', 'Cronômetro, ponto e jornada', 'Registro das horas trabalhadas, hora manual e jornada de cada pessoa.'),
  ('project_gantt', 'Cronograma do projeto', 'Cronograma (Gantt) dentro do projeto.', 'Cronograma do projeto', 'O planejado contra o realizado de cada projeto.'),
  ('briefing_standard', 'Briefing padrão', 'Briefing com o modelo padrão.', 'Briefing padrão', 'O formulário de briefing do Tramo, com impressão em A4 e a lista de eletros gerada a partir dele.'),
  ('finance_basic', 'Financeiro básico (receitas, despesas, fluxo de caixa, a receber e a pagar)', 'Dashboard financeiro, categorias, receitas, despesas, anexos, fluxo de caixa, a receber e a pagar, configuração.', 'Financeiro básico', 'O Painel, receitas e despesas com anexos, categorias, Fluxo de Caixa (com PDF) e A Receber / A Pagar.'),
  ('construction', 'Aba Obra do projeto (etapas, andamento e atas)', 'Aba Obra interna: etapas, andamento e atas.', 'Acompanhamento da obra', 'As etapas, o andamento e as atas da obra, para a equipe.'),
  ('project_files', 'Arquivos do projeto', 'Aba Arquivos interna do projeto.', 'Arquivos do projeto', 'A pasta de arquivos do projeto, para a equipe.'),
  ('time_cost_analysis', 'Análise de horas (desempenho, custo, margem e valor/hora)', 'Aba Horas, desempenho, custo, margem e valor por hora.', 'Análise de horas', 'Desempenho, custo, valor/hora com histórico e margem de cada projeto.'),
  ('portfolio_gantt', 'Cronograma Geral', 'Cronograma de todos os projetos.', 'Cronograma Geral', 'Todos os projetos numa linha do tempo.'),
  ('briefing_custom_templates', 'Modelos de briefing personalizados', 'Criar, personalizar e duplicar modelos de briefing.', 'Modelos de briefing personalizados', 'Criar, personalizar e duplicar os próprios modelos de briefing.'),
  ('finance_budget', 'Orçamento e metas', 'Orçamentos (programações) e metas financeiras.', 'Orçamento: metas e lançamentos programados', 'Metas por categoria e lançamentos que se repetem.'),
  ('finance_reports_advanced', 'Relatórios avançados', 'Relatórios além de Fluxo de Caixa e A Receber/A Pagar.', 'Relatórios avançados', 'Relatórios por orçamento, categoria, cliente, projeto, item e fornecedor.'),
  ('finance_dre', 'DRE', 'Demonstração do resultado.', 'DRE', 'O demonstrativo de resultado do escritório.'),
  ('client_portal', 'Portal do cliente', 'Portal do cliente (marca Tramo).', 'Portal do cliente', 'O cliente acompanha os documentos do projeto.'),
  ('portal_files', 'Arquivos no portal do cliente', 'Aba Arquivos no portal.', 'Arquivos no portal', 'O cliente recebe e baixa os arquivos do projeto.'),
  ('portal_finance', 'Financeiro no portal do cliente (recibos)', 'Financeiro e recibos no portal.', 'Recibos no portal', 'O cliente vê os recibos do que pagou.'),
  ('construction_diary', 'Diário de obra', 'Diário de obra (notas e fotos).', 'Diário de obra', 'Notas e fotos da obra.'),
  ('construction_templates', 'Roteiros de obra', 'Modelos de etapas de obra.', 'Roteiros de obra', 'Cronogramas de obra prontos para aplicar nos projetos, com um roteiro padrão para começar.'),
  ('office_sectors', 'Escritório (setores)', 'Escritório e setores.', 'Setores e atas dos setores', 'Os setores do escritório, as tarefas de cada setor e as atas das reuniões.'),
  ('suppliers', 'Fornecedores', 'Cadastro de fornecedores.', 'Fornecedores', 'O cadastro de fornecedores, com tipos e ficha de cada um, e a ligação deles com o Financeiro.'),
  ('project_quotes', 'Cotações', 'Cotações do projeto e a lista de setores das cotações.', 'Cotações do projeto', 'Comparar os orçamentos dos fornecedores por setor, dentro de cada projeto.'),
  ('crm_funnel', 'Proposta rápida e funil de vendas', 'Proposta rápida, funil de vendas e propostas.', 'Funil de vendas e propostas', 'Proposta Rápida, propostas comerciais, etapas do funil, Quadro Geral da proposta e Fechar Contrato.'),
  ('pre_sizing', 'Pré-dimensionamento', 'Pré-dimensionamento.', 'Pré-dimensionamento', 'Área útil e área bruta dentro da proposta.'),
  ('metrics', 'Métricas', 'Painel de métricas.', 'Métricas', 'Os indicadores do escritório.'),
  ('builder_portal', 'Portal do construtor', 'Portal do construtor.', 'Portal do construtor', 'O construtor acompanha e atualiza as etapas da obra.'),
  ('portal_construction', 'Obra compartilhada no portal', 'Aba Obra no portal (obra compartilhada com o cliente).', 'Obra no portal', 'O cliente acompanha as etapas e o diário da obra.'),
  ('white_label', 'Tema e logo do escritório', 'Tema e logo do escritório no sistema, no portal e na impressão.', 'Tema e logo do escritório', 'A cor e a logo do escritório no sistema, no portal e na impressão do briefing.')
) AS x (key, old_label, old_description, label, description)
WHERE r.key = x.key AND r.label = x.old_label AND r.description = x.old_description;

ALTER TABLE resources ADD CONSTRAINT resources_label_chk CHECK (length(btrim(label)) BETWEEN 1 AND 80);
ALTER TABLE resources ADD CONSTRAINT resources_description_chk CHECK (length(description) <= 240);

-- O que esta em todos os planos (Dashboard, Ciclo do projeto...) nao liga nem desliga, por isso nao entra em resources: aqui
-- fica so o texto, editado do mesmo jeito. No GET /resources aparece com kind "fixed".
CREATE TABLE base_functions (
  key         text PRIMARY KEY,
  label       text NOT NULL CHECK (length(btrim(label)) BETWEEN 1 AND 80),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 240),
  sort        integer NOT NULL
);
INSERT INTO base_functions (key, label, description, sort) VALUES
  ('dashboard', 'Dashboard', 'A tela inicial, com tarefas, avisos e aniversários.', 1010),
  ('my_tasks', 'Minhas Tarefas', 'As tarefas de cada pessoa, em quadro.', 1020),
  ('personal_kanban', 'Meu Kanban', 'Um quadro pessoal que só o dono vê, com horário, repetição e etiquetas; aparece no Calendário.', 1030),
  ('calendar', 'Calendário', 'Os agendamentos e os prazos da equipe.', 1040),
  ('projects', 'Projetos e quadro do projeto', 'Fases, tarefas e o Quadro Geral de cada projeto.', 1050),
  ('task_center', 'Central de Tarefas', 'Todas as tarefas de todos os projetos num só lugar.', 1060),
  ('pipeline', 'Pipeline', 'Os projetos por etapa. As propostas aparecem com o Funil de vendas.', 1070),
  ('process_templates', 'Modelos de processo', 'Modelos de Arquitetura e Interiores prontos e os modelos do escritório; o projeto novo já nasce com as tarefas, descrições e estimativas.', 1080),
  ('recurring_tasks', 'Tarefas recorrentes', 'Tarefas que se repetem sozinhas.', 1090),
  ('loose_tasks', 'Tarefas avulsas e notificações', 'Tarefas fora de projeto e os avisos para a equipe.', 1100),
  ('project_lifecycle', 'Ciclo do projeto', 'Recolher tarefas, acompanhamento e arquivar o projeto.', 1110),
  ('project_records', 'Eletros, referências e atas do projeto', 'A lista de eletros, as referências e as atas de reunião de cada projeto.', 1120),
  ('clients', 'Clientes', 'O cadastro de clientes.', 1130),
  ('team', 'Equipe', 'Convites, papéis, jornada e cores da equipe.', 1140),
  ('settings', 'Configurações', 'Dados do escritório, categorias e assinatura.', 1150),
  ('dark_mode', 'Modo escuro', 'Tema claro, escuro ou o do sistema.', 1160),
  ('help_center', 'Central de Ajuda', 'Artigos que explicam cada tela do Tramo.', 1170),
  ('mobile_use', 'Uso no celular', 'Consulta pelo celular, com o ícone do Tramo na tela de início.', 1180),
  ('project_finance', 'Financeiro do projeto e do cliente', 'O financeiro de cada projeto e de cada cliente, com a saúde do projeto.', 1190);
