-- Quantas linhas existem no DESTINO (public sem a tabela de controle, mais auth). A carga so roda se for 0 (ou com --wipe).
SELECT coalesce(sum((xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', schemaname, tablename), false, true, '')))[1]::text::bigint), 0)
FROM pg_tables
WHERE (schemaname = 'public' AND tablename <> '_schema_migrations') OR schemaname = 'auth';
