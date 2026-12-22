-- Indices de public (inclui os unicos parciais, como o de lancamentos por orcamento_origem_id).
select tablename as "table", indexname as name, indexdef as definition
from pg_indexes
where schemaname = 'public'
order by 1, 2;
