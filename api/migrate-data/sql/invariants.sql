-- Invariantes de integridade do DESTINO depois da carga. Devolve UM json. So le.
-- A carga roda com os gatilhos desligados (inclusive os que conferem chave estrangeira), entao ninguem garantiu as FKs ainda:
-- este script confere TODAS as chaves estrangeiras do schema public (e as que apontam para auth.users), uma consulta por FK.
SET default_transaction_read_only = on;
SET TIME ZONE 'UTC';

WITH fk AS (
  SELECT c.oid, c.conname,
         c.conrelid::regclass::text AS child, c.confrelid::regclass::text AS parent,
         (SELECT string_agg(format('c.%I = p.%I', ca.attname, pa.attname), ' AND ' ORDER BY k.ord)
            FROM unnest(c.conkey, c.confkey) WITH ORDINALITY AS k(ck, pk, ord)
            JOIN pg_attribute ca ON ca.attrelid = c.conrelid AND ca.attnum = k.ck
            JOIN pg_attribute pa ON pa.attrelid = c.confrelid AND pa.attnum = k.pk) AS on_clause,
         (SELECT string_agg(format('c.%I IS NOT NULL', ca.attname), ' AND ')
            FROM unnest(c.conkey) AS k(ck)
            JOIN pg_attribute ca ON ca.attrelid = c.conrelid AND ca.attnum = k.ck) AS notnull_clause
  FROM pg_constraint c
  JOIN pg_namespace n ON n.oid = c.connamespace
  WHERE c.contype = 'f' AND n.nspname = 'public'
),
orph AS (
  SELECT child, conname, parent,
         (xpath('/row/c/text()', query_to_xml(
            format('select count(*) as c from %s c where %s and not exists (select 1 from %s p where %s)', child, notnull_clause, parent, on_clause),
            false, true, '')))[1]::text::bigint AS n
  FROM fk
)
SELECT jsonb_build_object(
  'fk_checked', (SELECT count(*) FROM fk),
  'fk_orphans', coalesce((SELECT jsonb_agg(jsonb_build_object('child', child, 'fk', conname, 'parent', parent, 'rows', n)) FROM orph WHERE n > 0), '[]'::jsonb),
  'users_duplicate_email', (SELECT count(*) FROM (SELECT lower(email) FROM auth.users WHERE deleted_at IS NULL GROUP BY 1 HAVING count(*) > 1) d),
  'users_without_hash', (SELECT count(*) FROM auth.users WHERE encrypted_password IS NULL OR encrypted_password = ''),
  'users_unconfirmed', (SELECT count(*) FROM auth.users WHERE email_confirmed_at IS NULL AND deleted_at IS NULL),
  'profiles_without_office', (SELECT count(*) FROM public.profiles WHERE office_id IS NULL AND coalesce(is_active, true)),
  'offices_without_owner', (SELECT count(*) FROM public.offices o WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.office_id = o.id AND p.role = 'owner' AND coalesce(p.is_active, true))),
  'offices_with_many_owners', (SELECT count(*) FROM (SELECT office_id FROM public.profiles WHERE role = 'owner' AND coalesce(is_active, true) AND office_id IS NOT NULL GROUP BY 1 HAVING count(*) > 1) d),
  'plan_catalog', jsonb_build_object(
      'plan_settings', (SELECT count(*) FROM public.plan_settings),
      'plan_limits', (SELECT count(*) FROM public.plan_limits),
      'plan_features', (SELECT count(*) FROM public.plan_features),
      'offices_without_license', (SELECT count(*) FROM public.offices o WHERE NOT EXISTS (SELECT 1 FROM public.office_licenses l WHERE l.office_id = o.id))
  )
)::text;
