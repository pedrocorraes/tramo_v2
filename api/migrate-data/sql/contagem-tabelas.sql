-- Numero de registros por tabela (public e auth.users). So le.
-- Roda igual no SQL Editor do Supabase e no Postgres do servidor, para comparar os dois lados.
SELECT n.nspname || '.' || c.relname AS tabela,
       (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text::bigint AS registros
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind = 'r'
  AND (n.nspname = 'public' OR (n.nspname = 'auth' AND c.relname = 'users'))
ORDER BY 1;
