-- tramo-admin 021: pedido de venda de TESTE no Bling (so o pedido: sem nota, sem contas e sem estoque) e a conexao do
-- Bling em producao, que grava o token com o nome 'bling-producao' (a 007 so aceitava 'bling' e a conexao falharia).

ALTER TABLE provider_tokens DROP CONSTRAINT provider_tokens_provider_chk;
ALTER TABLE provider_tokens ADD CONSTRAINT provider_tokens_provider_chk CHECK (provider IN ('bling', 'bling-producao'));
ALTER TABLE provider_oauth_states DROP CONSTRAINT provider_oauth_states_provider_chk;
ALTER TABLE provider_oauth_states ADD CONSTRAINT provider_oauth_states_provider_chk CHECK (provider IN ('bling', 'bling-producao'));

CREATE TABLE bling_test_orders (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  environment  text NOT NULL CHECK (environment IN ('homologacao', 'producao')),
  -- sending: indo agora; created: esta no Bling; failed: o Bling recusou; unknown: sem resposta (conferir no Bling); deleted: apagado la
  status       text NOT NULL CHECK (status IN ('sending', 'created', 'failed', 'unknown', 'deleted')),
  plan_code    text NOT NULL,
  cycle        text NOT NULL CHECK (cycle IN ('monthly', 'annual')),
  sku          text NOT NULL,
  product_name text NOT NULL DEFAULT '',
  amount_cents bigint NOT NULL,
  bling_id     text NOT NULL DEFAULT '',
  number       text NOT NULL DEFAULT '',
  -- null = o Bling nao respondeu a conferencia; false = conferido, sem nota
  has_invoice  boolean,
  error        text NOT NULL DEFAULT '',
  created_by   text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  deleted_by   text,
  deleted_at   timestamptz
);

-- um pedido de teste por vez em cada ambiente (e trava contra dois cliques)
CREATE UNIQUE INDEX bling_test_orders_open_idx ON bling_test_orders (environment) WHERE status IN ('sending', 'created');
