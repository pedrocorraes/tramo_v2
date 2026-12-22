-- tramo-admin 002: carga inicial do catalogo, a partir do que o Tramo faz hoje (app/src/config/plans.ts e
-- api/tramo-api/seed/plan-catalog.sql, dez/2026).
--
-- Os recursos sao os que o Tramo sabe controlar: chave nova so entra depois de programada no Tramo.
-- Basic, Pro e Premium e os dois pacotes de usuarios nascem como RASCUNHO e SEM PRECO: nada se vende ate o administrador
-- cadastrar os precos e o espaco de armazenamento e publicar (regra: "sem preco cadastrado, o plano nao e vendido").

INSERT INTO resources (key, label, kind, unit, description, sort) VALUES
  ('time_tracking', 'Captura de horas (cronômetro, ponto, hora manual e jornada)', 'feature', '', 'Cronômetro, ponto, hora manual e jornada.', 10),
  ('project_gantt', 'Cronograma do projeto', 'feature', '', 'Cronograma (Gantt) dentro do projeto.', 20),
  ('briefing_standard', 'Briefing padrão', 'feature', '', 'Briefing com o modelo padrão.', 30),
  ('finance_basic', 'Financeiro básico (receitas, despesas, fluxo de caixa, a receber e a pagar)', 'feature', '', 'Dashboard financeiro, categorias, receitas, despesas, anexos, fluxo de caixa, a receber e a pagar, configuração.', 40),
  ('construction', 'Aba Obra do projeto (etapas, andamento e atas)', 'feature', '', 'Aba Obra interna: etapas, andamento e atas.', 50),
  ('project_files', 'Arquivos do projeto', 'feature', '', 'Aba Arquivos interna do projeto.', 60),
  ('time_cost_analysis', 'Análise de horas (desempenho, custo, margem e valor/hora)', 'feature', '', 'Aba Horas, desempenho, custo, margem e valor por hora.', 70),
  ('portfolio_gantt', 'Cronograma Geral', 'feature', '', 'Cronograma de todos os projetos.', 80),
  ('briefing_custom_templates', 'Modelos de briefing personalizados', 'feature', '', 'Criar, personalizar e duplicar modelos de briefing.', 90),
  ('finance_budget', 'Orçamento e metas', 'feature', '', 'Orçamentos (programações) e metas financeiras.', 100),
  ('finance_reports_advanced', 'Relatórios avançados', 'feature', '', 'Relatórios além de Fluxo de Caixa e A Receber/A Pagar.', 110),
  ('finance_dre', 'DRE', 'feature', '', 'Demonstração do resultado.', 120),
  ('client_portal', 'Portal do cliente', 'feature', '', 'Portal do cliente (marca Tramo).', 130),
  ('portal_files', 'Arquivos no portal do cliente', 'feature', '', 'Aba Arquivos no portal.', 140),
  ('portal_finance', 'Financeiro no portal do cliente (recibos)', 'feature', '', 'Financeiro e recibos no portal.', 150),
  ('construction_diary', 'Diário de obra', 'feature', '', 'Diário de obra (notas e fotos).', 160),
  ('construction_templates', 'Roteiros de obra', 'feature', '', 'Modelos de etapas de obra.', 170),
  ('office_sectors', 'Escritório (setores)', 'feature', '', 'Escritório e setores.', 180),
  ('suppliers', 'Fornecedores', 'feature', '', 'Cadastro de fornecedores.', 190),
  ('project_quotes', 'Cotações', 'feature', '', 'Cotações do projeto e a lista de setores das cotações.', 200),
  ('crm_funnel', 'Proposta rápida e funil de vendas', 'feature', '', 'Proposta rápida, funil de vendas e propostas.', 210),
  ('pre_sizing', 'Pré-dimensionamento', 'feature', '', 'Pré-dimensionamento.', 220),
  ('metrics', 'Métricas', 'feature', '', 'Painel de métricas.', 230),
  ('builder_portal', 'Portal do construtor', 'feature', '', 'Portal do construtor.', 240),
  ('portal_construction', 'Obra compartilhada no portal', 'feature', '', 'Aba Obra no portal (obra compartilhada com o cliente).', 250),
  ('white_label', 'Tema e logo do escritório', 'feature', '', 'Tema e logo do escritório no sistema, no portal e na impressão.', 260),
  ('max_users', 'Usuários (equipe)', 'limit', 'usuários', 'Pessoas cadastradas na equipe (não simultâneas). No pacote, é o que ele soma ao plano.', 1010),
  ('max_guests_client', 'Clientes no portal, por projeto', 'limit', 'por projeto', 'Convidados do tipo cliente em cada projeto.', 1020),
  ('max_guests_builder', 'Construtores no portal, por projeto', 'limit', 'por projeto', 'Convidados do tipo construtor em cada projeto.', 1030),
  ('storage_gb', 'Armazenamento', 'limit', 'GB', 'Espaço para os arquivos do escritório. O Tramo ainda não mede nem trava o uso. No pacote, é o que ele soma ao plano.', 1040);

INSERT INTO plans (code, name, kind, sort, on_sale, is_trial_plan) VALUES
  ('basic', 'Basic', 'plan', 1, true, false),
  ('pro', 'Pro', 'plan', 2, true, false),
  ('premium', 'Premium', 'plan', 3, true, true),
  ('pacote-usuarios-pro', 'Pacote de usuários (Pro)', 'pack', 10, true, false),
  ('pacote-usuarios-premium', 'Pacote de usuários (Premium)', 'pack', 11, true, false);

INSERT INTO plan_pack_targets (pack_id, plan_id)
  SELECT p.id, t.id FROM plans p JOIN plans t ON t.code = 'pro' WHERE p.code = 'pacote-usuarios-pro';
INSERT INTO plan_pack_targets (pack_id, plan_id)
  SELECT p.id, t.id FROM plans p JOIN plans t ON t.code = 'premium' WHERE p.code = 'pacote-usuarios-premium';

INSERT INTO plan_versions (plan_id, number, status, note, created_by)
  SELECT id, 1, 'draft', 'Carga inicial a partir do catálogo do Tramo (dez/2026). Falta cadastrar preços e publicar.', 'sistema'
  FROM plans;

-- Funcoes: cada plano herda o anterior (basic, pro, premium).
INSERT INTO plan_version_resources (version_id, resource_key, enabled)
  SELECT v.id, r.key, true
  FROM plan_versions v
  JOIN plans p ON p.id = v.plan_id
  JOIN resources r ON r.kind = 'feature'
  WHERE (p.code = 'basic' AND r.key = ANY (ARRAY['time_tracking', 'project_gantt', 'briefing_standard', 'finance_basic',
          'construction', 'project_files']))
     OR (p.code = 'pro' AND r.key = ANY (ARRAY['time_tracking', 'project_gantt', 'briefing_standard', 'finance_basic',
          'construction', 'project_files', 'time_cost_analysis', 'portfolio_gantt', 'briefing_custom_templates',
          'finance_budget', 'finance_reports_advanced', 'finance_dre', 'client_portal', 'portal_files', 'portal_finance',
          'construction_diary', 'construction_templates', 'office_sectors', 'suppliers', 'project_quotes']))
     OR (p.code = 'premium' AND r.key = ANY (ARRAY['time_tracking', 'project_gantt', 'briefing_standard', 'finance_basic',
          'construction', 'project_files', 'time_cost_analysis', 'portfolio_gantt', 'briefing_custom_templates',
          'finance_budget', 'finance_reports_advanced', 'finance_dre', 'client_portal', 'portal_files', 'portal_finance',
          'construction_diary', 'construction_templates', 'office_sectors', 'suppliers', 'project_quotes',
          'crm_funnel', 'pre_sizing', 'metrics', 'builder_portal', 'portal_construction', 'white_label']));

-- Limites (o armazenamento fica sem definir: depende do disco da VPS). No pacote, o limite e o que ele soma.
INSERT INTO plan_version_resources (version_id, resource_key, limit_value)
  SELECT v.id, x.resource_key, x.val
  FROM plan_versions v
  JOIN plans p ON p.id = v.plan_id
  JOIN (VALUES
    ('basic', 'max_users', 2), ('basic', 'max_guests_client', 0), ('basic', 'max_guests_builder', 0),
    ('pro', 'max_users', 5), ('pro', 'max_guests_client', 2), ('pro', 'max_guests_builder', 0),
    ('premium', 'max_users', 10), ('premium', 'max_guests_client', 2), ('premium', 'max_guests_builder', 1),
    ('pacote-usuarios-pro', 'max_users', 3),
    ('pacote-usuarios-premium', 'max_users', 5)
  ) AS x (code, resource_key, val) ON x.code = p.code;
