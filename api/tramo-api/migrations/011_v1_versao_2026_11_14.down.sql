-- 011_v1_versao_2026_11_14.down.sql: desfaz a 011 (volta o banco ao v2 com 001..010).
--
-- GERADO pela mesma comparacao de catalogo da 011, no sentido contrario. As tabelas novas da 011 (Cotacoes, Meu
-- Kanban, atas, valor/hora por periodo, chave do Titular, margem por escritorio) e o que foi gravado nelas se perdem;
-- as colunas novas tambem. Os dados preenchidos pela 011 (escritorio dos itens de checklist) ficam.

SET LOCAL check_function_bodies = off;

-- ---- policies que saem ou mudam (96)
DROP POLICY "briefing_templates_delete_gestao" ON public.briefing_templates;
DROP POLICY "briefing_templates_insert_gestao" ON public.briefing_templates;
DROP POLICY "briefing_templates_update_gestao" ON public.briefing_templates;
DROP POLICY "briefings_colaborador" ON public.briefings;
DROP POLICY "briefings_coordenador" ON public.briefings;
DROP POLICY "briefings_delete_gestao" ON public.briefings;
DROP POLICY "briefings_portal_plano" ON public.briefings;
DROP POLICY "Office Manage Clients" ON public.clients;
DROP POLICY "Office View Clients" ON public.clients;
DROP POLICY "clients_colaborador" ON public.clients;
DROP POLICY "clients_delete_gestao" ON public.clients;
DROP POLICY "clients_insert_gestao" ON public.clients;
DROP POLICY "clients_update_gestao" ON public.clients;
DROP POLICY "Office members can manage construction template stages" ON public.construction_template_stages;
DROP POLICY "Office members can view construction template stages" ON public.construction_template_stages;
DROP POLICY "construction_template_stages_delete_gestao" ON public.construction_template_stages;
DROP POLICY "construction_template_stages_insert_gestao" ON public.construction_template_stages;
DROP POLICY "construction_template_stages_update_gestao" ON public.construction_template_stages;
DROP POLICY "Office members can create construction templates" ON public.construction_templates;
DROP POLICY "Office members can delete own construction templates" ON public.construction_templates;
DROP POLICY "Office members can update own construction templates" ON public.construction_templates;
DROP POLICY "Office members can view own construction templates" ON public.construction_templates;
DROP POLICY "construction_templates_delete_gestao" ON public.construction_templates;
DROP POLICY "construction_templates_insert_gestao" ON public.construction_templates;
DROP POLICY "construction_templates_update_gestao" ON public.construction_templates;
DROP POLICY "Guests can view project receipts" ON public.lancamentos;
DROP POLICY "Strict Finance Lancamentos" ON public.lancamentos;
DROP POLICY "lancamentos_portal_plano" ON public.lancamentos;
DROP POLICY "office_hidden_templates_delete_gestao" ON public.office_hidden_templates;
DROP POLICY "office_hidden_templates_insert_gestao" ON public.office_hidden_templates;
DROP POLICY "office_hidden_templates_update_gestao" ON public.office_hidden_templates;
DROP POLICY "office_sectors_delete" ON public.office_sectors;
DROP POLICY "office_sectors_insert" ON public.office_sectors;
DROP POLICY "office_sectors_select" ON public.office_sectors;
DROP POLICY "office_sectors_update" ON public.office_sectors;
DROP POLICY "office_template_order_delete_gestao" ON public.office_template_order;
DROP POLICY "office_template_order_insert_gestao" ON public.office_template_order;
DROP POLICY "office_template_order_policy" ON public.office_template_order;
DROP POLICY "office_template_order_update_gestao" ON public.office_template_order;
DROP POLICY "Users can view their own office" ON public.offices;
DROP POLICY "Strict Finance Orcamentos" ON public.orcamentos;
DROP POLICY "profiles_delete_so_pendente" ON public.profiles;
DROP POLICY "project_construction_notes_colaborador" ON public.project_construction_notes;
DROP POLICY "project_construction_notes_portal_plano" ON public.project_construction_notes;
DROP POLICY "project_construction_stages_colaborador" ON public.project_construction_stages;
DROP POLICY "project_construction_stages_portal_plano" ON public.project_construction_stages;
DROP POLICY "project_files_delete_gestao" ON public.project_files;
DROP POLICY "project_files_portal_plano" ON public.project_files;
DROP POLICY "project_folders_delete_vazia" ON public.project_folders;
DROP POLICY "project_folders_portal_plano" ON public.project_folders;
DROP POLICY "Team members can manage project guests" ON public.project_guests;
DROP POLICY "project_guests_delete_gestao" ON public.project_guests;
DROP POLICY "project_guests_insert_gestao" ON public.project_guests;
DROP POLICY "project_guests_update_gestao" ON public.project_guests;
DROP POLICY "project_items_delete_gestao" ON public.project_items;
DROP POLICY "project_items_portal_plano" ON public.project_items;
DROP POLICY "project_meetings_colaborador" ON public.project_meetings;
DROP POLICY "project_meetings_delete_gestao" ON public.project_meetings;
DROP POLICY "project_meetings_insert_coordenador" ON public.project_meetings;
DROP POLICY "project_meetings_portal_plano" ON public.project_meetings;
DROP POLICY "project_meetings_update_autor" ON public.project_meetings;
DROP POLICY "project_references_delete_gestao" ON public.project_references;
DROP POLICY "project_references_portal_plano" ON public.project_references;
DROP POLICY "project_tasks_update_colaborador" ON public.project_tasks;
DROP POLICY "project_template_task_checklists_delete_gestao" ON public.project_template_task_checklists;
DROP POLICY "project_template_task_checklists_insert_gestao" ON public.project_template_task_checklists;
DROP POLICY "project_template_task_checklists_update_gestao" ON public.project_template_task_checklists;
DROP POLICY "project_template_tasks_delete_gestao" ON public.project_template_tasks;
DROP POLICY "project_template_tasks_insert_gestao" ON public.project_template_tasks;
DROP POLICY "project_template_tasks_update_gestao" ON public.project_template_tasks;
DROP POLICY "project_templates_delete" ON public.project_templates;
DROP POLICY "project_templates_insert" ON public.project_templates;
DROP POLICY "project_templates_select" ON public.project_templates;
DROP POLICY "project_templates_update" ON public.project_templates;
DROP POLICY "projects_colaborador" ON public.projects;
DROP POLICY "projects_delete" ON public.projects;
DROP POLICY "projects_insert" ON public.projects;
DROP POLICY "projects_portal_plano" ON public.projects;
DROP POLICY "projects_select" ON public.projects;
DROP POLICY "projects_update" ON public.projects;
DROP POLICY "Management manage suppliers" ON public.suppliers;
DROP POLICY "task_checklists_colaborador" ON public.task_checklists;
DROP POLICY "task_checklists_delete_autor" ON public.task_checklists;
DROP POLICY "task_comments_colaborador" ON public.task_comments;
DROP POLICY "Users can add followers in their office" ON public.task_followers;
DROP POLICY "Users can remove followers in their office" ON public.task_followers;
DROP POLICY "Users can view followers in their office" ON public.task_followers;
DROP POLICY "task_recurrences_delete_dono" ON public.task_recurrences;
DROP POLICY "task_recurrences_insert_responsavel" ON public.task_recurrences;
DROP POLICY "task_recurrences_office_policy" ON public.task_recurrences;
DROP POLICY "task_recurrences_update_responsavel" ON public.task_recurrences;
DROP POLICY "task_time_blocks_colaborador" ON public.task_time_blocks;
DROP POLICY "task_time_logs_colaborador" ON public.task_time_logs;
DROP POLICY "task_time_logs_insert" ON public.task_time_logs;
DROP POLICY "Gerenciar time_logs do escritório" ON public.time_logs;
DROP POLICY "Ver time_logs do escritório" ON public.time_logs;

-- ---- gatilhos que saem ou mudam (92)
DROP TRIGGER a0_somente_leitura ON public.briefing_templates;
DROP TRIGGER trg_briefing_templates_plano ON public.briefing_templates;
DROP TRIGGER a0_somente_leitura ON public.briefings;
DROP TRIGGER a_guard_briefings_um_por_projeto ON public.briefings;
DROP TRIGGER a0_somente_leitura ON public.clients;
DROP TRIGGER trg_clients_guard_delete ON public.clients;
DROP TRIGGER a0_somente_leitura ON public.configuracoes_financeiras;
DROP TRIGGER a0_somente_leitura ON public.construction_template_stages;
DROP TRIGGER a0_somente_leitura ON public.construction_templates;
DROP TRIGGER a_guard_construction_templates_padrao ON public.construction_templates;
DROP TRIGGER trg_construction_templates_plano ON public.construction_templates;
DROP TRIGGER a0_somente_leitura ON public.kanban_columns;
DROP TRIGGER a0_somente_leitura ON public.lancamento_anexos;
DROP TRIGGER a0_somente_leitura ON public.lancamentos;
DROP TRIGGER trg_lancamentos_fornecedor_da_despesa ON public.lancamentos;
DROP TRIGGER a0_somente_leitura ON public.metas_categorias;
DROP TRIGGER a0_somente_leitura ON public.metas_financeiras;
DROP TRIGGER trg_metas_financeiras_plano ON public.metas_financeiras;
DROP TRIGGER a0_somente_leitura ON public.office_business_hours;
DROP TRIGGER a0_somente_leitura ON public.office_crm_funnel;
DROP TRIGGER a0_somente_leitura ON public.office_hidden_briefing_templates;
DROP TRIGGER a0_somente_leitura ON public.office_hidden_templates;
DROP TRIGGER a0_somente_leitura ON public.office_learned_questions;
DROP TRIGGER a0_somente_leitura ON public.office_member_colors;
DROP TRIGGER a0_somente_leitura ON public.office_sectors;
DROP TRIGGER trg_office_sectors_keep_hours ON public.office_sectors;
DROP TRIGGER trg_office_sectors_plano ON public.office_sectors;
DROP TRIGGER a0_somente_leitura ON public.office_template_order;
DROP TRIGGER a0_somente_leitura ON public.offices;
DROP TRIGGER trg_offices_seed_default_categories ON public.offices;
DROP TRIGGER trg_offices_seed_quote_sectors ON public.offices;
DROP TRIGGER trg_offices_white_label ON public.offices;
DROP TRIGGER a0_somente_leitura ON public.orcamentos;
DROP TRIGGER trg_orcamentos_block_delete_with_paid ON public.orcamentos;
DROP TRIGGER trg_orcamentos_fornecedor_da_despesa ON public.orcamentos;
DROP TRIGGER a0_somente_leitura ON public.profile_role_changes;
DROP TRIGGER a0_somente_leitura ON public.profiles;
DROP TRIGGER trg_profiles_admin_key_off ON public.profiles;
DROP TRIGGER trg_profiles_valor_hora_historico ON public.profiles;
DROP TRIGGER a0_somente_leitura ON public.project_columns;
DROP TRIGGER trg_project_columns_sector_keep_hours ON public.project_columns;
DROP TRIGGER trg_project_columns_template_office ON public.project_columns;
DROP TRIGGER a0_somente_leitura ON public.project_construction_notes;
DROP TRIGGER trg_project_construction_notes_plano ON public.project_construction_notes;
DROP TRIGGER a0_somente_leitura ON public.project_construction_stages;
DROP TRIGGER a0_somente_leitura ON public.project_files;
DROP TRIGGER a0_somente_leitura ON public.project_folders;
DROP TRIGGER a0_somente_leitura ON public.project_guests;
DROP TRIGGER a0_somente_leitura ON public.project_items;
DROP TRIGGER a0_somente_leitura ON public.project_meetings;
DROP TRIGGER a0_somente_leitura ON public.project_proposals;
DROP TRIGGER trg_project_proposals_plano ON public.project_proposals;
DROP TRIGGER a0_somente_leitura ON public.project_recolhimentos;
DROP TRIGGER a0_somente_leitura ON public.project_references;
DROP TRIGGER a0_somente_leitura ON public.project_tasks;
DROP TRIGGER a_guard_project_tasks_agenda ON public.project_tasks;
DROP TRIGGER a_guard_project_tasks_campos ON public.project_tasks;
DROP TRIGGER trg_project_tasks_block_delete_with_hours ON public.project_tasks;
DROP TRIGGER trg_project_tasks_keep_sector_with_hours ON public.project_tasks;
DROP TRIGGER trigger_set_completed_at ON public.project_tasks;
DROP TRIGGER a0_somente_leitura ON public.project_team_members;
DROP TRIGGER a0_somente_leitura ON public.project_template_task_checklists;
DROP TRIGGER a0_somente_leitura ON public.project_template_tasks;
DROP TRIGGER a0_somente_leitura ON public.project_templates;
DROP TRIGGER a0_somente_leitura ON public.projects;
DROP TRIGGER a_guard_projects_gestao ON public.projects;
DROP TRIGGER a_guard_projects_nome_repetido ON public.projects;
DROP TRIGGER trg_projects_keep_name_in_finance ON public.projects;
DROP TRIGGER a0_somente_leitura ON public.suppliers;
DROP TRIGGER trg_suppliers_block_delete_in_use ON public.suppliers;
DROP TRIGGER trg_suppliers_category_name ON public.suppliers;
DROP TRIGGER trg_suppliers_plano ON public.suppliers;
DROP TRIGGER trg_suppliers_quote_sectors ON public.suppliers;
DROP TRIGGER a0_somente_leitura ON public.task_activity_log;
DROP TRIGGER a0_somente_leitura ON public.task_checklist_items;
DROP TRIGGER a00_task_checklists_office ON public.task_checklists;
DROP TRIGGER a0_somente_leitura ON public.task_checklists;
DROP TRIGGER trg_task_checklists_autor ON public.task_checklists;
DROP TRIGGER trg_task_checklists_guard_update ON public.task_checklists;
DROP TRIGGER a0_somente_leitura ON public.task_collaborators;
DROP TRIGGER a0_somente_leitura ON public.task_comments;
DROP TRIGGER a_task_comments_author_name ON public.task_comments;
DROP TRIGGER a0_somente_leitura ON public.task_followers;
DROP TRIGGER a0_somente_leitura ON public.task_recurrences;
DROP TRIGGER a0_somente_leitura ON public.task_status_history;
DROP TRIGGER a0_somente_leitura ON public.task_time_blocks;
DROP TRIGGER a_guard_task_time_blocks_agenda ON public.task_time_blocks;
DROP TRIGGER a0_somente_leitura ON public.task_time_logs;
DROP TRIGGER a0_somente_leitura ON public.time_logs;
DROP TRIGGER a0_somente_leitura ON public.transaction_categories;
DROP TRIGGER trg_prevent_supplier_category_children ON public.transaction_categories;
DROP TRIGGER a0_somente_leitura ON public.work_shifts;

-- ---- chaves estrangeiras que saem ou mudam (16)
ALTER TABLE public.construction_templates DROP CONSTRAINT construction_templates_source_template_id_fkey;
ALTER TABLE public.construction_templates DROP CONSTRAINT construction_templates_user_id_fkey;
ALTER TABLE public.lancamentos DROP CONSTRAINT fk_lancamentos_categoria;
ALTER TABLE public.lancamentos DROP CONSTRAINT fk_lancamentos_cliente;
ALTER TABLE public.notifications DROP CONSTRAINT notifications_actor_id_fkey;
ALTER TABLE public.orcamentos DROP CONSTRAINT fk_orcamentos_categoria;
ALTER TABLE public.orcamentos DROP CONSTRAINT fk_orcamentos_cliente;
ALTER TABLE public.projects DROP CONSTRAINT fk_projects_category;
ALTER TABLE public.projects DROP CONSTRAINT projects_client_id_fkey;
ALTER TABLE public.task_activity_log DROP CONSTRAINT task_activity_log_actor_id_fkey;
ALTER TABLE public.task_checklists DROP CONSTRAINT task_checklists_created_by_fkey;
ALTER TABLE public.task_checklists DROP CONSTRAINT task_checklists_user_id_fkey;
ALTER TABLE public.task_comments DROP CONSTRAINT task_comments_user_id_fkey;
ALTER TABLE public.task_time_logs DROP CONSTRAINT task_time_logs_setor_id_fkey;
ALTER TABLE public.task_time_logs DROP CONSTRAINT task_time_logs_task_id_fkey;
ALTER TABLE public.transaction_categories DROP CONSTRAINT transaction_categories_supplier_id_fkey;

-- ---- chaves e checks que saem ou mudam (3)
ALTER TABLE public.construction_templates DROP CONSTRAINT construction_templates_sistema_check;
ALTER TABLE public.profiles DROP CONSTRAINT profiles_role_check;
ALTER TABLE public.task_time_logs DROP CONSTRAINT task_time_logs_tarefa_ou_setor;

-- ---- indices que saem ou mudam (5)
DROP INDEX public.briefings_um_por_projeto;
DROP INDEX public.construction_templates_padrao_unico;
DROP INDEX public.projects_title_unique_active;
DROP INDEX public.idx_transaction_categories_supplier;
DROP INDEX public.uq_transaction_categories_supplier;

-- ---- tabelas que saem (1)
DROP TABLE public.office_admin_keys, public.office_quote_sectors, public.office_sector_meetings, public.office_template_margins, public.personal_board_cards, public.personal_board_columns, public.personal_board_series, public.profile_hourly_rates, public.project_quote_hidden_sectors, public.project_quote_items, public.project_quote_partial_closings, public.project_quotes;

-- ---- colunas que saem (15)
ALTER TABLE public.construction_template_stages DROP COLUMN concluido_quando;
ALTER TABLE public.construction_template_stages DROP COLUMN vale_para;
ALTER TABLE public.construction_templates DROP COLUMN is_system;
ALTER TABLE public.construction_templates DROP COLUMN is_default;
ALTER TABLE public.construction_templates DROP COLUMN source_template_id;
ALTER TABLE public.lancamentos DROP COLUMN entra_saude_projeto;
ALTER TABLE public.suppliers DROP COLUMN quote_sector_ids;
ALTER TABLE public.orcamentos DROP COLUMN cliente_avulso;
ALTER TABLE public.orcamentos DROP COLUMN projeto_avulso;
ALTER TABLE public.orcamentos DROP COLUMN entra_saude_projeto;
ALTER TABLE public.task_checklists DROP COLUMN created_by;
ALTER TABLE public.task_comments DROP COLUMN author_name;
ALTER TABLE public.task_time_logs DROP COLUMN setor_id;
ALTER TABLE public.task_time_logs DROP COLUMN tarefa_nome;
ALTER TABLE public.transaction_categories DROP COLUMN supplier_id;

-- ---- funcoes que saem (58)
DROP FUNCTION public.caller_has_admin_key();
DROP FUNCTION public.client_birthdays(p_ids uuid[]);
DROP FUNCTION public.delete_briefing_item(p_item_id uuid);
DROP FUNCTION public.duplicate_construction_template(p_template_id uuid, p_name text);
DROP FUNCTION public.duplicate_project_template(p_template_id uuid, p_name text);
DROP FUNCTION public.ensure_office_construction_template();
DROP FUNCTION public.fn_briefings_um_por_projeto();
DROP FUNCTION public.fn_clients_guard_delete();
DROP FUNCTION public.fn_cotacoes_preencher();
DROP FUNCTION public.fn_lancamentos_fornecedor_da_despesa();
DROP FUNCTION public.fn_office_sector_meetings_preencher();
DROP FUNCTION public.fn_office_sectors_keep_hours();
DROP FUNCTION public.fn_offices_seed_default_categories();
DROP FUNCTION public.fn_offices_seed_quote_sectors();
DROP FUNCTION public.fn_orcamentos_block_delete_with_paid();
DROP FUNCTION public.fn_personal_board_preencher();
DROP FUNCTION public.fn_personal_cards_serie_para();
DROP FUNCTION public.fn_profile_hourly_rates_sync();
DROP FUNCTION public.fn_profile_hourly_rates_guard();
DROP FUNCTION public.fn_profiles_admin_key_off();
DROP FUNCTION public.fn_profiles_valor_hora_to_history();
DROP FUNCTION public.fn_project_columns_sector_keep_hours();
DROP FUNCTION public.fn_project_tasks_agenda_com_responsavel();
DROP FUNCTION public.fn_project_tasks_block_delete_with_hours();
DROP FUNCTION public.fn_project_tasks_guard_campos();
DROP FUNCTION public.fn_project_tasks_keep_sector_with_hours();
DROP FUNCTION public.fn_projects_keep_name_in_finance();
DROP FUNCTION public.fn_projects_nome_repetido();
DROP FUNCTION public.fn_quote_sectors_em_uso();
DROP FUNCTION public.fn_quote_sectors_nome();
DROP FUNCTION public.fn_suppliers_block_delete_in_use();
DROP FUNCTION public.fn_suppliers_category_name();
DROP FUNCTION public.fn_suppliers_quote_sectors();
DROP FUNCTION public.fn_task_checklists_autor();
DROP FUNCTION public.fn_task_checklists_guard_update();
DROP FUNCTION public.fn_task_checklists_office();
DROP FUNCTION public.fn_task_comments_author_name();
DROP FUNCTION public.fn_task_time_blocks_agenda_com_responsavel();
DROP FUNCTION public.guard_construction_templates_padrao();
DROP FUNCTION public.guard_office_admin_keys();
DROP FUNCTION public.guard_office_template_margins();
DROP FUNCTION public.guard_plan_feature_insert();
DROP FUNCTION public.guard_projects_gestao_columns();
DROP FUNCTION public.guard_somente_leitura();
DROP FUNCTION public.guard_template_column_office();
DROP FUNCTION public.guard_white_label();
DROP FUNCTION public.guest_portal_allows(p_project_id uuid, p_feature text);
DROP FUNCTION public.guest_portal_allows_object(p_bucket text, p_name text);
DROP FUNCTION public.is_portal_guest();
DROP FUNCTION public.member_can_read_project(p_project_id uuid);
DROP FUNCTION public.office_birthdays();
DROP FUNCTION public.personal_card_set_done(p_card uuid, p_done boolean, p_hoje date);
DROP FUNCTION public.personal_repeat_next(p_dia date, p_frequency text, p_anchor smallint);
DROP FUNCTION public.profile_private(p_ids uuid[]);
DROP FUNCTION public.save_construction_template(p_template_id uuid, p_name text, p_stages jsonb);
DROP FUNCTION public.save_crm_funnel(p_stages jsonb, p_moves jsonb);
DROP FUNCTION public.task_in_my_office(p_task_id uuid);
DROP FUNCTION public.task_project_titles(p_task_ids uuid[]);

-- ---- colunas novas ou alteradas (2)
ALTER TABLE public.construction_templates ALTER COLUMN office_id SET NOT NULL;
ALTER TABLE public.construction_templates ALTER COLUMN user_id SET NOT NULL;

-- ---- funcoes novas ou alteradas (31)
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
CREATE OR REPLACE FUNCTION public.caller_role()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT role FROM public.profiles WHERE id = auth.uid()
$function$;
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
CREATE OR REPLACE FUNCTION public.guard_projects_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Funcoes do banco (SECURITY DEFINER) e manutencao rodam como outro usuario: passam.
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;

  IF public.has_role(ARRAY['owner', 'admin', 'manager']) THEN RETURN NEW; END IF;

  -- Os demais papeis: so a fase atual do projeto (Kanban pessoal). Qualquer outra coluna diferente e recusada.
  IF (to_jsonb(NEW) - ARRAY['current_column_id', 'updated_at'])
     IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['current_column_id', 'updated_at']) THEN
    RAISE EXCEPTION 'Somente owner, admin ou manager alteram o projeto' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $function$;

-- ---- chaves primarias, unicas e checks (1)
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check CHECK ((role = ANY (ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'team'::text, 'member'::text, 'client'::text])));

-- ---- chaves estrangeiras (13)
ALTER TABLE public.construction_templates ADD CONSTRAINT construction_templates_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.lancamentos ADD CONSTRAINT fk_lancamentos_categoria FOREIGN KEY (categoria_id) REFERENCES transaction_categories(id) ON DELETE SET NULL;
ALTER TABLE public.lancamentos ADD CONSTRAINT fk_lancamentos_cliente FOREIGN KEY (cliente_id) REFERENCES clients(id) ON DELETE CASCADE;
ALTER TABLE public.lancamentos ADD CONSTRAINT lancamentos_orcamento_origem_id_fkey FOREIGN KEY (orcamento_origem_id) REFERENCES orcamentos(id) ON DELETE CASCADE;
ALTER TABLE public.orcamentos ADD CONSTRAINT fk_orcamentos_categoria FOREIGN KEY (categoria_id) REFERENCES transaction_categories(id) ON DELETE SET NULL;
ALTER TABLE public.orcamentos ADD CONSTRAINT fk_orcamentos_cliente FOREIGN KEY (cliente_id) REFERENCES clients(id) ON DELETE CASCADE;
ALTER TABLE public.project_construction_notes ADD CONSTRAINT project_construction_notes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE public.projects ADD CONSTRAINT fk_projects_category FOREIGN KEY (category_id) REFERENCES transaction_categories(id) ON DELETE SET NULL;
ALTER TABLE public.projects ADD CONSTRAINT projects_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
ALTER TABLE public.task_activity_log ADD CONSTRAINT task_activity_log_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES profiles(id) ON UPDATE CASCADE;
ALTER TABLE public.task_checklists ADD CONSTRAINT task_checklists_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.task_comments ADD CONSTRAINT task_comments_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE public.task_time_logs ADD CONSTRAINT task_time_logs_task_id_fkey FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE;

-- ---- gatilhos (3)
CREATE TRIGGER trigger_set_completed_at BEFORE UPDATE ON public.project_tasks FOR EACH ROW EXECUTE FUNCTION set_completed_at();
CREATE TRIGGER a_guard_projects_update BEFORE UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION guard_projects_update();
CREATE TRIGGER trg_prevent_supplier_category_children BEFORE INSERT ON public.transaction_categories FOR EACH ROW EXECUTE FUNCTION fn_prevent_supplier_category_children();

-- ---- policies (29)
CREATE POLICY "Office View Clients" ON public.clients
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((office_id IN ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))));
CREATE POLICY "Office members can manage construction template stages" ON public.construction_template_stages
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING ((construction_template_id IN ( SELECT construction_templates.id
   FROM construction_templates
  WHERE (construction_templates.office_id = ( SELECT profiles.office_id
           FROM profiles
          WHERE (profiles.id = auth.uid())
         LIMIT 1)))))
  WITH CHECK ((construction_template_id IN ( SELECT construction_templates.id
   FROM construction_templates
  WHERE (construction_templates.office_id = ( SELECT profiles.office_id
           FROM profiles
          WHERE (profiles.id = auth.uid())
         LIMIT 1)))));
CREATE POLICY "Office members can view construction template stages" ON public.construction_template_stages
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((construction_template_id IN ( SELECT construction_templates.id
   FROM construction_templates
  WHERE (construction_templates.office_id = ( SELECT profiles.office_id
           FROM profiles
          WHERE (profiles.id = auth.uid())
         LIMIT 1)))));
CREATE POLICY "Office members can create construction templates" ON public.construction_templates
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK ((office_id = ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid())
 LIMIT 1)));
CREATE POLICY "Office members can delete own construction templates" ON public.construction_templates
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING ((office_id = ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid())
 LIMIT 1)));
CREATE POLICY "Office members can update own construction templates" ON public.construction_templates
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING ((office_id = ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid())
 LIMIT 1)))
  WITH CHECK ((office_id = ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid())
 LIMIT 1)));
CREATE POLICY "Office members can view own construction templates" ON public.construction_templates
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((office_id = ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid())
 LIMIT 1)));
CREATE POLICY "Guests can view project receipts" ON public.lancamentos
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING (((tipo = 'receita'::text) AND (EXISTS ( SELECT 1
   FROM project_guests pg
  WHERE ((pg.project_id = lancamentos.projeto_id) AND (pg.user_id = auth.uid()) AND (pg.status = 'active'::text)))) AND ((categoria_id IS NULL) OR (NOT fn_category_excludes_project_health(categoria_id)))));
CREATE POLICY "Strict Finance Lancamentos" ON public.lancamentos
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (((office_id IN ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))) AND (EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = ANY (ARRAY['owner'::text, 'admin'::text])))))));
CREATE POLICY "Member Vê Projetos" ON public.projects
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((has_role(ARRAY['member'::text]) AND (office_id = get_my_office_id())));
CREATE POLICY "Office View Projects" ON public.projects
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((office_id IN ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))));
CREATE POLICY "projects_delete_management" ON public.projects
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])));
CREATE POLICY "projects_insert_management" ON public.projects
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])));
CREATE POLICY "projects_update_office" ON public.projects
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING ((office_id = get_my_office_id()))
  WITH CHECK ((office_id = get_my_office_id()));
CREATE POLICY "Management manage suppliers" ON public.suppliers
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'team'::text]) AND (office_id = get_my_office_id())))
  WITH CHECK ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'team'::text]) AND (office_id = get_my_office_id())));
CREATE POLICY "office_sectors_policy" ON public.office_sectors
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((office_id = get_my_office_id()))
  WITH CHECK ((office_id = get_my_office_id()));
CREATE POLICY "office_template_order_policy" ON public.office_template_order
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((office_id = ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))));
CREATE POLICY "Users can view their own office" ON public.offices
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((id IN ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))));
CREATE POLICY "Strict Finance Orcamentos" ON public.orcamentos
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (((office_id IN ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))) AND (EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = ANY (ARRAY['owner'::text, 'admin'::text])))))));
CREATE POLICY "Team members can manage project guests" ON public.project_guests
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING ((office_id = ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid())
 LIMIT 1)))
  WITH CHECK ((office_id = ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid())
 LIMIT 1)));
CREATE POLICY "Isolamento_Templates" ON public.project_templates
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (((is_system = true) OR (office_id = get_my_office_id())))
  WITH CHECK (((office_id = get_my_office_id()) AND (is_system = false)));
CREATE POLICY "Prevent delete of system templates" ON public.project_templates
  AS PERMISSIVE
  FOR DELETE
  TO public
  USING (((is_system = false) AND (office_id = get_my_office_id())));
CREATE POLICY "Users can add followers in their office" ON public.task_followers
  AS PERMISSIVE
  FOR INSERT
  TO public
  WITH CHECK ((office_id IN ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))));
CREATE POLICY "Users can remove followers in their office" ON public.task_followers
  AS PERMISSIVE
  FOR DELETE
  TO public
  USING ((office_id IN ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))));
CREATE POLICY "Users can view followers in their office" ON public.task_followers
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((office_id IN ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))));
CREATE POLICY "task_recurrences_office_policy" ON public.task_recurrences
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((office_id = ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))));
CREATE POLICY "task_time_logs_insert" ON public.task_time_logs
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((office_id = get_my_office_id()) AND (EXISTS ( SELECT 1
   FROM (project_tasks pt
     LEFT JOIN projects p ON ((p.id = pt.project_id)))
  WHERE ((pt.id = task_time_logs.task_id) AND ((p.office_id = get_my_office_id()) OR ((pt.project_id IS NULL) AND (pt.office_id = get_my_office_id())))))) AND ((user_id = auth.uid()) OR (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AND (EXISTS ( SELECT 1
   FROM profiles pr
  WHERE ((pr.id = task_time_logs.user_id) AND (pr.office_id = get_my_office_id()) AND (pr.is_active IS NOT FALSE)))))) AND (COALESCE(is_manual, false) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR (EXISTS ( SELECT 1
   FROM project_tasks pt2
  WHERE ((pt2.id = task_time_logs.task_id) AND ((pt2.assignee_id = auth.uid()) OR is_project_team_member(pt2.project_id))))))));
CREATE POLICY "Gerenciar time_logs do escritório" ON public.time_logs
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((office_id IN ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))));
CREATE POLICY "Ver time_logs do escritório" ON public.time_logs
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((office_id IN ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))));

-- ---- permissoes (4)
REVOKE EXECUTE ON FUNCTION public.notif_local_day(ts timestamp with time zone) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.guard_projects_update() FROM PUBLIC;
GRANT DELETE ON public.project_recolhimentos TO authenticated;
GRANT UPDATE ON public.project_team_members TO authenticated;
