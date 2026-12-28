-- Deixa num banco TEMPORARIO so o que e de um escritorio. APAGA DADOS: nunca rode no banco em uso.
-- Variaveis: office (id do escritorio); planos = 1 para levar tambem as tabelas de planos (producao sem elas).
SELECT current_database() = 'tramo_imp' AS banco_temporario \gset
\if :banco_temporario
\else
  \echo ERRO: este roteiro so roda no banco temporario tramo_imp
  \quit 3
\endif
SET session_replication_role = replica; -- sem gatilhos nem chaves: a ordem das exclusoes fica por nossa conta
SELECT set_config('imp.office', :'office', false), set_config('imp.planos', :'planos', false) \g /dev/null

DO $$
DECLARE
  esc uuid := current_setting('imp.office')::uuid;
  t record;
  f record;
  n bigint;
  total bigint;
  sem_dono text;
  -- tabelas sem office_id que o roteiro sabe tratar; uma nova sem tratamento interrompe a importacao
  conhecidas text[] := ARRAY['offices', 'categorias_projetos', 'plan_catalog', '_schema_migrations', 'plan_features', 'plan_limits',
    'plan_settings', 'construction_template_stages', 'kanban_cards', 'kanban_columns', 'metas_categorias', 'orcamentos_despesas',
    'orcamentos_receitas', 'project_files', 'project_folders', 'project_items', 'project_references',
    'project_template_task_checklists', 'project_template_tasks', 'task_checklist_items', 'task_collaborators', 'task_time_blocks'];
BEGIN
  SELECT string_agg(c.relname, ', ') INTO sem_dono
  FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
  WHERE ns.nspname = 'public' AND c.relkind = 'r' AND c.relname <> ALL (conhecidas)
    AND NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'office_id' AND NOT a.attisdropped);
  IF sem_dono IS NOT NULL THEN
    RAISE EXCEPTION 'tabela(s) nova(s) que a importacao por escritorio ainda nao sabe separar: %', sem_dono;
  END IF;

  -- 1) o que declara outro escritorio
  FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
           JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'office_id' AND NOT a.attisdropped
           WHERE ns.nspname = 'public' AND c.relkind = 'r' LOOP
    EXECUTE format('DELETE FROM public.%I WHERE office_id IS NOT NULL AND office_id <> $1', t.relname) USING esc;
  END LOOP;
  DELETE FROM public.offices WHERE id <> esc;

  -- 2) o que pertence a uma pessoa e nao declara escritorio
  FOR t IN SELECT unnest(ARRAY['kanban_columns', 'orcamentos_despesas', 'orcamentos_receitas']) AS relname LOOP
    EXECUTE format('DELETE FROM public.%I x WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = x.user_id AND p.office_id = $1)',
      t.relname) USING esc;
  END LOOP;

  -- 3) o que ficou sem o registro-pai (linhas sem office_id ou com office_id vazio), ate nao sobrar nenhum
  LOOP
    total := 0;
    FOR f IN
      SELECT c.relname AS filha, a.attname AS coluna, pn.nspname AS pai_esq, p.relname AS pai, pa.attname AS pai_coluna,
             EXISTS (SELECT 1 FROM pg_attribute o WHERE o.attrelid = c.oid AND o.attname = 'office_id' AND NOT o.attisdropped) AS tem_office
      FROM pg_constraint k
      JOIN pg_class c ON c.oid = k.conrelid JOIN pg_namespace ns ON ns.oid = c.relnamespace AND ns.nspname = 'public'
      JOIN pg_class p ON p.oid = k.confrelid JOIN pg_namespace pn ON pn.oid = p.relnamespace AND pn.nspname = 'public'
      JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.conkey[1]
      JOIN pg_attribute pa ON pa.attrelid = p.oid AND pa.attnum = k.confkey[1]
      WHERE k.contype = 'f' AND array_length(k.conkey, 1) = 1 AND p.relname <> 'categorias_projetos'
    LOOP
      EXECUTE format('DELETE FROM public.%I x WHERE x.%I IS NOT NULL %s AND NOT EXISTS (SELECT 1 FROM %I.%I y WHERE y.%I = x.%I)',
        f.filha, f.coluna, CASE WHEN f.tem_office THEN 'AND x.office_id IS NULL' ELSE '' END, f.pai_esq, f.pai, f.pai_coluna, f.coluna);
      GET DIAGNOSTICS n = ROW_COUNT;
      total := total + n;
    END LOOP;
    EXIT WHEN total = 0;
  END LOOP;

  -- 4) planos: valem os da producao, se ela ja tiver
  IF current_setting('imp.planos') <> '1' THEN
    DELETE FROM public.plan_features;
    DELETE FROM public.plan_limits;
    DELETE FROM public.plan_settings;
  END IF;

  -- 5) usuarios: os do escritorio e os que os registros dele citam
  CREATE TEMP TABLE citados (id uuid PRIMARY KEY);
  INSERT INTO citados SELECT id FROM public.profiles WHERE office_id = esc ON CONFLICT DO NOTHING;
  FOR f IN
    SELECT c.relname AS filha, a.attname AS coluna
    FROM pg_constraint k
    JOIN pg_class c ON c.oid = k.conrelid JOIN pg_namespace ns ON ns.oid = c.relnamespace AND ns.nspname = 'public'
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.conkey[1]
    WHERE k.contype = 'f' AND k.confrelid = 'auth.users'::regclass
  LOOP
    EXECUTE format('INSERT INTO citados SELECT %I FROM public.%I WHERE %I IS NOT NULL ON CONFLICT DO NOTHING', f.coluna, f.filha, f.coluna);
  END LOOP;
  DELETE FROM auth.users u WHERE NOT EXISTS (SELECT 1 FROM citados c WHERE c.id = u.id);
  -- convites e codigos de uso unico nao migram
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'auth' AND tablename <> 'users' LOOP
    EXECUTE format('DELETE FROM auth.%I', t.tablename);
  END LOOP;
  DELETE FROM public._schema_migrations;
  DELETE FROM public.plan_catalog;
END
$$;
