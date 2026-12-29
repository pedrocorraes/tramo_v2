-- tramo-admin 020: onde ficam os arquivos dos clientes (disco do servidor ou armazenamento externo compativel com S3) e as
-- transferencias entre os dois. Quem faz o trabalho e a tramo-api, que pergunta por uma rota assinada e interna.

CREATE TABLE file_storage (
  id              integer PRIMARY KEY CHECK (id = 1),
  mode            text NOT NULL DEFAULT 'disk' CHECK (mode IN ('disk', 'external')),
  provider        text NOT NULL DEFAULT 'r2' CHECK (provider IN ('r2', 'b2', 's3')),
  endpoint        text NOT NULL DEFAULT '',
  region          text NOT NULL DEFAULT '',
  bucket          text NOT NULL DEFAULT '',
  prefix          text NOT NULL DEFAULT '',
  key_id          text NOT NULL DEFAULT '',
  secret_enc      bytea,
  -- ha arquivos que so existem no externo (ate uma volta para o disco terminar sem falha)
  needs_return    boolean NOT NULL DEFAULT false,
  -- o externo tem arquivos: ler e apagar la tambem (ate apagar a copia de la)
  has_copy        boolean NOT NULL DEFAULT false,
  check_seq       bigint NOT NULL DEFAULT 0,
  check_done_seq  bigint NOT NULL DEFAULT 0,
  check_ok        boolean NOT NULL DEFAULT false,
  check_message   text NOT NULL DEFAULT '',
  check_at        timestamptz,
  usage_disk      jsonb,
  usage_external  jsonb,
  usage_at        timestamptz,
  api_seen_at     timestamptz,
  updated_at      timestamptz,
  updated_by      text
);

INSERT INTO file_storage (id) VALUES (1);

CREATE TABLE file_transfers (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  direction     text NOT NULL CHECK (direction IN ('to_external', 'to_disk', 'delete_disk', 'delete_external')),
  status        text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'running', 'done', 'failed', 'canceled')),
  total_files   bigint NOT NULL DEFAULT 0,
  total_bytes   bigint NOT NULL DEFAULT 0,
  done_files    bigint NOT NULL DEFAULT 0,
  done_bytes    bigint NOT NULL DEFAULT 0,
  failed_files  bigint NOT NULL DEFAULT 0,
  error         text NOT NULL DEFAULT '',
  requested_by  text,
  requested_at  timestamptz NOT NULL DEFAULT now(),
  started_at    timestamptz,
  finished_at   timestamptz
);

-- uma transferencia de cada vez
CREATE UNIQUE INDEX file_transfers_active_key ON file_transfers ((true)) WHERE status IN ('requested', 'running');
