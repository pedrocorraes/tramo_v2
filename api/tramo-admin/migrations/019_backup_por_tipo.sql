-- tramo-admin 019: cada tipo de dado (banco, arquivos, Redis) com a sua regra de backup, e destinos cadastrados a parte,
-- reaproveitados entre os tipos. O destino unico da 018, se havia, vira o primeiro destino cadastrado.

CREATE TABLE backup_destinations (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text NOT NULL,
  type        text NOT NULL CHECK (type IN ('sftp', 'ftps', 'b2')),
  host        text NOT NULL DEFAULT '',
  port        integer NOT NULL DEFAULT 0,
  username    text NOT NULL DEFAULT '',
  folder      text NOT NULL DEFAULT '',
  bucket      text NOT NULL DEFAULT '',
  key_id      text NOT NULL DEFAULT '',
  secret_enc  bytea NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  text
);

CREATE UNIQUE INDEX backup_destinations_name_key ON backup_destinations (lower(name));

CREATE TABLE backup_items (
  item             text PRIMARY KEY CHECK (item IN ('database', 'files', 'redis')),
  enabled          boolean NOT NULL DEFAULT true,
  destination_id   bigint REFERENCES backup_destinations (id) ON DELETE RESTRICT,
  frequency        text NOT NULL DEFAULT 'daily' CHECK (frequency IN ('daily', 'weekly', 'monthly')),
  keep_local_days  integer NOT NULL DEFAULT 14 CHECK (keep_local_days BETWEEN 1 AND 365),
  keep_remote_days integer NOT NULL DEFAULT 30 CHECK (keep_remote_days BETWEEN 1 AND 3650)
);

INSERT INTO backup_destinations (name, type, host, port, username, folder, bucket, key_id, secret_enc, updated_by)
SELECT CASE destination WHEN 'b2' THEN 'Backblaze B2' ELSE 'Hospedagem' END, destination, host, port, username, folder,
  bucket, key_id, secret_enc, updated_by
FROM backup_settings WHERE destination <> 'none' AND secret_enc IS NOT NULL;

INSERT INTO backup_items (item, destination_id, keep_local_days, keep_remote_days)
SELECT t.item, (SELECT min(id) FROM backup_destinations), s.keep_local_days, s.keep_remote_days
FROM backup_settings s CROSS JOIN (VALUES ('database'), ('files'), ('redis')) AS t (item)
WHERE s.id = 1;

ALTER TABLE backup_runs ADD COLUMN item text NOT NULL DEFAULT '';
CREATE INDEX backup_runs_item_idx ON backup_runs (item, started_at DESC);

ALTER TABLE backup_settings DROP COLUMN destination, DROP COLUMN host, DROP COLUMN port, DROP COLUMN username,
  DROP COLUMN folder, DROP COLUMN bucket, DROP COLUMN key_id, DROP COLUMN secret_enc,
  DROP COLUMN keep_local_days, DROP COLUMN keep_remote_days;
