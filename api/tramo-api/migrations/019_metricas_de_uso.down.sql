-- Desfaz a 019. Apaga o historico de uso e a medida do armazenamento (os arquivos ficam).
DROP FUNCTION app.metrics_export(date);
DROP FUNCTION app.storage_state(uuid, uuid);
DROP FUNCTION app.set_storage_rules(integer, integer);
DROP FUNCTION app.storage_limit_gb(jsonb);
DROP FUNCTION app.replace_storage(jsonb);
DROP FUNCTION app.record_storage(jsonb);
DROP FUNCTION app.storage_owner(text);
DROP FUNCTION app.note_signup_visitors(jsonb);
DROP FUNCTION app.record_usage(jsonb);
DROP FUNCTION app.office_of_person(uuid);
DROP TABLE app.platform_settings;
DROP TABLE app.storage_objects;
DROP TABLE app.signup_visitors;
DROP TABLE app.usage_screens;
DROP TABLE app.usage_daily;
DROP TABLE app.usage_seen;
