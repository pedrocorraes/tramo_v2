-- Prova dos dados da 014 (antes dela): um escritorio com o Titular, uma Administradora com a chave ligada, um Gerente e a
-- raiz "Aportes dos socios" antiga (sem a marca), e o nome antigo "Socio-administrador" nos nomes dos papeis.
-- uso: node prove.mjs db_bf prova_014_pre.sql <014.sql> prova_014_pos.sql   (com BASE_MAX=13)
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('aaaaaaaa-1111-4111-8111-000000000001', 'ana@example.test', '{"name":"Ana Souza"}');

DO $$
DECLARE v_office uuid;
BEGIN
  SELECT office_id INTO v_office FROM public.profiles WHERE id = 'aaaaaaaa-1111-4111-8111-000000000001';
  INSERT INTO public.profiles (id, email, full_name, role, office_id) VALUES
    ('cccccccc-3333-4333-8333-000000000003', 'carla@example.test', 'Carla Dias', 'admin', v_office),
    ('dddddddd-4444-4444-8444-000000000004', 'davi@example.test', 'Davi Melo', 'manager', v_office);
  INSERT INTO public.office_admin_keys (admin_id, office_id, ligada) VALUES ('cccccccc-3333-4333-8333-000000000003', v_office, true);
  UPDATE public.offices SET role_labels = '{"admin": {"singular": "Sócio-administrador", "plural": "Sócios-administradores"}}'::jsonb
   WHERE id = v_office;
  -- a raiz antiga, sem a marca (como nos escritorios de antes do Bloco 56)
  UPDATE public.transaction_categories SET system_key = NULL
   WHERE office_id = v_office AND parent_id IS NULL AND tipo = 'receita' AND lower(btrim(name)) = 'aportes dos sócios';
  IF NOT EXISTS (SELECT 1 FROM public.transaction_categories WHERE office_id = v_office AND parent_id IS NULL AND tipo = 'receita'
                  AND lower(btrim(name)) = 'aportes dos sócios') THEN
    INSERT INTO public.transaction_categories (name, tipo, office_id, dre_group) VALUES ('Aportes dos sócios', 'receita', v_office, 'fora_dre');
  END IF;
END
$$;
