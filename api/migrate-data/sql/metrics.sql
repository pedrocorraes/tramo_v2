-- Metricas de conferencia da migracao. Roda IDENTICA na origem (Supabase) e no destino (Postgres novo) e devolve UM json.
-- So le: nao cria nada (a origem e somente leitura). Variavel de entrada (psql -v): excluded = lista SQL das tabelas que NAO migram,
-- ex.: -v excluded="'categorias_projetos','backup_templates_json'".
--
-- O checksum de cada tabela e md5 do md5 de cada linha (ordenado), entao nao depende da ordem fisica nem de chave primaria.
-- Para o texto das linhas sair igual dos dois lados, a sessao fixa fuso, formato de data e de ponto flutuante.
SET default_transaction_read_only = on;
-- ignore: colunas que so o destino tem, por tabela (o "verify" informa), ex.: {"office_licenses":["managed_by"]}
\if :{?ignore}
\else
  \set ignore '{}'
\endif
SET TIME ZONE 'UTC';
SET DateStyle = 'ISO, YMD';
SET IntervalStyle = 'postgres';
SET extra_float_digits = 1;
SET bytea_output = 'hex';

-- mask: colunas que "rewrite-urls" troca de proposito (URL publica do Supabase -> URL da API). Ficam FORA do checksum da tabela e
-- sao conferidas a parte, em url_columns (quantas estao preenchidas e quantas ainda apontam para o Supabase).
WITH t AS (
  SELECT c.relname AS tbl,
         EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'office_id' AND NOT a.attisdropped) AS has_office,
         -- projects.categoria_id: apagada na carga quando categorias_projetos nao migra (ver load.sql); conferida em legacy
         CASE c.relname WHEN 'profiles' THEN ARRAY['avatar_url', 'office_logo_url'] WHEN 'offices' THEN ARRAY['logo_url']
              WHEN 'projects' THEN CASE WHEN 'categorias_projetos' IN (:excluded) THEN ARRAY['categoria_id'] ELSE ARRAY[]::text[] END
              ELSE ARRAY[]::text[] END
         || ARRAY(SELECT jsonb_array_elements_text(coalesce((:'ignore')::jsonb -> c.relname::text, '[]'::jsonb))) AS mask
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r'
    AND c.relname <> '_schema_migrations'
    AND c.relname NOT IN (:excluded)
),
tab AS (
  SELECT tbl,
    (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', tbl), false, true, '')))[1]::text::bigint AS n,
    (xpath('/row/c/text()', query_to_xml(format('select coalesce(md5(string_agg(md5((to_jsonb(x) - %L::text[])::text), '''' order by md5((to_jsonb(x) - %L::text[])::text))), ''-'') as c from public.%I x', mask, mask, tbl), false, true, '')))[1]::text AS h,
    CASE WHEN has_office THEN
      (xpath('/row/j/text()', query_to_xml(format('select coalesce(jsonb_object_agg(k, n), ''{}''::jsonb)::text as j from (select coalesce(office_id::text, ''null'') as k, count(*) as n from public.%I group by 1) s', tbl), false, true, '')))[1]::text::jsonb
    END AS by_office
  FROM t
),
fin AS (
  SELECT coalesce(jsonb_object_agg(k, v), '{}'::jsonb) AS j
  FROM (
    SELECT concat_ws('|', coalesce(office_id::text, 'null'), coalesce(to_char(data_transacao, 'YYYY-MM'), 'sem-data'), tipo, coalesce(pago::text, 'null')) AS k,
           sum(valor)::text AS v
    FROM public.lancamentos
    GROUP BY 1
  ) s
),
urls AS (
  SELECT jsonb_build_object(
    'profiles.avatar_url', (SELECT jsonb_build_object('notnull', count(avatar_url), 'supabase', count(*) FILTER (WHERE avatar_url LIKE '%/storage/v1/object/%')) FROM public.profiles),
    'profiles.office_logo_url', (SELECT jsonb_build_object('notnull', count(office_logo_url), 'supabase', count(*) FILTER (WHERE office_logo_url LIKE '%/storage/v1/object/%')) FROM public.profiles),
    'offices.logo_url', (SELECT jsonb_build_object('notnull', count(logo_url), 'supabase', count(*) FILTER (WHERE logo_url LIKE '%/storage/v1/object/%')) FROM public.offices)
  ) AS j
),
usr AS (
  SELECT jsonb_build_object(
    'rows', count(*),
    'with_hash', count(encrypted_password),
    'confirmed', count(email_confirmed_at),
    'soft_deleted', count(deleted_at),
    'md5', coalesce(md5(string_agg(md5(concat_ws('|', id, lower(email), encrypted_password, email_confirmed_at, created_at, last_sign_in_at, banned_until, deleted_at)), '' ORDER BY id)), '-'),
    'hash_formats', coalesce((SELECT jsonb_object_agg(f, c) FROM (SELECT left(encrypted_password, 7) AS f, count(*) AS c FROM auth.users GROUP BY 1) q), '{}'::jsonb)
  ) AS j
  FROM auth.users
)
SELECT jsonb_build_object(
  'tables', coalesce((SELECT jsonb_object_agg(tbl, jsonb_build_object('rows', n, 'md5', h)) FROM tab), '{}'::jsonb),
  'by_office', coalesce((SELECT jsonb_object_agg(tbl, by_office) FROM tab WHERE by_office IS NOT NULL), '{}'::jsonb),
  'lancamentos_sums', (SELECT j FROM fin),
  'url_columns', (SELECT j FROM urls),
  'columns', (SELECT jsonb_object_agg(table_name, cols) FROM (SELECT table_name, jsonb_agg(column_name ORDER BY column_name) AS cols
                FROM information_schema.columns WHERE table_schema = 'public' GROUP BY table_name) k),
  'legacy', jsonb_build_object('projects.categoria_id', (SELECT count(categoria_id) FROM public.projects)),
  'auth_users', (SELECT j FROM usr)
)::text;
