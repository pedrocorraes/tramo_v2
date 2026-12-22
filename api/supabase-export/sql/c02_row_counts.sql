-- Contagem exata de linhas e tamanho de cada tabela de public, auth e storage.
-- (query_to_xml permite contar tabelas dinamicamente sem criar funcoes no banco.)
select n.nspname as schema,
       c.relname as "table",
       (xpath('/row/n/text()',
              query_to_xml(format('select count(*) as n from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text::bigint as row_count,
       pg_size_pretty(pg_total_relation_size(c.oid)) as total_size
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p')
  and n.nspname in ('public', 'auth', 'storage')
  and has_table_privilege(c.oid, 'SELECT')
order by 1, 2;
