-- 007_app_role: a API deixa de conectar como superusuario (SEGURANCA.md S1) e anon/authenticated perdem os
-- privilegios que nao usam (S2).
--
-- tramo_app e o papel de conexao da API em tempo de execucao. O superusuario (POSTGRES_USER) fica so para aplicar
-- migrations no start; depois a API reabre o pool como tramo_app (TramoGlobalsU, chave database.app_password). A
-- senha NAO mora aqui: a API a define no start (ALTER ROLE ... PASSWORD), lida do ambiente.
--
-- (A 013 tirou o BYPASSRLS: ver 013_app_role_sem_bypassrls.sql.) Por que BYPASSRLS ate a 013: RunAsAdmin (cadastro, tokens, convites) e as poucas leituras fora de transacao rodam sem
-- SET ROLE e sempre contaram com o dono das tabelas, que ignora a RLS. O que muda e que o papel NAO e superusuario:
-- sem COPY ... PROGRAM, sem ler arquivo do servidor, sem DDL, sem criar papel, sem mexer no catalogo.
-- Por que membro de anon/authenticated: e o que permite o SET LOCAL ROLE authenticated de cada requisicao.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tramo_app') THEN
    CREATE ROLE tramo_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION BYPASSRLS INHERIT;
  END IF;
END
$$;

GRANT anon, authenticated TO tramo_app;
GRANT USAGE ON SCHEMA public, auth, extensions TO tramo_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO tramo_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA auth TO tramo_app;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO tramo_app;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA auth TO tramo_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO tramo_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO tramo_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA extensions TO tramo_app;

-- A tabela de controle do Migrate continua so do superusuario (ver 003).
REVOKE ALL ON TABLE public._schema_migrations FROM tramo_app;

-- Tabelas e funcoes criadas por migrations futuras (sempre aplicadas pelo superusuario) ja nascem acessiveis.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO tramo_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA auth GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO tramo_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO tramo_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO tramo_app;

-- S2: o "GRANT ALL" do baseline (padrao do Supabase) inclui TRUNCATE (ignora a RLS), REFERENCES, TRIGGER e
-- MAINTAIN. Nenhuma tela nem a API usam isso como usuario; SELECT/INSERT/UPDATE/DELETE continuam como estavam.
REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
