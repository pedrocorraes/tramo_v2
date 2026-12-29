-- Desfaz a 024.
DELETE FROM integration_values WHERE provider = 'nfse' AND key = 'manual_send';
DELETE FROM integration_fields WHERE provider = 'nfse' AND key = 'manual_send';
ALTER TABLE tax_invoices DROP COLUMN IF EXISTS sending_at;
ALTER TABLE tax_invoices DROP COLUMN IF EXISTS checked_at;
ALTER TABLE tax_invoices DROP COLUMN IF EXISTS city_sent_at;
DROP TABLE IF EXISTS catalog_receive_codes;
