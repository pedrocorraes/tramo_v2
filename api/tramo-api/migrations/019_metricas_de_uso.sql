-- 019: metricas de uso e consumo por escritorio, e o limite de armazenamento (30/12/2026). Ver docs/METRICAS.md.
--
-- Tudo fica no schema app (fechado: o tramo_app so chama as funcoes), e e contado POR ESCRITORIO. De cada pessoa guarda-se
-- so a data do ultimo uso (app.usage_seen), sem historico do que ela fez.
--   usage_daily     pedidos, erros, acessos (visitas) e acoes por escritorio e dia (dia de Brasilia)
--   usage_screens   quantas vezes cada tela do app foi aberta
--   signup_visitors quantos navegadores abriram a tela de cadastro (um codigo ao acaso por navegador, sem dado pessoal)
--   storage_objects o tamanho de cada arquivo guardado e de quem e (a API mantem; uma conferencia diaria corrige)
-- A plataforma de cobranca (tramo-admin) busca os totais por POST /api/v1/integration/metrics, assinado.

CREATE TABLE app.usage_seen (
  user_id      uuid PRIMARY KEY,
  office_id    uuid NOT NULL REFERENCES public.offices (id) ON DELETE CASCADE,
  last_seen_at timestamptz NOT NULL
);
CREATE INDEX usage_seen_office_idx ON app.usage_seen (office_id);

CREATE TABLE app.usage_daily (
  office_id uuid NOT NULL REFERENCES public.offices (id) ON DELETE CASCADE,
  day       date NOT NULL,
  requests  integer NOT NULL DEFAULT 0,
  errors    integer NOT NULL DEFAULT 0,
  visits    integer NOT NULL DEFAULT 0,
  actions   integer NOT NULL DEFAULT 0,
  PRIMARY KEY (office_id, day)
);

CREATE TABLE app.usage_screens (
  office_id uuid NOT NULL REFERENCES public.offices (id) ON DELETE CASCADE,
  day       date NOT NULL,
  screen    text NOT NULL,
  views     integer NOT NULL DEFAULT 0,
  PRIMARY KEY (office_id, day, screen)
);

-- visitor e um codigo ao acaso gravado no navegador; day e o dia em que ele apareceu pela primeira vez
CREATE TABLE app.signup_visitors (
  visitor uuid PRIMARY KEY,
  day     date NOT NULL
);
CREATE INDEX signup_visitors_day_idx ON app.signup_visitors (day);

-- office_id sem chave estrangeira: o arquivo pode sobrar depois do dono
CREATE TABLE app.storage_objects (
  key       text PRIMARY KEY,
  office_id uuid,
  bytes     bigint NOT NULL
);
CREATE INDEX storage_objects_office_idx ON app.storage_objects (office_id);

CREATE TABLE app.platform_settings (
  key   text PRIMARY KEY,
  value integer NOT NULL
);

-- De qual escritorio e a pessoa: a equipe pelo perfil; o convidado pelo projeto em que entrou (nao conta como atividade).
CREATE OR REPLACE FUNCTION app.office_of_person(p_user uuid)
 RETURNS TABLE(office_id uuid, is_team boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY SELECT p.office_id, true FROM public.profiles p WHERE p.id = p_user AND p.office_id IS NOT NULL;
  IF NOT FOUND THEN
    RETURN QUERY SELECT g.office_id, false FROM public.project_guests g WHERE g.user_id = p_user ORDER BY g.created_at LIMIT 1;
  END IF;
END
$function$;

-- Um lote do que a API acumulou na memoria: uma linha por pessoa. Acesso novo = a pessoa estava parada ha mais de 30 minutos.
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
    actions integer, act_first_ms bigint, act_last_ms bigint, screens jsonb)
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
  END LOOP;
END
$function$;

CREATE OR REPLACE FUNCTION app.note_signup_visitors(p_ids jsonb)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  INSERT INTO app.signup_visitors (visitor, day)
  SELECT CAST(x.id AS uuid), (now() AT TIME ZONE 'America/Sao_Paulo')::date FROM jsonb_array_elements_text(p_ids) AS x(id)
  ON CONFLICT (visitor) DO NOTHING
$function$;

-- O dono de um arquivo pelo caminho "balde/<id do projeto ou da pessoa>...": os baldes comecam sempre por um desses ids.
CREATE OR REPLACE FUNCTION app.storage_owner(p_key text)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_text   text := substr(split_part(p_key, '/', 2), 1, 36);
  v_id     uuid;
  v_office uuid;
BEGIN
  IF length(v_text) <> 36 OR v_text ~* '[^0-9a-f-]' THEN
    RETURN NULL;
  END IF;
  BEGIN
    v_id := v_text::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN NULL;
  END;
  SELECT p.office_id INTO v_office FROM public.projects p WHERE p.id = v_id;
  IF v_office IS NULL THEN
    SELECT o.office_id INTO v_office FROM app.office_of_person(v_id) o;
  END IF;
  RETURN v_office;
END
$function$;

-- As gravacoes e exclusoes desde a ultima vez, na ordem em que aconteceram.
CREATE OR REPLACE FUNCTION app.record_storage(p_ops jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT e.value ->> 'op' AS op, e.value ->> 'key' AS key, CAST(e.value ->> 'bytes' AS bigint) AS bytes
             FROM jsonb_array_elements(p_ops) WITH ORDINALITY AS e(value, n) ORDER BY e.n
  LOOP
    IF r.op = 'put' THEN
      INSERT INTO app.storage_objects (key, office_id, bytes) VALUES (r.key, app.storage_owner(r.key), r.bytes)
      ON CONFLICT (key) DO UPDATE SET office_id = EXCLUDED.office_id, bytes = EXCLUDED.bytes;
    ELSIF r.op = 'del' THEN
      DELETE FROM app.storage_objects so WHERE so.key = r.key;
    ELSIF r.op = 'prefix' THEN
      DELETE FROM app.storage_objects so WHERE left(so.key, length(r.key)) = r.key;
    END IF;
  END LOOP;
END
$function$;

-- A conferencia diaria: a lista completa do que existe de verdade substitui a guardada. Tambem apaga o uso com mais de 25 meses.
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
END
$function$;

-- Margem e espaco do teste gratis, que o painel manda junto com o pedido do retrato. NULL mantem o que ha.
CREATE OR REPLACE FUNCTION app.set_storage_rules(p_percent integer, p_trial_gb integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF p_percent < 0 OR p_percent > 100 OR p_trial_gb < 0 OR p_trial_gb > 1000 THEN
    RAISE EXCEPTION 'margem ou espaco do teste fora da faixa' USING ERRCODE = '22023';
  END IF;
  INSERT INTO app.platform_settings (key, value)
  SELECT x.key, x.value FROM (VALUES ('storage_margin_percent', p_percent), ('trial_storage_gb', p_trial_gb)) AS x(key, value)
   WHERE x.value IS NOT NULL
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
END
$function$;

-- O limite de espaco (GB) de um plano ja resolvido por get_office_plan; NULL = sem limite. No teste gratis vale o numero
-- definido no painel (0 = sem limite), a nao ser que a propria licenca de teste ja traga um.
CREATE OR REPLACE FUNCTION app.storage_limit_gb(p_plan jsonb)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_gb    numeric;
  v_trial integer;
BEGIN
  v_gb := coalesce(CAST(p_plan ->> 'storage_gb_total' AS numeric), CAST(p_plan -> 'limits' ->> 'storage_gb' AS numeric));
  IF p_plan ->> 'status' = 'trial' THEN
    SELECT s.value INTO v_trial FROM app.platform_settings s WHERE s.key = 'trial_storage_gb';
    IF v_trial > 0 AND (v_gb IS NULL OR p_plan ->> 'source' = 'trial') THEN
      v_gb := v_trial;
    END IF;
  END IF;
  RETURN v_gb;
END
$function$;

-- Quanto o escritorio usa e quanto pode. p_project so vale para o convidado daquele projeto (ele nao tem escritorio proprio).
CREATE OR REPLACE FUNCTION app.storage_state(p_user uuid, p_project uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_office uuid;
  v_plan   jsonb;
  v_gb     numeric;
  v_margin integer;
  v_used   bigint;
BEGIN
  SELECT p.office_id INTO v_office FROM public.profiles p WHERE p.id = p_user;
  IF v_office IS NULL AND p_project IS NOT NULL THEN
    SELECT g.office_id INTO v_office FROM public.project_guests g WHERE g.user_id = p_user AND g.project_id = p_project LIMIT 1;
  END IF;
  IF v_office IS NULL THEN
    RETURN NULL;
  END IF;
  v_plan := public.get_office_plan(v_office);
  v_gb := app.storage_limit_gb(v_plan);
  SELECT s.value INTO v_margin FROM app.platform_settings s WHERE s.key = 'storage_margin_percent';
  SELECT coalesce(sum(so.bytes), 0) INTO v_used FROM app.storage_objects so WHERE so.office_id = v_office;
  RETURN jsonb_build_object('office_id', v_office, 'used_bytes', v_used,
    'limit_bytes', CASE WHEN v_gb IS NULL THEN NULL ELSE CAST(v_gb * 1073741824 AS bigint) END,
    'margin_percent', coalesce(v_margin, 5));
END
$function$;

-- O retrato de todos os escritorios para o painel da plataforma. Nada de nome de projeto, de cliente do escritorio ou valor:
-- so o Titular (contato), o plano, contagens e totais.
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
          FROM app.usage_screens s WHERE s.office_id = o.id AND s.day >= p_since)));
  END LOOP;
  RETURN jsonb_build_object('generated_at', now(), 'offices', v_offices,
    'signup_views', (SELECT coalesce(jsonb_agg(jsonb_build_object('day', v.day, 'views', v.views) ORDER BY v.day), '[]'::jsonb)
                       FROM (SELECT x.day, count(*) AS views FROM app.signup_visitors x WHERE x.day >= p_since GROUP BY x.day) v));
END
$function$;

REVOKE ALL ON FUNCTION app.office_of_person(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.record_usage(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.note_signup_visitors(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.storage_owner(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.record_storage(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.replace_storage(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.set_storage_rules(integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.storage_limit_gb(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.storage_state(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION app.metrics_export(date) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION app.record_usage(jsonb) TO tramo_app;
GRANT EXECUTE ON FUNCTION app.note_signup_visitors(jsonb) TO tramo_app;
GRANT EXECUTE ON FUNCTION app.record_storage(jsonb) TO tramo_app;
GRANT EXECUTE ON FUNCTION app.replace_storage(jsonb) TO tramo_app;
GRANT EXECUTE ON FUNCTION app.set_storage_rules(integer, integer) TO tramo_app;
GRANT EXECUTE ON FUNCTION app.storage_limit_gb(jsonb) TO tramo_app;
GRANT EXECUTE ON FUNCTION app.storage_state(uuid, uuid) TO tramo_app;
GRANT EXECUTE ON FUNCTION app.metrics_export(date) TO tramo_app;
