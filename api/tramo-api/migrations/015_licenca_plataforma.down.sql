-- 015_licenca_plataforma (desfazer): volta ao plan_resolve da 011 e tira o que a 015 criou.
-- Recusa, sem mudar nada, se desfazer perderia dado: licenca vinda da plataforma, plano com nome novo, limite storage_gb
-- no catalogo ou licenca sem limite de usuarios. Resolva antes (apague ou converta) e rode de novo.

DO $chk$
BEGIN
  IF EXISTS (SELECT 1 FROM public.office_licenses WHERE managed_by = 'platform') THEN
    RAISE EXCEPTION '015 down: existem licencas da plataforma (managed_by = platform). Apague-as antes de desfazer.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.office_licenses WHERE plan NOT IN ('basic', 'pro', 'premium'))
     OR EXISTS (SELECT 1 FROM public.plan_features WHERE plan NOT IN ('basic', 'pro', 'premium'))
     OR EXISTS (SELECT 1 FROM public.plan_limits WHERE plan NOT IN ('basic', 'pro', 'premium'))
     OR EXISTS (SELECT 1 FROM public.plan_settings WHERE key = 'trial_plan' AND value_text NOT IN ('basic', 'pro', 'premium')) THEN
    RAISE EXCEPTION '015 down: existem planos com nome diferente de basic, pro e premium. Apague-os antes de desfazer.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.plan_limits WHERE limit_key = 'storage_gb') THEN
    RAISE EXCEPTION '015 down: existe o limite storage_gb em plan_limits. Apague-o antes de desfazer.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.office_licenses WHERE users_total IS NULL) THEN
    RAISE EXCEPTION '015 down: existe licenca sem limite de usuarios (users_total nulo). Corrija antes de desfazer.';
  END IF;
END $chk$;

-- plan_resolve como na 011 (o texto protegido do FireDAC: chaves, exclamacao e e-comercial recompostos por chr())
-- protegido do FireDAC (chaves, exclamacao ou e-comercial; recomposto por chr()): CREATE OR REPLACE FUNCTION public.plan_resolve(p_office_id uuid)
DO $mig$ BEGIN EXECUTE replace(replace(replace(replace($src$CREATE OR REPLACE FUNCTION public.plan_resolve(p_office_id uuid)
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

  SELECT COALESCE(jsonb_agg(f.feature ORDER BY f.feature), '[]'::jsonb) INTO v_features
    FROM public.plan_features f WHERE f.plan = v_plano;
  SELECT COALESCE(jsonb_object_agg(l.limit_key, l.value), '@@LB@@@@RB@@'::jsonb) INTO v_limits
    FROM public.plan_limits l WHERE l.plan = v_plano;
  IF v_tem THEN
    v_limits := v_limits || jsonb_build_object('max_users', v_lic.users_total);   -- usuários: o da licença (já com os pacotes)
  END IF;

  RETURN jsonb_build_object(
    'office_id',        p_office_id,
    'source',           CASE WHEN v_tem THEN 'license' ELSE 'trial' END,
    'plan',             v_plano,
    'status',           v_status,
    'effective_status', v_efetivo,
    'permanent',        v_tem AND v_lic.valid_until IS NULL AND v_lic.status = 'active',
    'valid_until',      v_lic.valid_until,
    'trial_ends_at',    v_teste,
    'grace_ends_at',    v_carencia,
    'storage_gb_total', v_lic.storage_gb_total,
    'features',         v_features,
    'limits',           v_limits);
END $function$
$src$, '@@LB@@', chr(123)), '@@RB@@', chr(125)), '@@EX@@', chr(33)), '@@AM@@', chr(38)); END $mig$;

DROP FUNCTION IF EXISTS app.apply_license_event(jsonb);
DROP FUNCTION IF EXISTS app.license_int(jsonb, text);
DROP FUNCTION IF EXISTS app.license_ts(jsonb, text, boolean);
ALTER TABLE public.license_events DROP CONSTRAINT IF EXISTS license_events_result_check;
ALTER TABLE public.license_events DROP COLUMN IF EXISTS result;

ALTER TABLE public.office_licenses DROP CONSTRAINT IF EXISTS office_licenses_resources_check;
ALTER TABLE public.office_licenses DROP CONSTRAINT IF EXISTS office_licenses_plan_version_check;
ALTER TABLE public.office_licenses DROP CONSTRAINT IF EXISTS office_licenses_managed_by_check;
ALTER TABLE public.office_licenses
  DROP COLUMN IF EXISTS cancels_at,
  DROP COLUMN IF EXISTS resources,
  DROP COLUMN IF EXISTS plan_version,
  DROP COLUMN IF EXISTS plan_name,
  DROP COLUMN IF EXISTS managed_by;
ALTER TABLE public.office_licenses ALTER COLUMN users_total SET NOT NULL;

ALTER TABLE public.office_licenses DROP CONSTRAINT office_licenses_plan_check;
ALTER TABLE public.office_licenses ADD CONSTRAINT office_licenses_plan_check
  CHECK ((plan = ANY (ARRAY['basic'::text, 'pro'::text, 'premium'::text])));
ALTER TABLE public.plan_features DROP CONSTRAINT plan_features_plan_check;
ALTER TABLE public.plan_features ADD CONSTRAINT plan_features_plan_check
  CHECK ((plan = ANY (ARRAY['basic'::text, 'pro'::text, 'premium'::text])));
ALTER TABLE public.plan_limits DROP CONSTRAINT plan_limits_plan_check;
ALTER TABLE public.plan_limits ADD CONSTRAINT plan_limits_plan_check
  CHECK ((plan = ANY (ARRAY['basic'::text, 'pro'::text, 'premium'::text])));
ALTER TABLE public.plan_limits DROP CONSTRAINT plan_limits_limit_key_check;
ALTER TABLE public.plan_limits ADD CONSTRAINT plan_limits_limit_key_check
  CHECK ((limit_key = ANY (ARRAY['max_users'::text, 'max_guests_client'::text, 'max_guests_builder'::text])));
ALTER TABLE public.plan_settings DROP CONSTRAINT plan_settings_valor_por_chave;
ALTER TABLE public.plan_settings ADD CONSTRAINT plan_settings_valor_por_chave
  CHECK ((((key = ANY (ARRAY['trial_days'::text, 'grace_days'::text])) AND (value IS NOT NULL) AND (value >= 0) AND (value_text IS NULL))
       OR ((key = 'trial_plan'::text) AND (value_text IS NOT NULL) AND (value_text = ANY (ARRAY['basic'::text, 'pro'::text, 'premium'::text])) AND (value IS NULL))));
