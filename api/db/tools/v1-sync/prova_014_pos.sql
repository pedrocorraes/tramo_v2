-- Prova dos dados da 014 (depois dela): a raiz marcada (a antiga, nao uma nova), a linha da DRE dos socios e a
-- "Distribuicao de lucros", o Gerente sem mudanca, o nome antigo do papel fora.
DO $$
DECLARE v_office uuid; n int; v text;
BEGIN
  SELECT office_id INTO v_office FROM public.profiles WHERE id = 'aaaaaaaa-1111-4111-8111-000000000001';

  SELECT count(*) INTO n FROM public.transaction_categories
   WHERE office_id = v_office AND system_key = 'aportes_socios' AND parent_id IS NULL AND dre_group = 'fora_dre' AND exclude_from_project_health;
  IF n <> 1 THEN RAISE EXCEPTION 'FALHA 56: % raizes "Aportes dos socios" marcadas (esperado 1)', n; END IF;
  SELECT count(*) INTO n FROM public.transaction_categories
   WHERE office_id = v_office AND parent_id IS NULL AND tipo = 'receita' AND lower(btrim(name)) = 'aportes dos sócios';
  IF n <> 1 THEN RAISE EXCEPTION 'FALHA 56: % raizes com o nome (a antiga deveria ser marcada, nao duplicada)', n; END IF;
  RAISE NOTICE 'OK 56: a raiz antiga ficou marcada, Fora da DRE e fora da saude do projeto';

  SELECT string_agg(p.full_name || '=' || coalesce(c.dre_group, '-'), ', ' ORDER BY p.full_name) INTO v
    FROM public.profiles p JOIN public.transaction_categories c ON c.profile_id = p.id AND c.office_id = p.office_id
   WHERE p.office_id = v_office;
  IF v IS DISTINCT FROM 'Ana Souza=remuneracao_socios, Carla Dias=remuneracao_socios, Davi Melo=-' THEN
    RAISE EXCEPTION 'FALHA 54: a linha da DRE das pessoas: %', v;
  END IF;
  SELECT count(*) INTO n FROM public.transaction_categories d JOIN public.transaction_categories c ON c.id = d.parent_id
   WHERE c.office_id = v_office AND c.profile_id IS NOT NULL AND d.name = 'Distribuição de lucros';
  IF n <> 2 THEN RAISE EXCEPTION 'FALHA 54: % "Distribuicao de lucros" (esperado 2, uma por socio)', n; END IF;
  RAISE NOTICE 'OK 54: os dois socios na Remuneracao dos socios, com "Distribuicao de lucros"; o Gerente sem mudanca';

  IF (SELECT role_labels ? 'admin' FROM public.offices WHERE id = v_office) THEN
    RAISE EXCEPTION 'FALHA 54: o nome antigo "Socio-administrador" ficou';
  END IF;
  RAISE NOTICE 'OK 54: o nome antigo do papel saiu';

  SELECT count(*) INTO n FROM public.transaction_category_dre_periods;
  IF n <> 0 THEN RAISE EXCEPTION 'FALHA 58: a tabela dos periodos nao nasceu vazia (% linhas)', n; END IF;
  RAISE NOTICE 'OK 58: a tabela dos periodos nasce vazia, como no Supabase (a D5 do Bloco 58)';
END
$$;
