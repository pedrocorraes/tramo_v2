-- tramo-admin 037: pedidos do painel ao servidor: testar a conexao com um destino de backup e copiar um tipo de dado agora
-- (pedido do Ralph, 01/01/2027). O painel nao acessa o Docker: ele registra o pedido aqui e o pedidos.sh, no servidor, o
-- atende e devolve o resultado. A regra fica em AdminBackupRequestU.

CREATE TABLE backup_requests (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind         text NOT NULL CHECK (kind IN ('test', 'run')),
  -- kind = run
  item         text NOT NULL DEFAULT '' CHECK (item IN ('', 'database', 'files', 'redis')),
  -- kind = test: o destino como esta na tela, ainda sem gravar
  type         text NOT NULL DEFAULT '',
  host         text NOT NULL DEFAULT '',
  port         integer NOT NULL DEFAULT 0,
  username     text NOT NULL DEFAULT '',
  folder       text NOT NULL DEFAULT '',
  bucket       text NOT NULL DEFAULT '',
  key_id       text NOT NULL DEFAULT '',
  -- apagado assim que o teste termina
  secret_enc   bytea,
  -- HMAC dos campos acima e da senha: na hora de gravar, prova que o destino e o mesmo que passou no teste
  fingerprint  text NOT NULL DEFAULT '',
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'ok', 'failed')),
  message      text NOT NULL DEFAULT '',
  requested_by text NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  started_at   timestamptz,
  finished_at  timestamptz,
  CHECK ((kind = 'run') = (item <> ''))
);

-- dois cliques, ou duas pessoas, nao copiam o mesmo tipo ao mesmo tempo
CREATE UNIQUE INDEX backup_requests_run_key ON backup_requests (item) WHERE kind = 'run' AND status IN ('pending', 'running');
CREATE INDEX backup_requests_open_idx ON backup_requests (id) WHERE status IN ('pending', 'running');
