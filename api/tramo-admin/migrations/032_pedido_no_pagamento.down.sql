DELETE FROM integration_values WHERE provider = 'bling' AND key = 'order_on_payment';
DELETE FROM integration_fields WHERE provider = 'bling' AND key = 'order_on_payment';
DROP TABLE bling_payment_orders;
ALTER TABLE tax_invoices DROP COLUMN awaiting_command;
