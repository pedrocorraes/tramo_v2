-- tramo-admin 005: o SKU do plano (ou pacote) no Bling, para a emissao da nota fiscal.
-- E o "codigo" do produto/servico cadastrado la. Fica no plano (nao na versao): nao tem a ver com preco nem com o
-- que o plano inclui, e quem corrige um SKU errado nao deve precisar publicar uma versao nova. Opcional por ora:
-- ainda nao ha emissao de nota de verdade (Etapa 6); quando houver, plano sem SKU nao emite.
-- Um SKU e de um item so (sem diferenca entre maiuscula e minuscula), como no Bling.

ALTER TABLE plans ADD COLUMN bling_sku text;
ALTER TABLE plans ADD CONSTRAINT plans_bling_sku_chk
  CHECK (bling_sku IS NULL OR (length(bling_sku) BETWEEN 1 AND 60 AND bling_sku = btrim(bling_sku)
                               AND bling_sku ~ '^[A-Za-z0-9][A-Za-z0-9._/ -]*$'));
CREATE UNIQUE INDEX plans_bling_sku_key ON plans (lower(bling_sku)) WHERE bling_sku IS NOT NULL;
