-- Desfaz a 003 (apaga tudo o que ela criou, na ordem inversa). Apaga tambem clientes, assinaturas e faturas: so para
-- desenvolvimento.
DROP TABLE IF EXISTS sim_tax_notes;
DROP TABLE IF EXISTS sim_payments;
DROP TABLE IF EXISTS scheduler_state;
DROP TABLE IF EXISTS scheduler_runs;
DROP TABLE IF EXISTS scheduled_changes;
DROP TABLE IF EXISTS email_outbox;
DROP TABLE IF EXISTS license_outbox;
DROP TABLE IF EXISTS billing_exceptions;
DROP TABLE IF EXISTS provider_events;
DROP TABLE IF EXISTS tax_invoices;
DROP TABLE IF EXISTS refunds;
DROP TABLE IF EXISTS invoice_checkouts;
DROP TABLE IF EXISTS invoices;
DROP FUNCTION IF EXISTS invoices_guard();
DROP TABLE IF EXISTS contract_acceptances;
DROP FUNCTION IF EXISTS contract_acceptances_append_only();
DROP TABLE IF EXISTS subscription_events;
DROP TABLE IF EXISTS subscription_items;
DROP TABLE IF EXISTS subscriptions;
DROP FUNCTION IF EXISTS subscriptions_guard();
DROP TABLE IF EXISTS management_links;
DROP TABLE IF EXISTS customers;
