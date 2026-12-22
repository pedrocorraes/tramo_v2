-- Desfaz a 005: o SKU do Bling dos planos se perde (cadastre de novo quando voltar).
DROP INDEX IF EXISTS plans_bling_sku_key;
ALTER TABLE plans DROP CONSTRAINT IF EXISTS plans_bling_sku_chk;
ALTER TABLE plans DROP COLUMN IF EXISTS bling_sku;
