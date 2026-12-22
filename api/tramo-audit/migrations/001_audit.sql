-- Painel de auditoria do Tramo (SQLite, /data/audit.db). Horarios em ms UTC desde 1970.
-- Os dados vem do log JSON da API (volume tramo_api_logs) e sao descartaveis: o arquivo fica fora do backup.
-- BIGINT (e nao INTEGER) em todo numero que o Delphi le: o FireDAC le a coluna SQLite declarada INTEGER como inteiro de
-- 32 bits e corta os ms de 1970 (medido: 1796584446963 voltava 1331317124). O id AUTOINCREMENT tem que ser INTEGER.

-- Onde a leitura do log parou: identidade do arquivo (sha1 dos primeiros head_len bytes) e a posicao em bytes.
CREATE TABLE ingest_state (
  source TEXT PRIMARY KEY,
  head_hash TEXT NOT NULL,
  head_len BIGINT NOT NULL,
  file_offset BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  last_line_ts BIGINT
);

-- Uma linha por requisicao (a linha de acesso "http" da API).
CREATE TABLE requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id TEXT,
  ts_end BIGINT NOT NULL,
  ts_start BIGINT NOT NULL,
  level TEXT NOT NULL,
  method TEXT,
  path TEXT,
  route TEXT,
  status BIGINT,
  code TEXT,
  error_message TEXT,
  duration_ms BIGINT,
  gate_wait_ms BIGINT,
  db_ms BIGINT,
  db_acquire_ms BIGINT,
  redis_ms BIGINT,
  redis_lock_wait_ms BIGINT,
  user_id TEXT,
  ip TEXT,
  ua TEXT
);
CREATE INDEX ix_requests_request_id ON requests (request_id);
CREATE INDEX ix_requests_ts ON requests (ts_end);
CREATE INDEX ix_requests_status_ts ON requests (status, ts_end);
CREATE INDEX ix_requests_route_ts ON requests (route, ts_end);
CREATE INDEX ix_requests_user_ts ON requests (user_id, ts_end);
CREATE INDEX ix_requests_slow ON requests (duration_ms) WHERE duration_ms >= 1000;

-- As demais linhas do log (erro com diagnostico do banco, Redis, portao, pedido em andamento, avisos do DMVC...).
-- raw = a linha JSON original (cortada em 16 KB).
CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts BIGINT NOT NULL,
  level TEXT NOT NULL,
  kind TEXT NOT NULL,
  message TEXT,
  request_id TEXT,
  user_id TEXT,
  route TEXT,
  fingerprint TEXT,
  raw TEXT
);
CREATE INDEX ix_events_request_id ON events (request_id);
CREATE INDEX ix_events_ts ON events (ts);
CREATE INDEX ix_events_level_ts ON events (level, ts);
CREATE INDEX ix_events_kind_ts ON events (kind, ts);
CREATE INDEX ix_events_fingerprint_ts ON events (fingerprint, ts);

-- Erros agrupados pela "impressao digital": rota | status | sqlstate | classe | mensagem normalizada.
CREATE TABLE error_groups (
  fingerprint TEXT PRIMARY KEY,
  route TEXT,
  status BIGINT,
  sqlstate TEXT,
  error_class TEXT,
  message_norm TEXT,
  first_seen BIGINT NOT NULL,
  last_seen BIGINT NOT NULL,
  count BIGINT NOT NULL,
  last_request_id TEXT
);
CREATE INDEX ix_error_groups_last_seen ON error_groups (last_seen);

-- Sessoes do painel: so o sha256 do token fica gravado.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  last_seen BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  ip TEXT
);

-- Quem entrou no painel e o que abriu.
CREATE TABLE access_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts BIGINT NOT NULL,
  username TEXT,
  action TEXT NOT NULL,
  ip TEXT,
  detail TEXT
);
CREATE INDEX ix_access_audit_ts ON access_audit (ts);
