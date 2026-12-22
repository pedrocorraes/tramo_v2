-- =============================================================================
-- 002_rls_policies.sql - GERADO por backend/db/tools/generate-baseline.cjs. NAO EDITE A MAO.
--
-- RLS habilitada e as 190 policies de "public" exatamente como estao no Supabase de producao.
-- Elas so atuam quando a conexao assume o papel "authenticated" (SET LOCAL ROLE); o dono das
-- tabelas as ignora. Servem de segunda barreira atras da API (ver backend/db/README.md).
-- Policies do schema storage nao entram: o storage de arquivos passa a ser da API.
-- =============================================================================

ALTER TABLE public._seed_traco_vivo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backup_templates_json ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.briefing_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.briefings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categorias_projetos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.configuracoes_financeiras ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.construction_template_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.construction_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.extracao_matriz ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kanban_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kanban_columns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lancamento_anexos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lancamentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.license_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.metas_categorias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.metas_financeiras ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.office_business_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.office_crm_funnel ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.office_hidden_briefing_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.office_hidden_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.office_learned_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.office_licenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.office_member_colors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.office_sectors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.office_template_order ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orcamentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orcamentos_despesas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orcamentos_receitas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_features ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_role_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_columns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_construction_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_construction_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_guests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_recolhimentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_references ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_template_task_checklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_template_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_activity_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_checklist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_checklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_collaborators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_followers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_recurrences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_time_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_time_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.time_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transaction_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_shifts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "briefing_templates_delete" ON public.briefing_templates
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND (is_system_template = false)));

CREATE POLICY "briefing_templates_insert" ON public.briefing_templates
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((office_id = get_my_office_id()) AND (is_system_template = false)));

CREATE POLICY "briefing_templates_select" ON public.briefing_templates
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING (((is_system_template = true) OR (office_id = get_my_office_id())));

CREATE POLICY "briefing_templates_update" ON public.briefing_templates
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND (is_system_template = false)))
  WITH CHECK (((office_id = get_my_office_id()) AND (is_system_template = false)));

CREATE POLICY "Gestão Total Briefings" ON public.briefings
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AND (office_id = get_my_office_id())))
  WITH CHECK ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AND (office_id = get_my_office_id())));

CREATE POLICY "Member Vê Briefings" ON public.briefings
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((has_role(ARRAY['member'::text]) AND (office_id = get_my_office_id())));

CREATE POLICY "Team Edita Briefings" ON public.briefings
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((has_role(ARRAY['team'::text]) AND (office_id = get_my_office_id())))
  WITH CHECK ((has_role(ARRAY['team'::text]) AND (office_id = get_my_office_id())));

CREATE POLICY "briefings_guest_client_select" ON public.briefings
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM project_guests pg
  WHERE ((pg.project_id = briefings.project_id) AND (pg.user_id = auth.uid()) AND (pg.status = 'active'::text) AND (pg.access_level = 'client'::text)))));

CREATE POLICY "Permitir leitura para autenticados" ON public.categorias_projetos
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((auth.role() = 'authenticated'::text));

CREATE POLICY "Gestão Total Clientes" ON public.clients
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AND (office_id = get_my_office_id())))
  WITH CHECK ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AND (office_id = get_my_office_id())));

CREATE POLICY "Management create clients" ON public.clients
  AS PERMISSIVE
  FOR INSERT
  TO public
  WITH CHECK (((office_id = ( SELECT get_my_claim.claimed_office_id
   FROM get_my_claim() get_my_claim(claimed_office_id, claimed_role))) AND (( SELECT get_my_claim.claimed_role
   FROM get_my_claim() get_my_claim(claimed_office_id, claimed_role)) = ANY (ARRAY['owner'::text, 'admin'::text, 'manager'::text]))));

CREATE POLICY "Management delete clients" ON public.clients
  AS PERMISSIVE
  FOR DELETE
  TO public
  USING (((office_id = ( SELECT get_my_claim.claimed_office_id
   FROM get_my_claim() get_my_claim(claimed_office_id, claimed_role))) AND (( SELECT get_my_claim.claimed_role
   FROM get_my_claim() get_my_claim(claimed_office_id, claimed_role)) = ANY (ARRAY['owner'::text, 'admin'::text, 'manager'::text]))));

CREATE POLICY "Management update clients" ON public.clients
  AS PERMISSIVE
  FOR UPDATE
  TO public
  USING (((office_id = ( SELECT get_my_claim.claimed_office_id
   FROM get_my_claim() get_my_claim(claimed_office_id, claimed_role))) AND (( SELECT get_my_claim.claimed_role
   FROM get_my_claim() get_my_claim(claimed_office_id, claimed_role)) = ANY (ARRAY['owner'::text, 'admin'::text, 'manager'::text]))));

CREATE POLICY "Management view clients" ON public.clients
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING (((office_id = ( SELECT get_my_claim.claimed_office_id
   FROM get_my_claim() get_my_claim(claimed_office_id, claimed_role))) AND (( SELECT get_my_claim.claimed_role
   FROM get_my_claim() get_my_claim(claimed_office_id, claimed_role)) = ANY (ARRAY['owner'::text, 'admin'::text, 'manager'::text]))));

CREATE POLICY "Member Vê Clientes" ON public.clients
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((has_role(ARRAY['member'::text]) AND (office_id = get_my_office_id())));

CREATE POLICY "Office Manage Clients" ON public.clients
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (((office_id IN ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))) AND (EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = ANY (ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'team'::text])))))));

CREATE POLICY "Office View Clients" ON public.clients
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((office_id IN ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))));

CREATE POLICY "Team Vê Clientes" ON public.clients
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((has_role(ARRAY['team'::text]) AND (office_id = get_my_office_id())));

CREATE POLICY "Financas_Config_Seguras" ON public.configuracoes_financeiras
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((has_role(ARRAY['owner'::text, 'admin'::text]) AND (office_id = get_my_office_id())))
  WITH CHECK ((has_role(ARRAY['owner'::text, 'admin'::text]) AND (office_id = get_my_office_id())));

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

CREATE POLICY "Isolate kanban cards by office" ON public.kanban_cards
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((column_id IN ( SELECT c.id
   FROM (kanban_columns c
     JOIN projects p ON ((c.project_id = p.id)))
  WHERE (p.office_id = get_my_office_id()))));

CREATE POLICY "Isolate kanban columns by office" ON public.kanban_columns
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((project_id IN ( SELECT projects.id
   FROM projects
  WHERE (projects.office_id = get_my_office_id()))));

CREATE POLICY "lancamento_anexos_delete" ON public.lancamento_anexos
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text])));

CREATE POLICY "lancamento_anexos_insert" ON public.lancamento_anexos
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text]) AND (user_id = auth.uid())));

CREATE POLICY "lancamento_anexos_select" ON public.lancamento_anexos
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text])));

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

CREATE POLICY "metas_categorias_owner_admin" ON public.metas_categorias
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING ((has_role(ARRAY['owner'::text, 'admin'::text]) AND (EXISTS ( SELECT 1
   FROM metas_financeiras m
  WHERE ((m.id = metas_categorias.meta_id) AND (m.office_id = get_my_office_id()))))))
  WITH CHECK ((has_role(ARRAY['owner'::text, 'admin'::text]) AND (EXISTS ( SELECT 1
   FROM metas_financeiras m
  WHERE ((m.id = metas_categorias.meta_id) AND (m.office_id = get_my_office_id()))))));

CREATE POLICY "metas_financeiras_owner_admin" ON public.metas_financeiras
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text])))
  WITH CHECK (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text])));

CREATE POLICY "notifications_delete_own" ON public.notifications
  AS PERMISSIVE
  FOR DELETE
  TO public
  USING ((recipient_id = auth.uid()));

CREATE POLICY "notifications_select_own" ON public.notifications
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((recipient_id = auth.uid()));

CREATE POLICY "notifications_update_own" ON public.notifications
  AS PERMISSIVE
  FOR UPDATE
  TO public
  USING ((recipient_id = auth.uid()));

CREATE POLICY "Office members view business hours" ON public.office_business_hours
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((office_id = get_my_office_id()));

CREATE POLICY "Owner admin manager insert business hours" ON public.office_business_hours
  AS PERMISSIVE
  FOR INSERT
  TO public
  WITH CHECK ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AND (office_id = get_my_office_id())));

CREATE POLICY "Owner admin manager update business hours" ON public.office_business_hours
  AS PERMISSIVE
  FOR UPDATE
  TO public
  USING ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AND (office_id = get_my_office_id())))
  WITH CHECK ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AND (office_id = get_my_office_id())));

CREATE POLICY "office_crm_funnel_insert" ON public.office_crm_funnel
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])));

CREATE POLICY "office_crm_funnel_select" ON public.office_crm_funnel
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((office_id = get_my_office_id()));

CREATE POLICY "office_crm_funnel_update" ON public.office_crm_funnel
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])))
  WITH CHECK (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])));

CREATE POLICY "ohbt_delete_mgr" ON public.office_hidden_briefing_templates
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])));

CREATE POLICY "ohbt_insert_mgr" ON public.office_hidden_briefing_templates
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])));

CREATE POLICY "ohbt_select_office" ON public.office_hidden_briefing_templates
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((office_id = get_my_office_id()));

CREATE POLICY "office_hidden_templates_policy" ON public.office_hidden_templates
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((office_id = get_my_office_id()))
  WITH CHECK ((office_id = get_my_office_id()));

CREATE POLICY "olq_delete_mgr" ON public.office_learned_questions
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])));

CREATE POLICY "olq_insert_office" ON public.office_learned_questions
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'team'::text])));

CREATE POLICY "olq_select_office" ON public.office_learned_questions
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((office_id = get_my_office_id()));

CREATE POLICY "olq_update_office" ON public.office_learned_questions
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'team'::text])))
  WITH CHECK ((office_id = get_my_office_id()));

CREATE POLICY "office_licenses_select" ON public.office_licenses
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((office_id = get_my_office_id()));

CREATE POLICY "Office members view member colors" ON public.office_member_colors
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((office_id = get_my_office_id()));

CREATE POLICY "Owner admin manager delete member colors" ON public.office_member_colors
  AS PERMISSIVE
  FOR DELETE
  TO public
  USING ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AND (office_id = get_my_office_id())));

CREATE POLICY "Owner admin manager insert member colors" ON public.office_member_colors
  AS PERMISSIVE
  FOR INSERT
  TO public
  WITH CHECK ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AND (office_id = get_my_office_id())));

CREATE POLICY "Owner admin manager update member colors" ON public.office_member_colors
  AS PERMISSIVE
  FOR UPDATE
  TO public
  USING ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AND (office_id = get_my_office_id())))
  WITH CHECK ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AND (office_id = get_my_office_id())));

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

CREATE POLICY "Guests can view their project office" ON public.offices
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((id IN ( SELECT p.office_id
   FROM (projects p
     JOIN project_guests pg ON ((pg.project_id = p.id)))
  WHERE ((pg.user_id = auth.uid()) AND (pg.status = 'active'::text)))));

CREATE POLICY "Users can view their own office" ON public.offices
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((id IN ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))));

CREATE POLICY "offices_update_owner_admin" ON public.offices
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text])))
  WITH CHECK (((id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text])));

CREATE POLICY "Management manage orcamentos" ON public.orcamentos
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (((office_id = ( SELECT get_my_claim.claimed_office_id
   FROM get_my_claim() get_my_claim(claimed_office_id, claimed_role))) AND (( SELECT get_my_claim.claimed_role
   FROM get_my_claim() get_my_claim(claimed_office_id, claimed_role)) = ANY (ARRAY['owner'::text, 'admin'::text]))));

CREATE POLICY "Strict Finance Orcamentos" ON public.orcamentos
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (((office_id IN ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))) AND (EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = ANY (ARRAY['owner'::text, 'admin'::text])))))));

CREATE POLICY "Users can delete their own orcamentos_despesas" ON public.orcamentos_despesas
  AS PERMISSIVE
  FOR DELETE
  TO public
  USING ((auth.uid() = user_id));

CREATE POLICY "Users can insert their own orcamentos_despesas" ON public.orcamentos_despesas
  AS PERMISSIVE
  FOR INSERT
  TO public
  WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "Users can update their own orcamentos_despesas" ON public.orcamentos_despesas
  AS PERMISSIVE
  FOR UPDATE
  TO public
  USING ((auth.uid() = user_id));

CREATE POLICY "Users can view their own orcamentos_despesas" ON public.orcamentos_despesas
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((auth.uid() = user_id));

CREATE POLICY "Users can delete their own orcamentos_receitas" ON public.orcamentos_receitas
  AS PERMISSIVE
  FOR DELETE
  TO public
  USING ((auth.uid() = user_id));

CREATE POLICY "Users can insert their own orcamentos_receitas" ON public.orcamentos_receitas
  AS PERMISSIVE
  FOR INSERT
  TO public
  WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "Users can update their own orcamentos_receitas" ON public.orcamentos_receitas
  AS PERMISSIVE
  FOR UPDATE
  TO public
  USING ((auth.uid() = user_id));

CREATE POLICY "Users can view their own orcamentos_receitas" ON public.orcamentos_receitas
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((auth.uid() = user_id));

CREATE POLICY "plan_features_select" ON public.plan_features
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "plan_limits_select" ON public.plan_limits
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "profile_role_changes_select" ON public.profile_role_changes
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING (((office_id = get_my_office_id()) AND (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR (target_user_id = auth.uid()))));

CREATE POLICY "profiles_delete" ON public.profiles
  AS PERMISSIVE
  FOR DELETE
  TO public
  USING (((office_id = get_my_office_id()) AND (id <> auth.uid()) AND caller_can_manage_role(role)));

CREATE POLICY "profiles_insert" ON public.profiles
  AS PERMISSIVE
  FOR INSERT
  TO public
  WITH CHECK (((office_id = get_my_office_id()) AND caller_can_manage_role(role)));

CREATE POLICY "profiles_select" ON public.profiles
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING (((id = auth.uid()) OR (office_id = get_my_office_id())));

CREATE POLICY "profiles_update" ON public.profiles
  AS PERMISSIVE
  FOR UPDATE
  TO public
  USING (((id = auth.uid()) OR ((office_id = get_my_office_id()) AND caller_can_manage_role(role))))
  WITH CHECK (((id = auth.uid()) OR ((office_id = get_my_office_id()) AND caller_can_manage_role(role))));

CREATE POLICY "System_Template_Columns_Visible" ON public.project_columns
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING (((office_id IS NULL) AND (EXISTS ( SELECT 1
   FROM project_templates pt
  WHERE ((pt.id = project_columns.template_id) AND (pt.is_system = true))))));

CREATE POLICY "project_columns_delete" ON public.project_columns
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR ((project_id IS NOT NULL) AND (user_id = auth.uid()) AND is_project_team_member(project_id) AND project_column_is_empty(id)))));

CREATE POLICY "project_columns_insert" ON public.project_columns
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((office_id = get_my_office_id()) AND (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR is_project_team_member(project_id))));

CREATE POLICY "project_columns_select" ON public.project_columns
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((office_id = get_my_office_id()));

CREATE POLICY "project_columns_update" ON public.project_columns
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR is_project_team_member(project_id))))
  WITH CHECK (((office_id = get_my_office_id()) AND (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR is_project_team_member(project_id))));

CREATE POLICY "Guests can insert construction notes" ON public.project_construction_notes
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((user_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM project_guests pg
  WHERE ((pg.project_id = project_construction_notes.project_id) AND (pg.office_id = project_construction_notes.office_id) AND (pg.user_id = auth.uid()) AND (pg.status = 'active'::text))))));

CREATE POLICY "Guests can view construction notes" ON public.project_construction_notes
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM project_guests pg
  WHERE ((pg.project_id = project_construction_notes.project_id) AND (pg.user_id = auth.uid()) AND (pg.status = 'active'::text)))));

CREATE POLICY "project_construction_notes_delete" ON public.project_construction_notes
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND ((user_id = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))));

CREATE POLICY "project_construction_notes_insert" ON public.project_construction_notes
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((office_id = get_my_office_id()) AND (user_id = auth.uid()) AND can_work_on_project(project_id)));

CREATE POLICY "project_construction_notes_select" ON public.project_construction_notes
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((office_id = get_my_office_id()));

CREATE POLICY "project_construction_notes_update" ON public.project_construction_notes
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND ((user_id = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))))
  WITH CHECK (((office_id = get_my_office_id()) AND ((user_id = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))));

CREATE POLICY "Guests can view construction stages" ON public.project_construction_stages
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM project_guests pg
  WHERE ((pg.project_id = project_construction_stages.project_id) AND (pg.user_id = auth.uid()) AND (pg.status = 'active'::text)))));

CREATE POLICY "construction_stages_guest_update" ON public.project_construction_stages
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM project_guests pg
  WHERE ((pg.project_id = project_construction_stages.project_id) AND (pg.user_id = auth.uid()) AND (pg.status = 'active'::text)))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM project_guests pg
  WHERE ((pg.project_id = project_construction_stages.project_id) AND (pg.office_id = project_construction_stages.office_id) AND (pg.user_id = auth.uid()) AND (pg.status = 'active'::text)))));

CREATE POLICY "project_construction_stages_delete" ON public.project_construction_stages
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND can_work_on_project(project_id)));

CREATE POLICY "project_construction_stages_insert" ON public.project_construction_stages
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((office_id = get_my_office_id()) AND can_work_on_project(project_id)));

CREATE POLICY "project_construction_stages_select" ON public.project_construction_stages
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((office_id = get_my_office_id()));

CREATE POLICY "project_construction_stages_update" ON public.project_construction_stages
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND can_work_on_project(project_id)))
  WITH CHECK (((office_id = get_my_office_id()) AND can_work_on_project(project_id)));

CREATE POLICY "project_files_delete" ON public.project_files
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_files.project_id) AND (p.office_id = get_my_office_id())))) AND ((created_by = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))));

CREATE POLICY "project_files_guest_select" ON public.project_files
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM project_guests pg
  WHERE ((pg.project_id = project_files.project_id) AND (pg.user_id = auth.uid()) AND (pg.status = 'active'::text)))));

CREATE POLICY "project_files_insert" ON public.project_files
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((created_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_files.project_id) AND (p.office_id = get_my_office_id()))))));

CREATE POLICY "project_files_select" ON public.project_files
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_files.project_id) AND (p.office_id = get_my_office_id())))));

CREATE POLICY "project_files_update" ON public.project_files
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_files.project_id) AND (p.office_id = get_my_office_id())))) AND ((created_by = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))))
  WITH CHECK (((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_files.project_id) AND (p.office_id = get_my_office_id())))) AND ((created_by = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))));

CREATE POLICY "project_folders_delete" ON public.project_folders
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_folders.project_id) AND (p.office_id = get_my_office_id())))) AND ((created_by = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))));

CREATE POLICY "project_folders_guest_select" ON public.project_folders
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM project_guests pg
  WHERE ((pg.project_id = project_folders.project_id) AND (pg.user_id = auth.uid()) AND (pg.status = 'active'::text)))));

CREATE POLICY "project_folders_insert" ON public.project_folders
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((created_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_folders.project_id) AND (p.office_id = get_my_office_id()))))));

CREATE POLICY "project_folders_select" ON public.project_folders
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_folders.project_id) AND (p.office_id = get_my_office_id())))));

CREATE POLICY "project_folders_update" ON public.project_folders
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_folders.project_id) AND (p.office_id = get_my_office_id())))) AND ((created_by = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))))
  WITH CHECK (((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_folders.project_id) AND (p.office_id = get_my_office_id())))) AND ((created_by = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))));

CREATE POLICY "Guests can view their own invite" ON public.project_guests
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((user_id = auth.uid()));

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

CREATE POLICY "project_items_client_guest_delete" ON public.project_items
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (((created_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM project_guests pg
  WHERE ((pg.project_id = project_items.project_id) AND (pg.user_id = auth.uid()) AND (pg.status = 'active'::text) AND (pg.access_level = 'client'::text))))));

CREATE POLICY "project_items_client_guest_insert" ON public.project_items
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((created_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM project_guests pg
  WHERE ((pg.project_id = project_items.project_id) AND (pg.user_id = auth.uid()) AND (pg.status = 'active'::text) AND (pg.access_level = 'client'::text))))));

CREATE POLICY "project_items_client_guest_select" ON public.project_items
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM project_guests pg
  WHERE ((pg.project_id = project_items.project_id) AND (pg.user_id = auth.uid()) AND (pg.status = 'active'::text) AND (pg.access_level = 'client'::text)))));

CREATE POLICY "project_items_client_guest_update" ON public.project_items
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((created_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM project_guests pg
  WHERE ((pg.project_id = project_items.project_id) AND (pg.user_id = auth.uid()) AND (pg.status = 'active'::text) AND (pg.access_level = 'client'::text))))))
  WITH CHECK (((created_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM project_guests pg
  WHERE ((pg.project_id = project_items.project_id) AND (pg.user_id = auth.uid()) AND (pg.status = 'active'::text) AND (pg.access_level = 'client'::text))))));

CREATE POLICY "project_items_delete" ON public.project_items
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_items.project_id) AND (p.office_id = get_my_office_id())))) AND ((created_by = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))));

CREATE POLICY "project_items_insert" ON public.project_items
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((created_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_items.project_id) AND (p.office_id = get_my_office_id()))))));

CREATE POLICY "project_items_select" ON public.project_items
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_items.project_id) AND (p.office_id = get_my_office_id())))));

CREATE POLICY "project_items_update" ON public.project_items
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_items.project_id) AND (p.office_id = get_my_office_id())))) AND ((created_by = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))))
  WITH CHECK (((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_items.project_id) AND (p.office_id = get_my_office_id())))) AND ((created_by = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))));

CREATE POLICY "project_meetings_delete" ON public.project_meetings
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND can_work_on_project(project_id) AND (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR (created_by = auth.uid()))));

CREATE POLICY "project_meetings_guest_client_select" ON public.project_meetings
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM project_guests pg
  WHERE ((pg.project_id = project_meetings.project_id) AND (pg.user_id = auth.uid()) AND (pg.status = 'active'::text) AND (pg.access_level = 'client'::text)))));

CREATE POLICY "project_meetings_insert" ON public.project_meetings
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((office_id = get_my_office_id()) AND can_work_on_project(project_id) AND (created_by = auth.uid())));

CREATE POLICY "project_meetings_select" ON public.project_meetings
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((office_id = get_my_office_id()));

CREATE POLICY "project_meetings_update" ON public.project_meetings
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND can_work_on_project(project_id) AND (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR (created_by = auth.uid()))))
  WITH CHECK (((office_id = get_my_office_id()) AND can_work_on_project(project_id) AND (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR (created_by = auth.uid()))));

CREATE POLICY "project_proposals_office" ON public.project_proposals
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((project_id IN ( SELECT projects.id
   FROM projects
  WHERE (projects.office_id = get_my_office_id()))))
  WITH CHECK ((project_id IN ( SELECT projects.id
   FROM projects
  WHERE (projects.office_id = get_my_office_id()))));

CREATE POLICY "project_recolhimentos_insert" ON public.project_recolhimentos
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AND (EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_recolhimentos.project_id) AND (p.office_id = project_recolhimentos.office_id))))));

CREATE POLICY "project_recolhimentos_select" ON public.project_recolhimentos
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((office_id = get_my_office_id()));

CREATE POLICY "project_recolhimentos_update" ON public.project_recolhimentos
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])))
  WITH CHECK (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])));

CREATE POLICY "project_references_client_guest_select" ON public.project_references
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM project_guests pg
  WHERE ((pg.project_id = project_references.project_id) AND (pg.user_id = auth.uid()) AND (pg.status = 'active'::text) AND (pg.access_level = 'client'::text)))));

CREATE POLICY "project_references_delete" ON public.project_references
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_references.project_id) AND (p.office_id = get_my_office_id())))) AND ((created_by = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))));

CREATE POLICY "project_references_insert" ON public.project_references
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((created_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_references.project_id) AND (p.office_id = get_my_office_id()))))));

CREATE POLICY "project_references_select" ON public.project_references
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_references.project_id) AND (p.office_id = get_my_office_id())))));

CREATE POLICY "project_references_update" ON public.project_references
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_references.project_id) AND (p.office_id = get_my_office_id())))) AND ((created_by = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))))
  WITH CHECK (((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_references.project_id) AND (p.office_id = get_my_office_id())))) AND ((created_by = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))));

CREATE POLICY "project_tasks_delete" ON public.project_tasks
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR ((project_id IS NULL) AND (column_id IS NULL) AND (assignee_id = auth.uid()) AND (user_id = auth.uid())) OR ((project_id IS NOT NULL) AND (user_id = auth.uid()) AND is_project_team_member(project_id) AND (NOT task_has_time_logs(id))))));

CREATE POLICY "project_tasks_insert" ON public.project_tasks
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((office_id = get_my_office_id()) AND (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR is_project_team_member(project_id) OR ((project_id IS NULL) AND (column_id IS NULL) AND (assignee_id = auth.uid())))));

CREATE POLICY "project_tasks_select" ON public.project_tasks
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((office_id = get_my_office_id()));

CREATE POLICY "project_tasks_update" ON public.project_tasks
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR (assignee_id = auth.uid()) OR is_project_team_member(project_id))))
  WITH CHECK (((office_id = get_my_office_id()) AND (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) OR (assignee_id = auth.uid()) OR is_project_team_member(project_id))));

CREATE POLICY "project_team_members_delete" ON public.project_team_members
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])));

CREATE POLICY "project_team_members_insert" ON public.project_team_members
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((office_id = get_my_office_id()) AND has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text])));

CREATE POLICY "project_team_members_select" ON public.project_team_members
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((office_id = get_my_office_id()));

CREATE POLICY "System_Template_Checklists_Visible" ON public.project_template_task_checklists
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((EXISTS ( SELECT 1
   FROM ((project_template_tasks ptt
     JOIN project_columns pc ON ((pc.id = ptt.template_column_id)))
     JOIN project_templates pt ON ((pt.id = pc.template_id)))
  WHERE ((ptt.id = project_template_task_checklists.template_task_id) AND (pc.office_id IS NULL) AND (pt.is_system = true)))));

CREATE POLICY "Template_Checklists_Seguros" ON public.project_template_task_checklists
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((EXISTS ( SELECT 1
   FROM (project_template_tasks ptt
     JOIN project_columns pc ON ((pc.id = ptt.template_column_id)))
  WHERE ((ptt.id = project_template_task_checklists.template_task_id) AND (pc.office_id = get_my_office_id())))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM (project_template_tasks ptt
     JOIN project_columns pc ON ((pc.id = ptt.template_column_id)))
  WHERE ((ptt.id = project_template_task_checklists.template_task_id) AND (pc.office_id = get_my_office_id())))));

CREATE POLICY "System_Template_Tasks_Visible" ON public.project_template_tasks
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((EXISTS ( SELECT 1
   FROM (project_columns pc
     JOIN project_templates pt ON ((pt.id = pc.template_id)))
  WHERE ((pc.id = project_template_tasks.template_column_id) AND (pc.office_id IS NULL) AND (pt.is_system = true)))));

CREATE POLICY "Template_Tasks_Seguras" ON public.project_template_tasks
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((EXISTS ( SELECT 1
   FROM project_columns pc
  WHERE ((pc.id = project_template_tasks.template_column_id) AND (pc.office_id = get_my_office_id())))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM project_columns pc
  WHERE ((pc.id = project_template_tasks.template_column_id) AND (pc.office_id = get_my_office_id())))));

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

CREATE POLICY "Authenticated users can delete their projects" ON public.projects
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING ((auth.uid() = user_id));

CREATE POLICY "Authenticated users can update their projects" ON public.projects
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING ((auth.uid() = user_id));

CREATE POLICY "Guests can view their project" ON public.projects
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM project_guests pg
  WHERE ((pg.project_id = projects.id) AND (pg.user_id = auth.uid()) AND (pg.status = 'active'::text)))));

CREATE POLICY "Isolamento_Projetos" ON public.projects
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((office_id = ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid())
 LIMIT 1)));

CREATE POLICY "Member Vê Projetos" ON public.projects
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((has_role(ARRAY['member'::text]) AND (office_id = get_my_office_id())));

CREATE POLICY "Office Manage Projects" ON public.projects
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (((office_id IN ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))) AND (EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = ANY (ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'team'::text])))))));

CREATE POLICY "Office View Projects" ON public.projects
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((office_id IN ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))));

CREATE POLICY "Office view projects" ON public.projects
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((office_id = ( SELECT get_my_claim.claimed_office_id
   FROM get_my_claim() get_my_claim(claimed_office_id, claimed_role))));

CREATE POLICY "Team Edita Projetos" ON public.projects
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((has_role(ARRAY['team'::text]) AND (office_id = get_my_office_id())))
  WITH CHECK ((has_role(ARRAY['team'::text]) AND (office_id = get_my_office_id())));

CREATE POLICY "Management manage suppliers" ON public.suppliers
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'team'::text]) AND (office_id = get_my_office_id())))
  WITH CHECK ((has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'team'::text]) AND (office_id = get_my_office_id())));

CREATE POLICY "Office view suppliers" ON public.suppliers
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((office_id = get_my_office_id()));

CREATE POLICY "task_activity_log_select" ON public.task_activity_log
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((office_id = get_my_office_id()));

CREATE POLICY "Checklist_Items_Seguros" ON public.task_checklist_items
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((EXISTS ( SELECT 1
   FROM project_tasks pt
  WHERE ((pt.id = task_checklist_items.task_id) AND (pt.office_id = get_my_office_id())))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM project_tasks pt
  WHERE ((pt.id = task_checklist_items.task_id) AND (pt.office_id = get_my_office_id())))));

CREATE POLICY "task_checklists_delete" ON public.task_checklists
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (can_edit_task(task_id));

CREATE POLICY "task_checklists_insert" ON public.task_checklists
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (can_edit_task(task_id));

CREATE POLICY "task_checklists_select" ON public.task_checklists
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM project_tasks t
  WHERE (t.id = task_checklists.task_id))));

CREATE POLICY "task_checklists_update" ON public.task_checklists
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING ((can_edit_task(task_id) OR (assignee_id = auth.uid())))
  WITH CHECK ((can_edit_task(task_id) OR (assignee_id = auth.uid())));

CREATE POLICY "task_collaborators_delete" ON public.task_collaborators
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (can_edit_task(task_id));

CREATE POLICY "task_collaborators_insert" ON public.task_collaborators
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (can_edit_task(task_id));

CREATE POLICY "task_collaborators_select" ON public.task_collaborators
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM project_tasks t
  WHERE (t.id = task_collaborators.task_id))));

CREATE POLICY "task_collaborators_update" ON public.task_collaborators
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (can_edit_task(task_id))
  WITH CHECK (can_edit_task(task_id));

CREATE POLICY "Users can delete their own comments" ON public.task_comments
  AS PERMISSIVE
  FOR DELETE
  TO public
  USING ((auth.uid() = user_id));

CREATE POLICY "Users can insert comments" ON public.task_comments
  AS PERMISSIVE
  FOR INSERT
  TO public
  WITH CHECK (((user_id = auth.uid()) AND (office_id = get_my_office_id())));

CREATE POLICY "Users can update their own comments" ON public.task_comments
  AS PERMISSIVE
  FOR UPDATE
  TO public
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "Users can view comments" ON public.task_comments
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((office_id = get_my_office_id()));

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

CREATE POLICY "task_status_history_insert" ON public.task_status_history
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (((office_id = get_my_office_id()) AND (changed_by = auth.uid())));

CREATE POLICY "task_status_history_select" ON public.task_status_history
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((office_id = get_my_office_id()));

CREATE POLICY "task_time_blocks_delete" ON public.task_time_blocks
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (can_edit_task(task_id));

CREATE POLICY "task_time_blocks_insert" ON public.task_time_blocks
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (can_edit_task(task_id));

CREATE POLICY "task_time_blocks_select" ON public.task_time_blocks
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM project_tasks t
  WHERE (t.id = task_time_blocks.task_id))));

CREATE POLICY "task_time_blocks_update" ON public.task_time_blocks
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (can_edit_task(task_id))
  WITH CHECK (can_edit_task(task_id));

CREATE POLICY "task_time_logs_delete" ON public.task_time_logs
  AS PERMISSIVE
  FOR DELETE
  TO public
  USING (((office_id = get_my_office_id()) AND ((user_id = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))));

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

CREATE POLICY "task_time_logs_select" ON public.task_time_logs
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING (((office_id = get_my_office_id()) AND ((end_time IS NOT NULL) OR (user_id = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))));

CREATE POLICY "task_time_logs_update" ON public.task_time_logs
  AS PERMISSIVE
  FOR UPDATE
  TO public
  USING (((office_id = get_my_office_id()) AND ((user_id = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))))
  WITH CHECK (((office_id = get_my_office_id()) AND ((user_id = auth.uid()) OR has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]))));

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

CREATE POLICY "Management manage categories" ON public.transaction_categories
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (((office_id = ( SELECT get_my_claim.claimed_office_id
   FROM get_my_claim() get_my_claim(claimed_office_id, claimed_role))) AND (( SELECT get_my_claim.claimed_role
   FROM get_my_claim() get_my_claim(claimed_office_id, claimed_role)) = ANY (ARRAY['owner'::text, 'admin'::text]))));

CREATE POLICY "Office view categories" ON public.transaction_categories
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING ((office_id = get_my_office_id()));

CREATE POLICY "Users manage own preferences" ON public.user_preferences
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (((user_id = auth.uid()) AND (office_id = get_my_office_id())))
  WITH CHECK (((user_id = auth.uid()) AND (office_id = get_my_office_id())));

CREATE POLICY "work_shifts_delete" ON public.work_shifts
  AS PERMISSIVE
  FOR DELETE
  TO public
  USING (((office_id = get_my_office_id()) AND caller_can_manage_user(user_id)));

CREATE POLICY "work_shifts_insert" ON public.work_shifts
  AS PERMISSIVE
  FOR INSERT
  TO public
  WITH CHECK (((office_id = get_my_office_id()) AND ((user_id = auth.uid()) OR caller_can_manage_user(user_id))));

CREATE POLICY "work_shifts_select" ON public.work_shifts
  AS PERMISSIVE
  FOR SELECT
  TO public
  USING (((user_id = auth.uid()) OR (has_role(ARRAY['owner'::text, 'admin'::text, 'manager'::text]) AND (office_id = get_my_office_id()))));

CREATE POLICY "work_shifts_update" ON public.work_shifts
  AS PERMISSIVE
  FOR UPDATE
  TO public
  USING (((office_id = get_my_office_id()) AND ((user_id = auth.uid()) OR caller_can_manage_user(user_id))))
  WITH CHECK (((office_id = get_my_office_id()) AND ((user_id = auth.uid()) OR caller_can_manage_user(user_id))));

