-- =============================================================================
-- smoke-test.sql - prova FUNCIONAL da camada de compatibilidade (nao so da estrutura).
-- Roda tudo dentro de uma transacao e termina em ROLLBACK: o banco fica intacto.
-- Qualquer falha aborta com ERRO (psql -v ON_ERROR_STOP=1). Sucesso imprime "OK ..." (NOTICE).
-- =============================================================================
\set ON_ERROR_STOP on
BEGIN;

-- 1) CADASTRO: inserir em auth.users (o que a API Delphi fara no registro) dispara handle_new_user,
--    que cria o escritorio e o perfil owner; trg_create_team_finance cria as categorias de equipe.
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('aaaaaaaa-1111-4111-8111-000000000001', 'ana@example.test',   '{"name":"Ana Souza"}'),
  ('bbbbbbbb-2222-4222-8222-000000000002', 'bruno@example.test', '{"name":"Bruno Lima"}');

DO $$
DECLARE v_a record; v_b record; v_cats integer;
BEGIN
  SELECT role, office_id, full_name INTO v_a FROM public.profiles WHERE id = 'aaaaaaaa-1111-4111-8111-000000000001';
  SELECT role, office_id, full_name INTO v_b FROM public.profiles WHERE id = 'bbbbbbbb-2222-4222-8222-000000000002';
  IF v_a.role IS DISTINCT FROM 'owner' OR v_b.role IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'FALHA cadastro: perfis nao nasceram como owner (%, %)', v_a.role, v_b.role;
  END IF;
  IF v_a.office_id IS NULL OR v_b.office_id IS NULL OR v_a.office_id = v_b.office_id THEN
    RAISE EXCEPTION 'FALHA cadastro: cada usuario deveria ter o proprio escritorio';
  END IF;
  SELECT count(*) INTO v_cats FROM public.transaction_categories WHERE office_id = v_a.office_id;
  IF v_cats < 3 THEN RAISE EXCEPTION 'FALHA: categorias financeiras da equipe nao foram criadas (% encontradas)', v_cats; END IF;
  RAISE NOTICE 'OK cadastro: handle_new_user criou escritorio + perfil owner; trg_create_team_finance criou % categorias', v_cats;
END
$$;

-- 2) Passa a agir como a Ana, exatamente como a API fara a cada requisicao.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-4111-8111-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);

DO $$
DECLARE v_proj json; v_pid uuid; v_geral integer; v_visiveis integer;
BEGIN
  IF auth.uid() IS DISTINCT FROM 'aaaaaaaa-1111-4111-8111-000000000001'::uuid THEN
    RAISE EXCEPTION 'FALHA: auth.uid() nao devolveu o usuario do claim';
  END IF;
  IF current_user <> 'authenticated' THEN RAISE EXCEPTION 'FALHA: SET LOCAL ROLE nao surtiu efeito'; END IF;
  RAISE NOTICE 'OK identidade: auth.uid() le o claim da transacao e o papel e authenticated';

  -- create_project_complete valida usuario/escritorio/papel dentro da propria funcao
  v_proj := public.create_project_complete('Casa Teste', NULL, NULL, auth.uid(), public.get_my_office_id(),
                                           NULL, 'Novo Projeto', 0, 0, NULL);
  v_pid := (v_proj ->> 'id')::uuid;
  SELECT count(*) INTO v_geral FROM public.project_columns WHERE project_id = v_pid AND is_general;
  IF v_geral <> 1 THEN RAISE EXCEPTION 'FALHA: trigger fn_projects_create_general deveria criar 1 coluna Geral (criou %)', v_geral; END IF;
  RAISE NOTICE 'OK create_project_complete: projeto criado e coluna "Geral" criada por trigger';

  BEGIN
    PERFORM public.create_project_complete('Invasao', NULL, NULL, auth.uid(), '00000000-0000-4000-8000-000000000000'::uuid,
                                            NULL, 'Novo Projeto', 0, 0, NULL);
    RAISE EXCEPTION 'FALHA: criar projeto em OUTRO escritorio deveria ser recusado';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'OK seguranca: create_project_complete recusa p_office_id de outro escritorio (42501)';
  END;

  -- guarda que depende de current_user IN ('authenticated','anon'): a coluna Geral nao pode ser apagada
  BEGIN
    DELETE FROM public.project_columns WHERE project_id = v_pid AND is_general;
    RAISE EXCEPTION 'FALHA: apagar a coluna Geral deveria ser recusado para authenticated';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    RAISE NOTICE 'OK guarda por papel: fn_project_columns_general_guard_delete bloqueou o DELETE (current_user = authenticated)';
  END;

  SELECT count(*) INTO v_visiveis FROM public.projects;
  IF v_visiveis <> 1 THEN RAISE EXCEPTION 'FALHA RLS: Ana deveria ver 1 projeto (viu %)', v_visiveis; END IF;
  RAISE NOTICE 'OK RLS: Ana ve o proprio projeto';
END
$$;

-- 3) Agora como o Bruno, de OUTRO escritorio: nao pode ver nada da Ana.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'bbbbbbbb-2222-4222-8222-000000000002', true);

DO $$
DECLARE v_proj integer; v_prof integer; v_cat integer;
BEGIN
  SELECT count(*) INTO v_proj FROM public.projects;
  SELECT count(*) INTO v_prof FROM public.profiles WHERE id = 'aaaaaaaa-1111-4111-8111-000000000001';
  SELECT count(*) INTO v_cat  FROM public.transaction_categories
   WHERE office_id = (SELECT office_id FROM public.profiles WHERE id = 'aaaaaaaa-1111-4111-8111-000000000001');
  IF v_proj <> 0 OR v_prof <> 0 OR v_cat <> 0 THEN
    RAISE EXCEPTION 'FALHA ISOLAMENTO: Bruno enxergou dados da Ana (projetos=%, perfis=%, categorias=%)', v_proj, v_prof, v_cat;
  END IF;
  RAISE NOTICE 'OK isolamento entre escritorios: Bruno nao ve projetos, perfis nem categorias da Ana';
END
$$;

-- 3b) EQUIPE DO PROJETO (decisao D10). Regra das policies reais do Supabase, que a API herda por rodar como
--     authenticated: team/member so criam e editam tarefa em projeto onde o owner/admin/manager os colocou na equipe
--     (project_team_members); fora disso, so tarefa AVULSA (sem projeto e sem coluna) em que eles sao o responsavel.
--     Carla (member) e Diego (team) passam para o escritorio da Ana, como acontece ao aceitar um convite.
RESET ROLE;
-- Modo administrativo = sem papel E sem identidade (RESET ROLE nao limpa o claim). Com identidade, o gatilho
-- trg_profiles_user_limit consulta plan_resolve, que exige os dados de plan_settings (tabelas de plano).
SELECT set_config('request.jwt.claim.sub', '', true);
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('cccccccc-3333-4333-8333-000000000003', 'carla@example.test', '{"name":"Carla Reis"}'),
  ('dddddddd-4444-4444-8444-000000000004', 'diego@example.test', '{"name":"Diego Alves"}');
UPDATE public.profiles
   SET office_id = (SELECT office_id FROM public.profiles WHERE id = 'aaaaaaaa-1111-4111-8111-000000000001'),
       role = CASE id WHEN 'cccccccc-3333-4333-8333-000000000003' THEN 'member' ELSE 'team' END
 WHERE id IN ('cccccccc-3333-4333-8333-000000000003', 'dddddddd-4444-4444-8444-000000000004');
-- o projeto da Ana, guardado aqui: fora da equipe a Carla nao o enxerga (Bloco 31, migration 011)
SELECT set_config('smoke.pid', (SELECT id::text FROM public.projects LIMIT 1), true);

-- 3b.1) Carla (member), ainda FORA da equipe do projeto da Ana.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'cccccccc-3333-4333-8333-000000000003', true);
DO $$
DECLARE v_pid uuid := current_setting('smoke.pid')::uuid; v_office uuid := public.get_my_office_id();
BEGIN
  IF EXISTS (SELECT 1 FROM public.projects WHERE id = v_pid) THEN
    RAISE EXCEPTION 'FALHA: member fora da equipe nao deveria enxergar o projeto (Bloco 31)';
  END IF;
  RAISE NOTICE 'OK equipe: member fora da equipe nao enxerga o projeto (Bloco 31)';

  INSERT INTO public.project_tasks (office_id, content, assignee_id, user_id)
  VALUES (v_office, 'Avulsa da Carla', auth.uid(), auth.uid());
  RAISE NOTICE 'OK equipe: member cria tarefa AVULSA em que e o responsavel';

  BEGIN
    INSERT INTO public.project_tasks (office_id, content, user_id) VALUES (v_office, 'Avulsa sem responsavel', auth.uid());
    RAISE EXCEPTION 'FALHA: avulsa sem responsavel deveria ser recusada para member';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'OK equipe: member nao cria avulsa sem se colocar como responsavel (42501)';
  END;

  BEGIN
    INSERT INTO public.project_tasks (office_id, project_id, content, assignee_id, user_id)
    VALUES (v_office, v_pid, 'Fora da equipe', auth.uid(), auth.uid());
    RAISE EXCEPTION 'FALHA: member fora da equipe nao poderia criar tarefa no projeto';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'OK equipe: member fora da equipe nao cria tarefa no projeto (42501)';
  END;

  BEGIN
    INSERT INTO public.project_team_members (office_id, project_id, user_id, added_by)
    VALUES (v_office, v_pid, auth.uid(), auth.uid());
    RAISE EXCEPTION 'FALHA: member nao poderia se colocar na equipe';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'OK equipe: member nao se coloca sozinho na equipe do projeto (42501)';
  END;
END
$$;

-- 3b.2) Ana (owner) coloca a Carla na equipe do projeto e cria uma tarefa nele.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-4111-8111-000000000001', true);
DO $$
DECLARE v_pid uuid; v_col uuid; v_office uuid := public.get_my_office_id();
BEGIN
  SELECT id INTO v_pid FROM public.projects LIMIT 1;
  SELECT id INTO v_col FROM public.project_columns WHERE project_id = v_pid AND is_general;
  INSERT INTO public.project_team_members (office_id, project_id, user_id, added_by)
  VALUES (v_office, v_pid, 'cccccccc-3333-4333-8333-000000000003', auth.uid());
  INSERT INTO public.project_tasks (id, office_id, project_id, column_id, content, user_id)
  VALUES ('eeeeeeee-0000-4000-8000-000000000001', v_office, v_pid, v_col, 'Tarefa da Ana', auth.uid());
  RAISE NOTICE 'OK equipe: owner coloca a Carla na equipe do projeto e cria a tarefa T1';
END
$$;

-- 3b.3) Carla, agora DENTRO da equipe.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'cccccccc-3333-4333-8333-000000000003', true);
DO $$
DECLARE v_pid uuid; v_col uuid; v_office uuid := public.get_my_office_id(); v_n integer;
BEGIN
  SELECT id INTO v_pid FROM public.projects LIMIT 1;
  SELECT id INTO v_col FROM public.project_columns WHERE project_id = v_pid AND is_general;

  INSERT INTO public.project_tasks (id, office_id, project_id, column_id, content, user_id)
  VALUES ('eeeeeeee-0000-4000-8000-000000000002', v_office, v_pid, v_col, 'Tarefa da Carla', auth.uid());
  RAISE NOTICE 'OK equipe: member DENTRO da equipe cria tarefa no projeto';

  UPDATE public.project_tasks SET priority = 'high' WHERE id = 'eeeeeeee-0000-4000-8000-000000000001';
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 1 THEN RAISE EXCEPTION 'FALHA: membro da equipe deveria editar tarefa de outra pessoa do projeto (linhas=%)', v_n; END IF;
  RAISE NOTICE 'OK equipe: member da equipe edita tarefa criada por outra pessoa no mesmo projeto';

  DELETE FROM public.project_tasks WHERE id = 'eeeeeeee-0000-4000-8000-000000000001';
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 0 THEN RAISE EXCEPTION 'FALHA: membro da equipe nao poderia apagar tarefa criada por outra pessoa'; END IF;
  RAISE NOTICE 'OK equipe: member da equipe nao apaga tarefa criada por outra pessoa';

  DELETE FROM public.project_tasks WHERE id = 'eeeeeeee-0000-4000-8000-000000000002';
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 1 THEN RAISE EXCEPTION 'FALHA: membro da equipe deveria apagar a propria tarefa sem horas lancadas'; END IF;
  RAISE NOTICE 'OK equipe: member da equipe apaga a propria tarefa (sem horas lancadas)';
END
$$;

-- 3b.4) Diego (team), FORA da equipe: a regra e a mesma para team e member.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'dddddddd-4444-4444-8444-000000000004', true);
DO $$
DECLARE v_pid uuid; v_col uuid; v_office uuid := public.get_my_office_id(); v_n integer;
BEGIN
  SELECT id INTO v_pid FROM public.projects LIMIT 1;
  SELECT id INTO v_col FROM public.project_columns WHERE project_id = v_pid AND is_general;
  SELECT count(*) INTO v_n FROM public.project_tasks WHERE id = 'eeeeeeee-0000-4000-8000-000000000001';
  IF v_n <> 1 THEN RAISE EXCEPTION 'FALHA: leitura de tarefas e por escritorio, Diego deveria ver a T1'; END IF;

  BEGIN
    INSERT INTO public.project_tasks (office_id, project_id, column_id, content, user_id)
    VALUES (v_office, v_pid, v_col, 'Invasao do Diego', auth.uid());
    RAISE EXCEPTION 'FALHA: team fora da equipe nao poderia criar tarefa no projeto';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'OK equipe: team fora da equipe nao cria tarefa no projeto (mesma regra do member)';
  END;

  UPDATE public.project_tasks SET priority = 'low' WHERE id = 'eeeeeeee-0000-4000-8000-000000000001';
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 0 THEN RAISE EXCEPTION 'FALHA: team fora da equipe nao poderia editar tarefa do projeto'; END IF;
  RAISE NOTICE 'OK equipe: team fora da equipe ve a tarefa mas nao a edita';

  INSERT INTO public.project_tasks (office_id, content, assignee_id, user_id)
  VALUES (v_office, 'Avulsa do Diego', auth.uid(), auth.uid());
  RAISE NOTICE 'OK equipe: team cria tarefa avulsa em que e o responsavel';
END
$$;

-- 3b.5) Ana tira a Carla da equipe: o acesso ao projeto acaba junto; e os gatilhos de atividade gravaram a edicao dela.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-4111-8111-000000000001', true);
DO $$
DECLARE v_log integer;
BEGIN
  SELECT count(*) INTO v_log FROM public.task_activity_log
   WHERE task_id = 'eeeeeeee-0000-4000-8000-000000000001' AND actor_id = 'cccccccc-3333-4333-8333-000000000003';
  IF v_log < 1 THEN RAISE EXCEPTION 'FALHA: o gatilho de atividade nao gravou a edicao da Carla (task_activity_log)'; END IF;
  RAISE NOTICE 'OK pipeline: a edicao feita pela Carla (authenticated) gravou % evento(s) em task_activity_log com actor = Carla', v_log;

  DELETE FROM public.project_team_members WHERE user_id = 'cccccccc-3333-4333-8333-000000000003';
END
$$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'cccccccc-3333-4333-8333-000000000003', true);
DO $$
DECLARE v_pid uuid; v_office uuid := public.get_my_office_id();
BEGIN
  SELECT id INTO v_pid FROM public.projects LIMIT 1;
  BEGIN
    INSERT INTO public.project_tasks (office_id, project_id, content, user_id) VALUES (v_office, v_pid, 'Depois de sair', auth.uid());
    RAISE EXCEPTION 'FALHA: depois de sair da equipe a Carla nao poderia criar tarefa no projeto';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    RAISE NOTICE 'OK equipe: tirada da equipe, a Carla perde a escrita no projeto';
  END;
END
$$;

-- 3c) REGRAS DO V1 (migration 011, Blocos do Pedro): as recusas que a API passa a traduzir em mensagem.
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-4111-8111-000000000001', true);
DO $$
DECLARE v_office uuid := public.get_my_office_id(); v_cli uuid; v_cli2 uuid; v_pid uuid; v_orc uuid; v_tid uuid;
        v_state text; v_hint text; v_avulso text;
BEGIN
  -- Bloco 4: cliente com projeto nao se exclui
  INSERT INTO public.clients (name, office_id) VALUES ('Cliente Com Projeto', v_office) RETURNING id INTO v_cli;
  v_pid := (public.create_project_complete('Projeto do Cliente', v_cli, NULL, auth.uid(), v_office, NULL, 'Em Andamento', 0, 0, NULL) ->> 'id')::uuid;
  BEGIN
    DELETE FROM public.clients WHERE id = v_cli;
    RAISE EXCEPTION 'FALHA: cliente com projeto nao deveria ser excluido (Bloco 4)';
  EXCEPTION WHEN foreign_key_violation THEN
    GET STACKED DIAGNOSTICS v_hint = PG_EXCEPTION_HINT;
    IF v_hint IS DISTINCT FROM 'cliente_com_projeto' THEN RAISE EXCEPTION 'FALHA: hint inesperado %', v_hint; END IF;
    RAISE NOTICE 'OK Bloco 4: cliente com projeto e recusado (23503, cliente_com_projeto)';
  END;

  -- Bloco 4: cliente sem projeto sai; o lancamento fica com o nome em cliente_avulso
  INSERT INTO public.clients (name, office_id) VALUES ('Cliente Avulso', v_office) RETURNING id INTO v_cli2;
  INSERT INTO public.lancamentos (descricao, tipo, valor, data_transacao, cliente_id, office_id, user_id)
  VALUES ('Receita do cliente', 'receita', 100, current_date, v_cli2, v_office, auth.uid());
  DELETE FROM public.clients WHERE id = v_cli2;
  SELECT cliente_avulso INTO v_avulso FROM public.lancamentos WHERE descricao = 'Receita do cliente';
  IF v_avulso IS DISTINCT FROM 'Cliente Avulso' THEN RAISE EXCEPTION 'FALHA: lancamento deveria guardar o nome do cliente (%)', v_avulso; END IF;
  RAISE NOTICE 'OK Bloco 4: cliente sem projeto sai e o lancamento guarda o nome';

  -- Bloco 5: programacao com lancamento pago nao se apaga
  INSERT INTO public.orcamentos (tipo, valor_previsto, ano, mes, office_id, user_id) VALUES ('despesa', 50, 2026, 11, v_office, auth.uid())
    RETURNING id INTO v_orc;
  INSERT INTO public.lancamentos (descricao, tipo, valor, data_transacao, pago, orcamento_origem_id, office_id, user_id)
  VALUES ('Parcela paga', 'despesa', 50, current_date, true, v_orc, v_office, auth.uid());
  BEGIN
    DELETE FROM public.orcamentos WHERE id = v_orc;
    RAISE EXCEPTION 'FALHA: programacao com pago nao deveria ser apagada (Bloco 5)';
  EXCEPTION WHEN foreign_key_violation THEN
    GET STACKED DIAGNOSTICS v_hint = PG_EXCEPTION_HINT;
    IF v_hint IS DISTINCT FROM 'programacao_com_pago' THEN RAISE EXCEPTION 'FALHA: hint inesperado %', v_hint; END IF;
    RAISE NOTICE 'OK Bloco 5: programacao com pago e recusada (23503, programacao_com_pago)';
  END;

  -- Bloco 12: tarefa com horas nao se exclui
  INSERT INTO public.project_tasks (office_id, project_id, column_id, content, user_id)
  SELECT v_office, v_pid, c.id, 'Tarefa com horas', auth.uid() FROM public.project_columns c WHERE c.project_id = v_pid AND c.is_general
  RETURNING id INTO v_tid;
  INSERT INTO public.task_time_logs (task_id, user_id, start_time, end_time, duration_minutes, is_manual, office_id, revision_number)
  VALUES (v_tid, auth.uid(), now() - interval '1 hour', now(), 60, true, v_office, 0);
  BEGIN
    DELETE FROM public.project_tasks WHERE id = v_tid;
    RAISE EXCEPTION 'FALHA: tarefa com horas nao deveria ser excluida (Bloco 12)';
  EXCEPTION WHEN raise_exception THEN
    GET STACKED DIAGNOSTICS v_hint = PG_EXCEPTION_HINT;
    IF v_hint IS DISTINCT FROM 'tem_horas' THEN RAISE EXCEPTION 'FALHA: hint inesperado %', v_hint; END IF;
    RAISE NOTICE 'OK Bloco 12: tarefa com horas e recusada (P0001, tem_horas)';
  END;

  -- Blocos 22 e 27: nome de projeto repetido no escritorio. Na gravacao direta, 23505 com o hint; pelo
  -- create_project_complete, que repassa qualquer erro como P0001, so a mensagem (a API a mostra como 422)
  BEGIN
    INSERT INTO public.projects (title, office_id, user_id) VALUES ('projeto do cliente ', v_office, auth.uid());
    RAISE EXCEPTION 'FALHA: nome repetido deveria ser recusado (Bloco 22)';
  EXCEPTION WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS v_hint = PG_EXCEPTION_HINT;
    IF v_hint IS DISTINCT FROM 'nome_repetido' THEN RAISE EXCEPTION 'FALHA: hint inesperado %', v_hint; END IF;
    RAISE NOTICE 'OK Bloco 22: nome de projeto repetido e recusado (23505, nome_repetido)';
  END;
  BEGIN
    PERFORM public.create_project_complete('projeto do cliente ', NULL, NULL, auth.uid(), v_office, NULL, 'Em Andamento', 0, 0, NULL);
    RAISE EXCEPTION 'FALHA: nome repetido deveria ser recusado pelo create_project_complete';
  EXCEPTION WHEN raise_exception THEN
    GET STACKED DIAGNOSTICS v_state = MESSAGE_TEXT;
    IF v_state NOT LIKE 'Já existe um projeto ativo%' THEN RAISE EXCEPTION 'FALHA: mensagem inesperada %', v_state; END IF;
    RAISE NOTICE 'OK Bloco 22: create_project_complete recusa o nome repetido com a mensagem curta (P0001)';
  END;

  -- Blocos 24 e 27: um briefing por projeto
  INSERT INTO public.briefings (project_id, office_id, user_id, template_name, data) VALUES (v_pid, v_office, auth.uid(), 'Teste', '{}');
  BEGIN
    INSERT INTO public.briefings (project_id, office_id, user_id, template_name, data) VALUES (v_pid, v_office, auth.uid(), 'Teste 2', '{}');
    RAISE EXCEPTION 'FALHA: segundo briefing deveria ser recusado (Bloco 24)';
  EXCEPTION WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS v_hint = PG_EXCEPTION_HINT;
    IF v_hint IS DISTINCT FROM 'briefing_existente' THEN RAISE EXCEPTION 'FALHA: hint inesperado %', v_hint; END IF;
    RAISE NOTICE 'OK Bloco 24: segundo briefing do projeto e recusado (23505, briefing_existente)';
  END;
END
$$;

-- 4) Sem claim (anon): nada de identidade.
RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true);
DO $$
BEGIN
  IF auth.uid() IS NOT NULL THEN RAISE EXCEPTION 'FALHA: anon deveria ter auth.uid() nulo'; END IF;
  RAISE NOTICE 'OK anon: sem claim, auth.uid() e nulo';
END
$$;

RESET ROLE;
ROLLBACK;
