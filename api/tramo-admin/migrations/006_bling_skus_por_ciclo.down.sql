-- Desfaz a 006: volta ao SKU unico por plano (fica o do ciclo mensal; o do anual se perde) e tira o valor do parcelamento.
ALTER TABLE sim_payments DROP COLUMN IF EXISTS financing_cents;

-- a funcao da 003 (sem financing_cents), antes de a coluna sair
CREATE OR REPLACE FUNCTION invoices_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.public_id <> OLD.public_id OR NEW.subscription_id <> OLD.subscription_id OR NEW.customer_id <> OLD.customer_id
     OR NEW.kind <> OLD.kind THEN
    RAISE EXCEPTION 'A identidade da fatura nao muda' USING ERRCODE = 'P0001', HINT = 'fatura_paga_imutavel';
  END IF;
  IF OLD.paid_at IS NOT NULL THEN
    IF NEW.principal_cents <> OLD.principal_cents OR NEW.paid_cents IS DISTINCT FROM OLD.paid_cents
       OR NEW.paid_at IS DISTINCT FROM OLD.paid_at OR NEW.mp_payment_id IS DISTINCT FROM OLD.mp_payment_id
       OR NEW.fee_cents <> OLD.fee_cents OR NEW.interest_cents <> OLD.interest_cents
       OR NEW.plan_version_id <> OLD.plan_version_id THEN
      RAISE EXCEPTION 'Uma fatura paga nao muda' USING ERRCODE = 'P0001', HINT = 'fatura_paga_imutavel';
    END IF;
    IF NEW.status NOT IN ('paid', 'refunded', 'partially_refunded', 'chargeback') THEN
      RAISE EXCEPTION 'Uma fatura paga so pode ser estornada' USING ERRCODE = 'P0001', HINT = 'fatura_paga_imutavel';
    END IF;
  END IF;
  RETURN NEW;
END
$$;
ALTER TABLE invoices DROP COLUMN IF EXISTS financing_cents;

ALTER TABLE plans ADD COLUMN bling_sku text;
UPDATE plans p SET bling_sku = s.sku FROM plan_bling_skus s WHERE s.plan_id = p.id AND s.cycle = 'monthly';
ALTER TABLE plans ADD CONSTRAINT plans_bling_sku_chk
  CHECK (bling_sku IS NULL OR (length(bling_sku) BETWEEN 1 AND 60 AND bling_sku = btrim(bling_sku)
                               AND bling_sku ~ '^[A-Za-z0-9][A-Za-z0-9._/ -]*$'));
CREATE UNIQUE INDEX plans_bling_sku_key ON plans (lower(bling_sku)) WHERE bling_sku IS NOT NULL;

DROP TABLE IF EXISTS plan_bling_skus;
