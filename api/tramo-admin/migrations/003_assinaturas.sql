-- tramo-admin 003: clientes, assinaturas, faturas, estornos, notas fiscais, avisos do provedor, fila de licencas,
-- mudancas agendadas, e-mails, excecoes e agendador (Etapa 3 da cobranca; Mercado Pago e Bling SIMULADOS).
--
-- Cliente:     customers (um por escritorio do Tramo), management_links (link de uso unico e a sessao que ele abre),
--              contract_acceptances (aceite dos Termos; so recebe registros novos).
-- Assinatura:  subscriptions (no maximo UMA viva por cliente), subscription_items (pacotes), subscription_events (historico),
--              scheduled_changes (troca de versao marcada, avisada e depois aplicada ou cancelada).
-- Cobranca:    invoices, invoice_checkouts (cada link gerado, com o valor e a multa daquele dia), refunds, tax_invoices,
--              provider_events (avisos recebidos), billing_exceptions (o que precisa de uma pessoa).
-- Saidas:      license_outbox (eventos de licenca a entregar ao Tramo, na mesma transacao da mudanca), email_outbox.
-- Agendador:   scheduler_runs, scheduler_state.
-- Simulacao:   sim_payments e sim_tax_notes (o "Mercado Pago" e o "Bling" da Etapa 3; somem quando entrarem os de verdade).
--
-- Dinheiro em centavos (bigint). Datas de vencimento e de periodo sao DIAS de Brasilia (date); instantes, timestamptz (UTC).
-- Texto SQL para o Migrate do Framework: nada de "!~", "&nome" ou chaves dentro de funcao (lint-migrations.cjs).

-- ---------------------------------------------------------------------------------------------------------------
-- Clientes
-- ---------------------------------------------------------------------------------------------------------------
CREATE TABLE customers (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- id do escritorio no Tramo (tramo_office_id)
  office_id       uuid NOT NULL,
  name            text NOT NULL,
  owner_name      text NOT NULL,
  owner_email     text NOT NULL,
  -- CPF (11) ou CNPJ (14), so digitos
  document        text NOT NULL,
  phone           text NOT NULL DEFAULT '',
  address         jsonb NOT NULL DEFAULT jsonb_build_object(),
  -- fim do teste gratis contado pelo Tramo (informado por ele); quem assina antes nao perde os dias que faltam
  trial_ends_at   timestamptz,
  -- uso informado pelo Tramo no pedido do link de gestao (para recusar plano menor que a equipe)
  active_users    integer NOT NULL DEFAULT 0 CHECK (active_users >= 0),
  storage_gb_used numeric(12, 2) NOT NULL DEFAULT 0 CHECK (storage_gb_used >= 0),
  mp_customer_id  text,
  bling_contact_id text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customers_name_chk CHECK (length(btrim(name)) BETWEEN 1 AND 160 AND length(btrim(owner_name)) BETWEEN 1 AND 160),
  CONSTRAINT customers_document_chk CHECK (document ~ '^[0-9]+$' AND length(document) IN (11, 14))
);
CREATE UNIQUE INDEX customers_office_key ON customers (office_id);

-- Link de uso unico (code_hash) que o Socio recebe da tramo-api e a sessao de gestao que ele abre (token_hash). So os
-- hashes ficam no banco. Cada link e de UM escritorio e de UMA pessoa: as rotas de gestao nunca recebem o escritorio.
CREATE TABLE management_links (
  id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code_hash          text NOT NULL,
  customer_id        bigint NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  user_name          text NOT NULL DEFAULT '',
  user_email         text NOT NULL DEFAULT '',
  active_users       integer NOT NULL DEFAULT 0,
  storage_gb_used    numeric(12, 2) NOT NULL DEFAULT 0,
  created_at         timestamptz NOT NULL DEFAULT now(),
  expires_at         timestamptz NOT NULL,
  used_at            timestamptz,
  token_hash         text,
  session_expires_at timestamptz,
  last_ip            text NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX management_links_code_key ON management_links (code_hash);
CREATE UNIQUE INDEX management_links_token_key ON management_links (token_hash) WHERE token_hash IS NOT NULL;
CREATE INDEX management_links_customer_idx ON management_links (customer_id);

-- ---------------------------------------------------------------------------------------------------------------
-- Assinaturas
-- ---------------------------------------------------------------------------------------------------------------
-- pending   = contratou e ainda nao pagou a primeira cobranca (nao ha licenca)
-- active    = pago e dentro do periodo (ou em renovacao)
-- past_due  = renovacao vencida e nao paga
-- suspended = 30 dias (padrao) de atraso: aviso formal de rescisao; ou contestacao no cartao
-- canceled  = encerrada
CREATE TABLE subscriptions (
  id                    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id           bigint NOT NULL REFERENCES customers (id) ON DELETE RESTRICT,
  plan_id               bigint NOT NULL REFERENCES plans (id) ON DELETE RESTRICT,
  plan_version_id       bigint NOT NULL REFERENCES plan_versions (id) ON DELETE RESTRICT,
  status                text NOT NULL CHECK (status IN ('pending', 'active', 'past_due', 'suspended', 'canceled')),
  cycle                 text NOT NULL CHECK (cycle IN ('monthly', 'annual')),
  -- o preco contratado (copiado da versao na venda e a cada renovacao paga)
  price_cents           bigint NOT NULL CHECK (price_cents > 0),
  payment_method        text NOT NULL CHECK (payment_method IN ('card', 'pix', 'boleto')),
  installments          integer NOT NULL DEFAULT 1 CHECK (installments BETWEEN 1 AND 12),
  -- auto = cartao recorrente (o provedor cobra sozinho); link = Pix, boleto e anual parcelado (link novo a cada renovacao)
  charge_mode           text NOT NULL CHECK (charge_mode IN ('auto', 'link')),
  mp_preapproval_id     text,
  -- dia (de Brasilia) da primeira cobranca paga: as renovacoes caem sempre no mesmo dia, mes a mes ou ano a ano
  anchor_date           date,
  period_start          date,
  -- fim exclusivo do periodo pago = vencimento da proxima cobranca = valid_until da licenca
  period_end            date,
  started_at            timestamptz,
  cancel_at_period_end  boolean NOT NULL DEFAULT false,
  cancel_requested_at   timestamptz,
  canceled_at           timestamptz,
  cancel_reason         text NOT NULL DEFAULT '',
  past_due_since        date,
  suspended_at          timestamptz,
  rescission_notice_at  timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  -- sem periodo so enquanto nunca foi paga (pending, ou cancelada antes de pagar)
  CONSTRAINT subscriptions_period_chk CHECK (status = 'pending' OR started_at IS NULL OR (anchor_date IS NOT NULL
    AND period_start IS NOT NULL AND period_end IS NOT NULL AND period_end >= period_start)),
  CONSTRAINT subscriptions_installments_chk CHECK (installments = 1 OR (cycle = 'annual' AND payment_method = 'card'))
);
-- Uma assinatura VIVA por escritorio (so as encerradas se repetem).
CREATE UNIQUE INDEX subscriptions_one_live_idx ON subscriptions (customer_id) WHERE status <> 'canceled';
CREATE INDEX subscriptions_status_idx ON subscriptions (status, period_end);
CREATE INDEX subscriptions_plan_idx ON subscriptions (plan_id, status);

CREATE FUNCTION subscriptions_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.customer_id <> OLD.customer_id OR NEW.plan_id <> OLD.plan_id OR NEW.cycle <> OLD.cycle THEN
    RAISE EXCEPTION 'Cliente, plano e ciclo de uma assinatura nao mudam' USING ERRCODE = 'P0001', HINT = 'assinatura_identidade';
  END IF;
  IF OLD.status = 'canceled' AND NEW.status <> 'canceled' AND NEW.cancel_reason <> 'reactivated' THEN
    -- so a reativacao por pagamento tira uma assinatura de canceled (e o codigo marca o motivo)
    RAISE EXCEPTION 'Uma assinatura encerrada nao volta' USING ERRCODE = 'P0001', HINT = 'assinatura_encerrada';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END
$$;
CREATE TRIGGER subscriptions_guard_trg BEFORE UPDATE ON subscriptions FOR EACH ROW EXECUTE FUNCTION subscriptions_guard();

-- Pacotes extras da assinatura (quantidade x o que o pacote soma). O preco e o da versao do pacote, copiado.
CREATE TABLE subscription_items (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subscription_id bigint NOT NULL REFERENCES subscriptions (id) ON DELETE CASCADE,
  pack_version_id bigint NOT NULL REFERENCES plan_versions (id) ON DELETE RESTRICT,
  quantity        integer NOT NULL CHECK (quantity >= 1),
  price_cents     bigint NOT NULL CHECK (price_cents > 0),
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subscription_items_key UNIQUE (subscription_id, pack_version_id)
);

-- Historico da assinatura (para o suporte e para os testes): o que aconteceu e quando (relogio da cobranca).
CREATE TABLE subscription_events (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subscription_id bigint NOT NULL REFERENCES subscriptions (id) ON DELETE CASCADE,
  at              timestamptz NOT NULL,
  kind            text NOT NULL,
  detail          jsonb NOT NULL DEFAULT jsonb_build_object()
);
CREATE INDEX subscription_events_sub_idx ON subscription_events (subscription_id, id);

-- Aceite dos Termos na contratacao: versao do texto, quem aceitou, quando e de onde. So recebe registros novos.
CREATE TABLE contract_acceptances (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id     bigint NOT NULL REFERENCES customers (id) ON DELETE RESTRICT,
  subscription_id bigint NOT NULL REFERENCES subscriptions (id) ON DELETE RESTRICT,
  terms_version   text NOT NULL CHECK (length(btrim(terms_version)) BETWEEN 1 AND 40),
  accepted_by     text NOT NULL DEFAULT '',
  ip              text NOT NULL DEFAULT '',
  user_agent      text NOT NULL DEFAULT '',
  accepted_at     timestamptz NOT NULL
);
CREATE INDEX contract_acceptances_customer_idx ON contract_acceptances (customer_id, accepted_at DESC);

CREATE FUNCTION contract_acceptances_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'O aceite dos termos so recebe registros novos' USING ERRCODE = 'P0001', HINT = 'aceite_imutavel';
END
$$;
CREATE TRIGGER contract_acceptances_no_change BEFORE UPDATE OR DELETE ON contract_acceptances
  FOR EACH ROW EXECUTE FUNCTION contract_acceptances_append_only();

-- ---------------------------------------------------------------------------------------------------------------
-- Faturas, links de pagamento, estornos e notas fiscais
-- ---------------------------------------------------------------------------------------------------------------
CREATE TABLE invoices (
  id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- vai ao provedor como external_reference: nao se adivinha
  public_id           uuid NOT NULL DEFAULT gen_random_uuid(),
  subscription_id     bigint NOT NULL REFERENCES subscriptions (id) ON DELETE RESTRICT,
  customer_id         bigint NOT NULL REFERENCES customers (id) ON DELETE RESTRICT,
  kind                text NOT NULL CHECK (kind IN ('first', 'renewal', 'proration', 'pack')),
  -- a versao que esta fatura cobra (na renovacao pode ser a nova, depois do aviso)
  plan_version_id     bigint NOT NULL REFERENCES plan_versions (id) ON DELETE RESTRICT,
  period_start        date,
  period_end          date,
  due_date            date NOT NULL,
  principal_cents     bigint NOT NULL CHECK (principal_cents > 0),
  -- multa e juros de quando foi paga (so cobranca por link, depois do vencimento)
  fee_cents           bigint NOT NULL DEFAULT 0 CHECK (fee_cents >= 0),
  interest_cents      bigint NOT NULL DEFAULT 0 CHECK (interest_cents >= 0),
  status              text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'overdue', 'paid', 'canceled', 'refunded', 'partially_refunded', 'chargeback')),
  charge_mode         text NOT NULL CHECK (charge_mode IN ('auto', 'link')),
  payment_method      text NOT NULL CHECK (payment_method IN ('card', 'pix', 'boleto')),
  installments        integer NOT NULL DEFAULT 1 CHECK (installments BETWEEN 1 AND 12),
  paid_cents          bigint CHECK (paid_cents IS NULL OR paid_cents > 0),
  paid_at             timestamptz,
  mp_payment_id       text,
  refunded_cents      bigint NOT NULL DEFAULT 0 CHECK (refunded_cents >= 0),
  attempts            integer NOT NULL DEFAULT 0,
  last_failure        text NOT NULL DEFAULT '',
  overdue_notified_at timestamptz,
  receipt_url         text NOT NULL DEFAULT '',
  created_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT invoices_paid_chk CHECK ((paid_at IS NOT NULL) = (paid_cents IS NOT NULL)),
  CONSTRAINT invoices_refund_chk CHECK (refunded_cents <= COALESCE(paid_cents, 0))
);
CREATE UNIQUE INDEX invoices_public_key ON invoices (public_id);
-- Um pagamento do provedor vale para UMA fatura.
CREATE UNIQUE INDEX invoices_mp_payment_key ON invoices (mp_payment_id) WHERE mp_payment_id IS NOT NULL;
-- Uma cobranca de renovacao por periodo (o agendador pode rodar duas vezes sem duplicar).
CREATE UNIQUE INDEX invoices_renewal_period_key ON invoices (subscription_id, period_start)
  WHERE kind = 'renewal' AND status <> 'canceled';
CREATE INDEX invoices_status_due_idx ON invoices (status, due_date);
CREATE INDEX invoices_customer_idx ON invoices (customer_id, id DESC);
CREATE INDEX invoices_subscription_idx ON invoices (subscription_id, id DESC);

CREATE FUNCTION invoices_guard() RETURNS trigger LANGUAGE plpgsql AS $$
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
CREATE TRIGGER invoices_guard_trg BEFORE UPDATE ON invoices FOR EACH ROW EXECUTE FUNCTION invoices_guard();

-- Cada link de pagamento gerado para uma fatura, com o valor (multa e juros do dia em que foi gerado). Um pagamento so
-- vale se o valor for igual ao de um desses links.
CREATE TABLE invoice_checkouts (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  invoice_id       bigint NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  amount_cents     bigint NOT NULL CHECK (amount_cents > 0),
  principal_cents  bigint NOT NULL CHECK (principal_cents > 0),
  fee_cents        bigint NOT NULL DEFAULT 0,
  interest_cents   bigint NOT NULL DEFAULT 0,
  days_late        integer NOT NULL DEFAULT 0,
  preference_id    text NOT NULL DEFAULT '',
  checkout_url     text NOT NULL DEFAULT '',
  pix_code         text NOT NULL DEFAULT '',
  boleto_line      text NOT NULL DEFAULT '',
  expires_at       timestamptz,
  created_at       timestamptz NOT NULL
);
CREATE INDEX invoice_checkouts_invoice_idx ON invoice_checkouts (invoice_id, id DESC);

CREATE TABLE refunds (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  invoice_id      bigint NOT NULL REFERENCES invoices (id) ON DELETE RESTRICT,
  subscription_id bigint NOT NULL REFERENCES subscriptions (id) ON DELETE RESTRICT,
  amount_cents    bigint NOT NULL CHECK (amount_cents > 0),
  reason          text NOT NULL CHECK (reason IN ('withdrawal', 'annual_cancel', 'duplicate_payment', 'admin', 'provider')),
  status          text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'done', 'failed')),
  -- o pagamento estornado (pode ser um pagamento em duplicidade, diferente do que ficou na fatura)
  mp_payment_id   text NOT NULL,
  mp_refund_id    text NOT NULL DEFAULT '',
  idempotency_key uuid NOT NULL DEFAULT gen_random_uuid(),
  requested_by    text NOT NULL DEFAULT 'system',
  error           text NOT NULL DEFAULT '',
  created_at      timestamptz NOT NULL,
  done_at         timestamptz
);
CREATE UNIQUE INDEX refunds_idem_key ON refunds (idempotency_key);
CREATE INDEX refunds_invoice_idx ON refunds (invoice_id);

-- Uma nota fiscal por pagamento confirmado. reference = chave para nao emitir duas vezes (o public_id da fatura).
CREATE TABLE tax_invoices (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  invoice_id      bigint NOT NULL REFERENCES invoices (id) ON DELETE RESTRICT,
  customer_id     bigint NOT NULL REFERENCES customers (id) ON DELETE RESTRICT,
  reference       text NOT NULL,
  -- pending = a emitir; issued; canceled; review = precisa de uma pessoa (estorno parcial, prazo vencido, dado faltando)
  status          text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'issued', 'canceled', 'review', 'failed')),
  amount_cents    bigint NOT NULL CHECK (amount_cents > 0),
  competence      date NOT NULL,
  external_id     text NOT NULL DEFAULT '',
  number          text NOT NULL DEFAULT '',
  series          text NOT NULL DEFAULT '',
  issued_at       timestamptz,
  pdf_url         text NOT NULL DEFAULT '',
  xml_url         text NOT NULL DEFAULT '',
  attempts        integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz,
  last_error      text NOT NULL DEFAULT '',
  created_at      timestamptz NOT NULL
);
CREATE UNIQUE INDEX tax_invoices_invoice_key ON tax_invoices (invoice_id);
CREATE UNIQUE INDEX tax_invoices_reference_key ON tax_invoices (reference);
CREATE INDEX tax_invoices_status_idx ON tax_invoices (status, next_attempt_at);

-- ---------------------------------------------------------------------------------------------------------------
-- Avisos do provedor e excecoes
-- ---------------------------------------------------------------------------------------------------------------
CREATE TABLE provider_events (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider     text NOT NULL,
  type         text NOT NULL DEFAULT '',
  action       text NOT NULL DEFAULT '',
  data_id      text NOT NULL DEFAULT '',
  request_id   text NOT NULL DEFAULT '',
  signature_ok boolean NOT NULL,
  payload      jsonb NOT NULL DEFAULT jsonb_build_object(),
  -- received -> processed | ignored | error
  status       text NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'processed', 'ignored', 'error')),
  result       jsonb NOT NULL DEFAULT jsonb_build_object(),
  received_at  timestamptz NOT NULL,
  processed_at timestamptz
);
CREATE INDEX provider_events_data_idx ON provider_events (provider, data_id, id DESC);

-- O que precisa de uma pessoa: pagamento em duplicidade, valor diferente, contestacao no cartao, nota que nao saiu...
-- dedupe_key evita abrir a mesma excecao duas vezes quando o aviso chega repetido.
CREATE TABLE billing_exceptions (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind            text NOT NULL,
  status          text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  customer_id     bigint REFERENCES customers (id) ON DELETE SET NULL,
  subscription_id bigint REFERENCES subscriptions (id) ON DELETE SET NULL,
  invoice_id      bigint REFERENCES invoices (id) ON DELETE SET NULL,
  payment_id      text NOT NULL DEFAULT '',
  detail          jsonb NOT NULL DEFAULT jsonb_build_object(),
  dedupe_key      text NOT NULL,
  created_at      timestamptz NOT NULL,
  resolved_at     timestamptz,
  resolved_by     text,
  resolution      text NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX billing_exceptions_dedupe_key ON billing_exceptions (dedupe_key);
CREATE INDEX billing_exceptions_status_idx ON billing_exceptions (status, id DESC);

-- ---------------------------------------------------------------------------------------------------------------
-- Filas de saida
-- ---------------------------------------------------------------------------------------------------------------
-- Eventos de licenca para o Tramo. payload = o corpo completo do webhook (a licenca inteira, nunca so o que mudou).
CREATE TABLE license_outbox (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id        uuid NOT NULL DEFAULT gen_random_uuid(),
  event_type      text NOT NULL CHECK (event_type IN ('license.created', 'license.updated', 'license.renewed', 'license.past_due',
                    'license.suspended', 'license.canceled', 'license.reactivated')),
  office_id       uuid NOT NULL,
  subscription_id bigint REFERENCES subscriptions (id) ON DELETE SET NULL,
  payload         jsonb NOT NULL,
  occurred_at     timestamptz NOT NULL,
  -- pending -> delivered | failed (o Tramo recusou de vez, ou passaram 72 horas)
  status          text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'delivered', 'failed')),
  attempts        integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL,
  last_status     integer,
  last_error      text NOT NULL DEFAULT '',
  delivered_at    timestamptz,
  created_at      timestamptz NOT NULL
);
CREATE UNIQUE INDEX license_outbox_event_key ON license_outbox (event_id);
CREATE INDEX license_outbox_due_idx ON license_outbox (status, next_attempt_at);
CREATE INDEX license_outbox_office_idx ON license_outbox (office_id, id DESC);

-- E-mails de cobranca. Aqui fica o TIPO e os DADOS; quem monta o texto e o servico de e-mail (na Etapa 3 um simulado).
CREATE TABLE email_outbox (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind        text NOT NULL,
  customer_id bigint REFERENCES customers (id) ON DELETE SET NULL,
  office_id   uuid,
  to_email    text NOT NULL,
  data        jsonb NOT NULL DEFAULT jsonb_build_object(),
  dedupe_key  text,
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts    integer NOT NULL DEFAULT 0,
  last_error  text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL,
  sent_at     timestamptz
);
CREATE UNIQUE INDEX email_outbox_dedupe_key ON email_outbox (dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX email_outbox_status_idx ON email_outbox (status, id);

-- ---------------------------------------------------------------------------------------------------------------
-- Mudancas de plano marcadas pela publicacao
-- ---------------------------------------------------------------------------------------------------------------
-- effect: renewal_after_notice (perda), next_renewal (preco menor). Ganhos (immediately) nao ficam agendados: valem na hora.
CREATE TABLE scheduled_changes (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subscription_id  bigint NOT NULL REFERENCES subscriptions (id) ON DELETE CASCADE,
  publication_id   bigint REFERENCES publications (id) ON DELETE RESTRICT,
  from_version_id  bigint NOT NULL REFERENCES plan_versions (id) ON DELETE RESTRICT,
  to_version_id    bigint NOT NULL REFERENCES plan_versions (id) ON DELETE RESTRICT,
  effect           text NOT NULL CHECK (effect IN ('renewal_after_notice', 'next_renewal')),
  -- dia (de Brasilia) da renovacao em que a versao nova passa a valer
  effective_at     date NOT NULL,
  -- scheduled = marcada; held = parada (o aviso nao saiu); applied; canceled
  status           text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'held', 'applied', 'canceled')),
  notice_email_id  bigint REFERENCES email_outbox (id) ON DELETE SET NULL,
  hold_reason      text NOT NULL DEFAULT '',
  canceled_reason  text NOT NULL DEFAULT '',
  applied_invoice_id bigint REFERENCES invoices (id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL,
  applied_at       timestamptz
);
-- Uma mudanca em aberto por assinatura: publicacao nova substitui a que ainda nao foi aplicada.
CREATE UNIQUE INDEX scheduled_changes_open_key ON scheduled_changes (subscription_id) WHERE status IN ('scheduled', 'held');
CREATE INDEX scheduled_changes_due_idx ON scheduled_changes (status, effective_at);

-- ---------------------------------------------------------------------------------------------------------------
-- Agendador
-- ---------------------------------------------------------------------------------------------------------------
CREATE TABLE scheduler_runs (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  trigger     text NOT NULL CHECK (trigger IN ('timer', 'manual')),
  started_at  timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  -- o relogio da cobranca na hora da rodada (igual ao real, a nao ser nos testes)
  clock_at    timestamptz NOT NULL,
  summary     jsonb NOT NULL DEFAULT jsonb_build_object(),
  error       text NOT NULL DEFAULT ''
);
CREATE INDEX scheduler_runs_id_idx ON scheduler_runs (id DESC);

CREATE TABLE scheduler_state (
  key        text PRIMARY KEY,
  value      text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------------------------------------------
-- Simulacao do Mercado Pago e do Bling (Etapa 3). Nada disto e usado quando entrarem os provedores de verdade.
-- ---------------------------------------------------------------------------------------------------------------
CREATE TABLE sim_payments (
  id              text PRIMARY KEY,
  reference       text NOT NULL,
  amount_cents    bigint NOT NULL CHECK (amount_cents > 0),
  status          text NOT NULL CHECK (status IN ('approved', 'pending', 'in_process', 'rejected', 'cancelled', 'refunded',
                    'charged_back')),
  status_detail   text NOT NULL DEFAULT '',
  method          text NOT NULL DEFAULT 'card',
  installments    integer NOT NULL DEFAULT 1,
  payer_email     text NOT NULL DEFAULT '',
  refunded_cents  bigint NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sim_payments_reference_idx ON sim_payments (reference);

CREATE TABLE sim_tax_notes (
  id           text PRIMARY KEY,
  reference    text NOT NULL,
  number       integer NOT NULL,
  status       text NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'canceled')),
  amount_cents bigint NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  canceled_at  timestamptz
);
CREATE UNIQUE INDEX sim_tax_notes_reference_key ON sim_tax_notes (reference);
