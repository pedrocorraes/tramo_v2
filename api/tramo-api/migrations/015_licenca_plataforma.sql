-- 015_licenca_plataforma: o Tramo passa a aplicar a licenca que vem da plataforma de cobranca (tramo-admin).
-- Etapa 4 do modulo de cobranca (docs/cobranca/PLANO-TECNICO.md, secoes 3 e 4). Contrato: tramo_contrato_licencas.md, com os tres
-- pontos que a cobranca mudou: a licenca traz plan_version e resources, o plano deixa de ser so basic|pro|premium e o Tramo
-- guarda uma copia dos eventos recebidos.
--
-- O que muda:
--   1. Planos com qualquer nome (codigo minusculo: letras, numeros, _ e -). Saem as listas fixas basic|pro|premium de
--      office_licenses, plan_features, plan_limits e plan_settings.trial_plan. plan_limits aceita tambem storage_gb.
--   2. office_licenses ganha managed_by (manual = dada a mao, as duas permanentes; platform = veio da cobranca), plan_name,
--      plan_version, resources (a "foto" das funcoes e dos limites que o cliente comprou, ja somados com os pacotes) e
--      cancels_at (cancelamento marcado para o fim do periodo). users_total passa a aceitar NULL (sem limite).
--   3. license_events (ja existia no baseline): um registro por evento recebido (event_id unico), agora com o resultado.
--      Evento repetido nao e aplicado de novo; evento mais antigo que o ultimo aplicado e descartado; licenca manual ignora.
--   4. app.apply_license_event(jsonb): a UNICA porta de escrita da licenca vinda de fora (SECURITY DEFINER, so o tramo_app executa).
--      Valida tudo, serializa por escritorio e grava licenca e registro na mesma transacao.
--   5. plan_resolve: licenca da plataforma usa os resources dela; sem resources (as manuais), o catalogo, como antes. Devolve
--      tambem plan_name, plan_version, managed_by, billing_cycle e cancels_at. Os gatilhos de limite, office_plan_has,
--      office_plan_limit e GET /me/plan consultam esta funcao, entao nao mudam.
--
-- Fica para depois (Etapa 4, passo seguinte): o evento catalog.published (plano e precos para a tela de planos e para o teste gratis).
-- Sem chaves, exclamacao ou e-comercial dentro das funcoes (o FireDAC os altera): ver db/tools/lint-migrations.cjs.
-- Desfazer: 015_licenca_plataforma.down.sql (recusa se houver licenca da plataforma ou plano com nome novo).

-- ---- 1. planos com qualquer nome ---------------------------------------------------------------------------------------
ALTER TABLE public.office_licenses DROP CONSTRAINT office_licenses_plan_check;
ALTER TABLE public.office_licenses ADD CONSTRAINT office_licenses_plan_check
  CHECK (plan ~ '^[a-z0-9][a-z0-9_-]*$' AND length(plan) <= 63);

ALTER TABLE public.plan_features DROP CONSTRAINT plan_features_plan_check;
ALTER TABLE public.plan_features ADD CONSTRAINT plan_features_plan_check
  CHECK (plan ~ '^[a-z0-9][a-z0-9_-]*$' AND length(plan) <= 63);

ALTER TABLE public.plan_limits DROP CONSTRAINT plan_limits_plan_check;
ALTER TABLE public.plan_limits ADD CONSTRAINT plan_limits_plan_check
  CHECK (plan ~ '^[a-z0-9][a-z0-9_-]*$' AND length(plan) <= 63);
ALTER TABLE public.plan_limits DROP CONSTRAINT plan_limits_limit_key_check;
ALTER TABLE public.plan_limits ADD CONSTRAINT plan_limits_limit_key_check
  CHECK (limit_key = ANY (ARRAY['max_users'::text, 'max_guests_client'::text, 'max_guests_builder'::text, 'storage_gb'::text]));

ALTER TABLE public.plan_settings DROP CONSTRAINT plan_settings_valor_por_chave;
ALTER TABLE public.plan_settings ADD CONSTRAINT plan_settings_valor_por_chave
  CHECK (((key = ANY (ARRAY['trial_days'::text, 'grace_days'::text])) AND (value IS NOT NULL) AND (value >= 0) AND (value_text IS NULL))
      OR ((key = 'trial_plan'::text) AND (value_text IS NOT NULL) AND (value_text ~ '^[a-z0-9][a-z0-9_-]*$') AND (length(value_text) <= 63) AND (value IS NULL)));

-- ---- 2. office_licenses -------------------------------------------------------------------------------------------------
ALTER TABLE public.office_licenses
  ADD COLUMN managed_by   text NOT NULL DEFAULT 'manual',
  ADD COLUMN plan_name    text,
  ADD COLUMN plan_version integer,
  ADD COLUMN resources    jsonb,
  ADD COLUMN cancels_at   timestamp with time zone;
ALTER TABLE public.office_licenses ADD CONSTRAINT office_licenses_managed_by_check CHECK (managed_by IN ('manual', 'platform'));
ALTER TABLE public.office_licenses ADD CONSTRAINT office_licenses_plan_version_check CHECK (plan_version IS NULL OR plan_version >= 1);
ALTER TABLE public.office_licenses ADD CONSTRAINT office_licenses_resources_check
  CHECK (resources IS NULL OR (jsonb_typeof(resources) = 'object'
         AND jsonb_typeof(resources -> 'features') = 'object' AND jsonb_typeof(resources -> 'limits') = 'object'));
ALTER TABLE public.office_licenses ALTER COLUMN users_total DROP NOT NULL;

COMMENT ON COLUMN public.office_licenses.managed_by IS
  'manual = licenca dada a mao (as permanentes e as de teste): a plataforma de cobranca nao mexe nela; platform = veio da tramo-admin.';
COMMENT ON COLUMN public.office_licenses.resources IS
  'Foto dos recursos comprados (platform): features = chave -> true/false; limits = chave -> numero (null = sem limite), ja somados com os pacotes. NULL = vale o catalogo do plano (plan_features e plan_limits).';

-- ---- 3. registro dos eventos recebidos ----------------------------------------------------------------------------------
-- A tabela license_events ja existe desde o baseline (event_id unico, payload, applied, error; RLS ligada e sem policy: so as
-- funcoes SECURITY DEFINER escrevem). A 015 so acrescenta o resultado de cada evento.
ALTER TABLE public.license_events ADD COLUMN result text;
ALTER TABLE public.license_events ADD CONSTRAINT license_events_result_check
  CHECK (result IS NULL OR result IN ('applied', 'stale', 'ignored_manual'));
COMMENT ON COLUMN public.license_events.result IS
  'applied = gravou a licenca; stale = mais antigo que o ultimo aplicado (descartado); ignored_manual = o escritorio tem licenca manual. Repetido (mesmo event_id) nao gera linha nova.';

-- ---- 4. aplicar o evento ------------------------------------------------------------------------------------------------
-- (As duas auxiliares abaixo sao SECURITY DEFINER so porque o schema app exige isso de toda funcao dele: SEGURANCA.md, K3h.)
-- Valores de texto, de data e de numero conferidos um a um: erro de formato = 22023 (a API responde 400); escritorio que nao
-- existe = P0002 (404). Quem chama (a API, depois de conferir a assinatura) nunca passa o corpo sem validar aqui.
CREATE OR REPLACE FUNCTION app.license_ts(p_obj jsonb, p_key text, p_required boolean)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 IMMUTABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_txt text;
BEGIN
  IF p_obj IS NULL OR jsonb_typeof(p_obj -> p_key) IS NULL OR jsonb_typeof(p_obj -> p_key) = 'null' THEN
    IF p_required THEN
      RAISE EXCEPTION 'Campo % obrigatório.', p_key USING ERRCODE = '22023';
    END IF;
    RETURN NULL;
  END IF;
  IF jsonb_typeof(p_obj -> p_key) <> 'string' THEN
    RAISE EXCEPTION 'Campo % precisa ser uma data (texto ISO 8601).', p_key USING ERRCODE = '22023';
  END IF;
  v_txt := p_obj ->> p_key;
  IF NOT (v_txt LIKE '____-__-__T%') THEN
    RAISE EXCEPTION 'Campo % precisa ser uma data ISO 8601 (AAAA-MM-DDTHH:MM:SSZ).', p_key USING ERRCODE = '22023';
  END IF;
  RETURN v_txt::timestamptz;
EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format OR invalid_text_representation THEN
  RAISE EXCEPTION 'Campo % com data inválida.', p_key USING ERRCODE = '22023';
END $function$;

CREATE OR REPLACE FUNCTION app.license_int(p_obj jsonb, p_key text)
 RETURNS integer
 LANGUAGE plpgsql
 IMMUTABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_n numeric;
BEGIN
  IF p_obj IS NULL OR jsonb_typeof(p_obj -> p_key) IS NULL OR jsonb_typeof(p_obj -> p_key) = 'null' THEN
    RETURN NULL;
  END IF;
  IF jsonb_typeof(p_obj -> p_key) <> 'number' THEN
    RAISE EXCEPTION 'Campo % precisa ser um número inteiro ou null.', p_key USING ERRCODE = '22023';
  END IF;
  v_n := (p_obj ->> p_key)::numeric;
  IF v_n <> trunc(v_n) OR v_n < 0 OR v_n > 1000000 THEN
    RAISE EXCEPTION 'Campo % fora do intervalo (inteiro de 0 a 1000000).', p_key USING ERRCODE = '22023';
  END IF;
  RETURN v_n::integer;
END $function$;

CREATE OR REPLACE FUNCTION app.apply_license_event(p_event jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_id       text;
  v_tipo     text;
  v_office   uuid;
  v_quando   timestamp with time zone;
  v_lic      jsonb;
  v_lim      jsonb;
  v_res      jsonb;
  v_plano    text;
  v_nome     text;
  v_lid      text;
  v_status   text;
  v_ciclo    text;
  v_de       timestamp with time zone;
  v_ate      timestamp with time zone;
  v_teste    timestamp with time zone;
  v_cancela  timestamp with time zone;
  v_usuarios integer;
  v_gb       integer;
  v_versao   integer;
  v_extras   jsonb;
  v_cur      public.office_licenses%ROWTYPE;
  v_tem      boolean;
  v_chave    text;
  v_valor    jsonb;
  v_num      numeric;
BEGIN
  IF p_event IS NULL OR jsonb_typeof(p_event) <> 'object' THEN
    RAISE EXCEPTION 'Evento inválido: o corpo precisa ser um objeto JSON.' USING ERRCODE = '22023';
  END IF;

  v_id := p_event ->> 'event_id';
  IF COALESCE(jsonb_typeof(p_event -> 'event_id'), '') <> 'string' OR NOT (v_id ~ '^[A-Za-z0-9_-]+$')
     OR length(v_id) NOT BETWEEN 8 AND 64 THEN
    RAISE EXCEPTION 'event_id inválido (8 a 64 letras, números, _ ou -).' USING ERRCODE = '22023';
  END IF;

  v_tipo := p_event ->> 'event_type';
  IF COALESCE(v_tipo, '') NOT IN ('license.created', 'license.updated', 'license.renewed', 'license.past_due',
                                  'license.suspended', 'license.canceled', 'license.reactivated') THEN
    RAISE EXCEPTION 'event_type desconhecido.' USING ERRCODE = '22023';
  END IF;

  IF COALESCE(jsonb_typeof(p_event -> 'tramo_office_id'), '') <> 'string' THEN
    RAISE EXCEPTION 'tramo_office_id obrigatório (uuid).' USING ERRCODE = '22023';
  END IF;
  BEGIN
    v_office := (p_event ->> 'tramo_office_id')::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RAISE EXCEPTION 'tramo_office_id inválido (uuid).' USING ERRCODE = '22023';
  END;

  v_quando := app.license_ts(p_event, 'occurred_at', true);

  v_lic := p_event -> 'license';
  IF COALESCE(jsonb_typeof(v_lic), '') <> 'object' THEN
    RAISE EXCEPTION 'license obrigatória (objeto).' USING ERRCODE = '22023';
  END IF;

  v_lid := v_lic ->> 'license_id';
  IF COALESCE(jsonb_typeof(v_lic -> 'license_id'), '') <> 'string' OR length(v_lid) NOT BETWEEN 1 AND 64 THEN
    RAISE EXCEPTION 'license.license_id obrigatório (texto de até 64 caracteres).' USING ERRCODE = '22023';
  END IF;

  v_plano := v_lic ->> 'plan';
  IF COALESCE(jsonb_typeof(v_lic -> 'plan'), '') <> 'string' OR NOT (v_plano ~ '^[a-z0-9][a-z0-9_-]*$') OR length(v_plano) > 63 THEN
    RAISE EXCEPTION 'license.plan inválido (código em minúsculas: letras, números, _ e -).' USING ERRCODE = '22023';
  END IF;

  v_nome := NULL;
  IF jsonb_typeof(v_lic -> 'plan_name') IS NOT NULL AND jsonb_typeof(v_lic -> 'plan_name') <> 'null' THEN
    IF jsonb_typeof(v_lic -> 'plan_name') <> 'string' OR length(v_lic ->> 'plan_name') > 120 THEN
      RAISE EXCEPTION 'license.plan_name inválido (texto de até 120 caracteres).' USING ERRCODE = '22023';
    END IF;
    v_nome := v_lic ->> 'plan_name';
  END IF;

  v_versao := app.license_int(v_lic, 'plan_version');
  IF v_versao IS NOT NULL AND v_versao < 1 THEN
    RAISE EXCEPTION 'license.plan_version precisa ser 1 ou mais.' USING ERRCODE = '22023';
  END IF;

  v_status := v_lic ->> 'status';
  IF COALESCE(v_status, '') NOT IN ('trial', 'active', 'past_due', 'suspended', 'canceled') THEN
    RAISE EXCEPTION 'license.status inválido.' USING ERRCODE = '22023';
  END IF;

  v_ciclo := v_lic ->> 'billing_cycle';
  IF v_ciclo IS NOT NULL AND v_ciclo NOT IN ('monthly', 'yearly') THEN
    RAISE EXCEPTION 'license.billing_cycle inválido (monthly ou yearly).' USING ERRCODE = '22023';
  END IF;

  -- valid_from e valid_until sao obrigatorios: licenca ativa sem validade seria permanente (so as manuais podem ser)
  v_de      := app.license_ts(v_lic, 'valid_from', true);
  v_ate     := app.license_ts(v_lic, 'valid_until', true);
  v_teste   := app.license_ts(v_lic, 'trial_ends_at', false);
  v_cancela := app.license_ts(v_lic, 'cancels_at', false);
  IF v_ate < v_de THEN
    RAISE EXCEPTION 'license.valid_until anterior a valid_from.' USING ERRCODE = '22023';
  END IF;

  v_lim := v_lic -> 'limits';
  IF COALESCE(jsonb_typeof(v_lim), '') <> 'object' THEN
    RAISE EXCEPTION 'license.limits obrigatório (objeto).' USING ERRCODE = '22023';
  END IF;
  v_usuarios := app.license_int(v_lim, 'users_total');
  v_gb       := app.license_int(v_lim, 'storage_gb_total');

  v_extras := NULL;
  IF jsonb_typeof(v_lic -> 'extras') = 'object' THEN
    v_extras := v_lic -> 'extras';
  END IF;

  v_res := v_lic -> 'resources';
  IF COALESCE(jsonb_typeof(v_res), '') <> 'object' OR COALESCE(jsonb_typeof(v_res -> 'features'), '') <> 'object'
     OR COALESCE(jsonb_typeof(v_res -> 'limits'), '') <> 'object' THEN
    RAISE EXCEPTION 'license.resources obrigatório (objeto com features e limits).' USING ERRCODE = '22023';
  END IF;
  IF (SELECT count(*) FROM jsonb_each(v_res -> 'features')) > 200 OR (SELECT count(*) FROM jsonb_each(v_res -> 'limits')) > 200 THEN
    RAISE EXCEPTION 'license.resources grande demais.' USING ERRCODE = '22023';
  END IF;
  FOR v_chave, v_valor IN SELECT t.key, t.value FROM jsonb_each(v_res -> 'features') AS t LOOP
    IF NOT (v_chave ~ '^[a-z][a-z0-9_]*$') OR length(v_chave) > 60 OR jsonb_typeof(v_valor) <> 'boolean' THEN
      RAISE EXCEPTION 'license.resources.features: chave ou valor inválido (%).', left(v_chave, 60) USING ERRCODE = '22023';
    END IF;
  END LOOP;
  FOR v_chave, v_valor IN SELECT t.key, t.value FROM jsonb_each(v_res -> 'limits') AS t LOOP
    IF NOT (v_chave ~ '^[a-z][a-z0-9_]*$') OR length(v_chave) > 60 THEN
      RAISE EXCEPTION 'license.resources.limits: chave inválida (%).', left(v_chave, 60) USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(v_valor) = 'number' THEN
      v_num := (v_valor::text)::numeric;
      IF v_num <> trunc(v_num) OR v_num < 0 OR v_num > 1000000000 THEN
        RAISE EXCEPTION 'license.resources.limits: valor inválido em % (inteiro de 0 a 1000000000 ou null).', left(v_chave, 60)
          USING ERRCODE = '22023';
      END IF;
    ELSIF jsonb_typeof(v_valor) <> 'null' THEN
      RAISE EXCEPTION 'license.resources.limits: valor inválido em % (número ou null).', left(v_chave, 60) USING ERRCODE = '22023';
    END IF;
  END LOOP;
  v_res := jsonb_build_object('features', v_res -> 'features', 'limits', v_res -> 'limits');

  IF NOT EXISTS (SELECT 1 FROM public.offices o WHERE o.id = v_office) THEN
    RAISE EXCEPTION 'Escritório não encontrado.' USING ERRCODE = 'P0002';
  END IF;

  -- um evento por vez por escritorio (a plataforma pode reenviar um e entregar outro ao mesmo tempo)
  PERFORM pg_advisory_xact_lock(hashtextextended('office_license:' || v_office::text, 0));

  IF EXISTS (SELECT 1 FROM public.license_events e WHERE e.event_id = v_id) THEN
    RETURN jsonb_build_object('result', 'duplicate', 'event_id', v_id);
  END IF;

  SELECT * INTO v_cur FROM public.office_licenses l WHERE l.office_id = v_office FOR UPDATE;
  v_tem := FOUND;

  -- licenca dada a mao (as permanentes e as de teste): a plataforma nao mexe
  IF v_tem AND v_cur.managed_by = 'manual' THEN
    INSERT INTO public.license_events (event_id, office_id, event_type, occurred_at, payload, applied, result)
    VALUES (v_id, v_office, v_tipo, v_quando, p_event, false, 'ignored_manual');
    RETURN jsonb_build_object('result', 'ignored_manual', 'event_id', v_id);
  END IF;

  -- evento mais antigo que o ultimo aplicado: descartado (a licenca do evento novo ja traz tudo)
  IF v_tem AND v_cur.last_event_at IS NOT NULL AND v_quando < v_cur.last_event_at THEN
    INSERT INTO public.license_events (event_id, office_id, event_type, occurred_at, payload, applied, result)
    VALUES (v_id, v_office, v_tipo, v_quando, p_event, false, 'stale');
    RETURN jsonb_build_object('result', 'stale', 'event_id', v_id);
  END IF;

  INSERT INTO public.office_licenses AS l (office_id, license_id, plan, status, billing_cycle, valid_from, valid_until,
      trial_ends_at, users_total, storage_gb_total, extras, last_event_id, last_event_at, managed_by, plan_name,
      plan_version, resources, cancels_at)
  VALUES (v_office, v_lid, v_plano, v_status, v_ciclo, v_de, v_ate, v_teste, v_usuarios, v_gb, v_extras, v_id, v_quando,
      'platform', v_nome, v_versao, v_res, v_cancela)
  ON CONFLICT (office_id) DO UPDATE SET
      license_id = EXCLUDED.license_id, plan = EXCLUDED.plan, status = EXCLUDED.status,
      billing_cycle = EXCLUDED.billing_cycle, valid_from = EXCLUDED.valid_from, valid_until = EXCLUDED.valid_until,
      trial_ends_at = EXCLUDED.trial_ends_at, users_total = EXCLUDED.users_total,
      storage_gb_total = EXCLUDED.storage_gb_total, extras = EXCLUDED.extras, last_event_id = EXCLUDED.last_event_id,
      last_event_at = EXCLUDED.last_event_at, managed_by = 'platform', plan_name = EXCLUDED.plan_name,
      plan_version = EXCLUDED.plan_version, resources = EXCLUDED.resources, cancels_at = EXCLUDED.cancels_at;

  INSERT INTO public.license_events (event_id, office_id, event_type, occurred_at, payload, applied, result)
  VALUES (v_id, v_office, v_tipo, v_quando, p_event, true, 'applied');

  RETURN jsonb_build_object('result', 'applied', 'event_id', v_id, 'plan', v_plano, 'status', v_status);
END $function$;

-- ---- 5. plan_resolve: licenca da plataforma usa os recursos dela ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.plan_resolve(p_office_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_plano_teste   text;
  v_dias_teste    integer;
  v_dias_carencia integer;
  v_lic      public.office_licenses%ROWTYPE;
  v_tem      boolean;
  v_criado   timestamptz;
  v_plano    text;
  v_status   text;
  v_efetivo  text;
  v_teste    timestamptz;    -- fim do teste
  v_carencia timestamptz;    -- fim da carência
  v_features jsonb;
  v_limits   jsonb;
BEGIN
  IF p_office_id IS NULL THEN RETURN NULL; END IF;
  -- os números e o plano do teste vêm da tabela plan_settings (nunca escritos aqui)
  SELECT value      INTO v_dias_teste    FROM public.plan_settings WHERE key = 'trial_days';
  SELECT value      INTO v_dias_carencia FROM public.plan_settings WHERE key = 'grace_days';
  SELECT value_text INTO v_plano_teste   FROM public.plan_settings WHERE key = 'trial_plan';
  IF v_dias_teste IS NULL OR v_dias_carencia IS NULL OR v_plano_teste IS NULL THEN
    RAISE EXCEPTION 'plan_settings sem trial_days, grace_days ou trial_plan: o plano não pode ser calculado';
  END IF;

  SELECT * INTO v_lic FROM public.office_licenses WHERE office_id = p_office_id;
  v_tem := FOUND;
  IF v_tem THEN
    v_plano  := v_lic.plan;
    v_status := v_lic.status;
    IF v_status IN ('suspended', 'canceled') THEN
      v_efetivo := 'read_only';
    ELSIF v_status = 'past_due' THEN                    -- quem já paga: carência a contar do aviso de falha
      v_carencia := v_lic.status_changed_at + make_interval(days => v_dias_carencia);
      v_efetivo  := CASE WHEN now() < v_carencia THEN 'past_due' ELSE 'read_only' END;
    ELSIF v_status = 'trial' THEN                       -- teste dado pela plataforma: acabou sem assinar → somente leitura, sem carência
      v_teste   := COALESCE(v_lic.trial_ends_at, v_lic.valid_until);
      v_efetivo := CASE WHEN v_teste IS NOT NULL AND v_teste <= now() THEN 'read_only' ELSE 'trial' END;
    ELSIF v_lic.valid_until IS NOT NULL AND v_lic.valid_until < now() THEN
      v_carencia := v_lic.valid_until + make_interval(days => v_dias_carencia);   -- venceu sem aviso novo: carência a contar do vencimento
      v_efetivo  := CASE WHEN now() < v_carencia THEN 'past_due' ELSE 'read_only' END;
    ELSE
      v_efetivo := 'active';
    END IF;
  ELSE
    -- sem licença: teste grátis a contar da criação do escritório; acabou sem assinar → somente leitura (nada é apagado)
    SELECT o.created_at INTO v_criado FROM public.offices o WHERE o.id = p_office_id;
    IF NOT FOUND THEN RETURN NULL; END IF;
    v_plano   := v_plano_teste;
    v_status  := 'trial';
    v_teste   := v_criado + make_interval(days => v_dias_teste);
    v_efetivo := CASE WHEN now() < v_teste THEN 'trial' ELSE 'read_only' END;
  END IF;

  IF v_tem AND v_lic.resources IS NOT NULL THEN
    -- licença da plataforma: os recursos são a foto do que foi vendido (limites já somados com os pacotes)
    SELECT COALESCE(jsonb_agg(t.k ORDER BY t.k), '[]'::jsonb) INTO v_features
      FROM jsonb_each(v_lic.resources -> 'features') AS t(k, v) WHERE t.v = 'true'::jsonb;
    v_limits := v_lic.resources -> 'limits';
    IF NOT (v_limits ? 'max_users') AND v_lic.users_total IS NOT NULL THEN
      v_limits := v_limits || jsonb_build_object('max_users', v_lic.users_total);
    END IF;
  ELSE
    SELECT COALESCE(jsonb_agg(f.feature ORDER BY f.feature), '[]'::jsonb) INTO v_features
      FROM public.plan_features f WHERE f.plan = v_plano;
    SELECT COALESCE(jsonb_object_agg(l.limit_key, l.value), jsonb_build_object()) INTO v_limits
      FROM public.plan_limits l WHERE l.plan = v_plano;
    IF v_tem THEN
      v_limits := v_limits || jsonb_build_object('max_users', v_lic.users_total);   -- usuários: o da licença (já com os pacotes)
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'office_id',        p_office_id,
    'source',           CASE WHEN v_tem THEN 'license' ELSE 'trial' END,
    'plan',             v_plano,
    'plan_name',        CASE WHEN v_tem THEN v_lic.plan_name END,
    'plan_version',     CASE WHEN v_tem THEN v_lic.plan_version END,
    'managed_by',       CASE WHEN v_tem THEN v_lic.managed_by END,
    'billing_cycle',    CASE WHEN v_tem THEN v_lic.billing_cycle END,
    'status',           v_status,
    'effective_status', v_efetivo,
    'permanent',        v_tem AND v_lic.valid_until IS NULL AND v_lic.status = 'active',
    'valid_until',      v_lic.valid_until,
    'cancels_at',       CASE WHEN v_tem THEN v_lic.cancels_at END,
    'trial_ends_at',    v_teste,
    'grace_ends_at',    v_carencia,
    'storage_gb_total', v_lic.storage_gb_total,
    'features',         v_features,
    'limits',           v_limits);
END $function$;

-- ---- 6. permissoes ----------------------------------------------------------------------------------------------------
-- O schema app e fechado (013): so o tramo_app tem USAGE e EXECUTE. plan_resolve mantem as permissoes de antes.
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO tramo_app;
