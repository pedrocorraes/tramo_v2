-- 030: o que o escritorio fez na tela da assinatura (docs/METRICAS.md). Desfaz: 030_visita_assinatura.down.sql.

-- Uma linha por escritorio: a visita mais longa, quantas vezes abriu e se chegou a escolher algo. Sem chave para
-- office_usage de proposito: a visita pode chegar antes de o painel ter o retrato do escritorio.
CREATE TABLE office_checkout_views (
  office_id   uuid PRIMARY KEY,
  first_at    timestamptz NOT NULL DEFAULT now(),
  last_at     timestamptz NOT NULL DEFAULT now(),
  visits      integer NOT NULL DEFAULT 1,
  max_seconds integer NOT NULL DEFAULT 0 CHECK (max_seconds BETWEEN 0 AND 86400),
  -- a primeira vez que escolheu plano, forma de pagar, cupom ou aceitou os termos
  chose_at    timestamptz
);

-- Ate quantos segundos na tela e "so olhou"; acima disso, "analisou".
ALTER TABLE usage_settings ADD COLUMN glance_seconds integer NOT NULL DEFAULT 5 CHECK (glance_seconds BETWEEN 1 AND 120);

-- O nivel mais adiantado a que o escritorio chegou, para as listas do painel. p_had_checkout e p_saw_plans vem da vista
-- office_overview: contratou e nao pagou; abriu a tela Planos ou o botao Assinar.
CREATE FUNCTION usage_checkout(p_office uuid, p_had_checkout boolean, p_saw_plans boolean, p_phase text) RETURNS jsonb
LANGUAGE sql STABLE AS $function$
  SELECT jsonb_build_object(
    'checkout', CASE
      WHEN p_had_checkout AND p_phase <> 'subscriber' THEN 'unpaid'
      WHEN v.chose_at IS NOT NULL THEN 'started'
      WHEN v.max_seconds > s.glance_seconds THEN 'analyzed'
      WHEN v.office_id IS NOT NULL THEN 'glanced'
      WHEN p_saw_plans THEN 'plans'
      ELSE '' END,
    'checkout_seconds', v.max_seconds,
    'checkout_visits', COALESCE(v.visits, 0),
    'checkout_at', v.last_at)
  FROM usage_settings s LEFT JOIN office_checkout_views v ON v.office_id = p_office
  WHERE s.id = 1
$function$;
