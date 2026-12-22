-- 016_catalogo_plataforma: o Tramo passa a receber o catalogo de planos da plataforma de cobranca (tramo-admin).
-- Etapa 4 do modulo de cobranca (docs/cobranca/PLANO-TECNICO.md, secoes 3 e 4): evento catalog.published.
--
-- O que muda:
--   1. public.plan_catalog: o que a tela de planos mostra de cada plano (nome, ordem, se esta a venda, versao, precos mensal e
--      anual em centavos). As funcoes e os limites continuam em plan_features e plan_limits (a fonte do teste gratis e das
--      licencas manuais). A tabela nasce com os planos que o catalogo local ja tem (basic, pro e premium), sem preco.
--   2. app.apply_catalog_event(jsonb): a UNICA porta de escrita do catalogo vindo de fora (SECURITY DEFINER; so o tramo_app
--      executa). Cada evento traz o catalogo INTEIRO: os planos que vem nele sao trocados (nome, preco, funcoes e limites);
--      os que nao vem ficam como estao. O plano do teste gratis so muda se ele mesmo veio no evento. Evento repetido
--      (mesmo event_id) nao e aplicado de novo; evento mais antigo que o ultimo aplicado e descartado.
--      Limite com chave que o Tramo nao conhece e ignorado e devolvido em ignored_limits (o Tramo so trava o que sabe medir).
--   3. app.list_plan_catalog(): o catalogo como a API o entrega a quem esta logado (GET /api/v1/plans).
--   4. app.license_big: auxiliar de numeros inteiros com teto.
-- Os eventos ficam em license_events (office_id nulo), com result applied ou stale.
-- O que o evento NAO mexe: licencas (office_licenses) e a foto de recursos de cada uma. Quem ja assina continua com o que
-- comprou; o catalogo vale para o teste, para as licencas manuais e para a tela de planos.
-- Sem chaves, exclamacao ou e-comercial dentro das funcoes (o FireDAC os altera): ver db/tools/lint-migrations.cjs.
-- Desfazer: 016_catalogo_plataforma.down.sql.

-- ---- 1. plan_catalog ------------------------------------------------------------------------------------------------------
CREATE TABLE public.plan_catalog (
  plan          text PRIMARY KEY,
  name          text NOT NULL,
  sort          integer NOT NULL DEFAULT 0,
  on_sale       boolean NOT NULL DEFAULT true,
  version       integer,
  monthly_cents bigint,
  annual_cents  bigint,
  published_at  timestamp with time zone,
  updated_at    timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT plan_catalog_plan_check CHECK (plan ~ '^[a-z0-9][a-z0-9_-]*$' AND length(plan) <= 63),
  CONSTRAINT plan_catalog_name_check CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  CONSTRAINT plan_catalog_sort_check CHECK (sort BETWEEN 0 AND 9999),
  CONSTRAINT plan_catalog_version_check CHECK (version IS NULL OR version >= 1),
  CONSTRAINT plan_catalog_monthly_check CHECK (monthly_cents IS NULL OR monthly_cents > 0),
  CONSTRAINT plan_catalog_annual_check CHECK (annual_cents IS NULL OR annual_cents > 0)
);
ALTER TABLE public.plan_catalog ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plan_catalog FROM anon;
REVOKE ALL ON public.plan_catalog FROM authenticated;
COMMENT ON TABLE public.plan_catalog IS
  'Dados de tela de cada plano (nome, ordem, a venda, versao e precos em centavos), vindos do evento catalog.published. Funcoes e limites: plan_features e plan_limits. Sem policy: so as funcoes SECURITY DEFINER do schema app leem e escrevem.';

INSERT INTO public.plan_catalog (plan, name, sort, on_sale)
SELECT p.plan, initcap(p.plan), CASE p.plan WHEN 'basic' THEN 1 WHEN 'pro' THEN 2 WHEN 'premium' THEN 3 ELSE 9 END, true
FROM (SELECT l.plan FROM public.plan_limits l UNION SELECT f.plan FROM public.plan_features f) p;

-- um evento de catalogo por vez, e a consulta do ultimo aplicado
CREATE INDEX license_events_catalog_idx ON public.license_events (occurred_at DESC)
  WHERE event_type = 'catalog.published' AND result = 'applied';

-- ---- 2. auxiliar ----------------------------------------------------------------------------------------------------------
-- (SECURITY DEFINER so porque o schema app exige isso de toda funcao dele: SEGURANCA.md, K3h.)
CREATE OR REPLACE FUNCTION app.license_big(p_obj jsonb, p_key text, p_max bigint)
 RETURNS bigint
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
  IF v_n <> trunc(v_n) OR v_n < 0 OR v_n > p_max THEN
    RAISE EXCEPTION 'Campo % fora do intervalo (inteiro de 0 a %).', p_key, p_max USING ERRCODE = '22023';
  END IF;
  RETURN v_n::bigint;
END $function$;

-- ---- 3. aplicar o evento --------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.apply_catalog_event(p_event jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_id       text;
  v_quando   timestamp with time zone;
  v_ultimo   timestamp with time zone;
  v_cat      jsonb;
  v_planos   jsonb;
  v_trial    text;
  v_p        jsonb;
  v_codigo   text;
  v_nome     text;
  v_ordem    bigint;
  v_venda    jsonb;
  v_versao   bigint;
  v_pub      timestamp with time zone;
  v_precos   jsonb;
  v_mensal   bigint;
  v_anual    bigint;
  v_res      jsonb;
  v_chave    text;
  v_valor    jsonb;
  v_num      numeric;
  v_vistos   text[] := ARRAY[]::text[];
  v_ignorados text[] := ARRAY[]::text[];
  v_conhecidos text[] := ARRAY['max_users', 'max_guests_client', 'max_guests_builder', 'storage_gb'];
  v_trial_ok text;
BEGIN
  IF p_event IS NULL OR jsonb_typeof(p_event) <> 'object' THEN
    RAISE EXCEPTION 'Evento inválido: o corpo precisa ser um objeto JSON.' USING ERRCODE = '22023';
  END IF;

  v_id := p_event ->> 'event_id';
  IF COALESCE(jsonb_typeof(p_event -> 'event_id'), '') <> 'string' OR NOT (v_id ~ '^[A-Za-z0-9_-]+$')
     OR length(v_id) NOT BETWEEN 8 AND 64 THEN
    RAISE EXCEPTION 'event_id inválido (8 a 64 letras, números, _ ou -).' USING ERRCODE = '22023';
  END IF;
  IF COALESCE(p_event ->> 'event_type', '') <> 'catalog.published' THEN
    RAISE EXCEPTION 'event_type desconhecido.' USING ERRCODE = '22023';
  END IF;
  v_quando := app.license_ts(p_event, 'occurred_at', true);

  v_cat := p_event -> 'catalog';
  IF COALESCE(jsonb_typeof(v_cat), '') <> 'object' THEN
    RAISE EXCEPTION 'catalog obrigatório (objeto).' USING ERRCODE = '22023';
  END IF;
  v_planos := v_cat -> 'plans';
  IF COALESCE(jsonb_typeof(v_planos), '') <> 'array' OR jsonb_array_length(v_planos) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'catalog.plans obrigatório (lista de 1 a 100 planos).' USING ERRCODE = '22023';
  END IF;
  v_trial := NULL;
  IF jsonb_typeof(v_cat -> 'trial_plan') IS NOT NULL AND jsonb_typeof(v_cat -> 'trial_plan') <> 'null' THEN
    IF jsonb_typeof(v_cat -> 'trial_plan') <> 'string' OR NOT ((v_cat ->> 'trial_plan') ~ '^[a-z0-9][a-z0-9_-]*$')
       OR length(v_cat ->> 'trial_plan') > 63 THEN
      RAISE EXCEPTION 'catalog.trial_plan inválido (código do plano ou null).' USING ERRCODE = '22023';
    END IF;
    v_trial := v_cat ->> 'trial_plan';
  END IF;

  -- um catalogo por vez
  PERFORM pg_advisory_xact_lock(hashtextextended('plan_catalog', 0));

  IF EXISTS (SELECT 1 FROM public.license_events e WHERE e.event_id = v_id) THEN
    RETURN jsonb_build_object('result', 'duplicate', 'event_id', v_id);
  END IF;

  -- mais antigo que o ultimo aplicado: descartado (o evento novo ja traz o catalogo inteiro)
  SELECT max(e.occurred_at) INTO v_ultimo FROM public.license_events e
   WHERE e.event_type = 'catalog.published' AND e.result = 'applied';
  IF v_ultimo IS NOT NULL AND v_quando < v_ultimo THEN
    INSERT INTO public.license_events (event_id, office_id, event_type, occurred_at, payload, applied, result)
    VALUES (v_id, NULL, 'catalog.published', v_quando, p_event, false, 'stale');
    RETURN jsonb_build_object('result', 'stale', 'event_id', v_id);
  END IF;

  -- cada plano e conferido e gravado; qualquer erro desfaz tudo (a chamada inteira e uma transacao so)
  FOR v_p IN SELECT t.value FROM jsonb_array_elements(v_planos) AS t LOOP
    IF jsonb_typeof(v_p) <> 'object' THEN
      RAISE EXCEPTION 'catalog.plans: cada plano precisa ser um objeto.' USING ERRCODE = '22023';
    END IF;
    v_codigo := v_p ->> 'code';
    IF COALESCE(jsonb_typeof(v_p -> 'code'), '') <> 'string' OR NOT (v_codigo ~ '^[a-z0-9][a-z0-9_-]*$') OR length(v_codigo) > 63 THEN
      RAISE EXCEPTION 'catalog.plans.code inválido (código em minúsculas: letras, números, _ e -).' USING ERRCODE = '22023';
    END IF;
    IF v_codigo = ANY (v_vistos) THEN
      RAISE EXCEPTION 'catalog.plans: código repetido (%).', v_codigo USING ERRCODE = '22023';
    END IF;
    v_vistos := v_vistos || v_codigo;

    v_nome := v_p ->> 'name';
    IF COALESCE(jsonb_typeof(v_p -> 'name'), '') <> 'string' OR length(btrim(v_nome)) NOT BETWEEN 1 AND 80 THEN
      RAISE EXCEPTION 'catalog.plans.name inválido em % (texto de 1 a 80 caracteres).', v_codigo USING ERRCODE = '22023';
    END IF;
    v_ordem := COALESCE(app.license_big(v_p, 'sort', 9999), 0);
    v_venda := v_p -> 'on_sale';
    IF COALESCE(jsonb_typeof(v_venda), '') <> 'boolean' THEN
      RAISE EXCEPTION 'catalog.plans.on_sale inválido em % (verdadeiro ou falso).', v_codigo USING ERRCODE = '22023';
    END IF;
    v_versao := app.license_big(v_p, 'version', 1000000);
    IF v_versao IS NULL OR v_versao < 1 THEN
      RAISE EXCEPTION 'catalog.plans.version inválida em % (1 ou mais).', v_codigo USING ERRCODE = '22023';
    END IF;
    v_pub := app.license_ts(v_p, 'published_at', false);

    v_precos := v_p -> 'prices';
    v_mensal := NULL;
    v_anual := NULL;
    IF jsonb_typeof(v_precos) IS NOT NULL AND jsonb_typeof(v_precos) <> 'null' THEN
      IF jsonb_typeof(v_precos) <> 'object' THEN
        RAISE EXCEPTION 'catalog.plans.prices inválido em % (objeto).', v_codigo USING ERRCODE = '22023';
      END IF;
      v_mensal := app.license_big(v_precos, 'monthly_cents', 1000000000);
      v_anual  := app.license_big(v_precos, 'annual_cents', 1000000000);
      IF v_mensal = 0 OR v_anual = 0 THEN
        RAISE EXCEPTION 'catalog.plans.prices: preço zero em % (use null para ciclo sem preço).', v_codigo USING ERRCODE = '22023';
      END IF;
    END IF;

    v_res := v_p -> 'resources';
    IF COALESCE(jsonb_typeof(v_res), '') <> 'object' OR COALESCE(jsonb_typeof(v_res -> 'features'), '') <> 'object'
       OR COALESCE(jsonb_typeof(v_res -> 'limits'), '') <> 'object' THEN
      RAISE EXCEPTION 'catalog.plans.resources obrigatório em % (objeto com features e limits).', v_codigo USING ERRCODE = '22023';
    END IF;
    IF (SELECT count(*) FROM jsonb_each(v_res -> 'features')) > 200 OR (SELECT count(*) FROM jsonb_each(v_res -> 'limits')) > 200 THEN
      RAISE EXCEPTION 'catalog.plans.resources grande demais em %.', v_codigo USING ERRCODE = '22023';
    END IF;
    FOR v_chave, v_valor IN SELECT t.key, t.value FROM jsonb_each(v_res -> 'features') AS t LOOP
      IF NOT (v_chave ~ '^[a-z][a-z0-9_]*$') OR length(v_chave) > 60 OR jsonb_typeof(v_valor) <> 'boolean' THEN
        RAISE EXCEPTION 'catalog.plans.resources.features: chave ou valor inválido em % (%).', v_codigo, left(v_chave, 60)
          USING ERRCODE = '22023';
      END IF;
    END LOOP;
    FOR v_chave, v_valor IN SELECT t.key, t.value FROM jsonb_each(v_res -> 'limits') AS t LOOP
      IF NOT (v_chave ~ '^[a-z][a-z0-9_]*$') OR length(v_chave) > 60 THEN
        RAISE EXCEPTION 'catalog.plans.resources.limits: chave inválida em % (%).', v_codigo, left(v_chave, 60) USING ERRCODE = '22023';
      END IF;
      IF jsonb_typeof(v_valor) = 'number' THEN
        v_num := (v_valor::text)::numeric;
        IF v_num <> trunc(v_num) OR v_num < 0 OR v_num > 1000000000 THEN
          RAISE EXCEPTION 'catalog.plans.resources.limits: valor inválido em % (%): inteiro de 0 a 1000000000 ou null.',
            v_codigo, left(v_chave, 60) USING ERRCODE = '22023';
        END IF;
      ELSIF jsonb_typeof(v_valor) <> 'null' THEN
        RAISE EXCEPTION 'catalog.plans.resources.limits: valor inválido em % (%): número ou null.', v_codigo, left(v_chave, 60)
          USING ERRCODE = '22023';
      END IF;
      IF NOT (v_chave = ANY (v_conhecidos)) AND NOT (v_chave = ANY (v_ignorados)) THEN
        v_ignorados := v_ignorados || v_chave;
      END IF;
    END LOOP;

    INSERT INTO public.plan_catalog AS c (plan, name, sort, on_sale, version, monthly_cents, annual_cents, published_at, updated_at)
    VALUES (v_codigo, btrim(v_nome), v_ordem, (v_venda::text)::boolean, v_versao, v_mensal, v_anual, v_pub, now())
    ON CONFLICT (plan) DO UPDATE SET name = EXCLUDED.name, sort = EXCLUDED.sort, on_sale = EXCLUDED.on_sale,
      version = EXCLUDED.version, monthly_cents = EXCLUDED.monthly_cents, annual_cents = EXCLUDED.annual_cents,
      published_at = EXCLUDED.published_at, updated_at = now();

    DELETE FROM public.plan_features f WHERE f.plan = v_codigo;
    INSERT INTO public.plan_features (plan, feature)
    SELECT v_codigo, t.key FROM jsonb_each(v_res -> 'features') AS t WHERE t.value = 'true'::jsonb;

    -- limite null = sem limite (a linha existe com valor nulo); chave que o Tramo nao conhece nao entra
    DELETE FROM public.plan_limits l WHERE l.plan = v_codigo;
    INSERT INTO public.plan_limits (plan, limit_key, value)
    SELECT v_codigo, t.key, CASE WHEN jsonb_typeof(t.value) = 'number' THEN ((t.value::text)::numeric)::integer END
    FROM jsonb_each(v_res -> 'limits') AS t WHERE t.key = ANY (v_conhecidos);
  END LOOP;

  -- o plano do teste gratis so muda se ele mesmo veio no evento (senao o Tramo ficaria com um plano sem funcoes)
  v_trial_ok := NULL;
  IF v_trial IS NOT NULL AND v_trial = ANY (v_vistos) THEN
    UPDATE public.plan_settings SET value_text = v_trial WHERE key = 'trial_plan';
    v_trial_ok := v_trial;
  END IF;

  INSERT INTO public.license_events (event_id, office_id, event_type, occurred_at, payload, applied, result)
  VALUES (v_id, NULL, 'catalog.published', v_quando, p_event, true, 'applied');

  RETURN jsonb_build_object('result', 'applied', 'event_id', v_id, 'plans', array_length(v_vistos, 1),
    'trial_plan', v_trial_ok, 'ignored_limits', to_jsonb(v_ignorados));
END $function$;

-- ---- 4. ler o catalogo -----------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.list_plan_catalog()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
    'trial_plan', (SELECT s.value_text FROM public.plan_settings s WHERE s.key = 'trial_plan'),
    'plans', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
          'plan', c.plan, 'name', c.name, 'sort', c.sort, 'on_sale', c.on_sale, 'version', c.version,
          'monthly_cents', c.monthly_cents, 'annual_cents', c.annual_cents, 'published_at', c.published_at,
          'features', COALESCE((SELECT jsonb_agg(f.feature ORDER BY f.feature) FROM public.plan_features f WHERE f.plan = c.plan), '[]'::jsonb),
          'limits', COALESCE((SELECT jsonb_object_agg(l.limit_key, l.value) FROM public.plan_limits l WHERE l.plan = c.plan), jsonb_build_object()))
        ORDER BY c.sort, c.plan)
      FROM public.plan_catalog c), '[]'::jsonb))
$function$;

-- ---- 5. permissoes ----------------------------------------------------------------------------------------------------------
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO tramo_app;
