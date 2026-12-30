-- tramo-admin 027: monitor com alertas. O servidor (deploy/servidor/monitor.sh, a cada 3 minutos) e a propria tramo-admin
-- conferem a saude e a seguranca do ambiente; o que sai do normal abre um alerta, que vai por e-mail e aparece no painel.

CREATE TABLE monitor_settings (
  id              integer PRIMARY KEY CHECK (id = 1),
  enabled         boolean NOT NULL DEFAULT true,
  alert_email     text NOT NULL DEFAULT '',
  -- so avisa por e-mail desta gravidade para cima (o painel mostra todos)
  min_severity    text NOT NULL DEFAULT 'warning' CHECK (min_severity IN ('warning', 'critical')),
  -- um alerta critico que continua aberto e lembrado a cada N horas
  repeat_hours    integer NOT NULL DEFAULT 6 CHECK (repeat_hours BETWEEN 1 AND 168),
  notify_actions  boolean NOT NULL DEFAULT true,
  disk_percent    integer NOT NULL DEFAULT 80 CHECK (disk_percent BETWEEN 50 AND 95),
  cert_days       integer NOT NULL DEFAULT 14 CHECK (cert_days BETWEEN 3 AND 60),
  login_failures  integer NOT NULL DEFAULT 10 CHECK (login_failures BETWEEN 5 AND 500),
  updated_at      timestamptz,
  updated_by      text,
  last_report_at  timestamptz,
  last_run_at     timestamptz,
  -- ate onde a auditoria do painel ja foi lida
  last_audit_id   bigint NOT NULL DEFAULT 0,
  last_try_at     timestamptz,
  last_sent_at    timestamptz,
  last_error      text NOT NULL DEFAULT ''
);
INSERT INTO monitor_settings (id, alert_email, last_audit_id)
  SELECT 1, COALESCE((SELECT alert_email FROM backup_settings WHERE id = 1), ''), COALESCE((SELECT max(id) FROM admin_audit), 0);

-- A ultima leitura de cada item conferido.
CREATE TABLE monitor_checks (
  key         text PRIMARY KEY,
  source      text NOT NULL CHECK (source IN ('server', 'panel')),
  area        text NOT NULL CHECK (area IN ('services', 'server', 'access', 'billing')),
  title       text NOT NULL,
  -- unknown = o servidor nao deixou conferir; nao abre nem fecha alerta
  status      text NOT NULL CHECK (status IN ('ok', 'warning', 'critical', 'unknown')),
  value       text NOT NULL DEFAULT '',
  message     text NOT NULL DEFAULT '',
  -- leituras ruins seguidas: alguns itens so alertam na segunda
  bad_count   integer NOT NULL DEFAULT 0,
  since       timestamptz NOT NULL DEFAULT now(),
  checked_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE monitor_alerts (
  id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  key                  text NOT NULL,
  -- acontecimento (ex.: usuario criado): nasce fechado e e avisado uma vez
  is_event             boolean NOT NULL DEFAULT false,
  severity             text NOT NULL CHECK (severity IN ('warning', 'critical')),
  title                text NOT NULL,
  detail               text NOT NULL DEFAULT '',
  opened_at            timestamptz NOT NULL DEFAULT now(),
  last_seen_at         timestamptz NOT NULL DEFAULT now(),
  closed_at            timestamptz,
  -- "estou ciente": para de lembrar, mas o alerta segue aberto ate a situacao se resolver
  ack_at               timestamptz,
  ack_by               text,
  notified_at          timestamptz,
  notified_severity    text NOT NULL DEFAULT '',
  resolved_notified_at timestamptz
);
CREATE UNIQUE INDEX monitor_alerts_open_key ON monitor_alerts (key) WHERE closed_at IS NULL;
CREATE INDEX monitor_alerts_opened_idx ON monitor_alerts (opened_at DESC, id DESC);

INSERT INTO email_templates (kind, label, sent_when, variables, sample, subject, html, default_subject, default_html)
SELECT 'monitor_alert', 'Alerta do monitor',
  'Quando o monitor encontra um problema no servidor ou no painel, e quando ele se resolve. Vai para o e-mail de aviso escolhido em Monitor e alertas.',
  CAST('[{"name":"ambiente","label":"Homologação ou produção","source":"environment","format":"text"},{"name":"resumo","label":"O problema mais grave, em uma linha","source":"summary","format":"text"},{"name":"problemas","label":"Lista do que precisa de atenção","source":"problems","format":"text"},{"name":"resolvidos","label":"Lista do que voltou ao normal","source":"resolved","format":"text"}]' AS jsonb),
  CAST('{"environment":"Homologação","summary":"Disco do servidor: 91% em uso","problems":"[Crítico] Disco do servidor: 91% em uso.","resolved":"API do Tramo"}' AS jsonb),
  m.s, m.h, m.s, m.h
FROM (SELECT 'Tramo ({{ambiente}}): {{resumo}}' AS s, ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 14px;font-size:20px;">Monitor do ambiente: {{ambiente}}</h1>
{{#if problemas}}<p style="margin:0 0 6px;font-size:15px;line-height:1.55;"><strong>Precisa de atenção</strong></p>
<p style="margin:0 0 18px;font-size:15px;line-height:1.55;">{{problemas}}</p>{{/if}}
{{#if resolvidos}}<p style="margin:0 0 6px;font-size:15px;line-height:1.55;"><strong>Voltou ao normal</strong></p>
<p style="margin:0 0 18px;font-size:15px;line-height:1.55;">{{resolvidos}}</p>{{/if}}
<p style="margin:0;font-size:15px;line-height:1.55;">Os detalhes estão no painel administrativo, em Sistema, Monitor e alertas.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>') AS h) m;
