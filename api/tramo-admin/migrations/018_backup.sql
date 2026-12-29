-- tramo-admin 018: destino dos backups (pagina "Armazenamento e backup" do painel) e o resultado de cada execucao.
-- O segredo do destino (senha do SFTP/FTPS ou chave do B2) vai cifrado, como os segredos das integracoes.

CREATE TABLE backup_settings (
  id               integer PRIMARY KEY CHECK (id = 1),
  destination      text NOT NULL DEFAULT 'none' CHECK (destination IN ('none', 'sftp', 'ftps', 'b2')),
  host             text NOT NULL DEFAULT '',
  port             integer NOT NULL DEFAULT 0,
  username         text NOT NULL DEFAULT '',
  folder           text NOT NULL DEFAULT '',
  bucket           text NOT NULL DEFAULT '',
  key_id           text NOT NULL DEFAULT '',
  secret_enc       bytea,
  keep_local_days  integer NOT NULL DEFAULT 14 CHECK (keep_local_days BETWEEN 1 AND 365),
  keep_remote_days integer NOT NULL DEFAULT 30 CHECK (keep_remote_days BETWEEN 1 AND 3650),
  alert_email      text NOT NULL DEFAULT '',
  updated_at       timestamptz,
  updated_by       text
);

INSERT INTO backup_settings (id) VALUES (1);

CREATE TABLE backup_runs (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  started_at  timestamptz NOT NULL,
  finished_at timestamptz NOT NULL DEFAULT now(),
  status      text NOT NULL CHECK (status IN ('ok', 'local', 'failed')),
  destination text NOT NULL,
  file_name   text NOT NULL DEFAULT '',
  size_bytes  bigint NOT NULL DEFAULT 0,
  sent        boolean NOT NULL DEFAULT false,
  protected   boolean NOT NULL DEFAULT false,
  error       text NOT NULL DEFAULT ''
);

CREATE INDEX backup_runs_started_idx ON backup_runs (started_at DESC, id DESC);

-- Aviso de falha (vai para o e-mail escolhido na pagina, nao para cliente).
INSERT INTO email_templates (kind, label, sent_when, variables, sample, subject, html, default_subject, default_html) VALUES
  ('backup_failed', 'Falha no backup', 'Quando o backup do servidor falha. Vai para o e-mail de aviso escolhido em Armazenamento e backup.',
   CAST('[{"name":"quando","label":"Data e hora (UTC) em que o backup começou","source":"when","format":"text"},{"name":"motivo","label":"O que deu errado","source":"reason","format":"text"}]' AS jsonb),
   CAST('{"when":"2026-12-29 03:30","reason":"o destino recusou o usuário ou a senha"}' AS jsonb),
   'Tramo: o backup do servidor falhou', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 14px;font-size:20px;">O backup falhou</h1>
<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O backup do servidor iniciado em <strong>{{quando}}</strong> (hora UTC) não terminou como deveria.</p>
<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Motivo: <strong>{{motivo}}</strong></p>
<p style="margin:0;font-size:15px;line-height:1.55;">Abra o painel em Sistema, Armazenamento e backup, para conferir o destino e as últimas execuções.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'),
   'Tramo: o backup do servidor falhou', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 14px;font-size:20px;">O backup falhou</h1>
<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O backup do servidor iniciado em <strong>{{quando}}</strong> (hora UTC) não terminou como deveria.</p>
<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Motivo: <strong>{{motivo}}</strong></p>
<p style="margin:0;font-size:15px;line-height:1.55;">Abra o painel em Sistema, Armazenamento e backup, para conferir o destino e as últimas execuções.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'));
