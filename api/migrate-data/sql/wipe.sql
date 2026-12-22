-- Esvazia o DESTINO (so com --wipe): todas as tabelas de public (menos a de controle das migrations) e de auth.
-- Um TRUNCATE so, com todas juntas, porque o Postgres recusa truncar uma tabela referenciada por FK de outra que ficaria de fora.
DO $$
DECLARE l text;
BEGIN
  SELECT string_agg(format('%I.%I', schemaname, tablename), ', ') INTO l
  FROM pg_tables
  WHERE (schemaname = 'public' AND tablename <> '_schema_migrations') OR schemaname = 'auth';
  EXECUTE 'TRUNCATE ' || l;
END
$$;
