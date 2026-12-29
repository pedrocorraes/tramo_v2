-- Desfaz a 017: a leitura do catalogo volta a ser a da 016 (sem os textos das funcoes).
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
