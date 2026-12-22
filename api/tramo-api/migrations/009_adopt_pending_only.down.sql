-- volta o handle_new_user de antes da 009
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
