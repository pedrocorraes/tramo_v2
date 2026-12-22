-- 007: a conexao da tramo-admin com o Bling (OAuth), so para LER o cadastro (consulta de SKU). Nao emite nada.
-- O token do Bling fica CIFRADO (pgcrypto, a chave vem do ambiente e nunca entra no banco). Um registro por provedor.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE provider_tokens (
  provider           text PRIMARY KEY,
  access_enc         bytea NOT NULL,
  refresh_enc        bytea NOT NULL,
  expires_at         timestamptz NOT NULL,
  refresh_expires_at timestamptz NOT NULL,
  scope              text NOT NULL DEFAULT '',
  connected_by       text NOT NULL DEFAULT '',
  connected_at       timestamptz NOT NULL DEFAULT now(),
  refreshed_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT provider_tokens_provider_chk CHECK (provider IN ('bling'))
);

-- O "state" do OAuth: nasce quando o administrador pede para conectar, vale 15 minutos e so serve uma vez.
CREATE TABLE provider_oauth_states (
  state      text PRIMARY KEY,
  provider   text NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT provider_oauth_states_provider_chk CHECK (provider IN ('bling'))
);
