-- tramo-admin 028: confirmacao em duas etapas na entrada do painel (codigo do aplicativo autenticador, RFC 6238).
-- Cada pessoa liga a sua. O segredo fica cifrado (pgp_sym_encrypt, a mesma chave das integracoes) e os codigos de
-- reserva ficam so em hash com chave. Entrar passa a ter dois passos: a senha certa devolve um bilhete de 5 minutos,
-- e so o codigo troca o bilhete pela sessao. two_factor_required exige de todos: quem ainda nao ligou so ve a tela de
-- ligar. Comeca desligado: publicar esta versao nao muda a entrada de ninguem.

ALTER TABLE admin_users ADD COLUMN totp_secret_enc bytea;
ALTER TABLE admin_users ADD COLUMN totp_enabled_at timestamptz;
-- segredo gerado e ainda nao confirmado com um codigo (vale 15 minutos)
ALTER TABLE admin_users ADD COLUMN totp_pending_enc bytea;
ALTER TABLE admin_users ADD COLUMN totp_pending_at timestamptz;
-- ultimo intervalo de 30 s aceito: o mesmo codigo nao entra duas vezes
ALTER TABLE admin_users ADD COLUMN totp_last_step bigint NOT NULL DEFAULT 0;
ALTER TABLE admin_users ADD CONSTRAINT admin_users_totp_chk CHECK (totp_enabled_at IS NULL OR totp_secret_enc IS NOT NULL);

CREATE TABLE admin_recovery_codes (
  user_id    bigint NOT NULL REFERENCES admin_users (id) ON DELETE CASCADE,
  code_hash  text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  used_at    timestamptz,
  PRIMARY KEY (user_id, code_hash)
);

-- senha certa, falta o codigo. So o hash SHA-256 do bilhete fica no banco.
CREATE TABLE admin_login_tickets (
  token_hash text PRIMARY KEY,
  user_id    bigint NOT NULL REFERENCES admin_users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  ip         text NOT NULL DEFAULT ''
);
CREATE INDEX admin_login_tickets_user_idx ON admin_login_tickets (user_id);

CREATE TABLE admin_security (
  id                  smallint PRIMARY KEY DEFAULT 1,
  two_factor_required boolean NOT NULL DEFAULT false,
  updated_at          timestamptz,
  updated_by          text NOT NULL DEFAULT '',
  CONSTRAINT admin_security_id_chk CHECK (id = 1)
);
INSERT INTO admin_security (id) VALUES (1);
