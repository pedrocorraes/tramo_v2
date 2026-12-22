-- 005_ui_permissions: fecha no BANCO as escritas que so a tela restringia (decisoes do PERMISSOES.md, 2026-10-28).
--
--  projects  Hoje duas policies FOR ALL so por escritorio ("Isolamento_Projetos", "Office view projects") deixam QUALQUER
--            pessoa do escritorio, ate `member`, gravar, arquivar e apagar projeto. A tela (Projects.tsx e
--            ProjectDetailsView.tsx) e manager+. Passa a valer no banco:
--              INSERT e DELETE  owner, admin, manager
--              UPDATE           owner, admin, manager mudam tudo; os demais papeis so movem `current_column_id` (o Kanban
--                               pessoal grava isso no projeto) - a guarda abaixo recusa qualquer outra coluna
--            O que roda por dentro do banco continua passando: funcoes SECURITY DEFINER (update_project_progress,
--            create_project_complete) rodam como dono, nao como `authenticated`.
--  clients   O `team` escrevia (policy "Office Manage Clients"); a rota /clients e manager+. A policy sai; "Gestao Total
--            Clientes" e as "Management ... clients" (manager+) ficam, e a leitura continua para todos.
--
-- Idempotente: pode rodar de novo. Leitura de projects NAO muda (Office View Projects, Member Ve Projetos, Guests can view).

-- ---------------------------------------------------------------- projects: tira as escritas frouxas
DROP POLICY IF EXISTS "Authenticated users can delete their projects" ON public.projects;
DROP POLICY IF EXISTS "Authenticated users can update their projects" ON public.projects;
DROP POLICY IF EXISTS "Isolamento_Projetos" ON public.projects;
DROP POLICY IF EXISTS "Office Manage Projects" ON public.projects;
DROP POLICY IF EXISTS "Office view projects" ON public.projects;
DROP POLICY IF EXISTS "Team Edita Projetos" ON public.projects;

-- ---------------------------------------------------------------- projects: as escritas por papel
DROP POLICY IF EXISTS "projects_insert_management" ON public.projects;
CREATE POLICY "projects_insert_management" ON public.projects
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK ((office_id = get_my_office_id()) AND has_role(ARRAY['owner', 'admin', 'manager']));

DROP POLICY IF EXISTS "projects_delete_management" ON public.projects;
CREATE POLICY "projects_delete_management" ON public.projects
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING ((office_id = get_my_office_id()) AND has_role(ARRAY['owner', 'admin', 'manager']));

-- A policy de UPDATE deixa a linha do escritorio chegar ate a guarda; quem pode mudar cada coluna e a guarda que decide.
DROP POLICY IF EXISTS "projects_update_office" ON public.projects;
CREATE POLICY "projects_update_office" ON public.projects
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (office_id = get_my_office_id())
  WITH CHECK (office_id = get_my_office_id());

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

REVOKE ALL ON FUNCTION public.guard_projects_update() FROM PUBLIC;

-- Nome comeca com "a_" para disparar ANTES dos outros gatilhos de projects (sync_project_columns mexe em title/nome_project):
-- a guarda compara o que a pessoa mandou, nao o que os gatilhos ajustam depois.
DROP TRIGGER IF EXISTS a_guard_projects_update ON public.projects;
CREATE TRIGGER a_guard_projects_update BEFORE UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION public.guard_projects_update();

-- ---------------------------------------------------------------- clients: o team deixa de escrever
DROP POLICY IF EXISTS "Office Manage Clients" ON public.clients;
