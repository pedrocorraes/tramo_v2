-- 021: quais requisicoes cada escritorio faz e quantos registros de cada tipo ele tem (01/01/2027). Ver docs/METRICAS.md.
--
-- usage_routes  requisicoes por escritorio, dia e rota ("GET /tasks/:id": sem ids, sem busca, sem corpo), por 90 dias
-- record_counts projetos, tarefas, lancamentos etc.: so quantidades, nunca nome ou valor

CREATE TABLE app.usage_routes (
  office_id uuid NOT NULL REFERENCES public.offices (id) ON DELETE CASCADE,
  day       date NOT NULL,
  route     text NOT NULL,
  requests  integer NOT NULL DEFAULT 0,
  errors    integer NOT NULL DEFAULT 0,
  PRIMARY KEY (office_id, day, route)
);

-- Um lote do que a API acumulou na memoria (como na 019), agora com as rotas.
CREATE OR REPLACE FUNCTION app.record_usage(p_batch jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r        record;
  s        record;
  v_office uuid;
  v_team   boolean;
  v_day    date;
  v_first  timestamptz;
  v_last   timestamptz;
  v_seen   timestamptz;
  v_visit  integer;
BEGIN
  FOR r IN SELECT * FROM jsonb_to_recordset(p_batch) AS x(u uuid, first_ms bigint, requests integer, errors integer,
    actions integer, act_first_ms bigint, act_last_ms bigint, screens jsonb, routes jsonb)
  LOOP
    v_office := NULL;
    SELECT o.office_id, o.is_team INTO v_office, v_team FROM app.office_of_person(r.u) o;
    IF v_office IS NULL THEN
      CONTINUE;
    END IF;
    v_day := (to_timestamp(r.first_ms / 1000.0) AT TIME ZONE 'America/Sao_Paulo')::date;
    v_visit := 0;
    IF v_team AND r.actions > 0 THEN
      v_first := to_timestamp(r.act_first_ms / 1000.0);
      v_last := to_timestamp(r.act_last_ms / 1000.0);
      SELECT us.last_seen_at INTO v_seen FROM app.usage_seen us WHERE us.user_id = r.u;
      IF NOT FOUND OR v_first - v_seen > interval '30 minutes' THEN
        v_visit := 1;
      END IF;
      INSERT INTO app.usage_seen AS us (user_id, office_id, last_seen_at) VALUES (r.u, v_office, v_last)
      ON CONFLICT (user_id) DO UPDATE SET office_id = EXCLUDED.office_id,
        last_seen_at = greatest(us.last_seen_at, EXCLUDED.last_seen_at);
    END IF;
    INSERT INTO app.usage_daily AS d (office_id, day, requests, errors, visits, actions)
    VALUES (v_office, v_day, r.requests, r.errors, v_visit, CASE WHEN v_team THEN r.actions ELSE 0 END)
    ON CONFLICT (office_id, day) DO UPDATE SET requests = d.requests + EXCLUDED.requests, errors = d.errors + EXCLUDED.errors,
      visits = d.visits + EXCLUDED.visits, actions = d.actions + EXCLUDED.actions;
    IF v_team AND r.screens IS NOT NULL THEN
      FOR s IN SELECT e.key AS screen, CAST(e.value AS integer) AS views FROM jsonb_each_text(r.screens) e
      LOOP
        INSERT INTO app.usage_screens AS t (office_id, day, screen, views) VALUES (v_office, v_day, s.screen, s.views)
        ON CONFLICT (office_id, day, screen) DO UPDATE SET views = t.views + EXCLUDED.views;
      END LOOP;
    END IF;
    -- a rota vale para todos (o convidado tambem pede), como requests em usage_daily
    IF r.routes IS NOT NULL THEN
      INSERT INTO app.usage_routes AS t (office_id, day, route, requests, errors)
      SELECT v_office, v_day, left(x.route, 160), x.n, x.e FROM jsonb_to_recordset(r.routes) AS x(route text, n integer, e integer)
      ON CONFLICT (office_id, day, route) DO UPDATE SET requests = t.requests + EXCLUDED.requests, errors = t.errors + EXCLUDED.errors;
    END IF;
  END LOOP;
END
$function$;

-- A conferencia diaria (como na 019), que agora tambem apaga o detalhe por rota com mais de 90 dias.
CREATE OR REPLACE FUNCTION app.replace_storage(p_items jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_limite date := ((now() - interval '25 months') AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  DELETE FROM app.storage_objects;
  INSERT INTO app.storage_objects (key, office_id, bytes)
  SELECT x.key, app.storage_owner(x.key), x.bytes FROM jsonb_to_recordset(p_items) AS x(key text, bytes bigint);
  DELETE FROM app.usage_daily WHERE day < v_limite;
  DELETE FROM app.usage_screens WHERE day < v_limite;
  DELETE FROM app.signup_visitors WHERE day < v_limite;
  -- o detalhe por rota so interessa no presente: 90 dias
  DELETE FROM app.usage_routes WHERE day < (now() AT TIME ZONE 'America/Sao_Paulo')::date - 90;
END
$function$;

-- Quantos registros de cada tipo o escritorio tem (total) e quantos entraram nos ultimos 30 dias (recent). So quantidades.
CREATE FUNCTION app.record_counts(p_office uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_object_agg(x.kind, jsonb_build_object('total', x.total, 'recent', x.recent)) FROM (
    SELECT 'projects' AS kind, count(*) AS total, count(*) FILTER (WHERE t.created_at > now() - interval '30 days') AS recent
      FROM public.projects t WHERE t.office_id = p_office
    UNION ALL SELECT 'tasks' AS kind, count(*) AS total, count(*) FILTER (WHERE t.created_at > now() - interval '30 days') AS recent
      FROM public.project_tasks t WHERE t.office_id = p_office
    UNION ALL SELECT 'transactions' AS kind, count(*) AS total, count(*) FILTER (WHERE t.created_at > now() - interval '30 days') AS recent
      FROM public.lancamentos t WHERE t.office_id = p_office
    UNION ALL SELECT 'clients' AS kind, count(*) AS total, count(*) FILTER (WHERE t.created_at > now() - interval '30 days') AS recent
      FROM public.clients t WHERE t.office_id = p_office
    UNION ALL SELECT 'briefings' AS kind, count(*) AS total, count(*) FILTER (WHERE t.created_at > now() - interval '30 days') AS recent
      FROM public.briefings t WHERE t.office_id = p_office
    UNION ALL SELECT 'proposals' AS kind, count(*) AS total, count(*) FILTER (WHERE t.created_at > now() - interval '30 days') AS recent
      FROM public.project_proposals t WHERE t.office_id = p_office
    UNION ALL SELECT 'quotes' AS kind, count(*) AS total, count(*) FILTER (WHERE t.created_at > now() - interval '30 days') AS recent
      FROM public.project_quotes t WHERE t.office_id = p_office
    UNION ALL SELECT 'suppliers' AS kind, count(*) AS total, count(*) FILTER (WHERE t.created_at > now() - interval '30 days') AS recent
      FROM public.suppliers t WHERE t.office_id = p_office
    UNION ALL SELECT 'meetings' AS kind, count(*) AS total, count(*) FILTER (WHERE t.created_at > now() - interval '30 days') AS recent
      FROM public.project_meetings t WHERE t.office_id = p_office
    UNION ALL SELECT 'hours' AS kind, count(*) AS total, count(*) FILTER (WHERE t.created_at > now() - interval '30 days') AS recent
      FROM public.task_time_logs t WHERE t.office_id = p_office
    UNION ALL SELECT 'comments' AS kind, count(*) AS total, count(*) FILTER (WHERE t.created_at > now() - interval '30 days') AS recent
      FROM public.task_comments t WHERE t.office_id = p_office
  ) x
$function$;

-- O retrato de todos os escritorios (como na 019), agora com routes e records.
CREATE OR REPLACE FUNCTION app.metrics_export(p_since date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  o         record;
  v_offices jsonb := '[]'::jsonb;
  v_owner   record;
  v_seen    timestamptz;
BEGIN
  FOR o IN SELECT f.id, f.name, f.created_at FROM public.offices f ORDER BY f.created_at
  LOOP
    v_owner := NULL;
    SELECT p.full_name AS name, p.email AS email, p.phone AS phone, u.email_confirmed_at AS confirmed_at,
           -- o que o Titular marcou nas caixinhas do cadastro (e-mails sobre o uso, novidades); NULL = a tela nao perguntou
           u.raw_user_meta_data ->> 'contact_consent' AS consent, u.raw_user_meta_data ->> 'contact_consent_at' AS consent_at,
           u.raw_user_meta_data ->> 'news_consent' AS news
      INTO v_owner
      FROM public.profiles p LEFT JOIN auth.users u ON u.id = p.id
     WHERE p.office_id = o.id AND p.role = 'owner' ORDER BY p.created_at LIMIT 1;
    IF NOT FOUND THEN
      CONTINUE;
    END IF;
    -- o ultimo uso: o que a API registrou ou, para o que veio antes, a ultima entrada com senha
    SELECT max(greatest(us.last_seen_at, u.last_sign_in_at)) INTO v_seen
      FROM public.profiles p
      LEFT JOIN app.usage_seen us ON us.user_id = p.id
      LEFT JOIN auth.users u ON u.id = p.id
     WHERE p.office_id = o.id;
    v_offices := v_offices || jsonb_build_array(jsonb_build_object(
      'office_id', o.id,
      'name', o.name,
      'created_at', o.created_at,
      'owner_name', coalesce(v_owner.name, ''),
      'owner_email', coalesce(v_owner.email, ''),
      'owner_phone', coalesce(v_owner.phone, ''),
      'email_confirmed', v_owner.confirmed_at IS NOT NULL,
      'owner_consent', v_owner.consent,
      'owner_consent_at', v_owner.consent_at,
      'owner_news', v_owner.news,
      'last_seen_at', v_seen,
      'plan', public.get_office_plan(o.id),
      'storage_limit_gb', app.storage_limit_gb(public.get_office_plan(o.id)),
      'users_total', (SELECT count(*) FROM public.profiles p WHERE p.office_id = o.id AND p.is_active IS NOT FALSE),
      'users_used_7d', (SELECT count(*) FROM public.profiles p
          LEFT JOIN app.usage_seen us ON us.user_id = p.id
          LEFT JOIN auth.users u ON u.id = p.id
         WHERE p.office_id = o.id AND p.is_active IS NOT FALSE
           AND greatest(us.last_seen_at, u.last_sign_in_at) > now() - interval '7 days'),
      'use_days', (SELECT count(*) FROM app.usage_daily d WHERE d.office_id = o.id AND d.actions > 0),
      'projects', (SELECT count(*) FROM public.projects x WHERE x.office_id = o.id),
      'clients', (SELECT count(*) FROM public.clients x WHERE x.office_id = o.id),
      'tasks', (SELECT count(*) FROM public.project_tasks x WHERE x.office_id = o.id),
      'transactions', (SELECT count(*) FROM public.lancamentos x WHERE x.office_id = o.id),
      'team_size', (SELECT count(*) FROM public.profiles p WHERE p.office_id = o.id),
      'storage', (SELECT coalesce(jsonb_object_agg(t.bucket, t.bytes), jsonb_build_object()) FROM
          (SELECT split_part(so.key, '/', 1) AS bucket, sum(so.bytes) AS bytes FROM app.storage_objects so
            WHERE so.office_id = o.id GROUP BY 1) t),
      'files', (SELECT count(*) FROM app.storage_objects so WHERE so.office_id = o.id),
      'days', (SELECT coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'requests', d.requests, 'errors', d.errors,
            'visits', d.visits, 'actions', d.actions) ORDER BY d.day), '[]'::jsonb)
          FROM app.usage_daily d WHERE d.office_id = o.id AND d.day >= p_since),
      'screens', (SELECT coalesce(jsonb_agg(jsonb_build_object('day', s.day, 'screen', s.screen, 'views', s.views)), '[]'::jsonb)
          FROM app.usage_screens s WHERE s.office_id = o.id AND s.day >= p_since),
      'routes', (SELECT coalesce(jsonb_agg(jsonb_build_object('day', t.day, 'route', t.route, 'requests', t.requests,
            'errors', t.errors)), '[]'::jsonb)
          FROM app.usage_routes t WHERE t.office_id = o.id AND t.day >= p_since),
      'records', app.record_counts(o.id)));
  END LOOP;
  RETURN jsonb_build_object('generated_at', now(), 'offices', v_offices,
    'signup_views', (SELECT coalesce(jsonb_agg(jsonb_build_object('day', v.day, 'views', v.views) ORDER BY v.day), '[]'::jsonb)
                       FROM (SELECT x.day, count(*) AS views FROM app.signup_visitors x WHERE x.day >= p_since GROUP BY x.day) v));
END
$function$;

REVOKE ALL ON TABLE app.usage_routes FROM PUBLIC, anon, authenticated, tramo_app;
REVOKE ALL ON FUNCTION app.record_counts(uuid) FROM PUBLIC, anon, authenticated;
