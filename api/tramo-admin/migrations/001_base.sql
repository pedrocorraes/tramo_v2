-- tramo-admin 001: acesso ao painel, auditoria e catalogo de planos.
--
-- Acesso:      admin_users, admin_sessions, admin_audit (so acrescenta; nada se altera nem se apaga).
-- Catalogo:    resources (o que o Tramo sabe controlar), plans (plano ou pacote), plan_pack_targets (em que planos o pacote
--              entra), plan_versions (rascunho, publicada, retirada), plan_version_resources, plan_version_prices,
--              publications (cada publicacao, com a politica de reajuste e o impacto que existia).
-- Cobranca:    installment_rules (parcelamento, com data de inicio), settings (multa, juros, avisos), company.
--
-- Uma versao PUBLICADA ou RETIRADA nunca muda (gatilhos abaixo): corrigir e publicar outra.
-- Dinheiro em centavos (bigint). Tempo em timestamptz (UTC).
-- Texto SQL para o Migrate do Framework: nada de "!~", "&nome" ou chaves dentro de funcao (lint-migrations.cjs).

-- ---------------------------------------------------------------------------------------------------------------
-- Acesso ao painel
-- ---------------------------------------------------------------------------------------------------------------
CREATE TABLE admin_users (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username      text NOT NULL,
  display_name  text NOT NULL DEFAULT '',
  password_hash text NOT NULL,
  active        boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz,
  CONSTRAINT admin_users_username_chk CHECK (username = lower(username) AND length(username) BETWEEN 3 AND 60)
);
CREATE UNIQUE INDEX admin_users_username_key ON admin_users (username);

-- So o hash SHA-256 do token fica no banco.
CREATE TABLE admin_sessions (
  token_hash text PRIMARY KEY,
  user_id    bigint NOT NULL REFERENCES admin_users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen  timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  ip         text NOT NULL DEFAULT ''
);
CREATE INDEX admin_sessions_user_idx ON admin_sessions (user_id);

CREATE TABLE admin_audit (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at        timestamptz NOT NULL DEFAULT now(),
  username  text NOT NULL,
  action    text NOT NULL,
  entity    text NOT NULL DEFAULT '',
  entity_id text NOT NULL DEFAULT '',
  ip        text NOT NULL DEFAULT '',
  detail    jsonb NOT NULL DEFAULT jsonb_build_object()
);
CREATE INDEX admin_audit_at_idx ON admin_audit (at DESC);
CREATE INDEX admin_audit_entity_idx ON admin_audit (entity, entity_id, at DESC);

CREATE FUNCTION admin_audit_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'A auditoria so recebe registros novos' USING ERRCODE = 'P0001', HINT = 'auditoria_imutavel';
END
$$;
CREATE TRIGGER admin_audit_no_change BEFORE UPDATE OR DELETE ON admin_audit
  FOR EACH ROW EXECUTE FUNCTION admin_audit_append_only();

-- ---------------------------------------------------------------------------------------------------------------
-- Catalogo: recursos que o Tramo sabe controlar (a chave existe no codigo do Tramo; recurso novo e programado primeiro)
-- ---------------------------------------------------------------------------------------------------------------
CREATE TABLE resources (
  key         text PRIMARY KEY,
  label       text NOT NULL,
  -- feature = liga ou desliga; limit = numero (ou sem limite)
  kind        text NOT NULL CHECK (kind IN ('feature', 'limit')),
  unit        text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  sort        integer NOT NULL DEFAULT 0
);

-- Plano (kind = plan) ou pacote extra (kind = pack: os limites da versao sao o que o pacote SOMA ao plano).
CREATE TABLE plans (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code          text NOT NULL,
  name          text NOT NULL,
  kind          text NOT NULL DEFAULT 'plan' CHECK (kind IN ('plan', 'pack')),
  sort          integer NOT NULL DEFAULT 0,
  on_sale       boolean NOT NULL DEFAULT true,
  is_trial_plan boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT plans_code_chk CHECK (length(code) BETWEEN 2 AND 40 AND code ~ '^[a-z][a-z0-9_-]*$'),
  CONSTRAINT plans_name_chk CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  CONSTRAINT plans_trial_kind_chk CHECK (NOT is_trial_plan OR kind = 'plan')
);
CREATE UNIQUE INDEX plans_code_key ON plans (code);
-- Um so plano e o do teste gratis.
CREATE UNIQUE INDEX plans_one_trial_idx ON plans ((true)) WHERE is_trial_plan;

CREATE FUNCTION plans_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.code <> OLD.code OR NEW.kind <> OLD.kind THEN
    RAISE EXCEPTION 'O codigo e o tipo do plano nao mudam' USING ERRCODE = 'P0001', HINT = 'plano_codigo_fixo';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END
$$;
CREATE TRIGGER plans_guard_trg BEFORE UPDATE ON plans FOR EACH ROW EXECUTE FUNCTION plans_guard();

-- Em que planos cada pacote pode ser comprado (ex.: "+3 usuarios" so no Pro).
CREATE TABLE plan_pack_targets (
  pack_id bigint NOT NULL REFERENCES plans (id) ON DELETE CASCADE,
  plan_id bigint NOT NULL REFERENCES plans (id) ON DELETE RESTRICT,
  PRIMARY KEY (pack_id, plan_id)
);

CREATE FUNCTION plan_pack_targets_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_kind text;
BEGIN
  SELECT kind INTO v_kind FROM plans WHERE id = NEW.pack_id;
  IF v_kind IS DISTINCT FROM 'pack' THEN
    RAISE EXCEPTION 'So um pacote tem planos de destino' USING ERRCODE = 'P0001', HINT = 'destino_so_pacote';
  END IF;
  SELECT kind INTO v_kind FROM plans WHERE id = NEW.plan_id;
  IF v_kind IS DISTINCT FROM 'plan' THEN
    RAISE EXCEPTION 'O destino de um pacote tem que ser um plano' USING ERRCODE = 'P0001', HINT = 'destino_so_plano';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER plan_pack_targets_guard_trg BEFORE INSERT OR UPDATE ON plan_pack_targets
  FOR EACH ROW EXECUTE FUNCTION plan_pack_targets_guard();

-- Versoes: rascunho (editavel) -> publicada (a que se vende; no maximo uma por plano) -> retirada (so quem ja assina).
CREATE TABLE plan_versions (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  plan_id      bigint NOT NULL REFERENCES plans (id) ON DELETE RESTRICT,
  number       integer NOT NULL CHECK (number >= 1),
  status       text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'retired')),
  note         text NOT NULL DEFAULT '',
  created_by   text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  published_by text,
  published_at timestamptz,
  retired_at   timestamptz,
  CONSTRAINT plan_versions_number_key UNIQUE (plan_id, number),
  CONSTRAINT plan_versions_pub_chk CHECK (status = 'draft' OR (published_at IS NOT NULL AND published_by IS NOT NULL)),
  CONSTRAINT plan_versions_retired_chk CHECK ((status = 'retired') = (retired_at IS NOT NULL))
);
CREATE UNIQUE INDEX plan_versions_one_draft_idx ON plan_versions (plan_id) WHERE status = 'draft';
CREATE UNIQUE INDEX plan_versions_one_published_idx ON plan_versions (plan_id) WHERE status = 'published';

CREATE FUNCTION plan_versions_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'Uma versao publicada nao se apaga' USING ERRCODE = 'P0001', HINT = 'versao_imutavel';
    END IF;
    RETURN OLD;
  END IF;
  IF NEW.plan_id <> OLD.plan_id OR NEW.number <> OLD.number OR NEW.created_by <> OLD.created_by
     OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'A identidade da versao nao muda' USING ERRCODE = 'P0001', HINT = 'versao_imutavel';
  END IF;
  IF OLD.status = 'draft' THEN
    IF NEW.status NOT IN ('draft', 'published') THEN
      RAISE EXCEPTION 'Um rascunho so pode ser publicado' USING ERRCODE = 'P0001', HINT = 'versao_transicao';
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.status = 'published' THEN
    IF NEW.status NOT IN ('published', 'retired') THEN
      RAISE EXCEPTION 'Uma versao publicada so pode ser retirada' USING ERRCODE = 'P0001', HINT = 'versao_transicao';
    END IF;
    IF NEW.note <> OLD.note OR NEW.published_by IS DISTINCT FROM OLD.published_by
       OR NEW.published_at IS DISTINCT FROM OLD.published_at THEN
      RAISE EXCEPTION 'Uma versao publicada nao muda' USING ERRCODE = 'P0001', HINT = 'versao_imutavel';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW IS DISTINCT FROM OLD THEN
    RAISE EXCEPTION 'Uma versao retirada nao muda' USING ERRCODE = 'P0001', HINT = 'versao_imutavel';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER plan_versions_guard_trg BEFORE UPDATE OR DELETE ON plan_versions
  FOR EACH ROW EXECUTE FUNCTION plan_versions_guard();

-- Recursos de cada versao. feature: enabled (true/false). limit: limit_value (NULL = sem limite). Sem linha = nao definido.
CREATE TABLE plan_version_resources (
  version_id   bigint NOT NULL REFERENCES plan_versions (id) ON DELETE CASCADE,
  resource_key text NOT NULL REFERENCES resources (key) ON DELETE RESTRICT,
  enabled      boolean,
  limit_value  integer CHECK (limit_value IS NULL OR limit_value >= 0),
  PRIMARY KEY (version_id, resource_key)
);

CREATE FUNCTION plan_version_resources_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_vid    bigint;
  v_status text;
  v_kind   text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_vid := OLD.version_id;
  ELSE
    v_vid := NEW.version_id;
  END IF;
  SELECT status INTO v_status FROM plan_versions WHERE id = v_vid;
  IF FOUND AND v_status <> 'draft' THEN
    RAISE EXCEPTION 'Os recursos de uma versao publicada nao mudam' USING ERRCODE = 'P0001', HINT = 'versao_imutavel';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.version_id <> OLD.version_id THEN
    RAISE EXCEPTION 'Um recurso nao muda de versao' USING ERRCODE = 'P0001', HINT = 'versao_imutavel';
  END IF;
  SELECT kind INTO v_kind FROM resources WHERE key = NEW.resource_key;
  IF v_kind = 'feature' AND (NEW.enabled IS NULL OR NEW.limit_value IS NOT NULL) THEN
    RAISE EXCEPTION 'Uma funcao so liga ou desliga' USING ERRCODE = 'P0001', HINT = 'recurso_invalido';
  END IF;
  IF v_kind = 'limit' AND NEW.enabled IS NOT NULL THEN
    RAISE EXCEPTION 'Um limite e um numero, ou sem limite' USING ERRCODE = 'P0001', HINT = 'recurso_invalido';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER plan_version_resources_guard_trg BEFORE INSERT OR UPDATE OR DELETE ON plan_version_resources
  FOR EACH ROW EXECUTE FUNCTION plan_version_resources_guard();

CREATE TABLE plan_version_prices (
  version_id   bigint NOT NULL REFERENCES plan_versions (id) ON DELETE CASCADE,
  cycle        text NOT NULL CHECK (cycle IN ('monthly', 'annual')),
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  PRIMARY KEY (version_id, cycle)
);

CREATE FUNCTION plan_version_prices_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_vid    bigint;
  v_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_vid := OLD.version_id;
  ELSE
    v_vid := NEW.version_id;
  END IF;
  SELECT status INTO v_status FROM plan_versions WHERE id = v_vid;
  IF FOUND AND v_status <> 'draft' THEN
    RAISE EXCEPTION 'Os precos de uma versao publicada nao mudam' USING ERRCODE = 'P0001', HINT = 'versao_imutavel';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.version_id <> OLD.version_id THEN
    RAISE EXCEPTION 'Um preco nao muda de versao' USING ERRCODE = 'P0001', HINT = 'versao_imutavel';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER plan_version_prices_guard_trg BEFORE INSERT OR UPDATE OR DELETE ON plan_version_prices
  FOR EACH ROW EXECUTE FUNCTION plan_version_prices_guard();

-- Cada publicacao: a politica de reajuste escolhida, os dias de aviso e o impacto que o painel mostrou na hora.
CREATE TABLE publications (
  id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  plan_id             bigint NOT NULL REFERENCES plans (id) ON DELETE RESTRICT,
  version_id          bigint NOT NULL REFERENCES plan_versions (id) ON DELETE RESTRICT,
  previous_version_id bigint REFERENCES plan_versions (id) ON DELETE RESTRICT,
  -- renewal = quem ja assina chega a versao nova na renovacao, depois do aviso; keep_existing = quem ja assina fica como esta
  policy              text NOT NULL CHECK (policy IN ('renewal', 'keep_existing')),
  -- 15 dias e o minimo dos Termos de Uso
  notice_days         integer NOT NULL CHECK (notice_days BETWEEN 15 AND 365),
  note                text NOT NULL DEFAULT '',
  impact              jsonb NOT NULL,
  published_by        text NOT NULL,
  published_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX publications_plan_idx ON publications (plan_id, published_at DESC);

CREATE FUNCTION publications_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Uma publicacao nao se altera' USING ERRCODE = 'P0001', HINT = 'versao_imutavel';
END
$$;
CREATE TRIGGER publications_no_change BEFORE UPDATE OR DELETE ON publications
  FOR EACH ROW EXECUTE FUNCTION publications_append_only();

-- ---------------------------------------------------------------------------------------------------------------
-- Parcelamento, configuracoes e dados da empresa
-- ---------------------------------------------------------------------------------------------------------------
-- A regra que vale agora e a mais recente com valid_from no passado. Sem nenhuma regra, so se oferece 1 parcela.
CREATE TABLE installment_rules (
  id                    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  max_installments      integer NOT NULL CHECK (max_installments BETWEEN 1 AND 12),
  min_installment_cents bigint NOT NULL CHECK (min_installment_cents >= 0),
  valid_from            timestamptz NOT NULL DEFAULT now(),
  created_by            text NOT NULL,
  created_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX installment_rules_from_idx ON installment_rules (valid_from DESC);

CREATE TABLE settings (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text NOT NULL
);

-- Uma linha so: os dados da empresa que cobra.
CREATE TABLE company (
  id             smallint PRIMARY KEY CHECK (id = 1),
  legal_name     text NOT NULL DEFAULT '',
  trade_name     text NOT NULL DEFAULT '',
  cnpj           text NOT NULL DEFAULT '',
  email_contact  text NOT NULL DEFAULT '',
  email_support  text NOT NULL DEFAULT '',
  email_privacy  text NOT NULL DEFAULT '',
  dpo_name       text NOT NULL DEFAULT '',
  phone          text NOT NULL DEFAULT '',
  address_street text NOT NULL DEFAULT '',
  address_city   text NOT NULL DEFAULT '',
  address_state  text NOT NULL DEFAULT '',
  address_zip    text NOT NULL DEFAULT '',
  updated_at     timestamptz NOT NULL DEFAULT now(),
  updated_by     text NOT NULL DEFAULT ''
);
INSERT INTO company (id) VALUES (1);
