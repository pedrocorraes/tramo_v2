-- desfaz a 027
DELETE FROM email_templates WHERE kind = 'monitor_alert';
DROP TABLE IF EXISTS monitor_alerts;
DROP TABLE IF EXISTS monitor_checks;
DROP TABLE IF EXISTS monitor_settings;
