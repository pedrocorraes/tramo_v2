-- Desfaz a 030. Apaga o registro das visitas a tela da assinatura.
DROP FUNCTION usage_checkout(uuid, boolean, boolean, text);
ALTER TABLE usage_settings DROP COLUMN glance_seconds;
DROP TABLE office_checkout_views;
