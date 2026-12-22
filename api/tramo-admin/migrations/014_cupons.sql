-- tramo-admin 014: cupons de desconto da Tramo (cadastrados no painel; o Socio digita o codigo ao contratar).
--
-- Regras (docs/cobranca/REGRAS-DE-NEGOCIO.md, secao Cupons):
--   - desconto percentual (percent_bps, 1 a 9900 = 0,01% a 99%) ou valor fixo (amount_cents);
--   - duracao: once (so a primeira cobranca), repeating (as N primeiras cobrancas, duration_charges) ou forever;
--   - validade (valid_from / valid_until: dias, inclusive, no horario de Brasilia), limite total de usos (max_redemptions), planos e ciclos em que vale;
--   - um uso por escritorio; o uso de uma contratacao que nunca foi paga (substituida ou vencida) e devolvido (released_at);
--   - a cobranca guarda o desconto (invoices.discount_cents) e o cupom; principal_cents ja e o valor com desconto, e nunca
--     fica abaixo de R$ 1,00 (o desconto e limitado para isso);
--   - o codigo e a regra economica (tipo, valor, duracao) nao mudam depois de criados: para mudar, crie outro cupom.

CREATE TABLE coupons (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code text NOT NULL,
  description text NOT NULL DEFAULT '',
  kind text NOT NULL,
  percent_bps integer,
  amount_cents bigint,
  duration text NOT NULL,
  duration_charges integer,
  for_monthly boolean NOT NULL DEFAULT true,
  for_annual boolean NOT NULL DEFAULT true,
  valid_from date,
  valid_until date,
  max_redemptions integer,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text NOT NULL DEFAULT '',
  CONSTRAINT coupons_code_key UNIQUE (code),
  CONSTRAINT coupons_code_check CHECK (code ~ '^[A-Z0-9][A-Z0-9_-]{2,39}$'),
  CONSTRAINT coupons_kind_check CHECK (kind IN ('percent', 'fixed')),
  CONSTRAINT coupons_value_check CHECK (
    (kind = 'percent' AND percent_bps BETWEEN 1 AND 9900 AND amount_cents IS NULL) OR
    (kind = 'fixed' AND amount_cents > 0 AND percent_bps IS NULL)),
  CONSTRAINT coupons_duration_check CHECK (duration IN ('once', 'repeating', 'forever')),
  CONSTRAINT coupons_duration_charges_check CHECK (
    (duration = 'repeating' AND duration_charges BETWEEN 2 AND 120) OR (duration <> 'repeating' AND duration_charges IS NULL)),
  CONSTRAINT coupons_cycles_check CHECK (for_monthly OR for_annual),
  CONSTRAINT coupons_dates_check CHECK (valid_from IS NULL OR valid_until IS NULL OR valid_until >= valid_from),
  CONSTRAINT coupons_max_check CHECK (max_redemptions IS NULL OR max_redemptions > 0),
  CONSTRAINT coupons_description_check CHECK (length(description) <= 200)
);

-- planos (ou pacotes) em que o cupom vale; nenhum = todos
CREATE TABLE coupon_plans (
  coupon_id bigint NOT NULL REFERENCES coupons (id) ON DELETE CASCADE,
  plan_id bigint NOT NULL REFERENCES plans (id),
  PRIMARY KEY (coupon_id, plan_id)
);

CREATE TABLE coupon_redemptions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  coupon_id bigint NOT NULL REFERENCES coupons (id),
  customer_id bigint NOT NULL REFERENCES customers (id),
  subscription_id bigint NOT NULL REFERENCES subscriptions (id),
  redeemed_at timestamptz NOT NULL,
  released_at timestamptz,
  CONSTRAINT coupon_redemptions_subscription_key UNIQUE (subscription_id)
);
-- um uso por escritorio (o devolvido nao conta)
CREATE UNIQUE INDEX coupon_redemptions_one_per_office_idx ON coupon_redemptions (coupon_id, customer_id) WHERE released_at IS NULL;
CREATE INDEX coupon_redemptions_coupon_idx ON coupon_redemptions (coupon_id, redeemed_at DESC);

-- a assinatura lembra o cupom e quantas cobrancas ja tiveram o desconto
ALTER TABLE subscriptions ADD COLUMN coupon_id bigint REFERENCES coupons (id);
ALTER TABLE subscriptions ADD COLUMN coupon_charges_used integer NOT NULL DEFAULT 0;
ALTER TABLE subscriptions ADD CONSTRAINT subscriptions_coupon_charges_check CHECK (coupon_charges_used >= 0);

-- a cobranca guarda o desconto dado e o cupom (principal_cents ja vem com o desconto)
ALTER TABLE invoices ADD COLUMN discount_cents bigint NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN coupon_id bigint REFERENCES coupons (id);
ALTER TABLE invoices ADD CONSTRAINT invoices_discount_check CHECK (discount_cents >= 0);
