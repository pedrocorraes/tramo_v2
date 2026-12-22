-- Versao, tamanho, encoding e extensoes do banco de origem.
-- Define a major version do Postgres do Docker (igual ou superior a do Supabase).
select item, value
from (
  select 1 as o, 'version' as item, version() as value
  union all select 2, 'server_version_num', current_setting('server_version_num')
  union all select 3, 'database_size', pg_size_pretty(pg_database_size(current_database()))
  union all select 4, 'server_encoding', current_setting('server_encoding')
  union all select 5, 'timezone', current_setting('TimeZone')
  union all select 6, 'lc_collate', (select datcollate from pg_database where datname = current_database())
  union all select 7, 'max_connections', current_setting('max_connections')
  union all select 8, 'extension:' || extname, extversion from pg_extension
) t
order by o, item;
