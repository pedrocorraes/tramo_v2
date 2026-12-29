-- desfaz a 018
DELETE FROM email_templates WHERE kind = 'backup_failed';
DROP TABLE IF EXISTS backup_runs;
DROP TABLE IF EXISTS backup_settings;
