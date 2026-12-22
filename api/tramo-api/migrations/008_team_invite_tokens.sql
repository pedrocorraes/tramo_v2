-- 008_team_invite_tokens: link do convite de equipe (o botao "Aceitar convite" do e-mail).
--
-- O convite e um perfil pendente (profiles sem login em auth.users). O link leva um token de uso unico ligado a esse
-- perfil: quem abre o link prova a caixa de e-mail do convite, entao aceitar cria a conta ja confirmada e entra.
-- Como em auth.one_time_tokens: so o HASH (SHA-256) fica gravado; o token vai por e-mail e nunca e gravado.
-- ON UPDATE CASCADE: ao aceitar, o gatilho handle_new_user troca profiles.id pelo id da conta nova.
-- ON DELETE CASCADE: excluir o convite pendente apaga o link.
CREATE TABLE auth.invite_tokens (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id  uuid        NOT NULL REFERENCES public.profiles (id) ON UPDATE CASCADE ON DELETE CASCADE,
  token_hash  text        NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz
);

CREATE UNIQUE INDEX invite_tokens_token_hash_key ON auth.invite_tokens (token_hash);
CREATE INDEX invite_tokens_profile_idx ON auth.invite_tokens (profile_id, created_at DESC);

REVOKE ALL ON TABLE auth.invite_tokens FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE auth.invite_tokens TO tramo_app;

COMMENT ON TABLE auth.invite_tokens IS 'Link do convite de equipe (uso unico, com validade). Guarda so o hash SHA-256; o token vai por e-mail.';
