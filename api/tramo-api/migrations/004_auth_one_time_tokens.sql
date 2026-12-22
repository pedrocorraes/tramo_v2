-- 004_auth_one_time_tokens: tokens de uso unico para confirmar e-mail e recuperar senha.
--
-- Guarda so o HASH (SHA-256) do token: quem ler a tabela nao consegue montar um link. O token em si nasce no
-- Postgres (pgcrypto), vai por e-mail e nunca e gravado. Mesmo nome da tabela do GoTrue (auth.one_time_tokens).
-- O schema auth e da API: anon e authenticated nao tem nenhum privilegio aqui.
CREATE TABLE auth.one_time_tokens (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid        NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  kind        text        NOT NULL CHECK (kind IN ('confirmation', 'recovery')),
  token_hash  text        NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz
);

CREATE UNIQUE INDEX one_time_tokens_token_hash_key ON auth.one_time_tokens (token_hash);
CREATE INDEX one_time_tokens_user_kind_idx ON auth.one_time_tokens (user_id, kind, created_at DESC);

REVOKE ALL ON TABLE auth.one_time_tokens FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE auth.one_time_tokens IS 'Tokens de uso unico (confirmation, recovery). Guarda so o hash SHA-256; o token vai por e-mail.';
