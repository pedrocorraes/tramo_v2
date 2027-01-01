-- Desfaz a 035.
UPDATE monitor_settings SET disk_percent = 50 WHERE disk_percent < 50;
ALTER TABLE monitor_settings DROP CONSTRAINT monitor_settings_disk_percent_check;
ALTER TABLE monitor_settings ADD CONSTRAINT monitor_settings_disk_percent_check CHECK (disk_percent BETWEEN 50 AND 95);
