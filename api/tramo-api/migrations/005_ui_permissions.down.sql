-- Desfaz 005_ui_permissions: volta as policies frouxas de projects e a escrita do team em clients, como estavam no baseline.
DROP TRIGGER IF EXISTS a_guard_projects_update ON public.projects;
DROP FUNCTION IF EXISTS public.guard_projects_update();
DROP POLICY IF EXISTS "projects_insert_management" ON public.projects;
DROP POLICY IF EXISTS "projects_delete_management" ON public.projects;
DROP POLICY IF EXISTS "projects_update_office" ON public.projects;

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

CREATE POLICY "Isolamento_Projetos" ON public.projects
  AS PERMISSIVE
  FOR ALL
  TO public
  USING ((office_id = ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid())
 LIMIT 1)));

CREATE POLICY "Office Manage Projects" ON public.projects
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (((office_id IN ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))) AND (EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = ANY (ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'team'::text])))))));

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

CREATE POLICY "Office Manage Clients" ON public.clients
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (((office_id IN ( SELECT profiles.office_id
   FROM profiles
  WHERE (profiles.id = auth.uid()))) AND (EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = ANY (ARRAY['owner'::text, 'admin'::text, 'manager'::text, 'team'::text])))))));
