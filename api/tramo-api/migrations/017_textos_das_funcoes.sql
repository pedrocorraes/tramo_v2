-- 017_textos_das_funcoes: GET /api/v1/plans passa a trazer tambem o nome e o "o que e" de cada funcao, como estao no painel.
-- Eles chegam no evento catalog.published (catalog.features: lista de key, label e description) e ja ficam guardados em
-- license_events; aqui so muda a leitura (app.list_plan_catalog), que usa o ultimo evento aplicado. Evento de antes desta
-- versao nao traz a lista: features vem vazio e o app usa os textos dele.
-- Desfazer: 017_textos_das_funcoes.down.sql.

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
      FROM public.plan_catalog c), '[]'::jsonb),
    'features', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('key', t.f ->> 'key', 'label', left(t.f ->> 'label', 120),
          'description', left(COALESCE(t.f ->> 'description', ''), 400)) ORDER BY t.n)
      FROM (SELECT e.payload -> 'catalog' -> 'features' AS lista FROM public.license_events e
             WHERE e.event_type = 'catalog.published' AND e.result = 'applied'
             ORDER BY e.occurred_at DESC, e.received_at DESC LIMIT 1) u
      CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(u.lista) = 'array' THEN u.lista ELSE '[]'::jsonb END)
        WITH ORDINALITY AS t(f, n)
      WHERE jsonb_typeof(t.f -> 'key') = 'string' AND btrim(COALESCE(t.f ->> 'label', '')) <> ''), '[]'::jsonb))
$function$;
