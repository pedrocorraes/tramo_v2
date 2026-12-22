-- 010_seed_categories_on_office: o escritorio ja nasce com as categorias padrao.
--
-- Antes elas so nasciam na primeira visita a Financeiro > Categorias (POST .../seed-defaults, so owner e admin). Ate
-- la, a categoria de receita, obrigatoria em Novo Projeto e na Proposta Rapida, vinha vazia: num escritorio novo o
-- Gerente nao conseguia criar projeto. A lista e a regra sao as de TCategoriesController.SeedDefaults; a rota continua
-- e responde seeded=false para quem ja tem a data preenchida.
-- Desfaz: 010_seed_categories_on_office.down.sql (a funcao handle_new_user da 009; as categorias criadas ficam).
CREATE OR REPLACE FUNCTION public.seed_default_categories(p_office uuid, p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_done boolean;
  s record;
BEGIN
  -- A linha do escritorio fica travada: duas chamadas ao mesmo tempo semeiam uma vez so.
  SELECT o.default_categories_seeded_at IS NOT NULL INTO v_done
  FROM public.offices o WHERE o.id = p_office FOR UPDATE;
  IF v_done IS NULL OR v_done THEN
    RETURN;
  END IF;

  FOR s IN
    SELECT * FROM (VALUES
      ('Projeto de Arquitetura', 'receita', 'Building', '#10B981', 'receita_bruta', ''),
      ('Projeto de Interiores', 'receita', 'Home', '#34D399', 'receita_bruta', ''),
      ('Consultorias', 'receita', 'Users', '#6EE7B7', 'receita_bruta', ''),
      ('Administração de Obras', 'receita', 'HardHat', '#059669', 'receita_bruta', ''),
      ('Outros', 'receita', 'Circle', '#047857', 'receita_bruta', ''),
      ('Equipe', 'despesa', 'Users', '#EF4444', 'custo_direto', 'equipe'),
      ('Operacionais e Administrativos', 'despesa', 'FileText', '#F87171', 'despesa_operacional', ''),
      ('Software e Tecnologia', 'despesa', 'Laptop', '#DC2626', 'despesa_operacional', ''),
      ('Marketing e Comercial', 'despesa', 'TrendingUp', '#B91C1C', 'despesa_operacional', ''),
      ('Impostos e Serviços Fiscais', 'despesa', 'DollarSign', '#991B1B', 'deducao', '')
    ) AS v(name, tipo, icone, cor, dre, key)
  LOOP
    -- "Equipe" e achada pela chave do sistema (o gatilho do banco pode ja ter criado a raiz); as outras, pelo nome em qualquer nivel.
    INSERT INTO public.transaction_categories (user_id, office_id, name, tipo, icone, cor, ordem, dre_group, system_key,
      exclude_from_project_health, link_to_supplier)
    SELECT p_user, p_office, s.name, s.tipo, s.icone, s.cor,
      (SELECT coalesce(max(c.ordem), -1) + 1 FROM public.transaction_categories c WHERE c.office_id = p_office AND c.tipo = s.tipo),
      s.dre, NULLIF(s.key, ''), false, false
    WHERE NOT EXISTS (SELECT 1 FROM public.transaction_categories c WHERE c.office_id = p_office AND c.tipo = s.tipo AND
      ((s.key <> '' AND c.system_key = s.key) OR (s.key = '' AND lower(c.name) = lower(s.name))));
  END LOOP;

  UPDATE public.offices SET default_categories_seeded_at = now() WHERE id = p_office;
END;
$function$;

-- Interna: so o gatilho do cadastro e esta migration chamam. Aberta, qualquer pessoa semearia outro escritorio.
REVOKE ALL ON FUNCTION public.seed_default_categories(uuid, uuid) FROM PUBLIC, anon, authenticated, tramo_app;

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
  -- 009 (tramo_v2): so adota perfil SEM conta (convite pendente). O mesmo e-mail pode ter um perfil arquivado
  -- noutro escritorio, de uma conta desativada; sem este filtro o mais antigo seria adotado pela conta nova.
  SELECT p.* INTO existing_profile
  FROM public.profiles p
  WHERE lower(p.email) = lower(new.email)
    AND NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p.id AND u.id <> new.id)
  ORDER BY p.created_at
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

    -- 010 (tramo_v2): depois do perfil do dono, para o gatilho da Equipe ja ter criado a raiz "Equipe"
    PERFORM public.seed_default_categories(new_office_id, new.id);

  END IF;

  RETURN new;
END;
$function$;

-- Os escritorios que ja existem e ainda nao abriram a tela de Categorias. Sem dono com conta, fica de fora.
DO $mig$
DECLARE
  o record;
BEGIN
  FOR o IN
    SELECT f.id, (SELECT p.id FROM public.profiles p JOIN auth.users u ON u.id = p.id
                  WHERE p.office_id = f.id AND p.role = 'owner' AND p.is_active LIMIT 1) AS owner_id
    FROM public.offices f WHERE f.default_categories_seeded_at IS NULL
  LOOP
    IF o.owner_id IS NOT NULL THEN
      PERFORM public.seed_default_categories(o.id, o.owner_id);
    END IF;
  END LOOP;
END;
$mig$;
