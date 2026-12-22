-- smoke_014.sql: prova FUNCIONAL das regras da 014 (Blocos 54 a 62), como a API chama: SET LOCAL ROLE authenticated e o
-- usuario no claim. Tudo numa transacao, terminando em ROLLBACK. Falha = ERRO com "FALHA ..."; sucesso imprime "OK ...".
-- uso: node runsql.mjs db_ida smoke_014.sql   (db_ida = v2 com a 014, mais o seed/plan-catalog.sql)
BEGIN;

-- o escritorio: Ana (Titular), Carla (Administradora), Davi (Gerente), Eva e Fabio (convites pendentes)
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('aaaaaaaa-1111-4111-8111-000000000001', 'ana@example.test', '{"name":"Ana Souza"}');
INSERT INTO auth.users (id, email) VALUES
  ('cccccccc-3333-4333-8333-000000000003', 'carla@example.test'),
  ('dddddddd-4444-4444-8444-000000000004', 'davi@example.test');
DO $$
DECLARE v_office uuid;
BEGIN
  SELECT office_id INTO v_office FROM public.profiles WHERE id = 'aaaaaaaa-1111-4111-8111-000000000001';
  -- o handle_new_user cria um escritorio para cada conta nova: Carla e Davi passam para o da Ana
  DELETE FROM public.profiles WHERE id IN ('cccccccc-3333-4333-8333-000000000003', 'dddddddd-4444-4444-8444-000000000004');
  INSERT INTO public.profiles (id, email, full_name, role, office_id) VALUES
    ('cccccccc-3333-4333-8333-000000000003', 'carla@example.test', 'Carla Dias', 'admin', v_office),
    ('dddddddd-4444-4444-8444-000000000004', 'davi@example.test', 'Davi Melo', 'manager', v_office);
  INSERT INTO public.profiles (id, email, full_name, role, office_id, is_pending) VALUES
    ('eeeeeeee-5555-4555-8555-000000000005', 'eva@example.test', 'Eva Rocha', 'member', v_office, true),
    ('ffffffff-6666-4666-8666-000000000006', 'fabio@example.test', 'Fabio Reis', 'member', v_office, true);
END
$$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-4111-8111-000000000001', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);

-- Bloco 54: a lista dos socios, a chave faz o Socio, a linha da DRE vai junto (com historico, Bloco 58)
DO $$
DECLARE v text; n int;
BEGIN
  SELECT string_agg(profile_id::text, ',') INTO v FROM public.office_socios();
  IF v IS DISTINCT FROM 'aaaaaaaa-1111-4111-8111-000000000001' THEN RAISE EXCEPTION 'FALHA 54: socios antes da chave: %', v; END IF;
  INSERT INTO public.office_admin_keys (admin_id, office_id, ligada)
  VALUES ('cccccccc-3333-4333-8333-000000000003', public.get_my_office_id(), true);
  SELECT count(*) INTO n FROM public.office_socios();
  IF n <> 2 THEN RAISE EXCEPTION 'FALHA 54: % socios depois da chave (esperado 2)', n; END IF;
  IF (SELECT dre_group FROM public.transaction_categories WHERE profile_id = 'cccccccc-3333-4333-8333-000000000003')
     IS DISTINCT FROM 'remuneracao_socios' THEN
    RAISE EXCEPTION 'FALHA 54: a linha da DRE da Carla nao foi para a Remuneracao dos socios';
  END IF;
  SELECT count(*) INTO n FROM public.transaction_category_dre_periods p JOIN public.transaction_categories c ON c.id = p.category_id
   WHERE c.profile_id = 'cccccccc-3333-4333-8333-000000000003';
  IF n <> 2 THEN RAISE EXCEPTION 'FALHA 58: % periodos da Carla (esperado 2: desde sempre e a partir de hoje)', n; END IF;
  RAISE NOTICE 'OK 54/58: office_socios, a chave faz a Carla Socia, a linha da DRE vai junto com historico (% periodos lidos)', n;

  BEGIN
    UPDATE public.transaction_categories SET dre_group = NULL WHERE profile_id = 'cccccccc-3333-4333-8333-000000000003';
    RAISE EXCEPTION 'FALHA 54: a linha da DRE da pessoa mudou direto';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FALHA%' THEN RAISE; END IF;
    RAISE NOTICE 'OK 54: a linha da DRE da pessoa nao muda direto (%)', SQLERRM;
  END;
END
$$;

-- Bloco 55: o interruptor e dado de gestao; ninguem liga o proprio
DO $$
BEGIN
  UPDATE public.profiles SET pode_corrigir_ponto = true WHERE id = 'dddddddd-4444-4444-8444-000000000004';
  IF NOT (SELECT pode_corrigir_ponto FROM public.profiles WHERE id = 'dddddddd-4444-4444-8444-000000000004') THEN
    RAISE EXCEPTION 'FALHA 55: a Titular nao ligou o interruptor do Davi';
  END IF;
  RAISE NOTICE 'OK 55: a Titular liga "Pode corrigir o proprio ponto" do Davi';
END
$$;

-- Bloco 56: Aportes > socio pela funcao; quem nao e socio e recusado; o aporte nao tem projeto
DO $$
DECLARE v_root uuid; v_a uuid; v_b uuid;
BEGIN
  SELECT id INTO v_root FROM public.transaction_categories WHERE office_id = public.get_my_office_id() AND system_key = 'aportes_socios';
  IF v_root IS NULL THEN RAISE EXCEPTION 'FALHA 56: o escritorio novo nao nasceu com a raiz marcada'; END IF;
  v_a := public.ensure_socio_aporte(v_root, 'cccccccc-3333-4333-8333-000000000003');
  v_b := public.ensure_socio_aporte(v_root, 'cccccccc-3333-4333-8333-000000000003');
  IF v_a IS NULL OR v_a <> v_b THEN RAISE EXCEPTION 'FALHA 56: ensure_socio_aporte nao devolveu o mesmo id (% / %)', v_a, v_b; END IF;
  RAISE NOTICE 'OK 56: ensure_socio_aporte cria e depois acha o Aportes > Carla Dias';
  BEGIN
    PERFORM public.ensure_socio_aporte(v_root, 'dddddddd-4444-4444-8444-000000000004');
    RAISE EXCEPTION 'FALHA 56: o Gerente ganhou aporte de socio';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FALHA%' THEN RAISE; END IF;
    RAISE NOTICE 'OK 56: quem nao e socio nao recebe aporte (%)', SQLERRM;
  END;
END
$$;

-- Bloco 57: a continuacao do briefing em outro projeto do mesmo cliente
DO $$
DECLARE v_cli uuid; v_p1 uuid; v_p2 uuid; v_b1 uuid; v_b2 uuid;
BEGIN
  INSERT INTO public.clients (name, user_id, office_id) VALUES ('Cliente Teste', auth.uid(), public.get_my_office_id()) RETURNING id INTO v_cli;
  v_p1 := (public.create_project_complete('Casa 1', v_cli, NULL, auth.uid(), public.get_my_office_id()) ->> 'id')::uuid;
  v_p2 := (public.create_project_complete('Casa 2', v_cli, NULL, auth.uid(), public.get_my_office_id()) ->> 'id')::uuid;
  INSERT INTO public.briefings (project_id, office_id, template_name, status, data, user_id, title)
  VALUES (v_p1, public.get_my_office_id(), 'Modelo', 'concluido', '{"a": 1, "itensProjeto": {}}'::jsonb, auth.uid(), 'Original') RETURNING id INTO v_b1;
  v_b2 := public.continue_briefing(v_b1, v_p2);
  IF (SELECT continued_from FROM public.briefings WHERE id = v_b2) IS DISTINCT FROM v_b1
     OR (SELECT continued_from_project_name FROM public.briefings WHERE id = v_b2) IS DISTINCT FROM 'Casa 1'
     OR (SELECT data ? 'itensProjeto' FROM public.briefings WHERE id = v_b2) THEN
    RAISE EXCEPTION 'FALHA 57: a copia nao ficou ligada ao original, ou levou o itensProjeto';
  END IF;
  RAISE NOTICE 'OK 57: continue_briefing copia sem itensProjeto, ligada ao original (Casa 1)';
END
$$;

-- Bloco 60: o convite pendente nao recebe horas; a exclusao passa as tarefas para outra pessoa
DO $$
DECLARE v_t uuid; n int;
BEGIN
  INSERT INTO public.project_tasks (office_id, content, assignee_id, user_id)
  VALUES (public.get_my_office_id(), 'Tarefa da Eva', 'eeeeeeee-5555-4555-8555-000000000005', auth.uid()) RETURNING id INTO v_t;
  BEGIN
    INSERT INTO public.task_time_logs (task_id, user_id, office_id, revision_number, duration_minutes, is_manual)
    VALUES (v_t, 'eeeeeeee-5555-4555-8555-000000000005', public.get_my_office_id(), 0, 30, true);
    RAISE EXCEPTION 'FALHA 60: o convite pendente recebeu horas';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FALHA%' THEN RAISE; END IF;
    RAISE NOTICE 'OK 60: o convite pendente nao recebe horas (%)', SQLERRM;
  END;
  PERFORM public.excluir_convite('eeeeeeee-5555-4555-8555-000000000005', 'dddddddd-4444-4444-8444-000000000004');
  IF (SELECT assignee_id FROM public.project_tasks WHERE id = v_t) IS DISTINCT FROM 'dddddddd-4444-4444-8444-000000000004'::uuid THEN
    RAISE EXCEPTION 'FALHA 60: a tarefa nao passou para o Davi';
  END IF;
  SELECT count(*) INTO n FROM public.profiles WHERE id = 'eeeeeeee-5555-4555-8555-000000000005';
  IF n <> 0 THEN RAISE EXCEPTION 'FALHA 60: o convite nao saiu'; END IF;
  SELECT count(*) INTO n FROM public.transaction_categories WHERE profile_id = 'eeeeeeee-5555-4555-8555-000000000005';
  IF n <> 0 THEN RAISE EXCEPTION 'FALHA 59: a categoria da Eva ficou'; END IF;
  RAISE NOTICE 'OK 59/60: excluir_convite passa a tarefa ao Davi, apaga o convite e a categoria dele';
  -- o convite sem nada sai sem responsavel novo
  PERFORM public.excluir_convite('ffffffff-6666-4666-8666-000000000006', NULL);
  RAISE NOTICE 'OK 60: o convite sem tarefas sai sem responsavel novo';
END
$$;

-- Bloco 61: "Este artigo foi util?"
DO $$
DECLARE r record;
BEGIN
  PERFORM public.ajuda_responder('equipe-adicionar', true, 'Ajudou', 'v1');
  PERFORM public.ajuda_responder('equipe-adicionar', false, NULL, 'v1');
  SELECT * INTO r FROM public.ajuda_minha_resposta('equipe-adicionar');
  IF r.util IS DISTINCT FROM false OR r.observacao IS DISTINCT FROM 'Ajudou' THEN
    RAISE EXCEPTION 'FALHA 61: a resposta lida nao e a gravada (% / %)', r.util, r.observacao;
  END IF;
  RAISE NOTICE 'OK 61: ajuda_responder troca a resposta e mantem a observacao com NULL; ajuda_minha_resposta le a propria';
  BEGIN
    PERFORM 1 FROM public.ajuda_respostas;
    RAISE EXCEPTION 'FALHA 61: a tabela se le direto';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'OK 61: a tabela ajuda_respostas nao se le direto';
  END;
END
$$;

-- Bloco 54: a transferencia com destino Socio
DO $$
DECLARE n int;
BEGIN
  PERFORM public.transfer_ownership('cccccccc-3333-4333-8333-000000000003', 'socio');
  IF (SELECT role FROM public.profiles WHERE id = 'aaaaaaaa-1111-4111-8111-000000000001') <> 'admin'
     OR NOT EXISTS (SELECT 1 FROM public.office_admin_keys WHERE admin_id = 'aaaaaaaa-1111-4111-8111-000000000001' AND ligada) THEN
    RAISE EXCEPTION 'FALHA 54: a Ana nao ficou Administradora com a chave';
  END IF;
  SELECT count(*) INTO n FROM public.office_socios();
  IF n <> 2 THEN RAISE EXCEPTION 'FALHA 54: % socios depois da transferencia (esperado 2)', n; END IF;
  RAISE NOTICE 'OK 54: a transferencia com destino socio deixa a Ana Socia e a Carla Titular';
END
$$;

ROLLBACK;
