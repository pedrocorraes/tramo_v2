-- Desfaz a 023: volta os textos da carga inicial (o que foi editado no painel fica como esta).
DROP TABLE IF EXISTS base_functions;

ALTER TABLE resources DROP CONSTRAINT IF EXISTS resources_label_chk;
ALTER TABLE resources DROP CONSTRAINT IF EXISTS resources_description_chk;

UPDATE resources r SET label = x.label, description = x.description
FROM (VALUES
  ('time_tracking', 'Cronômetro, ponto e jornada', 'Registro das horas trabalhadas, hora manual e jornada de cada pessoa.', 'Captura de horas (cronômetro, ponto, hora manual e jornada)', 'Cronômetro, ponto, hora manual e jornada.'),
  ('project_gantt', 'Cronograma do projeto', 'O planejado contra o realizado de cada projeto.', 'Cronograma do projeto', 'Cronograma (Gantt) dentro do projeto.'),
  ('briefing_standard', 'Briefing padrão', 'O formulário de briefing do Tramo, com impressão em A4 e a lista de eletros gerada a partir dele.', 'Briefing padrão', 'Briefing com o modelo padrão.'),
  ('finance_basic', 'Financeiro básico', 'O Painel, receitas e despesas com anexos, categorias, Fluxo de Caixa (com PDF) e A Receber / A Pagar.', 'Financeiro básico (receitas, despesas, fluxo de caixa, a receber e a pagar)', 'Dashboard financeiro, categorias, receitas, despesas, anexos, fluxo de caixa, a receber e a pagar, configuração.'),
  ('construction', 'Acompanhamento da obra', 'As etapas, o andamento e as atas da obra, para a equipe.', 'Aba Obra do projeto (etapas, andamento e atas)', 'Aba Obra interna: etapas, andamento e atas.'),
  ('project_files', 'Arquivos do projeto', 'A pasta de arquivos do projeto, para a equipe.', 'Arquivos do projeto', 'Aba Arquivos interna do projeto.'),
  ('time_cost_analysis', 'Análise de horas', 'Desempenho, custo, valor/hora com histórico e margem de cada projeto.', 'Análise de horas (desempenho, custo, margem e valor/hora)', 'Aba Horas, desempenho, custo, margem e valor por hora.'),
  ('portfolio_gantt', 'Cronograma Geral', 'Todos os projetos numa linha do tempo.', 'Cronograma Geral', 'Cronograma de todos os projetos.'),
  ('briefing_custom_templates', 'Modelos de briefing personalizados', 'Criar, personalizar e duplicar os próprios modelos de briefing.', 'Modelos de briefing personalizados', 'Criar, personalizar e duplicar modelos de briefing.'),
  ('finance_budget', 'Orçamento: metas e lançamentos programados', 'Metas por categoria e lançamentos que se repetem.', 'Orçamento e metas', 'Orçamentos (programações) e metas financeiras.'),
  ('finance_reports_advanced', 'Relatórios avançados', 'Relatórios por orçamento, categoria, cliente, projeto, item e fornecedor.', 'Relatórios avançados', 'Relatórios além de Fluxo de Caixa e A Receber/A Pagar.'),
  ('finance_dre', 'DRE', 'O demonstrativo de resultado do escritório.', 'DRE', 'Demonstração do resultado.'),
  ('client_portal', 'Portal do cliente', 'O cliente acompanha os documentos do projeto.', 'Portal do cliente', 'Portal do cliente (marca Tramo).'),
  ('portal_files', 'Arquivos no portal', 'O cliente recebe e baixa os arquivos do projeto.', 'Arquivos no portal do cliente', 'Aba Arquivos no portal.'),
  ('portal_finance', 'Recibos no portal', 'O cliente vê os recibos do que pagou.', 'Financeiro no portal do cliente (recibos)', 'Financeiro e recibos no portal.'),
  ('construction_diary', 'Diário de obra', 'Notas e fotos da obra.', 'Diário de obra', 'Diário de obra (notas e fotos).'),
  ('construction_templates', 'Roteiros de obra', 'Cronogramas de obra prontos para aplicar nos projetos, com um roteiro padrão para começar.', 'Roteiros de obra', 'Modelos de etapas de obra.'),
  ('office_sectors', 'Setores e atas dos setores', 'Os setores do escritório, as tarefas de cada setor e as atas das reuniões.', 'Escritório (setores)', 'Escritório e setores.'),
  ('suppliers', 'Fornecedores', 'O cadastro de fornecedores, com tipos e ficha de cada um, e a ligação deles com o Financeiro.', 'Fornecedores', 'Cadastro de fornecedores.'),
  ('project_quotes', 'Cotações do projeto', 'Comparar os orçamentos dos fornecedores por setor, dentro de cada projeto.', 'Cotações', 'Cotações do projeto e a lista de setores das cotações.'),
  ('crm_funnel', 'Funil de vendas e propostas', 'Proposta Rápida, propostas comerciais, etapas do funil, Quadro Geral da proposta e Fechar Contrato.', 'Proposta rápida e funil de vendas', 'Proposta rápida, funil de vendas e propostas.'),
  ('pre_sizing', 'Pré-dimensionamento', 'Área útil e área bruta dentro da proposta.', 'Pré-dimensionamento', 'Pré-dimensionamento.'),
  ('metrics', 'Métricas', 'Os indicadores do escritório.', 'Métricas', 'Painel de métricas.'),
  ('builder_portal', 'Portal do construtor', 'O construtor acompanha e atualiza as etapas da obra.', 'Portal do construtor', 'Portal do construtor.'),
  ('portal_construction', 'Obra no portal', 'O cliente acompanha as etapas e o diário da obra.', 'Obra compartilhada no portal', 'Aba Obra no portal (obra compartilhada com o cliente).'),
  ('white_label', 'Tema e logo do escritório', 'A cor e a logo do escritório no sistema, no portal e na impressão do briefing.', 'Tema e logo do escritório', 'Tema e logo do escritório no sistema, no portal e na impressão.')
) AS x (key, old_label, old_description, label, description)
WHERE r.key = x.key AND r.label = x.old_label AND r.description = x.old_description;
