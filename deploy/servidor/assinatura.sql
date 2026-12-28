-- Assinatura do conteudo de cada tabela: "tabela|registros|md5". So le.
-- montar-carga.cjs roda no banco onde os dados foram convertidos; carregar-dados.sh roda no servidor. Tem de sair igual.
SET TIME ZONE 'UTC';
SET DateStyle = 'ISO, YMD';
SET IntervalStyle = 'postgres';
SET extra_float_digits = 1;
SET bytea_output = 'hex';
WITH t AS (
  SELECT n.nspname AS s, c.relname AS r
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind = 'r'
    AND ((n.nspname = 'public' AND c.relname NOT IN ('_schema_migrations', 'plan_catalog')) OR (n.nspname = 'auth' AND c.relname = 'users'))
), x AS (
  SELECT s || '.' || r AS tabela,
         query_to_xml(format('select count(*) as n, coalesce(md5(string_agg(md5(to_jsonb(y)::text), '''' order by md5(to_jsonb(y)::text))), ''-'') as h from %I.%I y', s, r), false, true, '') AS v
  FROM t
)
SELECT tabela || '|' || (xpath('/row/n/text()', v))[1]::text || '|' || (xpath('/row/h/text()', v))[1]::text FROM x ORDER BY tabela COLLATE "C";
