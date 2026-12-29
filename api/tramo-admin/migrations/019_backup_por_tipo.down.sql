-- desfaz a 019 (os destinos cadastrados se perdem: a 018 so tinha um)
ALTER TABLE backup_settings
  ADD COLUMN destination text NOT NULL DEFAULT 'none' CHECK (destination IN ('none', 'sftp', 'ftps', 'b2')),
  ADD COLUMN host text NOT NULL DEFAULT '',
  ADD COLUMN port integer NOT NULL DEFAULT 0,
  ADD COLUMN username text NOT NULL DEFAULT '',
  ADD COLUMN folder text NOT NULL DEFAULT '',
  ADD COLUMN bucket text NOT NULL DEFAULT '',
  ADD COLUMN key_id text NOT NULL DEFAULT '',
  ADD COLUMN secret_enc bytea,
  ADD COLUMN keep_local_days integer NOT NULL DEFAULT 14 CHECK (keep_local_days BETWEEN 1 AND 365),
  ADD COLUMN keep_remote_days integer NOT NULL DEFAULT 30 CHECK (keep_remote_days BETWEEN 1 AND 3650);
DROP INDEX backup_runs_item_idx;
ALTER TABLE backup_runs DROP COLUMN item;
DROP TABLE backup_items;
DROP TABLE backup_destinations;
