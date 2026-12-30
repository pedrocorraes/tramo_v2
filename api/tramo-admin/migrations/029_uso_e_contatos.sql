-- 029: uso do sistema, consumo por escritorio e contatos (30/12/2026). Ver docs/METRICAS.md.
--
-- O painel busca de hora em hora o retrato de cada escritorio na API do app (POST /integration/metrics, assinado) e guarda
-- aqui. A vista office_overview diz em que fase cada um esta, onde parou, o interesse e a saude: e a unica regra, para
-- todas as telas mostrarem o mesmo numero.

CREATE TABLE usage_settings (
  id                     integer PRIMARY KEY CHECK (id = 1),
  -- sem ninguem usar por este tanto de dias, o escritorio aparece como inativo
  inactive_days          integer NOT NULL DEFAULT 7 CHECK (inactive_days BETWEEN 1 AND 90),
  -- assinante sem acesso por este tanto de dias fica em risco
  risk_days              integer NOT NULL DEFAULT 14 CHECK (risk_days BETWEEN 1 AND 180),
  -- o envio de arquivo so e recusado acima do limite do plano mais esta margem (vai para a API do app)
  storage_margin_percent integer NOT NULL DEFAULT 5 CHECK (storage_margin_percent BETWEEN 0 AND 100),
  -- espaco de arquivos de quem esta no teste gratis, em GB (0 = sem limite; vai para a API do app)
  trial_storage_gb       integer NOT NULL DEFAULT 1 CHECK (trial_storage_gb BETWEEN 0 AND 1000),
  -- quanto vale um sabado, domingo ou feriado nas contas de uso: 0 = nao conta, 100 = conta como dia util
  offday_weight_percent  integer NOT NULL DEFAULT 0 CHECK (offday_weight_percent BETWEEN 0 AND 100),
  synced_at              timestamptz,
  sync_error             text NOT NULL DEFAULT '',
  updated_at             timestamptz,
  updated_by             text
);
INSERT INTO usage_settings (id) VALUES (1);

CREATE TABLE office_usage (
  office_id           uuid PRIMARY KEY,
  name                text NOT NULL,
  owner_name          text NOT NULL DEFAULT '',
  owner_email         text NOT NULL DEFAULT '',
  owner_phone         text NOT NULL DEFAULT '',
  created_at          timestamptz NOT NULL,
  email_confirmed     boolean NOT NULL DEFAULT false,
  -- as caixinhas do cadastro: e-mails sobre o uso (obrigatoria) e novidades (opcional); NULL = a tela nao perguntou
  contact_consent     boolean,
  contact_consent_at  timestamptz,
  news_consent        boolean,
  last_seen_at        timestamptz,
  license_source      text NOT NULL DEFAULT '',
  effective_status    text NOT NULL DEFAULT '',
  managed_by          text NOT NULL DEFAULT '',
  plan_code           text NOT NULL DEFAULT '',
  plan_name           text NOT NULL DEFAULT '',
  trial_ends_at       timestamptz,
  users_total         integer NOT NULL DEFAULT 0,
  users_max           integer,
  users_used_7d       integer NOT NULL DEFAULT 0,
  team_size           integer NOT NULL DEFAULT 0,
  use_days            integer NOT NULL DEFAULT 0,
  projects            integer NOT NULL DEFAULT 0,
  clients             integer NOT NULL DEFAULT 0,
  tasks               integer NOT NULL DEFAULT 0,
  transactions        integer NOT NULL DEFAULT 0,
  files               integer NOT NULL DEFAULT 0,
  storage_bytes       bigint NOT NULL DEFAULT 0,
  storage_limit_bytes bigint,
  storage             jsonb NOT NULL DEFAULT jsonb_build_object(),
  synced_at           timestamptz NOT NULL
);

CREATE TABLE office_usage_days (
  office_id uuid NOT NULL REFERENCES office_usage (office_id) ON DELETE CASCADE,
  day       date NOT NULL,
  requests  integer NOT NULL DEFAULT 0,
  errors    integer NOT NULL DEFAULT 0,
  visits    integer NOT NULL DEFAULT 0,
  actions   integer NOT NULL DEFAULT 0,
  PRIMARY KEY (office_id, day)
);

CREATE TABLE office_usage_screens (
  office_id uuid NOT NULL REFERENCES office_usage (office_id) ON DELETE CASCADE,
  day       date NOT NULL,
  screen    text NOT NULL,
  views     integer NOT NULL DEFAULT 0,
  PRIMARY KEY (office_id, day, screen)
);

CREATE TABLE signup_view_days (
  day   date PRIMARY KEY,
  views integer NOT NULL DEFAULT 0
);

-- As anotacoes ficam mesmo que o escritorio saia do app (por isso sem chave estrangeira).
CREATE TABLE office_contacts (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  office_id uuid NOT NULL,
  at        timestamptz NOT NULL DEFAULT now(),
  by_user   text NOT NULL,
  channel   text NOT NULL CHECK (channel IN ('email', 'phone', 'other')),
  subject   text NOT NULL DEFAULT '',
  result    text NOT NULL CHECK (result IN ('sent', 'no_answer', 'answered', 'interested', 'not_interested', 'other')),
  next_at   date,
  -- um contato novo encerra o retorno marcado nos anteriores
  next_done boolean NOT NULL DEFAULT false,
  note      text NOT NULL DEFAULT '' CHECK (length(note) <= 1000)
);
CREATE INDEX office_contacts_office_idx ON office_contacts (office_id, id);
CREATE INDEX office_contacts_next_idx ON office_contacts (next_at) WHERE next_at IS NOT NULL AND NOT next_done;

-- Quem pediu para nao ser procurado.
CREATE TABLE office_contact_blocks (
  office_id uuid PRIMARY KEY,
  by_user   text NOT NULL,
  at        timestamptz NOT NULL DEFAULT now()
);

-- Quem pediu para parar so as novidades (os e-mails sobre a conta continuam).
CREATE TABLE office_news_optouts (
  office_id uuid PRIMARY KEY,
  by_user   text NOT NULL,
  at        timestamptz NOT NULL DEFAULT now()
);

-- Por que o cliente cancelou (pergunta opcional na tela da assinatura).
ALTER TABLE subscriptions ADD COLUMN customer_reason text NOT NULL DEFAULT ''
  CHECK (customer_reason IN ('', 'price', 'not_using', 'missing_feature', 'difficult', 'competitor', 'closing', 'other'));
ALTER TABLE subscriptions ADD COLUMN customer_reason_note text NOT NULL DEFAULT '' CHECK (length(customer_reason_note) <= 500);

-- Feriados e recessos alem dos nacionais (que o banco calcula): municipais, estaduais, recesso de fim de ano.
CREATE TABLE usage_holidays (
  id        integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  first_day date NOT NULL,
  last_day  date NOT NULL,
  name      text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  CHECK (last_day >= first_day AND last_day - first_day <= 60)
);

-- Domingo de Pascoa (algoritmo de Meeus), de onde saem o Carnaval, a Sexta-feira Santa e o Corpus Christi.
CREATE FUNCTION usage_easter(p_year integer) RETURNS date LANGUAGE plpgsql IMMUTABLE AS $function$
DECLARE
  a integer := mod(p_year, 19);
  b integer := p_year / 100;
  c integer := mod(p_year, 100);
  h integer;
  l integer;
  m integer;
BEGIN
  h := mod(19 * a + b - b / 4 - (b - (b + 8) / 25 + 1) / 3 + 15, 30);
  l := mod(32 + 2 * mod(b, 4) + 2 * (c / 4) - h - mod(c, 4), 7);
  m := (a + 11 * h + 22 * l) / 451;
  RETURN make_date(p_year, (h + l - 7 * m + 114) / 31, mod(h + l - 7 * m + 114, 31) + 1);
END
$function$;

-- O nome do feriado ou recesso daquele dia; NULL se for um dia comum. Carnaval e Corpus Christi entram.
CREATE FUNCTION usage_holiday_name(p_day date) RETURNS text LANGUAGE sql STABLE AS $function$
  SELECT COALESCE(
    (SELECT h.name FROM usage_holidays h WHERE p_day BETWEEN h.first_day AND h.last_day ORDER BY h.id LIMIT 1),
    CASE to_char(p_day, 'MM-DD')
      WHEN '01-01' THEN 'Confraternização Universal'
      WHEN '04-21' THEN 'Tiradentes'
      WHEN '05-01' THEN 'Dia do Trabalho'
      WHEN '09-07' THEN 'Independência'
      WHEN '10-12' THEN 'Nossa Senhora Aparecida'
      WHEN '11-02' THEN 'Finados'
      WHEN '11-15' THEN 'Proclamação da República'
      WHEN '11-20' THEN 'Consciência Negra'
      WHEN '12-25' THEN 'Natal'
    END,
    CASE p_day - usage_easter(CAST(EXTRACT(YEAR FROM p_day) AS integer))
      WHEN -48 THEN 'Carnaval'
      WHEN -47 THEN 'Carnaval'
      WHEN -2 THEN 'Sexta-feira Santa'
      WHEN 60 THEN 'Corpus Christi'
    END)
$function$;

-- Quanto o dia vale nas contas de uso: 1 = dia util; fim de semana e feriado valem o peso definido no painel.
CREATE FUNCTION usage_day_weight(p_day date) RETURNS numeric LANGUAGE sql STABLE AS $function$
  SELECT CASE WHEN EXTRACT(ISODOW FROM p_day) IN (6, 7) OR usage_holiday_name(p_day) IS NOT NULL
    THEN (SELECT s.offday_weight_percent FROM usage_settings s WHERE s.id = 1) / 100.0
    ELSE 1.0 END
$function$;

CREATE VIEW office_overview AS
WITH cal AS (
  -- os ultimos 400 dias, cada um com o seu peso (calculado uma vez para todos os escritorios)
  SELECT x.day, usage_day_weight(x.day) AS weight
  FROM (SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date - n AS day FROM generate_series(0, 399) AS n) x
),
k AS (
  SELECT s.inactive_days, s.risk_days, t.today,
    (SELECT sum(weight) FROM cal WHERE cal.day > t.today - 30) AS workdays_30,
    (SELECT sum(weight) FROM cal WHERE cal.day > t.today - 60 AND cal.day <= t.today - 30) AS workdays_prev_30,
    (SELECT sum(weight) FROM cal WHERE cal.day > t.today - 7) AS workdays_7
  FROM usage_settings s, (SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS today) t
  WHERE s.id = 1
),
base AS (
  SELECT o.*, c.id AS customer_id, s.id AS subscription_id, COALESCE(s.status, '') AS subscription_status,
    COALESCE(s.cancel_at_period_end, false) AS cancel_at_period_end, s.canceled_at,
    CASE WHEN s.cycle = 'annual' THEN round(s.price_cents / 12.0)::bigint ELSE COALESCE(s.price_cents, 0) END AS monthly_cents,
    pl.name AS subscription_plan,
    EXISTS (SELECT 1 FROM invoices i WHERE i.customer_id = c.id AND i.status IN ('paid', 'refunded', 'partially_refunded')) AS has_paid,
    EXISTS (SELECT 1 FROM subscriptions x WHERE x.customer_id = c.id AND (x.status = 'pending' OR x.cancel_reason = 'checkout_expired'))
      AS had_checkout,
    EXISTS (SELECT 1 FROM invoices i WHERE i.customer_id = c.id AND i.kind = 'renewal' AND i.status IN ('pending', 'overdue')
      AND i.due_date <= k.today + 7) AS renewal_open,
    (EXISTS (SELECT 1 FROM management_links m WHERE m.customer_id = c.id)
      OR EXISTS (SELECT 1 FROM office_usage_screens v WHERE v.office_id = o.office_id AND v.screen IN ('/planos', '/assinatura')))
      AS saw_plans,
    COALESCE(o.trial_ends_at, c.trial_ends_at, o.created_at + interval '30 days') AS trial_end,
    d.visits_30, d.days_7, d.requests_30, d.errors_30, d.work_visits_30, d.work_visits_prev_30,
    -- dias (pelo peso) desde o ultimo uso: fim de semana e feriado nao deixam ninguem "parado"
    CASE WHEN o.last_seen_at IS NULL THEN NULL ELSE
      COALESCE((SELECT sum(cal.weight) FROM cal WHERE cal.day > (o.last_seen_at AT TIME ZONE 'America/Sao_Paulo')::date), 0)
    END AS idle_days,
    lc.last_contact_at, (b.office_id IS NOT NULL) AS no_contact,
    (nx.office_id IS NOT NULL) AS news_stopped,
    k.inactive_days, k.risk_days, k.today, k.workdays_30, k.workdays_prev_30, k.workdays_7
  FROM office_usage o
  CROSS JOIN k
  LEFT JOIN customers c ON c.office_id = o.office_id
  LEFT JOIN LATERAL (SELECT * FROM subscriptions x WHERE x.customer_id = c.id
     ORDER BY (x.status IN ('active', 'past_due', 'suspended')) DESC, x.id DESC LIMIT 1) s ON true
  LEFT JOIN plans pl ON pl.id = s.plan_id
  LEFT JOIN LATERAL (SELECT
     COALESCE(sum(u.visits) FILTER (WHERE u.day > k.today - 30), 0)::integer AS visits_30,
     COALESCE(sum(u.visits * c2.weight) FILTER (WHERE u.day > k.today - 30), 0) AS work_visits_30,
     COALESCE(sum(u.visits * c2.weight) FILTER (WHERE u.day <= k.today - 30 AND u.day > k.today - 60), 0) AS work_visits_prev_30,
     COALESCE(count(*) FILTER (WHERE u.day > k.today - 7 AND u.actions > 0), 0)::integer AS days_7,
     COALESCE(sum(u.requests) FILTER (WHERE u.day > k.today - 30), 0)::bigint AS requests_30,
     COALESCE(sum(u.errors) FILTER (WHERE u.day > k.today - 30), 0)::bigint AS errors_30
     FROM office_usage_days u LEFT JOIN cal c2 ON c2.day = u.day WHERE u.office_id = o.office_id) d ON true
  LEFT JOIN LATERAL (SELECT max(x.at) AS last_contact_at FROM office_contacts x WHERE x.office_id = o.office_id) lc ON true
  LEFT JOIN office_contact_blocks b ON b.office_id = o.office_id
  LEFT JOIN office_news_optouts nx ON nx.office_id = o.office_id
),
phased AS (
  SELECT base.*,
    CASE
      WHEN managed_by = 'manual' THEN 'courtesy'
      WHEN subscription_status IN ('active', 'past_due', 'suspended') THEN 'subscriber'
      WHEN has_paid THEN 'canceled'
      WHEN license_source = 'license' AND effective_status IN ('active', 'past_due') THEN 'subscriber'
      WHEN trial_end > now() AND (email_confirmed OR created_at > now() - interval '48 hours') THEN 'trial'
      ELSE 'not_converted'
    END AS phase
  FROM base
),
judged AS (
  SELECT phased.*,
    CASE WHEN last_seen_at IS NULL THEN 'never'
         WHEN idle_days < inactive_days THEN 'active'
         ELSE 'inactive' END AS activity,
    ((projects > 0)::integer + (clients > 0)::integer + (tasks > 0)::integer + (team_size > 1)::integer + (transactions > 0)::integer)
      AS steps,
    -- caiu pela metade, comparando a media por dia util dos dois periodos
    (work_visits_prev_30 >= 4 AND workdays_30 > 0 AND workdays_prev_30 > 0
      AND work_visits_30 / workdays_30 * 2 < work_visits_prev_30 / workdays_prev_30) AS usage_drop,
    (storage_limit_bytes > 0 AND storage_bytes * 100 >= storage_limit_bytes * 80) AS storage_near,
    (users_max >= 5 AND users_total * 100 >= users_max * 80) AS users_near
  FROM phased
),
reasoned AS (
  SELECT judged.*,
    array_remove(ARRAY[
      CASE WHEN phase = 'subscriber' AND (last_seen_at IS NULL OR idle_days >= risk_days) THEN 'no_access' END,
      CASE WHEN phase = 'subscriber' AND subscription_status IN ('past_due', 'suspended') THEN 'payment_late' END,
      CASE WHEN phase = 'subscriber' AND cancel_at_period_end THEN 'cancel_requested' END
    ], NULL) AS risk_reasons,
    array_remove(ARRAY[
      CASE WHEN phase = 'subscriber' AND usage_drop THEN 'usage_drop' END,
      CASE WHEN phase = 'subscriber' AND storage_near THEN 'storage' END,
      CASE WHEN phase = 'subscriber' AND users_near THEN 'users' END,
      CASE WHEN phase = 'subscriber' AND renewal_open THEN 'renewal_unpaid' END
    ], NULL) AS attention_reasons
  FROM judged
)
SELECT reasoned.*,
  CASE WHEN phase <> 'subscriber' THEN ''
       WHEN cardinality(risk_reasons) > 0 THEN 'risk'
       WHEN cardinality(attention_reasons) > 0 THEN 'attention'
       ELSE 'healthy' END AS health,
  CASE WHEN phase <> 'trial' THEN ''
       -- "usou em 3 dias da semana"; numa semana curta, menos dias bastam
       WHEN (days_7 >= GREATEST(1, LEAST(3, floor(workdays_7))) AND projects > 0) OR saw_plans THEN 'hot'
       WHEN last_seen_at IS NULL OR idle_days >= inactive_days THEN 'cold'
       ELSE 'warm' END AS interest,
  CASE WHEN phase <> 'not_converted' THEN ''
       WHEN had_checkout THEN 'payment_generated'
       WHEN saw_plans THEN 'saw_plans'
       WHEN NOT email_confirmed THEN 'email_unconfirmed'
       WHEN last_seen_at IS NULL THEN 'never_used'
       WHEN projects = 0 THEN 'no_project'
       ELSE 'no_plans_view' END AS stopped_at,
  GREATEST(0, ceil(EXTRACT(EPOCH FROM trial_end - now()) / 86400.0))::integer AS days_left,
  GREATEST(0, floor(EXTRACT(EPOCH FROM now() - trial_end) / 86400.0))::integer AS days_since_end,
  round(requests_30 / GREATEST(1, LEAST(30, today - (created_at AT TIME ZONE 'America/Sao_Paulo')::date + 1))::numeric)::bigint
    AS requests_per_day,
  (projects + clients + tasks + transactions) AS records,
  -- quanto a media de acessos por dia util mudou, em %, dos 30 dias anteriores para os ultimos 30; NULL = sem base
  CASE WHEN work_visits_prev_30 > 0 AND workdays_30 > 0 AND workdays_prev_30 > 0
    THEN round((work_visits_30 / workdays_30 / (work_visits_prev_30 / workdays_prev_30) - 1) * 100)::integer END
    AS usage_change
FROM reasoned;

-- Os textos de contato (editaveis em E-mails, como os da cobranca).
INSERT INTO email_templates (kind, label, sent_when, variables, sample, subject, html, default_subject, default_html) VALUES
  ('contact_welcome', 'Contato: boas-vindas', 'Quando você escreve pelo painel a quem acabou de começar o teste.',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"escritorio","format":"text"},{"name":"responsavel","label":"Primeiro nome de quem recebe o e-mail","source":"responsavel","format":"text"},{"name":"recado","label":"Recado escrito na hora do envio (pode ficar vazio)","source":"recado","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"}]' AS jsonb), CAST('{"escritorio":"Estúdio Exemplo Arquitetura","responsavel":"Maria","recado":""}' AS jsonb),
   'Boas-vindas ao Tramo', ('<' || chr(33) || 'doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tramo</title>
</head>
<body style="margin:0;padding:0;background:#eef1f3;font-family:Arial,Helvetica,sans-serif;color:#1c2428;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f3;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
<tr><td style="background:#0c1317;padding:18px 28px;font-size:20px;font-weight:bold;letter-spacing:2px;color:#ffffff;">TRAMO</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Boas-vindas ao Tramo</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Que bom ter o escritório <strong>{{escritorio}}</strong> com a gente.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Se quiser, mostro em poucos minutos como organizar o primeiro projeto.</p>{{#if recado}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{recado}}</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">É só responder este e-mail.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}<br>Se preferir não receber este tipo de mensagem, responda avisando.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'Boas-vindas ao Tramo', ('<' || chr(33) || 'doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tramo</title>
</head>
<body style="margin:0;padding:0;background:#eef1f3;font-family:Arial,Helvetica,sans-serif;color:#1c2428;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f3;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
<tr><td style="background:#0c1317;padding:18px 28px;font-size:20px;font-weight:bold;letter-spacing:2px;color:#ffffff;">TRAMO</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Boas-vindas ao Tramo</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Que bom ter o escritório <strong>{{escritorio}}</strong> com a gente.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Se quiser, mostro em poucos minutos como organizar o primeiro projeto.</p>{{#if recado}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{recado}}</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">É só responder este e-mail.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}<br>Se preferir não receber este tipo de mensagem, responda avisando.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>')),
  ('contact_first_project', 'Contato: ajuda no primeiro projeto', 'Quando você escreve pelo painel a quem ainda não criou um projeto.',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"escritorio","format":"text"},{"name":"responsavel","label":"Primeiro nome de quem recebe o e-mail","source":"responsavel","format":"text"},{"name":"recado","label":"Recado escrito na hora do envio (pode ficar vazio)","source":"recado","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"}]' AS jsonb), CAST('{"escritorio":"Estúdio Exemplo Arquitetura","responsavel":"Maria","recado":""}' AS jsonb),
   'Posso ajudar com o primeiro projeto?', ('<' || chr(33) || 'doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tramo</title>
</head>
<body style="margin:0;padding:0;background:#eef1f3;font-family:Arial,Helvetica,sans-serif;color:#1c2428;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f3;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
<tr><td style="background:#0c1317;padding:18px 28px;font-size:20px;font-weight:bold;letter-spacing:2px;color:#ffffff;">TRAMO</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Posso ajudar com o primeiro projeto?</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Vi que o escritório <strong>{{escritorio}}</strong> ainda não criou o primeiro projeto.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Comece por um projeto que já está em andamento: cadastre o cliente, crie o projeto e escolha um modelo de etapas. Se travar em algum passo, eu ajudo.</p>{{#if recado}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{recado}}</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">É só responder este e-mail.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}<br>Se preferir não receber este tipo de mensagem, responda avisando.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'Posso ajudar com o primeiro projeto?', ('<' || chr(33) || 'doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tramo</title>
</head>
<body style="margin:0;padding:0;background:#eef1f3;font-family:Arial,Helvetica,sans-serif;color:#1c2428;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f3;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
<tr><td style="background:#0c1317;padding:18px 28px;font-size:20px;font-weight:bold;letter-spacing:2px;color:#ffffff;">TRAMO</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Posso ajudar com o primeiro projeto?</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Vi que o escritório <strong>{{escritorio}}</strong> ainda não criou o primeiro projeto.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Comece por um projeto que já está em andamento: cadastre o cliente, crie o projeto e escolha um modelo de etapas. Se travar em algum passo, eu ajudo.</p>{{#if recado}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{recado}}</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">É só responder este e-mail.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}<br>Se preferir não receber este tipo de mensagem, responda avisando.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>')),
  ('contact_trial_ending', 'Contato: teste acabando', 'Quando você escreve pelo painel a quem está perto do fim do teste.',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"escritorio","format":"text"},{"name":"responsavel","label":"Primeiro nome de quem recebe o e-mail","source":"responsavel","format":"text"},{"name":"recado","label":"Recado escrito na hora do envio (pode ficar vazio)","source":"recado","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"}]' AS jsonb), CAST('{"escritorio":"Estúdio Exemplo Arquitetura","responsavel":"Maria","recado":""}' AS jsonb),
   'Seu teste do Tramo está terminando', ('<' || chr(33) || 'doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tramo</title>
</head>
<body style="margin:0;padding:0;background:#eef1f3;font-family:Arial,Helvetica,sans-serif;color:#1c2428;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f3;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
<tr><td style="background:#0c1317;padding:18px 28px;font-size:20px;font-weight:bold;letter-spacing:2px;color:#ffffff;">TRAMO</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Seu teste do Tramo está terminando</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O teste do escritório <strong>{{escritorio}}</strong> está perto do fim.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Ficou alguma dúvida sobre os planos ou sobre como usar alguma parte? Posso ajudar antes de o teste acabar.</p>{{#if recado}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{recado}}</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">É só responder este e-mail.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}<br>Se preferir não receber este tipo de mensagem, responda avisando.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'Seu teste do Tramo está terminando', ('<' || chr(33) || 'doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tramo</title>
</head>
<body style="margin:0;padding:0;background:#eef1f3;font-family:Arial,Helvetica,sans-serif;color:#1c2428;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f3;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
<tr><td style="background:#0c1317;padding:18px 28px;font-size:20px;font-weight:bold;letter-spacing:2px;color:#ffffff;">TRAMO</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Seu teste do Tramo está terminando</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O teste do escritório <strong>{{escritorio}}</strong> está perto do fim.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Ficou alguma dúvida sobre os planos ou sobre como usar alguma parte? Posso ajudar antes de o teste acabar.</p>{{#if recado}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{recado}}</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">É só responder este e-mail.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}<br>Se preferir não receber este tipo de mensagem, responda avisando.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>')),
  ('contact_trial_ended', 'Contato: teste encerrado', 'Quando você escreve pelo painel a quem não assinou depois do teste.',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"escritorio","format":"text"},{"name":"responsavel","label":"Primeiro nome de quem recebe o e-mail","source":"responsavel","format":"text"},{"name":"recado","label":"Recado escrito na hora do envio (pode ficar vazio)","source":"recado","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"}]' AS jsonb), CAST('{"escritorio":"Estúdio Exemplo Arquitetura","responsavel":"Maria","recado":""}' AS jsonb),
   'Ficou faltando alguma coisa?', ('<' || chr(33) || 'doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tramo</title>
</head>
<body style="margin:0;padding:0;background:#eef1f3;font-family:Arial,Helvetica,sans-serif;color:#1c2428;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f3;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
<tr><td style="background:#0c1317;padding:18px 28px;font-size:20px;font-weight:bold;letter-spacing:2px;color:#ffffff;">TRAMO</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Ficou faltando alguma coisa?</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O teste do escritório <strong>{{escritorio}}</strong> terminou e a assinatura não foi feita.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Quero entender o que faltou. O que você cadastrou continua guardado.</p>{{#if recado}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{recado}}</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">É só responder este e-mail.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}<br>Se preferir não receber este tipo de mensagem, responda avisando.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'Ficou faltando alguma coisa?', ('<' || chr(33) || 'doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tramo</title>
</head>
<body style="margin:0;padding:0;background:#eef1f3;font-family:Arial,Helvetica,sans-serif;color:#1c2428;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f3;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
<tr><td style="background:#0c1317;padding:18px 28px;font-size:20px;font-weight:bold;letter-spacing:2px;color:#ffffff;">TRAMO</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Ficou faltando alguma coisa?</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O teste do escritório <strong>{{escritorio}}</strong> terminou e a assinatura não foi feita.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Quero entender o que faltou. O que você cadastrou continua guardado.</p>{{#if recado}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{recado}}</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">É só responder este e-mail.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}<br>Se preferir não receber este tipo de mensagem, responda avisando.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>')),
  ('contact_payment_pending', 'Contato: pagamento pendente', 'Quando você escreve pelo painel a quem gerou o pagamento e não pagou.',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"escritorio","format":"text"},{"name":"responsavel","label":"Primeiro nome de quem recebe o e-mail","source":"responsavel","format":"text"},{"name":"recado","label":"Recado escrito na hora do envio (pode ficar vazio)","source":"recado","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"}]' AS jsonb), CAST('{"escritorio":"Estúdio Exemplo Arquitetura","responsavel":"Maria","recado":""}' AS jsonb),
   'Seu pagamento não foi concluído', ('<' || chr(33) || 'doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tramo</title>
</head>
<body style="margin:0;padding:0;background:#eef1f3;font-family:Arial,Helvetica,sans-serif;color:#1c2428;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f3;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
<tr><td style="background:#0c1317;padding:18px 28px;font-size:20px;font-weight:bold;letter-spacing:2px;color:#ffffff;">TRAMO</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Seu pagamento não foi concluído</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Vimos que o pagamento do plano do escritório <strong>{{escritorio}}</strong> não foi concluído.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Se algo deu errado na hora de pagar, posso gerar um novo link ou indicar outra forma de pagamento.</p>{{#if recado}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{recado}}</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">É só responder este e-mail.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}<br>Se preferir não receber este tipo de mensagem, responda avisando.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'Seu pagamento não foi concluído', ('<' || chr(33) || 'doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tramo</title>
</head>
<body style="margin:0;padding:0;background:#eef1f3;font-family:Arial,Helvetica,sans-serif;color:#1c2428;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f3;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
<tr><td style="background:#0c1317;padding:18px 28px;font-size:20px;font-weight:bold;letter-spacing:2px;color:#ffffff;">TRAMO</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Seu pagamento não foi concluído</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Vimos que o pagamento do plano do escritório <strong>{{escritorio}}</strong> não foi concluído.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Se algo deu errado na hora de pagar, posso gerar um novo link ou indicar outra forma de pagamento.</p>{{#if recado}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{recado}}</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">É só responder este e-mail.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}<br>Se preferir não receber este tipo de mensagem, responda avisando.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>')),
  ('contact_miss_you', 'Contato: sem acesso há um tempo', 'Quando você escreve pelo painel a um assinante que parou de acessar.',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"escritorio","format":"text"},{"name":"responsavel","label":"Primeiro nome de quem recebe o e-mail","source":"responsavel","format":"text"},{"name":"recado","label":"Recado escrito na hora do envio (pode ficar vazio)","source":"recado","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"}]' AS jsonb), CAST('{"escritorio":"Estúdio Exemplo Arquitetura","responsavel":"Maria","recado":""}' AS jsonb),
   'Sentimos sua falta no Tramo', ('<' || chr(33) || 'doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tramo</title>
</head>
<body style="margin:0;padding:0;background:#eef1f3;font-family:Arial,Helvetica,sans-serif;color:#1c2428;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f3;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
<tr><td style="background:#0c1317;padding:18px 28px;font-size:20px;font-weight:bold;letter-spacing:2px;color:#ffffff;">TRAMO</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Sentimos sua falta no Tramo</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Faz um tempo que o escritório <strong>{{escritorio}}</strong> não acessa o Tramo.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Aconteceu alguma coisa que atrapalhou o uso? Quero ajudar a resolver.</p>{{#if recado}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{recado}}</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">É só responder este e-mail.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}<br>Se preferir não receber este tipo de mensagem, responda avisando.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'Sentimos sua falta no Tramo', ('<' || chr(33) || 'doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tramo</title>
</head>
<body style="margin:0;padding:0;background:#eef1f3;font-family:Arial,Helvetica,sans-serif;color:#1c2428;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f3;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
<tr><td style="background:#0c1317;padding:18px 28px;font-size:20px;font-weight:bold;letter-spacing:2px;color:#ffffff;">TRAMO</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Sentimos sua falta no Tramo</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Faz um tempo que o escritório <strong>{{escritorio}}</strong> não acessa o Tramo.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Aconteceu alguma coisa que atrapalhou o uso? Quero ajudar a resolver.</p>{{#if recado}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{recado}}</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">É só responder este e-mail.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}<br>Se preferir não receber este tipo de mensagem, responda avisando.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>')),
  ('contact_storage', 'Contato: espaço quase cheio', 'Quando você escreve pelo painel a quem está perto do limite de armazenamento.',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"escritorio","format":"text"},{"name":"responsavel","label":"Primeiro nome de quem recebe o e-mail","source":"responsavel","format":"text"},{"name":"recado","label":"Recado escrito na hora do envio (pode ficar vazio)","source":"recado","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"}]' AS jsonb), CAST('{"escritorio":"Estúdio Exemplo Arquitetura","responsavel":"Maria","recado":""}' AS jsonb),
   'O espaço de arquivos está quase no limite', ('<' || chr(33) || 'doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tramo</title>
</head>
<body style="margin:0;padding:0;background:#eef1f3;font-family:Arial,Helvetica,sans-serif;color:#1c2428;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f3;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
<tr><td style="background:#0c1317;padding:18px 28px;font-size:20px;font-weight:bold;letter-spacing:2px;color:#ffffff;">TRAMO</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">O espaço de arquivos está quase no limite</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O escritório <strong>{{escritorio}}</strong> está perto do limite de armazenamento do plano.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Você pode apagar arquivos que não usa mais ou ampliar o plano. Posso explicar as opções.</p>{{#if recado}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{recado}}</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">É só responder este e-mail.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}<br>Se preferir não receber este tipo de mensagem, responda avisando.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'O espaço de arquivos está quase no limite', ('<' || chr(33) || 'doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tramo</title>
</head>
<body style="margin:0;padding:0;background:#eef1f3;font-family:Arial,Helvetica,sans-serif;color:#1c2428;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f3;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
<tr><td style="background:#0c1317;padding:18px 28px;font-size:20px;font-weight:bold;letter-spacing:2px;color:#ffffff;">TRAMO</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">O espaço de arquivos está quase no limite</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O escritório <strong>{{escritorio}}</strong> está perto do limite de armazenamento do plano.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Você pode apagar arquivos que não usa mais ou ampliar o plano. Posso explicar as opções.</p>{{#if recado}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{recado}}</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">É só responder este e-mail.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}<br>Se preferir não receber este tipo de mensagem, responda avisando.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>')),
  ('contact_after_cancel', 'Contato: depois do cancelamento', 'Quando você escreve pelo painel a quem cancelou a assinatura.',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"escritorio","format":"text"},{"name":"responsavel","label":"Primeiro nome de quem recebe o e-mail","source":"responsavel","format":"text"},{"name":"recado","label":"Recado escrito na hora do envio (pode ficar vazio)","source":"recado","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"}]' AS jsonb), CAST('{"escritorio":"Estúdio Exemplo Arquitetura","responsavel":"Maria","recado":""}' AS jsonb),
   'Podemos ouvir você?', ('<' || chr(33) || 'doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tramo</title>
</head>
<body style="margin:0;padding:0;background:#eef1f3;font-family:Arial,Helvetica,sans-serif;color:#1c2428;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f3;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
<tr><td style="background:#0c1317;padding:18px 28px;font-size:20px;font-weight:bold;letter-spacing:2px;color:#ffffff;">TRAMO</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Podemos ouvir você?</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">A assinatura do escritório <strong>{{escritorio}}</strong> foi cancelada.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Se puder contar o motivo, isso ajuda a melhorar o Tramo. E se quiser voltar, é só falar.</p>{{#if recado}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{recado}}</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">É só responder este e-mail.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}<br>Se preferir não receber este tipo de mensagem, responda avisando.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'Podemos ouvir você?', ('<' || chr(33) || 'doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tramo</title>
</head>
<body style="margin:0;padding:0;background:#eef1f3;font-family:Arial,Helvetica,sans-serif;color:#1c2428;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f3;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
<tr><td style="background:#0c1317;padding:18px 28px;font-size:20px;font-weight:bold;letter-spacing:2px;color:#ffffff;">TRAMO</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Podemos ouvir você?</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">A assinatura do escritório <strong>{{escritorio}}</strong> foi cancelada.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Se puder contar o motivo, isso ajuda a melhorar o Tramo. E se quiser voltar, é só falar.</p>{{#if recado}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{recado}}</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">É só responder este e-mail.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}<br>Se preferir não receber este tipo de mensagem, responda avisando.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'));
