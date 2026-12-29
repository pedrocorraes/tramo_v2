-- Desfaz a 025. As cobrancas de valor zero que ja existem ficam (NOT VALID): so as novas sao recusadas.
DELETE FROM email_templates WHERE kind = 'free_period';

ALTER TABLE invoices DROP CONSTRAINT invoices_paid_cents_check;
ALTER TABLE invoices ADD CONSTRAINT invoices_paid_cents_check CHECK (paid_cents IS NULL OR paid_cents > 0) NOT VALID;
ALTER TABLE invoices DROP CONSTRAINT invoices_principal_cents_check;
ALTER TABLE invoices ADD CONSTRAINT invoices_principal_cents_check CHECK (principal_cents > 0) NOT VALID;

ALTER TABLE coupons DROP CONSTRAINT coupons_value_check;
ALTER TABLE coupons ADD CONSTRAINT coupons_value_check CHECK (
  (kind = 'percent' AND percent_bps BETWEEN 1 AND 9900 AND amount_cents IS NULL) OR
  (kind = 'fixed' AND amount_cents > 0 AND percent_bps IS NULL)) NOT VALID;
