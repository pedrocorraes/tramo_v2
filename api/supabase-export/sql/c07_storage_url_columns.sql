-- Colunas de public que guardam URL/caminho de arquivo e quantas linhas apontam para o
-- storage do Supabase (/storage/v1/...). Essas linhas precisam ser reescritas na migracao.
-- Detecta por nome da coluna, entao pega colunas que o codigo ainda nao documenta.
select coalesce(
         string_agg(
           format('select %L::text as "column", count(*) filter (where %I is not null)::bigint as not_null, count(*) filter (where %I::text like %L)::bigint as supabase_storage_urls from %I.%I',
                  c.table_name || '.' || c.column_name, c.column_name, c.column_name, '%/storage/v1/%', c.table_schema, c.table_name),
           E'\nunion all\n' order by c.table_name, c.column_name),
         'select ''(nenhuma)''::text as "column", 0::bigint as not_null, 0::bigint as supabase_storage_urls')
       || E'\norder by 1'
from information_schema.columns c
join information_schema.tables t
  on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
where c.table_schema = 'public'
  and c.column_name ~* '(url|path|logo|avatar|image|file)'
  and c.data_type in ('text', 'character varying', 'ARRAY')
\gexec
