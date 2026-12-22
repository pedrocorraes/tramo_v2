-- PARTE 3 de 3 - SCHEMA REAL (somente leitura). Cole TUDO no SQL Editor do Supabase e clique em Run.
-- Devolve UMA celula (coluna export_json) com um JSON: colunas, constraints, indices e views de public.
select jsonb_build_object(
  'part', 'schema',
  'generated_at', now(),

  -- todas as colunas das tabelas de public (o repositorio nao reproduz isso)
  'columns', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select c.table_name as "table",
             c.ordinal_position as pos,
             c.column_name as "column",
             c.data_type,
             c.udt_name,
             c.is_nullable,
             c.column_default,
             c.character_maximum_length as max_len,
             c.numeric_precision as num_precision,
             c.numeric_scale as num_scale,
             -- coluna GERADA (GENERATED ALWAYS AS ... STORED) e de IDENTIDADE: sem isto o baseline as cria como colunas comuns
             c.is_generated,
             c.generation_expression,
             c.is_identity,
             c.identity_generation
      from information_schema.columns c
      join information_schema.tables tb
        on tb.table_schema = c.table_schema and tb.table_name = c.table_name and tb.table_type = 'BASE TABLE'
      where c.table_schema = 'public'
  ) t),

  -- PKs, FKs, UNIQUEs e CHECKs com os nomes reais (o front usa os nomes das FKs: fk_lancamentos_categoria etc.)
  'constraints', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select conrelid::regclass::text as "table",
             conname as name,
             case contype when 'p' then 'PK' when 'f' then 'FK' when 'u' then 'UNIQUE' when 'c' then 'CHECK' when 'x' then 'EXCLUDE' end as type,
             pg_get_constraintdef(oid) as definition,
             (pg_get_constraintdef(oid) like '%auth.users%') as references_auth_users
      from pg_constraint
      where connamespace = 'public'::regnamespace
        and conrelid <> 0
  ) t),

  -- indices (inclui os unicos parciais)
  'indexes', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select tablename as "table", indexname as name, indexdef as definition
      from pg_indexes
      where schemaname = 'public'
  ) t),

  -- views e views materializadas
  'views', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select 'view' as kind, viewname as name, definition from pg_views where schemaname = 'public'
      union all
      select 'matview', matviewname, definition from pg_matviews where schemaname = 'public'
  ) t),

  -- buckets de storage e as policies do storage (quem pode ler/gravar arquivos)
  'storage_policies', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from (
      select policyname as policy, cmd, array_to_string(roles, ',') as roles, qual as using_expr, with_check as with_check_expr
      from pg_policies
      where schemaname = 'storage' and tablename = 'objects'
  ) t)
)::text as export_json;
