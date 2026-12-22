-- =============================================================================
-- 00_bootstrap.sql - camada de compatibilidade com o contrato do Supabase.
--
-- Roda UMA vez, como superusuario, na criacao do banco (docker-entrypoint-initdb.d).
-- NAO faz parte do schema do Tramo: e a base minima para que o schema, os triggers e as
-- funcoes exportados do Supabase funcionem SEM nenhuma alteracao no Postgres novo.
--
-- O que o schema do Tramo exige do "mundo Supabase" (levantado no export, sem suposicoes):
--   * auth.uid()   : usado em 214 policies, defaults de coluna (created_by) e dezenas de funcoes
--   * auth.role()  : usado em 1 policy
--   * auth.users   : 35 FKs apontam para ela; 4 funcoes a leem; o trigger de cadastro
--                    (handle_new_user -> cria escritorio + perfil) mora nela
--   * papeis anon/authenticated : 5 funcoes mudam de comportamento por current_user
--     (ex.: a coluna "Geral" so e protegida contra DELETE quando a chamada vem de authenticated)
--   * extensoes moddatetime, uuid-ossp e pgcrypto, no schema "extensions"
--
-- Como a API Delphi usa isto, a cada requisicao (dentro da transacao):
--     SET LOCAL ROLE authenticated;
--     SELECT set_config('request.jwt.claim.sub',  '<uuid do usuario do token>', true),
--            set_config('request.jwt.claim.role', 'authenticated', true);
-- Com isso auth.uid() devolve o usuario do token e os triggers/funcoes se comportam como hoje.
-- Ver backend/db/README.md.
-- =============================================================================

-- 1) Papeis do contrato (sem login: ninguem conecta como eles; a API faz SET ROLE).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN NOINHERIT;
  END IF;
END
$$;

-- 2) Schemas e extensoes (no schema "extensions", como no Supabase).
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE EXTENSION IF NOT EXISTS pgcrypto      WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp"   WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS moddatetime   WITH SCHEMA extensions;

GRANT USAGE ON SCHEMA public, extensions, auth TO anon, authenticated;

-- 3) Configuracao do banco: mesmo search_path do Supabase e fuso UTC fixo
--    (o FireDAC desloca timestamptz pelo fuso do sistema; ver backend/spike-api/README.md).
DO $$
BEGIN
  EXECUTE format('ALTER DATABASE %I SET search_path = "$user", public, extensions', current_database());
  EXECUTE format('ALTER DATABASE %I SET timezone = ''UTC''', current_database());
END
$$;

-- 4) Funcoes de identidade, identicas as do GoTrue: leem os claims da transacao corrente.
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE AS
$$
  SELECT coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

CREATE OR REPLACE FUNCTION auth.role() RETURNS text
LANGUAGE sql STABLE AS
$$
  SELECT coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
  )::text
$$;

GRANT EXECUTE ON FUNCTION auth.uid(), auth.role() TO anon, authenticated;

-- 5) auth.users: o cadastro de identidades. No Supabase e o GoTrue quem a mantem; aqui a API
--    Delphi passa a ser dona dela (INSERT no cadastro dispara handle_new_user, que cria o
--    escritorio e o perfil owner). So as colunas que o schema do Tramo realmente usa.
--    encrypted_password guarda o hash bcrypt ($2a$) e migra sem reset de senha.
--    Nenhum privilegio para anon/authenticated: as funcoes SECURITY DEFINER leem como dono.
CREATE TABLE IF NOT EXISTS auth.users (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email               text,
  encrypted_password  text,
  email_confirmed_at  timestamptz,
  raw_app_meta_data   jsonb NOT NULL DEFAULT '{}'::jsonb,
  raw_user_meta_data  jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  last_sign_in_at     timestamptz,
  banned_until        timestamptz,
  deleted_at          timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_key
  ON auth.users (lower(email)) WHERE deleted_at IS NULL;
