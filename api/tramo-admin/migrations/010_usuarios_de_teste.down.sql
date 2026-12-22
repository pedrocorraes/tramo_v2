-- desfaz a 010: tira os campos dos usuarios de teste (e o que foi gravado neles) e as colunas novas.

DELETE FROM integration_fields WHERE provider = 'mercadopago' AND key LIKE 'test_%';

UPDATE integration_fields SET kind = 'text' WHERE kind = 'email';

ALTER TABLE integration_fields DROP CONSTRAINT integration_fields_revealable_check;
ALTER TABLE integration_fields DROP CONSTRAINT integration_fields_kind_check;
ALTER TABLE integration_fields ADD CONSTRAINT integration_fields_kind_check
  CHECK (kind IN ('text', 'url', 'number', 'bool'));

ALTER TABLE integration_fields
  DROP COLUMN revealable,
  DROP COLUMN section,
  DROP COLUMN only_env;
