-- =============================================================================
-- 001_baseline.sql - GERADO por backend/db/tools/generate-baseline.cjs. NAO EDITE A MAO.
--
-- Reproduz o schema "public" do Supabase de producao (Postgres 17.4) a partir do catalogo real:
-- 68 tabelas, 266 constraints, 160 indices, 111 funcoes, 74 triggers.
-- Pre-requisito: init/00_bootstrap.sql (papeis, extensoes, auth.uid(), auth.role(), auth.users).
-- Nao ha rollback: o baseline e recriado destruindo o banco de desenvolvimento.
-- =============================================================================

SET check_function_bodies = false;  -- funcoes SQL referenciam tabelas/funcoes criadas depois
SET client_min_messages = warning;

-- ----------------------------------------------------------------------------
-- 1. Tabelas
-- ----------------------------------------------------------------------------
CREATE TABLE public._seed_traco_vivo (
  key text NOT NULL,
  value uuid DEFAULT gen_random_uuid() NOT NULL
);

CREATE TABLE public.backup_templates_json (
  template_nome text,
  estrutura_completa text
);

CREATE TABLE public.briefing_templates (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  name text NOT NULL,
  description text,
  visibility jsonb DEFAULT '{}'::jsonb,
  default_values jsonb DEFAULT '{}'::jsonb,
  is_default boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  is_system_template boolean DEFAULT false,
  user_id uuid,
  office_id uuid
);

CREATE TABLE public.briefings (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id uuid,
  template_name text,
  status text DEFAULT 'rascunho'::text,
  content jsonb,
  created_at timestamp with time zone DEFAULT now(),
  data jsonb,
  user_id uuid,
  client_id uuid,
  template_id uuid,
  title text,
  answers jsonb,
  updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  office_id uuid,
  visibility jsonb
);

CREATE TABLE public.categorias_projetos (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  nome text NOT NULL,
  icone text,
  cor text,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.clients (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  name text NOT NULL,
  email text,
  phone text,
  document text,
  address jsonb,
  status text DEFAULT 'ativo'::text,
  created_at timestamp with time zone DEFAULT now(),
  user_id uuid,
  cep text,
  rua text,
  numero text,
  complemento text,
  bairro text,
  cidade text,
  estado text,
  cnpj text,
  cpf text,
  rg text,
  inscricao_estadual text,
  observacoes text,
  contato text,
  nome text,
  data_nascimento date,
  ocupacao text,
  tipo_pessoa character varying(20) DEFAULT 'fisica'::character varying,
  updated_at timestamp with time zone DEFAULT now(),
  archived boolean DEFAULT false,
  office_id uuid
);

CREATE TABLE public.configuracoes_financeiras (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  user_id uuid DEFAULT auth.uid(),
  saldo_inicial numeric DEFAULT 0,
  meta_mensal numeric DEFAULT 0,
  exibir_saldo boolean DEFAULT true,
  office_id uuid,
  data_inicio date,
  updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.construction_template_stages (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  construction_template_id uuid NOT NULL,
  name text NOT NULL,
  order_index integer DEFAULT 0 NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.construction_templates (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  name text NOT NULL,
  description text DEFAULT ''::text,
  office_id uuid NOT NULL,
  user_id uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.extracao_matriz (
  estrutura_do_template text
);

CREATE TABLE public.kanban_cards (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  column_id uuid,
  title text NOT NULL,
  description text,
  due_date timestamp with time zone,
  assigned_to text,
  position integer DEFAULT 0 NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.kanban_columns (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id uuid,
  color text,
  created_at timestamp with time zone DEFAULT now(),
  user_id uuid,
  name text,
  order_index integer DEFAULT 0
);

CREATE TABLE public.lancamento_anexos (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  user_id uuid DEFAULT auth.uid(),
  lancamento_id uuid NOT NULL,
  arquivo_nome text NOT NULL,
  arquivo_path text NOT NULL,
  arquivo_tipo text,
  arquivo_tamanho bigint,
  office_id uuid NOT NULL
);

CREATE TABLE public.lancamentos (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  descricao text NOT NULL,
  valor numeric DEFAULT 0 NOT NULL,
  data_transacao date DEFAULT now(),
  tipo text NOT NULL,
  status text DEFAULT 'pendente'::text,
  user_id uuid,
  created_at timestamp with time zone DEFAULT now(),
  categoria_id uuid,
  cliente_id uuid,
  projeto_id uuid,
  observacao text,
  orcamento_origem_id uuid,
  pago boolean DEFAULT false,
  office_id uuid,
  projeto_avulso text,
  cliente_avulso text,
  fornecedor_id uuid,
  data_pagamento date
);

CREATE TABLE public.license_events (
  event_id text NOT NULL,
  office_id uuid,
  event_type text NOT NULL,
  occurred_at timestamp with time zone NOT NULL,
  payload jsonb NOT NULL,
  received_at timestamp with time zone DEFAULT now() NOT NULL,
  applied boolean DEFAULT false NOT NULL,
  error text
);

CREATE TABLE public.metas_categorias (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  meta_id uuid,
  categoria_id uuid,
  valor_meta numeric DEFAULT 0,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.metas_financeiras (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  nome text,
  valor_total numeric DEFAULT 0,
  ano integer,
  mes integer,
  tipo text DEFAULT 'despesa'::text,
  user_id uuid,
  created_at timestamp with time zone DEFAULT now(),
  tipo_meta text DEFAULT 'geral'::text,
  valor_meta_geral numeric(10,2) DEFAULT 0,
  updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
  office_id uuid
);

CREATE TABLE public.notifications (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  office_id uuid NOT NULL,
  recipient_id uuid NOT NULL,
  event_type text NOT NULL,
  task_id uuid,
  task_title text,
  project_id uuid,
  actor_id uuid,
  payload jsonb DEFAULT '{}'::jsonb NOT NULL,
  is_read boolean DEFAULT false NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.office_business_hours (
  office_id uuid NOT NULL,
  start_hour smallint DEFAULT 8 NOT NULL,
  end_hour smallint DEFAULT 20 NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.office_crm_funnel (
  office_id uuid NOT NULL,
  stages jsonb NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_by uuid
);

CREATE TABLE public.office_hidden_briefing_templates (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  office_id uuid NOT NULL,
  template_id uuid NOT NULL,
  hidden_at timestamp with time zone DEFAULT now() NOT NULL,
  hidden_by uuid
);

CREATE TABLE public.office_hidden_templates (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  office_id uuid NOT NULL,
  template_id uuid NOT NULL,
  hidden_at timestamp with time zone DEFAULT now(),
  hidden_by uuid
);

CREATE TABLE public.office_learned_questions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  office_id uuid NOT NULL,
  pergunta text NOT NULL,
  pergunta_norm text GENERATED ALWAYS AS (lower(btrim(pergunta))) STORED,
  source_briefing_id uuid,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  last_used_at timestamp with time zone DEFAULT now() NOT NULL,
  uses_count integer DEFAULT 1 NOT NULL,
  template_id uuid NOT NULL
);

CREATE TABLE public.office_licenses (
  office_id uuid NOT NULL,
  license_id text,
  plan text NOT NULL,
  status text NOT NULL,
  billing_cycle text,
  valid_from timestamp with time zone,
  valid_until timestamp with time zone,
  trial_ends_at timestamp with time zone,
  users_total integer NOT NULL,
  storage_gb_total integer,
  extras jsonb,
  last_event_id text,
  last_event_at timestamp with time zone,
  status_changed_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.office_member_colors (
  office_id uuid NOT NULL,
  profile_id uuid NOT NULL,
  hue smallint NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.office_sectors (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  office_id uuid NOT NULL,
  name text NOT NULL,
  color text,
  order_index integer DEFAULT 0 NOT NULL,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.office_template_order (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  office_id uuid NOT NULL,
  template_id uuid NOT NULL,
  display_order integer NOT NULL,
  updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.offices (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  name text NOT NULL,
  cnpj text,
  address text,
  logo_url text,
  primary_color text DEFAULT '#2C8EA9'::text,
  subscription_status text DEFAULT 'active'::text,
  default_categories_seeded_at timestamp with time zone,
  margin_mode text DEFAULT 'geral'::text,
  default_expected_margin numeric(5,2) DEFAULT NULL::numeric,
  role_labels jsonb
);

CREATE TABLE public.orcamentos (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  valor_previsto numeric DEFAULT 0 NOT NULL,
  ano integer,
  mes integer,
  recorrente boolean DEFAULT false,
  ativo boolean DEFAULT true,
  data_inicio date,
  user_id uuid,
  created_at timestamp with time zone DEFAULT now(),
  categoria_id uuid,
  tipo text DEFAULT 'despesa'::text,
  cliente_id uuid,
  dia_vencimento integer,
  item text,
  observacao text,
  parcelas integer,
  projeto_id uuid,
  parcela_atual integer DEFAULT 1,
  total_parcelas integer,
  office_id uuid,
  fornecedor_id uuid
);

CREATE TABLE public.orcamentos_despesas (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL,
  item text NOT NULL,
  valor numeric(10,2) DEFAULT 0 NOT NULL,
  mes integer NOT NULL,
  ano integer NOT NULL,
  ativo boolean DEFAULT true NOT NULL,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE public.orcamentos_receitas (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL,
  item text NOT NULL,
  valor numeric(10,2) DEFAULT 0 NOT NULL,
  mes integer NOT NULL,
  ano integer NOT NULL,
  ativo boolean DEFAULT true NOT NULL,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE public.plan_features (
  plan text NOT NULL,
  feature text NOT NULL
);

CREATE TABLE public.plan_limits (
  plan text NOT NULL,
  limit_key text NOT NULL,
  value integer
);

CREATE TABLE public.plan_settings (
  key text NOT NULL,
  value integer,
  value_text text,
  description text NOT NULL
);

CREATE TABLE public.profile_role_changes (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  office_id uuid NOT NULL,
  target_user_id uuid NOT NULL,
  changed_by uuid,
  old_role text,
  new_role text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.profiles (
  id uuid NOT NULL,
  email text,
  full_name text,
  role text NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  office_name text,
  office_cnpj text,
  office_address text,
  office_logo_url text,
  updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
  avatar_url text,
  office_id uuid,
  work_capacity numeric(5,2) DEFAULT 40,
  task_center_order jsonb,
  is_active boolean DEFAULT true,
  archived_at timestamp with time zone,
  valor_hora numeric(10,2) DEFAULT 0,
  dias_trabalho integer[] DEFAULT '{1,2,3,4,5}'::integer[],
  exit_warning_enabled boolean DEFAULT true NOT NULL,
  exit_warning_interval_min integer DEFAULT 30 NOT NULL,
  is_pending boolean DEFAULT false NOT NULL,
  data_nascimento date,
  phone text
);

CREATE TABLE public.project_columns (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id uuid,
  title text NOT NULL,
  order_index integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  template_id uuid,
  user_id uuid,
  color text DEFAULT '#3B82F6'::text,
  office_id uuid,
  sector_id uuid,
  is_general boolean DEFAULT false NOT NULL
);

CREATE TABLE public.project_construction_notes (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id uuid NOT NULL,
  office_id uuid NOT NULL,
  stage_id uuid,
  user_id uuid NOT NULL,
  content text DEFAULT ''::text NOT NULL,
  image_urls text[] DEFAULT '{}'::text[] NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.project_construction_stages (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id uuid NOT NULL,
  office_id uuid NOT NULL,
  name text NOT NULL,
  order_index integer DEFAULT 0 NOT NULL,
  status text DEFAULT 'pending'::text NOT NULL,
  start_date timestamp with time zone,
  end_date timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.project_files (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id uuid,
  folder_id uuid,
  name text NOT NULL,
  file_path text NOT NULL,
  file_type text NOT NULL,
  file_size bigint DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  created_by uuid DEFAULT auth.uid()
);

CREATE TABLE public.project_folders (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id uuid,
  name text NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  created_by uuid DEFAULT auth.uid()
);

CREATE TABLE public.project_guests (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  office_id uuid NOT NULL,
  project_id uuid NOT NULL,
  email text NOT NULL,
  name text NOT NULL,
  access_level text NOT NULL,
  status text DEFAULT 'pending'::text NOT NULL,
  invite_token uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid,
  invited_by uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  expires_at timestamp with time zone DEFAULT (now() + '14 days'::interval)
);

CREATE TABLE public.project_items (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id uuid,
  name text NOT NULL,
  dimensions text,
  notes text,
  link_url text,
  image_url text,
  created_at timestamp with time zone DEFAULT now(),
  created_by uuid DEFAULT auth.uid()
);

CREATE TABLE public.project_meetings (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  project_id uuid,
  title text NOT NULL,
  date timestamp with time zone DEFAULT now(),
  content text,
  attendees text[],
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  office_id uuid,
  created_by uuid DEFAULT auth.uid()
);

CREATE TABLE public.project_proposals (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id uuid,
  escopo text,
  valor numeric DEFAULT 0,
  prazo text,
  condicoes_pagamento text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  briefing_template_id uuid,
  briefing_draft jsonb,
  office_id uuid,
  briefing_template_name text,
  closed_at timestamp with time zone,
  closed_by uuid
);

CREATE TABLE public.project_recolhimentos (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id uuid NOT NULL,
  office_id uuid NOT NULL,
  recolhido_em timestamp with time zone DEFAULT now() NOT NULL,
  recolhido_por uuid,
  tarefas_concluidas integer DEFAULT 0 NOT NULL,
  tarefas jsonb DEFAULT '[]'::jsonb NOT NULL,
  reaberto_em timestamp with time zone,
  reaberto_por uuid,
  acao_ao_reabrir text,
  tarefas_devolvidas integer,
  tarefas_puladas integer
);

CREATE TABLE public.project_references (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id uuid,
  url text NOT NULL,
  name text NOT NULL,
  size bigint DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  created_by uuid DEFAULT auth.uid()
);

CREATE TABLE public.project_tasks (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id uuid,
  column_id uuid,
  content text NOT NULL,
  description text,
  priority text DEFAULT 'medium'::text,
  assignee_id uuid,
  user_id uuid,
  start_date timestamp with time zone,
  due_date timestamp with time zone,
  estimated_hours numeric,
  order_index integer DEFAULT 0,
  completed boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  task_status text DEFAULT 'todo'::text,
  status text DEFAULT 'standby'::text,
  office_id uuid,
  completed_at timestamp with time zone,
  deadline_date date,
  revision_count integer DEFAULT 0 NOT NULL,
  blocked_reason text,
  archived_at timestamp with time zone,
  recurrence_id uuid,
  programmed_hours numeric DEFAULT 0,
  card_color text
);

CREATE TABLE public.project_team_members (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  office_id uuid NOT NULL,
  project_id uuid NOT NULL,
  user_id uuid NOT NULL,
  added_by uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.project_template_task_checklists (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  template_task_id uuid,
  content text NOT NULL,
  order_index integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.project_template_tasks (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  template_column_id uuid,
  content text NOT NULL,
  order_index integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  description text,
  estimated_hours numeric(5,2) DEFAULT NULL::numeric
);

CREATE TABLE public.project_templates (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  name text NOT NULL,
  description text,
  is_active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  user_id uuid,
  is_system boolean DEFAULT false,
  office_id uuid,
  expected_margin numeric(5,2) DEFAULT NULL::numeric
);

CREATE TABLE public.projects (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  title text NOT NULL,
  client_id uuid,
  tipo_project text,
  status text DEFAULT 'Em Andamento'::text,
  progress integer,
  budget numeric DEFAULT 0,
  team_size integer DEFAULT 0,
  observacoes_contratante text,
  created_at timestamp with time zone DEFAULT now(),
  user_id uuid,
  category_id uuid,
  nome_project text,
  cliente_id uuid,
  start_date timestamp with time zone,
  end_date timestamp with time zone,
  deadline timestamp with time zone,
  data_inicio timestamp with time zone,
  data_fim timestamp with time zone,
  template_id uuid,
  description text,
  endereco_obra jsonb,
  team_members jsonb,
  origin_template_id uuid,
  current_column_id uuid,
  pets jsonb DEFAULT '[]'::jsonb,
  categoria_id uuid,
  current_stage character varying(50),
  stage_order integer DEFAULT 0,
  updated_at timestamp with time zone DEFAULT now(),
  archived boolean DEFAULT false,
  office_id uuid,
  lost boolean DEFAULT false,
  stage text,
  expected_margin numeric(5,2) DEFAULT NULL::numeric,
  lost_at timestamp with time zone
);

CREATE TABLE public.suppliers (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  office_id uuid NOT NULL,
  user_id uuid,
  name text NOT NULL,
  cnpj text,
  contato_nome text,
  contato_telefone text,
  contato_email text,
  tipo_produto text,
  observacoes text,
  archived boolean DEFAULT false NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.task_activity_log (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  task_id uuid,
  office_id uuid NOT NULL,
  event_type text NOT NULL,
  actor_id uuid,
  payload jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  task_title text,
  project_id uuid
);

CREATE TABLE public.task_checklist_items (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  task_id uuid NOT NULL,
  content text NOT NULL,
  completed boolean DEFAULT false,
  position integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  assignee_id uuid
);

CREATE TABLE public.task_checklists (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  task_id uuid,
  content text NOT NULL,
  completed boolean DEFAULT false,
  assignee_id uuid,
  created_at timestamp with time zone DEFAULT now(),
  order_index integer DEFAULT 0,
  is_completed boolean DEFAULT false,
  user_id uuid,
  office_id uuid,
  status text DEFAULT 'todo'::text
);

CREATE TABLE public.task_collaborators (
  task_id uuid NOT NULL,
  user_id uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  id uuid DEFAULT gen_random_uuid() NOT NULL
);

CREATE TABLE public.task_comments (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  task_id uuid,
  user_id uuid,
  content text NOT NULL,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()),
  office_id uuid
);

CREATE TABLE public.task_followers (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  task_id uuid NOT NULL,
  user_id uuid NOT NULL,
  office_id uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.task_recurrences (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  source_task_id uuid NOT NULL,
  office_id uuid NOT NULL,
  frequency text NOT NULL,
  end_type text DEFAULT 'never'::text NOT NULL,
  end_date date,
  end_count integer,
  occurrences_generated integer DEFAULT 1 NOT NULL,
  active boolean DEFAULT true NOT NULL,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.task_status_history (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  task_id uuid,
  from_status text,
  to_status text NOT NULL,
  reason text,
  changed_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  event_type text DEFAULT 'status_change'::text NOT NULL,
  old_value text,
  new_value text,
  task_title text,
  project_id uuid,
  office_id uuid
);

CREATE TABLE public.task_time_blocks (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  task_id uuid NOT NULL,
  start_time timestamp with time zone NOT NULL,
  end_time timestamp with time zone NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  revision_number integer
);

CREATE TABLE public.task_time_logs (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  task_id uuid,
  user_id uuid,
  start_time timestamp with time zone DEFAULT now(),
  end_time timestamp with time zone,
  duration_minutes integer DEFAULT 0,
  description text,
  is_manual boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  office_id uuid,
  revision_number integer NOT NULL,
  created_by uuid,
  updated_by uuid
);

CREATE TABLE public.time_logs (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  task_id uuid,
  user_id uuid,
  office_id uuid,
  start_time timestamp with time zone DEFAULT now(),
  end_time timestamp with time zone,
  duration_minutes integer,
  description text,
  is_manual boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.transaction_categories (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  name text NOT NULL,
  tipo text DEFAULT 'despesa'::text NOT NULL,
  icone text,
  cor text,
  parent_id uuid,
  ordem integer DEFAULT 0,
  user_id uuid,
  created_at timestamp with time zone DEFAULT now(),
  office_id uuid,
  expected_margin numeric(5,2) DEFAULT NULL::numeric,
  profile_id uuid,
  system_key text,
  exclude_from_project_health boolean DEFAULT false NOT NULL,
  link_to_supplier boolean DEFAULT false NOT NULL,
  dre_group text
);

CREATE TABLE public.user_preferences (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL,
  office_id uuid NOT NULL,
  preferences jsonb DEFAULT '{}'::jsonb NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.work_shifts (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL,
  started_at timestamp with time zone DEFAULT now(),
  ended_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now(),
  office_id uuid,
  ended_reason text,
  created_by uuid,
  updated_by uuid,
  is_manual boolean DEFAULT false NOT NULL
);

-- ----------------------------------------------------------------------------
-- 2. Constraints
-- ----------------------------------------------------------------------------
-- PK (66)
ALTER TABLE ONLY public._seed_traco_vivo ADD CONSTRAINT _seed_traco_vivo_pkey PRIMARY KEY (key);
ALTER TABLE ONLY public.briefing_templates ADD CONSTRAINT briefing_templates_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.briefings ADD CONSTRAINT briefings_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.categorias_projetos ADD CONSTRAINT categorias_projetos_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.clients ADD CONSTRAINT clients_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.configuracoes_financeiras ADD CONSTRAINT configuracoes_financeiras_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.construction_template_stages ADD CONSTRAINT construction_template_stages_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.construction_templates ADD CONSTRAINT construction_templates_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.kanban_cards ADD CONSTRAINT kanban_cards_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.kanban_columns ADD CONSTRAINT kanban_columns_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.lancamento_anexos ADD CONSTRAINT lancamento_anexos_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.lancamentos ADD CONSTRAINT lancamentos_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.license_events ADD CONSTRAINT license_events_pkey PRIMARY KEY (event_id);
ALTER TABLE ONLY public.metas_categorias ADD CONSTRAINT metas_categorias_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.metas_financeiras ADD CONSTRAINT metas_financeiras_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.notifications ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.office_business_hours ADD CONSTRAINT office_business_hours_pkey PRIMARY KEY (office_id);
ALTER TABLE ONLY public.office_crm_funnel ADD CONSTRAINT office_crm_funnel_pkey PRIMARY KEY (office_id);
ALTER TABLE ONLY public.office_hidden_briefing_templates ADD CONSTRAINT office_hidden_briefing_templates_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.office_hidden_templates ADD CONSTRAINT office_hidden_templates_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.office_learned_questions ADD CONSTRAINT office_learned_questions_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.office_licenses ADD CONSTRAINT office_licenses_pkey PRIMARY KEY (office_id);
ALTER TABLE ONLY public.office_member_colors ADD CONSTRAINT office_member_colors_pkey PRIMARY KEY (office_id, profile_id);
ALTER TABLE ONLY public.office_sectors ADD CONSTRAINT office_sectors_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.office_template_order ADD CONSTRAINT office_template_order_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.offices ADD CONSTRAINT offices_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.orcamentos ADD CONSTRAINT orcamentos_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.orcamentos_despesas ADD CONSTRAINT orcamentos_despesas_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.orcamentos_receitas ADD CONSTRAINT orcamentos_receitas_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.plan_features ADD CONSTRAINT plan_features_pkey PRIMARY KEY (plan, feature);
ALTER TABLE ONLY public.plan_limits ADD CONSTRAINT plan_limits_pkey PRIMARY KEY (plan, limit_key);
ALTER TABLE ONLY public.plan_settings ADD CONSTRAINT plan_settings_pkey PRIMARY KEY (key);
ALTER TABLE ONLY public.profile_role_changes ADD CONSTRAINT profile_role_changes_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.profiles ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.project_columns ADD CONSTRAINT project_columns_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.project_construction_notes ADD CONSTRAINT project_construction_notes_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.project_construction_stages ADD CONSTRAINT project_construction_stages_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.project_files ADD CONSTRAINT project_files_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.project_folders ADD CONSTRAINT project_folders_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.project_guests ADD CONSTRAINT project_guests_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.project_items ADD CONSTRAINT project_items_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.project_meetings ADD CONSTRAINT project_meetings_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.project_proposals ADD CONSTRAINT project_proposals_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.project_recolhimentos ADD CONSTRAINT project_recolhimentos_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.project_references ADD CONSTRAINT project_references_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.project_tasks ADD CONSTRAINT project_tasks_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.project_team_members ADD CONSTRAINT project_team_members_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.project_template_task_checklists ADD CONSTRAINT project_template_task_checklists_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.project_template_tasks ADD CONSTRAINT project_template_tasks_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.project_templates ADD CONSTRAINT project_templates_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.projects ADD CONSTRAINT projects_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.suppliers ADD CONSTRAINT suppliers_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.task_activity_log ADD CONSTRAINT task_activity_log_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.task_checklist_items ADD CONSTRAINT task_checklist_items_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.task_checklists ADD CONSTRAINT task_checklists_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.task_collaborators ADD CONSTRAINT task_collaborators_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.task_comments ADD CONSTRAINT task_comments_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.task_followers ADD CONSTRAINT task_followers_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.task_recurrences ADD CONSTRAINT task_recurrences_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.task_status_history ADD CONSTRAINT task_status_history_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.task_time_blocks ADD CONSTRAINT task_time_blocks_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.task_time_logs ADD CONSTRAINT task_time_logs_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.time_logs ADD CONSTRAINT time_logs_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.transaction_categories ADD CONSTRAINT transaction_categories_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.user_preferences ADD CONSTRAINT user_preferences_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.work_shifts ADD CONSTRAINT work_shifts_pkey PRIMARY KEY (id);

-- UNIQUE (13)
ALTER TABLE ONLY public.clients ADD CONSTRAINT clients_office_id_cnpj_key UNIQUE (office_id, cnpj);
ALTER TABLE ONLY public.clients ADD CONSTRAINT clients_office_id_cpf_key UNIQUE (office_id, cpf);
ALTER TABLE ONLY public.office_hidden_briefing_templates ADD CONSTRAINT office_hidden_briefing_templates_office_id_template_id_key UNIQUE (office_id, template_id);
ALTER TABLE ONLY public.office_hidden_templates ADD CONSTRAINT office_hidden_templates_office_id_template_id_key UNIQUE (office_id, template_id);
ALTER TABLE ONLY public.office_learned_questions ADD CONSTRAINT uq_office_learned_questions_template_pergunta UNIQUE (office_id, template_id, pergunta_norm);
ALTER TABLE ONLY public.office_template_order ADD CONSTRAINT office_template_order_office_id_template_id_key UNIQUE (office_id, template_id);
ALTER TABLE ONLY public.project_guests ADD CONSTRAINT project_guests_invite_token_key UNIQUE (invite_token);
ALTER TABLE ONLY public.project_guests ADD CONSTRAINT uq_project_guests_project_email UNIQUE (project_id, email);
ALTER TABLE ONLY public.project_proposals ADD CONSTRAINT project_proposals_project_id_key UNIQUE (project_id);
ALTER TABLE ONLY public.project_team_members ADD CONSTRAINT project_team_members_unique UNIQUE (project_id, user_id);
ALTER TABLE ONLY public.task_collaborators ADD CONSTRAINT task_collaborators_unique_pair UNIQUE (task_id, user_id);
ALTER TABLE ONLY public.task_followers ADD CONSTRAINT task_followers_task_id_user_id_key UNIQUE (task_id, user_id);
ALTER TABLE ONLY public.user_preferences ADD CONSTRAINT user_preferences_user_id_office_id_key UNIQUE (user_id, office_id);

-- CHECK (38)
ALTER TABLE ONLY public.office_business_hours ADD CONSTRAINT chk_office_business_hours_range CHECK (((start_hour >= 0) AND (start_hour <= 23) AND (end_hour >= 1) AND (end_hour <= 24) AND (start_hour < end_hour)));
ALTER TABLE ONLY public.office_crm_funnel ADD CONSTRAINT chk_office_crm_funnel_stages CHECK (((jsonb_typeof(stages) = 'array'::text) AND (jsonb_array_length(stages) >= 1)));
ALTER TABLE ONLY public.office_licenses ADD CONSTRAINT office_licenses_billing_cycle_check CHECK ((billing_cycle = ANY (ARRAY['monthly'::text, 'yearly'::text])));
ALTER TABLE ONLY public.office_licenses ADD CONSTRAINT office_licenses_plan_check CHECK ((plan = ANY (ARRAY['basic'::text, 'pro'::text, 'premium'::text])));
ALTER TABLE ONLY public.office_licenses ADD CONSTRAINT office_licenses_status_check CHECK ((status = ANY (ARRAY['trial'::text, 'active'::text, 'past_due'::text, 'suspended'::text, 'canceled'::text])));
ALTER TABLE ONLY public.office_licenses ADD CONSTRAINT office_licenses_storage_gb_total_check CHECK ((storage_gb_total >= 0));
ALTER TABLE ONLY public.office_licenses ADD CONSTRAINT office_licenses_users_total_check CHECK ((users_total >= 0));
ALTER TABLE ONLY public.office_member_colors ADD CONSTRAINT office_member_colors_hue_check CHECK (((hue >= 0) AND (hue <= 359)));
ALTER TABLE ONLY public.offices ADD CONSTRAINT offices_margin_mode_check CHECK ((margin_mode = ANY (ARRAY['geral'::text, 'template'::text, 'categoria'::text])));
ALTER TABLE ONLY public.offices ADD CONSTRAINT offices_role_labels_shape CHECK (
CASE
    WHEN (role_labels IS NULL) THEN true
    WHEN (jsonb_typeof(role_labels) <> 'object'::text) THEN false
    ELSE ((((((role_labels - 'owner'::text) - 'admin'::text) - 'manager'::text) - 'team'::text) - 'member'::text) = '{}'::jsonb)
END);
ALTER TABLE ONLY public.orcamentos ADD CONSTRAINT check_dia_vencimento CHECK (((dia_vencimento >= 1) AND (dia_vencimento <= 31)));
ALTER TABLE ONLY public.orcamentos ADD CONSTRAINT check_orcamento_tipo CHECK ((tipo = ANY (ARRAY['receita'::text, 'despesa'::text])));
ALTER TABLE ONLY public.orcamentos_despesas ADD CONSTRAINT orcamentos_despesas_ano_check CHECK ((ano >= 2000));
ALTER TABLE ONLY public.orcamentos_despesas ADD CONSTRAINT orcamentos_despesas_mes_check CHECK (((mes >= 1) AND (mes <= 12)));
ALTER TABLE ONLY public.orcamentos_receitas ADD CONSTRAINT orcamentos_receitas_ano_check CHECK ((ano >= 2000));
ALTER TABLE ONLY public.orcamentos_receitas ADD CONSTRAINT orcamentos_receitas_mes_check CHECK (((mes >= 1) AND (mes <= 12)));
ALTER TABLE ONLY public.plan_features ADD CONSTRAINT plan_features_feature_check CHECK ((feature ~ '^[a-z][a-z0-9_]*$'::text));
ALTER TABLE ONLY public.plan_features ADD CONSTRAINT plan_features_plan_check CHECK ((plan = ANY (ARRAY['basic'::text, 'pro'::text, 'premium'::text])));
ALTER TABLE ONLY public.plan_limits ADD CONSTRAINT plan_limits_limit_key_check CHECK ((limit_key = ANY (ARRAY['max_users'::text, 'max_guests_client'::text, 'max_guests_builder'::text])));
ALTER TABLE ONLY public.plan_limits ADD CONSTRAINT plan_limits_plan_check CHECK ((plan = ANY (ARRAY['basic'::text, 'pro'::text, 'premium'::text])));
ALTER TABLE ONLY public.plan_limits ADD CONSTRAINT plan_limits_value_check CHECK (((value IS NULL) OR (value >= 0)));
ALTER TABLE ONLY public.plan_settings ADD CONSTRAINT plan_settings_key_check CHECK ((key = ANY (ARRAY['trial_days'::text, 'grace_days'::text, 'trial_plan'::text])));
ALTER TABLE ONLY public.plan_settings ADD CONSTRAINT plan_settings_valor_por_chave CHECK ((((key = ANY (ARRAY['trial_days'::text, 'grace_days'::text])) AND (value IS NOT NULL) AND (value >= 0) AND (value_text IS NULL)) OR ((key = 'trial_plan'::text) AND (value_text IS NOT NULL) AND (value_text = ANY (ARRAY['basic'::text, 'pro'::text, 'premium'::text])) AND (value IS NULL))));
ALTER TABLE ONLY public.profiles ADD CONSTRAINT chk_profiles_exit_warning_interval CHECK (((exit_warning_interval_min >= 5) AND (exit_warning_interval_min <= 480)));
ALTER TABLE ONLY public.profiles ADD CONSTRAINT profiles_role_check CHECK ((role = ANY (ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'team'::text, 'member'::text, 'client'::text])));
ALTER TABLE ONLY public.project_columns ADD CONSTRAINT project_columns_modelo_sem_geral CHECK (((template_id IS NULL) OR (lower(btrim(COALESCE(title, ''::text))) <> 'geral'::text)));
ALTER TABLE ONLY public.project_columns ADD CONSTRAINT project_columns_owner_check CHECK ((((((project_id IS NOT NULL))::integer + ((template_id IS NOT NULL))::integer) + ((sector_id IS NOT NULL))::integer) = 1));
ALTER TABLE ONLY public.project_construction_stages ADD CONSTRAINT project_construction_stages_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'in_progress'::text, 'completed'::text, 'blocked'::text])));
ALTER TABLE ONLY public.project_guests ADD CONSTRAINT project_guests_access_level_check CHECK ((access_level = ANY (ARRAY['client'::text, 'builder'::text])));
ALTER TABLE ONLY public.project_guests ADD CONSTRAINT project_guests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'active'::text, 'revoked'::text])));
ALTER TABLE ONLY public.project_recolhimentos ADD CONSTRAINT project_recolhimentos_acao_ao_reabrir_check CHECK ((acao_ao_reabrir = ANY (ARRAY['devolver'::text, 'manter'::text, 'substituido'::text])));
ALTER TABLE ONLY public.project_recolhimentos ADD CONSTRAINT project_recolhimentos_reabertura CHECK (((reaberto_em IS NULL) = (acao_ao_reabrir IS NULL)));
ALTER TABLE ONLY public.project_tasks ADD CONSTRAINT project_tasks_card_color_check CHECK (((card_color IS NULL) OR (card_color = ANY (ARRAY['#EF4444'::text, '#F59E0B'::text, '#10B981'::text, '#3B82F6'::text, '#8B5CF6'::text, '#6B7280'::text]))));
ALTER TABLE ONLY public.project_tasks ADD CONSTRAINT project_tasks_status_check CHECK ((status = ANY (ARRAY['standby'::text, 'todo'::text, 'doing'::text, 'in_progress'::text, 'review'::text, 'stuck'::text, 'blocked'::text, 'done'::text])));
ALTER TABLE ONLY public.task_recurrences ADD CONSTRAINT task_recurrences_end_type_check CHECK ((end_type = ANY (ARRAY['never'::text, 'until_date'::text, 'after_count'::text])));
ALTER TABLE ONLY public.task_recurrences ADD CONSTRAINT task_recurrences_frequency_check CHECK ((frequency = ANY (ARRAY['daily'::text, 'weekly'::text, 'monthly'::text])));
ALTER TABLE ONLY public.transaction_categories ADD CONSTRAINT chk_transaction_categories_dre_group CHECK ((dre_group = ANY (ARRAY['receita_bruta'::text, 'deducao'::text, 'custo_direto'::text, 'remuneracao_socios'::text, 'despesa_operacional'::text, 'financeiro'::text, 'fora_dre'::text])));
ALTER TABLE ONLY public.work_shifts ADD CONSTRAINT chk_work_shifts_ended_reason CHECK (((ended_reason IS NULL) OR ((ended_at IS NOT NULL) AND (ended_reason = ANY (ARRAY['pause'::text, 'end'::text])))));

-- FK (149)
ALTER TABLE ONLY public.briefing_templates ADD CONSTRAINT briefing_templates_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id);
ALTER TABLE ONLY public.briefing_templates ADD CONSTRAINT briefing_templates_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE ONLY public.briefings ADD CONSTRAINT briefings_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.briefings ADD CONSTRAINT briefings_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id);
ALTER TABLE ONLY public.briefings ADD CONSTRAINT briefings_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.briefings ADD CONSTRAINT briefings_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE ONLY public.clients ADD CONSTRAINT clients_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id);
ALTER TABLE ONLY public.clients ADD CONSTRAINT clients_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE ONLY public.configuracoes_financeiras ADD CONSTRAINT configuracoes_financeiras_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id);
ALTER TABLE ONLY public.construction_template_stages ADD CONSTRAINT construction_template_stages_construction_template_id_fkey FOREIGN KEY (construction_template_id) REFERENCES construction_templates(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.construction_templates ADD CONSTRAINT construction_templates_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.kanban_cards ADD CONSTRAINT kanban_cards_column_id_fkey FOREIGN KEY (column_id) REFERENCES kanban_columns(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.kanban_columns ADD CONSTRAINT kanban_columns_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE ONLY public.lancamento_anexos ADD CONSTRAINT fk_anexos_lancamento FOREIGN KEY (lancamento_id) REFERENCES lancamentos(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.lancamento_anexos ADD CONSTRAINT lancamento_anexos_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id);
ALTER TABLE ONLY public.lancamentos ADD CONSTRAINT fk_lancamentos_categoria FOREIGN KEY (categoria_id) REFERENCES transaction_categories(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.lancamentos ADD CONSTRAINT fk_lancamentos_cliente FOREIGN KEY (cliente_id) REFERENCES clients(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.lancamentos ADD CONSTRAINT fk_lancamentos_fornecedor FOREIGN KEY (fornecedor_id) REFERENCES suppliers(id);
ALTER TABLE ONLY public.lancamentos ADD CONSTRAINT fk_lancamentos_orcamento_origem FOREIGN KEY (orcamento_origem_id) REFERENCES orcamentos(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.lancamentos ADD CONSTRAINT fk_lancamentos_projeto FOREIGN KEY (projeto_id) REFERENCES projects(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.lancamentos ADD CONSTRAINT lancamentos_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id);
ALTER TABLE ONLY public.lancamentos ADD CONSTRAINT lancamentos_orcamento_origem_id_fkey FOREIGN KEY (orcamento_origem_id) REFERENCES orcamentos(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.lancamentos ADD CONSTRAINT lancamentos_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE ONLY public.license_events ADD CONSTRAINT license_events_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.metas_categorias ADD CONSTRAINT metas_categorias_categoria_id_fkey FOREIGN KEY (categoria_id) REFERENCES transaction_categories(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.metas_categorias ADD CONSTRAINT metas_categorias_meta_id_fkey FOREIGN KEY (meta_id) REFERENCES metas_financeiras(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.metas_financeiras ADD CONSTRAINT metas_financeiras_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE ONLY public.notifications ADD CONSTRAINT notifications_recipient_id_fkey FOREIGN KEY (recipient_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.office_business_hours ADD CONSTRAINT office_business_hours_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.office_crm_funnel ADD CONSTRAINT office_crm_funnel_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.office_crm_funnel ADD CONSTRAINT office_crm_funnel_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE ONLY public.office_hidden_briefing_templates ADD CONSTRAINT office_hidden_briefing_templates_hidden_by_fkey FOREIGN KEY (hidden_by) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE ONLY public.office_hidden_briefing_templates ADD CONSTRAINT office_hidden_briefing_templates_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.office_hidden_briefing_templates ADD CONSTRAINT office_hidden_briefing_templates_template_id_fkey FOREIGN KEY (template_id) REFERENCES briefing_templates(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.office_hidden_templates ADD CONSTRAINT office_hidden_templates_hidden_by_fkey FOREIGN KEY (hidden_by) REFERENCES profiles(id) ON UPDATE CASCADE;
ALTER TABLE ONLY public.office_hidden_templates ADD CONSTRAINT office_hidden_templates_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.office_hidden_templates ADD CONSTRAINT office_hidden_templates_template_id_fkey FOREIGN KEY (template_id) REFERENCES project_templates(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.office_learned_questions ADD CONSTRAINT office_learned_questions_created_by_fkey FOREIGN KEY (created_by) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE ONLY public.office_learned_questions ADD CONSTRAINT office_learned_questions_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.office_learned_questions ADD CONSTRAINT office_learned_questions_source_briefing_id_fkey FOREIGN KEY (source_briefing_id) REFERENCES briefings(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.office_learned_questions ADD CONSTRAINT office_learned_questions_template_id_fkey FOREIGN KEY (template_id) REFERENCES briefing_templates(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.office_licenses ADD CONSTRAINT office_licenses_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.office_member_colors ADD CONSTRAINT office_member_colors_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.office_member_colors ADD CONSTRAINT office_member_colors_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.office_sectors ADD CONSTRAINT office_sectors_created_by_fkey FOREIGN KEY (created_by) REFERENCES profiles(id) ON UPDATE CASCADE;
ALTER TABLE ONLY public.office_sectors ADD CONSTRAINT office_sectors_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.office_template_order ADD CONSTRAINT office_template_order_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.office_template_order ADD CONSTRAINT office_template_order_template_id_fkey FOREIGN KEY (template_id) REFERENCES project_templates(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.orcamentos ADD CONSTRAINT fk_orcamentos_categoria FOREIGN KEY (categoria_id) REFERENCES transaction_categories(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.orcamentos ADD CONSTRAINT fk_orcamentos_cliente FOREIGN KEY (cliente_id) REFERENCES clients(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.orcamentos ADD CONSTRAINT fk_orcamentos_fornecedor FOREIGN KEY (fornecedor_id) REFERENCES suppliers(id);
ALTER TABLE ONLY public.orcamentos ADD CONSTRAINT fk_orcamentos_projeto FOREIGN KEY (projeto_id) REFERENCES projects(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.orcamentos ADD CONSTRAINT orcamentos_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id);
ALTER TABLE ONLY public.orcamentos ADD CONSTRAINT orcamentos_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE ONLY public.orcamentos_despesas ADD CONSTRAINT orcamentos_despesas_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.orcamentos_receitas ADD CONSTRAINT orcamentos_receitas_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.profiles ADD CONSTRAINT profiles_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id);
ALTER TABLE ONLY public.project_columns ADD CONSTRAINT project_columns_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id);
ALTER TABLE ONLY public.project_columns ADD CONSTRAINT project_columns_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_columns ADD CONSTRAINT project_columns_sector_id_fkey FOREIGN KEY (sector_id) REFERENCES office_sectors(id);
ALTER TABLE ONLY public.project_columns ADD CONSTRAINT project_columns_template_id_fkey FOREIGN KEY (template_id) REFERENCES project_templates(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_columns ADD CONSTRAINT project_columns_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE ONLY public.project_construction_notes ADD CONSTRAINT project_construction_notes_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_construction_notes ADD CONSTRAINT project_construction_notes_stage_id_fkey FOREIGN KEY (stage_id) REFERENCES project_construction_stages(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.project_construction_notes ADD CONSTRAINT project_construction_notes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.project_construction_stages ADD CONSTRAINT project_construction_stages_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_files ADD CONSTRAINT project_files_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.project_files ADD CONSTRAINT project_files_folder_id_fkey FOREIGN KEY (folder_id) REFERENCES project_folders(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_files ADD CONSTRAINT project_files_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_folders ADD CONSTRAINT project_folders_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.project_folders ADD CONSTRAINT project_folders_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_guests ADD CONSTRAINT project_guests_invited_by_fkey FOREIGN KEY (invited_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.project_guests ADD CONSTRAINT project_guests_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_guests ADD CONSTRAINT project_guests_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.project_items ADD CONSTRAINT project_items_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.project_items ADD CONSTRAINT project_items_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_meetings ADD CONSTRAINT project_meetings_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.project_meetings ADD CONSTRAINT project_meetings_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id);
ALTER TABLE ONLY public.project_meetings ADD CONSTRAINT project_meetings_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_proposals ADD CONSTRAINT project_proposals_closed_by_fkey FOREIGN KEY (closed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.project_proposals ADD CONSTRAINT project_proposals_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_proposals ADD CONSTRAINT project_proposals_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_recolhimentos ADD CONSTRAINT project_recolhimentos_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_recolhimentos ADD CONSTRAINT project_recolhimentos_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_recolhimentos ADD CONSTRAINT project_recolhimentos_reaberto_por_fkey FOREIGN KEY (reaberto_por) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.project_recolhimentos ADD CONSTRAINT project_recolhimentos_recolhido_por_fkey FOREIGN KEY (recolhido_por) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.project_references ADD CONSTRAINT project_references_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.project_references ADD CONSTRAINT project_references_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_tasks ADD CONSTRAINT project_tasks_assignee_id_fkey FOREIGN KEY (assignee_id) REFERENCES profiles(id) ON UPDATE CASCADE;
ALTER TABLE ONLY public.project_tasks ADD CONSTRAINT project_tasks_column_id_fkey FOREIGN KEY (column_id) REFERENCES project_columns(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.project_tasks ADD CONSTRAINT project_tasks_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id);
ALTER TABLE ONLY public.project_tasks ADD CONSTRAINT project_tasks_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_tasks ADD CONSTRAINT project_tasks_recurrence_id_fkey FOREIGN KEY (recurrence_id) REFERENCES task_recurrences(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.project_tasks ADD CONSTRAINT project_tasks_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE ONLY public.project_team_members ADD CONSTRAINT project_team_members_added_by_fkey FOREIGN KEY (added_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.project_team_members ADD CONSTRAINT project_team_members_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_team_members ADD CONSTRAINT project_team_members_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_team_members ADD CONSTRAINT project_team_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.project_template_task_checklists ADD CONSTRAINT project_template_task_checklists_template_task_id_fkey FOREIGN KEY (template_task_id) REFERENCES project_template_tasks(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_template_tasks ADD CONSTRAINT project_template_tasks_template_column_id_fkey FOREIGN KEY (template_column_id) REFERENCES project_columns(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_templates ADD CONSTRAINT project_templates_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.project_templates ADD CONSTRAINT project_templates_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE ONLY public.projects ADD CONSTRAINT fk_projects_category FOREIGN KEY (category_id) REFERENCES transaction_categories(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.projects ADD CONSTRAINT projects_categoria_id_fkey FOREIGN KEY (categoria_id) REFERENCES categorias_projetos(id);
ALTER TABLE ONLY public.projects ADD CONSTRAINT projects_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.projects ADD CONSTRAINT projects_current_column_id_fkey FOREIGN KEY (current_column_id) REFERENCES project_columns(id);
ALTER TABLE ONLY public.projects ADD CONSTRAINT projects_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id);
ALTER TABLE ONLY public.projects ADD CONSTRAINT projects_template_id_fkey FOREIGN KEY (template_id) REFERENCES project_templates(id);
ALTER TABLE ONLY public.suppliers ADD CONSTRAINT suppliers_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.suppliers ADD CONSTRAINT suppliers_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE ONLY public.task_activity_log ADD CONSTRAINT task_activity_log_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES profiles(id) ON UPDATE CASCADE;
ALTER TABLE ONLY public.task_activity_log ADD CONSTRAINT task_activity_log_task_id_fkey FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.task_checklist_items ADD CONSTRAINT task_checklist_items_assignee_id_fkey FOREIGN KEY (assignee_id) REFERENCES auth.users(id);
ALTER TABLE ONLY public.task_checklist_items ADD CONSTRAINT task_checklist_items_task_id_fkey FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.task_checklists ADD CONSTRAINT task_checklists_assignee_id_fkey FOREIGN KEY (assignee_id) REFERENCES profiles(id) ON UPDATE CASCADE;
ALTER TABLE ONLY public.task_checklists ADD CONSTRAINT task_checklists_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id);
ALTER TABLE ONLY public.task_checklists ADD CONSTRAINT task_checklists_task_id_fkey FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.task_checklists ADD CONSTRAINT task_checklists_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.task_collaborators ADD CONSTRAINT task_collaborators_task_id_fkey FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.task_collaborators ADD CONSTRAINT task_collaborators_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.task_comments ADD CONSTRAINT task_comments_task_id_fkey FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.task_comments ADD CONSTRAINT task_comments_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.task_followers ADD CONSTRAINT task_followers_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.task_followers ADD CONSTRAINT task_followers_task_id_fkey FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.task_followers ADD CONSTRAINT task_followers_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.task_recurrences ADD CONSTRAINT task_recurrences_created_by_fkey FOREIGN KEY (created_by) REFERENCES profiles(id) ON UPDATE CASCADE;
ALTER TABLE ONLY public.task_recurrences ADD CONSTRAINT task_recurrences_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.task_recurrences ADD CONSTRAINT task_recurrences_source_task_id_fkey FOREIGN KEY (source_task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.task_status_history ADD CONSTRAINT task_status_history_changed_by_fkey FOREIGN KEY (changed_by) REFERENCES profiles(id) ON UPDATE CASCADE;
ALTER TABLE ONLY public.task_status_history ADD CONSTRAINT task_status_history_task_id_fkey FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.task_time_blocks ADD CONSTRAINT task_time_blocks_task_id_fkey FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.task_time_logs ADD CONSTRAINT task_time_logs_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.task_time_logs ADD CONSTRAINT task_time_logs_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id);
ALTER TABLE ONLY public.task_time_logs ADD CONSTRAINT task_time_logs_task_id_fkey FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.task_time_logs ADD CONSTRAINT task_time_logs_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.task_time_logs ADD CONSTRAINT task_time_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE ONLY public.time_logs ADD CONSTRAINT time_logs_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id);
ALTER TABLE ONLY public.time_logs ADD CONSTRAINT time_logs_task_id_fkey FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.time_logs ADD CONSTRAINT time_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE ONLY public.transaction_categories ADD CONSTRAINT transaction_categories_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id);
ALTER TABLE ONLY public.transaction_categories ADD CONSTRAINT transaction_categories_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES transaction_categories(id);
ALTER TABLE ONLY public.transaction_categories ADD CONSTRAINT transaction_categories_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE ONLY public.transaction_categories ADD CONSTRAINT transaction_categories_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);
ALTER TABLE ONLY public.user_preferences ADD CONSTRAINT user_preferences_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.user_preferences ADD CONSTRAINT user_preferences_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE ONLY public.work_shifts ADD CONSTRAINT work_shifts_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.work_shifts ADD CONSTRAINT work_shifts_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id);
ALTER TABLE ONLY public.work_shifts ADD CONSTRAINT work_shifts_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.work_shifts ADD CONSTRAINT work_shifts_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);

-- ----------------------------------------------------------------------------
-- 3. Indices
-- ----------------------------------------------------------------------------
CREATE INDEX idx_templates_office ON public.briefing_templates USING btree (office_id);
CREATE INDEX idx_briefings_office_id ON public.briefings USING btree (office_id);
CREATE INDEX idx_briefings_project_id ON public.briefings USING btree (project_id);
CREATE INDEX idx_briefings_template_id ON public.briefings USING btree (template_id);
CREATE INDEX idx_clients_office_id ON public.clients USING btree (office_id);
CREATE INDEX idx_config_fin_office ON public.configuracoes_financeiras USING btree (office_id);
CREATE INDEX idx_configuracoes_financeiras_office_id ON public.configuracoes_financeiras USING btree (office_id);
CREATE INDEX idx_construction_template_stages_template_id ON public.construction_template_stages USING btree (construction_template_id);
CREATE INDEX idx_construction_templates_office_id ON public.construction_templates USING btree (office_id);
CREATE INDEX idx_anexos_office ON public.lancamento_anexos USING btree (office_id);
CREATE INDEX idx_lancamento_anexos_office ON public.lancamento_anexos USING btree (office_id);
CREATE INDEX idx_lancamentos_categoria_id ON public.lancamentos USING btree (categoria_id);
CREATE INDEX idx_lancamentos_fornecedor ON public.lancamentos USING btree (fornecedor_id) WHERE (fornecedor_id IS NOT NULL);
CREATE INDEX idx_lancamentos_office_id ON public.lancamentos USING btree (office_id);
CREATE INDEX idx_lancamentos_orcamento_origem_id ON public.lancamentos USING btree (orcamento_origem_id);
CREATE INDEX idx_lancamentos_pago ON public.lancamentos USING btree (pago);
CREATE INDEX idx_lancamentos_projeto_id ON public.lancamentos USING btree (projeto_id);
CREATE INDEX idx_license_events_office ON public.license_events USING btree (office_id, occurred_at DESC);
CREATE INDEX idx_metas_financeiras_office_id ON public.metas_financeiras USING btree (office_id);
CREATE INDEX idx_notifications_recipient ON public.notifications USING btree (recipient_id, created_at DESC);
CREATE INDEX idx_notifications_recipient_event_created ON public.notifications USING btree (recipient_id, event_type, created_at DESC);
CREATE INDEX idx_notifications_recipient_unread ON public.notifications USING btree (recipient_id, is_read) WHERE (is_read = false);
CREATE INDEX idx_orcamentos_ativo ON public.orcamentos USING btree (ativo);
CREATE INDEX idx_orcamentos_categoria_id ON public.orcamentos USING btree (categoria_id);
CREATE INDEX idx_orcamentos_office_id ON public.orcamentos USING btree (office_id);
CREATE INDEX idx_orcamentos_projeto_id ON public.orcamentos USING btree (projeto_id);
CREATE INDEX idx_orcamentos_despesas_ativo ON public.orcamentos_despesas USING btree (user_id, ativo);
CREATE INDEX idx_orcamentos_despesas_periodo ON public.orcamentos_despesas USING btree (user_id, mes, ano, ativo);
CREATE INDEX idx_orcamentos_despesas_user_id ON public.orcamentos_despesas USING btree (user_id);
CREATE INDEX idx_orcamentos_receitas_ativo ON public.orcamentos_receitas USING btree (user_id, ativo);
CREATE INDEX idx_orcamentos_receitas_periodo ON public.orcamentos_receitas USING btree (user_id, mes, ano, ativo);
CREATE INDEX idx_orcamentos_receitas_user_id ON public.orcamentos_receitas USING btree (user_id);
CREATE INDEX idx_profile_role_changes_office ON public.profile_role_changes USING btree (office_id, created_at DESC);
CREATE INDEX idx_profile_role_changes_target ON public.profile_role_changes USING btree (target_user_id, created_at DESC);
CREATE INDEX idx_profiles_office_id ON public.profiles USING btree (office_id);
CREATE INDEX idx_profiles_role ON public.profiles USING btree (role);
CREATE UNIQUE INDEX uq_profiles_one_active_owner_per_office ON public.profiles USING btree (office_id) WHERE ((role = 'owner'::text) AND (is_active IS NOT FALSE));
CREATE INDEX idx_project_columns_project_id ON public.project_columns USING btree (project_id) WHERE (project_id IS NOT NULL);
CREATE INDEX idx_project_columns_template_id ON public.project_columns USING btree (template_id) WHERE (template_id IS NOT NULL);
CREATE UNIQUE INDEX project_columns_one_general_per_project ON public.project_columns USING btree (project_id) WHERE is_general;
CREATE INDEX idx_project_construction_notes_office_id ON public.project_construction_notes USING btree (office_id);
CREATE INDEX idx_project_construction_notes_project_id ON public.project_construction_notes USING btree (project_id);
CREATE INDEX idx_project_construction_notes_stage_id ON public.project_construction_notes USING btree (stage_id);
CREATE INDEX idx_project_construction_notes_user_id ON public.project_construction_notes USING btree (user_id);
CREATE INDEX idx_project_construction_stages_office_id ON public.project_construction_stages USING btree (office_id);
CREATE INDEX idx_project_construction_stages_project_id ON public.project_construction_stages USING btree (project_id);
CREATE INDEX idx_project_construction_stages_status ON public.project_construction_stages USING btree (status);
CREATE INDEX idx_project_guests_office_id ON public.project_guests USING btree (office_id);
CREATE INDEX idx_project_guests_project_id ON public.project_guests USING btree (project_id);
CREATE INDEX idx_project_guests_status ON public.project_guests USING btree (status);
CREATE INDEX idx_project_guests_user_id ON public.project_guests USING btree (user_id);
CREATE INDEX project_recolhimentos_projeto ON public.project_recolhimentos USING btree (project_id, recolhido_em DESC);
CREATE UNIQUE INDEX project_recolhimentos_um_aberto ON public.project_recolhimentos USING btree (project_id) WHERE (reaberto_em IS NULL);
CREATE INDEX idx_project_tasks_assignee_id ON public.project_tasks USING btree (assignee_id);
CREATE INDEX idx_project_tasks_column_id ON public.project_tasks USING btree (column_id);
CREATE INDEX idx_project_tasks_office_id ON public.project_tasks USING btree (office_id);
CREATE INDEX idx_project_tasks_project_id ON public.project_tasks USING btree (project_id);
CREATE UNIQUE INDEX idx_unique_task_per_recurrence_date ON public.project_tasks USING btree (recurrence_id, due_date) WHERE (recurrence_id IS NOT NULL);
CREATE INDEX project_team_members_user_idx ON public.project_team_members USING btree (user_id);
CREATE INDEX idx_project_templates_office_id ON public.project_templates USING btree (office_id);
CREATE INDEX idx_projects_client_id ON public.projects USING btree (client_id);
CREATE INDEX idx_projects_deadline ON public.projects USING btree (deadline);
CREATE INDEX idx_projects_lost ON public.projects USING btree (lost) WHERE (lost = true);
CREATE INDEX idx_projects_office_id ON public.projects USING btree (office_id);
CREATE INDEX idx_projects_status ON public.projects USING btree (status);
CREATE UNIQUE INDEX idx_suppliers_office_name_unique ON public.suppliers USING btree (office_id, lower(TRIM(BOTH FROM name)));
CREATE INDEX idx_task_activity_log_created_at ON public.task_activity_log USING btree (created_at DESC);
CREATE INDEX idx_task_activity_log_task_event_created ON public.task_activity_log USING btree (task_id, event_type, created_at DESC);
CREATE INDEX idx_task_activity_log_task_id ON public.task_activity_log USING btree (task_id);
CREATE INDEX idx_task_checklists_task_id ON public.task_checklists USING btree (task_id);
CREATE INDEX idx_task_followers_task_id ON public.task_followers USING btree (task_id);
CREATE INDEX idx_task_followers_user_id ON public.task_followers USING btree (user_id);
CREATE UNIQUE INDEX idx_unique_active_source_task ON public.task_recurrences USING btree (source_task_id) WHERE (active = true);
CREATE INDEX idx_time_logs_office ON public.task_time_logs USING btree (office_id);
CREATE UNIQUE INDEX uq_task_time_logs_one_open_per_user ON public.task_time_logs USING btree (user_id) WHERE (end_time IS NULL);
CREATE INDEX idx_transaction_categories_office_id ON public.transaction_categories USING btree (office_id);
CREATE INDEX idx_transaction_categories_parent_id ON public.transaction_categories USING btree (parent_id);
CREATE UNIQUE INDEX uq_transaction_categories_profile ON public.transaction_categories USING btree (office_id, profile_id) WHERE (profile_id IS NOT NULL);
CREATE UNIQUE INDEX uq_transaction_categories_system_key ON public.transaction_categories USING btree (office_id, system_key) WHERE (system_key IS NOT NULL);
CREATE INDEX idx_work_shifts_office ON public.work_shifts USING btree (office_id);
CREATE UNIQUE INDEX uq_work_shifts_open_shift ON public.work_shifts USING btree (user_id) WHERE (ended_at IS NULL);

-- ----------------------------------------------------------------------------
-- 4. Funcoes (111)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.audit_profile_role()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    INSERT INTO public.profile_role_changes (office_id, target_user_id, changed_by, old_role, new_role)
    VALUES (COALESCE(NEW.office_id, OLD.office_id), NEW.id, auth.uid(), OLD.role, NEW.role);
  END IF;
  RETURN NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.auto_assign_template_fallback()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_template_id uuid;
BEGIN
    -- Só roda se o projeto foi criado SEM template (template_id é NULL)
    IF NEW.template_id IS NULL AND NEW.categoria_id IS NOT NULL THEN
        -- Tenta achar um template que pertença a essa categoria
        SELECT id INTO v_template_id
        FROM public.project_templates
        WHERE category_id = NEW.categoria_id 
           OR categoria_id = NEW.categoria_id
        LIMIT 1;
        IF v_template_id IS NOT NULL THEN
            NEW.template_id := v_template_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.calc_project_progress(p_project_id uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN count(*) = 0 THEN NULL
              ELSE round(100.0 * count(*) FILTER (WHERE public.is_done_task_status(t.status)) / count(*))::integer
         END
    FROM public.project_tasks t
    LEFT JOIN public.project_columns c ON c.id = t.column_id
   WHERE t.project_id = p_project_id
     AND c.is_general IS NOT TRUE;
$function$;

CREATE OR REPLACE FUNCTION public.caller_can_manage_role(target_role text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE public.caller_role()
    WHEN 'owner'   THEN true
    WHEN 'admin'   THEN COALESCE(target_role, 'member') IN ('manager', 'team', 'member')
    WHEN 'manager' THEN COALESCE(target_role, 'member') IN ('team', 'member')
    ELSE false
  END
$function$;

CREATE OR REPLACE FUNCTION public.caller_can_manage_user(target_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE((
    SELECT public.caller_can_manage_role(p.role)
    FROM public.profiles p
    WHERE p.id = target_user AND p.office_id = public.get_my_office_id()
  ), false)
$function$;

CREATE OR REPLACE FUNCTION public.caller_role()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT role FROM public.profiles WHERE id = auth.uid()
$function$;

CREATE OR REPLACE FUNCTION public.can_edit_task(p_task_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.project_tasks t
    WHERE t.id = p_task_id
      AND t.office_id = public.get_my_office_id()
      AND (public.has_role(ARRAY['owner', 'admin', 'manager'])
           OR t.assignee_id = auth.uid()
           OR public.is_project_team_member(t.project_id)));
$function$;

CREATE OR REPLACE FUNCTION public.can_work_on_project(p_project_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT p_project_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = p_project_id AND p.office_id = public.get_my_office_id())
     AND (public.has_role(ARRAY['owner', 'admin', 'manager']) OR public.is_project_team_member(p_project_id));
$function$;

CREATE OR REPLACE FUNCTION public.claim_invite(lookup_token uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_caller_id    uuid;
  v_caller_email text;
  v_guest        record;
  v_rows_updated integer;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'claim_invite: caller is not authenticated';
  END IF;

  SELECT id, email, expires_at INTO v_guest
  FROM public.project_guests
  WHERE invite_token = lookup_token
    AND status = 'pending'
    AND user_id IS NULL
  LIMIT 1;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_guest.expires_at IS NOT NULL AND v_guest.expires_at < now() THEN
    RAISE EXCEPTION 'Este convite expirou. Peça um novo convite ao escritório.';
  END IF;

  SELECT lower(u.email) INTO v_caller_email FROM auth.users u WHERE u.id = v_caller_id;
  IF v_caller_email IS DISTINCT FROM lower(v_guest.email) THEN
    RAISE EXCEPTION 'Este convite foi enviado para %. Entre com essa conta para aceitá-lo.', v_guest.email;
  END IF;

  UPDATE public.project_guests
  SET status = 'active', user_id = v_caller_id, updated_at = now()
  WHERE id = v_guest.id AND status = 'pending' AND user_id IS NULL;
  GET DIAGNOSTICS v_rows_updated = ROW_COUNT;
  RETURN v_rows_updated = 1;
END;
$function$;

CREATE OR REPLACE FUNCTION public.cleanup_old_read_notifications()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  DELETE FROM notifications
  WHERE is_read = true
    AND created_at < NOW() - INTERVAL '30 days';
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.clear_blocked_reason()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.status != 'stuck' AND OLD.status = 'stuck' THEN
    NEW.blocked_reason = NULL;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.clone_project_structure(p_template_id uuid, p_project_id uuid, p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_col_record RECORD;
  v_new_col_id UUID;
  v_task_record RECORD;
  v_new_task_id UUID;
  v_office_id UUID;
BEGIN
  -- office_id ADICIONADO: resolvido a partir do projeto de destino,
  -- já que a function não recebe p_office_id como parâmetro.
  SELECT office_id INTO v_office_id FROM projects WHERE id = p_project_id;

  -- Loop Colunas
  FOR v_col_record IN SELECT * FROM project_columns WHERE template_id = p_template_id ORDER BY order_index LOOP
    INSERT INTO project_columns (project_id, title, order_index, user_id, office_id)
    VALUES (p_project_id, v_col_record.title, v_col_record.order_index, p_user_id, v_office_id)
    RETURNING id INTO v_new_col_id;

    -- Loop Tarefas
    FOR v_task_record IN SELECT * FROM project_template_tasks WHERE template_column_id = v_col_record.id ORDER BY order_index LOOP
      INSERT INTO project_tasks (project_id, column_id, content, order_index, user_id, priority, task_status, completed, office_id)
      VALUES (p_project_id, v_new_col_id, v_task_record.content, v_task_record.order_index, p_user_id, 'medium', 'todo', false, v_office_id)
      RETURNING id INTO v_new_task_id;

      -- Loop Checklists (inalterado — task_checklists não tem office_id)
      INSERT INTO task_checklists (task_id, content, order_index, is_completed, user_id)
      SELECT v_new_task_id, content, order_index, false, p_user_id
      FROM project_template_task_checklists WHERE template_task_id = v_task_record.id;
    END LOOP;
  END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION public.copy_learned_questions(p_source_template_id uuid, p_target_template_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_office uuid := public.get_my_office_id();
  v_rows   integer;
BEGIN
  IF v_office IS NULL OR p_source_template_id IS NULL OR p_target_template_id IS NULL
     OR p_source_template_id = p_target_template_id THEN
    RETURN 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.briefing_templates t
                  WHERE t.id = p_target_template_id AND t.office_id = v_office AND NOT t.is_system_template) THEN
    RETURN 0;
  END IF;
  INSERT INTO public.office_learned_questions (office_id, template_id, pergunta, created_by, uses_count, last_used_at)
  SELECT v_office, p_target_template_id, s.pergunta, auth.uid(), s.uses_count, s.last_used_at
    FROM public.office_learned_questions s
   WHERE s.office_id = v_office AND s.template_id = p_source_template_id
  ON CONFLICT (office_id, template_id, pergunta_norm) DO NOTHING;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows;
END;
$function$;

-- funcao create_project_complete: contem chaves, exclamacao ou e-comercial, que o FireDAC (Migrate) altera ou descarta
-- em silencio; criado por SQL dinamico com os caracteres recompostos por chr(). Texto final identico ao original.
DO $mig$ BEGIN EXECUTE replace(replace(replace(replace($src$CREATE OR REPLACE FUNCTION public.create_project_complete(p_title text, p_client_id uuid, p_category_id uuid, p_user_id uuid, p_office_id uuid, p_template_id uuid DEFAULT NULL::uuid, p_status text DEFAULT 'Novo Projeto'::text, p_progress integer DEFAULT 0, p_budget numeric DEFAULT 0, p_obs text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_project_id UUID;
  v_project_json JSON;
  v_template_column RECORD;
  v_template_task RECORD;
  v_template_checklist RECORD;
  v_column_count INTEGER := 0;
  v_task_count INTEGER := 0;
  v_checklist_count INTEGER := 0;
  v_new_column_id UUID;
  v_new_task_id UUID;
  v_column_id_map JSONB := '@@LB@@@@RB@@'::JSONB;
  v_task_id_map JSONB := '@@LB@@@@RB@@'::JSONB;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'create_project_complete: usuário não autenticado' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'create_project_complete: p_user_id difere do usuário logado' USING ERRCODE = '42501';
  END IF;
  IF p_office_id IS NULL OR p_office_id IS DISTINCT FROM public.get_my_office_id() THEN
    RAISE EXCEPTION 'create_project_complete: p_office_id difere do escritório do usuário' USING ERRCODE = '42501';
  END IF;
  IF NOT public.has_role(ARRAY['owner','admin','manager']) THEN
    RAISE EXCEPTION 'create_project_complete: só owner, admin ou manager criam projetos' USING ERRCODE = '42501';
  END IF;
  IF p_template_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.project_templates t
       WHERE t.id = p_template_id AND (t.is_system = true OR t.office_id = p_office_id)) THEN
    RAISE EXCEPTION 'create_project_complete: template inválido para este escritório' USING ERRCODE = '42501';
  END IF;

  BEGIN
    INSERT INTO projects (
      title, client_id, category_id, user_id, office_id, template_id,
      status, progress, budget, observacoes_contratante, created_at, updated_at
    ) VALUES (
      p_title, p_client_id, p_category_id, p_user_id, p_office_id, p_template_id,
      p_status, p_progress, p_budget, p_obs, NOW(), NOW()
    )
    RETURNING id INTO v_project_id;

    IF p_template_id IS NULL THEN
      SELECT row_to_json(p.*) INTO v_project_json FROM projects p WHERE p.id = v_project_id;
      RETURN v_project_json;
    END IF;

    FOR v_template_column IN
      SELECT id, title, order_index, color
      FROM project_columns
      WHERE template_id = p_template_id
      ORDER BY order_index ASC
    LOOP
      INSERT INTO project_columns (
        project_id, user_id, title, order_index, color, office_id
      ) VALUES (
        v_project_id, p_user_id, v_template_column.title,
        v_template_column.order_index, v_template_column.color, p_office_id
      )
      RETURNING id INTO v_new_column_id;

      v_column_id_map := jsonb_set(v_column_id_map, ARRAY[v_template_column.id::TEXT], to_jsonb(v_new_column_id));
      v_column_count := v_column_count + 1;
    END LOOP;

    FOR v_template_task IN
      SELECT id, template_column_id, content, order_index
      FROM project_template_tasks
      WHERE template_column_id IN (SELECT id FROM project_columns WHERE template_id = p_template_id)
      ORDER BY template_column_id, order_index ASC
    LOOP
      v_new_column_id := (v_column_id_map->>v_template_task.template_column_id::TEXT)::UUID;

      INSERT INTO project_tasks (
        project_id, column_id, content, order_index, user_id, priority, status, office_id
      ) VALUES (
        v_project_id, v_new_column_id, v_template_task.content,
        v_template_task.order_index, p_user_id, 'low', 'standby', p_office_id
      )
      RETURNING id INTO v_new_task_id;

      v_task_id_map := jsonb_set(v_task_id_map, ARRAY[v_template_task.id::TEXT], to_jsonb(v_new_task_id));
      v_task_count := v_task_count + 1;
    END LOOP;

    FOR v_template_checklist IN
      SELECT template_task_id, content, order_index
      FROM project_template_task_checklists
      WHERE template_task_id IN (
        SELECT id FROM project_template_tasks
        WHERE template_column_id IN (SELECT id FROM project_columns WHERE template_id = p_template_id)
      )
      ORDER BY template_task_id, order_index ASC
    LOOP
      v_new_task_id := (v_task_id_map->>v_template_checklist.template_task_id::TEXT)::UUID;

      INSERT INTO task_checklists (task_id, content, is_completed, order_index)
      VALUES (v_new_task_id, v_template_checklist.content, false, v_template_checklist.order_index);

      v_checklist_count := v_checklist_count + 1;
    END LOOP;

    RAISE NOTICE 'Cloned % columns, % tasks, % checklist items', v_column_count, v_task_count, v_checklist_count;

    SELECT row_to_json(p.*) INTO v_project_json FROM projects p WHERE p.id = v_project_id;
    RETURN v_project_json;

  EXCEPTION
    WHEN OTHERS THEN
      RAISE EXCEPTION 'Error creating project: %', SQLERRM;
  END;
END;
$function$
$src$, '@@LB@@', chr(123)), '@@RB@@', chr(125)), '@@EX@@', chr(33)), '@@AM@@', chr(38)); END $mig$;

CREATE OR REPLACE FUNCTION public.deduplicate_categories(target_office_id uuid)
 RETURNS TABLE(status text, category_name text, winner_id uuid, losers_deleted integer, relationships_moved integer)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  duplicate_group RECORD;
  winner RECORD;
  loser RECORD;
  moved_count integer;
  deleted_count integer;
  total_moved integer := 0;
  total_deleted integer := 0;
  child_record RECORD;
  new_child_name text;
  name_counter integer;
  rows_affected integer; -- Variável auxiliar adicionada para corrigir o erro
BEGIN
  -- Loop through each group of duplicates
  FOR duplicate_group IN
    SELECT 
      LOWER(TRIM(name)) as normalized_name,
      tipo,
      COALESCE(parent_id::text, 'NULL') as parent_key,
      COUNT(*) as duplicate_count
    FROM transaction_categories
    WHERE office_id = target_office_id
    GROUP BY LOWER(TRIM(name)), tipo, COALESCE(parent_id::text, 'NULL')
    HAVING COUNT(*) > 1
  LOOP
    moved_count := 0;
    deleted_count := 0;

    -- Find the "winner" category
    SELECT tc.* INTO winner
    FROM transaction_categories tc
    WHERE office_id = target_office_id
      AND LOWER(TRIM(tc.name)) = duplicate_group.normalized_name
      AND tc.tipo = duplicate_group.tipo
      AND (
        (duplicate_group.parent_key = 'NULL' AND tc.parent_id IS NULL) OR
        (duplicate_group.parent_key != 'NULL' AND tc.parent_id::text = duplicate_group.parent_key)
      )
    ORDER BY 
      (
        (SELECT COUNT(*) FROM transaction_categories WHERE parent_id = tc.id) +
        (SELECT COUNT(*) FROM lancamentos WHERE categoria_id = tc.id) +
        (SELECT COUNT(*) FROM orcamentos WHERE categoria_id = tc.id) +
        (SELECT COUNT(*) FROM projects WHERE category_id = tc.id)
      ) DESC,
      tc.created_at ASC
    LIMIT 1;

    -- Process each "loser"
    FOR loser IN
      SELECT tc.*
      FROM transaction_categories tc
      WHERE office_id = target_office_id
        AND LOWER(TRIM(tc.name)) = duplicate_group.normalized_name
        AND tc.tipo = duplicate_group.tipo
        AND tc.id != winner.id
        AND (
          (duplicate_group.parent_key = 'NULL' AND tc.parent_id IS NULL) OR
          (duplicate_group.parent_key != 'NULL' AND tc.parent_id::text = duplicate_group.parent_key)
        )
    LOOP
      -- 1. Move child categories
      FOR child_record IN
        SELECT * FROM transaction_categories
        WHERE parent_id = loser.id
          AND office_id = target_office_id
      LOOP
        IF EXISTS (
          SELECT 1 FROM transaction_categories
          WHERE parent_id = winner.id
            AND office_id = target_office_id
            AND LOWER(TRIM(name)) = LOWER(TRIM(child_record.name))
        ) THEN
          name_counter := 1;
          new_child_name := child_record.name || ' (Recuperado)';
          
          WHILE EXISTS (
            SELECT 1 FROM transaction_categories
            WHERE parent_id = winner.id
              AND office_id = target_office_id
              AND LOWER(TRIM(name)) = LOWER(TRIM(new_child_name))
          ) LOOP
            name_counter := name_counter + 1;
            new_child_name := child_record.name || ' (Recuperado ' || name_counter || ')';
          END LOOP;

          UPDATE transaction_categories
          SET parent_id = winner.id,
              name = new_child_name
          WHERE id = child_record.id;
        ELSE
          UPDATE transaction_categories
          SET parent_id = winner.id
          WHERE id = child_record.id;
        END IF;
        
        moved_count := moved_count + 1;
      END LOOP;

      -- 2. Move lancamentos (CORRIGIDO)
      UPDATE lancamentos
      SET categoria_id = winner.id
      WHERE categoria_id = loser.id
        AND office_id = target_office_id;
      
      GET DIAGNOSTICS rows_affected = ROW_COUNT;
      moved_count := moved_count + rows_affected;

      -- 3. Move orcamentos (CORRIGIDO)
      UPDATE orcamentos
      SET categoria_id = winner.id
      WHERE categoria_id = loser.id
        AND office_id = target_office_id;
      
      GET DIAGNOSTICS rows_affected = ROW_COUNT;
      moved_count := moved_count + rows_affected;

      -- 4. Move projects (CORRIGIDO)
      UPDATE projects
      SET category_id = winner.id
      WHERE category_id = loser.id
        AND office_id = target_office_id;
      
      GET DIAGNOSTICS rows_affected = ROW_COUNT;
      moved_count := moved_count + rows_affected;

      -- 5. Delete loser
      DELETE FROM transaction_categories
      WHERE id = loser.id;
      
      deleted_count := deleted_count + 1;
    END LOOP;

    total_moved := total_moved + moved_count;
    total_deleted := total_deleted + deleted_count;

    RETURN QUERY SELECT 
      'SUCCESS'::text,
      winner.name::text,
      winner.id,
      deleted_count,
      moved_count;
  END LOOP;

  IF total_deleted = 0 THEN
    RETURN QUERY SELECT 
      'NO_DUPLICATES'::text,
      NULL::text,
      NULL::uuid,
      0,
      0;
  END IF;

  RETURN;
END;
$function$;

CREATE OR REPLACE FUNCTION public.enforce_standby_assignee_rule()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.assignee_id IS NOT NULL AND NEW.status = 'standby' AND NEW.project_id IS NULL THEN
    NEW.status = 'todo';
    NEW.task_status = 'todo';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_auto_create_team_finance_category()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_equipe_cat_id UUID;
    v_member_cat_id UUID;
    v_normalized_name text := LOWER(TRIM(NEW.full_name));
BEGIN
    IF NEW.full_name IS NULL OR NEW.office_id IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT id INTO v_equipe_cat_id
    FROM transaction_categories
    WHERE office_id = NEW.office_id AND system_key = 'equipe'
    LIMIT 1;

    IF v_equipe_cat_id IS NULL THEN
        SELECT id INTO v_equipe_cat_id
        FROM transaction_categories
        WHERE office_id = NEW.office_id AND parent_id IS NULL AND tipo = 'despesa'
          AND LOWER(TRIM(name)) = 'equipe'
        ORDER BY created_at ASC
        LIMIT 1;
        IF v_equipe_cat_id IS NOT NULL THEN
            UPDATE transaction_categories SET system_key = 'equipe' WHERE id = v_equipe_cat_id;
        END IF;
    END IF;

    IF v_equipe_cat_id IS NULL THEN
        INSERT INTO transaction_categories (name, tipo, office_id, system_key, created_at)
        VALUES ('Equipe', 'despesa', NEW.office_id, 'equipe', NOW())
        RETURNING id INTO v_equipe_cat_id;
    END IF;

    SELECT id INTO v_member_cat_id
    FROM transaction_categories
    WHERE office_id = NEW.office_id AND parent_id = v_equipe_cat_id AND profile_id = NEW.id;

    IF v_member_cat_id IS NOT NULL THEN
        UPDATE transaction_categories
        SET name = NEW.full_name
        WHERE id = v_member_cat_id AND name IS DISTINCT FROM NEW.full_name;
    ELSE
        SELECT id INTO v_member_cat_id
        FROM transaction_categories
        WHERE office_id = NEW.office_id AND parent_id = v_equipe_cat_id
          AND profile_id IS NULL AND LOWER(TRIM(name)) = v_normalized_name
        LIMIT 1;

        IF v_member_cat_id IS NOT NULL THEN
            UPDATE transaction_categories
            SET profile_id = NEW.id, name = NEW.full_name
            WHERE id = v_member_cat_id;
        ELSE
            INSERT INTO transaction_categories (name, tipo, office_id, parent_id, profile_id, created_at)
            VALUES (NEW.full_name, 'despesa', NEW.office_id, v_equipe_cat_id, NEW.id, NOW())
            RETURNING id INTO v_member_cat_id;
        END IF;
    END IF;

    PERFORM id FROM transaction_categories
    WHERE office_id = NEW.office_id AND parent_id = v_member_cat_id AND LOWER(TRIM(name)) = 'salário';

    IF NOT FOUND THEN
        INSERT INTO transaction_categories (name, tipo, office_id, parent_id, created_at)
        VALUES ('Salário', 'despesa', NEW.office_id, v_member_cat_id, NOW());
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_auto_set_lancamento_office()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
    -- Se o office_id não foi enviado (é null), pega do perfil do usuário
    IF NEW.office_id IS NULL THEN
        SELECT office_id INTO NEW.office_id
        FROM public.profiles
        WHERE id = auth.uid();
    END IF;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_category_excludes_project_health(p_categoria_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN p_categoria_id IS NULL THEN false
    ELSE COALESCE(
      (SELECT COALESCE(root.exclude_from_project_health, parent.exclude_from_project_health, c.exclude_from_project_health)
       FROM transaction_categories c
       LEFT JOIN transaction_categories parent ON parent.id = c.parent_id
       LEFT JOIN transaction_categories root ON root.id = parent.parent_id
       WHERE c.id = p_categoria_id),
      false
    )
  END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_clients_auto_office_id()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_office_id UUID;
BEGIN
  -- Se já tem escritório, não faz nada
  IF NEW.office_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  -- Se não tem, busca do perfil do usuário criador
  IF NEW.user_id IS NOT NULL THEN
    SELECT office_id INTO v_office_id
    FROM profiles
    WHERE id = NEW.user_id;
    
    IF v_office_id IS NOT NULL THEN
      NEW.office_id := v_office_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_guard_creator_unchanged()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     AND pg_trigger_depth() = 1
     AND auth.uid() IS NOT NULL
     AND NOT public.has_role(ARRAY['owner', 'admin', 'manager']) THEN
    RAISE EXCEPTION 'Quem criou não muda — só owner, admin e manager alteram.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_guard_office_user_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_plano  jsonb;
  v_limite integer;
  v_em_uso integer;
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF NEW.office_id IS NULL OR NEW.role = 'client' OR NEW.is_active IS FALSE THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.office_id IS NOT DISTINCT FROM NEW.office_id
     AND OLD.role IS DISTINCT FROM 'client' AND OLD.is_active IS NOT FALSE THEN
    RETURN NEW;
  END IF;
  v_plano := public.plan_resolve(NEW.office_id);
  IF v_plano ->> 'effective_status' = 'read_only' THEN
    RAISE EXCEPTION 'O escritório está em modo somente leitura: para %, regularize a assinatura. Nenhum dado foi apagado.',
      CASE WHEN TG_OP = 'INSERT' THEN 'convidar pessoas' ELSE 'reativar pessoas' END
      USING ERRCODE = 'P0001';
  END IF;
  v_limite := (v_plano -> 'limits' ->> 'max_users')::integer;
  IF v_limite IS NULL THEN RETURN NEW; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('office_user_limit:' || NEW.office_id::text, 0));
  SELECT count(*) INTO v_em_uso FROM public.profiles p
   WHERE p.office_id = NEW.office_id AND p.role IS DISTINCT FROM 'client' AND p.is_active IS NOT FALSE
     AND p.id <> NEW.id;
  IF v_em_uso >= v_limite THEN
    RAISE EXCEPTION 'Limite de usuários do plano atingido (% de %). Para %, arquive alguém da equipe ou mude de plano.',
      v_em_uso, v_limite, CASE WHEN TG_OP = 'INSERT' THEN 'convidar mais pessoas' ELSE 'reativar esta pessoa' END
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_guard_project_guest_plan()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_office uuid;
  v_plano  jsonb;
  v_tipo   text;
  v_limite integer;
  v_em_uso integer;
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF NEW.status = 'revoked' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM 'revoked'
     AND OLD.access_level IS NOT DISTINCT FROM NEW.access_level AND OLD.project_id IS NOT DISTINCT FROM NEW.project_id THEN
    RETURN NEW;
  END IF;
  SELECT p.office_id INTO v_office FROM public.projects p WHERE p.id = NEW.project_id;
  v_office := COALESCE(v_office, NEW.office_id);
  v_tipo  := CASE WHEN NEW.access_level = 'builder' THEN 'Construtor' ELSE 'Cliente' END;
  v_plano := public.plan_resolve(v_office);
  IF v_plano ->> 'effective_status' = 'read_only' THEN
    RAISE EXCEPTION 'O escritório está em modo somente leitura: para convidar pelo portal, regularize a assinatura. Nenhum dado foi apagado.'
      USING ERRCODE = 'P0001';
  END IF;
  IF NOT COALESCE((v_plano -> 'features') ? CASE WHEN NEW.access_level = 'builder' THEN 'builder_portal' ELSE 'client_portal' END, false) THEN
    RAISE EXCEPTION 'O plano do escritório não inclui o portal do %.', lower(v_tipo) USING ERRCODE = 'P0001';
  END IF;
  v_limite := (v_plano -> 'limits' ->> CASE WHEN NEW.access_level = 'builder' THEN 'max_guests_builder' ELSE 'max_guests_client' END)::integer;
  IF v_limite IS NULL THEN RETURN NEW; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('project_guest_limit:' || NEW.project_id::text, 0));
  SELECT count(*) INTO v_em_uso FROM public.project_guests g
   WHERE g.project_id = NEW.project_id AND g.access_level = NEW.access_level AND g.status <> 'revoked' AND g.id <> NEW.id;
  IF v_em_uso >= v_limite THEN
    RAISE EXCEPTION 'Este projeto já atingiu o limite de % % do tipo %.',
      v_limite, CASE WHEN v_limite = 1 THEN 'convidado' ELSE 'convidados' END, v_tipo
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_lancamento_anexos_auto_office_id()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  SELECT office_id INTO NEW.office_id FROM public.lancamentos WHERE id = NEW.lancamento_id;
  IF NEW.office_id IS NULL THEN
    RAISE EXCEPTION 'Lançamento inexistente ou sem escritório.' USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_lancamentos_data_pagamento()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT COALESCE(NEW.pago, false) THEN
    NEW.data_pagamento := NULL;
  ELSIF TG_OP = 'INSERT' THEN
    NEW.data_pagamento := COALESCE(NEW.data_pagamento, LEAST(NEW.data_transacao, current_date));
  ELSIF NOT COALESCE(OLD.pago, false) THEN
    NEW.data_pagamento := COALESCE(NEW.data_pagamento, current_date);
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_normalize_profile_full_name()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    NEW.full_name := TRIM(NEW.full_name);
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_office_licenses_stamp()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  NEW.updated_at := now();
  IF TG_OP = 'INSERT' THEN
    NEW.status_changed_at := COALESCE(NEW.last_event_at, NEW.status_changed_at, now());
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.status_changed_at := COALESCE(NEW.last_event_at, now());
  ELSE
    NEW.status_changed_at := OLD.status_changed_at;
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_prevent_supplier_category_children()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.parent_id IS NOT NULL AND EXISTS (
    SELECT 1
    FROM transaction_categories p
    LEFT JOIN transaction_categories gp ON gp.id = p.parent_id
    WHERE p.id = NEW.parent_id
      AND (p.link_to_supplier OR COALESCE(gp.link_to_supplier, false))
  ) THEN
    RAISE EXCEPTION 'Esta categoria é vinculada a fornecedores e não aceita subcategorias. Cadastre fornecedores em Clientes > Fornecedores.';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_profiles_lower_email()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.email IS NOT NULL THEN NEW.email := lower(btrim(NEW.email)); END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_project_columns_block_delete_with_tasks()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Item 270 (BUG-36, opção b): fase de projeto com tarefa (inclusive concluída ou arquivada) não se apaga pela API —
  -- nem por owner/admin/manager. Livre, como no Item 266 (Bloco I): apagar o projeto inteiro (a cascata da FK roda
  -- como dono da tabela e, quando chega à fase, o projeto já não existe) e o SQL Editor (postgres).
  -- Colunas de setor e de template não entram (project_id nulo). A conta das tarefas é da função do Bloco C
  -- (project_column_is_empty, roda como dona: conta todas, sem depender da RLS de quem apaga).
  IF OLD.project_id IS NOT NULL
     AND current_user IN ('authenticated', 'anon')
     AND EXISTS (SELECT 1 FROM public.projects WHERE id = OLD.project_id)
     AND NOT public.project_column_is_empty(OLD.id) THEN
    RAISE EXCEPTION 'Essa fase ainda tem tarefas (inclusive concluídas) — mova ou apague as tarefas antes.'
      USING ERRCODE = 'P0001',
            HINT = 'A fase sai junto quando o projeto inteiro é apagado.';
  END IF;
  RETURN OLD;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_project_columns_general()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF current_user IN ('authenticated', 'anon') THEN
      NEW.is_general := OLD.is_general;
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.project_id IS NULL OR NEW.template_id IS NOT NULL
     OR lower(btrim(coalesce(NEW.title, ''))) <> 'geral' THEN
    NEW.is_general := false;
    RETURN NEW;
  END IF;

  -- o projeto já tem a Geral: a segunda é ignorada em silêncio, sem erro (Q-266.7 = c; BUG-30)
  IF EXISTS (SELECT 1 FROM public.project_columns WHERE project_id = NEW.project_id AND is_general) THEN
    -- Item 273 (Bloco H2): a que já existe vai para a posição pedida, só se for mais para o fim
    UPDATE public.project_columns
       SET order_index = NEW.order_index
     WHERE project_id = NEW.project_id AND is_general
       AND NEW.order_index IS NOT NULL
       AND (order_index IS NULL OR order_index < NEW.order_index);
    RETURN NULL;
  END IF;

  NEW.is_general := true;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_project_columns_general_guard_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF OLD.is_general
     AND current_user IN ('authenticated', 'anon')
     AND EXISTS (SELECT 1 FROM public.projects WHERE id = OLD.project_id) THEN
    RAISE EXCEPTION 'A coluna Geral não pode ser apagada: todo projeto tem uma.'
      USING ERRCODE = 'P0001',
            HINT = 'A Geral sai junto quando o projeto inteiro é apagado.';
  END IF;
  RETURN OLD;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_project_excluded_categories(p_project_id uuid)
 RETURNS TABLE(categoria_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT DISTINCT l.categoria_id
  FROM lancamentos l
  WHERE l.projeto_id = p_project_id
    AND l.tipo = 'receita'
    AND l.categoria_id IS NOT NULL
    AND public.fn_category_excludes_project_health(l.categoria_id)
    AND (
      EXISTS (
        SELECT 1 FROM project_guests pg
        WHERE pg.project_id = p_project_id AND pg.user_id = auth.uid() AND pg.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM projects p
        JOIN profiles pr ON pr.office_id = p.office_id
        WHERE p.id = p_project_id AND pr.id = auth.uid() AND pr.role IN ('owner', 'admin')
      )
    );
$function$;

CREATE OR REPLACE FUNCTION public.fn_project_proposals_auto_office_id()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.project_id IS NOT NULL THEN
    SELECT office_id INTO NEW.office_id FROM public.projects WHERE id = NEW.project_id;
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_project_proposals_close_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.closed_at := NULL;
    NEW.closed_by := NULL;
    RETURN NEW;
  END IF;

  IF OLD.closed_at IS NOT NULL THEN
    IF NEW.closed_at IS DISTINCT FROM OLD.closed_at OR NEW.closed_by IS DISTINCT FROM OLD.closed_by THEN
      RAISE EXCEPTION 'Esta proposta já foi fechada em % — o contrato não pode ser fechado de novo nem reaberto.',
        to_char(OLD.closed_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI')
        USING ERRCODE = 'P0001', HINT = 'tramo_proposal_already_closed';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.closed_at IS NOT NULL THEN
    IF NOT public.has_role(ARRAY['owner', 'admin', 'manager']) THEN
      RAISE EXCEPTION 'Só owner, admin ou manager fecham contrato.' USING ERRCODE = '42501';
    END IF;
    NEW.closed_at := now();
    NEW.closed_by := auth.uid();
  ELSE
    NEW.closed_by := NULL;
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_project_proposals_on_close()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NULL;
  END IF;
  IF OLD.closed_at IS NULL AND NEW.closed_at IS NOT NULL THEN
    UPDATE public.projects
       SET status = CASE WHEN status IN ('Em Andamento', 'Em Obra', 'Concluído') THEN status ELSE 'Em Andamento' END,
           start_date = COALESCE(start_date,
                                 date_trunc('day', NEW.closed_at AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo')
     WHERE id = NEW.project_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Fechar Contrato: projeto % não encontrado ou sem permissão para alterá-lo.', NEW.project_id
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_project_team_members_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_office uuid; v_role text; v_user_office uuid;
BEGIN
  SELECT office_id INTO v_office FROM public.projects WHERE id = NEW.project_id;
  IF v_office IS NULL THEN
    RAISE EXCEPTION 'Projeto não encontrado.';
  END IF;
  SELECT role, office_id INTO v_role, v_user_office FROM public.profiles WHERE id = NEW.user_id;
  IF v_user_office IS DISTINCT FROM v_office THEN
    RAISE EXCEPTION 'A pessoa não é deste escritório.';
  END IF;
  IF v_role IS NULL OR v_role NOT IN ('team', 'member') THEN
    RAISE EXCEPTION 'Só team e member entram na equipe do projeto — owner, admin e manager já editam tudo.';
  END IF;
  NEW.office_id := v_office;
  IF TG_OP = 'INSERT' AND NEW.added_by IS NULL THEN
    NEW.added_by := auth.uid();
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_projects_create_general()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.project_columns WHERE project_id = NEW.id AND is_general) THEN
    INSERT INTO public.project_columns (project_id, title, order_index, office_id, user_id)
    VALUES (NEW.id, 'Geral', 0, NEW.office_id, NEW.user_id);
  END IF;
  RETURN NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_projects_lost_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT COALESCE(NEW.lost, false) THEN
    NEW.lost_at := NULL;                                         -- (i) não perdida: sem data
  ELSIF TG_OP = 'INSERT' OR NOT COALESCE(OLD.lost, false) THEN
    NEW.lost_at := now();                                        -- (ii) virou perdida agora (ou nasceu perdida)
  ELSE
    NEW.lost_at := COALESCE(OLD.lost_at, NEW.lost_at);           -- (iii) já era perdida: mantém a data; antiga sem data aceita a que vier (backfill)
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.fn_protect_team_categories()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF OLD.system_key IS NOT NULL THEN
            RAISE EXCEPTION 'Não é possível excluir "%": é uma categoria protegida do sistema.', OLD.name;
        END IF;
        IF OLD.profile_id IS NOT NULL THEN
            RAISE EXCEPTION 'Não é possível excluir "%": está vinculada a um membro da equipe.', OLD.name;
        END IF;
        RETURN OLD;
    END IF;

    -- pg_trigger_depth() = 1: alteração feita diretamente (tela, API).
    -- > 1: alteração feita por outro gatilho (processo automático da Equipe,
    -- ou o banco desfazendo o vínculo quando um perfil é apagado) — permitida.
    IF pg_trigger_depth() = 1 THEN
        IF OLD.profile_id IS NOT NULL AND NEW.name IS DISTINCT FROM OLD.name THEN
            RAISE EXCEPTION 'O nome desta categoria segue o cadastro do membro — altere o nome da pessoa em Equipe.';
        END IF;
        IF (OLD.system_key IS NOT NULL OR OLD.profile_id IS NOT NULL) AND (
               NEW.system_key IS DISTINCT FROM OLD.system_key
            OR NEW.profile_id IS DISTINCT FROM OLD.profile_id
            OR NEW.parent_id  IS DISTINCT FROM OLD.parent_id
            OR NEW.office_id  IS DISTINCT FROM OLD.office_id
        ) THEN
            RAISE EXCEPTION 'Esta categoria é protegida: não pode ser movida nem desvinculada.';
        END IF;
    END IF;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_task_recurrence_handoff()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r      record;
  v_ref  timestamptz;
  v_next uuid;
  v_keep uuid;
BEGIN
  IF TG_OP = 'UPDATE' THEN v_keep := NEW.recurrence_id; END IF;
  v_ref := COALESCE(OLD.due_date, now());

  FOR r IN
    SELECT id, active FROM public.task_recurrences
     WHERE source_task_id = OLD.id AND id IS DISTINCT FROM v_keep
     FOR UPDATE
  LOOP
    v_next := NULL;
    SELECT t.id INTO v_next
      FROM public.project_tasks t
     WHERE t.recurrence_id = r.id
       AND t.id <> OLD.id
       AND (NOT r.active OR NOT EXISTS (
             SELECT 1 FROM public.task_recurrences o
              WHERE o.source_task_id = t.id AND o.active AND o.id <> r.id))
     ORDER BY CASE WHEN t.due_date >= v_ref THEN 0 WHEN t.due_date IS NOT NULL THEN 1 ELSE 2 END,
              CASE WHEN t.due_date >= v_ref THEN t.due_date END ASC,
              t.due_date DESC
     LIMIT 1;

    IF v_next IS NOT NULL THEN
      UPDATE public.task_recurrences SET source_task_id = v_next WHERE id = r.id;
    ELSIF EXISTS (SELECT 1 FROM public.project_tasks t WHERE t.recurrence_id = r.id AND t.id <> OLD.id) THEN
      RAISE EXCEPTION 'Esta tarefa é a primeira de uma série de repetições e a série não pôde passar para outra repetição — nada foi alterado.'
        USING ERRCODE = 'P0001';
    END IF;
  END LOOP;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.get_invite_details(lookup_token uuid)
 RETURNS TABLE(id uuid, project_id uuid, project_name text, office_id uuid, guest_name text, guest_email text, access_level text, status text, expires_at timestamp with time zone, is_expired boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY
  SELECT
    pg.id,
    pg.project_id,
    COALESCE(p.nome_project, '')::text          AS project_name,
    pg.office_id,
    pg.name                                     AS guest_name,
    pg.email                                    AS guest_email,
    pg.access_level,
    pg.status,
    pg.expires_at,
    (pg.expires_at IS NOT NULL AND pg.expires_at < now()) AS is_expired
  FROM public.project_guests pg
  JOIN public.projects p ON p.id = pg.project_id
  WHERE pg.invite_token = lookup_token
    AND pg.status = 'pending'
  LIMIT 1;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_my_claim()
 RETURNS TABLE(claimed_office_id uuid, claimed_role text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT office_id, role FROM public.profiles WHERE id = auth.uid();
$function$;

CREATE OR REPLACE FUNCTION public.get_my_office_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT office_id 
  FROM profiles 
  WHERE id = auth.uid()
  LIMIT 1;
$function$;

CREATE OR REPLACE FUNCTION public.get_my_plan()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT public.get_office_plan(public.get_my_office_id());
$function$;

CREATE OR REPLACE FUNCTION public.get_my_role()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  user_role text;
BEGIN
  -- Tenta pegar a role da tabela profiles (ajuste 'profiles' se sua tabela tiver outro nome)
  SELECT role INTO user_role
  FROM public.profiles
  WHERE id = auth.uid();

  -- Se não achar, retorna 'member' como padrão
  RETURN COALESCE(user_role, 'member');
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_office_plan(p_office_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF p_office_id IS NULL THEN RETURN NULL; END IF;
  IF auth.uid() IS NOT NULL
     AND p_office_id IS DISTINCT FROM public.get_my_office_id()
     AND NOT EXISTS (SELECT 1 FROM public.project_guests g
                       JOIN public.projects p ON p.id = g.project_id
                      WHERE g.user_id = auth.uid() AND g.status = 'active'
                        AND (p.office_id = p_office_id OR g.office_id = p_office_id)) THEN
    RETURN NULL;
  END IF;
  RETURN public.plan_resolve(p_office_id);
END $function$;

CREATE OR REPLACE FUNCTION public.guard_activity_log_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_window  constant interval := interval '30 minutes';
  v_prev    task_activity_log%ROWTYPE;
  v_merged  jsonb;
  v_key     text;
  v_changed boolean;
BEGIN
  IF NEW.event_type = 'checklist_item_created' THEN
    RETURN NULL;
  END IF;

  IF NEW.actor_id IS NULL OR NEW.task_id IS NULL THEN RETURN NEW; END IF;

  IF NEW.event_type = 'rescheduled' THEN
    IF (NEW.payload->'old_deadline_date') IS DISTINCT FROM (NEW.payload->'new_deadline_date') THEN RETURN NEW; END IF;

    SELECT * INTO v_prev FROM task_activity_log
     WHERE task_id = NEW.task_id AND event_type = 'rescheduled'
     ORDER BY created_at DESC, id DESC LIMIT 1;

    IF NOT FOUND
       OR v_prev.actor_id IS DISTINCT FROM NEW.actor_id
       OR v_prev.created_at < NEW.created_at - v_window
       OR (v_prev.payload->'old_deadline_date') IS DISTINCT FROM (v_prev.payload->'new_deadline_date') THEN
      RETURN NEW;
    END IF;

  ELSIF NEW.event_type = 'schedule_block_rescheduled' THEN
    IF (NEW.payload->>'block_id') IS NULL THEN RETURN NEW; END IF;

    SELECT * INTO v_prev FROM task_activity_log
     WHERE task_id = NEW.task_id AND event_type = 'schedule_block_rescheduled'
       AND (payload->>'block_id') = (NEW.payload->>'block_id')
     ORDER BY created_at DESC, id DESC LIMIT 1;

    IF NOT FOUND
       OR v_prev.actor_id IS DISTINCT FROM NEW.actor_id
       OR v_prev.created_at < NEW.created_at - v_window THEN
      RETURN NEW;
    END IF;

  ELSE
    RETURN NEW;
  END IF;

  v_merged := v_prev.payload;
  FOR v_key IN SELECT jsonb_object_keys(NEW.payload) LOOP
    IF v_key LIKE 'new\_%' THEN
      v_merged := jsonb_set(v_merged, ARRAY[v_key], NEW.payload->v_key, true);
    END IF;
  END LOOP;

  SELECT bool_or((v_merged->k) IS DISTINCT FROM (v_merged->('old_' || substr(k, 5)))) INTO v_changed
    FROM jsonb_object_keys(v_merged) AS k
   WHERE k LIKE 'new\_%' AND v_merged ? ('old_' || substr(k, 5));

  IF v_changed IS NULL THEN RETURN NEW; END IF;

  IF v_changed THEN
    UPDATE task_activity_log SET payload = v_merged, created_at = NEW.created_at WHERE id = v_prev.id;
  ELSE
    DELETE FROM task_activity_log WHERE id = v_prev.id;
    IF v_prev.event_type = 'rescheduled' THEN
      PERFORM public.notif_digest_drop_task(v_prev.actor_id, v_prev.task_id, v_prev.created_at);
    END IF;
  END IF;

  RETURN NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.guard_client_role()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NOT NULL
     AND NEW.role IS DISTINCT FROM OLD.role
     AND (NEW.role = 'client' OR OLD.role = 'client') THEN
    RAISE EXCEPTION 'O papel de cliente não pode ser atribuído nem removido por troca de papel';
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.guard_guest_stage_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1
             FROM public.profiles p
             JOIN public.projects pr ON pr.office_id = p.office_id
             WHERE p.id = auth.uid() AND pr.id = NEW.project_id) THEN
    RETURN NEW;
  END IF;
  IF (to_jsonb(NEW) - 'status' - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'updated_at') THEN
    RAISE EXCEPTION 'Convidado só pode alterar o status da etapa.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_last_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_others integer;
BEGIN
  IF current_setting('app.transfer_ownership', true) = 'on' THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF auth.uid() IS NULL THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF OLD.role IS DISTINCT FROM 'owner' OR OLD.is_active IS FALSE OR OLD.office_id IS NULL
     OR (TG_OP = 'UPDATE' AND NEW.role = 'owner' AND NEW.is_active IS NOT FALSE) THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('profiles_last_owner:' || OLD.office_id::text, 0));

  SELECT count(*) INTO v_others FROM profiles
   WHERE office_id = OLD.office_id AND role = 'owner' AND is_active IS NOT FALSE AND id <> OLD.id;

  IF v_others = 0 THEN
    RAISE EXCEPTION 'O escritório precisa ter pelo menos um owner ativo';
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $function$;

-- funcao guard_profiles_contact_fields: contem chaves, exclamacao ou e-comercial, que o FireDAC (Migrate) altera ou descarta
-- em silencio; criado por SQL dinamico com os caracteres recompostos por chr(). Texto final identico ao original.
DO $mig$ BEGIN EXECUTE replace(replace(replace(replace($src$CREATE OR REPLACE FUNCTION public.guard_profiles_contact_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
  BEGIN
    IF NEW.phone IS NOT NULL THEN
      NEW.phone := nullif(btrim(NEW.phone), '');
    END IF;
    IF NEW.phone IS NOT NULL AND (char_length(NEW.phone) > 30 OR NEW.phone @@EX@@~ '^[0-9+() .-]+$') THEN
      RAISE EXCEPTION 'Telefone inválido (até 30 caracteres: números, +, parênteses, espaço, ponto ou traço)';
    END IF;
    IF NEW.data_nascimento IS NOT NULL
       AND (NEW.data_nascimento < DATE '1900-01-01'
            OR NEW.data_nascimento > (now() AT TIME ZONE 'America/Sao_Paulo')::date) THEN
      RAISE EXCEPTION 'Data de nascimento inválida (entre 01/01/1900 e hoje)';
    END IF;
    RETURN NEW;
  END $function$
$src$, '@@LB@@', chr(123)), '@@RB@@', chr(125)), '@@EX@@', chr(33)), '@@AM@@', chr(38)); END $mig$;

CREATE OR REPLACE FUNCTION public.guard_profiles_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_role       text;
  v_self       boolean;
  v_mgmt_cols  text[] := ARRAY['valor_hora', 'work_capacity', 'dias_trabalho', 'exit_warning_enabled', 'exit_warning_interval_min'];
  v_admin_cols text[] := ARRAY['role', 'is_active', 'archived_at', 'is_pending'];
  v_contact_cols text[] := ARRAY['phone', 'data_nascimento'];   -- Bloco PE-1
BEGIN
  IF current_setting('app.transfer_ownership', true) = 'on' THEN RETURN NEW; END IF;

  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  v_role := public.caller_role();
  v_self := (OLD.id = auth.uid());

  IF NEW.id IS DISTINCT FROM OLD.id THEN RAISE EXCEPTION 'O id do perfil não pode ser alterado'; END IF;
  IF NEW.office_id IS DISTINCT FROM OLD.office_id THEN RAISE EXCEPTION 'O escritório do perfil não pode ser alterado'; END IF;
  IF NEW.email IS DISTINCT FROM OLD.email THEN RAISE EXCEPTION 'O e-mail do perfil não pode ser alterado'; END IF;

  IF NOT v_self THEN
    IF NOT public.caller_can_manage_role(OLD.role) THEN
      RAISE EXCEPTION 'Sem permissão sobre este perfil';
    END IF;
    IF (to_jsonb(NEW) - (v_mgmt_cols || v_admin_cols || v_contact_cols || ARRAY['updated_at']))
       IS DISTINCT FROM (to_jsonb(OLD) - (v_mgmt_cols || v_admin_cols || v_contact_cols || ARRAY['updated_at'])) THEN   -- Bloco PE-1: + v_contact_cols
      RAISE EXCEPTION 'Você só pode alterar os dados de gestão de outra pessoa';
    END IF;
    -- Bloco PE-1: telefone e data de nascimento de outra pessoa — só owner e admin (manager não)
    IF (NEW.phone IS DISTINCT FROM OLD.phone OR NEW.data_nascimento IS DISTINCT FROM OLD.data_nascimento)
       AND COALESCE(v_role, '') NOT IN ('owner', 'admin') THEN
      RAISE EXCEPTION 'Somente owner ou admin alteram o telefone e a data de nascimento de outra pessoa';
    END IF;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF v_self THEN RAISE EXCEPTION 'Você não pode alterar o seu próprio papel'; END IF;
    IF COALESCE(v_role, '') NOT IN ('owner', 'admin') THEN RAISE EXCEPTION 'Somente owner ou admin alteram papéis'; END IF;
    IF NOT (public.caller_can_manage_role(OLD.role) AND public.caller_can_manage_role(NEW.role)) THEN
      RAISE EXCEPTION 'Sem permissão para atribuir este papel';
    END IF;
  END IF;

  IF NEW.is_active IS DISTINCT FROM OLD.is_active OR NEW.archived_at IS DISTINCT FROM OLD.archived_at THEN
    IF v_self THEN RAISE EXCEPTION 'Você não pode arquivar ou reativar a própria conta'; END IF;
  END IF;

  IF to_jsonb(NEW) -> 'is_pending' IS DISTINCT FROM to_jsonb(OLD) -> 'is_pending'
     AND COALESCE(v_role, '') NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Somente owner ou admin alteram o status de convite';
  END IF;

  IF v_self AND COALESCE(v_role, '') <> 'owner'
     AND (NEW.valor_hora IS DISTINCT FROM OLD.valor_hora
          OR NEW.work_capacity IS DISTINCT FROM OLD.work_capacity
          OR NEW.dias_trabalho IS DISTINCT FROM OLD.dias_trabalho
          OR NEW.exit_warning_enabled IS DISTINCT FROM OLD.exit_warning_enabled
          OR NEW.exit_warning_interval_min IS DISTINCT FROM OLD.exit_warning_interval_min) THEN
    RAISE EXCEPTION 'Somente o owner altera os próprios dados de gestão (valor/hora, capacidade, dias de trabalho, aviso de saída)';
  END IF;

  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.guard_single_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_others integer;
BEGIN
  IF NEW.role IS DISTINCT FROM 'owner' OR NEW.is_active IS FALSE OR NEW.office_id IS NULL THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('profiles_single_owner:' || NEW.office_id::text, 0));
  SELECT count(*) INTO v_others FROM profiles
   WHERE office_id = NEW.office_id AND role = 'owner' AND is_active IS NOT FALSE AND id <> NEW.id;
  IF v_others > 0 THEN
    RAISE EXCEPTION 'O escritório já tem um owner. Para trocar, use "Transferir propriedade".'
      USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.guard_time_log_update()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE current_revision INTEGER;
BEGIN
  NEW.updated_at := now();
  IF NEW.task_id    IS DISTINCT FROM OLD.task_id
  OR NEW.user_id    IS DISTINCT FROM OLD.user_id
  OR NEW.office_id  IS DISTINCT FROM OLD.office_id
  OR NEW.is_manual  IS DISTINCT FROM OLD.is_manual
  OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'Tarefa, pessoa, escritório, tipo e autoria do lançamento não podem ser alterados';
  END IF;
  NEW.updated_by := OLD.updated_by;
  IF NEW.revision_number IS DISTINCT FROM OLD.revision_number THEN
    SELECT COALESCE(revision_count, 0) INTO current_revision FROM project_tasks WHERE id = NEW.task_id;
    IF NEW.revision_number < 0 OR NEW.revision_number > COALESCE(current_revision, 0) THEN
      RAISE EXCEPTION 'Revisão % inválida', NEW.revision_number;
    END IF;
    IF NOT has_role(ARRAY['owner','admin','manager']) THEN
      RAISE EXCEPTION 'Sem permissão para alterar a revisão do lançamento';
    END IF;
  END IF;
  IF NOT (OLD.end_time IS NULL AND NEW.end_time IS NOT NULL)
     AND (NEW.start_time IS DISTINCT FROM OLD.start_time
       OR NEW.end_time IS DISTINCT FROM OLD.end_time
       OR NEW.duration_minutes IS DISTINCT FROM OLD.duration_minutes
       OR NEW.description IS DISTINCT FROM OLD.description
       OR NEW.revision_number IS DISTINCT FROM OLD.revision_number) THEN
    NEW.updated_by := auth.uid();
  END IF;
  RETURN NEW;
END; $function$;

CREATE OR REPLACE FUNCTION public.guard_work_shifts()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid  uuid := auth.uid();
  v_role text;
  v_self boolean;
  v_flow boolean := false;
BEGIN
  IF v_uid IS NULL THEN RETURN NEW; END IF;
  v_role := public.caller_role();

  IF TG_OP = 'INSERT' THEN
    v_self := (NEW.user_id = v_uid);
    NEW.created_by := v_uid;
    NEW.updated_by := NULL;

    IF v_self AND NEW.ended_at IS NULL THEN
      IF NEW.ended_reason IS NOT NULL THEN
        RAISE EXCEPTION 'Um período aberto não pode ter motivo de encerramento';
      END IF;
      NEW.started_at := now();
      NEW.is_manual := false;
      v_flow := true;
    ELSE
      IF NEW.ended_at IS NULL THEN
        RAISE EXCEPTION 'O ponto manual precisa de início e fim';
      END IF;
      IF v_self AND COALESCE(v_role, '') <> 'owner' THEN
        RAISE EXCEPTION 'Somente o owner ajusta o próprio ponto';
      END IF;
      NEW.is_manual := true;
      NEW.ended_reason := COALESCE(NEW.ended_reason, 'end');
    END IF;

  ELSE
    v_self := (OLD.user_id = v_uid);
    IF NEW.user_id    IS DISTINCT FROM OLD.user_id
    OR NEW.office_id  IS DISTINCT FROM OLD.office_id
    OR NEW.created_by IS DISTINCT FROM OLD.created_by
    OR NEW.is_manual  IS DISTINCT FROM OLD.is_manual THEN
      RAISE EXCEPTION 'Pessoa, escritório, autoria e tipo do ponto não podem ser alterados';
    END IF;
    NEW.updated_by := OLD.updated_by;

    IF v_self AND NEW.started_at = OLD.started_at THEN
      IF OLD.ended_at IS NULL AND NEW.ended_at IS NOT NULL
         AND NEW.ended_at > OLD.started_at AND NEW.ended_at <= now() + interval '5 minutes' THEN
        v_flow := true;
      ELSIF OLD.ended_at IS NOT NULL AND NEW.ended_at IS NULL AND NEW.ended_reason IS NULL
            AND OLD.ended_at >= now() - interval '5 minutes' THEN
        v_flow := true;
      ELSIF OLD.ended_at IS NOT NULL AND NEW.ended_at = OLD.ended_at
            AND OLD.ended_reason IN ('pause', 'end') AND NEW.ended_reason IN ('pause', 'end') THEN
        v_flow := true;
      END IF;
    END IF;

    IF NOT v_flow THEN
      IF v_self AND COALESCE(v_role, '') <> 'owner' THEN
        RAISE EXCEPTION 'Somente o owner ajusta o próprio ponto';
      END IF;
      NEW.updated_by := v_uid;
    END IF;
  END IF;

  IF NOT v_flow THEN
    IF NEW.started_at > now() + interval '5 minutes' THEN
      RAISE EXCEPTION 'O início não pode estar no futuro';
    END IF;
    IF NEW.ended_at IS NOT NULL THEN
      IF NEW.ended_at <= NEW.started_at THEN RAISE EXCEPTION 'O fim precisa ser depois do início'; END IF;
      IF NEW.ended_at > now() + interval '5 minutes' THEN RAISE EXCEPTION 'O fim não pode estar no futuro'; END IF;
      IF NEW.ended_at - NEW.started_at > interval '24 hours' THEN
        RAISE EXCEPTION 'Um período de ponto não pode passar de 24 horas';
      END IF;
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.work_shifts s
      WHERE s.user_id = NEW.user_id AND s.id <> NEW.id
        AND s.started_at < COALESCE(NEW.ended_at, 'infinity'::timestamptz)
        AND COALESCE(s.ended_at, 'infinity'::timestamptz) > NEW.started_at
    ) THEN
      RAISE EXCEPTION 'Este período se sobrepõe a outro registro de ponto da mesma pessoa';
    END IF;
  END IF;

  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  existing_profile record;
  new_office_id uuid;
  v_nome text;
  v_pending_guest_invite boolean;
BEGIN
  -- Item 256 (#15, BUG-4): compara sem diferenciar maiúsculas (o Auth grava o e-mail em minúsculas)
  SELECT * INTO existing_profile
  FROM public.profiles
  WHERE lower(email) = lower(new.email)
  ORDER BY created_at
  LIMIT 1;

  -- Item 256 (BUG-23): a tela de cadastro manda `name`; a página do convite manda `full_name`
  v_nome := COALESCE(
    NULLIF(btrim(new.raw_user_meta_data->>'full_name'), ''),
    NULLIF(btrim(new.raw_user_meta_data->>'name'), ''),
    'Novo Usuário'
  );

  IF existing_profile.id IS NOT NULL AND existing_profile.office_id IS NOT NULL THEN
    -- Adoção do convite de equipe: revincula ao auth.users.id novo e grava o e-mail como o Auth tem
    UPDATE public.profiles
    SET id = new.id, email = new.email, updated_at = now()
    WHERE id = existing_profile.id;

  ELSE
    -- Item 146: convite de convidado (portal) pendente → quem cria a identidade é o claim_invite()
    SELECT EXISTS (
      SELECT 1 FROM public.project_guests
      WHERE lower(email) = lower(new.email)
        AND status = 'pending'
    ) INTO v_pending_guest_invite;

    IF v_pending_guest_invite THEN
      RETURN new;
    END IF;

    new_office_id := gen_random_uuid();

    INSERT INTO public.offices (id, name, created_at)
    VALUES (new_office_id, 'Escritório de ' || split_part(v_nome, ' ', 1), now());

    IF existing_profile.id IS NOT NULL THEN
       UPDATE public.profiles
       SET id = new.id, email = new.email, office_id = new_office_id, full_name = v_nome, role = 'owner', updated_at = now()
       WHERE id = existing_profile.id;
    ELSE
       INSERT INTO public.profiles (id, office_id, email, full_name, role)
       VALUES (new.id, new_office_id, new.email, v_nome, 'owner');
    END IF;

  END IF;

  RETURN new;
END;
$function$;

CREATE OR REPLACE FUNCTION public.handle_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.has_role(allowed_roles text[])
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  user_role text;
BEGIN
  SELECT role INTO user_role FROM public.profiles WHERE id = auth.uid();
  RETURN user_role = ANY(allowed_roles);
END;
$function$;

CREATE OR REPLACE FUNCTION public.increment_revision_count()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  archived_revision INTEGER;
BEGIN
  IF current_setting('app.restaurando_recolhimento', true) = 'on' THEN
    RETURN NEW;
  END IF;

  IF NEW.status = 'review' AND (OLD.status IS DISTINCT FROM 'review') THEN
    archived_revision := COALESCE(OLD.revision_count, 0);
    NEW.revision_count = archived_revision + 1;

    IF OLD.start_date IS NOT NULL AND OLD.due_date IS NOT NULL AND OLD.due_date < NOW() THEN
      INSERT INTO task_time_blocks (task_id, start_time, end_time, revision_number)
      VALUES (OLD.id, OLD.start_date, OLD.due_date, archived_revision);

      NEW.start_date = NULL;
      NEW.due_date = NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.is_done_task_status(p_status text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT lower(btrim(coalesce(p_status, ''))) IN ('concluido', 'concluído', 'done', 'finalizado', 'completed', 'feito');
$function$;

CREATE OR REPLACE FUNCTION public.is_project_team_member(p_project_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT p_project_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.project_team_members m
    WHERE m.project_id = p_project_id AND m.user_id = auth.uid() AND m.office_id = public.get_my_office_id());
$function$;

CREATE OR REPLACE FUNCTION public.is_task_collaborator(p_task_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.task_collaborators c WHERE c.task_id = p_task_id AND c.user_id = auth.uid());
$function$;

CREATE OR REPLACE FUNCTION public.log_activity_assignee_changed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.assignee_id IS DISTINCT FROM OLD.assignee_id THEN
    INSERT INTO task_activity_log (task_id, office_id, event_type, actor_id, payload, task_title, project_id)
    VALUES (
      NEW.id, NEW.office_id, 'assignee_changed', auth.uid(),
      jsonb_build_object('old_assignee_id', OLD.assignee_id, 'new_assignee_id', NEW.assignee_id),
      NEW.content, NEW.project_id
    );
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.log_activity_block_created()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_office_id UUID; v_task_title TEXT; v_project_id UUID;
BEGIN
  SELECT office_id, content, project_id INTO v_office_id, v_task_title, v_project_id
  FROM project_tasks WHERE id = NEW.task_id;

  INSERT INTO task_activity_log (task_id, office_id, event_type, actor_id, payload, task_title, project_id)
  VALUES (
    NEW.task_id, v_office_id, 'schedule_block_created', auth.uid(),
    jsonb_build_object('block_id', NEW.id, 'start_time', NEW.start_time, 'end_time', NEW.end_time),
    v_task_title, v_project_id
  );
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.log_activity_block_deleted()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_office_id UUID; v_task_title TEXT; v_project_id UUID;
BEGIN
  SELECT office_id, content, project_id INTO v_office_id, v_task_title, v_project_id
  FROM project_tasks WHERE id = OLD.task_id;

  -- Se a tarefa-pai já não existe mais (exclusão em cascata), não há como
  -- denormalizar office_id/task_title — pula esse evento específico sem
  -- quebrar a transação. O evento 'task_deleted' já cobre a exclusão como um todo.
  IF v_office_id IS NULL THEN
    RETURN OLD;
  END IF;

  INSERT INTO task_activity_log (task_id, office_id, event_type, actor_id, payload, task_title, project_id)
  VALUES (
    OLD.task_id, v_office_id, 'schedule_block_deleted', auth.uid(),
    jsonb_build_object('block_id', OLD.id, 'start_time', OLD.start_time, 'end_time', OLD.end_time),
    v_task_title, v_project_id
  );
  RETURN OLD;
END;
$function$;

CREATE OR REPLACE FUNCTION public.log_activity_block_rescheduled()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_office_id UUID; v_task_title TEXT; v_project_id UUID;
BEGIN
  IF NEW.start_time IS DISTINCT FROM OLD.start_time OR NEW.end_time IS DISTINCT FROM OLD.end_time THEN
    SELECT office_id, content, project_id INTO v_office_id, v_task_title, v_project_id
    FROM project_tasks WHERE id = NEW.task_id;

    INSERT INTO task_activity_log (task_id, office_id, event_type, actor_id, payload, task_title, project_id)
    VALUES (
      NEW.task_id, v_office_id, 'schedule_block_rescheduled', auth.uid(),
      jsonb_build_object(
        'block_id', NEW.id,
        'old_start_time', OLD.start_time, 'new_start_time', NEW.start_time,
        'old_end_time', OLD.end_time, 'new_end_time', NEW.end_time
      ),
      v_task_title, v_project_id
    );
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.log_activity_checklist_assignee_changed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_office_id UUID; v_task_title TEXT; v_project_id UUID;
BEGIN
  IF NEW.assignee_id IS DISTINCT FROM OLD.assignee_id THEN
    SELECT office_id, content, project_id INTO v_office_id, v_task_title, v_project_id
    FROM project_tasks WHERE id = NEW.task_id;

    INSERT INTO task_activity_log (task_id, office_id, event_type, actor_id, payload, task_title, project_id)
    VALUES (
      NEW.task_id, v_office_id, 'checklist_item_assignee_changed', auth.uid(),
      jsonb_build_object(
        'content', NEW.content, 'item_id', NEW.id,
        'old_assignee_id', OLD.assignee_id, 'new_assignee_id', NEW.assignee_id
      ),
      v_task_title, v_project_id
    );
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.log_activity_checklist_created()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_office_id UUID; v_task_title TEXT; v_project_id UUID;
BEGIN
  SELECT office_id, content, project_id INTO v_office_id, v_task_title, v_project_id
  FROM project_tasks WHERE id = NEW.task_id;

  INSERT INTO task_activity_log (task_id, office_id, event_type, actor_id, payload, task_title, project_id)
  VALUES (
    NEW.task_id, v_office_id, 'checklist_item_created', auth.uid(),
    jsonb_build_object('content', NEW.content, 'item_id', NEW.id),
    v_task_title, v_project_id
  );
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.log_activity_checklist_deleted()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_office_id UUID; v_task_title TEXT; v_project_id UUID;
BEGIN
  SELECT office_id, content, project_id INTO v_office_id, v_task_title, v_project_id
  FROM project_tasks WHERE id = OLD.task_id;

  -- Mesma correção já aplicada em log_activity_block_deleted: se a tarefa-pai já
  -- não existe (exclusão em cascata), pula esse evento sem quebrar a transação.
  IF v_office_id IS NULL THEN
    RETURN OLD;
  END IF;

  INSERT INTO task_activity_log (task_id, office_id, event_type, actor_id, payload, task_title, project_id)
  VALUES (
    OLD.task_id, v_office_id, 'checklist_item_deleted', auth.uid(),
    jsonb_build_object('content', OLD.content, 'item_id', OLD.id),
    v_task_title, v_project_id
  );
  RETURN OLD;
END;
$function$;

CREATE OR REPLACE FUNCTION public.log_activity_checklist_toggled()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_office_id UUID;
  v_task_title TEXT;
  v_project_id UUID;
BEGIN
  SELECT office_id, content, project_id INTO v_office_id, v_task_title, v_project_id
  FROM project_tasks WHERE id = NEW.task_id;

  INSERT INTO task_activity_log (task_id, office_id, event_type, actor_id, payload, task_title, project_id)
  VALUES (
    NEW.task_id, v_office_id, 'checklist_item_toggled', auth.uid(),
    jsonb_build_object('content', NEW.content, 'completed', NEW.completed, 'item_id', NEW.id),
    v_task_title, v_project_id
  );
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.log_activity_comment_added()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_task_title TEXT;
  v_project_id UUID;
BEGIN
  SELECT content, project_id INTO v_task_title, v_project_id
  FROM project_tasks WHERE id = NEW.task_id;

  INSERT INTO task_activity_log (task_id, office_id, event_type, actor_id, payload, task_title, project_id)
  VALUES (
    NEW.task_id, NEW.office_id, 'comment_added', NEW.user_id,
    jsonb_build_object('content', NEW.content, 'comment_id', NEW.id),
    v_task_title, v_project_id
  );
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.log_activity_content_changed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.content IS DISTINCT FROM OLD.content OR NEW.description IS DISTINCT FROM OLD.description THEN
    INSERT INTO task_activity_log (task_id, office_id, event_type, actor_id, payload, task_title, project_id)
    VALUES (
      NEW.id, NEW.office_id, 'content_edited', auth.uid(),
      jsonb_build_object(
        'old_content', OLD.content, 'new_content', NEW.content,
        'old_description', OLD.description, 'new_description', NEW.description
      ),
      NEW.content, NEW.project_id
    );
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.log_activity_hours_logged()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_office_id UUID;
  v_task_title TEXT;
  v_project_id UUID;
  v_actor_id UUID;
  v_payload JSONB;
  v_for_user_name TEXT;
BEGIN
  SELECT office_id, content, project_id INTO v_office_id, v_task_title, v_project_id
  FROM project_tasks WHERE id = NEW.task_id;

  v_payload := jsonb_build_object('duration_minutes', NEW.duration_minutes, 'description', NEW.description, 'is_manual', NEW.is_manual, 'log_id', NEW.id);

  IF NEW.is_manual THEN
    v_actor_id := COALESCE(NEW.created_by, NEW.user_id);
    IF NEW.created_by IS NOT NULL AND NEW.created_by <> NEW.user_id THEN
      SELECT full_name INTO v_for_user_name FROM profiles WHERE id = NEW.user_id;
      v_payload := v_payload || jsonb_build_object('for_user_id', NEW.user_id, 'for_user_name', v_for_user_name);
    END IF;
  ELSE
    v_actor_id := NEW.user_id;
    IF current_setting('app.timer_auto_stop', true) = 'on' THEN
      v_payload := v_payload || jsonb_build_object('auto_stopped', true);
    END IF;
  END IF;

  INSERT INTO task_activity_log (task_id, office_id, event_type, actor_id, payload, task_title, project_id)
  VALUES (NEW.task_id, v_office_id, 'hours_logged', v_actor_id, v_payload, v_task_title, v_project_id);
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.log_activity_priority_changed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.priority IS DISTINCT FROM OLD.priority THEN
    INSERT INTO task_activity_log (task_id, office_id, event_type, actor_id, payload, task_title, project_id)
    VALUES (
      NEW.id, NEW.office_id, 'priority_changed', auth.uid(),
      jsonb_build_object('old_priority', OLD.priority, 'new_priority', NEW.priority),
      NEW.content, NEW.project_id
    );
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.log_activity_rescheduled()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.due_date IS DISTINCT FROM OLD.due_date
     OR NEW.deadline_date IS DISTINCT FROM OLD.deadline_date
     OR NEW.start_date IS DISTINCT FROM OLD.start_date THEN
    INSERT INTO task_activity_log (task_id, office_id, event_type, actor_id, payload, task_title, project_id)
    VALUES (
      NEW.id, NEW.office_id, 'rescheduled', auth.uid(),
      jsonb_build_object(
        'old_start_date', OLD.start_date, 'new_start_date', NEW.start_date,
        'old_due_date', OLD.due_date, 'new_due_date', NEW.due_date,
        'old_deadline_date', OLD.deadline_date, 'new_deadline_date', NEW.deadline_date
      ),
      NEW.content, NEW.project_id
    );
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.log_activity_task_deleted()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO task_activity_log (task_id, office_id, event_type, actor_id, payload, task_title, project_id)
  VALUES (
    OLD.id, OLD.office_id, 'task_deleted', auth.uid(),
    jsonb_build_object('deleted_task_id', OLD.id, 'assignee_id', OLD.assignee_id),
    OLD.content, OLD.project_id
  );
  RETURN OLD;
END;
$function$;

CREATE OR REPLACE FUNCTION public.log_task_creation()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  RAISE NOTICE 'Nova tarefa criada: ID %, Content %', NEW.id, NEW.content;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.log_task_status_change()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO task_status_history (task_id, from_status, to_status, reason, changed_by, event_type, task_title, project_id, office_id)
    VALUES (NEW.id, OLD.status, NEW.status, NEW.blocked_reason, auth.uid(), 'status_change', NEW.content, NEW.project_id, NEW.office_id);
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notif_digest_add_task(p_recipient uuid, p_actor uuid, p_office uuid, p_project uuid, p_task uuid, p_title text, p_at timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_id    uuid;
  v_tasks jsonb;
BEGIN
  SELECT n.id, n.payload->'tasks' INTO v_id, v_tasks
  FROM notifications n
  WHERE n.recipient_id = p_recipient AND n.actor_id IS NOT DISTINCT FROM p_actor AND n.event_type = 'rescheduled_digest'
    AND public.notif_local_day(n.created_at) = public.notif_local_day(p_at)
  ORDER BY n.created_at DESC LIMIT 1;

  IF v_id IS NULL THEN
    INSERT INTO notifications (office_id, recipient_id, event_type, task_id, task_title, project_id, actor_id, payload, created_at)
    VALUES (p_office, p_recipient, 'rescheduled_digest', p_task, p_title, p_project, p_actor,
            jsonb_build_object('count', 1, 'tasks', jsonb_build_array(jsonb_build_object('id', p_task, 'title', p_title))), p_at);
  ELSIF NOT (v_tasks @> jsonb_build_array(jsonb_build_object('id', p_task))) THEN
    v_tasks := v_tasks || jsonb_build_array(jsonb_build_object('id', p_task, 'title', p_title));
    UPDATE notifications
       SET payload = jsonb_build_object('count', jsonb_array_length(v_tasks), 'tasks', v_tasks),
           task_id = p_task, task_title = p_title, project_id = p_project,
           is_read = false, created_at = p_at
     WHERE id = v_id;
  END IF;
END $function$;

CREATE OR REPLACE FUNCTION public.notif_digest_drop_task(p_actor uuid, p_task uuid, p_at timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r      record;
  v_left jsonb;
BEGIN
  FOR r IN
    SELECT n.id, n.payload->'tasks' AS tasks
    FROM notifications n
    WHERE n.event_type = 'rescheduled_digest' AND n.actor_id IS NOT DISTINCT FROM p_actor
      AND public.notif_local_day(n.created_at) = public.notif_local_day(p_at)
      AND (n.payload->'tasks') @> jsonb_build_array(jsonb_build_object('id', p_task))
  LOOP
    SELECT jsonb_agg(e) INTO v_left FROM jsonb_array_elements(r.tasks) e WHERE e->>'id' <> p_task::text;
    IF v_left IS NULL THEN
      DELETE FROM notifications WHERE id = r.id;
    ELSE
      UPDATE notifications
         SET payload = jsonb_build_object('count', jsonb_array_length(v_left), 'tasks', v_left),
             task_id = (v_left->-1->>'id')::uuid, task_title = v_left->-1->>'title'
       WHERE id = r.id;
    END IF;
  END LOOP;
END $function$;

CREATE OR REPLACE FUNCTION public.notif_local_day(ts timestamp with time zone)
 RETURNS date
 LANGUAGE sql
 STABLE
AS $function$ SELECT (ts AT TIME ZONE 'America/Sao_Paulo')::date $function$;

CREATE OR REPLACE FUNCTION public.notif_office_managers(p_office uuid, p_actor uuid)
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT p.id FROM profiles p
  WHERE p.office_id = p_office AND p.role IN ('owner', 'admin', 'manager')
    AND p.is_active IS NOT FALSE
    AND (p_actor IS NULL OR p.id <> p_actor)
$function$;

CREATE OR REPLACE FUNCTION public.notif_user_eligible(p_user uuid, p_office uuid, p_actor uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM profiles p
    WHERE p.id = p_user AND p.office_id = p_office
      AND p.is_active IS NOT FALSE AND COALESCE(p.role, 'member') <> 'client'
      AND (p_actor IS NULL OR p.id <> p_actor)
  )
$function$;

CREATE OR REPLACE FUNCTION public.notify_attention_from_activity_log()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r           uuid;
  v_recipient uuid;
  v_n         notifications%ROWTYPE;
BEGIN
  IF NEW.task_id IS NULL THEN RETURN NEW; END IF;

  IF NEW.event_type IN ('assignee_changed', 'checklist_item_assignee_changed') THEN
    v_recipient := NULLIF(NEW.payload->>'new_assignee_id', '')::uuid;
    IF v_recipient IS NOT NULL AND public.notif_user_eligible(v_recipient, NEW.office_id, NEW.actor_id) THEN
      INSERT INTO notifications (office_id, recipient_id, event_type, task_id, task_title, project_id, actor_id, payload, created_at)
      VALUES (NEW.office_id, v_recipient, NEW.event_type, NEW.task_id, NEW.task_title, NEW.project_id, NEW.actor_id, NEW.payload, NEW.created_at);
    END IF;

  ELSIF NEW.event_type = 'comment_added' THEN
    FOR r IN SELECT x FROM public.task_attention_recipients(NEW.task_id, NEW.actor_id, true) x LOOP
      INSERT INTO notifications (office_id, recipient_id, event_type, task_id, task_title, project_id, actor_id, payload, created_at)
      VALUES (NEW.office_id, r, 'comment_added', NEW.task_id, NEW.task_title, NEW.project_id, NEW.actor_id, NEW.payload, NEW.created_at);
    END LOOP;

  ELSIF NEW.event_type = 'rescheduled' THEN
    FOR r IN SELECT x FROM public.task_attention_recipients(NEW.task_id, NEW.actor_id, true) x LOOP
      IF (NEW.payload->'old_deadline_date') IS DISTINCT FROM (NEW.payload->'new_deadline_date') THEN
        SELECT * INTO v_n FROM notifications
         WHERE recipient_id = r AND task_id = NEW.task_id AND event_type = 'deadline_changed' AND NOT is_read
         ORDER BY created_at DESC LIMIT 1;
        IF FOUND THEN
          IF (v_n.payload->'old_deadline_date') IS NOT DISTINCT FROM (NEW.payload->'new_deadline_date') THEN
            DELETE FROM notifications WHERE id = v_n.id;
          ELSE
            UPDATE notifications
               SET payload = jsonb_build_object('old_deadline_date', v_n.payload->'old_deadline_date',
                                                'new_deadline_date', NEW.payload->'new_deadline_date'),
                   actor_id = NEW.actor_id, created_at = NEW.created_at
             WHERE id = v_n.id;
          END IF;
        ELSE
          INSERT INTO notifications (office_id, recipient_id, event_type, task_id, task_title, project_id, actor_id, payload, created_at)
          VALUES (NEW.office_id, r, 'deadline_changed', NEW.task_id, NEW.task_title, NEW.project_id, NEW.actor_id,
                  jsonb_build_object('old_deadline_date', NEW.payload->'old_deadline_date', 'new_deadline_date', NEW.payload->'new_deadline_date'),
                  NEW.created_at);
        END IF;
      ELSE
        PERFORM public.notif_digest_add_task(r, NEW.actor_id, NEW.office_id, NEW.project_id, NEW.task_id, NEW.task_title, NEW.created_at);
      END IF;
    END LOOP;
  END IF;

  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.notify_attention_from_status_history()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r uuid;
BEGIN
  IF COALESCE(NEW.event_type, 'status_change') = 'status_change' AND NEW.task_id IS NOT NULL THEN
    IF NEW.to_status = 'review' THEN
      FOR r IN SELECT x FROM public.task_attention_recipients(NEW.task_id, NEW.changed_by, true) x LOOP
        INSERT INTO notifications (office_id, recipient_id, event_type, task_id, task_title, project_id, actor_id, payload, created_at)
        VALUES (NEW.office_id, r, 'status_change', NEW.task_id, NEW.task_title, NEW.project_id, NEW.changed_by,
                jsonb_build_object('from_status', NEW.from_status, 'to_status', NEW.to_status, 'reason', NEW.reason), NEW.created_at);
      END LOOP;

    ELSIF NEW.to_status IN ('stuck', 'blocked') THEN
      FOR r IN
        SELECT x FROM public.task_attention_recipients(NEW.task_id, NEW.changed_by, true) x
        UNION
        SELECT m FROM public.notif_office_managers(NEW.office_id, NEW.changed_by) m
      LOOP
        INSERT INTO notifications (office_id, recipient_id, event_type, task_id, task_title, project_id, actor_id, payload, created_at)
        VALUES (NEW.office_id, r, 'status_change', NEW.task_id, NEW.task_title, NEW.project_id, NEW.changed_by,
                jsonb_build_object('from_status', NEW.from_status, 'to_status', NEW.to_status, 'reason', NEW.reason), NEW.created_at);
      END LOOP;
    END IF;
  END IF;

  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.notify_from_activity_log()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_direct_recipient UUID;
BEGIN
  IF NEW.event_type NOT IN ('assignee_changed', 'checklist_item_assignee_changed', 'comment_added', 'rescheduled', 'task_deleted') THEN
    RETURN NEW;
  END IF;

  IF NEW.event_type IN ('assignee_changed', 'checklist_item_assignee_changed') THEN
    v_direct_recipient := (NEW.payload->>'new_assignee_id')::UUID;
  ELSIF NEW.event_type = 'task_deleted' THEN
    v_direct_recipient := (NEW.payload->>'assignee_id')::UUID;
  ELSE
    -- comment_added, rescheduled: tarefa ainda existe no momento do evento
    SELECT assignee_id INTO v_direct_recipient FROM project_tasks WHERE id = NEW.task_id;
  END IF;

  IF v_direct_recipient IS NOT NULL AND v_direct_recipient IS DISTINCT FROM NEW.actor_id THEN
    INSERT INTO notifications (office_id, recipient_id, event_type, task_id, task_title, project_id, actor_id, payload)
    VALUES (NEW.office_id, v_direct_recipient, NEW.event_type, NEW.task_id, NEW.task_title, NEW.project_id, NEW.actor_id, NEW.payload);
  END IF;

  -- 'rescheduled' saiu do grupo amplo — reagendamento é rotina de gestão de agenda,
  -- não um evento que precisa avisar todo Owner/Admin/Manager do escritório.
  -- Continua notificando o responsável direto (acima), só não mais o grupo.
  IF NEW.event_type <> 'rescheduled' THEN
    INSERT INTO notifications (office_id, recipient_id, event_type, task_id, task_title, project_id, actor_id, payload)
    SELECT NEW.office_id, p.id, NEW.event_type, NEW.task_id, NEW.task_title, NEW.project_id, NEW.actor_id, NEW.payload
    FROM profiles p
    WHERE p.office_id = NEW.office_id
      AND p.role IN ('owner', 'admin', 'manager')
      AND p.id IS DISTINCT FROM NEW.actor_id
      AND p.id IS DISTINCT FROM v_direct_recipient;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_from_status_history()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_direct_recipient UUID;
BEGIN
  IF NEW.event_type <> 'status_change' OR NEW.to_status NOT IN ('blocked', 'stuck') THEN
    RETURN NEW;
  END IF;

  SELECT assignee_id INTO v_direct_recipient FROM project_tasks WHERE id = NEW.task_id;

  IF v_direct_recipient IS NOT NULL AND v_direct_recipient IS DISTINCT FROM NEW.changed_by THEN
    INSERT INTO notifications (office_id, recipient_id, event_type, task_id, task_title, project_id, actor_id, payload)
    VALUES (NEW.office_id, v_direct_recipient, 'status_change', NEW.task_id, NEW.task_title, NEW.project_id, NEW.changed_by,
            jsonb_build_object('from_status', NEW.from_status, 'to_status', NEW.to_status, 'reason', NEW.reason));
  END IF;

  INSERT INTO notifications (office_id, recipient_id, event_type, task_id, task_title, project_id, actor_id, payload)
  SELECT NEW.office_id, p.id, 'status_change', NEW.task_id, NEW.task_title, NEW.project_id, NEW.changed_by,
         jsonb_build_object('from_status', NEW.from_status, 'to_status', NEW.to_status, 'reason', NEW.reason)
  FROM profiles p
  WHERE p.office_id = NEW.office_id
    AND p.role IN ('owner', 'admin', 'manager')
    AND p.id IS DISTINCT FROM NEW.changed_by
    AND p.id IS DISTINCT FROM v_direct_recipient;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.office_plan_has(p_office_id uuid, p_feature text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE((public.plan_resolve(p_office_id) -> 'features') ? p_feature, false);
$function$;

CREATE OR REPLACE FUNCTION public.office_plan_limit(p_office_id uuid, p_limit text)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT (public.plan_resolve(p_office_id) -> 'limits' ->> p_limit)::integer;
$function$;

CREATE OR REPLACE FUNCTION public.office_user_limit(p_office_id uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT public.office_plan_limit(p_office_id, 'max_users');
$function$;

-- funcao plan_resolve: contem chaves, exclamacao ou e-comercial, que o FireDAC (Migrate) altera ou descarta
-- em silencio; criado por SQL dinamico com os caracteres recompostos por chr(). Texto final identico ao original.
DO $mig$ BEGIN EXECUTE replace(replace(replace(replace($src$CREATE OR REPLACE FUNCTION public.plan_resolve(p_office_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_plano_teste   text;
  v_dias_teste    integer;
  v_dias_carencia integer;
  v_lic      public.office_licenses%ROWTYPE;
  v_tem      boolean;
  v_criado   timestamptz;
  v_plano    text;
  v_status   text;
  v_efetivo  text;
  v_teste    timestamptz;
  v_carencia timestamptz;
  v_features jsonb;
  v_limits   jsonb;
BEGIN
  IF p_office_id IS NULL THEN RETURN NULL; END IF;
  SELECT value      INTO v_dias_teste    FROM public.plan_settings WHERE key = 'trial_days';
  SELECT value      INTO v_dias_carencia FROM public.plan_settings WHERE key = 'grace_days';
  SELECT value_text INTO v_plano_teste   FROM public.plan_settings WHERE key = 'trial_plan';
  IF v_dias_teste IS NULL OR v_dias_carencia IS NULL OR v_plano_teste IS NULL THEN
    RAISE EXCEPTION 'plan_settings sem trial_days, grace_days ou trial_plan: o plano não pode ser calculado';
  END IF;

  SELECT * INTO v_lic FROM public.office_licenses WHERE office_id = p_office_id;
  v_tem := FOUND;
  IF v_tem THEN
    v_plano  := v_lic.plan;
    v_status := v_lic.status;
    IF v_status IN ('suspended', 'canceled') THEN
      v_efetivo := 'read_only';
    ELSIF v_status = 'past_due' THEN
      v_carencia := v_lic.status_changed_at + make_interval(days => v_dias_carencia);
      v_efetivo  := CASE WHEN now() < v_carencia THEN 'past_due' ELSE 'read_only' END;
    ELSIF v_status = 'trial' THEN
      v_teste   := COALESCE(v_lic.trial_ends_at, v_lic.valid_until);
      v_efetivo := CASE WHEN v_teste IS NOT NULL AND v_teste <= now() THEN 'read_only' ELSE 'trial' END;
    ELSIF v_lic.valid_until IS NOT NULL AND v_lic.valid_until < now() THEN
      v_carencia := v_lic.valid_until + make_interval(days => v_dias_carencia);
      v_efetivo  := CASE WHEN now() < v_carencia THEN 'past_due' ELSE 'read_only' END;
    ELSE
      v_efetivo := 'active';
    END IF;
  ELSE
    SELECT o.created_at INTO v_criado FROM public.offices o WHERE o.id = p_office_id;
    IF NOT FOUND THEN RETURN NULL; END IF;
    v_plano   := v_plano_teste;
    v_status  := 'trial';
    v_teste   := v_criado + make_interval(days => v_dias_teste);
    v_efetivo := CASE WHEN now() < v_teste THEN 'trial' ELSE 'read_only' END;
  END IF;

  SELECT COALESCE(jsonb_agg(f.feature ORDER BY f.feature), '[]'::jsonb) INTO v_features
    FROM public.plan_features f WHERE f.plan = v_plano;
  SELECT COALESCE(jsonb_object_agg(l.limit_key, l.value), '@@LB@@@@RB@@'::jsonb) INTO v_limits
    FROM public.plan_limits l WHERE l.plan = v_plano;
  IF v_tem THEN
    v_limits := v_limits || jsonb_build_object('max_users', v_lic.users_total);
  END IF;

  RETURN jsonb_build_object(
    'office_id',        p_office_id,
    'source',           CASE WHEN v_tem THEN 'license' ELSE 'trial' END,
    'plan',             v_plano,
    'status',           v_status,
    'effective_status', v_efetivo,
    'permanent',        v_tem AND v_lic.valid_until IS NULL AND v_lic.status = 'active',
    'valid_until',      v_lic.valid_until,
    'trial_ends_at',    v_teste,
    'grace_ends_at',    v_carencia,
    'storage_gb_total', v_lic.storage_gb_total,
    'features',         v_features,
    'limits',           v_limits);
END $function$
$src$, '@@LB@@', chr(123)), '@@RB@@', chr(125)), '@@EX@@', chr(33)), '@@AM@@', chr(38)); END $mig$;

CREATE OR REPLACE FUNCTION public.project_column_is_empty(p_column_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT NOT EXISTS (SELECT 1 FROM public.project_tasks t WHERE t.column_id = p_column_id);
$function$;

CREATE OR REPLACE FUNCTION public.project_guest_authors(p_project_id uuid)
 RETURNS TABLE(user_id uuid, name text, kind text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH allowed AS (
    SELECT 1
      FROM public.projects pr
      JOIN public.profiles p ON p.office_id = pr.office_id
     WHERE pr.id = p_project_id AND p.id = auth.uid()
    UNION ALL
    SELECT 1
      FROM public.project_guests g
     WHERE g.project_id = p_project_id AND g.user_id = auth.uid() AND g.status = 'active'
  )
  SELECT g.user_id, g.name::text, g.access_level::text AS kind
    FROM public.project_guests g
   WHERE g.project_id = p_project_id
     AND g.status = 'active'
     AND g.user_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM allowed)
  UNION ALL
  SELECT p.id, p.full_name::text, 'team'::text
    FROM public.profiles p
    JOIN public.projects pr ON pr.office_id = p.office_id
   WHERE pr.id = p_project_id
     AND EXISTS (SELECT 1 FROM public.project_construction_notes n
                  WHERE n.project_id = p_project_id AND n.user_id = p.id)
     AND EXISTS (SELECT 1 FROM allowed);
$function$;

CREATE OR REPLACE FUNCTION public.reabrir_projeto(p_project_id uuid, p_devolver boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_status text;
  v_office uuid;
  v_devolver boolean := coalesce(p_devolver, false);
  v_ciclo public.project_recolhimentos%ROWTYPE;
  v_total integer := 0;
  v_devolvidas integer := 0;
BEGIN
  IF NOT public.has_role(ARRAY['owner', 'admin', 'manager']) THEN
    RAISE EXCEPTION 'Só owner, admin ou manager reabrem o projeto.' USING ERRCODE = '42501';
  END IF;

  SELECT status, office_id INTO v_status, v_office FROM public.projects WHERE id = p_project_id FOR UPDATE;
  IF NOT FOUND OR v_office IS DISTINCT FROM public.get_my_office_id() THEN
    RAISE EXCEPTION 'Projeto não encontrado.' USING ERRCODE = 'P0002';
  END IF;
  IF v_status IS DISTINCT FROM 'Em Obra' THEN
    RAISE EXCEPTION 'Só projeto em acompanhamento pode ser reaberto (status atual: %).', coalesce(v_status, 'vazio')
      USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_ciclo FROM public.project_recolhimentos
   WHERE project_id = p_project_id AND reaberto_em IS NULL
   FOR UPDATE;

  IF FOUND THEN
    v_total := jsonb_array_length(v_ciclo.tarefas);

    IF v_devolver AND v_total > 0 THEN
      PERFORM set_config('app.restaurando_recolhimento', 'on', true);

      WITH alvo AS (
        SELECT x.task_id, x.status, x.task_status, x.completed, x.completed_at, x.completed_at_depois
          FROM jsonb_to_recordset(v_ciclo.tarefas)
               AS x(task_id uuid, status text, task_status text, completed boolean,
                    completed_at timestamptz, completed_at_depois timestamptz)
      ), devolvidas AS (
        UPDATE public.project_tasks t
           SET status = a.status,
               task_status = a.task_status,
               completed = a.completed,
               completed_at = a.completed_at
          FROM alvo a
         WHERE t.id = a.task_id
           AND t.project_id = p_project_id
           AND t.completed IS TRUE
           AND t.status = 'done'
           AND t.task_status = 'done'
           AND t.completed_at IS NOT DISTINCT FROM a.completed_at_depois
        RETURNING t.id
      )
      SELECT count(*)::integer INTO v_devolvidas FROM devolvidas;

      PERFORM set_config('app.restaurando_recolhimento', 'off', true);
    END IF;

    UPDATE public.project_recolhimentos
       SET reaberto_em = now(),
           reaberto_por = auth.uid(),
           acao_ao_reabrir = CASE WHEN v_devolver THEN 'devolver' ELSE 'manter' END,
           tarefas_devolvidas = v_devolvidas,
           tarefas_puladas = CASE WHEN v_devolver THEN v_total - v_devolvidas ELSE 0 END
     WHERE id = v_ciclo.id;
  END IF;

  UPDATE public.projects SET status = 'Em Andamento' WHERE id = p_project_id;

  RETURN jsonb_build_object(
    'tarefas_do_recolhimento', v_total,
    'devolvidas', v_devolvidas,
    'puladas', CASE WHEN v_devolver THEN v_total - v_devolvidas ELSE 0 END);
END $function$;

CREATE OR REPLACE FUNCTION public.recolher_projeto(p_project_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_status text;
  v_office uuid;
  v_count integer;
  v_tarefas jsonb;
BEGIN
  IF NOT public.has_role(ARRAY['owner', 'admin', 'manager']) THEN
    RAISE EXCEPTION 'Só owner, admin ou manager recolhem o projeto para acompanhamento.' USING ERRCODE = '42501';
  END IF;

  SELECT status, office_id INTO v_status, v_office FROM public.projects WHERE id = p_project_id FOR UPDATE;
  IF NOT FOUND OR v_office IS DISTINCT FROM public.get_my_office_id() THEN
    RAISE EXCEPTION 'Projeto não encontrado.' USING ERRCODE = 'P0002';
  END IF;
  IF v_status IS DISTINCT FROM 'Em Andamento' THEN
    RAISE EXCEPTION 'Só projeto Em Andamento pode ser recolhido (status atual: %).', coalesce(v_status, 'vazio')
      USING ERRCODE = 'P0001';
  END IF;

  WITH antes AS (
    SELECT t.id, t.status, t.task_status, t.completed, t.completed_at
      FROM public.project_tasks t
     WHERE t.project_id = p_project_id
       AND NOT public.is_done_task_status(t.status)
       AND NOT EXISTS (SELECT 1 FROM public.project_columns c WHERE c.id = t.column_id AND c.is_general)
       FOR UPDATE OF t
  ), feitas AS (
    UPDATE public.project_tasks t
       SET completed = true,
           status = 'done',
           task_status = 'done',
           completed_at = coalesce(t.completed_at, now())
      FROM antes a
     WHERE t.id = a.id
    RETURNING t.id AS task_id, a.status, a.task_status, a.completed, a.completed_at,
              t.completed_at AS completed_at_depois
  )
  SELECT count(*)::integer,
         coalesce(jsonb_agg(jsonb_build_object(
           'task_id', f.task_id, 'status', f.status, 'task_status', f.task_status, 'completed', f.completed,
           'completed_at', f.completed_at, 'completed_at_depois', f.completed_at_depois)), '[]'::jsonb)
    INTO v_count, v_tarefas
    FROM feitas f;

  UPDATE public.project_recolhimentos
     SET reaberto_em = now(), reaberto_por = auth.uid(), acao_ao_reabrir = 'substituido'
   WHERE project_id = p_project_id AND reaberto_em IS NULL;

  INSERT INTO public.project_recolhimentos (project_id, office_id, recolhido_por, tarefas_concluidas, tarefas)
  VALUES (p_project_id, v_office, auth.uid(), v_count, v_tarefas);

  UPDATE public.projects SET status = 'Em Obra' WHERE id = p_project_id;

  RETURN v_count;
END $function$;

-- funcao record_learned_questions: contem chaves, exclamacao ou e-comercial, que o FireDAC (Migrate) altera ou descarta
-- em silencio; criado por SQL dinamico com os caracteres recompostos por chr(). Texto final identico ao original.
DO $mig$ BEGIN EXECUTE replace(replace(replace(replace($src$CREATE OR REPLACE FUNCTION public.record_learned_questions(p_template_id uuid, p_perguntas text[], p_briefing_id uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_office uuid := public.get_my_office_id();
  v_rows   integer;
BEGIN
  IF v_office IS NULL OR p_template_id IS NULL THEN
    RETURN 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.briefing_templates t WHERE t.id = p_template_id) THEN
    RETURN 0;
  END IF;
  INSERT INTO public.office_learned_questions AS olq (office_id, template_id, pergunta, source_briefing_id, created_by)
  SELECT DISTINCT ON (lower(btrim(q))) v_office, p_template_id, btrim(q), p_briefing_id, auth.uid()
    FROM unnest(COALESCE(p_perguntas, '@@LB@@@@RB@@'::text[])) AS q
   WHERE btrim(q) <> ''
   ORDER BY lower(btrim(q))
  ON CONFLICT (office_id, template_id, pergunta_norm)
  DO UPDATE SET uses_count = olq.uses_count + 1, last_used_at = now();
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows;
END;
$function$
$src$, '@@LB@@', chr(123)), '@@RB@@', chr(125)), '@@EX@@', chr(33)), '@@AM@@', chr(38)); END $mig$;

CREATE OR REPLACE FUNCTION public.set_completed_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.completed = true AND OLD.completed = false THEN
    NEW.completed_at = NOW();
  END IF;
  IF NEW.completed = false THEN
    NEW.completed_at = NULL;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_profile_pending()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  NEW.is_pending := NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = NEW.id);
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.stamp_revision_number()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE current_revision INTEGER;
BEGIN
  SELECT COALESCE(revision_count, 0) INTO current_revision FROM project_tasks WHERE id = NEW.task_id;
  current_revision := COALESCE(current_revision, 0);
  NEW.created_by := auth.uid();
  NEW.updated_by := NULL;
  IF NEW.revision_number IS NULL THEN
    NEW.revision_number := current_revision;
  ELSIF NEW.revision_number < 0 OR NEW.revision_number > current_revision THEN
    RAISE EXCEPTION 'Revisão % inválida (a tarefa está na %)', NEW.revision_number, current_revision;
  ELSIF NEW.revision_number <> current_revision AND NOT has_role(ARRAY['owner','admin','manager']) THEN
    RAISE EXCEPTION 'Sem permissão para lançar horas em revisão anterior';
  END IF;
  RETURN NEW;
END; $function$;

CREATE OR REPLACE FUNCTION public.stop_open_timers_on_done()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_office   uuid;
  v_end_hour integer;
  v_tz       constant text := 'America/Sao_Paulo';
BEGIN
  IF (
       (NEW.status = 'done' OR NEW.task_status = 'done' OR COALESCE(NEW.completed, false))
       AND NOT (OLD.status = 'done' OR OLD.task_status = 'done' OR COALESCE(OLD.completed, false))
     ) OR (
       (NEW.status = 'review' OR NEW.task_status = 'review')
       AND NOT (OLD.status = 'review' OR OLD.task_status = 'review')
     ) THEN

    SELECT COALESCE(p.office_id, pt.office_id) INTO v_office
      FROM project_tasks pt LEFT JOIN projects p ON p.id = pt.project_id
     WHERE pt.id = NEW.id;
    SELECT end_hour INTO v_end_hour FROM office_business_hours WHERE office_id = v_office;
    v_end_hour := COALESCE(v_end_hour, 20);

    PERFORM set_config('app.timer_auto_stop', 'on', true);

    UPDATE task_time_logs l
       SET end_time = x.calc_end,
           duration_minutes = GREATEST(1, round(extract(epoch FROM (x.calc_end - l.start_time)) / 60)::int)
      FROM (
        SELECT id,
               CASE
                 WHEN (start_time AT TIME ZONE v_tz)::date < (now() AT TIME ZONE v_tz)::date
                 THEN GREATEST(
                        start_time + interval '1 minute',
                        ((start_time AT TIME ZONE v_tz)::date + make_interval(hours => v_end_hour)) AT TIME ZONE v_tz
                      )
                 ELSE now()
               END AS calc_end
          FROM task_time_logs
         WHERE task_id = NEW.id AND end_time IS NULL
      ) x
     WHERE l.id = x.id;

    PERFORM set_config('app.timer_auto_stop', '', true);
  END IF;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.sync_client_names()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  -- Se gravou no 'name', copia para 'nome'
  IF NEW.name IS NOT NULL THEN
    NEW.nome := NEW.name;
  END IF;

  -- Se gravou no 'nome' (sistema antigo), copia para 'name'
  IF NEW.nome IS NOT NULL AND NEW.name IS NULL THEN
    NEW.name := NEW.nome;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_permissions_by_role()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  -- OWNER e ADMIN: Acesso Irrestrito
  IF NEW.role IN ('owner', 'admin') THEN
    NEW.permissions = '["Dashboard", "Clientes", "Projetos", "Briefing", "Financeiro", "Configurações", "Equipe", "Tarefas", "Kanban", "Cronograma"]'::jsonb;
  
  -- MANAGER: Tudo, menos Financeiro e Configurações da Conta
  ELSIF NEW.role = 'manager' THEN
    NEW.permissions = '["Dashboard", "Clientes", "Projetos", "Briefing", "Cronograma", "Equipe", "Tarefas", "Kanban"]'::jsonb;

  -- TEAM: Foco na execução. Precisa VER projetos e clientes para trabalhar neles.
  -- Adicionei "Tarefas" e "Kanban" explicitamente.
  ELSIF NEW.role = 'team' THEN
    NEW.permissions = '["Dashboard", "Clientes", "Projetos", "Briefing", "Kanban", "Tarefas", "Cronograma"]'::jsonb;

  -- MEMBER: AQUI ESTAVA O ERRO.
  -- Agora ele TEM acesso ao menu de Projetos e Briefing para poder LER.
  -- A segurança (não poder editar) será feita pelo Frontend (escondendo botões) e pelo Banco (bloqueando save).
  ELSIF NEW.role = 'member' THEN
    NEW.permissions = '["Dashboard", "Clientes", "Projetos", "Briefing", "Kanban", "Tarefas"]'::jsonb;
  
  -- CLIENT: Acesso restrito
  ELSIF NEW.role = 'client' THEN
    NEW.permissions = '["Meus Projetos", "Arquivos"]'::jsonb;
  
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_project_columns()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  -- Se veio 'nome_project' mas não veio 'title', copia para 'title'
  IF NEW.title IS NULL AND NEW.nome_project IS NOT NULL THEN
    NEW.title := NEW.nome_project;
  END IF;

  -- Se veio 'title' mas não veio 'nome_project', copia para 'nome_project' (Retrocompatibilidade)
  IF NEW.nome_project IS NULL AND NEW.title IS NOT NULL THEN
    NEW.nome_project := NEW.title;
  END IF;

  -- Mesma coisa para o cliente
  IF NEW.client_id IS NULL AND NEW.cliente_id IS NOT NULL THEN
    NEW.client_id := NEW.cliente_id;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.task_attention_recipients(p_task_id uuid, p_actor uuid, p_include_collaborators boolean DEFAULT true)
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT DISTINCT u.user_id
  FROM (
    SELECT t.assignee_id AS user_id, t.office_id FROM project_tasks t WHERE t.id = p_task_id
    UNION
    SELECT c.user_id, t.office_id FROM project_tasks t JOIN task_collaborators c ON c.task_id = t.id
    WHERE t.id = p_task_id AND p_include_collaborators
  ) u
  JOIN profiles p ON p.id = u.user_id
  WHERE u.user_id IS NOT NULL
    AND (p_actor IS NULL OR u.user_id <> p_actor)
    AND p.office_id = u.office_id
    AND p.is_active IS NOT FALSE
    AND COALESCE(p.role, 'member') <> 'client'
$function$;

CREATE OR REPLACE FUNCTION public.task_has_time_logs(p_task_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.task_time_logs l WHERE l.task_id = p_task_id);
$function$;

CREATE OR REPLACE FUNCTION public.transfer_ownership(p_new_owner uuid, p_old_owner_new_role text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_me  public.profiles%ROWTYPE;
  v_new public.profiles%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'transfer_ownership: usuário não autenticado' USING ERRCODE = '42501';
  END IF;
  IF p_old_owner_new_role IS NULL OR p_old_owner_new_role NOT IN ('admin', 'manager', 'team', 'member') THEN
    RAISE EXCEPTION 'transfer_ownership: papel inválido para o owner atual (%)', p_old_owner_new_role USING ERRCODE = '22023';
  END IF;
  IF p_new_owner IS NULL OR p_new_owner = auth.uid() THEN
    RAISE EXCEPTION 'transfer_ownership: escolha outra pessoa do escritório' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_me FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
  IF NOT FOUND OR v_me.role IS DISTINCT FROM 'owner' OR v_me.is_active IS FALSE OR v_me.office_id IS NULL THEN
    RAISE EXCEPTION 'transfer_ownership: só o owner ativo do escritório pode transferir a propriedade' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_new FROM public.profiles WHERE id = p_new_owner FOR UPDATE;
  IF NOT FOUND OR v_new.office_id IS DISTINCT FROM v_me.office_id THEN
    RAISE EXCEPTION 'transfer_ownership: a pessoa precisa ser do mesmo escritório' USING ERRCODE = '42501';
  END IF;
  IF v_new.is_active IS FALSE THEN
    RAISE EXCEPTION 'transfer_ownership: a pessoa precisa estar ativa' USING ERRCODE = '22023';
  END IF;
  IF v_new.role = 'client' THEN
    RAISE EXCEPTION 'transfer_ownership: um cliente não pode ser owner' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p_new_owner) THEN
    RAISE EXCEPTION 'transfer_ownership: a pessoa precisa ter conta (convite aceito)' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.transfer_ownership', 'on', true);

  UPDATE public.profiles SET role = p_old_owner_new_role, updated_at = now() WHERE id = auth.uid();
  UPDATE public.profiles SET role = 'owner',               updated_at = now() WHERE id = p_new_owner;

  PERFORM set_config('app.transfer_ownership', 'off', true);

  RETURN jsonb_build_object(
    'office_id', v_me.office_id,
    'old_owner', auth.uid(), 'old_owner_new_role', p_old_owner_new_role,
    'new_owner', p_new_owner
  );
END $function$;

CREATE OR REPLACE FUNCTION public.trigger_auto_clone_project()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.origin_template_id IS NOT NULL THEN
    PERFORM clone_project_structure(NEW.origin_template_id, NEW.id, NEW.user_id);
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_project_guests_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_project_progress()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ids uuid[];
  v_id uuid;
  v_progress integer;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_ids := ARRAY[OLD.project_id];
  ELSIF TG_OP = 'UPDATE' AND OLD.project_id IS DISTINCT FROM NEW.project_id THEN
    v_ids := ARRAY[NEW.project_id, OLD.project_id];
  ELSE
    v_ids := ARRAY[NEW.project_id];
  END IF;

  FOREACH v_id IN ARRAY v_ids LOOP
    CONTINUE WHEN v_id IS NULL;
    CONTINUE WHEN NOT EXISTS (SELECT 1 FROM public.projects WHERE id = v_id);

    v_progress := public.calc_project_progress(v_id);

    UPDATE public.projects
       SET progress = v_progress,
           updated_at = now()
     WHERE id = v_id
       AND progress IS DISTINCT FROM v_progress;
  END LOOP;

  RETURN NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$function$;

-- Privilegios de EXECUTE (origem: has_function_privilege por papel)
REVOKE ALL ON FUNCTION public.audit_profile_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.auto_assign_template_fallback() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.calc_project_progress(p_project_id uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.caller_can_manage_role(target_role text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.caller_can_manage_role(target_role text) TO authenticated;
REVOKE ALL ON FUNCTION public.caller_can_manage_user(target_user uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.caller_can_manage_user(target_user uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.caller_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.caller_role() TO authenticated;
REVOKE ALL ON FUNCTION public.can_edit_task(p_task_id uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_edit_task(p_task_id uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.can_work_on_project(p_project_id uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_work_on_project(p_project_id uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.claim_invite(lookup_token uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_invite(lookup_token uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.cleanup_old_read_notifications() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.clear_blocked_reason() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.clone_project_structure(p_template_id uuid, p_project_id uuid, p_user_id uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.copy_learned_questions(p_source_template_id uuid, p_target_template_id uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.copy_learned_questions(p_source_template_id uuid, p_target_template_id uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.create_project_complete(p_title text, p_client_id uuid, p_category_id uuid, p_user_id uuid, p_office_id uuid, p_template_id uuid, p_status text, p_progress integer, p_budget numeric, p_obs text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_project_complete(p_title text, p_client_id uuid, p_category_id uuid, p_user_id uuid, p_office_id uuid, p_template_id uuid, p_status text, p_progress integer, p_budget numeric, p_obs text) TO authenticated;
REVOKE ALL ON FUNCTION public.deduplicate_categories(target_office_id uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.enforce_standby_assignee_rule() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_auto_create_team_finance_category() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_auto_set_lancamento_office() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_category_excludes_project_health(p_categoria_id uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_category_excludes_project_health(p_categoria_id uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.fn_clients_auto_office_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_guard_creator_unchanged() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_guard_office_user_limit() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_guard_project_guest_plan() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_lancamento_anexos_auto_office_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_lancamentos_data_pagamento() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_normalize_profile_full_name() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_office_licenses_stamp() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_prevent_supplier_category_children() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_profiles_lower_email() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_project_columns_block_delete_with_tasks() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_project_columns_general() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_project_columns_general_guard_delete() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_project_excluded_categories(p_project_id uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_project_excluded_categories(p_project_id uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.fn_project_proposals_auto_office_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_project_proposals_close_guard() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_project_proposals_on_close() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_project_team_members_guard() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_projects_create_general() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_projects_lost_at() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_protect_team_categories() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_task_recurrence_handoff() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_invite_details(lookup_token uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_invite_details(lookup_token uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_invite_details(lookup_token uuid) TO anon;
REVOKE ALL ON FUNCTION public.get_my_claim() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_claim() TO authenticated;
REVOKE ALL ON FUNCTION public.get_my_office_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_office_id() TO authenticated;
REVOKE ALL ON FUNCTION public.get_my_plan() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_plan() TO authenticated;
REVOKE ALL ON FUNCTION public.get_my_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_role() TO authenticated;
REVOKE ALL ON FUNCTION public.get_office_plan(p_office_id uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_office_plan(p_office_id uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.guard_activity_log_insert() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.guard_client_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.guard_guest_stage_update() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.guard_last_owner() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.guard_profiles_contact_fields() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.guard_profiles_update() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.guard_single_owner() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.guard_time_log_update() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.guard_work_shifts() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO anon;
REVOKE ALL ON FUNCTION public.handle_updated_at() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_role(allowed_roles text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_role(allowed_roles text[]) TO authenticated;
REVOKE ALL ON FUNCTION public.increment_revision_count() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_done_task_status(p_status text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_done_task_status(p_status text) TO authenticated;
REVOKE ALL ON FUNCTION public.is_project_team_member(p_project_id uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_project_team_member(p_project_id uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.is_task_collaborator(p_task_id uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_task_collaborator(p_task_id uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.log_activity_assignee_changed() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_activity_block_created() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_activity_block_deleted() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_activity_block_rescheduled() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_activity_checklist_assignee_changed() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_activity_checklist_created() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_activity_checklist_deleted() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_activity_checklist_toggled() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_activity_comment_added() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_activity_content_changed() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_activity_hours_logged() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_activity_priority_changed() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_activity_rescheduled() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_activity_task_deleted() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_task_creation() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.log_task_status_change() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notif_digest_add_task(p_recipient uuid, p_actor uuid, p_office uuid, p_project uuid, p_task uuid, p_title text, p_at timestamp with time zone) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notif_digest_drop_task(p_actor uuid, p_task uuid, p_at timestamp with time zone) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notif_local_day(ts timestamp with time zone) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.notif_local_day(ts timestamp with time zone) TO authenticated;
GRANT EXECUTE ON FUNCTION public.notif_local_day(ts timestamp with time zone) TO anon;
REVOKE ALL ON FUNCTION public.notif_office_managers(p_office uuid, p_actor uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notif_user_eligible(p_user uuid, p_office uuid, p_actor uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notify_attention_from_activity_log() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notify_attention_from_status_history() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notify_from_activity_log() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.notify_from_status_history() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.office_plan_has(p_office_id uuid, p_feature text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.office_plan_limit(p_office_id uuid, p_limit text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.office_user_limit(p_office_id uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.plan_resolve(p_office_id uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.project_column_is_empty(p_column_id uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.project_column_is_empty(p_column_id uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.project_guest_authors(p_project_id uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.project_guest_authors(p_project_id uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.reabrir_projeto(p_project_id uuid, p_devolver boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reabrir_projeto(p_project_id uuid, p_devolver boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.recolher_projeto(p_project_id uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.recolher_projeto(p_project_id uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.record_learned_questions(p_template_id uuid, p_perguntas text[], p_briefing_id uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_learned_questions(p_template_id uuid, p_perguntas text[], p_briefing_id uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.set_completed_at() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_profile_pending() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.stamp_revision_number() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.stop_open_timers_on_done() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sync_client_names() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sync_permissions_by_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sync_project_columns() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.task_attention_recipients(p_task_id uuid, p_actor uuid, p_include_collaborators boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.task_has_time_logs(p_task_id uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.task_has_time_logs(p_task_id uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.transfer_ownership(p_new_owner uuid, p_old_owner_new_role text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.transfer_ownership(p_new_owner uuid, p_old_owner_new_role text) TO authenticated;
REVOKE ALL ON FUNCTION public.trigger_auto_clone_project() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_project_guests_updated_at() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_project_progress() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_updated_at_column() FROM PUBLIC;

-- ----------------------------------------------------------------------------
-- 5. Triggers
-- ----------------------------------------------------------------------------
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
CREATE TRIGGER handle_briefings_updated_at BEFORE UPDATE ON public.briefings FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
CREATE TRIGGER on_client_insert_sync BEFORE INSERT OR UPDATE ON public.clients FOR EACH ROW EXECUTE FUNCTION sync_client_names();
CREATE TRIGGER trg_clients_auto_office_id BEFORE INSERT ON public.clients FOR EACH ROW EXECUTE FUNCTION fn_clients_auto_office_id();
CREATE TRIGGER update_clients_updated_at BEFORE UPDATE ON public.clients FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_lancamento_anexos_auto_office_id BEFORE INSERT OR UPDATE OF lancamento_id, office_id ON public.lancamento_anexos FOR EACH ROW EXECUTE FUNCTION fn_lancamento_anexos_auto_office_id();
CREATE TRIGGER trg_lancamentos_data_pagamento BEFORE INSERT OR UPDATE OF pago, data_pagamento ON public.lancamentos FOR EACH ROW EXECUTE FUNCTION fn_lancamentos_data_pagamento();
CREATE TRIGGER trg_set_lancamento_office BEFORE INSERT ON public.lancamentos FOR EACH ROW EXECUTE FUNCTION fn_auto_set_lancamento_office();
CREATE TRIGGER handle_updated_at BEFORE UPDATE ON public.metas_financeiras FOR EACH ROW EXECUTE FUNCTION moddatetime('updated_at');
CREATE TRIGGER trigger_cleanup_old_notifications AFTER INSERT ON public.notifications FOR EACH STATEMENT EXECUTE FUNCTION cleanup_old_read_notifications();
CREATE TRIGGER trg_office_licenses_stamp BEFORE INSERT OR UPDATE ON public.office_licenses FOR EACH ROW EXECUTE FUNCTION fn_office_licenses_stamp();
CREATE TRIGGER trg_audit_profile_role AFTER UPDATE OF role ON public.profiles FOR EACH ROW EXECUTE FUNCTION audit_profile_role();
CREATE TRIGGER trg_create_team_finance AFTER INSERT OR UPDATE OF office_id, full_name ON public.profiles FOR EACH ROW EXECUTE FUNCTION fn_auto_create_team_finance_category();
CREATE TRIGGER trg_guard_profiles_update BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION guard_profiles_update();
CREATE TRIGGER trg_normalize_profile_full_name BEFORE INSERT OR UPDATE OF full_name ON public.profiles FOR EACH ROW EXECUTE FUNCTION fn_normalize_profile_full_name();
CREATE TRIGGER trg_profiles_client_role BEFORE UPDATE OF role ON public.profiles FOR EACH ROW EXECUTE FUNCTION guard_client_role();
CREATE TRIGGER trg_profiles_contact_fields BEFORE INSERT OR UPDATE OF phone, data_nascimento ON public.profiles FOR EACH ROW EXECUTE FUNCTION guard_profiles_contact_fields();
CREATE TRIGGER trg_profiles_last_owner BEFORE DELETE OR UPDATE OF role, is_active ON public.profiles FOR EACH ROW EXECUTE FUNCTION guard_last_owner();
CREATE TRIGGER trg_profiles_lower_email BEFORE INSERT OR UPDATE OF email ON public.profiles FOR EACH ROW EXECUTE FUNCTION fn_profiles_lower_email();
CREATE TRIGGER trg_profiles_set_pending BEFORE INSERT OR UPDATE OF id, is_pending ON public.profiles FOR EACH ROW EXECUTE FUNCTION set_profile_pending();
CREATE TRIGGER trg_profiles_single_owner BEFORE INSERT OR UPDATE OF role, is_active, office_id ON public.profiles FOR EACH ROW EXECUTE FUNCTION guard_single_owner();
CREATE TRIGGER trg_profiles_user_limit BEFORE INSERT OR UPDATE OF is_active, role, office_id ON public.profiles FOR EACH ROW EXECUTE FUNCTION fn_guard_office_user_limit();
CREATE TRIGGER trg_project_columns_block_delete_with_tasks BEFORE DELETE ON public.project_columns FOR EACH ROW EXECUTE FUNCTION fn_project_columns_block_delete_with_tasks();
CREATE TRIGGER trg_project_columns_general BEFORE INSERT OR UPDATE OF is_general ON public.project_columns FOR EACH ROW EXECUTE FUNCTION fn_project_columns_general();
CREATE TRIGGER trg_project_columns_general_no_delete BEFORE DELETE ON public.project_columns FOR EACH ROW EXECUTE FUNCTION fn_project_columns_general_guard_delete();
CREATE TRIGGER trg_project_columns_guard_creator BEFORE UPDATE OF user_id ON public.project_columns FOR EACH ROW EXECUTE FUNCTION fn_guard_creator_unchanged();
CREATE TRIGGER trg_guard_guest_stage_update BEFORE UPDATE ON public.project_construction_stages FOR EACH ROW EXECUTE FUNCTION guard_guest_stage_update();
CREATE TRIGGER trg_project_guests_plan BEFORE INSERT OR UPDATE OF status, access_level, project_id ON public.project_guests FOR EACH ROW EXECUTE FUNCTION fn_guard_project_guest_plan();
CREATE TRIGGER trg_project_guests_updated_at BEFORE UPDATE ON public.project_guests FOR EACH ROW EXECUTE FUNCTION update_project_guests_updated_at();
CREATE TRIGGER trg_project_proposals_auto_office_id BEFORE INSERT OR UPDATE OF project_id, office_id ON public.project_proposals FOR EACH ROW EXECUTE FUNCTION fn_project_proposals_auto_office_id();
CREATE TRIGGER trg_project_proposals_close_guard BEFORE INSERT OR UPDATE OF closed_at, closed_by ON public.project_proposals FOR EACH ROW EXECUTE FUNCTION fn_project_proposals_close_guard();
CREATE TRIGGER trg_project_proposals_on_close AFTER UPDATE OF closed_at ON public.project_proposals FOR EACH ROW EXECUTE FUNCTION fn_project_proposals_on_close();
CREATE TRIGGER log_task_insert AFTER INSERT ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION log_task_creation();
CREATE TRIGGER trg_project_tasks_guard_creator BEFORE UPDATE OF user_id ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION fn_guard_creator_unchanged();
CREATE TRIGGER trg_task_recurrence_handoff_del BEFORE DELETE ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION fn_task_recurrence_handoff();
CREATE TRIGGER trg_task_recurrence_handoff_upd BEFORE UPDATE OF recurrence_id ON public.project_tasks FOR EACH ROW WHEN ((old.recurrence_id IS DISTINCT FROM new.recurrence_id)) EXECUTE FUNCTION fn_task_recurrence_handoff();
CREATE TRIGGER trigger_clear_blocked_reason BEFORE UPDATE OF status, task_status ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION clear_blocked_reason();
CREATE TRIGGER trigger_enforce_standby_assignee BEFORE INSERT OR UPDATE ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION enforce_standby_assignee_rule();
CREATE TRIGGER trigger_increment_revision_count BEFORE UPDATE OF status, task_status ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION increment_revision_count();
CREATE TRIGGER trigger_log_assignee_changed AFTER UPDATE OF assignee_id ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION log_activity_assignee_changed();
CREATE TRIGGER trigger_log_content_changed AFTER UPDATE OF content, description ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION log_activity_content_changed();
CREATE TRIGGER trigger_log_priority_changed AFTER UPDATE OF priority ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION log_activity_priority_changed();
CREATE TRIGGER trigger_log_rescheduled AFTER UPDATE OF due_date, deadline_date, start_date ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION log_activity_rescheduled();
CREATE TRIGGER trigger_log_task_deleted BEFORE DELETE ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION log_activity_task_deleted();
CREATE TRIGGER trigger_log_task_status_change AFTER UPDATE OF status, task_status ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION log_task_status_change();
CREATE TRIGGER trigger_set_completed_at BEFORE UPDATE ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION set_completed_at();
CREATE TRIGGER trigger_stop_timers_on_done AFTER UPDATE OF status, task_status, completed ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION stop_open_timers_on_done();
CREATE TRIGGER trigger_update_project_progress AFTER INSERT OR DELETE OR UPDATE ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION update_project_progress();
CREATE TRIGGER trg_project_team_members_guard BEFORE INSERT OR UPDATE OF project_id, user_id ON public.project_team_members FOR EACH ROW EXECUTE FUNCTION fn_project_team_members_guard();
CREATE TRIGGER on_project_insert_sync BEFORE INSERT OR UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION sync_project_columns();
CREATE TRIGGER trg_auto_clone_on_insert AFTER INSERT ON public.projects FOR EACH ROW EXECUTE FUNCTION trigger_auto_clone_project();
CREATE TRIGGER trg_projects_create_general AFTER INSERT ON public.projects FOR EACH ROW EXECUTE FUNCTION fn_projects_create_general();
CREATE TRIGGER trg_projects_lost_at BEFORE INSERT OR UPDATE OF lost, lost_at ON public.projects FOR EACH ROW EXECUTE FUNCTION fn_projects_lost_at();
CREATE TRIGGER update_projects_updated_at BEFORE UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER a_guard_activity_log_insert BEFORE INSERT ON public.task_activity_log FOR EACH ROW EXECUTE FUNCTION guard_activity_log_insert();
CREATE TRIGGER trg_notify_attention_activity AFTER INSERT ON public.task_activity_log FOR EACH ROW EXECUTE FUNCTION notify_attention_from_activity_log();
CREATE TRIGGER trigger_notify_from_activity_log AFTER INSERT ON public.task_activity_log FOR EACH ROW EXECUTE FUNCTION notify_from_activity_log();
ALTER TABLE public.task_activity_log DISABLE TRIGGER trigger_notify_from_activity_log;
CREATE TRIGGER trigger_log_checklist_assignee_changed AFTER UPDATE OF assignee_id ON public.task_checklists FOR EACH ROW EXECUTE FUNCTION log_activity_checklist_assignee_changed();
CREATE TRIGGER trigger_log_checklist_created AFTER INSERT ON public.task_checklists FOR EACH ROW EXECUTE FUNCTION log_activity_checklist_created();
CREATE TRIGGER trigger_log_checklist_deleted AFTER DELETE ON public.task_checklists FOR EACH ROW EXECUTE FUNCTION log_activity_checklist_deleted();
CREATE TRIGGER trigger_log_checklist_toggled AFTER UPDATE OF completed ON public.task_checklists FOR EACH ROW WHEN ((old.completed IS DISTINCT FROM new.completed)) EXECUTE FUNCTION log_activity_checklist_toggled();
CREATE TRIGGER trigger_log_comment_added AFTER INSERT ON public.task_comments FOR EACH ROW EXECUTE FUNCTION log_activity_comment_added();
CREATE TRIGGER trg_notify_attention_status AFTER INSERT ON public.task_status_history FOR EACH ROW EXECUTE FUNCTION notify_attention_from_status_history();
CREATE TRIGGER trigger_notify_from_status_history AFTER INSERT ON public.task_status_history FOR EACH ROW EXECUTE FUNCTION notify_from_status_history();
ALTER TABLE public.task_status_history DISABLE TRIGGER trigger_notify_from_status_history;
CREATE TRIGGER trigger_log_block_created AFTER INSERT ON public.task_time_blocks FOR EACH ROW EXECUTE FUNCTION log_activity_block_created();
CREATE TRIGGER trigger_log_block_deleted AFTER DELETE ON public.task_time_blocks FOR EACH ROW EXECUTE FUNCTION log_activity_block_deleted();
CREATE TRIGGER trigger_log_block_rescheduled AFTER UPDATE OF start_time, end_time ON public.task_time_blocks FOR EACH ROW EXECUTE FUNCTION log_activity_block_rescheduled();
CREATE TRIGGER trigger_guard_time_log_update BEFORE UPDATE ON public.task_time_logs FOR EACH ROW EXECUTE FUNCTION guard_time_log_update();
CREATE TRIGGER trigger_log_hours_manual AFTER INSERT ON public.task_time_logs FOR EACH ROW WHEN ((new.is_manual = true)) EXECUTE FUNCTION log_activity_hours_logged();
CREATE TRIGGER trigger_log_hours_timer_stopped AFTER UPDATE OF end_time ON public.task_time_logs FOR EACH ROW WHEN (((old.end_time IS NULL) AND (new.end_time IS NOT NULL) AND (new.is_manual = false))) EXECUTE FUNCTION log_activity_hours_logged();
CREATE TRIGGER trigger_stamp_revision_number BEFORE INSERT ON public.task_time_logs FOR EACH ROW EXECUTE FUNCTION stamp_revision_number();
CREATE TRIGGER trg_prevent_supplier_category_children BEFORE INSERT ON public.transaction_categories FOR EACH ROW EXECUTE FUNCTION fn_prevent_supplier_category_children();
CREATE TRIGGER trg_protect_team_categories BEFORE DELETE OR UPDATE ON public.transaction_categories FOR EACH ROW EXECUTE FUNCTION fn_protect_team_categories();
CREATE TRIGGER trg_guard_work_shifts BEFORE INSERT OR UPDATE ON public.work_shifts FOR EACH ROW EXECUTE FUNCTION guard_work_shifts();

-- ----------------------------------------------------------------------------
-- 6. Privilegios de tabela
-- Origem: has_table_privilege(select / insert,update,delete) por papel. O padrao do Supabase concede tudo
-- a anon e authenticated; as tabelas abaixo tiveram privilegios revogados.
-- ----------------------------------------------------------------------------
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
REVOKE ALL ON public.license_events FROM anon;
REVOKE ALL ON public.license_events FROM authenticated;
REVOKE ALL ON public.office_licenses FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.office_licenses FROM authenticated;
REVOKE ALL ON public.plan_features FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.plan_features FROM authenticated;
REVOKE ALL ON public.plan_limits FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.plan_limits FROM authenticated;
REVOKE ALL ON public.plan_settings FROM anon;
REVOKE ALL ON public.plan_settings FROM authenticated;
REVOKE ALL ON public.project_recolhimentos FROM anon;
REVOKE ALL ON public.project_team_members FROM anon;

