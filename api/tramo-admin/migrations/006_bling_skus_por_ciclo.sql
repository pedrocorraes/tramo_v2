-- tramo-admin 006: o SKU do Bling passa a ser UM POR CICLO (mensal e anual) e a nota passa a sair pelo valor pago.
--
-- plan_bling_skus: o vinculo de cada plano (ou pacote) com o servico cadastrado no Bling, um por ciclo. O SKU do anual
-- serve a qualquer numero de parcelas. Guarda tambem o que o Bling respondeu na consulta do cadastro (id e nome do
-- servico). Um SKU e de um vinculo so, em qualquer ciclo e em qualquer plano ou pacote (sem diferenca entre maiuscula
-- e minuscula). Quem grava o vinculo consulta o Bling antes: SKU que nao existe la nao entra.
--
-- invoices.financing_cents: o que o cliente pagou a mais pelo parcelamento (juros e taxas do parcelamento do provedor).
-- E diferente de fee_cents e interest_cents, que sao multa e juros de ATRASO. A nota fiscal sai pelo valor PAGO:
-- principal + multa + juros de atraso + financing_cents.
--
-- Texto SQL para o Migrate do Framework: nada de "!~", "&nome" ou chaves dentro de funcao (lint-migrations.cjs).

CREATE TABLE plan_bling_skus (
  plan_id     bigint NOT NULL REFERENCES plans (id) ON DELETE CASCADE,
  cycle       text NOT NULL CHECK (cycle IN ('monthly', 'annual')),
  sku         text NOT NULL,
  -- null = vinculo anterior a consulta ao Bling (veio da coluna plans.bling_sku da 005)
  bling_id    text,
  bling_name  text NOT NULL DEFAULT '',
  verified_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id, cycle),
  CONSTRAINT plan_bling_skus_sku_chk
    CHECK (length(sku) BETWEEN 1 AND 60 AND sku = btrim(sku) AND sku ~ '^[A-Za-z0-9][A-Za-z0-9._/ -]*$')
);
CREATE UNIQUE INDEX plan_bling_skus_sku_key ON plan_bling_skus (lower(sku));

-- O que houver na coluna antiga vira o SKU do ciclo mensal (sem consulta ao Bling: verified_at fica vazio).
INSERT INTO plan_bling_skus (plan_id, cycle, sku)
SELECT id, 'monthly', bling_sku FROM plans WHERE bling_sku IS NOT NULL;

DROP INDEX IF EXISTS plans_bling_sku_key;
ALTER TABLE plans DROP CONSTRAINT IF EXISTS plans_bling_sku_chk;
ALTER TABLE plans DROP COLUMN bling_sku;

ALTER TABLE invoices ADD COLUMN financing_cents bigint NOT NULL DEFAULT 0 CHECK (financing_cents >= 0);

-- A fatura paga tambem trava o valor do parcelamento (a funcao e a mesma da 003, com financing_cents na lista).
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
       OR NEW.financing_cents <> OLD.financing_cents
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

-- Simulacao do Mercado Pago: o que o comprador pagou a mais pelo parcelamento (no de verdade vem do total pago).
ALTER TABLE sim_payments ADD COLUMN financing_cents bigint NOT NULL DEFAULT 0 CHECK (financing_cents >= 0);
