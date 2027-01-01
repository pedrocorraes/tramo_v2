-- 040: paginas que nao sao contabilizadas, requisicoes por rota e registros por tipo de cada escritorio, e a vista das
-- comunicacoes (01/01/2027). Ver docs/METRICAS.md. Desfaz: 040_comunicacoes_e_rotas.down.sql.

-- Paginas do app marcadas para ficar fora das listas de "mais abertas". A contagem segue guardada: desmarcar traz de volta.
CREATE TABLE usage_ignored_screens (
  screen  text PRIMARY KEY CHECK (length(screen) BETWEEN 1 AND 200),
  by_user text NOT NULL,
  at      timestamptz NOT NULL DEFAULT now()
);

-- Quantas requisicoes de cada rota ("GET /tasks/:id") o escritorio fez por dia. A API do app guarda 90 dias; aqui tambem.
CREATE TABLE office_usage_routes (
  office_id uuid NOT NULL REFERENCES office_usage (office_id) ON DELETE CASCADE,
  day       date NOT NULL,
  route     text NOT NULL,
  requests  integer NOT NULL DEFAULT 0,
  errors    integer NOT NULL DEFAULT 0,
  PRIMARY KEY (office_id, day, route)
);

-- Registros por tipo: um objeto por tipo, com total e recent (os dos ultimos 30 dias). So quantidades.
ALTER TABLE office_usage ADD COLUMN record_counts jsonb NOT NULL DEFAULT jsonb_build_object();

CREATE INDEX email_outbox_created_idx ON email_outbox (created_at);

-- Tudo o que se falou com os escritorios, num lugar so.
--   contact   o que a equipe fez (e-mail de contato, telefone, outro); situation = a resposta, ou waiting
--   automatic e-mail que o sistema manda sozinho ao cliente (cobranca, teste, nota); situation = o envio
--   internal  aviso do sistema para a propria equipe (monitor, backup)
-- O e-mail de contato e gravado na mesma transacao do contato, com a mesma hora: e assim que um acha o outro.
CREATE VIEW communications AS
SELECT CAST('contact' AS text) AS source, c.id, c.at, c.office_id, COALESCE(u.name, cu.name, '') AS office_name,
  c.channel, c.subject,
  CASE WHEN c.reply <> '' THEN c.reply WHEN c.result = 'sent' THEN 'waiting' ELSE c.result END AS situation,
  c.by_user, CAST('' AS text) AS kind, CAST('' AS text) AS to_email, CAST('' AS text) AS error, e.id AS email_id
FROM office_contacts c
LEFT JOIN office_usage u ON u.office_id = c.office_id
LEFT JOIN customers cu ON cu.office_id = c.office_id
LEFT JOIN LATERAL (SELECT m.id FROM email_outbox m WHERE c.channel = 'email' AND m.created_at = c.at AND m.office_id = c.office_id
  AND left(m.kind, 8) = 'contact_' ORDER BY m.id LIMIT 1) e ON true
UNION ALL
SELECT CASE WHEN m.kind IN ('monitor_alert', 'backup_failed') THEN 'internal' ELSE 'automatic' END, m.id,
  COALESCE(m.sent_at, m.created_at), COALESCE(m.office_id, cu.office_id), COALESCE(u.name, cu.name, ''),
  'email', COALESCE(NULLIF(m.subject, ''), t.label, m.kind), m.status, '', m.kind, m.to_email,
  CASE WHEN m.status = 'sent' THEN '' ELSE m.last_error END, CASE WHEN m.html <> '' THEN m.id END
FROM email_outbox m
LEFT JOIN customers cu ON cu.id = m.customer_id
LEFT JOIN office_usage u ON u.office_id = COALESCE(m.office_id, cu.office_id)
LEFT JOIN email_templates t ON t.kind = m.kind
WHERE left(m.kind, 8) <> 'contact_';
