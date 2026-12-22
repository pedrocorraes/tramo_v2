-- v1-system-content.sql: o conteudo do SISTEMA que o v1 ganhou de 12 a 14/11/2026 e que nao e estrutura.
--
-- Para banco NOVO (desenvolvimento e teste), depois das migrations e do plan-catalog.sql. Em producao estas linhas
-- chegam pela carga (migrate-data copia as linhas sem escritorio); nao rodar la. Pode rodar de novo: o resultado e o mesmo.
--   * plan_features: Cotacoes nos planos Pro e Premium (Bloco 43). Sem elas, lancar cotacao e recusado (fora_do_plano).
--   * os dois modelos de processo do sistema com o conteudo aprovado pelo Pedro (Bloco 52): os mesmos ids e nomes;
--     as fases, as tarefas (com descricao e estimativa) e os checklists sao recriados.
--   * o roteiro de obra do sistema com os 15 marcos (Bloco 53). Sem ele, ensure_office_construction_template()
--     devolve nulo e nenhum escritorio recebe a copia padrao.
-- Gerado por make_seed.mjs a partir de docs/caixas/bloco_43.md, bloco_52.md e bloco_53.md do tramo_v1.
--
-- Uso: Get-Content seed\v1-system-content.sql -Raw | docker exec -i tramo-api-postgres psql -U tramo -d tramo -v ON_ERROR_STOP=1
BEGIN;

-- ---- Bloco 43: Cotacoes nos planos pagos
INSERT INTO public.plan_features (plan, feature) VALUES ('pro', 'project_quotes'), ('premium', 'project_quotes')
ON CONFLICT DO NOTHING;

-- ---- Bloco 52: os modelos de processo do sistema
INSERT INTO public.project_templates (id, name, is_system, office_id, is_active) VALUES
  ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b', 'Projeto de Arquitetura', true, NULL, true),
  ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d', 'Projeto de Interiores', true, NULL, true)
ON CONFLICT (id) DO NOTHING;

CREATE TEMP TABLE b52_conteudo (modelo uuid, fase_ord int, fase text, tarefa_ord int, tarefa text, descricao text, horas numeric(5,2), checklist text[]) ON COMMIT DROP;
INSERT INTO b52_conteudo (modelo, fase_ord, fase, tarefa_ord, tarefa, descricao, horas, checklist) VALUES
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 0, 'Pré-projeto', 0, 'Reunião de briefing', 'Entender o programa, o estilo e as necessidades do cliente', 2.5, ARRAY['Formulário de briefing', 'Referências do cliente', 'Lista de eletros', 'Lista de móveis existentes']::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 0, 'Pré-projeto', 1, 'Documentação', 'Reunir os documentos que o projeto precisa', 1, ARRAY['Dados do cliente', 'Documentos do terreno', 'Contrato assinado', 'Normas do condomínio', 'Legislação municipal']::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 0, 'Pré-projeto', 2, 'Levantamento', 'Medir e fotografar o terreno ou o imóvel', NULL, ARRAY['Topográfico', 'Fotográfico', 'Métrico']::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 0, 'Pré-projeto', 3, 'Desenho do levantamento', 'Passar o levantamento para o desenho base', NULL, ARRAY[]::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 0, 'Pré-projeto', 4, 'Análise de viabilidade legal', 'Conferir o que a legislação permite antes de desenhar', NULL, ARRAY['Recuos', 'Taxa de ocupação e aproveitamento', 'Gabarito', 'Restrições do condomínio']::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 1, 'Estudo preliminar', 0, 'Planta baixa', 'Primeira proposta de implantação e distribuição dos ambientes', 16, ARRAY[]::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 1, 'Estudo preliminar', 1, 'Apresentação do estudo preliminar', 'Apresentar ao cliente e registrar os ajustes pedidos', 1.5, ARRAY[]::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 2, 'Anteprojeto', 0, 'Modelagem e volumetria', 'O modelo 3D da edificação a partir do estudo aprovado', 8, ARRAY[]::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 2, 'Anteprojeto', 1, 'Fachadas e materiais', 'Desenvolver aberturas, materiais e linguagem das fachadas', 16, ARRAY[]::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 2, 'Anteprojeto', 2, 'Humanização', 'Dar vida ao modelo com o entorno', 4, ARRAY['Paisagismo', 'Iluminação externa', 'Mobiliário externo', 'Mobiliário interno visível']::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 2, 'Anteprojeto', 3, 'Renderização', 'Gerar e tratar as imagens finais', 1.5, ARRAY[]::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 2, 'Anteprojeto', 4, 'Apresentação do anteprojeto', 'Apresentar e registrar os ajustes', 1.5, ARRAY[]::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 3, 'Projeto legal', 0, 'Definição de esquadrias', 'Fechar tipos e medidas das esquadrias', 0.5, ARRAY[]::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 3, 'Projeto legal', 1, 'Projeto para aprovação', 'Pranchas exigidas pela prefeitura', 28, ARRAY['Planta baixa cotada', 'Planta de cobertura', 'Cortes', 'Fachadas', 'Situação e implantação', 'Quadro de áreas', 'Quadro de esquadrias']::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 3, 'Projeto legal', 2, 'Correções do projeto legal', 'Atender revisões internas e exigências da prefeitura', 2, ARRAY[]::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 3, 'Projeto legal', 3, 'RRT', 'Emitir o RRT de projeto', 0.5, ARRAY[]::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 3, 'Projeto legal', 4, 'Entrega do projeto legal', 'Enviar ao cliente ou protocolar na prefeitura', NULL, ARRAY[]::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 4, 'Projeto executivo', 0, 'Detalhamentos', 'Detalhes construtivos para a obra', 12, ARRAY['Esquadrias especiais', 'Coberturas', 'Elementos especiais', 'Revisão de fachadas e cortes']::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 4, 'Projeto executivo', 1, 'Plantas técnicas', 'Plantas que orientam instaladores e fornecedores', 20, ARRAY['Layout', 'Climatização', 'Pontos elétricos', 'Pontos hidráulicos', 'Iluminação', 'Forro']::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 4, 'Projeto executivo', 2, 'Compatibilização com complementares', 'Cruzar o projeto com os projetos de terceiros e resolver conflitos', NULL, ARRAY['Estrutural', 'Elétrico', 'Hidráulico', 'Climatização']::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 4, 'Projeto executivo', 3, 'Memorial descritivo', 'Descrever materiais, acabamentos e especificações', NULL, ARRAY[]::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 4, 'Projeto executivo', 4, 'Correções do executivo', 'Revisar e ajustar antes do envio', 2, ARRAY[]::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 4, 'Projeto executivo', 5, 'Entrega do executivo', 'Enviar o executivo ao cliente e à obra', NULL, ARRAY[]::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 5, 'Entrega', 0, 'Organização dos arquivos', 'Juntar tudo o que o cliente recebe', 0.5, ARRAY['Projeto legal', 'Executivo', 'Imagens', 'RRT', 'Arquivos em PDF e DWG']::text[]),
    ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b'::uuid, 5, 'Entrega', 1, 'Reunião de entrega', 'Entregar o projeto e tirar as últimas dúvidas', 1, ARRAY[]::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 0, 'Pré-projeto', 0, 'Reunião de briefing', 'Entender o programa, o estilo e as necessidades do cliente', 2.5, ARRAY['Formulário de briefing', 'Referências do cliente', 'Lista de eletros', 'Lista de móveis existentes']::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 0, 'Pré-projeto', 1, 'Documentação', 'Reunir os documentos que o projeto precisa', 1, ARRAY['Dados do cliente', 'Dados do imóvel', 'Contrato assinado']::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 0, 'Pré-projeto', 2, 'Levantamento', 'Medir e fotografar o imóvel', 3, ARRAY['Fotográfico', 'Métrico']::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 0, 'Pré-projeto', 3, 'Desenho do levantamento', 'Passar o levantamento para o desenho base', 2, ARRAY[]::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 0, 'Pré-projeto', 4, 'Análise dos projetos existentes', 'Conferir o que limita o projeto antes de desenhar', 3, ARRAY['Estrutural', 'Instalações']::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 1, 'Estudo preliminar', 0, 'Layout', 'Primeira proposta de distribuição dos móveis e ambientes', 8, ARRAY['Conferir briefing', 'Lista de existentes', 'Lista de eletros', 'Referências']::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 1, 'Estudo preliminar', 1, 'Apresentação do layout', 'Apresentar ao cliente e registrar os ajustes', 1.5, ARRAY[]::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 2, 'Anteprojeto', 0, 'Modelagem base', 'Paredes, aberturas e forro a partir do layout aprovado', 12, ARRAY[]::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 2, 'Anteprojeto', 1, '3D dos ambientes', 'Modelar móveis, materiais e decoração de cada ambiente', 40, ARRAY['Briefing', 'Referências', 'Eletros', 'Existentes']::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 2, 'Anteprojeto', 2, 'Renderização', 'Gerar e tratar as imagens finais', 8, ARRAY[]::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 2, 'Anteprojeto', 3, 'Montagem da apresentação', 'Organizar as imagens na apresentação', 1, ARRAY[]::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 2, 'Anteprojeto', 4, 'Apresentação do anteprojeto', 'Apresentar e registrar os ajustes', 2, ARRAY[]::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 3, 'Plantas técnicas', 0, 'Plantas técnicas', 'Plantas que orientam a obra e os instaladores', 24, ARRAY['Demolir e construir', 'Layout final', 'Elétrica', 'Hidráulica', 'Climatização', 'Iluminação', 'Forro']::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 4, 'Áreas molhadas', 0, 'Reunião de escolhas', 'Definir acabamentos com o cliente', 2, ARRAY['Revestimentos', 'Pisos', 'Rodapés', 'Rejuntes', 'Louças e metais', 'Pedras']::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 4, 'Áreas molhadas', 1, 'Quantitativo', 'Calcular as quantidades de cada material', 2, ARRAY[]::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 4, 'Áreas molhadas', 2, 'Paginação e detalhamento', 'Plantas e vistas de paginação com especificação', 24, ARRAY['Planta de paginação', 'Vistas', 'Especificação', 'Cotas']::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 4, 'Áreas molhadas', 3, 'Lista de louças e metais', 'Lista de compra para o cliente', 1, ARRAY[]::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 4, 'Áreas molhadas', 4, 'Correções de áreas molhadas', 'Revisar e ajustar antes do envio', 2, ARRAY[]::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 4, 'Áreas molhadas', 5, 'Entrega de áreas molhadas', 'Enviar ao cliente e à obra', NULL, ARRAY[]::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 5, 'Áreas secas', 0, 'Detalhamento de áreas secas', 'Detalhar marcenaria e acabamentos', 24, ARRAY['Marcenaria', 'Papel de parede', 'Cortinas e persianas', 'Espelhos', 'Pintura', 'Pedras']::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 5, 'Áreas secas', 1, 'Lista de mobiliário e decoração', 'Lista de compra com referências', 4, ARRAY[]::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 5, 'Áreas secas', 2, 'Correções de áreas secas', 'Revisar e ajustar antes do envio', 2, ARRAY[]::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 5, 'Áreas secas', 3, 'Entrega de áreas secas', 'Enviar ao cliente e aos fornecedores', NULL, ARRAY[]::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 6, 'Entrega', 0, 'Organização dos arquivos', 'Juntar tudo o que o cliente recebe', 2, ARRAY['Plantas técnicas', 'Áreas molhadas', 'Áreas secas', 'Imagens', 'Listas', 'Arquivos em PDF e DWG']::text[]),
    ('dda1a9f5-cfbf-4a72-b771-c3a402d2763d'::uuid, 6, 'Entrega', 1, 'Reunião de entrega', 'Entregar o projeto e tirar as últimas dúvidas', 1, ARRAY[]::text[]);

-- as fases dos dois modelos saem (as tarefas e os checklists delas saem junto, pelas chaves) e entram as do Pedro
DELETE FROM public.project_columns WHERE template_id IN ('ea2c0a38-c52e-4878-99cc-f0d37ea5421b', 'dda1a9f5-cfbf-4a72-b771-c3a402d2763d') AND project_id IS NULL;
INSERT INTO public.project_columns (template_id, title, order_index, color, office_id)
SELECT DISTINCT modelo, fase, fase_ord, '#3B82F6', NULL::uuid FROM b52_conteudo;
INSERT INTO public.project_template_tasks (template_column_id, content, order_index, description, estimated_hours)
SELECT c.id, b.tarefa, b.tarefa_ord, b.descricao, b.horas
  FROM b52_conteudo b JOIN public.project_columns c ON c.template_id = b.modelo AND c.project_id IS NULL AND c.title = b.fase;
INSERT INTO public.project_template_task_checklists (template_task_id, content, order_index)
SELECT t.id, i.item, i.ordem - 1
  FROM b52_conteudo b
  JOIN public.project_columns c ON c.template_id = b.modelo AND c.project_id IS NULL AND c.title = b.fase
  JOIN public.project_template_tasks t ON t.template_column_id = c.id AND t.content = b.tarefa
  CROSS JOIN LATERAL unnest(b.checklist) WITH ORDINALITY AS i(item, ordem);

-- ---- Bloco 53: o roteiro de obra do sistema
INSERT INTO public.construction_templates (id, name, description, office_id, user_id, is_system)
VALUES ('7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53', 'Roteiro padrão de obra', 'Os marcos da obra, do início à entrega.', NULL, NULL, true)
ON CONFLICT (id) DO NOTHING;
DELETE FROM public.construction_template_stages WHERE construction_template_id = '7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53';
INSERT INTO public.construction_template_stages (construction_template_id, name, order_index, concluido_quando, vale_para) VALUES
    ('7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53', 'Início da obra', 0, 'Alvará ou autorização do condomínio em mãos, RRT ou ART de execução, áreas protegidas', 'Todas'),
    ('7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53', 'Demolições e retiradas', 1, 'Tudo o que sai já saiu e o entulho foi removido', 'Reforma'),
    ('7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53', 'Fundação e estrutura', 2, 'Estrutura concluída e conferida', 'Obra nova'),
    ('7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53', 'Alvenaria e vedações', 3, 'Paredes e drywall fechados conforme o projeto', 'Todas'),
    ('7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53', 'Instalações embutidas', 4, 'Elétrica, hidráulica, ar-condicionado e gás passados e testados antes de fechar', 'Todas'),
    ('7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53', 'Cobertura e impermeabilização', 5, 'Telhado pronto e impermeabilização testada com lâmina d''água', 'Obra nova; reforma com área molhada'),
    ('7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53', 'Esquadrias', 6, 'Esquadrias instaladas e vedadas', 'Obra nova; reforma que troca esquadria'),
    ('7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53', 'Contrapiso e revestimentos', 7, 'Pisos e revestimentos assentados e rejuntados', 'Todas'),
    ('7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53', 'Forro e gesso', 8, 'Forro fechado com recortes de iluminação e ar', 'Todas'),
    ('7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53', 'Pintura', 9, 'Pintura final concluída', 'Todas'),
    ('7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53', 'Marcenaria e marmoraria', 10, 'Móveis planejados e pedras instalados', 'Todas'),
    ('7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53', 'Louças, metais e iluminação', 11, 'Peças instaladas e funcionando', 'Todas'),
    ('7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53', 'Vidros e serralheria', 12, 'Box, espelhos, guarda-corpos e portões instalados', 'Todas'),
    ('7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53', 'Limpeza fina', 13, 'Obra limpa e pronta para a vistoria', 'Todas'),
    ('7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53', 'Vistoria e entrega', 14, 'Pendências listadas e resolvidas, termo de entrega assinado', 'Todas');

COMMIT;
