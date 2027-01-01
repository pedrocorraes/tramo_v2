-- tramo-admin 035: fora da producao, o limite do disco pode ser baixo (de 1%), para provocar o alerta num teste. Na producao a API
-- continua exigindo de 50 a 95 (AdminMonitorU.SaveMonitorSettings).
ALTER TABLE monitor_settings DROP CONSTRAINT monitor_settings_disk_percent_check;
ALTER TABLE monitor_settings ADD CONSTRAINT monitor_settings_disk_percent_check CHECK (disk_percent BETWEEN 1 AND 95);
