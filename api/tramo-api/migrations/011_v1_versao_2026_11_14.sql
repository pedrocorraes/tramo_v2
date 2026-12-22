-- 011_v1_versao_2026_11_14: o banco do v1 na versao de 14/11/2026 (os Blocos 1 a 35 e 38 a 53 do Pedro).
--
-- O que e: tudo o que o Pedro aplicou no Supabase de 06/11 a 14/11/2026 (docs/plano_aplicacao_sql_2026-11-06.md do
-- tramo_v1, secoes 6 a 67): 12 tabelas novas (Cotacoes, Meu Kanban, atas dos setores, valor/hora por periodo, chave do
-- Titular, margem dos modelos por escritorio), colunas novas, 58 funcoes novas, 30 alteradas, os gatilhos de guarda
-- (somente leitura, plano, horas, exclusoes), as policies novas e as FKs que deixam de apagar em cascata.
--
-- Como foi feito: GERADO pela comparacao do catalogo de dois bancos (o v2 com 001..010 e o v1 montado pelo
-- tramo_migracao_script_273.sql, que tem a estrutura ate o Bloco 53), nao copiado das caixas do Pedro: as caixas
-- conferem impressoes md5 do Supabase e param com PARE. A prova: aplicar esta migration no v2 e comparar de novo da
-- zero diferenca.
--
-- O que fica de fora, de proposito:
--   * as policies de storage.objects (Blocos 6, 10, 18, 21 e 43): no v2 quem decide sobre os arquivos e a API;
--   * o Bloco 36 (colunas privadas de profiles e clients): decisao do Ralph de 15/11/2026, fica na API;
--   * o Bloco 37 (propostas so da gestao): o Pedro aplica na noite da troca;
--   * os dados: o roteiro de obra do sistema, os modelos do sistema novos e as linhas project_quotes de plan_features
--     vem na carga (migrate-data) ou no seed/v1-system-content.sql; a limpeza do Traco Vivo (Bloco 50) vem na carga;
--   * handle_new_user e seed_default_categories ficam como o v2 os deixou (009 e 010). Com o gatilho do Bloco 35 em
--     offices, o escritorio novo ja nasce com as categorias do Pedro e a seed_default_categories sai sem fazer nada.
--
-- Muda regra de negocio (decisao do Ralph, 15/11/2026):
--   * excluir cliente com projeto e recusado (Bloco 4); os lancamentos e as programacoes ficam, com cliente_avulso;
--   * programacao com lancamento pago nao se apaga (Bloco 5); a API passa a encerrar a programacao;
--   * sai a 005 em projects (policies e gatilho a_guard_projects_update): vale o Bloco 8, que deixa o Coordenador
--     editar as informacoes do projeto.
--
-- Desfaz: 011_v1_versao_2026_11_14.down.sql (gerado do mesmo jeito, no sentido contrario; as tabelas novas e o que
-- foi gravado nelas se perdem).

SET LOCAL check_function_bodies = off;

-- ---- conferencias: dado que impediria as regras novas. Nada e corrigido aqui; a migration para com a lista.
DO $pre$
DECLARE
  v text;
BEGIN
  SELECT string_agg(id::text, ', ') INTO v FROM public.profiles WHERE role = 'client';
  IF v IS NOT NULL THEN
    RAISE EXCEPTION '011: perfis com o papel client, que deixa de existir (Bloco 1): %', v;
  END IF;

  SELECT string_agg(office_id::text || ' / ' || lower(btrim(title)), '; ') INTO v FROM (
    SELECT office_id, lower(btrim(title)) AS title FROM public.projects WHERE archived IS NOT TRUE
     GROUP BY 1, 2 HAVING count(*) > 1) d;
  IF v IS NOT NULL THEN
    RAISE EXCEPTION '011: projetos nao arquivados com o mesmo nome no escritorio (Bloco 22): %', v;
  END IF;

  SELECT string_agg(project_id::text, ', ') INTO v FROM (
    SELECT project_id FROM public.briefings WHERE project_id IS NOT NULL GROUP BY 1 HAVING count(*) > 1) d;
  IF v IS NOT NULL THEN
    RAISE EXCEPTION '011: projetos com mais de um briefing (Bloco 24): %', v;
  END IF;

  SELECT string_agg(DISTINCT n.actor_id::text, ', ') INTO v FROM public.notifications n
   WHERE n.actor_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = n.actor_id);
  IF v IS NOT NULL THEN
    RAISE EXCEPTION '011: avisos com autor que nao existe em profiles (Bloco 40): %', v;
  END IF;

  SELECT string_agg(c.id::text, ', ') INTO v FROM public.task_checklists c JOIN public.project_tasks t ON t.id = c.task_id
   WHERE c.office_id IS NOT NULL AND t.office_id IS NOT NULL AND c.office_id <> t.office_id;
  IF v IS NOT NULL THEN
    RAISE EXCEPTION '011: itens de checklist com escritorio diferente do da tarefa (Bloco 23): %', v;
  END IF;
END
$pre$;

-- ---- policies que saem ou mudam (29)
DROP POLICY "Office View Clients" ON public.clients;
DROP POLICY "Office members can manage construction template stages" ON public.construction_template_stages;
DROP POLICY "Office members can view construction template stages" ON public.construction_template_stages;
DROP POLICY "Office members can create construction templates" ON public.construction_templates;
DROP POLICY "Office members can delete own construction templates" ON public.construction_templates;
DROP POLICY "Office members can update own construction templates" ON public.construction_templates;
DROP POLICY "Office members can view own construction templates" ON public.construction_templates;
DROP POLICY "Guests can view project receipts" ON public.lancamentos;
DROP POLICY "Strict Finance Lancamentos" ON public.lancamentos;
DROP POLICY "Member Vê Projetos" ON public.projects;
DROP POLICY "Office View Projects" ON public.projects;
DROP POLICY "projects_delete_management" ON public.projects;
DROP POLICY "projects_insert_management" ON public.projects;
DROP POLICY "projects_update_office" ON public.projects;
DROP POLICY "Management manage suppliers" ON public.suppliers;
DROP POLICY "office_sectors_policy" ON public.office_sectors;
DROP POLICY "office_template_order_policy" ON public.office_template_order;
DROP POLICY "Users can view their own office" ON public.offices;
DROP POLICY "Strict Finance Orcamentos" ON public.orcamentos;
DROP POLICY "Team members can manage project guests" ON public.project_guests;
DROP POLICY "Isolamento_Templates" ON public.project_templates;
DROP POLICY "Prevent delete of system templates" ON public.project_templates;
DROP POLICY "Users can add followers in their office" ON public.task_followers;
DROP POLICY "Users can remove followers in their office" ON public.task_followers;
DROP POLICY "Users can view followers in their office" ON public.task_followers;
DROP POLICY "task_recurrences_office_policy" ON public.task_recurrences;
DROP POLICY "task_time_logs_insert" ON public.task_time_logs;
DROP POLICY "Gerenciar time_logs do escritório" ON public.time_logs;
DROP POLICY "Ver time_logs do escritório" ON public.time_logs;

-- ---- gatilhos que saem ou mudam (3)
DROP TRIGGER trigger_set_completed_at ON public.project_tasks;
DROP TRIGGER a_guard_projects_update ON public.projects;
DROP TRIGGER trg_prevent_supplier_category_children ON public.transaction_categories;

-- ---- chaves estrangeiras que saem ou mudam (13)
ALTER TABLE public.construction_templates DROP CONSTRAINT construction_templates_user_id_fkey;
ALTER TABLE public.lancamentos DROP CONSTRAINT fk_lancamentos_categoria;
ALTER TABLE public.lancamentos DROP CONSTRAINT fk_lancamentos_cliente;
ALTER TABLE public.lancamentos DROP CONSTRAINT lancamentos_orcamento_origem_id_fkey;
ALTER TABLE public.orcamentos DROP CONSTRAINT fk_orcamentos_categoria;
ALTER TABLE public.orcamentos DROP CONSTRAINT fk_orcamentos_cliente;
ALTER TABLE public.project_construction_notes DROP CONSTRAINT project_construction_notes_user_id_fkey;
ALTER TABLE public.projects DROP CONSTRAINT fk_projects_category;
ALTER TABLE public.projects DROP CONSTRAINT projects_client_id_fkey;
ALTER TABLE public.task_activity_log DROP CONSTRAINT task_activity_log_actor_id_fkey;
ALTER TABLE public.task_checklists DROP CONSTRAINT task_checklists_user_id_fkey;
ALTER TABLE public.task_comments DROP CONSTRAINT task_comments_user_id_fkey;
ALTER TABLE public.task_time_logs DROP CONSTRAINT task_time_logs_task_id_fkey;

-- ---- chaves e checks que saem ou mudam (1)
ALTER TABLE public.profiles DROP CONSTRAINT profiles_role_check;

-- ---- funcoes que saem (1)
DROP FUNCTION public.guard_projects_update();

-- ---- tabelas novas (12)
CREATE TABLE public.office_admin_keys (
  admin_id uuid NOT NULL,
  office_id uuid NOT NULL,
  ligada boolean DEFAULT false NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_by uuid
);
CREATE TABLE public.office_quote_sectors (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  office_id uuid NOT NULL,
  name text NOT NULL,
  position integer DEFAULT 0 NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  created_by uuid DEFAULT auth.uid()
);
CREATE TABLE public.office_sector_meetings (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  sector_id uuid NOT NULL,
  office_id uuid NOT NULL,
  title text NOT NULL,
  date timestamp with time zone DEFAULT now() NOT NULL,
  content text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.office_template_margins (
  office_id uuid NOT NULL,
  template_id uuid NOT NULL,
  expected_margin numeric(5,2),
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_by uuid
);
CREATE TABLE public.personal_board_cards (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid DEFAULT auth.uid() NOT NULL,
  office_id uuid NOT NULL,
  column_id uuid NOT NULL,
  title text NOT NULL,
  note text DEFAULT ''::text NOT NULL,
  due_date date,
  color text,
  position integer DEFAULT 0 NOT NULL,
  done_at timestamp with time zone,
  checklist jsonb DEFAULT '[]'::jsonb NOT NULL,
  series_id uuid,
  occurrence integer,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  start_time time without time zone,
  end_time time without time zone
);
CREATE TABLE public.personal_board_columns (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid DEFAULT auth.uid() NOT NULL,
  office_id uuid NOT NULL,
  title text NOT NULL,
  position integer DEFAULT 0 NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.personal_board_series (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid DEFAULT auth.uid() NOT NULL,
  office_id uuid NOT NULL,
  frequency text NOT NULL,
  end_type text DEFAULT 'never'::text NOT NULL,
  end_date date,
  end_count integer,
  anchor_day smallint NOT NULL,
  created_count integer DEFAULT 1 NOT NULL,
  active boolean DEFAULT true NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.profile_hourly_rates (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  office_id uuid NOT NULL,
  profile_id uuid NOT NULL,
  valor_hora numeric(10,2) NOT NULL,
  vale_a_partir_de date NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  created_by uuid,
  updated_by uuid
);
CREATE TABLE public.project_quote_hidden_sectors (
  project_id uuid NOT NULL,
  sector_id uuid NOT NULL,
  office_id uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  created_by uuid DEFAULT auth.uid()
);
CREATE TABLE public.project_quote_items (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  quote_id uuid NOT NULL,
  project_id uuid NOT NULL,
  sector_id uuid NOT NULL,
  office_id uuid NOT NULL,
  description text NOT NULL,
  descricao_chave text NOT NULL,
  quantity numeric(12,3),
  unit text,
  unit_price numeric(14,2),
  total numeric(14,2),
  position integer DEFAULT 0 NOT NULL,
  closed_at timestamp with time zone,
  closed_by uuid
);
CREATE TABLE public.project_quote_partial_closings (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  quote_id uuid NOT NULL,
  office_id uuid NOT NULL,
  description text NOT NULL,
  amount numeric(14,2) NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  created_by uuid DEFAULT auth.uid()
);
CREATE TABLE public.project_quotes (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  project_id uuid NOT NULL,
  sector_id uuid NOT NULL,
  office_id uuid NOT NULL,
  supplier_id uuid NOT NULL,
  supplier_name text NOT NULL,
  amount numeric(14,2),
  requested_on date,
  received_on date,
  prazo_entrega text,
  condicao_pagamento text,
  frete text,
  notes text,
  file_path text,
  file_name text,
  file_kind text,
  file_size bigint,
  closed_at timestamp with time zone,
  closed_by uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  created_by uuid DEFAULT auth.uid()
);

-- ---- colunas novas ou alteradas (17)
ALTER TABLE public.construction_template_stages ADD COLUMN concluido_quando text;
ALTER TABLE public.construction_template_stages ADD COLUMN vale_para text;
ALTER TABLE public.construction_templates ALTER COLUMN office_id DROP NOT NULL;
ALTER TABLE public.construction_templates ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.construction_templates ADD COLUMN is_system boolean DEFAULT false NOT NULL;
ALTER TABLE public.construction_templates ADD COLUMN is_default boolean DEFAULT false NOT NULL;
ALTER TABLE public.construction_templates ADD COLUMN source_template_id uuid;
ALTER TABLE public.lancamentos ADD COLUMN entra_saude_projeto boolean DEFAULT true NOT NULL;
ALTER TABLE public.orcamentos ADD COLUMN cliente_avulso text;
ALTER TABLE public.orcamentos ADD COLUMN projeto_avulso text;
ALTER TABLE public.orcamentos ADD COLUMN entra_saude_projeto boolean DEFAULT true NOT NULL;
ALTER TABLE public.suppliers ADD COLUMN quote_sector_ids uuid[];
ALTER TABLE public.task_checklists ADD COLUMN created_by uuid DEFAULT auth.uid();
ALTER TABLE public.task_comments ADD COLUMN author_name text;
ALTER TABLE public.task_time_logs ADD COLUMN setor_id uuid;
ALTER TABLE public.task_time_logs ADD COLUMN tarefa_nome text;
ALTER TABLE public.transaction_categories ADD COLUMN supplier_id uuid;

-- ---- dados (antes dos gatilhos novos, para nao disparar as guardas nem o historico)
-- Bloco 23: os itens de checklist sem escritorio recebem o da tarefa
UPDATE public.task_checklists c SET office_id = t.office_id
  FROM public.project_tasks t
 WHERE t.id = c.task_id AND c.office_id IS NULL AND t.office_id IS NOT NULL;
-- Bloco 40: o comentario guarda o nome do autor
UPDATE public.task_comments c SET author_name = p.full_name
  FROM public.profiles p WHERE p.id = c.user_id AND c.author_name IS NULL;
-- Bloco 43: a lista de partida dos setores das Cotacoes nos escritorios que ja existem (o escritorio novo a recebe
-- pelo gatilho trg_offices_seed_quote_sectors)
INSERT INTO public.office_quote_sectors (office_id, name, position)
SELECT o.id, t.nome, t.ordem - 1
  FROM public.offices o
  CROSS JOIN unnest(ARRAY['Iluminação', 'Marmoraria', 'Marcenaria/Modulado', 'Cortina/Papel', 'Vidraçaria', 'Móvel/Adorno']) WITH ORDINALITY AS t(nome, ordem);

-- ---- funcoes novas ou alteradas (88)
CREATE OR REPLACE FUNCTION public.caller_has_admin_key()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    SELECT EXISTS (
      SELECT 1 FROM public.office_admin_keys k JOIN public.profiles p ON p.id = k.admin_id
       WHERE k.admin_id = auth.uid() AND k.ligada AND k.office_id = p.office_id
         AND p.role = 'admin' AND p.is_active IS NOT FALSE);
  $function$;
CREATE OR REPLACE FUNCTION public.caller_role()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    -- Item 305, Bloco 9 (V1-28): pessoa arquivada fica sem papel
    SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active IS NOT FALSE;
  $function$;
CREATE OR REPLACE FUNCTION public.caller_can_manage_role(target_role text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- Item 305, Bloco 33 (V1-31): o Sócio-administrador com a chave ligada pelo Sócio Titular (office_admin_keys) gerencia
  -- também os outros Sócios-administradores e a si mesmo. O Titular continua só do Titular.
  SELECT CASE public.caller_role()
    WHEN 'owner'   THEN true
    WHEN 'admin'   THEN COALESCE(target_role, 'member') IN ('manager', 'team', 'member')
                        OR (COALESCE(target_role, 'member') = 'admin' AND public.caller_has_admin_key())
    WHEN 'manager' THEN COALESCE(target_role, 'member') IN ('team', 'member')
    ELSE false
  END
$function$;
CREATE OR REPLACE FUNCTION public.can_edit_task(p_task_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    -- Item 306, Bloco 21: o colaborador da tarefa (task_collaborators) conta como o responsável
    SELECT EXISTS (
      SELECT 1 FROM public.project_tasks t
      WHERE t.id = p_task_id
        AND t.office_id = public.get_my_office_id()
        AND (public.has_role(ARRAY['owner', 'admin', 'manager'])
             OR t.assignee_id = auth.uid()
             OR public.is_task_collaborator(t.id)
             OR public.is_project_team_member(t.project_id)));
  $function$;
-- protegido do FireDAC (chaves, exclamacao ou e-comercial; recomposto por chr()): CREATE OR REPLACE FUNCTION public.create_project_complete(p_title text, p_client_id uuid, p_category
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
      RAISE EXCEPTION 'Você não pode criar projetos.' USING ERRCODE = '42501';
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

      -- Item 305, Bloco 52 (decisão do Pedro, 14/11/2026): a tarefa nasce também com a descrição e a estimativa do modelo
      FOR v_template_task IN
        SELECT id, template_column_id, content, order_index, description, estimated_hours
        FROM project_template_tasks
        WHERE template_column_id IN (SELECT id FROM project_columns WHERE template_id = p_template_id)
        ORDER BY template_column_id, order_index ASC
      LOOP
        v_new_column_id := (v_column_id_map->>v_template_task.template_column_id::TEXT)::UUID;

        INSERT INTO project_tasks (
          project_id, column_id, content, order_index, user_id, priority, status, office_id, description, estimated_hours
        ) VALUES (
          v_project_id, v_new_column_id, v_template_task.content,
          v_template_task.order_index, p_user_id, 'low', 'standby', p_office_id,
          v_template_task.description, v_template_task.estimated_hours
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
        RAISE EXCEPTION '%', SQLERRM;
    END;
  END;
  $function$
$src$, '@@LB@@', chr(123)), '@@RB@@', chr(125)), '@@EX@@', chr(33)), '@@AM@@', chr(38)); END $mig$;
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
      RAISE EXCEPTION 'Entre na sua conta para aceitar o convite.';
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
CREATE OR REPLACE FUNCTION public.client_birthdays(p_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS TABLE(id uuid, birth_day integer, birth_month integer, data_nascimento date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    SELECT c.id, extract(day FROM c.data_nascimento)::integer, extract(month FROM c.data_nascimento)::integer,
           CASE WHEN public.has_role(ARRAY['owner', 'admin', 'manager']) THEN c.data_nascimento END
      FROM public.clients c
     WHERE c.office_id = public.get_my_office_id()
       AND c.data_nascimento IS NOT NULL
       AND (p_ids IS NULL OR c.id = ANY (p_ids))
       AND (public.has_role(ARRAY['member']) IS NOT TRUE
            OR EXISTS (SELECT 1 FROM public.projects p
                        WHERE p.client_id = c.id AND p.status IS DISTINCT FROM 'Proposta'   -- a proposta é só da gestão (V1-12)
                          AND public.member_can_read_project(p.id)));
  $function$;
-- protegido do FireDAC (chaves, exclamacao ou e-comercial; recomposto por chr()): CREATE OR REPLACE FUNCTION public.delete_briefing_item(p_item_id uuid)
DO $mig$ BEGIN EXECUTE replace(replace(replace(replace($src$CREATE OR REPLACE FUNCTION public.delete_briefing_item(p_item_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    DECLARE
      v_projeto uuid;
    BEGIN
      SELECT i.project_id INTO v_projeto
        FROM public.project_items i
        JOIN public.projects p ON p.id = i.project_id
       WHERE i.id = p_item_id AND p.office_id = public.get_my_office_id();
      IF v_projeto IS NULL THEN
        RAISE EXCEPTION 'Este item não existe mais neste escritório.' USING ERRCODE = 'P0001', HINT = 'nao_encontrado';
      END IF;
      IF public.has_role(ARRAY['owner', 'admin', 'manager', 'team']) IS NOT TRUE THEN
        RAISE EXCEPTION 'Você não pode apagar este item.'
          USING ERRCODE = '42501', HINT = 'sem_permissao';
      END IF;
      IF NOT EXISTS (
           SELECT 1
             FROM public.briefings b,
                  LATERAL jsonb_each(CASE WHEN jsonb_typeof(b.data -> 'itensProjeto') = 'object' THEN b.data -> 'itensProjeto' ELSE '@@LB@@@@RB@@'::jsonb END) e,
                  LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(e.value -> 'itens') = 'array' THEN e.value -> 'itens' ELSE '[]'::jsonb END) x
            WHERE b.project_id = v_projeto
              AND x ->> 'itemId' = p_item_id::text) THEN
        RAISE EXCEPTION 'Este item não é do briefing: só a gestão o apaga, pelo card.'
          USING ERRCODE = 'P0001', HINT = 'fora_do_briefing';
      END IF;
      DELETE FROM public.project_items WHERE id = p_item_id;
    END
    $function$
$src$, '@@LB@@', chr(123)), '@@RB@@', chr(125)), '@@EX@@', chr(33)), '@@AM@@', chr(38)); END $mig$;
CREATE OR REPLACE FUNCTION public.duplicate_construction_template(p_template_id uuid, p_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_office uuid := public.get_my_office_id();
    v_new    uuid;
  BEGIN
    -- Item 305, Bloco 53 (decisões do Pedro, 14/11/2026): duplicar um roteiro do escritório (também a cópia padrão), com as
    -- etapas, o "Concluído quando" e o "Vale para". A cópia nasce comum (pode ser excluída). Roda como quem chama: as regras
    -- da tabela, o plano e o somente leitura valem.
    IF v_office IS NULL OR NOT coalesce(public.has_role(ARRAY['owner', 'admin', 'manager']), false) THEN
      RAISE EXCEPTION 'Você não pode duplicar roteiros.' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.construction_templates WHERE id = p_template_id AND office_id = v_office) THEN
      RAISE EXCEPTION 'Roteiro não encontrado.' USING ERRCODE = '42501';
    END IF;
    IF btrim(coalesce(p_name, '')) = '' THEN
      RAISE EXCEPTION 'O roteiro precisa de um nome.';
    END IF;
    INSERT INTO public.construction_templates (name, description, office_id, user_id)
    SELECT btrim(p_name), t.description, v_office, auth.uid()
      FROM public.construction_templates t WHERE t.id = p_template_id
    RETURNING id INTO v_new;
    INSERT INTO public.construction_template_stages (construction_template_id, name, order_index, concluido_quando, vale_para)
    SELECT v_new, s.name, s.order_index, s.concluido_quando, s.vale_para
      FROM public.construction_template_stages s WHERE s.construction_template_id = p_template_id
     ORDER BY s.order_index, s.id;
    RETURN v_new;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.duplicate_project_template(p_template_id uuid, p_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_office   uuid := public.get_my_office_id();
    v_new      uuid;
    v_col      record;
    v_new_col  uuid;
    v_task     record;
    v_new_task uuid;
  BEGIN
    IF v_office IS NULL OR NOT coalesce(public.has_role(ARRAY['owner', 'admin', 'manager']), false) THEN
      RAISE EXCEPTION 'Você não pode duplicar modelos.' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.project_templates t
                    WHERE t.id = p_template_id AND (t.is_system IS TRUE OR t.office_id = v_office)) THEN
      RAISE EXCEPTION 'Modelo não encontrado.' USING ERRCODE = '42501';
    END IF;
    IF btrim(coalesce(p_name, '')) = '' THEN
      RAISE EXCEPTION 'O modelo precisa de um nome.';
    END IF;

    INSERT INTO public.project_templates (name, description, expected_margin, user_id, office_id, is_system)
    SELECT btrim(p_name), t.description, t.expected_margin, auth.uid(), v_office, false
      FROM public.project_templates t WHERE t.id = p_template_id
    RETURNING id INTO v_new;

    FOR v_col IN SELECT c.id, c.title, c.order_index FROM public.project_columns c
                  WHERE c.template_id = p_template_id ORDER BY c.order_index, c.id LOOP
      INSERT INTO public.project_columns (template_id, title, order_index, user_id, office_id)
      VALUES (v_new, v_col.title, v_col.order_index, auth.uid(), v_office)
      RETURNING id INTO v_new_col;
      FOR v_task IN SELECT k.id, k.content, k.order_index, k.description, k.estimated_hours
                      FROM public.project_template_tasks k
                     WHERE k.template_column_id = v_col.id ORDER BY k.order_index, k.id LOOP
        INSERT INTO public.project_template_tasks (template_column_id, content, order_index, description, estimated_hours)
        VALUES (v_new_col, v_task.content, v_task.order_index, v_task.description, v_task.estimated_hours)
        RETURNING id INTO v_new_task;
        INSERT INTO public.project_template_task_checklists (template_task_id, content, order_index)
        SELECT v_new_task, i.content, i.order_index
          FROM public.project_template_task_checklists i
         WHERE i.template_task_id = v_task.id ORDER BY i.order_index, i.id;
      END LOOP;
    END LOOP;
    RETURN v_new;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.ensure_office_construction_template()
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_office uuid := public.get_my_office_id();
    v_id     uuid;
  BEGIN
    -- Item 305, Bloco 53 (decisões do Pedro, 14/11/2026): a cópia do roteiro de obra do sistema para o escritório, feita na
    -- primeira vez que a gestão abre a página dos roteiros. Só com os roteiros no plano (Pro e Premium: o Basic não recebe a
    -- cópia até passar ao Pro); o escritório em somente leitura não recebe. Devolve o id da cópia padrão (a que já existe ou
    -- a nova) ou nulo (nada a fazer). O roteiro do sistema não muda (fica para um "voltar ao padrão").
    IF auth.uid() IS NULL OR v_office IS NULL OR NOT coalesce(public.has_role(ARRAY['owner', 'admin', 'manager']), false) THEN
      RETURN NULL;
    END IF;
    SELECT id INTO v_id FROM public.construction_templates WHERE office_id = v_office AND is_default;
    IF v_id IS NOT NULL THEN
      RETURN v_id;
    END IF;
    IF NOT public.office_plan_has(v_office, 'construction_templates')
       OR coalesce(public.plan_resolve(v_office) ->> 'effective_status', '') = 'read_only'
       OR NOT EXISTS (SELECT 1 FROM public.construction_templates WHERE id = '7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53' AND is_system) THEN
      RETURN NULL;
    END IF;
    -- duas abas abrindo juntas: uma copia, a outra espera e devolve a mesma
    PERFORM pg_advisory_xact_lock(hashtext('tramo.roteiro_padrao.' || v_office::text));
    SELECT id INTO v_id FROM public.construction_templates WHERE office_id = v_office AND is_default;
    IF v_id IS NOT NULL THEN
      RETURN v_id;
    END IF;
    PERFORM set_config('tramo.roteiro_padrao', 'copiando', true);
    INSERT INTO public.construction_templates (name, description, office_id, user_id, is_default, source_template_id)
    SELECT t.name, t.description, v_office, auth.uid(), true, t.id
      FROM public.construction_templates t WHERE t.id = '7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53'
    RETURNING id INTO v_id;
    INSERT INTO public.construction_template_stages (construction_template_id, name, order_index, concluido_quando, vale_para)
    SELECT v_id, s.name, s.order_index, s.concluido_quando, s.vale_para
      FROM public.construction_template_stages s WHERE s.construction_template_id = '7d3f8a52-53b0-4c2e-9f61-5e0b2a7c9d53'
     ORDER BY s.order_index, s.id;
    PERFORM set_config('tramo.roteiro_padrao', '', true);
    RETURN v_id;
  END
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
          -- Item 305, Bloco 17 (V1-44): a raiz Equipe nasce em "Custos diretos" na DRE (a que já existe não muda)
          INSERT INTO transaction_categories (name, tipo, office_id, system_key, dre_group, created_at)
          VALUES ('Equipe', 'despesa', NEW.office_id, 'equipe', 'custo_direto', NOW())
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
              -- Item 305, Bloco 17 (V1-44): o Sócio Titular nasce em "Remuneração dos sócios"; as outras pessoas herdam a raiz
              INSERT INTO transaction_categories (name, tipo, office_id, parent_id, profile_id, dre_group, created_at)
              VALUES (NEW.full_name, 'despesa', NEW.office_id, v_equipe_cat_id, NEW.id,
                      CASE WHEN NEW.role = 'owner' THEN 'remuneracao_socios' END, NOW())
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
CREATE OR REPLACE FUNCTION public.fn_briefings_um_por_projeto()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    IF NEW.project_id IS NULL THEN
      RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.project_id IS NOT DISTINCT FROM OLD.project_id THEN
      RETURN NEW;
    END IF;
    IF EXISTS (SELECT 1 FROM public.briefings b WHERE b.project_id = NEW.project_id AND b.id <> NEW.id) THEN
      RAISE EXCEPTION 'Este projeto já tem um briefing.' USING ERRCODE = '23505', HINT = 'briefing_existente';
    END IF;
    RETURN NEW;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_clients_guard_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    DECLARE
      v_nome text := coalesce(nullif(btrim(OLD.name), ''), nullif(btrim(OLD.nome), ''));
    BEGIN
      -- Na exclusão em cascata (apagar um escritório inteiro num comando só) não age: as chaves continuam valendo.
      IF pg_trigger_depth() > 1 THEN
        RETURN OLD;
      END IF;
      -- Item 305, Bloco 4 (V1-33): cliente com projeto (inclusive arquivado ou proposta perdida) não se apaga, com a mensagem clara.
      IF EXISTS (SELECT 1 FROM public.projects WHERE client_id = OLD.id) THEN
        RAISE EXCEPTION 'Este cliente tem projetos: arquive-o em vez de excluir.'
          USING ERRCODE = '23503', HINT = 'cliente_com_projeto';
      END IF;
      -- Sem projeto: os lançamentos e as programações ficam (a chave solta o vínculo) e guardam o nome do cliente.
      UPDATE public.lancamentos SET cliente_avulso = v_nome
       WHERE cliente_id = OLD.id AND nullif(btrim(cliente_avulso), '') IS NULL;
      UPDATE public.orcamentos SET cliente_avulso = v_nome
       WHERE cliente_id = OLD.id AND nullif(btrim(cliente_avulso), '') IS NULL;
      RETURN OLD;
    END
    $function$;
CREATE OR REPLACE FUNCTION public.fn_cotacoes_preencher()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_office uuid;
    v_proj   uuid;
    v_setor  uuid;
    v_abriu  boolean;
    v_conf   boolean;
  BEGIN
    -- Item 305, Bloco 43: o escritório (e o projeto, o setor) de cada linha das Cotações vem do pai, nunca da tela; o setor e
    -- o fornecedor são do escritório do projeto; os nomes sem espaço nas pontas; no item, a chave da descrição (sem acento,
    -- minúsculas, espaços únicos — casa o mesmo item entre fornecedores) e o total (quantidade × valor unitário); quem fechou
    -- é quem está logado. As travas: setor oculto no projeto não recebe cotação nova; setor com cotação no projeto não se
    -- oculta; a cotação não muda de projeto nem de setor; a cotação inteira só sem itens; o item fecha com um fornecedor só
    -- no setor do projeto; a parte só numa cotação sem itens e não fechada inteira; item novo não entra numa cotação com
    -- partes. Roda antes da trava de somente leitura (a0_), que precisa do escritório.
    IF TG_TABLE_NAME = 'office_quote_sectors' THEN
      NEW.name := btrim(NEW.name);
      RETURN NEW;
    ELSIF TG_TABLE_NAME = 'project_quote_hidden_sectors' THEN
      SELECT p.office_id INTO v_office FROM public.projects p WHERE p.id = NEW.project_id;
      IF NOT EXISTS (SELECT 1 FROM public.office_quote_sectors s WHERE s.id = NEW.sector_id AND s.office_id = v_office) THEN
        RAISE EXCEPTION 'Escolha um setor da lista do escritório.' USING ERRCODE = '23503';
      END IF;
      IF EXISTS (SELECT 1 FROM public.project_quotes q WHERE q.project_id = NEW.project_id AND q.sector_id = NEW.sector_id) THEN
        RAISE EXCEPTION 'Este setor tem cotações neste projeto: não pode ser ocultado.' USING HINT = 'setor_com_cotacao';
      END IF;
    ELSIF TG_TABLE_NAME = 'project_quotes' THEN
      SELECT p.office_id INTO v_office FROM public.projects p WHERE p.id = NEW.project_id;
      IF TG_OP = 'UPDATE' THEN
        IF NEW.project_id IS DISTINCT FROM OLD.project_id OR NEW.sector_id IS DISTINCT FROM OLD.sector_id THEN
          RAISE EXCEPTION 'A cotação não muda de projeto nem de setor.';
        END IF;
        NEW.updated_at := now();
      ELSIF EXISTS (SELECT 1 FROM public.project_quote_hidden_sectors h WHERE h.project_id = NEW.project_id AND h.sector_id = NEW.sector_id) THEN
        RAISE EXCEPTION 'Este setor está oculto neste projeto: mostre-o antes de lançar a cotação.' USING HINT = 'setor_oculto';
      END IF;
      IF NOT EXISTS (SELECT 1 FROM public.office_quote_sectors s WHERE s.id = NEW.sector_id AND s.office_id = v_office) THEN
        RAISE EXCEPTION 'Escolha um setor da lista do escritório.' USING ERRCODE = '23503';
      END IF;
      IF NOT EXISTS (SELECT 1 FROM public.suppliers s WHERE s.id = NEW.supplier_id AND s.office_id = v_office) THEN
        RAISE EXCEPTION 'Escolha um fornecedor do cadastro do escritório.' USING ERRCODE = '23503';
      END IF;
      NEW.supplier_name := coalesce(nullif(btrim(NEW.supplier_name), ''), (SELECT s.name FROM public.suppliers s WHERE s.id = NEW.supplier_id));
      IF NEW.closed_at IS NULL THEN
        NEW.closed_by := NULL;
      ELSE
        v_abriu := TG_OP = 'INSERT';
        IF NOT v_abriu THEN v_abriu := OLD.closed_at IS NULL; END IF;
        IF v_abriu THEN
          IF EXISTS (SELECT 1 FROM public.project_quote_items i WHERE i.quote_id = NEW.id) THEN
            RAISE EXCEPTION 'Esta cotação tem itens: o fechamento é item a item.';
          END IF;
          NEW.closed_by := auth.uid();
        ELSE
          NEW.closed_by := OLD.closed_by;
        END IF;
      END IF;
    ELSIF TG_TABLE_NAME = 'project_quote_items' THEN
      SELECT q.office_id, q.project_id, q.sector_id INTO v_office, v_proj, v_setor FROM public.project_quotes q WHERE q.id = NEW.quote_id;
      NEW.project_id := v_proj;
      NEW.sector_id := v_setor;
      NEW.description := btrim(NEW.description);
      NEW.descricao_chave := lower(regexp_replace(btrim(translate(NEW.description,
        'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ', 'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn')), '\s+', ' ', 'g'));
      IF NEW.unit_price IS NOT NULL THEN
        NEW.total := nullif(round(coalesce(NEW.quantity, 1) * NEW.unit_price, 2), 0);
      END IF;
      IF TG_OP = 'INSERT' AND EXISTS (SELECT 1 FROM public.project_quote_partial_closings c WHERE c.quote_id = NEW.quote_id) THEN
        RAISE EXCEPTION 'Esta cotação tem partes fechadas: desfaça as partes antes de lançar os itens.';
      END IF;
      IF NEW.closed_at IS NULL THEN
        NEW.closed_by := NULL;
      ELSE
        v_abriu := TG_OP = 'INSERT';
        IF NOT v_abriu THEN v_abriu := OLD.closed_at IS NULL; END IF;
        v_conf := v_abriu;
        IF NOT v_conf THEN v_conf := OLD.descricao_chave IS DISTINCT FROM NEW.descricao_chave; END IF;
        IF v_conf THEN
          PERFORM pg_advisory_xact_lock(hashtext('tramo.cotacao.' || NEW.project_id::text || '.' || NEW.sector_id::text));
          IF EXISTS (SELECT 1 FROM public.project_quote_items o
                      WHERE o.project_id = NEW.project_id AND o.sector_id = NEW.sector_id AND o.quote_id <> NEW.quote_id
                        AND o.closed_at IS NOT NULL AND o.descricao_chave = NEW.descricao_chave) THEN
            RAISE EXCEPTION 'Este item já está fechado com outro fornecedor: desfaça lá antes de fechar aqui.';
          END IF;
        END IF;
        IF v_abriu THEN NEW.closed_by := auth.uid(); ELSE NEW.closed_by := OLD.closed_by; END IF;
      END IF;
    ELSIF TG_TABLE_NAME = 'project_quote_partial_closings' THEN
      SELECT q.office_id INTO v_office FROM public.project_quotes q WHERE q.id = NEW.quote_id;
      NEW.description := btrim(NEW.description);
      IF TG_OP = 'INSERT' THEN
        IF EXISTS (SELECT 1 FROM public.project_quote_items i WHERE i.quote_id = NEW.quote_id) THEN
          RAISE EXCEPTION 'Esta cotação tem itens: feche item a item.';
        END IF;
        IF EXISTS (SELECT 1 FROM public.project_quotes q WHERE q.id = NEW.quote_id AND q.closed_at IS NOT NULL) THEN
          RAISE EXCEPTION 'Esta cotação já está fechada inteira: desfaça antes de fechar uma parte.';
        END IF;
      END IF;
    END IF;
    NEW.office_id := v_office;
    RETURN NEW;
  END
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
      RAISE EXCEPTION 'Quem criou não muda.' USING ERRCODE = '42501';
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
  -- o SQL Editor e o próprio sistema (cadastro de escritório novo, aceite de convite) passam; a trava é para a API
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  -- só conta quem é do escritório, está ativo (ou com convite pendente) e não tem o papel client
  IF NEW.office_id IS NULL OR NEW.role = 'client' OR NEW.is_active IS FALSE THEN RETURN NEW; END IF;
  -- já contava antes (troca de papel, por exemplo): não é gente nova
  IF TG_OP = 'UPDATE' AND OLD.office_id IS NOT DISTINCT FROM NEW.office_id
     AND OLD.role IS DISTINCT FROM 'client' AND OLD.is_active IS NOT FALSE THEN
    RETURN NEW;
  END IF;
  v_plano := public.plan_resolve(NEW.office_id);
  -- somente leitura (teste grátis terminado ou licença vencida): não entra gente nova; nada é apagado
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
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;          -- o SQL Editor e o sistema passam
  IF NEW.status = 'revoked' THEN RETURN NEW; END IF;       -- revogado não conta
  -- já contava antes (o convidado aceitou o convite, por exemplo): passa
  IF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM 'revoked'
     AND OLD.access_level IS NOT DISTINCT FROM NEW.access_level AND OLD.project_id IS NOT DISTINCT FROM NEW.project_id THEN
    RETURN NEW;
  END IF;
  SELECT p.office_id INTO v_office FROM public.projects p WHERE p.id = NEW.project_id;   -- vale o plano do dono do projeto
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
CREATE OR REPLACE FUNCTION public.fn_lancamentos_fornecedor_da_despesa()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_forn uuid;
  BEGIN
    IF NEW.categoria_id IS NULL THEN
      RETURN NEW;
    END IF;
    SELECT coalesce(c.supplier_id, p.supplier_id) INTO v_forn
      FROM transaction_categories c LEFT JOIN transaction_categories p ON p.id = c.parent_id
     WHERE c.id = NEW.categoria_id;
    IF v_forn IS NOT NULL THEN
      NEW.fornecedor_id := v_forn;
    END IF;
    RETURN NEW;
  END;
  $function$;
CREATE OR REPLACE FUNCTION public.fn_office_sector_meetings_preencher()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_office uuid;
  BEGIN
    IF TG_OP = 'UPDATE' THEN
      IF NEW.sector_id IS DISTINCT FROM OLD.sector_id THEN
        RAISE EXCEPTION 'A ata não muda de setor.' USING ERRCODE = 'P0001';
      END IF;
      NEW.office_id := OLD.office_id;
      NEW.created_by := OLD.created_by;
      NEW.created_at := OLD.created_at;
      NEW.updated_at := now();
    ELSE
      SELECT s.office_id INTO v_office FROM public.office_sectors s WHERE s.id = NEW.sector_id;
      IF v_office IS NULL THEN
        RAISE EXCEPTION 'Escolha um setor do escritório.' USING ERRCODE = '23503';
      END IF;
      NEW.office_id := v_office;
      IF auth.uid() IS NOT NULL THEN
        NEW.created_by := auth.uid();
      END IF;
      NEW.created_at := now();
      NEW.updated_at := now();
    END IF;
    NEW.title := btrim(NEW.title);
    RETURN NEW;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_office_sectors_keep_hours()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    DECLARE
      v_tarefas integer;
      v_soltas  integer;
    BEGIN
      -- Item 309 (Bloco 15): o setor com horas — nas tarefas dele ou de tarefas dele já excluídas — não se exclui: as horas
      -- são do Escritório e o setor fica. Setor sem horas sai como sempre.
      SELECT count(*) INTO v_tarefas FROM public.project_columns c JOIN public.project_tasks t ON t.column_id = c.id
       WHERE c.sector_id = OLD.id AND EXISTS (SELECT 1 FROM public.task_time_logs l WHERE l.task_id = t.id);
      SELECT count(*) INTO v_soltas FROM public.task_time_logs l WHERE l.setor_id = OLD.id;
      IF v_tarefas > 0 OR v_soltas > 0 THEN
        RAISE EXCEPTION 'Este setor tem horas lançadas e não pode ser excluído.'
          USING ERRCODE = 'P0001', HINT = 'setor_com_horas';
      END IF;
      RETURN OLD;
    END
    $function$;
CREATE OR REPLACE FUNCTION public.fn_offices_seed_default_categories()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    IF NEW.default_categories_seeded_at IS NOT NULL THEN RETURN NEW; END IF;
    INSERT INTO public.transaction_categories (name, tipo, icone, cor, ordem, office_id, dre_group)
    SELECT v.name, 'receita', v.icone, v.cor, v.ordem, NEW.id, v.dre
      FROM (VALUES ('Projeto de Arquitetura', 'Building', '#10B981', 0, 'receita_bruta'),
                   ('Projeto de Interiores', 'Home', '#34D399', 1, 'receita_bruta'),
                   ('Consultorias', 'Users', '#6EE7B7', 2, 'receita_bruta'),
                   ('Administração de Obras', 'HardHat', '#059669', 3, 'receita_bruta'),
                   ('Outros', 'Circle', '#047857', 4, 'receita_bruta'),
                   ('Aportes dos sócios', 'PiggyBank', '#A7F3D0', 5, 'fora_dre')) AS v(name, icone, cor, ordem, dre)
     WHERE NOT EXISTS (SELECT 1 FROM public.transaction_categories c
                        WHERE c.office_id = NEW.id AND c.tipo = 'receita' AND c.parent_id IS NULL AND lower(btrim(c.name)) = lower(v.name));
    INSERT INTO public.transaction_categories (name, tipo, icone, cor, ordem, office_id, system_key, dre_group)
    SELECT 'Equipe', 'despesa', 'Users', '#EF4444', 0, NEW.id, 'equipe', 'custo_direto'
     WHERE NOT EXISTS (SELECT 1 FROM public.transaction_categories c WHERE c.office_id = NEW.id AND c.system_key = 'equipe');
    INSERT INTO public.transaction_categories (name, tipo, icone, cor, ordem, office_id, dre_group)
    SELECT v.name, 'despesa', v.icone, v.cor, v.ordem, NEW.id, v.dre
      FROM (VALUES ('Operacionais e Administrativos', 'FileText', '#F87171', 1, 'despesa_operacional'),
                   ('Software e Tecnologia', 'Laptop', '#DC2626', 2, 'despesa_operacional'),
                   ('Marketing e Comercial', 'TrendingUp', '#B91C1C', 3, 'despesa_operacional'),
                   ('Impostos e Serviços Fiscais', 'DollarSign', '#991B1B', 4, 'deducao')) AS v(name, icone, cor, ordem, dre)
     WHERE NOT EXISTS (SELECT 1 FROM public.transaction_categories c
                        WHERE c.office_id = NEW.id AND c.tipo = 'despesa' AND c.parent_id IS NULL AND lower(btrim(c.name)) = lower(v.name));
    UPDATE public.offices SET default_categories_seeded_at = now() WHERE id = NEW.id;
    RETURN NEW;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_offices_seed_quote_sectors()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    -- Item 305, Bloco 43 (decisão 7 do Pedro, 10/11/2026): a lista de partida dos setores das Cotações do escritório novo.
    INSERT INTO public.office_quote_sectors (office_id, name, position)
    SELECT NEW.id, t.nome, t.ordem - 1 FROM unnest(ARRAY['Iluminação', 'Marmoraria', 'Marcenaria/Modulado', 'Cortina/Papel', 'Vidraçaria', 'Móvel/Adorno']) WITH ORDINALITY AS t(nome, ordem)
    ON CONFLICT DO NOTHING;
    RETURN NULL;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_orcamentos_block_delete_with_paid()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    BEGIN
      -- Na exclusão em cascata (apagar um escritório inteiro num comando só) não age: as chaves continuam valendo.
      IF pg_trigger_depth() > 1 THEN
        RETURN OLD;
      END IF;
      -- Item 305, Bloco 5 (V1-34): programação com lançamento pago ou recebido não se apaga, com a mensagem clara.
      IF EXISTS (SELECT 1 FROM public.lancamentos WHERE orcamento_origem_id = OLD.id AND pago) THEN
        RAISE EXCEPTION 'Esta programação tem lançamentos pagos: encerre-a em vez de excluir.'
          USING ERRCODE = '23503', HINT = 'programacao_com_pago';
      END IF;
      RETURN OLD;
    END
    $function$;
CREATE OR REPLACE FUNCTION public.fn_personal_board_preencher()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_office uuid;
  BEGIN
    IF TG_OP = 'INSERT' THEN
      IF auth.uid() IS NOT NULL THEN
        NEW.user_id := auth.uid();
      END IF;
      SELECT p.office_id INTO v_office FROM public.profiles p WHERE p.id = NEW.user_id;
      IF v_office IS NULL THEN
        RAISE EXCEPTION 'O quadro pessoal é de quem faz parte do escritório.' USING ERRCODE = '42501';
      END IF;
      NEW.office_id := v_office;
    ELSE
      IF pg_trigger_depth() <= 1 THEN   -- o dono não muda; a troca do id pelo convite aceito (a chave, em cascata) passa
        NEW.user_id := OLD.user_id;
      END IF;
      NEW.office_id := OLD.office_id;
    END IF;
    IF TG_TABLE_NAME = 'personal_board_columns' THEN
      NEW.title := btrim(NEW.title);
    ELSIF TG_TABLE_NAME = 'personal_board_cards' THEN
      NEW.title := btrim(NEW.title);
      IF NOT EXISTS (SELECT 1 FROM public.personal_board_columns c WHERE c.id = NEW.column_id AND c.user_id = NEW.user_id) THEN
        RAISE EXCEPTION 'Escolha uma coluna do seu quadro.' USING ERRCODE = '23503';
      END IF;
      IF NEW.series_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.personal_board_series s WHERE s.id = NEW.series_id AND s.user_id = NEW.user_id) THEN
        RAISE EXCEPTION 'A repetição é de outro quadro.' USING ERRCODE = '23503';
      END IF;
      IF TG_OP = 'UPDATE' THEN
        NEW.created_at := OLD.created_at;
      END IF;
      NEW.updated_at := now();
    END IF;
    RETURN NEW;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_personal_cards_serie_para()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    IF OLD.series_id IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM public.personal_board_cards c WHERE c.series_id = OLD.series_id AND c.occurrence > OLD.occurrence) THEN
      UPDATE public.personal_board_series SET active = false WHERE id = OLD.series_id AND active;
    END IF;
    RETURN OLD;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_profile_hourly_rates_sync()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_pid   uuid := COALESCE(NEW.profile_id, OLD.profile_id);
    v_valor numeric;
  BEGIN
    IF current_setting('app.valor_hora_sync', true) = 'on' THEN RETURN NULL; END IF;
    SELECT r.valor_hora INTO v_valor FROM public.profile_hourly_rates r
     WHERE r.profile_id = v_pid AND r.vale_a_partir_de <= (now() AT TIME ZONE 'America/Sao_Paulo')::date
     ORDER BY r.vale_a_partir_de DESC LIMIT 1;
    PERFORM set_config('app.valor_hora_sync', 'on', true);
    UPDATE public.profiles SET valor_hora = COALESCE(v_valor, 0), updated_at = now()
     WHERE id = v_pid AND valor_hora IS DISTINCT FROM COALESCE(v_valor, 0);
    PERFORM set_config('app.valor_hora_sync', 'off', true);
    RETURN NULL;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_prevent_supplier_category_children()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_pai_pai   uuid;
    v_pai_tipo  text;
    v_pai_forn  boolean;
    v_avo_forn  boolean;
    v_nome      text;
    v_escr      uuid;
    v_estrutura boolean := TG_OP = 'INSERT' OR NEW.parent_id IS DISTINCT FROM OLD.parent_id
                           OR NEW.supplier_id IS DISTINCT FROM OLD.supplier_id OR NEW.tipo IS DISTINCT FROM OLD.tipo;
  BEGIN
    -- (a) marcar "só de fornecedores" (o caminhão) numa categoria principal: as Despesas dela já têm de ser fornecedores; na receita, sem subcategoria
    IF TG_OP = 'UPDATE' AND NEW.link_to_supplier AND NOT coalesce(OLD.link_to_supplier, false) AND NEW.parent_id IS NULL THEN
      IF NEW.tipo = 'receita' AND EXISTS (SELECT 1 FROM transaction_categories c WHERE c.parent_id = NEW.id) THEN
        RAISE EXCEPTION 'Esta categoria tem subcategorias: a receita vinculada a fornecedor não tem subcategoria (o fornecedor vai no lançamento).' USING ERRCODE = '23514';
      END IF;
      IF EXISTS (SELECT 1 FROM transaction_categories c WHERE c.parent_id = NEW.id AND c.supplier_id IS NULL) THEN
        RAISE EXCEPTION 'Esta categoria tem Despesas que não são fornecedores do cadastro: para ser só de fornecedores, mova ou exclua essas Despesas antes.' USING ERRCODE = '23514';
      END IF;
    END IF;

    -- (b) a Despesa ligada a um fornecedor: logo abaixo da categoria principal, de despesa, do mesmo escritório; o nome vem do cadastro
    IF NEW.supplier_id IS NOT NULL THEN
      SELECT p.parent_id INTO v_pai_pai FROM transaction_categories p WHERE p.id = NEW.parent_id;
      IF v_estrutura AND (NEW.parent_id IS NULL OR v_pai_pai IS NOT NULL) THEN
        RAISE EXCEPTION 'O fornecedor fica na Despesa, logo abaixo da categoria principal.' USING ERRCODE = '23514';
      END IF;
      IF v_estrutura AND NEW.tipo IS DISTINCT FROM 'despesa' THEN
        RAISE EXCEPTION 'Só a despesa se liga a um fornecedor; na receita, o fornecedor vai no lançamento.' USING ERRCODE = '23514';
      END IF;
      SELECT s.name, s.office_id INTO v_nome, v_escr FROM suppliers s WHERE s.id = NEW.supplier_id;
      IF v_escr IS NULL OR v_escr IS DISTINCT FROM NEW.office_id THEN
        RAISE EXCEPTION 'Este fornecedor não está no cadastro deste escritório.' USING ERRCODE = '23514';
      END IF;
      IF TG_OP = 'UPDATE' AND pg_trigger_depth() = 1 AND NEW.supplier_id IS NOT DISTINCT FROM OLD.supplier_id AND NEW.name IS DISTINCT FROM OLD.name THEN
        RAISE EXCEPTION 'O nome desta Despesa segue o cadastro do fornecedor: altere o nome em Clientes › Fornecedores.' USING ERRCODE = '23514';
      END IF;
      NEW.name := v_nome;
      RETURN NEW;
    END IF;

    -- (c) embaixo de uma categoria vinculada a fornecedor (o caminhão): na despesa, só os fornecedores do cadastro (e os itens
    --     deles); na receita, nada (como antes)
    IF v_estrutura AND NEW.parent_id IS NOT NULL THEN
      SELECT p.parent_id, p.tipo, p.link_to_supplier, coalesce(gp.link_to_supplier, false)
        INTO v_pai_pai, v_pai_tipo, v_pai_forn, v_avo_forn
        FROM transaction_categories p LEFT JOIN transaction_categories gp ON gp.id = p.parent_id
       WHERE p.id = NEW.parent_id;
      IF (v_pai_forn OR v_avo_forn) AND NEW.tipo = 'receita' THEN
        RAISE EXCEPTION 'Esta categoria é vinculada a fornecedores e não aceita subcategorias: o fornecedor vai no lançamento.' USING ERRCODE = '23514';
      END IF;
      IF v_pai_forn AND v_pai_pai IS NULL THEN
        RAISE EXCEPTION 'Esta categoria é só de fornecedores: a Despesa é um fornecedor do cadastro (Clientes › Fornecedores).' USING ERRCODE = '23514';
      END IF;
    END IF;
    RETURN NEW;
  END;
  $function$;
CREATE OR REPLACE FUNCTION public.fn_profile_hourly_rates_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_office uuid;
  BEGIN
    IF TG_OP = 'UPDATE' AND NEW.profile_id IS DISTINCT FROM OLD.profile_id THEN
      RAISE EXCEPTION 'A pessoa de um valor já gravado não pode ser trocada.' USING ERRCODE = 'P0001', HINT = 'pessoa_fixa';
    END IF;
    SELECT p.office_id INTO v_office FROM public.profiles p WHERE p.id = NEW.profile_id;
    IF v_office IS NULL THEN
      RAISE EXCEPTION 'A pessoa deste valor não foi encontrada.' USING ERRCODE = 'P0001', HINT = 'pessoa_invalida';
    END IF;
    NEW.office_id := v_office;
    IF NEW.vale_a_partir_de > (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN
      RAISE EXCEPTION 'A data de início do valor não pode ser depois de hoje.' USING ERRCODE = 'P0001', HINT = 'data_futura';
    END IF;
    IF NEW.valor_hora < 0 THEN
      RAISE EXCEPTION 'O valor da hora não pode ser negativo.' USING ERRCODE = 'P0001', HINT = 'valor_invalido';
    END IF;
    IF TG_OP = 'INSERT' THEN
      NEW.created_at := now();
      NEW.created_by := auth.uid();
    ELSE
      NEW.created_at := OLD.created_at;
      NEW.created_by := OLD.created_by;
    END IF;
    NEW.updated_at := now();
    NEW.updated_by := auth.uid();
    RETURN NEW;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_profiles_admin_key_off()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    IF NEW.role IS DISTINCT FROM 'admin' OR NEW.is_active IS FALSE OR NEW.archived_at IS NOT NULL
       OR NEW.office_id IS DISTINCT FROM OLD.office_id THEN
      UPDATE public.office_admin_keys SET ligada = false, updated_at = now() WHERE admin_id = NEW.id AND ligada;
    END IF;
    RETURN NEW;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_profiles_valor_hora_to_history()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    IF current_setting('app.valor_hora_sync', true) = 'on' THEN RETURN NULL; END IF;
    IF COALESCE(NEW.valor_hora, 0) = COALESCE(OLD.valor_hora, 0) OR NEW.office_id IS NULL THEN RETURN NULL; END IF;
    PERFORM set_config('app.valor_hora_sync', 'on', true);
    INSERT INTO public.profile_hourly_rates (office_id, profile_id, valor_hora, vale_a_partir_de)
    VALUES (NEW.office_id, NEW.id, COALESCE(NEW.valor_hora, 0), (now() AT TIME ZONE 'America/Sao_Paulo')::date)
    ON CONFLICT (profile_id, vale_a_partir_de) DO UPDATE
      SET valor_hora = EXCLUDED.valor_hora, updated_at = now(), updated_by = auth.uid();
    PERFORM set_config('app.valor_hora_sync', 'off', true);
    RETURN NULL;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.get_my_claim()
 RETURNS TABLE(claimed_office_id uuid, claimed_role text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    -- Item 305, Bloco 9 (V1-28): pessoa arquivada fica sem escritório e sem papel
    SELECT office_id, role FROM public.profiles WHERE id = auth.uid() AND is_active IS NOT FALSE;
  $function$;
CREATE OR REPLACE FUNCTION public.fn_project_columns_sector_keep_hours()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    DECLARE
      v_n integer;
    BEGIN
      -- Item 309 (Bloco 15): a coluna de setor com tarefas com horas não se exclui (a chave soltaria as tarefas, e as horas
      -- virariam Avulsas). Excluir as tarefas (as horas ficam no Escritório) ou movê-las para outra coluna libera a coluna.
      IF OLD.sector_id IS NULL THEN
        RETURN OLD;
      END IF;
      SELECT count(*) INTO v_n FROM public.project_tasks t
       WHERE t.column_id = OLD.id AND EXISTS (SELECT 1 FROM public.task_time_logs l WHERE l.task_id = t.id);
      IF v_n > 0 THEN
        RAISE EXCEPTION 'Esta coluna tem tarefas com horas lançadas e não pode ser excluída.'
          USING ERRCODE = 'P0001', HINT = 'setor_com_horas';
      END IF;
      RETURN OLD;
    END
    $function$;
CREATE OR REPLACE FUNCTION public.fn_project_excluded_categories(p_project_id uuid)
 RETURNS TABLE(categoria_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    -- Item 305, Bloco 14 (V1-28b): os sócios pelo escritório e pelo papel de quem chama (get_my_office_id e has_role: a
    -- pessoa arquivada fica de fora) e, do portal, só o cliente, com o Financeiro no plano (o construtor não vê os recibos)
    SELECT DISTINCT l.categoria_id
    FROM public.lancamentos l
    WHERE l.projeto_id = p_project_id
      AND l.tipo = 'receita'
      AND l.categoria_id IS NOT NULL
      AND public.fn_category_excludes_project_health(l.categoria_id)
      AND (
        EXISTS (
          SELECT 1 FROM public.project_guests pg
          WHERE pg.project_id = p_project_id AND pg.user_id = auth.uid() AND pg.status = 'active' AND pg.access_level = 'client'
            AND public.guest_portal_allows(p_project_id, 'portal_finance')
        )
        OR EXISTS (
          SELECT 1 FROM public.projects p
          WHERE p.id = p_project_id AND p.office_id = public.get_my_office_id()
            AND public.has_role(ARRAY['owner', 'admin'])
        )
      );
  $function$;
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
        RAISE EXCEPTION 'Você não pode fechar o contrato.' USING ERRCODE = '42501';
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
                                   date_trunc('day', NEW.closed_at AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo'),
             budget = CASE WHEN COALESCE(budget, 0) = 0 AND COALESCE(NEW.valor, 0) > 0 THEN NEW.valor ELSE budget END
       WHERE id = NEW.project_id;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Fechar Contrato: projeto % não encontrado ou sem permissão para alterá-lo.', NEW.project_id
          USING ERRCODE = '42501';
      END IF;
    END IF;
    RETURN NULL;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_project_tasks_agenda_com_responsavel()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
    BEGIN
      IF auth.uid() IS NULL OR pg_trigger_depth() > 1 THEN
        RETURN NEW;
      END IF;
      IF TG_OP = 'UPDATE' AND NEW.assignee_id IS NULL AND OLD.assignee_id IS NOT NULL
         AND EXISTS (SELECT 1 FROM public.task_time_blocks b WHERE b.task_id = OLD.id
                      AND (b.revision_number IS NULL OR b.revision_number = coalesce(OLD.revision_count, 0))) THEN
        RAISE EXCEPTION 'Para tirar o responsável, desagende a tarefa antes.'
          USING ERRCODE = 'P0001', HINT = 'agenda_sem_responsavel';
      END IF;
      IF NEW.assignee_id IS NOT NULL OR (NEW.start_date IS NULL AND NEW.due_date IS NULL) THEN
        RETURN NEW;
      END IF;
      IF TG_OP = 'INSERT' OR OLD.assignee_id IS NOT NULL
         OR NEW.start_date IS DISTINCT FROM OLD.start_date OR NEW.due_date IS DISTINCT FROM OLD.due_date THEN
        RAISE EXCEPTION 'Para agendar, escolha um responsável.'
          USING ERRCODE = 'P0001', HINT = 'agenda_sem_responsavel';
      END IF;
      RETURN NEW;
    END
    $function$;
CREATE OR REPLACE FUNCTION public.fn_project_tasks_block_delete_with_hours()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    DECLARE
      v_registros integer;
      v_minutos   integer;
      v_abertos   integer;
      v_texto     text;
      v_setor     uuid;
    BEGIN
      -- Item 305, Bloco 12 (V1-29): horas lançadas nunca saem junto. A tarefa com horas (um cronômetro ligado conta) não se
      -- apaga — nem direto, nem pela exclusão do projeto ou da série. Um registro de horas sai só por ele mesmo, à mão.
      -- Item 309 (Bloco 15): a exceção é a tarefa de setor do Escritório — ela se exclui, e as horas ficam no Escritório,
      -- com o setor e o nome da tarefa (task_time_logs.setor_id e tarefa_nome); com o cronômetro ligado, não.
      SELECT count(*), coalesce(sum(coalesce(duration_minutes, 0)), 0)::integer, count(*) FILTER (WHERE end_time IS NULL)
        INTO v_registros, v_minutos, v_abertos
        FROM public.task_time_logs WHERE task_id = OLD.id;
      IF v_registros = 0 THEN
        RETURN OLD;
      END IF;
      IF OLD.project_id IS NULL AND OLD.column_id IS NOT NULL THEN
        SELECT c.sector_id INTO v_setor FROM public.project_columns c WHERE c.id = OLD.column_id;
      END IF;
      IF v_setor IS NOT NULL THEN
        IF v_abertos > 0 THEN
          RAISE EXCEPTION 'Pare o cronômetro desta tarefa antes de excluir.'
            USING ERRCODE = 'P0001', HINT = 'cronometro_ligado';
        END IF;
        PERFORM set_config('tramo.horas_para_o_setor', OLD.id::text, true);
        UPDATE public.task_time_logs
           SET task_id = NULL, setor_id = v_setor, tarefa_nome = coalesce(nullif(btrim(OLD.content), ''), 'sem nome')
         WHERE task_id = OLD.id;
        PERFORM set_config('tramo.horas_para_o_setor', '', true);
        RETURN OLD;
      END IF;
      v_texto := format('a tarefa "%s" tem %s registro(s) de horas (%s h%s)', coalesce(nullif(btrim(OLD.content), ''), 'sem nome'), v_registros,
                        replace(to_char(round(v_minutos / 60.0, 1), 'FM999990.0'), '.', ','),
                        CASE WHEN v_abertos > 0 THEN ', com o cronômetro ligado' ELSE '' END);
      IF OLD.project_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.projects p WHERE p.id = OLD.project_id) THEN
        RAISE EXCEPTION 'Este projeto tem horas lançadas: conclua ou arquive em vez de excluir.'
          USING ERRCODE = 'P0001', HINT = 'tem_horas';
      END IF;
      RAISE EXCEPTION 'Esta tarefa tem horas lançadas: apague as horas na aba Tempo antes de excluir, ou conclua a tarefa.'
        USING ERRCODE = 'P0001', HINT = 'tem_horas';
    END
    $function$;
CREATE OR REPLACE FUNCTION public.fn_project_tasks_guard_campos()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
    BEGIN
      -- o SQL Editor, o sistema, o banco dentro de outra regra e a gestão passam
      IF auth.uid() IS NULL OR pg_trigger_depth() > 1 OR public.has_role(ARRAY['owner', 'admin', 'manager']) IS TRUE THEN
        RETURN NEW;
      END IF;
      -- a estimativa e o responsável: a gestão (acima) e o Coordenador na equipe do projeto da tarefa
      IF NEW.estimated_hours IS DISTINCT FROM OLD.estimated_hours
         AND NOT (public.has_role(ARRAY['team']) IS TRUE AND public.is_project_team_member(OLD.project_id)) THEN
        RAISE EXCEPTION 'Você não pode mudar a estimativa desta tarefa.'
          USING ERRCODE = '42501', HINT = 'so_gestao';
      END IF;
      IF NEW.assignee_id IS DISTINCT FROM OLD.assignee_id
         AND NOT (public.has_role(ARRAY['team']) IS TRUE AND public.is_project_team_member(OLD.project_id)) THEN
        RAISE EXCEPTION 'Você não pode trocar o responsável desta tarefa.'
          USING ERRCODE = '42501', HINT = 'so_gestao';
      END IF;
      IF (NEW.start_date, NEW.due_date, NEW.deadline_date) IS DISTINCT FROM (OLD.start_date, OLD.due_date, OLD.deadline_date)
         AND NOT (public.is_project_team_member(OLD.project_id)
                  OR (public.has_role(ARRAY['team']) IS TRUE AND (OLD.assignee_id = auth.uid() OR public.is_task_collaborator(OLD.id)))
                  OR (OLD.project_id IS NULL AND OLD.column_id IS NULL AND OLD.assignee_id = auth.uid() AND OLD.user_id = auth.uid())) THEN
        RAISE EXCEPTION 'Você não pode mudar as datas desta tarefa.'
          USING ERRCODE = '42501', HINT = 'datas_da_tarefa';
      END IF;
      RETURN NEW;
    END
    $function$;
CREATE OR REPLACE FUNCTION public.fn_project_tasks_keep_sector_with_hours()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    DECLARE
      v_setor_antes  uuid;
      v_setor_depois uuid;
    BEGIN
      -- Item 309 (Bloco 15): a tarefa de setor com horas não sai do Escritório — muda de setor, mas não vai para um projeto
      -- nem fica sem coluna ("Manter as tarefas"). As horas são do Escritório.
      IF OLD.project_id IS NOT NULL OR OLD.column_id IS NULL THEN
        RETURN NEW;
      END IF;
      SELECT c.sector_id INTO v_setor_antes FROM public.project_columns c WHERE c.id = OLD.column_id;
      IF v_setor_antes IS NULL THEN
        RETURN NEW;
      END IF;
      IF NEW.project_id IS NULL AND NEW.column_id IS NOT NULL THEN
        SELECT c.sector_id INTO v_setor_depois FROM public.project_columns c WHERE c.id = NEW.column_id;
        IF v_setor_depois IS NOT NULL THEN
          RETURN NEW;
        END IF;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM public.task_time_logs l WHERE l.task_id = OLD.id) THEN
        RETURN NEW;
      END IF;
      RAISE EXCEPTION 'Tarefa com horas no Escritório pode mudar de setor, mas não ir para um projeto.'
        USING ERRCODE = 'P0001', HINT = 'setor_com_horas';
    END
    $function$;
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
      RAISE EXCEPTION 'A gestão não entra na equipe do projeto: ela já edita tudo.';
    END IF;
    NEW.office_id := v_office;
    IF TG_OP = 'INSERT' AND NEW.added_by IS NULL THEN
      NEW.added_by := auth.uid();
    END IF;
    RETURN NEW;
  END $function$;
CREATE OR REPLACE FUNCTION public.fn_projects_keep_name_in_finance()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_nome text := coalesce(nullif(btrim(OLD.title), ''), nullif(btrim(OLD.nome_project), ''));
  BEGIN
    -- Na exclusão em cascata (apagar um escritório inteiro num comando só) não age: as chaves continuam valendo.
    IF pg_trigger_depth() > 1 THEN
      RETURN OLD;
    END IF;
    -- Item 305, Bloco 4 (V1-33): o projeto excluído deixa o nome nos lançamentos e nas programações (a chave solta o vínculo).
    UPDATE public.lancamentos SET projeto_avulso = v_nome
     WHERE projeto_id = OLD.id AND nullif(btrim(projeto_avulso), '') IS NULL;
    UPDATE public.orcamentos SET projeto_avulso = v_nome
     WHERE projeto_id = OLD.id AND nullif(btrim(projeto_avulso), '') IS NULL;
    RETURN OLD;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_projects_nome_repetido()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    IF NEW.archived IS TRUE OR NEW.title IS NULL THEN
      RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.title IS NOT DISTINCT FROM OLD.title AND NEW.archived IS NOT DISTINCT FROM OLD.archived
       AND NEW.office_id IS NOT DISTINCT FROM OLD.office_id THEN
      RETURN NEW;
    END IF;
    IF EXISTS (SELECT 1 FROM public.projects p
                WHERE p.office_id = NEW.office_id AND lower(btrim(p.title)) = lower(btrim(NEW.title))
                  AND p.archived IS NOT TRUE AND p.id <> NEW.id) THEN
      RAISE EXCEPTION 'Já existe um projeto ativo com este nome.' USING ERRCODE = '23505', HINT = 'nome_repetido';
    END IF;
    RETURN NEW;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_quote_sectors_em_uso()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    -- Item 305, Bloco 43 (decisão 1 do Pedro, 12/11/2026): sai da lista só o setor sem cotação em nenhum projeto e que não é
    -- tipo de nenhum fornecedor; as marcas de oculto saem junto. Na exclusão em cascata (apagar o escritório inteiro) não age.
    IF pg_trigger_depth() > 1 THEN
      RETURN OLD;
    END IF;
    IF EXISTS (SELECT 1 FROM public.project_quotes q WHERE q.sector_id = OLD.id) THEN
      RAISE EXCEPTION 'Este setor tem cotações em projetos: não pode sair da lista.'
        USING ERRCODE = '23503', HINT = 'setor_em_uso';
    END IF;
    IF EXISTS (SELECT 1 FROM public.suppliers s WHERE s.office_id = OLD.office_id AND OLD.id = ANY (s.quote_sector_ids)) THEN
      RAISE EXCEPTION 'Este setor é tipo de fornecedores do cadastro: tire-o deles antes.'
        USING ERRCODE = '23503', HINT = 'setor_em_uso';
    END IF;
    RETURN OLD;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_quote_sectors_nome()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    -- Item 305, Bloco 43 (decisão 6 do Pedro, 12/11/2026): renomear na lista renomeia em todo lugar — as cotações e os tipos
    -- dos fornecedores apontam para o id; tipo_produto (o que a versão de 20/10 mostra) recebe os nomes juntos de novo.
    UPDATE public.suppliers s
       SET tipo_produto = (SELECT string_agg(q.name, ', ' ORDER BY array_position(s.quote_sector_ids, q.id))
                             FROM public.office_quote_sectors q WHERE q.id = ANY (s.quote_sector_ids))
     WHERE s.office_id = NEW.office_id AND NEW.id = ANY (s.quote_sector_ids);
    RETURN NULL;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_suppliers_block_delete_in_use()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    BEGIN
      -- Item 305, Bloco 2 (V1-51): fornecedor em uso no Financeiro não se apaga, com a mensagem clara.
      -- Item 305, Bloco 43: nem o fornecedor com cotação (as Cotações do projeto) — a mesma dica, a tela oferece Arquivar.
      -- Item 305, Bloco 49: nem o fornecedor com lançamento, programação ou meta na Despesa dele (ou num item dela); sem
      -- nada disso, a Despesa e os itens dela saem com ele.
      -- Na exclusão em cascata (apagar o escritório inteiro) não age: as chaves de lancamentos, orcamentos e project_quotes continuam valendo.
      IF pg_trigger_depth() > 1 THEN
        RETURN OLD;
      END IF;
      IF EXISTS (SELECT 1 FROM public.lancamentos WHERE fornecedor_id = OLD.id)
         OR EXISTS (SELECT 1 FROM public.orcamentos WHERE fornecedor_id = OLD.id)
         OR EXISTS (SELECT 1 FROM public.transaction_categories d
                     WHERE d.supplier_id = OLD.id
                       AND (EXISTS (SELECT 1 FROM public.lancamentos l WHERE l.categoria_id = d.id OR l.categoria_id IN (SELECT i.id FROM public.transaction_categories i WHERE i.parent_id = d.id))
                         OR EXISTS (SELECT 1 FROM public.orcamentos o WHERE o.categoria_id = d.id OR o.categoria_id IN (SELECT i.id FROM public.transaction_categories i WHERE i.parent_id = d.id))
                         OR EXISTS (SELECT 1 FROM public.metas_categorias m WHERE m.categoria_id = d.id OR m.categoria_id IN (SELECT i.id FROM public.transaction_categories i WHERE i.parent_id = d.id)))) THEN
        RAISE EXCEPTION 'Este fornecedor está em uso no Financeiro: arquive-o em vez de excluir.'
          USING ERRCODE = '23503', HINT = 'fornecedor_em_uso';
      END IF;
      IF EXISTS (SELECT 1 FROM public.project_quotes WHERE supplier_id = OLD.id) THEN
        RAISE EXCEPTION 'Este fornecedor tem cotações: arquive-o em vez de excluir.'
          USING ERRCODE = '23503', HINT = 'fornecedor_em_uso';
      END IF;
      DELETE FROM public.transaction_categories WHERE parent_id IN (SELECT d.id FROM public.transaction_categories d WHERE d.supplier_id = OLD.id);
      DELETE FROM public.transaction_categories WHERE supplier_id = OLD.id;
      RETURN OLD;
    END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_suppliers_category_name()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    UPDATE public.transaction_categories SET name = NEW.name WHERE supplier_id = NEW.id AND name IS DISTINCT FROM NEW.name;
    RETURN NEW;
  END;
  $function$;
CREATE OR REPLACE FUNCTION public.fn_suppliers_quote_sectors()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_ids uuid[];
  BEGIN
    -- Item 305, Bloco 43 (decisões 2 e 6 do Pedro, 12/11/2026): os tipos do fornecedor são setores da lista das Cotações do
    -- escritório, pelo id. A lista fica sem vazio e sem repetir, na ordem escolhida; só setores do escritório do fornecedor;
    -- tipo_produto recebe os nomes juntos (a versão de 20/10 mostra essa coluna).
    IF TG_OP = 'INSERT' THEN
      IF NEW.quote_sector_ids IS NULL THEN RETURN NEW; END IF;
    ELSIF NEW.quote_sector_ids IS NOT DISTINCT FROM OLD.quote_sector_ids THEN
      RETURN NEW;
    END IF;
    SELECT array_agg(d.x ORDER BY d.o) INTO v_ids
      FROM (SELECT u.x, min(u.o) AS o FROM unnest(NEW.quote_sector_ids) WITH ORDINALITY AS u(x, o) WHERE u.x IS NOT NULL GROUP BY u.x) d;
    IF EXISTS (SELECT 1 FROM unnest(v_ids) AS t(x)
                WHERE NOT EXISTS (SELECT 1 FROM public.office_quote_sectors s WHERE s.id = t.x AND s.office_id = NEW.office_id)) THEN
      RAISE EXCEPTION 'Escolha os tipos na lista de setores do escritório.' USING ERRCODE = '23503';
    END IF;
    NEW.quote_sector_ids := v_ids;
    NEW.tipo_produto := (SELECT string_agg(s.name, ', ' ORDER BY array_position(v_ids, s.id)) FROM public.office_quote_sectors s WHERE s.id = ANY (v_ids));
    RETURN NEW;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_task_checklists_autor()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    -- Item 306, Bloco 21: o autor do item é quem está logado. A exceção é a cópia da série: ela guarda o autor do mesmo item
    -- (mesmo texto) na tarefa de origem da série. O SQL Editor e o sistema (sem pessoa logada) gravam o que vier.
    IF auth.uid() IS NULL THEN
      RETURN NEW;
    END IF;
    IF NEW.created_by IS DISTINCT FROM auth.uid() AND NOT EXISTS (
         SELECT 1
           FROM public.project_tasks t
           JOIN public.task_recurrences r ON r.id = t.recurrence_id
           JOIN public.task_checklists c ON c.task_id = r.source_task_id
          WHERE t.id = NEW.task_id
            AND t.id <> r.source_task_id
            AND c.content = NEW.content
            AND c.created_by IS NOT DISTINCT FROM NEW.created_by) THEN
      NEW.created_by := auth.uid();
    END IF;
    RETURN NEW;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_task_checklists_guard_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
    BEGIN
      -- Item 306, Bloco 21: quem criou o item não muda; abaixo da gestão, só o autor muda o texto (o item do modelo, o de outra
      -- pessoa e o antigo só se marcam como feitos). O SQL Editor, o sistema e o banco dentro de outra regra passam.
      IF auth.uid() IS NULL OR pg_trigger_depth() > 1 THEN
        RETURN NEW;
      END IF;
      IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN
        RAISE EXCEPTION 'Quem criou o item do checklist não muda.' USING ERRCODE = '42501', HINT = 'autor_fixo';
      END IF;
      IF NEW.content IS DISTINCT FROM OLD.content
         AND OLD.created_by IS DISTINCT FROM auth.uid()
         AND public.has_role(ARRAY['owner', 'admin', 'manager']) IS NOT TRUE THEN
        RAISE EXCEPTION 'Só quem criou este item pode mudar o texto. Você pode marcá-lo como feito.'
          USING ERRCODE = '42501', HINT = 'so_autor';
      END IF;
      RETURN NEW;
    END
    $function$;
CREATE OR REPLACE FUNCTION public.fn_task_checklists_office()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- Item 305, Bloco 23 (V1-22): o item de checklist leva o escritório da tarefa — ao nascer e quando a tarefa ou o escritório
  -- do item mudam (pela tela, pelas funções que aplicam os modelos ou pela API). Sem tarefa, ou com a tarefa sem escritório,
  -- fica o que veio. Roda antes da trava do somente leitura (a0_somente_leitura, Bloco 19), que lê o escritório do item.
  DECLARE
    v_office uuid;
  BEGIN
    IF NEW.task_id IS NOT NULL THEN
      SELECT t.office_id INTO v_office FROM public.project_tasks t WHERE t.id = NEW.task_id;
      IF v_office IS NOT NULL THEN
        NEW.office_id := v_office;
      END IF;
    END IF;
    RETURN NEW;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.fn_task_comments_author_name()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    -- o nome vem sempre do perfil de quem comenta (a tela não escolhe); sem perfil, fica como veio (nulo)
    IF NEW.user_id IS NOT NULL THEN
      SELECT p.full_name INTO NEW.author_name FROM public.profiles p WHERE p.id = NEW.user_id;
    END IF;
    RETURN NEW;
  END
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
  -- a série que a tarefa passa a ter (UPDATE) não é passada: é a série nova que ela está começando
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
       -- série ativa: a nova primeira não pode já ser a primeira de outra série ativa (índice único)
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
    -- sem nenhuma repetição que fique: a série vai embora junto com a tarefa (CASCADE), sem soltar ninguém
  END LOOP;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $function$;
CREATE OR REPLACE FUNCTION public.fn_task_time_blocks_agenda_com_responsavel()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    BEGIN
      IF auth.uid() IS NULL OR pg_trigger_depth() > 1 THEN
        RETURN NEW;
      END IF;
      IF EXISTS (SELECT 1 FROM public.project_tasks t WHERE t.id = NEW.task_id AND t.assignee_id IS NULL) THEN
        RAISE EXCEPTION 'Para criar um agendamento, a tarefa precisa de um responsável.'
          USING ERRCODE = 'P0001', HINT = 'agenda_sem_responsavel';
      END IF;
      RETURN NEW;
    END
    $function$;
CREATE OR REPLACE FUNCTION public.get_my_office_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    -- Item 305, Bloco 9 (V1-28): pessoa arquivada (is_active falso) fica sem escritório
    SELECT office_id FROM public.profiles WHERE id = auth.uid() AND is_active IS NOT FALSE LIMIT 1;
  $function$;
CREATE OR REPLACE FUNCTION public.get_office_plan(p_office_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF p_office_id IS NULL THEN RETURN NULL; END IF;
  -- lê: a equipe do escritório, e o convidado ativo de um projeto dele (no portal vale o plano do escritório do projeto)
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
CREATE OR REPLACE FUNCTION public.guard_construction_templates_padrao()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
  BEGIN
    -- Item 305, Bloco 53 (decisões do Pedro, 14/11/2026): o roteiro do sistema e a cópia padrão do escritório. A cópia padrão
    -- não se exclui (só se edita); ninguém marca nem desmarca um roteiro como do sistema ou padrão pela API — só a função
    -- ensure_office_construction_template, ao copiar. O sistema (sem pessoa logada) passa.
    IF auth.uid() IS NULL OR coalesce(current_setting('tramo.roteiro_padrao', true), '') = 'copiando' THEN
      IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
      RETURN NEW;
    END IF;
    IF TG_OP = 'DELETE' THEN
      IF OLD.is_default THEN
        RAISE EXCEPTION 'O roteiro padrão do escritório não pode ser excluído. Você pode editá-lo.' USING ERRCODE = '42501';
      END IF;
      IF OLD.is_system THEN
        RAISE EXCEPTION 'O roteiro do sistema não pode ser excluído.' USING ERRCODE = '42501';
      END IF;
      RETURN OLD;
    END IF;
    IF TG_OP = 'INSERT' THEN
      IF NEW.is_system OR NEW.is_default OR NEW.source_template_id IS NOT NULL THEN
        RAISE EXCEPTION 'Este roteiro não pode ser criado assim.' USING ERRCODE = '42501';
      END IF;
      RETURN NEW;
    END IF;
    IF NEW.is_system IS DISTINCT FROM OLD.is_system OR NEW.is_default IS DISTINCT FROM OLD.is_default
       OR NEW.source_template_id IS DISTINCT FROM OLD.source_template_id OR NEW.office_id IS DISTINCT FROM OLD.office_id THEN
      RAISE EXCEPTION 'O tipo do roteiro não pode ser alterado.' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END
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
      RAISE EXCEPTION 'O escritório precisa de um titular ativo.';
    END IF;

    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END $function$;
CREATE OR REPLACE FUNCTION public.guard_office_admin_keys()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_alvo record;
    v_api  boolean := auth.uid() IS NOT NULL AND current_user IN ('authenticated', 'anon');
  BEGIN
    IF TG_OP = 'DELETE' THEN
      IF v_api AND NOT public.has_role(ARRAY['owner']) THEN
        RAISE EXCEPTION 'Você não pode ligar ou desligar esta chave.' USING ERRCODE = '42501', HINT = 'so_titular';
      END IF;
      RETURN OLD;
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.admin_id IS DISTINCT FROM OLD.admin_id THEN
      RAISE EXCEPTION 'A pessoa desta chave não pode ser trocada.' USING ERRCODE = 'P0001', HINT = 'chave_pessoa';
    END IF;
    SELECT p.office_id, p.role, p.is_active INTO v_alvo FROM public.profiles p WHERE p.id = NEW.admin_id;
    IF NOT FOUND OR v_alvo.office_id IS NULL THEN
      RAISE EXCEPTION 'A chave só pode ser ligada para uma pessoa ativa deste escritório, no papel certo.' USING ERRCODE = 'P0001', HINT = 'chave_sem_destino';
    END IF;
    NEW.office_id := v_alvo.office_id;
    IF v_api THEN
      IF NOT public.has_role(ARRAY['owner']) OR v_alvo.office_id IS DISTINCT FROM public.get_my_office_id() THEN
        RAISE EXCEPTION 'Você não pode ligar ou desligar esta chave.' USING ERRCODE = '42501', HINT = 'so_titular';
      END IF;
      IF NEW.ligada AND (v_alvo.role IS DISTINCT FROM 'admin' OR v_alvo.is_active IS FALSE) THEN
        RAISE EXCEPTION 'A chave só pode ser ligada para uma pessoa ativa deste escritório, no papel certo.' USING ERRCODE = 'P0001', HINT = 'chave_sem_destino';
      END IF;
      NEW.updated_by := auth.uid();
    END IF;
    IF TG_OP = 'INSERT' THEN NEW.created_at := now(); END IF;
    NEW.updated_at := now();
    RETURN NEW;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.guard_office_template_margins()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.project_templates t WHERE t.id = NEW.template_id AND t.is_system) THEN
      RAISE EXCEPTION 'Aqui fica só a margem dos modelos do sistema; o modelo do escritório tem a margem nele.'
        USING ERRCODE = 'P0001', HINT = 'so_modelo_do_sistema';
    END IF;
    NEW.updated_at := now();
    NEW.updated_by := auth.uid();
    RETURN NEW;
  END
  $function$;
CREATE OR REPLACE FUNCTION public.guard_plan_feature_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_office uuid;
  BEGIN
    -- Item 305, Bloco 7 (V1-03): criar o que é de plano pago exige a função no plano do escritório.
    -- Só a criação: editar, apagar e ler continuam. O sistema (sem pessoa logada) passa.
    -- Argumentos do gatilho: a função do plano, de onde vem o escritório ('office_id' ou 'project_id') e o nome da função na tela.
    IF auth.uid() IS NULL THEN
      RETURN NEW;
    END IF;
    IF TG_ARGV[1] = 'project_id' THEN
      SELECT p.office_id INTO v_office FROM public.projects p WHERE p.id = (to_jsonb(NEW) ->> 'project_id')::uuid;
    ELSE
      v_office := (to_jsonb(NEW) ->> 'office_id')::uuid;
    END IF;
    IF v_office IS NOT NULL AND NOT public.office_plan_has(v_office, TG_ARGV[0]) THEN
      RAISE EXCEPTION 'Esta função não está no plano do escritório: %.', TG_ARGV[2]
        USING ERRCODE = 'P0001', HINT = 'fora_do_plano';
    END IF;
    RETURN NEW;
  END
  $function$;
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
    -- Item 305, Bloco 34 (valor/hora por período): a sincronia do histórico grava só o valor de hoje em profiles.valor_hora
    IF current_setting('app.valor_hora_sync', true) = 'on'
       AND (to_jsonb(NEW) - 'valor_hora' - 'updated_at') = (to_jsonb(OLD) - 'valor_hora' - 'updated_at') THEN RETURN NEW; END IF;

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
        RAISE EXCEPTION 'Você não pode alterar o telefone nem a data de nascimento de outra pessoa.';
      END IF;
    END IF;

    IF NEW.role IS DISTINCT FROM OLD.role THEN
      IF v_self THEN RAISE EXCEPTION 'Você não pode alterar o seu próprio papel'; END IF;
      IF COALESCE(v_role, '') NOT IN ('owner', 'admin') THEN RAISE EXCEPTION 'Você não pode alterar papéis.'; END IF;
      IF NOT (public.caller_can_manage_role(OLD.role) AND public.caller_can_manage_role(NEW.role)) THEN
        RAISE EXCEPTION 'Sem permissão para atribuir este papel';
      END IF;
    END IF;

    IF NEW.is_active IS DISTINCT FROM OLD.is_active OR NEW.archived_at IS DISTINCT FROM OLD.archived_at THEN
      IF v_self THEN RAISE EXCEPTION 'Você não pode arquivar ou reativar a própria conta'; END IF;
    END IF;

    IF to_jsonb(NEW) -> 'is_pending' IS DISTINCT FROM to_jsonb(OLD) -> 'is_pending'
       AND COALESCE(v_role, '') NOT IN ('owner', 'admin') THEN
      RAISE EXCEPTION 'Você não pode alterar o convite.';
    END IF;

    -- Item 305, Bloco 33 (V1-31): os próprios dados de gestão — o Sócio Titular e o Sócio-administrador com a chave
    IF v_self AND NOT public.caller_can_manage_role(OLD.role)
       AND (NEW.valor_hora IS DISTINCT FROM OLD.valor_hora
            OR NEW.work_capacity IS DISTINCT FROM OLD.work_capacity
            OR NEW.dias_trabalho IS DISTINCT FROM OLD.dias_trabalho
            OR NEW.exit_warning_enabled IS DISTINCT FROM OLD.exit_warning_enabled
            OR NEW.exit_warning_interval_min IS DISTINCT FROM OLD.exit_warning_interval_min) THEN
      RAISE EXCEPTION 'Você não pode alterar os próprios dados de gestão.';
    END IF;

    RETURN NEW;
  END $function$;
CREATE OR REPLACE FUNCTION public.guard_projects_gestao_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
    DECLARE
      v_campos text;
    BEGIN
      -- Item 305, Bloco 8 (V1-09): o Coordenador edita as informações do projeto; arquivar, marcar perdido, o ciclo, o funil,
      -- o cliente, a categoria, o Valor Contratado, a margem, o modelo, o progresso e o escritório são só da gestão.
      -- Passam: o sistema (sem pessoa logada), as funções do banco que rodam como o dono (o progresso) e a gestão.
      -- Roda como quem chama (sem SECURITY DEFINER), para saber se a alteração veio da API ou de uma função do banco.
      IF auth.uid() IS NULL OR current_user NOT IN ('authenticated', 'anon')
         OR public.has_role(ARRAY['owner', 'admin', 'manager']) THEN
        RETURN NEW;
      END IF;
      SELECT string_agg(x.rotulo, ', ' ORDER BY x.ordem) INTO v_campos
        FROM (VALUES
          (1, 'arquivar ou desarquivar', NEW.archived IS DISTINCT FROM OLD.archived),
          (2, 'marcar ou desmarcar como perdido', NEW.lost IS DISTINCT FROM OLD.lost OR NEW.lost_at IS DISTINCT FROM OLD.lost_at),
          (3, 'o status (o ciclo do projeto)', NEW.status IS DISTINCT FROM OLD.status),
          (4, 'a etapa do funil', NEW.stage IS DISTINCT FROM OLD.stage OR NEW.current_stage IS DISTINCT FROM OLD.current_stage
                                   OR NEW.stage_order IS DISTINCT FROM OLD.stage_order),
          (5, 'o cliente', NEW.client_id IS DISTINCT FROM OLD.client_id OR NEW.cliente_id IS DISTINCT FROM OLD.cliente_id),
          (6, 'a categoria', NEW.category_id IS DISTINCT FROM OLD.category_id OR NEW.categoria_id IS DISTINCT FROM OLD.categoria_id),
          (7, 'o Valor Contratado', NEW.budget IS DISTINCT FROM OLD.budget),
          (8, 'a margem esperada', NEW.expected_margin IS DISTINCT FROM OLD.expected_margin),
          (9, 'o modelo de processo', NEW.template_id IS DISTINCT FROM OLD.template_id
                                       OR NEW.origin_template_id IS DISTINCT FROM OLD.origin_template_id),
          (10, 'o progresso', NEW.progress IS DISTINCT FROM OLD.progress),
          (11, 'o escritório ou quem criou', NEW.id IS DISTINCT FROM OLD.id OR NEW.office_id IS DISTINCT FROM OLD.office_id
                                              OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.created_at IS DISTINCT FROM OLD.created_at)
        ) AS x(ordem, rotulo, mudou)
       WHERE x.mudou;
      IF v_campos IS NOT NULL THEN
        RAISE EXCEPTION 'Você não pode mudar isto no projeto: %.', v_campos
          USING ERRCODE = 'P0001', HINT = 'so_gestao';
      END IF;
      RETURN NEW;
    END
    $function$;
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
      RAISE EXCEPTION 'O escritório já tem um titular. Para trocar, use "Transferir titularidade".'
        USING ERRCODE = '23505';
    END IF;
    RETURN NEW;
  END $function$;
CREATE OR REPLACE FUNCTION public.guard_somente_leitura()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    -- Item 305, Bloco 19 (V1-01, decisão do Pedro de 07/11/2026): escritório em somente leitura (licença vencida, suspensa ou
    -- cancelada — plan_resolve) não cria, não altera e não apaga nada. Passam: o sistema (sem pessoa logada); o que um gatilho
    -- grava por conta de outra gravação (pg_trigger_depth() > 1); parar um cronômetro ligado (o fim e a duração, e só isso);
    -- encerrar o dia (fechar o dia aberto — encerrar ou pausar — e encerrar a partir da pausa; reabrir e iniciar, não);
    -- a ordem da Central da própria pessoa (profiles.task_center_order). Notificações e preferências pessoais não têm esta
    -- trava. O argumento diz por onde a linha chega ao escritório.
    DECLARE
      v_row    jsonb;
      v_old    jsonb;
      v_office uuid;
      v_chave  text;
      v_ro     text;
    BEGIN
      IF auth.uid() IS NULL OR pg_trigger_depth() > 1 THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        RETURN NEW;
      END IF;
      IF TG_OP = 'DELETE' THEN v_row := to_jsonb(OLD); ELSE v_row := to_jsonb(NEW); END IF;
      IF TG_OP = 'UPDATE' THEN v_old := to_jsonb(OLD); END IF;

      CASE TG_ARGV[0]
        WHEN 'office_id' THEN v_office := (v_row ->> 'office_id')::uuid;
        WHEN 'id' THEN v_office := (v_row ->> 'id')::uuid;
        WHEN 'project_id' THEN
          SELECT p.office_id INTO v_office FROM public.projects p WHERE p.id = (v_row ->> 'project_id')::uuid;
        WHEN 'task_id' THEN
          SELECT t.office_id INTO v_office FROM public.project_tasks t WHERE t.id = (v_row ->> 'task_id')::uuid;
        WHEN 'construction_template_id' THEN
          SELECT c.office_id INTO v_office FROM public.construction_templates c WHERE c.id = (v_row ->> 'construction_template_id')::uuid;
        WHEN 'template_column_id' THEN
          SELECT c.office_id INTO v_office FROM public.project_columns c WHERE c.id = (v_row ->> 'template_column_id')::uuid;
        WHEN 'template_task_id' THEN
          SELECT c.office_id INTO v_office FROM public.project_template_tasks t JOIN public.project_columns c ON c.id = t.template_column_id
           WHERE t.id = (v_row ->> 'template_task_id')::uuid;
        WHEN 'meta_id' THEN
          SELECT m.office_id INTO v_office FROM public.metas_financeiras m WHERE m.id = (v_row ->> 'meta_id')::uuid;
        ELSE v_office := NULL;
      END CASE;
      IF v_office IS NULL THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        RETURN NEW;
      END IF;

      -- o escritório está em somente leitura? (uma conta por escritório e por transação)
      v_chave := 'tramo.somente_leitura_' || replace(v_office::text, '-', '');
      v_ro := nullif(current_setting(v_chave, true), '');
      IF v_ro IS NULL THEN
        v_ro := CASE WHEN public.plan_resolve(v_office) ->> 'effective_status' = 'read_only' THEN 'sim' ELSE 'não' END;
        PERFORM set_config(v_chave, v_ro, true);
      END IF;
      IF v_ro = 'não' THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        RETURN NEW;
      END IF;

      -- as exceções da decisão: parar um cronômetro ligado; encerrar o dia; a ordem da Central da própria pessoa
      IF TG_TABLE_NAME = 'task_time_logs' AND TG_OP = 'UPDATE'
         AND v_old ->> 'end_time' IS NULL AND v_row ->> 'end_time' IS NOT NULL
         AND (v_row - ARRAY['end_time', 'duration_minutes', 'updated_at', 'updated_by']) = (v_old - ARRAY['end_time', 'duration_minutes', 'updated_at', 'updated_by']) THEN
        RETURN NEW;
      END IF;
      IF TG_TABLE_NAME = 'work_shifts' AND TG_OP = 'UPDATE'
         AND ((v_old ->> 'ended_at' IS NULL AND v_row ->> 'ended_at' IS NOT NULL
               AND (v_row - ARRAY['ended_at', 'ended_reason', 'updated_by']) = (v_old - ARRAY['ended_at', 'ended_reason', 'updated_by']))
           OR (v_old ->> 'ended_reason' = 'pause' AND v_row ->> 'ended_reason' = 'end'
               AND (v_row - ARRAY['ended_reason', 'updated_by']) = (v_old - ARRAY['ended_reason', 'updated_by']))) THEN
        RETURN NEW;
      END IF;
      IF TG_TABLE_NAME = 'profiles' AND TG_OP = 'UPDATE' AND (v_row ->> 'id')::uuid = auth.uid()
         AND (v_row - ARRAY['task_center_order', 'updated_at']) = (v_old - ARRAY['task_center_order', 'updated_at']) THEN
        RETURN NEW;
      END IF;

      RAISE EXCEPTION 'Escritório em somente leitura: regularize a assinatura para voltar a gravar.'
        USING ERRCODE = 'P0001', HINT = 'somente_leitura';
    END
    $function$;
CREATE OR REPLACE FUNCTION public.guard_template_column_office()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    DECLARE
      v_is_system boolean;
      v_office    uuid;
    BEGIN
      -- Item 305, Bloco 11 (V1-27): fase de modelo só num modelo do próprio escritório. O modelo do sistema não ganha fase
      -- pela API (ela entraria nos projetos novos de outros escritórios). Fase de projeto ou de setor (sem modelo) e o
      -- sistema (sem pessoa logada: SQL Editor, carga da migração) passam.
      IF NEW.template_id IS NULL OR auth.uid() IS NULL THEN
        RETURN NEW;
      END IF;
      SELECT t.is_system, t.office_id INTO v_is_system, v_office FROM public.project_templates t WHERE t.id = NEW.template_id;
      IF v_is_system IS TRUE THEN
        RAISE EXCEPTION 'Modelo do sistema não se altera: duplique e edite a cópia.'
          USING ERRCODE = '42501', HINT = 'modelo_do_sistema';
      END IF;
      IF v_office IS DISTINCT FROM NEW.office_id THEN
        RAISE EXCEPTION 'Esta etapa só pode ser criada num modelo do próprio escritório.' USING ERRCODE = '42501';
      END IF;
      RETURN NEW;
    END
    $function$;
CREATE OR REPLACE FUNCTION public.guard_time_log_update()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
  DECLARE current_revision INTEGER;
  BEGIN
    NEW.updated_at := now();
    -- Item 309 (Bloco 15): a tarefa e o setor do lançamento só mudam quando a tarefa de setor é excluída — a guarda de
    -- antes de apagar tarefa marca a tarefa na sessão (tramo.horas_para_o_setor) e passa as horas para o setor
    IF (NEW.task_id IS DISTINCT FROM OLD.task_id OR NEW.setor_id IS DISTINCT FROM OLD.setor_id OR NEW.tarefa_nome IS DISTINCT FROM OLD.tarefa_nome)
       AND NOT (NEW.task_id IS NULL AND OLD.task_id IS NOT NULL
                AND OLD.task_id::text = coalesce(current_setting('tramo.horas_para_o_setor', true), '')) THEN
      RAISE EXCEPTION 'Tarefa, pessoa, escritório, tipo e autoria do lançamento não podem ser alterados';
    END IF;
    IF NEW.user_id    IS DISTINCT FROM OLD.user_id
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
  END;
  $function$;
CREATE OR REPLACE FUNCTION public.guard_white_label()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DECLARE
    -- vazio ('' ou só espaços) conta como sem logo e como a cor padrão; a cor é comparada em maiúsculas
    v_logo_nova   text := nullif(btrim(NEW.logo_url), '');
    v_logo_antiga text := nullif(btrim(OLD.logo_url), '');
    v_cor_nova    text := upper(coalesce(nullif(btrim(NEW.primary_color), ''), '#2C8EA9'));
    v_cor_antiga  text := upper(coalesce(nullif(btrim(OLD.primary_color), ''), '#2C8EA9'));
  BEGIN
    -- Item 305, Bloco 7 (V1-03): pôr logo ou trocar a cor do escritório exige o Premium (white_label).
    -- Tirar a logo e voltar à cor padrão (#2C8EA9) continuam livres. O sistema (sem pessoa logada) passa.
    IF auth.uid() IS NULL THEN
      RETURN NEW;
    END IF;
    IF ((v_logo_nova IS NOT NULL AND v_logo_nova IS DISTINCT FROM v_logo_antiga)
        OR (v_cor_nova <> v_cor_antiga AND v_cor_nova <> '#2C8EA9'))
       AND NOT public.office_plan_has(NEW.id, 'white_label') THEN
      RAISE EXCEPTION 'Logo e cor do escritório não estão no plano do escritório.'
        USING ERRCODE = 'P0001', HINT = 'fora_do_plano';
    END IF;
    RETURN NEW;
  END
  $function$;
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
        IF v_self AND NOT public.caller_can_manage_role(v_role) THEN   -- Item 305, Bloco 33 (V1-31): o Titular e o Sócio-administrador com a chave
          RAISE EXCEPTION 'Você não pode ajustar o próprio ponto.';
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
        IF v_self AND NOT public.caller_can_manage_role(v_role) THEN   -- Item 305, Bloco 33 (V1-31): o Titular e o Sócio-administrador com a chave
          RAISE EXCEPTION 'Você não pode ajustar o próprio ponto.';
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
CREATE OR REPLACE FUNCTION public.guest_portal_allows(p_project_id uuid, p_feature text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    -- Item 305, Bloco 10 (V1-02): o convidado só lê e grava no projeto o que o plano do escritório do projeto tem.
    -- Passa quando a linha não é de projeto, quando quem chama não é convidado ativo deste projeto, quando é da equipe
    -- do escritório do projeto, ou quando o plano tem o portal do convite (cliente ou construtor) e, se pedida, a função
    -- (arquivos, recibos ou obra no portal).
    SELECT p_project_id IS NULL
        OR NOT EXISTS (SELECT 1 FROM public.project_guests g
                        WHERE g.project_id = p_project_id AND g.user_id = auth.uid() AND g.status = 'active')
        OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = p_project_id AND p.office_id = public.get_my_office_id())
        OR EXISTS (SELECT 1 FROM public.project_guests g JOIN public.projects p ON p.id = g.project_id
                    WHERE g.project_id = p_project_id AND g.user_id = auth.uid() AND g.status = 'active'
                      AND public.office_plan_has(p.office_id, CASE g.access_level WHEN 'builder' THEN 'builder_portal' ELSE 'client_portal' END)
                      AND (p_feature IS NULL OR public.office_plan_has(p.office_id, p_feature)));
  $function$;
-- protegido do FireDAC (chaves, exclamacao ou e-comercial; recomposto por chr()): CREATE OR REPLACE FUNCTION public.guest_portal_allows_object(p_bucket text, p_name text)
DO $mig$ BEGIN EXECUTE replace(replace(replace(replace($src$CREATE OR REPLACE FUNCTION public.guest_portal_allows_object(p_bucket text, p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    -- Item 305, Bloco 10 (V1-02): o mesmo para os arquivos do portal no armazenamento (a primeira pasta é o projeto).
    -- project-files: os arquivos pedem "Arquivos no portal"; as fotos dos eletros (pasta itens) pedem só o portal.
    -- construction_media: as fotos do diário pedem "Obra no portal". Outro balde, ou caminho que não é de projeto, passa.
    SELECT CASE
      WHEN p_bucket IS NULL OR p_bucket NOT IN ('project-files', 'construction_media') THEN true
      WHEN split_part(p_name, '/', 1) @@EX@@~ '^[0-9a-fA-F]@@LB@@8@@RB@@-[0-9a-fA-F]@@LB@@4@@RB@@-[0-9a-fA-F]@@LB@@4@@RB@@-[0-9a-fA-F]@@LB@@4@@RB@@-[0-9a-fA-F]@@LB@@12@@RB@@$' THEN true
      WHEN p_bucket = 'construction_media' THEN public.guest_portal_allows(split_part(p_name, '/', 1)::uuid, 'portal_construction')
      WHEN split_part(p_name, '/', 2) = 'itens' AND split_part(p_name, '/', 3) <> '' THEN public.guest_portal_allows(split_part(p_name, '/', 1)::uuid)
      ELSE public.guest_portal_allows(split_part(p_name, '/', 1)::uuid, 'portal_files')
    END;
  $function$
$src$, '@@LB@@', chr(123)), '@@RB@@', chr(125)), '@@EX@@', chr(33)), '@@AM@@', chr(38)); END $mig$;
CREATE OR REPLACE FUNCTION public.has_role(allowed_roles text[])
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DECLARE
    user_role text;
  BEGIN
    -- Item 305, Bloco 9 (V1-28): pessoa arquivada fica sem papel. Quem está logado e não tem papel recebe false (e não
    -- nulo), para "IF NOT has_role(...)" barrar; o sistema (sem pessoa logada) continua com nulo, como antes.
    IF auth.uid() IS NULL THEN
      RETURN NULL;
    END IF;
    SELECT role INTO user_role FROM public.profiles WHERE id = auth.uid() AND is_active IS NOT FALSE;
    RETURN COALESCE(user_role = ANY(allowed_roles), false);
  END
  $function$;
CREATE OR REPLACE FUNCTION public.is_portal_guest()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    -- Item 305, Bloco 10 (V1-02): quem chama tem algum convite ativo do portal? Quem não tem (a equipe) passa direto
    -- pelas regras do plano do portal: a pergunta é feita uma vez por consulta, não linha a linha.
    SELECT EXISTS (SELECT 1 FROM public.project_guests WHERE user_id = auth.uid() AND status = 'active');
  $function$;
CREATE OR REPLACE FUNCTION public.member_can_read_project(p_project_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT p_project_id IS NOT NULL AND auth.uid() IS NOT NULL AND (
      public.is_project_team_member(p_project_id)
      OR EXISTS (
        SELECT 1 FROM public.project_tasks t
         WHERE t.project_id = p_project_id
           AND (t.assignee_id = auth.uid()
                OR EXISTS (SELECT 1 FROM public.task_collaborators c WHERE c.task_id = t.id AND c.user_id = auth.uid())
                OR EXISTS (SELECT 1 FROM public.task_checklists k WHERE k.task_id = t.id AND k.assignee_id = auth.uid())
                OR EXISTS (SELECT 1 FROM public.task_followers f WHERE f.task_id = t.id AND f.user_id = auth.uid()))));
  $function$;
CREATE OR REPLACE FUNCTION public.office_birthdays()
 RETURNS TABLE(id uuid, full_name text, birth_day integer, birth_month integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    -- os aniversários da equipe para todos do escritório: só o dia e o mês (sem o ano), das pessoas ativas e não arquivadas
    SELECT p.id, p.full_name, extract(day FROM p.data_nascimento)::integer, extract(month FROM p.data_nascimento)::integer
      FROM public.profiles p
     WHERE p.office_id = public.get_my_office_id()
       AND p.is_active IS NOT FALSE AND p.archived_at IS NULL
       AND p.data_nascimento IS NOT NULL;
  $function$;
CREATE OR REPLACE FUNCTION public.personal_card_set_done(p_card uuid, p_done boolean, p_hoje date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_c    public.personal_board_cards%ROWTYPE;
    v_s    public.personal_board_series%ROWTYPE;
    v_hoje date := coalesce(p_hoje, current_date);
    v_prox date;
    v_col  uuid;
    v_pos  integer;
    v_novo uuid;
  BEGIN
    SELECT * INTO v_c FROM public.personal_board_cards WHERE id = p_card FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Cartão não encontrado.' USING ERRCODE = 'P0002';
    END IF;
    IF NOT p_done THEN
      UPDATE public.personal_board_cards SET done_at = NULL WHERE id = p_card AND done_at IS NOT NULL;
      RETURN jsonb_build_object('done', false);
    END IF;
    IF v_c.done_at IS NOT NULL THEN
      RETURN jsonb_build_object('done', true);
    END IF;
    UPDATE public.personal_board_cards SET done_at = now() WHERE id = p_card;
    IF v_c.series_id IS NULL THEN
      RETURN jsonb_build_object('done', true);
    END IF;
    SELECT * INTO v_s FROM public.personal_board_series WHERE id = v_c.series_id FOR UPDATE;
    IF NOT FOUND OR NOT v_s.active
       OR EXISTS (SELECT 1 FROM public.personal_board_cards c WHERE c.series_id = v_s.id AND c.occurrence > v_c.occurrence) THEN
      RETURN jsonb_build_object('done', true);
    END IF;
    v_prox := public.personal_repeat_next(coalesce(v_c.due_date, v_hoje), v_s.frequency, v_s.anchor_day);
    WHILE v_prox < v_hoje LOOP
      v_prox := public.personal_repeat_next(v_prox, v_s.frequency, v_s.anchor_day);
    END LOOP;
    IF (v_s.end_type = 'until_date' AND v_prox > v_s.end_date) OR (v_s.end_type = 'after_count' AND v_s.created_count >= v_s.end_count) THEN
      UPDATE public.personal_board_series SET active = false WHERE id = v_s.id;
      RETURN jsonb_build_object('done', true, 'ended', true);
    END IF;
    SELECT c.id INTO v_col FROM public.personal_board_columns c WHERE c.user_id = v_c.user_id ORDER BY c.position, c.created_at, c.id LIMIT 1;
    SELECT coalesce(max(c.position), -1) + 1 INTO v_pos FROM public.personal_board_cards c WHERE c.column_id = v_col;
    INSERT INTO public.personal_board_cards (user_id, column_id, title, note, due_date, start_time, end_time, color, position, checklist, series_id, occurrence)
    VALUES (v_c.user_id, v_col, v_c.title, v_c.note, v_prox, v_c.start_time, v_c.end_time, v_c.color, v_pos,
            coalesce((SELECT jsonb_agg(CASE WHEN jsonb_typeof(e.v) = 'object' THEN e.v || jsonb_build_object('done', false) ELSE e.v END ORDER BY e.n)
                        FROM jsonb_array_elements(v_c.checklist) WITH ORDINALITY AS e(v, n)), '[]'::jsonb),
            v_s.id, coalesce(v_c.occurrence, 1) + 1)
    RETURNING id INTO v_novo;
    UPDATE public.personal_board_series SET created_count = created_count + 1 WHERE id = v_s.id;
    RETURN jsonb_build_object('done', true, 'next_date', v_prox, 'next_card', v_novo);
  END
  $function$;
CREATE OR REPLACE FUNCTION public.personal_repeat_next(p_dia date, p_frequency text, p_anchor smallint)
 RETURNS date
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
    SELECT CASE p_frequency
             WHEN 'daily' THEN p_dia + 1
             WHEN 'weekly' THEN p_dia + 7
             ELSE (date_trunc('month', p_dia) + interval '1 month')::date
                  + (least(p_anchor::integer, extract(day FROM date_trunc('month', p_dia) + interval '2 month' - interval '1 day')::integer) - 1)
           END
  $function$;
-- protegido do FireDAC (chaves, exclamacao ou e-comercial; recomposto por chr()): CREATE OR REPLACE FUNCTION public.plan_resolve(p_office_id uuid)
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
  v_teste    timestamptz;    -- fim do teste
  v_carencia timestamptz;    -- fim da carência
  v_features jsonb;
  v_limits   jsonb;
BEGIN
  IF p_office_id IS NULL THEN RETURN NULL; END IF;
  -- os números e o plano do teste vêm da tabela plan_settings (nunca escritos aqui)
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
    ELSIF v_status = 'past_due' THEN                    -- quem já paga: carência a contar do aviso de falha
      v_carencia := v_lic.status_changed_at + make_interval(days => v_dias_carencia);
      v_efetivo  := CASE WHEN now() < v_carencia THEN 'past_due' ELSE 'read_only' END;
    ELSIF v_status = 'trial' THEN                       -- teste dado pela plataforma: acabou sem assinar → somente leitura, sem carência
      v_teste   := COALESCE(v_lic.trial_ends_at, v_lic.valid_until);
      v_efetivo := CASE WHEN v_teste IS NOT NULL AND v_teste <= now() THEN 'read_only' ELSE 'trial' END;
    ELSIF v_lic.valid_until IS NOT NULL AND v_lic.valid_until < now() THEN
      v_carencia := v_lic.valid_until + make_interval(days => v_dias_carencia);   -- venceu sem aviso novo: carência a contar do vencimento
      v_efetivo  := CASE WHEN now() < v_carencia THEN 'past_due' ELSE 'read_only' END;
    ELSE
      v_efetivo := 'active';
    END IF;
  ELSE
    -- sem licença: teste grátis a contar da criação do escritório; acabou sem assinar → somente leitura (nada é apagado)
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
    v_limits := v_limits || jsonb_build_object('max_users', v_lic.users_total);   -- usuários: o da licença (já com os pacotes)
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
CREATE OR REPLACE FUNCTION public.profile_private(p_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS TABLE(id uuid, valor_hora numeric, phone text, data_nascimento date, exit_warning_enabled boolean, exit_warning_interval_min integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    -- o valor/hora, o telefone, a data de nascimento e o aviso de saída: a própria pessoa (só a linha dela) e a gestão (o
    -- escritório inteiro, inclusive arquivados); p_ids filtra; quem não é do escritório (ou está arquivado) não recebe nada
    SELECT p.id, p.valor_hora, p.phone, p.data_nascimento, p.exit_warning_enabled, p.exit_warning_interval_min
      FROM public.profiles p
     WHERE p.office_id = public.get_my_office_id()
       AND (p_ids IS NULL OR p.id = ANY (p_ids))
       AND (p.id = auth.uid() OR public.has_role(ARRAY['owner', 'admin', 'manager']));
  $function$;
CREATE OR REPLACE FUNCTION public.project_guest_authors(p_project_id uuid)
 RETURNS TABLE(user_id uuid, name text, kind text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    -- Item 263 (#37): nome e tipo dos autores das notas do diário de obra de um projeto. Item 305, Bloco 14 (V1-28b): a
    -- equipe entra pelo escritório de quem chama (get_my_office_id: a pessoa arquivada fica de fora) e o convidado só com
    -- a obra no plano do escritório do projeto (portal_construction), como as notas do diário.
    WITH allowed AS (
      SELECT 1
        FROM public.projects pr
       WHERE pr.id = p_project_id AND pr.office_id = public.get_my_office_id()
      UNION ALL
      SELECT 1
        FROM public.project_guests g
       WHERE g.project_id = p_project_id AND g.user_id = auth.uid() AND g.status = 'active'
         AND public.guest_portal_allows(p_project_id, 'portal_construction')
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
      RAISE EXCEPTION 'Você não pode reabrir o projeto.' USING ERRCODE = '42501';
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
      RAISE EXCEPTION 'Você não pode recolher o projeto.' USING ERRCODE = '42501';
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
-- protegido do FireDAC (chaves, exclamacao ou e-comercial; recomposto por chr()): CREATE OR REPLACE FUNCTION public.save_construction_template(p_template_id uuid, p_name text, p_stag
DO $mig$ BEGIN EXECUTE replace(replace(replace(replace($src$CREATE OR REPLACE FUNCTION public.save_construction_template(p_template_id uuid, p_name text, p_stages jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_office uuid := public.get_my_office_id();
    v_lista  jsonb;
    v_ids    uuid[];
    v_n      integer;
  BEGIN
    IF v_office IS NULL OR NOT coalesce(public.has_role(ARRAY['owner', 'admin', 'manager']), false) THEN
      RAISE EXCEPTION 'Você não pode alterar o roteiro.' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.construction_templates WHERE id = p_template_id AND office_id = v_office) THEN
      RAISE EXCEPTION 'Roteiro não encontrado.' USING ERRCODE = '42501';
    END IF;
    IF btrim(coalesce(p_name, '')) = '' THEN
      RAISE EXCEPTION 'O nome do roteiro não pode estar vazio.';
    END IF;
    IF jsonb_typeof(p_stages) IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'As etapas enviadas não são uma lista.';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_stages) AS e WHERE btrim(coalesce(e ->> 'name', '')) = '') THEN
      RAISE EXCEPTION 'Toda etapa precisa de um nome.';
    END IF;
    -- a lista limpa: o id só quando é um id de verdade (sem ele, a etapa é nova), o nome sem os espaços das pontas, a posição
    SELECT jsonb_agg(jsonb_build_object(
             'id', CASE WHEN (x.e ->> 'id') ~* '^[0-9a-f]@@LB@@8@@RB@@-[0-9a-f]@@LB@@4@@RB@@-[0-9a-f]@@LB@@4@@RB@@-[0-9a-f]@@LB@@4@@RB@@-[0-9a-f]@@LB@@12@@RB@@$' THEN x.e ->> 'id' END,
             'name', btrim(x.e ->> 'name'),
             'pos', x.o - 1) ORDER BY x.o)
      INTO v_lista
      FROM jsonb_array_elements(p_stages) WITH ORDINALITY AS x(e, o);
    v_lista := coalesce(v_lista, '[]'::jsonb);
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_lista) AS e
                 JOIN public.construction_template_stages s ON s.id = (e ->> 'id')::uuid
                WHERE s.construction_template_id <> p_template_id) THEN
      RAISE EXCEPTION 'Esta etapa é de outro roteiro.' USING ERRCODE = '42501';
    END IF;

    UPDATE public.construction_templates SET name = btrim(p_name), updated_at = now()
     WHERE id = p_template_id AND office_id = v_office;
    -- as etapas que ficam: as da lista que já são deste roteiro
    SELECT array_agg(s.id) INTO v_ids
      FROM jsonb_array_elements(v_lista) AS e
      JOIN public.construction_template_stages s ON s.id = (e ->> 'id')::uuid AND s.construction_template_id = p_template_id;
    DELETE FROM public.construction_template_stages
     WHERE construction_template_id = p_template_id AND (v_ids IS NULL OR id <> ALL (v_ids));
    UPDATE public.construction_template_stages s
       SET name = e ->> 'name', order_index = (e ->> 'pos')::integer
      FROM jsonb_array_elements(v_lista) AS e
     WHERE s.construction_template_id = p_template_id AND s.id = (e ->> 'id')::uuid;
    INSERT INTO public.construction_template_stages (construction_template_id, name, order_index)
    SELECT p_template_id, e ->> 'name', (e ->> 'pos')::integer
      FROM jsonb_array_elements(v_lista) AS e
     WHERE e ->> 'id' IS NULL OR NOT ((e ->> 'id')::uuid = ANY (coalesce(v_ids, '@@LB@@@@RB@@'::uuid[])))
     ORDER BY (e ->> 'pos')::integer;
    SELECT count(*) INTO v_n FROM public.construction_template_stages WHERE construction_template_id = p_template_id;
    RETURN v_n;
  END
  $function$
$src$, '@@LB@@', chr(123)), '@@RB@@', chr(125)), '@@EX@@', chr(33)), '@@AM@@', chr(38)); END $mig$;
-- protegido do FireDAC (chaves, exclamacao ou e-comercial; recomposto por chr()): CREATE OR REPLACE FUNCTION public.save_crm_funnel(p_stages jsonb, p_moves jsonb DEFAULT '[]'::jsonb)
DO $mig$ BEGIN EXECUTE replace(replace(replace(replace($src$CREATE OR REPLACE FUNCTION public.save_crm_funnel(p_stages jsonb, p_moves jsonb DEFAULT '[]'::jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
  DECLARE
    v_office uuid := public.get_my_office_id();
    v_moves  jsonb := coalesce(p_moves, '[]'::jsonb);
    v_stages jsonb;
    v_i      integer;
    v_de     text;
    v_para   text;
    v_n      integer;
    v_total  integer := 0;
  BEGIN
    IF v_office IS NULL OR NOT coalesce(public.has_role(ARRAY['owner', 'admin', 'manager']), false) THEN
      RAISE EXCEPTION 'Você não pode alterar o funil.' USING ERRCODE = '42501';
    END IF;
    IF jsonb_typeof(p_stages) IS DISTINCT FROM 'array' OR jsonb_typeof(v_moves) IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'O funil enviado não é uma lista.';
    END IF;
    -- as etapas como a tela grava (crmFunnelService.saveStages): só os textos, sem os espaços das pontas, sem as vazias
    SELECT coalesce(jsonb_agg(btrim(x.e #>> '@@LB@@@@RB@@') ORDER BY x.o), '[]'::jsonb) INTO v_stages
      FROM jsonb_array_elements(p_stages) WITH ORDINALITY AS x(e, o)
     WHERE jsonb_typeof(x.e) = 'string' AND btrim(x.e #>> '@@LB@@@@RB@@') <> '';
    IF jsonb_array_length(v_stages) = 0 THEN
      RAISE EXCEPTION 'O funil precisa de pelo menos uma etapa.';
    END IF;
    IF (SELECT count(DISTINCT lower(s)) FROM jsonb_array_elements_text(v_stages) AS s) < jsonb_array_length(v_stages) THEN
      RAISE EXCEPTION 'Cada etapa do funil precisa de um nome diferente.';
    END IF;
    -- as mudanças: a etapa de agora tem de estar no funil; uma etapa que recebe propostas não pode sair depois (duas etapas
    -- trocando de nome entre si misturariam as propostas — a tela pede para fazer em dois passos)
    FOR v_i IN 0 .. jsonb_array_length(v_moves) - 1 LOOP
      v_de := btrim(v_moves -> v_i ->> 'de');
      v_para := btrim(v_moves -> v_i ->> 'para');
      IF coalesce(v_de, '') = '' OR coalesce(v_para, '') = '' THEN
        RAISE EXCEPTION 'Cada mudança precisa da etapa de antes e da de agora.';
      END IF;
      IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements_text(v_stages) AS s WHERE lower(s) = lower(v_para)) THEN
        RAISE EXCEPTION 'A etapa "%" não está no funil.', v_para;
      END IF;
      IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_moves) WITH ORDINALITY AS m(e, o)
                  WHERE m.o > v_i + 1 AND lower(btrim(m.e ->> 'de')) = lower(v_para)) THEN
        RAISE EXCEPTION 'Duas etapas trocaram de nome entre si: renomeie uma de cada vez.';
      END IF;
    END LOOP;

    INSERT INTO public.office_crm_funnel (office_id, stages, updated_by, updated_at)
    VALUES (v_office, v_stages, auth.uid(), now())
    ON CONFLICT (office_id) DO UPDATE
      SET stages = EXCLUDED.stages, updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at;

    -- os projetos da etapa de antes vão para a de agora, sem diferença de maiúsculas (crmFunnelService.moveProposalsStage)
    FOR v_i IN 0 .. jsonb_array_length(v_moves) - 1 LOOP
      UPDATE public.projects SET stage = btrim(v_moves -> v_i ->> 'para')
       WHERE office_id = v_office AND lower(stage) = lower(btrim(v_moves -> v_i ->> 'de'));
      GET DIAGNOSTICS v_n = ROW_COUNT;
      v_total := v_total + v_n;
    END LOOP;
    RETURN v_total;
  END
  $function$
$src$, '@@LB@@', chr(123)), '@@RB@@', chr(125)), '@@EX@@', chr(33)), '@@AM@@', chr(38)); END $mig$;
CREATE OR REPLACE FUNCTION public.set_completed_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
  BEGIN
    -- Item 305, Bloco 17 (V1-24): também a tarefa criada já concluída ganha a data de conclusão (só daqui para frente:
    -- as tarefas que já existem não mudam); a data que a tela manda fica
    IF TG_OP = 'INSERT' THEN
      IF NEW.completed IS TRUE AND NEW.completed_at IS NULL THEN
        NEW.completed_at := NOW();
      END IF;
      RETURN NEW;
    END IF;
    IF NEW.completed = true AND OLD.completed = false THEN
      NEW.completed_at = NOW();
    END IF;
    IF NEW.completed = false THEN
      NEW.completed_at = NULL;
    END IF;
    RETURN NEW;
  END;
  $function$;
CREATE OR REPLACE FUNCTION public.task_in_my_office(p_task_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT EXISTS (
      SELECT 1 FROM public.project_tasks pt
        LEFT JOIN public.projects p ON p.id = pt.project_id
       WHERE pt.id = p_task_id
         AND pt.office_id = public.get_my_office_id()
         AND (p.office_id = public.get_my_office_id() OR pt.project_id IS NULL));
  $function$;
CREATE OR REPLACE FUNCTION public.task_project_titles(p_task_ids uuid[])
 RETURNS TABLE(task_id uuid, project_id uuid, nome text, is_proposal boolean, archived boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    SELECT t.id, p.id,
           coalesce(nullif(btrim(p.nome_project), ''), nullif(btrim(p.title), '')),
           p.status = 'Proposta',
           coalesce(p.archived, false)
      FROM public.project_tasks t
      JOIN public.projects p ON p.id = t.project_id
     WHERE t.id = ANY (p_task_ids)
       AND auth.uid() IS NOT NULL
       AND t.office_id = public.get_my_office_id()
       AND ( public.has_role(ARRAY['owner', 'admin', 'manager']) IS TRUE
             OR t.assignee_id = auth.uid()
             OR t.user_id = auth.uid()
             OR EXISTS (SELECT 1 FROM public.task_collaborators c WHERE c.task_id = t.id AND c.user_id = auth.uid())
             OR public.is_project_team_member(t.project_id) );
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
      RAISE EXCEPTION 'Entre na sua conta para transferir a titularidade.' USING ERRCODE = '42501';
    END IF;
    IF p_old_owner_new_role IS NULL OR p_old_owner_new_role NOT IN ('admin', 'manager', 'team', 'member') THEN
      RAISE EXCEPTION 'Escolha um papel válido para você depois da transferência.' USING ERRCODE = '22023';
    END IF;
    IF p_new_owner IS NULL OR p_new_owner = auth.uid() THEN
      RAISE EXCEPTION 'Escolha outra pessoa do escritório.' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_me FROM public.profiles WHERE id = auth.uid() FOR UPDATE;
    IF NOT FOUND OR v_me.role IS DISTINCT FROM 'owner' OR v_me.is_active IS FALSE OR v_me.office_id IS NULL THEN
      RAISE EXCEPTION 'Só o titular pode transferir a titularidade.' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_new FROM public.profiles WHERE id = p_new_owner FOR UPDATE;
    IF NOT FOUND OR v_new.office_id IS DISTINCT FROM v_me.office_id THEN
      RAISE EXCEPTION 'A pessoa precisa ser do mesmo escritório.' USING ERRCODE = '42501';
    END IF;
    IF v_new.is_active IS FALSE THEN
      RAISE EXCEPTION 'A pessoa precisa estar ativa.' USING ERRCODE = '22023';
    END IF;
    IF v_new.role = 'client' THEN
      RAISE EXCEPTION 'Um cliente não pode ser titular.' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p_new_owner) THEN
      RAISE EXCEPTION 'A pessoa precisa ter conta (convite aceito).' USING ERRCODE = '22023';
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

-- ---- chaves primarias, unicas e checks (47)
ALTER TABLE public.construction_templates ADD CONSTRAINT construction_templates_sistema_check CHECK (((is_system AND (office_id IS NULL) AND (NOT is_default)) OR ((NOT is_system) AND (office_id IS NOT NULL))));
ALTER TABLE public.office_admin_keys ADD CONSTRAINT office_admin_keys_pkey PRIMARY KEY (admin_id);
ALTER TABLE public.office_quote_sectors ADD CONSTRAINT office_quote_sectors_name_check CHECK ((btrim(name) <> ''::text));
ALTER TABLE public.office_quote_sectors ADD CONSTRAINT office_quote_sectors_pkey PRIMARY KEY (id);
ALTER TABLE public.office_sector_meetings ADD CONSTRAINT office_sector_meetings_pkey PRIMARY KEY (id);
ALTER TABLE public.office_sector_meetings ADD CONSTRAINT office_sector_meetings_title_check CHECK ((btrim(title) <> ''::text));
ALTER TABLE public.office_template_margins ADD CONSTRAINT office_template_margins_pkey PRIMARY KEY (office_id, template_id);
ALTER TABLE public.personal_board_cards ADD CONSTRAINT personal_board_cards_checklist_check CHECK (((jsonb_typeof(checklist) = 'array'::text) AND (jsonb_array_length(checklist) <= 100)));
ALTER TABLE public.personal_board_cards ADD CONSTRAINT personal_board_cards_color_check CHECK (((color IS NULL) OR (color = ANY (ARRAY['cinza'::text, 'azul'::text, 'verde'::text, 'amarelo'::text, 'vermelho'::text, 'roxo'::text]))));
ALTER TABLE public.personal_board_cards ADD CONSTRAINT personal_board_cards_horario_check CHECK ((((start_time IS NULL) AND (end_time IS NULL)) OR ((start_time IS NOT NULL) AND (end_time IS NOT NULL) AND (end_time > start_time) AND (due_date IS NOT NULL))));
ALTER TABLE public.personal_board_cards ADD CONSTRAINT personal_board_cards_occurrence_check CHECK (((occurrence IS NULL) OR (occurrence >= 1)));
ALTER TABLE public.personal_board_cards ADD CONSTRAINT personal_board_cards_pkey PRIMARY KEY (id);
ALTER TABLE public.personal_board_cards ADD CONSTRAINT personal_board_cards_title_check CHECK (((btrim(title) <> ''::text) AND (char_length(title) <= 200)));
ALTER TABLE public.personal_board_columns ADD CONSTRAINT personal_board_columns_pkey PRIMARY KEY (id);
ALTER TABLE public.personal_board_columns ADD CONSTRAINT personal_board_columns_title_check CHECK (((btrim(title) <> ''::text) AND (char_length(title) <= 60)));
ALTER TABLE public.personal_board_series ADD CONSTRAINT personal_board_series_anchor_day_check CHECK (((anchor_day >= 1) AND (anchor_day <= 31)));
ALTER TABLE public.personal_board_series ADD CONSTRAINT personal_board_series_check CHECK (((end_type <> 'until_date'::text) OR (end_date IS NOT NULL)));
ALTER TABLE public.personal_board_series ADD CONSTRAINT personal_board_series_check1 CHECK (((end_type <> 'after_count'::text) OR (end_count IS NOT NULL)));
ALTER TABLE public.personal_board_series ADD CONSTRAINT personal_board_series_created_count_check CHECK ((created_count >= 1));
ALTER TABLE public.personal_board_series ADD CONSTRAINT personal_board_series_end_count_check CHECK (((end_count IS NULL) OR (end_count > 0)));
ALTER TABLE public.personal_board_series ADD CONSTRAINT personal_board_series_end_type_check CHECK ((end_type = ANY (ARRAY['never'::text, 'until_date'::text, 'after_count'::text])));
ALTER TABLE public.personal_board_series ADD CONSTRAINT personal_board_series_frequency_check CHECK ((frequency = ANY (ARRAY['daily'::text, 'weekly'::text, 'monthly'::text])));
ALTER TABLE public.personal_board_series ADD CONSTRAINT personal_board_series_pkey PRIMARY KEY (id);
ALTER TABLE public.profile_hourly_rates ADD CONSTRAINT profile_hourly_rates_pkey PRIMARY KEY (id);
ALTER TABLE public.profile_hourly_rates ADD CONSTRAINT profile_hourly_rates_profile_id_vale_a_partir_de_key UNIQUE (profile_id, vale_a_partir_de);
ALTER TABLE public.profile_hourly_rates ADD CONSTRAINT profile_hourly_rates_valor_hora_check CHECK ((valor_hora >= (0)::numeric));
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check CHECK ((role = ANY (ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'team'::text, 'member'::text])));
ALTER TABLE public.project_quote_hidden_sectors ADD CONSTRAINT project_quote_hidden_sectors_pkey PRIMARY KEY (project_id, sector_id);
ALTER TABLE public.project_quote_items ADD CONSTRAINT project_quote_items_description_check CHECK ((btrim(description) <> ''::text));
ALTER TABLE public.project_quote_items ADD CONSTRAINT project_quote_items_pkey PRIMARY KEY (id);
ALTER TABLE public.project_quote_items ADD CONSTRAINT project_quote_items_quantity_check CHECK (((quantity IS NULL) OR (quantity > (0)::numeric)));
ALTER TABLE public.project_quote_items ADD CONSTRAINT project_quote_items_total_check CHECK (((total IS NULL) OR (total > (0)::numeric)));
ALTER TABLE public.project_quote_items ADD CONSTRAINT project_quote_items_unit_price_check CHECK (((unit_price IS NULL) OR (unit_price > (0)::numeric)));
ALTER TABLE public.project_quote_partial_closings ADD CONSTRAINT project_quote_partial_closings_amount_check CHECK ((amount > (0)::numeric));
ALTER TABLE public.project_quote_partial_closings ADD CONSTRAINT project_quote_partial_closings_description_check CHECK ((btrim(description) <> ''::text));
ALTER TABLE public.project_quote_partial_closings ADD CONSTRAINT project_quote_partial_closings_pkey PRIMARY KEY (id);
ALTER TABLE public.project_quotes ADD CONSTRAINT project_quotes_amount_check CHECK (((amount IS NULL) OR (amount > (0)::numeric)));
ALTER TABLE public.project_quotes ADD CONSTRAINT project_quotes_arquivo_com_nome CHECK (((file_path IS NULL) = (file_name IS NULL)));
ALTER TABLE public.project_quotes ADD CONSTRAINT project_quotes_arquivo_na_pasta CHECK (((file_path IS NULL) OR (file_path ~~ ((project_id)::text || '/cotacoes/%'::text))));
ALTER TABLE public.project_quotes ADD CONSTRAINT project_quotes_datas CHECK (((received_on IS NULL) OR (requested_on IS NULL) OR (received_on >= requested_on)));
ALTER TABLE public.project_quotes ADD CONSTRAINT project_quotes_fechada_com_resposta CHECK (((closed_at IS NULL) OR (amount IS NOT NULL) OR (file_path IS NOT NULL)));
ALTER TABLE public.project_quotes ADD CONSTRAINT project_quotes_file_kind_check CHECK (((file_kind IS NULL) OR (file_kind = ANY (ARRAY['pdf'::text, 'imagem'::text, 'planilha'::text, 'documento'::text]))));
ALTER TABLE public.project_quotes ADD CONSTRAINT project_quotes_file_size_check CHECK (((file_size IS NULL) OR (file_size >= 0)));
ALTER TABLE public.project_quotes ADD CONSTRAINT project_quotes_pkey PRIMARY KEY (id);
ALTER TABLE public.project_quotes ADD CONSTRAINT project_quotes_supplier_name_check CHECK ((btrim(supplier_name) <> ''::text));
ALTER TABLE public.project_quotes ADD CONSTRAINT project_quotes_uma_data CHECK (((requested_on IS NOT NULL) OR (received_on IS NOT NULL)));
ALTER TABLE public.task_time_logs ADD CONSTRAINT task_time_logs_tarefa_ou_setor CHECK ((((task_id IS NOT NULL) AND (setor_id IS NULL) AND (tarefa_nome IS NULL)) OR ((task_id IS NULL) AND (setor_id IS NOT NULL))));

-- ---- indices (20)
CREATE UNIQUE INDEX briefings_um_por_projeto ON public.briefings USING btree (project_id) WHERE (project_id IS NOT NULL);
CREATE UNIQUE INDEX construction_templates_padrao_unico ON public.construction_templates USING btree (office_id) WHERE is_default;
CREATE UNIQUE INDEX office_quote_sectors_nome_unico ON public.office_quote_sectors USING btree (office_id, lower(btrim(name)));
CREATE INDEX office_sector_meetings_por_setor ON public.office_sector_meetings USING btree (sector_id, date DESC);
CREATE INDEX personal_board_cards_por_coluna ON public.personal_board_cards USING btree (column_id, "position");
CREATE INDEX personal_board_cards_por_data ON public.personal_board_cards USING btree (user_id, due_date) WHERE (due_date IS NOT NULL);
CREATE INDEX personal_board_cards_por_serie ON public.personal_board_cards USING btree (series_id) WHERE (series_id IS NOT NULL);
CREATE INDEX personal_board_columns_por_pessoa ON public.personal_board_columns USING btree (user_id, "position");
CREATE INDEX personal_board_series_por_pessoa ON public.personal_board_series USING btree (user_id);
CREATE INDEX project_quote_hidden_sectors_por_setor ON public.project_quote_hidden_sectors USING btree (sector_id);
CREATE INDEX project_quote_items_fechados ON public.project_quote_items USING btree (project_id, sector_id, descricao_chave) WHERE (closed_at IS NOT NULL);
CREATE INDEX project_quote_items_por_cotacao ON public.project_quote_items USING btree (quote_id);
CREATE INDEX project_quote_partial_closings_por_cotacao ON public.project_quote_partial_closings USING btree (quote_id);
CREATE INDEX project_quotes_por_fornecedor ON public.project_quotes USING btree (supplier_id);
CREATE INDEX project_quotes_por_projeto ON public.project_quotes USING btree (project_id, sector_id);
CREATE INDEX project_quotes_por_setor ON public.project_quotes USING btree (sector_id);
CREATE UNIQUE INDEX project_quotes_uma_inteira_por_setor ON public.project_quotes USING btree (project_id, sector_id) WHERE (closed_at IS NOT NULL);
CREATE UNIQUE INDEX projects_title_unique_active ON public.projects USING btree (office_id, lower(btrim(title))) WHERE (archived IS NOT TRUE);
CREATE INDEX idx_transaction_categories_supplier ON public.transaction_categories USING btree (supplier_id) WHERE (supplier_id IS NOT NULL);
CREATE UNIQUE INDEX uq_transaction_categories_supplier ON public.transaction_categories USING btree (parent_id, supplier_id) WHERE (supplier_id IS NOT NULL);

-- ---- chaves estrangeiras (55)
ALTER TABLE public.construction_templates ADD CONSTRAINT construction_templates_source_template_id_fkey FOREIGN KEY (source_template_id) REFERENCES construction_templates(id) ON DELETE SET NULL;
ALTER TABLE public.construction_templates ADD CONSTRAINT construction_templates_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.lancamentos ADD CONSTRAINT fk_lancamentos_categoria FOREIGN KEY (categoria_id) REFERENCES transaction_categories(id);
ALTER TABLE public.lancamentos ADD CONSTRAINT fk_lancamentos_cliente FOREIGN KEY (cliente_id) REFERENCES clients(id) ON DELETE SET NULL;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.office_admin_keys ADD CONSTRAINT office_admin_keys_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE public.office_admin_keys ADD CONSTRAINT office_admin_keys_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE public.office_admin_keys ADD CONSTRAINT office_admin_keys_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.office_quote_sectors ADD CONSTRAINT office_quote_sectors_created_by_fkey FOREIGN KEY (created_by) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.office_quote_sectors ADD CONSTRAINT office_quote_sectors_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE public.office_sector_meetings ADD CONSTRAINT office_sector_meetings_created_by_fkey FOREIGN KEY (created_by) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.office_sector_meetings ADD CONSTRAINT office_sector_meetings_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE public.office_sector_meetings ADD CONSTRAINT office_sector_meetings_sector_id_fkey FOREIGN KEY (sector_id) REFERENCES office_sectors(id) ON DELETE CASCADE;
ALTER TABLE public.office_template_margins ADD CONSTRAINT office_template_margins_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE public.office_template_margins ADD CONSTRAINT office_template_margins_template_id_fkey FOREIGN KEY (template_id) REFERENCES project_templates(id) ON DELETE CASCADE;
ALTER TABLE public.office_template_margins ADD CONSTRAINT office_template_margins_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.orcamentos ADD CONSTRAINT fk_orcamentos_categoria FOREIGN KEY (categoria_id) REFERENCES transaction_categories(id);
ALTER TABLE public.orcamentos ADD CONSTRAINT fk_orcamentos_cliente FOREIGN KEY (cliente_id) REFERENCES clients(id) ON DELETE SET NULL;
ALTER TABLE public.personal_board_cards ADD CONSTRAINT personal_board_cards_column_id_fkey FOREIGN KEY (column_id) REFERENCES personal_board_columns(id) ON DELETE CASCADE;
ALTER TABLE public.personal_board_cards ADD CONSTRAINT personal_board_cards_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE public.personal_board_cards ADD CONSTRAINT personal_board_cards_series_id_fkey FOREIGN KEY (series_id) REFERENCES personal_board_series(id) ON DELETE SET NULL;
ALTER TABLE public.personal_board_cards ADD CONSTRAINT personal_board_cards_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE public.personal_board_columns ADD CONSTRAINT personal_board_columns_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE public.personal_board_columns ADD CONSTRAINT personal_board_columns_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE public.personal_board_series ADD CONSTRAINT personal_board_series_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE public.personal_board_series ADD CONSTRAINT personal_board_series_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE public.profile_hourly_rates ADD CONSTRAINT profile_hourly_rates_created_by_fkey FOREIGN KEY (created_by) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.profile_hourly_rates ADD CONSTRAINT profile_hourly_rates_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE public.profile_hourly_rates ADD CONSTRAINT profile_hourly_rates_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE public.profile_hourly_rates ADD CONSTRAINT profile_hourly_rates_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.project_quote_hidden_sectors ADD CONSTRAINT project_quote_hidden_sectors_created_by_fkey FOREIGN KEY (created_by) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.project_quote_hidden_sectors ADD CONSTRAINT project_quote_hidden_sectors_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE public.project_quote_hidden_sectors ADD CONSTRAINT project_quote_hidden_sectors_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
ALTER TABLE public.project_quote_hidden_sectors ADD CONSTRAINT project_quote_hidden_sectors_sector_id_fkey FOREIGN KEY (sector_id) REFERENCES office_quote_sectors(id) ON DELETE CASCADE;
ALTER TABLE public.project_quote_items ADD CONSTRAINT project_quote_items_closed_by_fkey FOREIGN KEY (closed_by) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.project_quote_items ADD CONSTRAINT project_quote_items_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE public.project_quote_items ADD CONSTRAINT project_quote_items_quote_id_fkey FOREIGN KEY (quote_id) REFERENCES project_quotes(id) ON DELETE CASCADE;
ALTER TABLE public.project_quote_partial_closings ADD CONSTRAINT project_quote_partial_closings_created_by_fkey FOREIGN KEY (created_by) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.project_quote_partial_closings ADD CONSTRAINT project_quote_partial_closings_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE public.project_quote_partial_closings ADD CONSTRAINT project_quote_partial_closings_quote_id_fkey FOREIGN KEY (quote_id) REFERENCES project_quotes(id) ON DELETE CASCADE;
ALTER TABLE public.project_quotes ADD CONSTRAINT project_quotes_closed_by_fkey FOREIGN KEY (closed_by) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.project_quotes ADD CONSTRAINT project_quotes_created_by_fkey FOREIGN KEY (created_by) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.project_quotes ADD CONSTRAINT project_quotes_office_id_fkey FOREIGN KEY (office_id) REFERENCES offices(id) ON DELETE CASCADE;
ALTER TABLE public.project_quotes ADD CONSTRAINT project_quotes_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
ALTER TABLE public.project_quotes ADD CONSTRAINT project_quotes_sector_id_fkey FOREIGN KEY (sector_id) REFERENCES office_quote_sectors(id);
ALTER TABLE public.project_quotes ADD CONSTRAINT project_quotes_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES suppliers(id);
ALTER TABLE public.projects ADD CONSTRAINT fk_projects_category FOREIGN KEY (category_id) REFERENCES transaction_categories(id);
ALTER TABLE public.projects ADD CONSTRAINT projects_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id);
ALTER TABLE public.task_activity_log ADD CONSTRAINT task_activity_log_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.task_checklists ADD CONSTRAINT task_checklists_created_by_fkey FOREIGN KEY (created_by) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.task_checklists ADD CONSTRAINT task_checklists_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.task_comments ADD CONSTRAINT task_comments_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE public.task_time_logs ADD CONSTRAINT task_time_logs_setor_id_fkey FOREIGN KEY (setor_id) REFERENCES office_sectors(id);
ALTER TABLE public.task_time_logs ADD CONSTRAINT task_time_logs_task_id_fkey FOREIGN KEY (task_id) REFERENCES project_tasks(id);
ALTER TABLE public.transaction_categories ADD CONSTRAINT transaction_categories_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES suppliers(id);

-- ---- gatilhos (122)
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.briefing_templates FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_briefing_templates_plano BEFORE INSERT ON public.briefing_templates FOR EACH ROW EXECUTE FUNCTION guard_plan_feature_insert('briefing_custom_templates', 'office_id', 'Modelos de briefing personalizados');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.briefings FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a_guard_briefings_um_por_projeto BEFORE INSERT OR UPDATE OF project_id ON public.briefings FOR EACH ROW EXECUTE FUNCTION fn_briefings_um_por_projeto();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.clients FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_clients_guard_delete BEFORE DELETE ON public.clients FOR EACH ROW EXECUTE FUNCTION fn_clients_guard_delete();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.configuracoes_financeiras FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.construction_template_stages FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('construction_template_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.construction_templates FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a_guard_construction_templates_padrao BEFORE INSERT OR DELETE OR UPDATE ON public.construction_templates FOR EACH ROW EXECUTE FUNCTION guard_construction_templates_padrao();
CREATE TRIGGER trg_construction_templates_plano BEFORE INSERT ON public.construction_templates FOR EACH ROW EXECUTE FUNCTION guard_plan_feature_insert('construction_templates', 'office_id', 'Roteiros de obra');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.kanban_columns FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('project_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.lancamento_anexos FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.lancamentos FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_lancamentos_fornecedor_da_despesa BEFORE INSERT OR UPDATE OF categoria_id, fornecedor_id ON public.lancamentos FOR EACH ROW EXECUTE FUNCTION fn_lancamentos_fornecedor_da_despesa();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.metas_categorias FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('meta_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.metas_financeiras FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_metas_financeiras_plano BEFORE INSERT ON public.metas_financeiras FOR EACH ROW EXECUTE FUNCTION guard_plan_feature_insert('finance_budget', 'office_id', 'Orçamento e metas');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.office_admin_keys FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_office_admin_keys_guard BEFORE INSERT OR DELETE OR UPDATE ON public.office_admin_keys FOR EACH ROW EXECUTE FUNCTION guard_office_admin_keys();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.office_business_hours FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.office_crm_funnel FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.office_hidden_briefing_templates FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.office_hidden_templates FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.office_learned_questions FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.office_member_colors FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a00_cotacoes_preencher BEFORE INSERT OR UPDATE ON public.office_quote_sectors FOR EACH ROW EXECUTE FUNCTION fn_cotacoes_preencher();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.office_quote_sectors FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_quote_sectors_em_uso BEFORE DELETE ON public.office_quote_sectors FOR EACH ROW EXECUTE FUNCTION fn_quote_sectors_em_uso();
CREATE TRIGGER trg_quote_sectors_nome AFTER UPDATE OF name ON public.office_quote_sectors FOR EACH ROW WHEN ((old.name IS DISTINCT FROM new.name)) EXECUTE FUNCTION fn_quote_sectors_nome();
CREATE TRIGGER a00_office_sector_meetings_preencher BEFORE INSERT OR UPDATE ON public.office_sector_meetings FOR EACH ROW EXECUTE FUNCTION fn_office_sector_meetings_preencher();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.office_sector_meetings FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_office_sector_meetings_plano BEFORE INSERT ON public.office_sector_meetings FOR EACH ROW EXECUTE FUNCTION guard_plan_feature_insert('office_sectors', 'office_id', 'Escritório (setores)');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.office_sectors FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_office_sectors_keep_hours BEFORE DELETE ON public.office_sectors FOR EACH ROW EXECUTE FUNCTION fn_office_sectors_keep_hours();
CREATE TRIGGER trg_office_sectors_plano BEFORE INSERT ON public.office_sectors FOR EACH ROW EXECUTE FUNCTION guard_plan_feature_insert('office_sectors', 'office_id', 'Escritório (setores)');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.office_template_margins FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_office_template_margins_guard BEFORE INSERT OR UPDATE ON public.office_template_margins FOR EACH ROW EXECUTE FUNCTION guard_office_template_margins();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.office_template_order FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.offices FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('id');
CREATE TRIGGER trg_offices_seed_default_categories AFTER INSERT ON public.offices FOR EACH ROW EXECUTE FUNCTION fn_offices_seed_default_categories();
CREATE TRIGGER trg_offices_seed_quote_sectors AFTER INSERT ON public.offices FOR EACH ROW EXECUTE FUNCTION fn_offices_seed_quote_sectors();
CREATE TRIGGER trg_offices_white_label BEFORE UPDATE OF logo_url, primary_color ON public.offices FOR EACH ROW EXECUTE FUNCTION guard_white_label();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.orcamentos FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_orcamentos_block_delete_with_paid BEFORE DELETE ON public.orcamentos FOR EACH ROW EXECUTE FUNCTION fn_orcamentos_block_delete_with_paid();
CREATE TRIGGER trg_orcamentos_fornecedor_da_despesa BEFORE INSERT OR UPDATE OF categoria_id, fornecedor_id ON public.orcamentos FOR EACH ROW EXECUTE FUNCTION fn_lancamentos_fornecedor_da_despesa();
CREATE TRIGGER a00_personal_board_preencher BEFORE INSERT OR UPDATE ON public.personal_board_cards FOR EACH ROW EXECUTE FUNCTION fn_personal_board_preencher();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.personal_board_cards FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_personal_cards_serie_para AFTER DELETE ON public.personal_board_cards FOR EACH ROW EXECUTE FUNCTION fn_personal_cards_serie_para();
CREATE TRIGGER a00_personal_board_preencher BEFORE INSERT OR UPDATE ON public.personal_board_columns FOR EACH ROW EXECUTE FUNCTION fn_personal_board_preencher();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.personal_board_columns FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a00_personal_board_preencher BEFORE INSERT OR UPDATE ON public.personal_board_series FOR EACH ROW EXECUTE FUNCTION fn_personal_board_preencher();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.personal_board_series FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a00_profile_hourly_rates_guard BEFORE INSERT OR UPDATE ON public.profile_hourly_rates FOR EACH ROW EXECUTE FUNCTION fn_profile_hourly_rates_guard();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.profile_hourly_rates FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_profile_hourly_rates_sync AFTER INSERT OR DELETE OR UPDATE ON public.profile_hourly_rates FOR EACH ROW EXECUTE FUNCTION fn_profile_hourly_rates_sync();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.profile_role_changes FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_profiles_admin_key_off AFTER UPDATE OF role, is_active, archived_at, office_id ON public.profiles FOR EACH ROW EXECUTE FUNCTION fn_profiles_admin_key_off();
CREATE TRIGGER trg_profiles_valor_hora_historico AFTER UPDATE OF valor_hora ON public.profiles FOR EACH ROW EXECUTE FUNCTION fn_profiles_valor_hora_to_history();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_columns FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_project_columns_sector_keep_hours BEFORE DELETE ON public.project_columns FOR EACH ROW EXECUTE FUNCTION fn_project_columns_sector_keep_hours();
CREATE TRIGGER trg_project_columns_template_office BEFORE INSERT OR UPDATE OF template_id, office_id ON public.project_columns FOR EACH ROW EXECUTE FUNCTION guard_template_column_office();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_construction_notes FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_project_construction_notes_plano BEFORE INSERT ON public.project_construction_notes FOR EACH ROW EXECUTE FUNCTION guard_plan_feature_insert('construction_diary', 'project_id', 'Diário de obra');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_construction_stages FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_files FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('project_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_folders FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('project_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_guests FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_items FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('project_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_meetings FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_proposals FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_project_proposals_plano BEFORE INSERT ON public.project_proposals FOR EACH ROW EXECUTE FUNCTION guard_plan_feature_insert('crm_funnel', 'project_id', 'Proposta rápida e funil de vendas');
CREATE TRIGGER a00_cotacoes_preencher BEFORE INSERT OR UPDATE ON public.project_quote_hidden_sectors FOR EACH ROW EXECUTE FUNCTION fn_cotacoes_preencher();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_quote_hidden_sectors FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a00_cotacoes_preencher BEFORE INSERT OR UPDATE ON public.project_quote_items FOR EACH ROW EXECUTE FUNCTION fn_cotacoes_preencher();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_quote_items FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a00_cotacoes_preencher BEFORE INSERT OR UPDATE ON public.project_quote_partial_closings FOR EACH ROW EXECUTE FUNCTION fn_cotacoes_preencher();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_quote_partial_closings FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a00_cotacoes_preencher BEFORE INSERT OR UPDATE ON public.project_quotes FOR EACH ROW EXECUTE FUNCTION fn_cotacoes_preencher();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_quotes FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_project_quotes_plano BEFORE INSERT ON public.project_quotes FOR EACH ROW EXECUTE FUNCTION guard_plan_feature_insert('project_quotes', 'office_id', 'Cotações');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_recolhimentos FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_references FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('project_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a_guard_project_tasks_agenda BEFORE INSERT OR UPDATE OF start_date, due_date, assignee_id ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION fn_project_tasks_agenda_com_responsavel();
CREATE TRIGGER a_guard_project_tasks_campos BEFORE UPDATE OF estimated_hours, assignee_id, start_date, due_date, deadline_date ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION fn_project_tasks_guard_campos();
CREATE TRIGGER trg_project_tasks_block_delete_with_hours BEFORE DELETE ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION fn_project_tasks_block_delete_with_hours();
CREATE TRIGGER trg_project_tasks_keep_sector_with_hours BEFORE UPDATE OF column_id, project_id ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION fn_project_tasks_keep_sector_with_hours();
CREATE TRIGGER trigger_set_completed_at BEFORE INSERT OR UPDATE ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION set_completed_at();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_team_members FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_template_task_checklists FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('template_task_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_template_tasks FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('template_column_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.project_templates FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a_guard_projects_gestao BEFORE UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION guard_projects_gestao_columns();
CREATE TRIGGER a_guard_projects_nome_repetido BEFORE INSERT OR UPDATE OF title, archived, office_id ON public.projects FOR EACH ROW EXECUTE FUNCTION fn_projects_nome_repetido();
CREATE TRIGGER trg_projects_keep_name_in_finance BEFORE DELETE ON public.projects FOR EACH ROW EXECUTE FUNCTION fn_projects_keep_name_in_finance();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.suppliers FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_suppliers_block_delete_in_use BEFORE DELETE ON public.suppliers FOR EACH ROW EXECUTE FUNCTION fn_suppliers_block_delete_in_use();
CREATE TRIGGER trg_suppliers_category_name AFTER UPDATE OF name ON public.suppliers FOR EACH ROW EXECUTE FUNCTION fn_suppliers_category_name();
CREATE TRIGGER trg_suppliers_plano BEFORE INSERT ON public.suppliers FOR EACH ROW EXECUTE FUNCTION guard_plan_feature_insert('suppliers', 'office_id', 'Fornecedores');
CREATE TRIGGER trg_suppliers_quote_sectors BEFORE INSERT OR UPDATE OF quote_sector_ids ON public.suppliers FOR EACH ROW EXECUTE FUNCTION fn_suppliers_quote_sectors();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.task_activity_log FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.task_checklist_items FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('task_id');
CREATE TRIGGER a00_task_checklists_office BEFORE INSERT OR UPDATE OF task_id, office_id ON public.task_checklists FOR EACH ROW EXECUTE FUNCTION fn_task_checklists_office();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.task_checklists FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_task_checklists_autor BEFORE INSERT ON public.task_checklists FOR EACH ROW EXECUTE FUNCTION fn_task_checklists_autor();
CREATE TRIGGER trg_task_checklists_guard_update BEFORE UPDATE OF content, created_by ON public.task_checklists FOR EACH ROW EXECUTE FUNCTION fn_task_checklists_guard_update();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.task_collaborators FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('task_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.task_comments FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a_task_comments_author_name BEFORE INSERT ON public.task_comments FOR EACH ROW EXECUTE FUNCTION fn_task_comments_author_name();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.task_followers FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.task_recurrences FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.task_status_history FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.task_time_blocks FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('task_id');
CREATE TRIGGER a_guard_task_time_blocks_agenda BEFORE INSERT OR UPDATE OF task_id, start_time, end_time ON public.task_time_blocks FOR EACH ROW EXECUTE FUNCTION fn_task_time_blocks_agenda_com_responsavel();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.task_time_logs FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.time_logs FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.transaction_categories FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');
CREATE TRIGGER trg_prevent_supplier_category_children BEFORE INSERT OR UPDATE OF parent_id, supplier_id, name, tipo, link_to_supplier ON public.transaction_categories FOR EACH ROW EXECUTE FUNCTION fn_prevent_supplier_category_children();
CREATE TRIGGER a0_somente_leitura BEFORE INSERT OR DELETE OR UPDATE ON public.work_shifts FOR EACH ROW EXECUTE FUNCTION guard_somente_leitura('office_id');

-- ---- RLS (12)
ALTER TABLE public.office_admin_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.office_quote_sectors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.office_sector_meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.office_template_margins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personal_board_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personal_board_columns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personal_board_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_hourly_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_quote_hidden_sectors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_quote_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_quote_partial_closings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_quotes ENABLE ROW LEVEL SECURITY;

-- ---- policies (111)
CREATE POLICY "briefing_templates_delete_gestao" ON public.briefing_templates
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "briefing_templates_insert_gestao" ON public.briefing_templates
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "briefing_templates_update_gestao" ON public.briefing_templates
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))
  WITH CHECK (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "briefings_colaborador" ON public.briefings
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (((office_id IS DISTINCT FROM ( SELECT get_my_office_id() AS get_my_office_id)) OR (( SELECT has_role(ARRAY['member'::text]) AS has_role) IS NOT TRUE) OR (EXISTS ( SELECT 1
   FROM projects p
  WHERE (p.id = briefings.project_id)))));
CREATE POLICY "briefings_coordenador" ON public.briefings
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (((office_id IS DISTINCT FROM ( SELECT get_my_office_id() AS get_my_office_id)) OR (( SELECT has_role(ARRAY['team'::text]) AS has_role) IS NOT TRUE) OR (project_id IS NULL) OR (EXISTS ( SELECT 1
   FROM projects p
  WHERE (p.id = briefings.project_id)))));
CREATE POLICY "briefings_delete_gestao" ON public.briefings
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "briefings_portal_plano" ON public.briefings
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (((( SELECT is_portal_guest() AS is_portal_guest) IS NOT TRUE) OR guest_portal_allows(project_id)));
CREATE POLICY "Office Manage Clients" ON public.clients
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'team'::text])));
CREATE POLICY "Office View Clients" ON public.clients
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((office_id = get_my_office_id()));
CREATE POLICY "clients_colaborador" ON public.clients
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (((office_id IS DISTINCT FROM ( SELECT get_my_office_id() AS get_my_office_id)) OR (( SELECT has_role(ARRAY['member'::text]) AS has_role) IS NOT TRUE) OR (EXISTS ( SELECT 1
   FROM projects p
  WHERE (p.client_id = clients.id)))));
CREATE POLICY "clients_delete_gestao" ON public.clients
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "clients_insert_gestao" ON public.clients
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "clients_update_gestao" ON public.clients
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))
  WITH CHECK (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "Office members can manage construction template stages" ON public.construction_template_stages
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING ((construction_template_id IN ( SELECT construction_templates.id
   FROM construction_templates
  WHERE (construction_templates.office_id = get_my_office_id()))))
  WITH CHECK ((construction_template_id IN ( SELECT construction_templates.id
   FROM construction_templates
  WHERE (construction_templates.office_id = get_my_office_id()))));
CREATE POLICY "Office members can view construction template stages" ON public.construction_template_stages
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((construction_template_id IN ( SELECT construction_templates.id
   FROM construction_templates
  WHERE (construction_templates.office_id = get_my_office_id()))));
CREATE POLICY "construction_template_stages_delete_gestao" ON public.construction_template_stages
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "construction_template_stages_insert_gestao" ON public.construction_template_stages
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "construction_template_stages_update_gestao" ON public.construction_template_stages
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))
  WITH CHECK (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "Office members can create construction templates" ON public.construction_templates
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK ((office_id = get_my_office_id()));
CREATE POLICY "Office members can delete own construction templates" ON public.construction_templates
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING ((office_id = get_my_office_id()));
CREATE POLICY "Office members can update own construction templates" ON public.construction_templates
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING ((office_id = get_my_office_id()))
  WITH CHECK ((office_id = get_my_office_id()));
CREATE POLICY "Office members can view own construction templates" ON public.construction_templates
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((office_id = get_my_office_id()));
CREATE POLICY "construction_templates_delete_gestao" ON public.construction_templates
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "construction_templates_insert_gestao" ON public.construction_templates
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "construction_templates_update_gestao" ON public.construction_templates
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))
  WITH CHECK (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "Guests can view project receipts" ON public.lancamentos
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING (((tipo = 'receita'::text) AND entra_saude_projeto AND (EXISTS ( SELECT 1
   FROM project_guests pg
  WHERE ((pg.project_id = lancamentos.projeto_id) AND (pg.user_id = auth.uid()) AND (pg.status = 'active'::text) AND (pg.access_level = 'client'::text)))) AND ((categoria_id IS NULL) OR (NOT fn_category_excludes_project_health(categoria_id)))));
CREATE POLICY "Strict Finance Lancamentos" ON public.lancamentos
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text])));
CREATE POLICY "lancamentos_portal_plano" ON public.lancamentos
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (((( SELECT is_portal_guest() AS is_portal_guest) IS NOT TRUE) OR guest_portal_allows(projeto_id, 'portal_finance'::text)));
CREATE POLICY "office_admin_keys_select" ON public.office_admin_keys
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING (((office_id = get_my_office_id()) AND ((admin_id = auth.uid()) OR has_role(ARRAY['owner'::text]))));
CREATE POLICY "office_admin_keys_write" ON public.office_admin_keys
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text])))
  WITH CHECK (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text])));
CREATE POLICY "office_hidden_templates_delete_gestao" ON public.office_hidden_templates
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "office_hidden_templates_insert_gestao" ON public.office_hidden_templates
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "office_hidden_templates_update_gestao" ON public.office_hidden_templates
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))
  WITH CHECK (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "office_quote_sectors_gestao" ON public.office_quote_sectors
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING (((office_id = ( SELECT get_my_office_id() AS get_my_office_id)) AND (( SELECT has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AS has_role) IS TRUE)))
  WITH CHECK (((office_id = ( SELECT get_my_office_id() AS get_my_office_id)) AND (( SELECT has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AS has_role) IS TRUE)));
CREATE POLICY "office_sector_meetings_gestao" ON public.office_sector_meetings
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING (((office_id = ( SELECT get_my_office_id() AS get_my_office_id)) AND (( SELECT has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AS has_role) IS TRUE)))
  WITH CHECK (((office_id = ( SELECT get_my_office_id() AS get_my_office_id)) AND (( SELECT has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AS has_role) IS TRUE)));
CREATE POLICY "office_sectors_delete" ON public.office_sectors
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])));
CREATE POLICY "office_sectors_insert" ON public.office_sectors
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])));
CREATE POLICY "office_sectors_select" ON public.office_sectors
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((office_id = get_my_office_id()));
CREATE POLICY "office_sectors_update" ON public.office_sectors
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])))
  WITH CHECK ((office_id = get_my_office_id()));
CREATE POLICY "office_template_margins_select" ON public.office_template_margins
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((office_id = get_my_office_id()));
CREATE POLICY "office_template_margins_write" ON public.office_template_margins
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text])))
  WITH CHECK (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text])));
CREATE POLICY "office_template_order_delete_gestao" ON public.office_template_order
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "office_template_order_insert_gestao" ON public.office_template_order
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "office_template_order_policy" ON public.office_template_order
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((office_id = get_my_office_id()));
CREATE POLICY "office_template_order_update_gestao" ON public.office_template_order
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))
  WITH CHECK (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "Users can view their own office" ON public.offices
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((id = get_my_office_id()));
CREATE POLICY "Strict Finance Orcamentos" ON public.orcamentos
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text])));
CREATE POLICY "personal_board_cards_dono" ON public.personal_board_cards
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING (((user_id = ( SELECT auth.uid() AS uid)) AND (office_id = ( SELECT get_my_office_id() AS get_my_office_id))))
  WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND (office_id = ( SELECT get_my_office_id() AS get_my_office_id))));
CREATE POLICY "personal_board_columns_dono" ON public.personal_board_columns
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING (((user_id = ( SELECT auth.uid() AS uid)) AND (office_id = ( SELECT get_my_office_id() AS get_my_office_id))))
  WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND (office_id = ( SELECT get_my_office_id() AS get_my_office_id))));
CREATE POLICY "personal_board_series_dono" ON public.personal_board_series
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING (((user_id = ( SELECT auth.uid() AS uid)) AND (office_id = ( SELECT get_my_office_id() AS get_my_office_id))))
  WITH CHECK (((user_id = ( SELECT auth.uid() AS uid)) AND (office_id = ( SELECT get_my_office_id() AS get_my_office_id))));
CREATE POLICY "profile_hourly_rates_select" ON public.profile_hourly_rates
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING (((office_id = get_my_office_id()) AND ((profile_id = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))));
CREATE POLICY "profile_hourly_rates_write" ON public.profile_hourly_rates
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING (((office_id = get_my_office_id()) AND caller_can_manage_user(profile_id)))
  WITH CHECK (((office_id = get_my_office_id()) AND caller_can_manage_user(profile_id)));
CREATE POLICY "profiles_delete_so_pendente" ON public.profiles
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (is_pending);
CREATE POLICY "project_construction_notes_colaborador" ON public.project_construction_notes
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (((office_id IS DISTINCT FROM ( SELECT get_my_office_id() AS get_my_office_id)) OR (( SELECT has_role(ARRAY['member'::text]) AS has_role) IS NOT TRUE) OR (EXISTS ( SELECT 1
   FROM projects p
  WHERE (p.id = project_construction_notes.project_id)))));
CREATE POLICY "project_construction_notes_portal_plano" ON public.project_construction_notes
  AS RESTRICTIVE
  FOR ALL
  TO authenticated
  USING (((( SELECT is_portal_guest() AS is_portal_guest) IS NOT TRUE) OR guest_portal_allows(project_id, 'portal_construction'::text)))
  WITH CHECK (((( SELECT is_portal_guest() AS is_portal_guest) IS NOT TRUE) OR guest_portal_allows(project_id, 'portal_construction'::text)));
CREATE POLICY "project_construction_stages_colaborador" ON public.project_construction_stages
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (((office_id IS DISTINCT FROM ( SELECT get_my_office_id() AS get_my_office_id)) OR (( SELECT has_role(ARRAY['member'::text]) AS has_role) IS NOT TRUE) OR (EXISTS ( SELECT 1
   FROM projects p
  WHERE (p.id = project_construction_stages.project_id)))));
CREATE POLICY "project_construction_stages_portal_plano" ON public.project_construction_stages
  AS RESTRICTIVE
  FOR ALL
  TO authenticated
  USING (((( SELECT is_portal_guest() AS is_portal_guest) IS NOT TRUE) OR guest_portal_allows(project_id, 'portal_construction'::text)))
  WITH CHECK (((( SELECT is_portal_guest() AS is_portal_guest) IS NOT TRUE) OR guest_portal_allows(project_id, 'portal_construction'::text)));
CREATE POLICY "project_files_delete_gestao" ON public.project_files
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR (get_my_office_id() IS NULL)));
CREATE POLICY "project_files_portal_plano" ON public.project_files
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (((( SELECT is_portal_guest() AS is_portal_guest) IS NOT TRUE) OR guest_portal_allows(project_id, 'portal_files'::text)));
CREATE POLICY "project_folders_delete_vazia" ON public.project_folders
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR ((created_by = auth.uid()) AND (NOT (EXISTS ( SELECT 1
   FROM project_files f
  WHERE (f.folder_id = project_folders.id)))))));
CREATE POLICY "project_folders_portal_plano" ON public.project_folders
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (((( SELECT is_portal_guest() AS is_portal_guest) IS NOT TRUE) OR guest_portal_allows(project_id, 'portal_files'::text)));
CREATE POLICY "Team members can manage project guests" ON public.project_guests
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING ((office_id = get_my_office_id()))
  WITH CHECK ((office_id = get_my_office_id()));
CREATE POLICY "project_guests_delete_gestao" ON public.project_guests
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "project_guests_insert_gestao" ON public.project_guests
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "project_guests_update_gestao" ON public.project_guests
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))
  WITH CHECK (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "project_items_delete_gestao" ON public.project_items
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR (get_my_office_id() IS NULL)));
CREATE POLICY "project_items_portal_plano" ON public.project_items
  AS RESTRICTIVE
  FOR ALL
  TO authenticated
  USING (((( SELECT is_portal_guest() AS is_portal_guest) IS NOT TRUE) OR guest_portal_allows(project_id)))
  WITH CHECK (((( SELECT is_portal_guest() AS is_portal_guest) IS NOT TRUE) OR guest_portal_allows(project_id)));
CREATE POLICY "project_meetings_colaborador" ON public.project_meetings
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (((office_id IS DISTINCT FROM ( SELECT get_my_office_id() AS get_my_office_id)) OR (( SELECT has_role(ARRAY['member'::text]) AS has_role) IS NOT TRUE) OR (EXISTS ( SELECT 1
   FROM projects p
  WHERE (p.id = project_meetings.project_id)))));
CREATE POLICY "project_meetings_delete_gestao" ON public.project_meetings
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "project_meetings_insert_coordenador" ON public.project_meetings
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((office_id = get_my_office_id()) AND (created_by = auth.uid()) AND has_role(ARRAY['team'::text]) AND (EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_meetings.project_id) AND (p.office_id = get_my_office_id()))))));
CREATE POLICY "project_meetings_portal_plano" ON public.project_meetings
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (((( SELECT is_portal_guest() AS is_portal_guest) IS NOT TRUE) OR guest_portal_allows(project_id)));
CREATE POLICY "project_meetings_update_autor" ON public.project_meetings
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND (created_by = auth.uid())))
  WITH CHECK (((office_id = get_my_office_id()) AND (created_by = auth.uid())));
CREATE POLICY "project_quote_hidden_sectors_gestao" ON public.project_quote_hidden_sectors
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING (((office_id = ( SELECT get_my_office_id() AS get_my_office_id)) AND (( SELECT has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AS has_role) IS TRUE)))
  WITH CHECK (((office_id = ( SELECT get_my_office_id() AS get_my_office_id)) AND (( SELECT has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AS has_role) IS TRUE)));
CREATE POLICY "project_quote_items_gestao" ON public.project_quote_items
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING (((office_id = ( SELECT get_my_office_id() AS get_my_office_id)) AND (( SELECT has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AS has_role) IS TRUE)))
  WITH CHECK (((office_id = ( SELECT get_my_office_id() AS get_my_office_id)) AND (( SELECT has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AS has_role) IS TRUE)));
CREATE POLICY "project_quote_partial_closings_gestao" ON public.project_quote_partial_closings
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING (((office_id = ( SELECT get_my_office_id() AS get_my_office_id)) AND (( SELECT has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AS has_role) IS TRUE)))
  WITH CHECK (((office_id = ( SELECT get_my_office_id() AS get_my_office_id)) AND (( SELECT has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AS has_role) IS TRUE)));
CREATE POLICY "project_quotes_gestao" ON public.project_quotes
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING (((office_id = ( SELECT get_my_office_id() AS get_my_office_id)) AND (( SELECT has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AS has_role) IS TRUE)))
  WITH CHECK (((office_id = ( SELECT get_my_office_id() AS get_my_office_id)) AND (( SELECT has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AS has_role) IS TRUE)));
CREATE POLICY "project_references_delete_gestao" ON public.project_references
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR (get_my_office_id() IS NULL)));
CREATE POLICY "project_references_portal_plano" ON public.project_references
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (((( SELECT is_portal_guest() AS is_portal_guest) IS NOT TRUE) OR guest_portal_allows(project_id)));
CREATE POLICY "project_tasks_update_colaborador" ON public.project_tasks
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND is_task_collaborator(id)))
  WITH CHECK (((office_id = get_my_office_id()) AND is_task_collaborator(id)));
CREATE POLICY "project_template_task_checklists_delete_gestao" ON public.project_template_task_checklists
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "project_template_task_checklists_insert_gestao" ON public.project_template_task_checklists
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "project_template_task_checklists_update_gestao" ON public.project_template_task_checklists
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))
  WITH CHECK (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "project_template_tasks_delete_gestao" ON public.project_template_tasks
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "project_template_tasks_insert_gestao" ON public.project_template_tasks
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "project_template_tasks_update_gestao" ON public.project_template_tasks
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))
  WITH CHECK (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]));
CREATE POLICY "project_templates_delete" ON public.project_templates
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (((is_system IS NOT TRUE) AND (office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])));
CREATE POLICY "project_templates_insert" ON public.project_templates
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((is_system IS NOT TRUE) AND (office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])));
CREATE POLICY "project_templates_select" ON public.project_templates
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING (((is_system IS TRUE) OR (office_id = get_my_office_id())));
CREATE POLICY "project_templates_update" ON public.project_templates
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((is_system IS NOT TRUE) AND (office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])))
  WITH CHECK (((is_system IS NOT TRUE) AND (office_id = get_my_office_id())));
CREATE POLICY "projects_colaborador" ON public.projects
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (((office_id IS DISTINCT FROM ( SELECT get_my_office_id() AS get_my_office_id)) OR (( SELECT has_role(ARRAY['member'::text]) AS has_role) IS NOT TRUE) OR member_can_read_project(id)));
CREATE POLICY "projects_delete" ON public.projects
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])));
CREATE POLICY "projects_insert" ON public.projects
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])));
CREATE POLICY "projects_portal_plano" ON public.projects
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (((( SELECT is_portal_guest() AS is_portal_guest) IS NOT TRUE) OR guest_portal_allows(id)));
CREATE POLICY "projects_select" ON public.projects
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((office_id = get_my_office_id()));
CREATE POLICY "projects_update" ON public.projects
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'team'::text])))
  WITH CHECK (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'team'::text])));
CREATE POLICY "Management manage suppliers" ON public.suppliers
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AND (office_id = get_my_office_id())))
  WITH CHECK ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AND (office_id = get_my_office_id())));
CREATE POLICY "task_checklists_colaborador" ON public.task_checklists
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (((( SELECT has_role(ARRAY['member'::text]) AS has_role) IS NOT TRUE) OR (assignee_id = auth.uid()) OR (created_by = auth.uid()) OR (EXISTS ( SELECT 1
   FROM project_tasks t
  WHERE ((t.id = task_checklists.task_id) AND ((t.assignee_id = auth.uid()) OR (t.user_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM task_collaborators c
          WHERE ((c.task_id = t.id) AND (c.user_id = auth.uid())))) OR (t.project_id IS NULL) OR (EXISTS ( SELECT 1
           FROM projects p
          WHERE (p.id = t.project_id)))))))));
CREATE POLICY "task_checklists_delete_autor" ON public.task_checklists
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR (created_by = auth.uid())));
CREATE POLICY "task_comments_colaborador" ON public.task_comments
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (((office_id IS DISTINCT FROM ( SELECT get_my_office_id() AS get_my_office_id)) OR (( SELECT has_role(ARRAY['member'::text]) AS has_role) IS NOT TRUE) OR (EXISTS ( SELECT 1
   FROM project_tasks t
  WHERE ((t.id = task_comments.task_id) AND ((t.assignee_id = auth.uid()) OR (t.user_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM task_collaborators c
          WHERE ((c.task_id = t.id) AND (c.user_id = auth.uid())))) OR (t.project_id IS NULL) OR (EXISTS ( SELECT 1
           FROM projects p
          WHERE (p.id = t.project_id)))))))));
CREATE POLICY "Users can add followers in their office" ON public.task_followers
  AS PERMISSIVE
  FOR INSERT
  TO public
  WITH CHECK ((office_id = get_my_office_id()));
CREATE POLICY "Users can remove followers in their office" ON public.task_followers
  AS PERMISSIVE
  FOR DELETE
  TO public
  USING ((office_id = get_my_office_id()));
CREATE POLICY "Users can view followers in their office" ON public.task_followers
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((office_id = get_my_office_id()));
CREATE POLICY "task_recurrences_delete_dono" ON public.task_recurrences
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR (created_by = auth.uid()) OR (EXISTS ( SELECT 1
   FROM project_tasks t
  WHERE ((t.id = task_recurrences.source_task_id) AND (t.assignee_id = auth.uid()))))));
CREATE POLICY "task_recurrences_insert_responsavel" ON public.task_recurrences
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((( SELECT has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AS has_role) IS TRUE) OR (EXISTS ( SELECT 1
   FROM project_tasks t
  WHERE ((t.id = task_recurrences.source_task_id) AND (t.assignee_id = ( SELECT auth.uid() AS uid)) AND (t.project_id IS NULL) AND (t.column_id IS NULL))))));
CREATE POLICY "task_recurrences_office_policy" ON public.task_recurrences
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((office_id = get_my_office_id()));
CREATE POLICY "task_recurrences_update_responsavel" ON public.task_recurrences
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (((( SELECT has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AS has_role) IS TRUE) OR (EXISTS ( SELECT 1
   FROM project_tasks t
  WHERE ((t.id = task_recurrences.source_task_id) AND (t.assignee_id = ( SELECT auth.uid() AS uid)) AND (t.project_id IS NULL) AND (t.column_id IS NULL))))))
  WITH CHECK (((( SELECT has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AS has_role) IS TRUE) OR (EXISTS ( SELECT 1
   FROM project_tasks t
  WHERE ((t.id = task_recurrences.source_task_id) AND (t.assignee_id = ( SELECT auth.uid() AS uid)) AND (t.project_id IS NULL) AND (t.column_id IS NULL))))));
CREATE POLICY "task_time_blocks_colaborador" ON public.task_time_blocks
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (((( SELECT has_role(ARRAY['member'::text]) AS has_role) IS NOT TRUE) OR (EXISTS ( SELECT 1
   FROM project_tasks t
  WHERE ((t.id = task_time_blocks.task_id) AND ((t.assignee_id = auth.uid()) OR (t.user_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM task_collaborators c
          WHERE ((c.task_id = t.id) AND (c.user_id = auth.uid())))) OR (t.project_id IS NULL) OR (EXISTS ( SELECT 1
           FROM projects p
          WHERE (p.id = t.project_id)))))))));
CREATE POLICY "task_time_logs_colaborador" ON public.task_time_logs
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (((office_id IS DISTINCT FROM ( SELECT get_my_office_id() AS get_my_office_id)) OR (( SELECT has_role(ARRAY['member'::text]) AS has_role) IS NOT TRUE) OR (user_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM project_tasks t
  WHERE ((t.id = task_time_logs.task_id) AND ((t.assignee_id = auth.uid()) OR (t.user_id = auth.uid()) OR (EXISTS ( SELECT 1
           FROM task_collaborators c
          WHERE ((c.task_id = t.id) AND (c.user_id = auth.uid())))) OR (t.project_id IS NULL) OR (EXISTS ( SELECT 1
           FROM projects p
          WHERE (p.id = t.project_id)))))))));
CREATE POLICY "task_time_logs_insert" ON public.task_time_logs
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((office_id = get_my_office_id()) AND task_in_my_office(task_id) AND ((user_id = auth.uid()) OR (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AND (EXISTS ( SELECT 1
   FROM profiles pr
  WHERE ((pr.id = task_time_logs.user_id) AND (pr.office_id = get_my_office_id()) AND (pr.is_active IS NOT FALSE)))))) AND (COALESCE(is_manual, false) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR (EXISTS ( SELECT 1
   FROM project_tasks pt2
  WHERE ((pt2.id = task_time_logs.task_id) AND ((pt2.assignee_id = auth.uid()) OR is_project_team_member(pt2.project_id))))))));
CREATE POLICY "Gerenciar time_logs do escritório" ON public.time_logs
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((office_id = get_my_office_id()));
CREATE POLICY "Ver time_logs do escritório" ON public.time_logs
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((office_id = get_my_office_id()));

-- ---- permissoes (91)
REVOKE EXECUTE ON FUNCTION public.caller_has_admin_key() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.caller_has_admin_key() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.client_birthdays(p_ids uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.client_birthdays(p_ids uuid[]) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_briefing_item(p_item_id uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_briefing_item(p_item_id uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.duplicate_construction_template(p_template_id uuid, p_name text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.duplicate_construction_template(p_template_id uuid, p_name text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.duplicate_project_template(p_template_id uuid, p_name text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.duplicate_project_template(p_template_id uuid, p_name text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.ensure_office_construction_template() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_office_construction_template() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.fn_briefings_um_por_projeto() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_clients_guard_delete() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_cotacoes_preencher() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_lancamentos_fornecedor_da_despesa() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_office_sector_meetings_preencher() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_office_sectors_keep_hours() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_offices_seed_default_categories() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_offices_seed_quote_sectors() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_orcamentos_block_delete_with_paid() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_personal_board_preencher() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_personal_cards_serie_para() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_profile_hourly_rates_sync() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_profile_hourly_rates_guard() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_profiles_admin_key_off() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_profiles_valor_hora_to_history() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_project_columns_sector_keep_hours() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_project_tasks_agenda_com_responsavel() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_project_tasks_block_delete_with_hours() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_project_tasks_guard_campos() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_project_tasks_keep_sector_with_hours() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_projects_keep_name_in_finance() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_projects_nome_repetido() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_quote_sectors_em_uso() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_quote_sectors_nome() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_suppliers_block_delete_in_use() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_suppliers_category_name() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_suppliers_quote_sectors() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_task_checklists_autor() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_task_checklists_guard_update() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_task_checklists_office() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_task_comments_author_name() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.fn_task_time_blocks_agenda_com_responsavel() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.guard_construction_templates_padrao() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.guard_office_admin_keys() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.guard_office_template_margins() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.guard_plan_feature_insert() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.guard_projects_gestao_columns() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.guard_somente_leitura() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.guard_template_column_office() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.guard_white_label() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.guest_portal_allows(p_project_id uuid, p_feature text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.guest_portal_allows(p_project_id uuid, p_feature text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.guest_portal_allows_object(p_bucket text, p_name text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.guest_portal_allows_object(p_bucket text, p_name text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.is_portal_guest() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_portal_guest() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.member_can_read_project(p_project_id uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.member_can_read_project(p_project_id uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.notif_local_day(ts timestamp with time zone) TO PUBLIC;
REVOKE EXECUTE ON FUNCTION public.office_birthdays() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.office_birthdays() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.personal_card_set_done(p_card uuid, p_done boolean, p_hoje date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.personal_card_set_done(p_card uuid, p_done boolean, p_hoje date) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.personal_repeat_next(p_dia date, p_frequency text, p_anchor smallint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.personal_repeat_next(p_dia date, p_frequency text, p_anchor smallint) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.profile_private(p_ids uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.profile_private(p_ids uuid[]) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.save_construction_template(p_template_id uuid, p_name text, p_stages jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_construction_template(p_template_id uuid, p_name text, p_stages jsonb) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.save_crm_funnel(p_stages jsonb, p_moves jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_crm_funnel(p_stages jsonb, p_moves jsonb) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.task_in_my_office(p_task_id uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.task_in_my_office(p_task_id uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.task_project_titles(p_task_ids uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.task_project_titles(p_task_ids uuid[]) TO authenticated;
GRANT DELETE, INSERT, SELECT, UPDATE ON public.office_admin_keys TO authenticated;
GRANT DELETE, INSERT, SELECT, UPDATE ON public.office_quote_sectors TO authenticated;
GRANT DELETE, INSERT, SELECT, UPDATE ON public.office_sector_meetings TO authenticated;
GRANT DELETE, INSERT, SELECT, UPDATE ON public.office_template_margins TO authenticated;
GRANT DELETE, INSERT, SELECT, UPDATE ON public.personal_board_cards TO authenticated;
GRANT DELETE, INSERT, SELECT, UPDATE ON public.personal_board_columns TO authenticated;
GRANT DELETE, INSERT, SELECT, UPDATE ON public.personal_board_series TO authenticated;
GRANT DELETE, INSERT, SELECT, UPDATE ON public.profile_hourly_rates TO authenticated;
GRANT DELETE, INSERT, SELECT, UPDATE ON public.project_quote_hidden_sectors TO authenticated;
GRANT DELETE, INSERT, SELECT, UPDATE ON public.project_quote_items TO authenticated;
GRANT DELETE, INSERT, SELECT, UPDATE ON public.project_quote_partial_closings TO authenticated;
GRANT DELETE, INSERT, SELECT, UPDATE ON public.project_quotes TO authenticated;
REVOKE DELETE ON public.project_recolhimentos FROM authenticated;
REVOKE UPDATE ON public.project_team_members FROM authenticated;

-- ---- comentarios (73)
COMMENT ON COLUMN public.construction_template_stages.concluido_quando IS 'Item 305, Bloco 53: o "Concluído quando" da etapa (só no roteiro; a aba Obra não o leva).';
COMMENT ON COLUMN public.construction_template_stages.vale_para IS 'Item 305, Bloco 53: o "Vale para" da etapa (só no roteiro; a aba Obra não o leva).';
COMMENT ON COLUMN public.construction_templates.is_system IS 'Item 305, Bloco 53: o roteiro do sistema (sem escritório; ninguém o lê pela API; a fonte das cópias).';
COMMENT ON COLUMN public.construction_templates.is_default IS 'Item 305, Bloco 53: a cópia padrão do escritório (uma por escritório; não se exclui, só se edita).';
COMMENT ON COLUMN public.construction_templates.source_template_id IS 'Item 305, Bloco 53: o roteiro do sistema de onde a cópia padrão veio.';
COMMENT ON COLUMN public.lancamentos.entra_saude_projeto IS 'Item 305, Bloco 48: o lançamento entra na saúde do projeto (o recebido e o % do contrato; o portal do cliente). Desmarcado, fica fora dela — e o convidado do portal não o vê. A categoria que não entra na saúde do projeto (exclude_from_project_health) continua tirando todos os dela.';
COMMENT ON TABLE public.office_admin_keys IS 'Item 305, Bloco 33 (V1-31): a chave que o Sócio Titular liga, pessoa por pessoa, para um Sócio-administrador — com ela, ele gerencia os outros Sócios-administradores e a própria ficha e o próprio ponto. Lê o Titular (todas) e a própria pessoa; grava só o Titular; desliga sozinha quando a pessoa muda de papel ou é arquivada.';
COMMENT ON TABLE public.office_quote_sectors IS 'Item 305, Bloco 43: a lista de setores das Cotações do escritório (Processos e Templates › Cotações) — também os tipos do fornecedor; nasce com a lista de partida; sai só o setor que nada usa.';
COMMENT ON TABLE public.office_sector_meetings IS 'Item 305, Bloco 44: as atas de reunião de cada setor do Escritório; só a gestão lê e grava; saem junto com o setor.';
COMMENT ON TABLE public.office_template_margins IS 'Item 305, Bloco 29 (V1-48): a margem esperada de cada escritório em cada modelo de processo do sistema (o modelo do escritório tem a margem nele). Lê o escritório; gravam o Sócio Titular e os Sócios-administradores.';
COMMENT ON COLUMN public.orcamentos.cliente_avulso IS 'Item 305, Bloco 4 (V1-33): o nome do cliente, guardado pelo banco quando o cliente é excluído (a programação fica, sem o vínculo).';
COMMENT ON COLUMN public.orcamentos.projeto_avulso IS 'Item 305, Bloco 4 (V1-33): o nome do projeto, guardado pelo banco quando o projeto é excluído (a programação fica, sem o vínculo).';
COMMENT ON COLUMN public.orcamentos.entra_saude_projeto IS 'Item 305, Bloco 48: a caixinha "Entra na saúde do projeto?" dos lançamentos que a programação gera.';
COMMENT ON TABLE public.personal_board_cards IS 'Item 305, Bloco 45: os cartões do Meu Kanban (título, nota, data, etiqueta, checklist, concluído, repetição); só o dono lê e grava.';
COMMENT ON COLUMN public.personal_board_cards.start_time IS 'Item 305, Bloco 47: o início do horário do cartão (a hora do relógio, no dia due_date); vazio = o dia inteiro.';
COMMENT ON COLUMN public.personal_board_cards.end_time IS 'Item 305, Bloco 47: o fim do horário do cartão, depois do início, no mesmo dia; vazio = o dia inteiro.';
COMMENT ON TABLE public.personal_board_columns IS 'Item 305, Bloco 45: as colunas do Meu Kanban (o quadro pessoal); só o dono lê e grava, sem exceção para a gestão.';
COMMENT ON TABLE public.personal_board_series IS 'Item 305, Bloco 45: as repetições dos cartões do Meu Kanban; um cartão de cada vez (personal_card_set_done faz nascer o próximo).';
COMMENT ON TABLE public.profile_hourly_rates IS 'Item 305, Bloco 34 (valor/hora por período): o valor da hora de cada pessoa a partir de uma data (nunca depois de hoje). Sem período, vale profiles.valor_hora; o banco mantém profiles.valor_hora com o valor de hoje. Lê a própria pessoa e a gestão; grava quem gerencia a pessoa.';
COMMENT ON COLUMN public.profile_hourly_rates.vale_a_partir_de IS 'O dia (São Paulo) a partir do qual o valor vale; nunca depois de hoje. Um valor por pessoa por dia.';
COMMENT ON TABLE public.project_quote_hidden_sectors IS 'Item 305, Bloco 43: os setores da lista que a gestão ocultou num projeto (o projeto não precisa deles); setor com cotação não se oculta.';
COMMENT ON TABLE public.project_quote_items IS 'Item 305, Bloco 43: os itens de uma cotação; cada item fecha com um fornecedor só (pela descrição, no setor do projeto).';
COMMENT ON TABLE public.project_quote_partial_closings IS 'Item 305, Bloco 43: o fechamento parcial de uma cotação sem itens ("fechou só a bancada").';
COMMENT ON TABLE public.project_quotes IS 'Item 305, Bloco 43: as cotações de um projeto, por setor (pelo id); o fornecedor sempre do cadastro; o arquivo na pasta <projeto>/cotacoes/ do bucket project-files; a situação é calculada pela tela.';
COMMENT ON COLUMN public.suppliers.quote_sector_ids IS 'Item 305, Bloco 43: os tipos do fornecedor — setores da lista das Cotações do escritório, pelo id; tipo_produto recebe os nomes juntos quando os tipos mudam e quando um setor é renomeado.';
COMMENT ON COLUMN public.task_checklists.created_by IS 'Item 306, Bloco 21: quem criou o item (gravado pelo banco: a pessoa logada; a cópia da série guarda o autor do item da tarefa de origem). Nulo = item de antes do Bloco 21: só a gestão o apaga e muda o texto.';
COMMENT ON COLUMN public.task_comments.author_name IS 'Item 305, Bloco 40: o nome de quem escreveu, copiado de profiles.full_name pelo banco ao comentar; fica quando o perfil sai.';
COMMENT ON COLUMN public.task_time_logs.setor_id IS 'Item 309 (Bloco 15): o setor do Escritório das horas de uma tarefa de setor que foi excluída (task_id nulo). As horas continuam contando como do Escritório, nesse setor.';
COMMENT ON COLUMN public.task_time_logs.tarefa_nome IS 'Item 309 (Bloco 15): o nome da tarefa de setor excluída, guardado com as horas dela (task_id nulo), para os relatórios.';
COMMENT ON COLUMN public.transaction_categories.supplier_id IS 'Item 305, Bloco 49: a Despesa (2º nível de uma categoria de despesa) que é um fornecedor do cadastro. O nome segue o do fornecedor; os lançamentos e as programações nela e nos itens dela gravam o fornecedor (fornecedor_id) sozinhos.';
COMMENT ON FUNCTION public.caller_has_admin_key() IS 'Item 305, Bloco 33 (V1-31): quem chama é Sócio-administrador ativo com a chave do Titular ligada (office_admin_keys).';
COMMENT ON FUNCTION public.client_birthdays(p_ids uuid[]) IS 'Item 305, Bloco 51 (a função do Bloco 36, V1-05 parte 2, adiantada em 14/11/2026): o aniversário dos clientes do escritório — o dia e o mês para quem lê o cliente (o Colaborador, só dos clientes dos projetos que ele lê, fora as propostas); a data completa só para a gestão.';
COMMENT ON FUNCTION public.duplicate_construction_template(p_template_id uuid, p_name text) IS 'Item 305, Bloco 53: duplica um roteiro do escritório (a gestão), com as etapas, o "Concluído quando" e o "Vale para"; a cópia nasce comum.';
COMMENT ON FUNCTION public.duplicate_project_template(p_template_id uuid, p_name text) IS 'Item 305, Bloco 30 (V1-46): duplica um modelo de processo (do sistema ou do escritório) com as fases, as tarefas (descrição e estimativa) e os itens de checklist, numa transação só. A cópia é do escritório de quem duplica. Só a gestão. Devolve o id do modelo novo.';
COMMENT ON FUNCTION public.ensure_office_construction_template() IS 'Item 305, Bloco 53: a cópia padrão do roteiro de obra do sistema para o escritório de quem chama (a gestão), na primeira vez; Pro e Premium; devolve o id dela ou nulo.';
COMMENT ON FUNCTION public.fn_briefings_um_por_projeto() IS 'Item 305, Bloco 27: um briefing por projeto — a mesma regra do índice briefings_um_por_projeto (Bloco 24), com a mensagem curta "Este projeto já tem um briefing." (código 23505, dica briefing_existente).';
COMMENT ON FUNCTION public.fn_clients_guard_delete() IS 'Item 305, Bloco 4 (V1-33): recusa excluir cliente com projeto, com mensagem clara (código 23503, dica cliente_com_projeto); sem projeto, guarda o nome do cliente em cliente_avulso dos lançamentos e das programações antes de a chave soltar o vínculo. Não age na exclusão em cascata.';
COMMENT ON FUNCTION public.fn_cotacoes_preencher() IS 'Item 305, Bloco 43: preenche cada linha das Cotações a partir do pai (escritório, projeto, setor), a chave e o total do item, quem fechou; as travas do setor oculto, do fechamento e do setor e do fornecedor do escritório.';
COMMENT ON FUNCTION public.fn_office_sector_meetings_preencher() IS 'Item 305, Bloco 44: o escritório da ata do setor vem do setor; a ata não muda de setor; quem escreveu é quem está logado.';
COMMENT ON FUNCTION public.fn_office_sectors_keep_hours() IS 'Item 309 (Bloco 15): o setor do Escritório com horas lançadas — nas tarefas dele ou guardadas de tarefas excluídas (task_time_logs.setor_id) — não se exclui (dica setor_com_horas).';
COMMENT ON FUNCTION public.fn_offices_seed_default_categories() IS 'Item 305, Bloco 35 (R3): as categorias padrão do Financeiro nascem com o escritório novo (as mesmas da tela) e a marca default_categories_seeded_at é gravada; os escritórios existentes não mudam.';
COMMENT ON FUNCTION public.fn_offices_seed_quote_sectors() IS 'Item 305, Bloco 43: o escritório novo nasce com a lista de partida dos setores das Cotações.';
COMMENT ON FUNCTION public.fn_orcamentos_block_delete_with_paid() IS 'Item 305, Bloco 5 (V1-34): recusa excluir programação com lançamento pago ou recebido, com mensagem clara (código 23503, dica programacao_com_pago). Sem pago, a programação sai e os lançamentos ligados ficam, soltos (chave SET NULL). Não age na exclusão em cascata.';
COMMENT ON FUNCTION public.fn_personal_board_preencher() IS 'Item 305, Bloco 45: o dono do Meu Kanban é quem está logado e não muda; o escritório vem do perfil; o cartão só em coluna e repetição do próprio quadro.';
COMMENT ON FUNCTION public.fn_personal_cards_serie_para() IS 'Item 305, Bloco 45: excluir o cartão atual de uma repetição do Meu Kanban para a repetição.';
COMMENT ON FUNCTION public.fn_profile_hourly_rates_sync() IS 'Item 305, Bloco 34: o histórico mudou — profiles.valor_hora recebe o valor que vale hoje (sem período, 0).';
COMMENT ON FUNCTION public.fn_profile_hourly_rates_guard() IS 'Item 305, Bloco 34: em profile_hourly_rates o escritório vem da pessoa, a pessoa não troca, a data não é futura, o valor não é negativo; grava quando e quem.';
COMMENT ON FUNCTION public.fn_profiles_admin_key_off() IS 'Item 305, Bloco 33 (V1-31): a chave do Titular desliga sozinha quando a pessoa deixa de ser Sócio-administrador, é arquivada ou muda de escritório.';
COMMENT ON FUNCTION public.fn_profiles_valor_hora_to_history() IS 'Item 305, Bloco 34: profiles.valor_hora gravado direto com um valor diferente (vazio e 0 iguais) vira o período "a partir de hoje" no histórico.';
COMMENT ON FUNCTION public.fn_project_columns_sector_keep_hours() IS 'Item 309 (Bloco 15): a coluna de setor do Escritório com tarefas com horas lançadas não se exclui (dica setor_com_horas).';
COMMENT ON FUNCTION public.fn_project_tasks_agenda_com_responsavel() IS 'Item 305, Bloco 25: a tarefa agendada (início ou fim) precisa de responsável; com agendamento a mais desta rodada, o responsável só sai depois de desagendar; a antiga sem responsável fica como está enquanto as datas não mudam.';
COMMENT ON FUNCTION public.fn_project_tasks_block_delete_with_hours() IS 'Item 305, Bloco 12 (V1-29): tarefa com horas lançadas (um cronômetro ligado conta) não se apaga — nem direto, nem pela exclusão do projeto ou da série (dica tem_horas). Um registro de horas só sai por ele mesmo, à mão. A chave task_time_logs.task_id deixou de ser em cascata. Item 309 (Bloco 15): a tarefa de setor do Escritório se exclui — as horas ficam no Escritório, com o setor e o nome (setor_id, tarefa_nome); com o cronômetro ligado, não (dica cronometro_ligado).';
COMMENT ON FUNCTION public.fn_project_tasks_keep_sector_with_hours() IS 'Item 309 (Bloco 15): a tarefa de setor do Escritório com horas lançadas não sai do Escritório — muda de setor, mas não vai para um projeto nem fica sem coluna (dica setor_com_horas).';
COMMENT ON FUNCTION public.fn_projects_keep_name_in_finance() IS 'Item 305, Bloco 4 (V1-33): antes de excluir um projeto, guarda o nome dele em projeto_avulso dos lançamentos e das programações (a chave solta o vínculo). Não age na exclusão em cascata.';
COMMENT ON FUNCTION public.fn_projects_nome_repetido() IS 'Item 305, Bloco 27: o nome de um projeto ativo não se repete no escritório — a mesma regra do índice projects_title_unique_active (Bloco 22), com a mensagem curta "Já existe um projeto ativo com este nome." (código 23505, dica nome_repetido).';
COMMENT ON FUNCTION public.fn_quote_sectors_em_uso() IS 'Item 305, Bloco 43: o setor das Cotações sai da lista só se nada o usa (nenhuma cotação, nenhum fornecedor com ele como tipo).';
COMMENT ON FUNCTION public.fn_quote_sectors_nome() IS 'Item 305, Bloco 43: o setor renomeado — o texto de antes (tipo_produto) dos fornecedores daquele tipo acompanha o nome novo.';
COMMENT ON FUNCTION public.fn_suppliers_block_delete_in_use() IS 'Item 305, Bloco 2 (V1-51): recusa excluir fornecedor com lançamento ou programação, com mensagem clara (código 23503, dica fornecedor_em_uso). Não age na exclusão em cascata.';
COMMENT ON FUNCTION public.fn_suppliers_quote_sectors() IS 'Item 305, Bloco 43: o tipo múltiplo do fornecedor — só setores da lista do escritório, sem repetir; tipo_produto com os nomes juntos.';
COMMENT ON FUNCTION public.fn_task_time_blocks_agenda_com_responsavel() IS 'Item 305, Bloco 25: agendamento a mais só numa tarefa com responsável.';
COMMENT ON FUNCTION public.guard_office_admin_keys() IS 'Item 305, Bloco 33 (V1-31): em office_admin_keys só o Titular liga e desliga, só para um Sócio-administrador ativo do escritório; grava o escritório, quando e quem.';
COMMENT ON FUNCTION public.guard_office_template_margins() IS 'Item 305, Bloco 29 (V1-48): em office_template_margins só entram modelos do sistema; grava quando e quem.';
COMMENT ON FUNCTION public.guard_plan_feature_insert() IS 'Item 305, Bloco 7 (V1-03): recusa CRIAR (INSERT) o que é de plano pago sem a função no plano do escritório (dica fora_do_plano). Argumentos: a função do plano, de onde vem o escritório (office_id ou project_id) e o nome na tela. Editar, apagar e ler continuam; o sistema (sem pessoa logada) passa.';
COMMENT ON FUNCTION public.guard_projects_gestao_columns() IS 'Item 305, Bloco 8 (V1-09): o Coordenador altera as informações do projeto; arquivar, marcar perdido, o status, a etapa do funil, o cliente, a categoria, o Valor Contratado, a margem, o modelo, o progresso e o escritório são só da gestão (dica so_gestao). Roda como quem chama: passam o sistema, as funções do banco que rodam como o dono e a gestão.';
COMMENT ON FUNCTION public.guard_template_column_office() IS 'Item 305, Bloco 11 (V1-27): fase de modelo (project_columns.template_id) só num modelo de processo do próprio escritório; o modelo do sistema não ganha fase pela API (dica modelo_do_sistema). O sistema (sem pessoa logada) passa.';
COMMENT ON FUNCTION public.guard_white_label() IS 'Item 305, Bloco 7 (V1-03): pôr logo ou trocar a cor do escritório exige o Premium (white_label); tirar a logo e voltar à cor padrão #2C8EA9 continuam livres (vazio conta como sem logo e como a cor padrão; a cor é comparada em maiúsculas); o sistema (sem pessoa logada) passa.';
COMMENT ON FUNCTION public.member_can_read_project(p_project_id uuid) IS 'Item 305, Bloco 31 (V1-16): o Colaborador lê o projeto em que está na equipe ou em que é o responsável ou o colaborador de uma tarefa, o responsável por um item de checklist ou segue uma tarefa. Roda como o dono do banco (sem laço entre projects e project_tasks).';
COMMENT ON FUNCTION public.personal_card_set_done(p_card uuid, p_done boolean, p_hoje date) IS 'Item 305, Bloco 45: a bolinha do Meu Kanban — concluir ou reabrir; concluir o cartão atual de uma repetição faz nascer o próximo na primeira coluna, com o mesmo horário (Bloco 47).';
COMMENT ON FUNCTION public.personal_repeat_next(p_dia date, p_frequency text, p_anchor smallint) IS 'Item 305, Bloco 45: a data seguinte de uma repetição do Meu Kanban (diária, semanal ou mensal no dia da série).';
COMMENT ON FUNCTION public.save_construction_template(p_template_id uuid, p_name text, p_stages jsonb) IS 'Item 305, Bloco 30 (V1-46): grava o nome e as etapas do roteiro de obra (só a diferença: tira, atualiza e cria), numa transação só. Só a gestão. Devolve quantas etapas ficaram.';
COMMENT ON FUNCTION public.save_crm_funnel(p_stages jsonb, p_moves jsonb) IS 'Item 305, Bloco 30 (V1-46): grava as etapas do funil e leva as propostas das etapas renomeadas ou tiradas, numa transação só. Só a gestão. Devolve quantos projetos mudaram de etapa.';
COMMENT ON FUNCTION public.task_in_my_office(p_task_id uuid) IS 'Item 305, Bloco 31 (V1-16): a tarefa é do escritório da pessoa (com projeto, o projeto também), sem depender de a pessoa ler o projeto — a regra de lançar horas (task_time_logs_insert).';
COMMENT ON FUNCTION public.task_project_titles(p_task_ids uuid[]) IS 'Item 305, Bloco 41: o nome do projeto (e se é proposta / arquivado) de cada tarefa que quem chama tem como sua; nada mais do projeto. Para a tela mostrar a tarefa de proposta com o nome, sem abrir o projeto.';
