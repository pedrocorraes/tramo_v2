-- 031: a resposta de cada contato e a observacao interna (docs/METRICAS.md). Desfaz: 031_resposta_do_contato.down.sql.

ALTER TABLE office_contacts
  -- o recado que foi dentro do e-mail ao cliente; note e a observacao de quem registrou, so do painel
  ADD COLUMN message    text NOT NULL DEFAULT '' CHECK (length(message) <= 1000),
  -- o que se soube depois; vazio enquanto ninguem registrar
  ADD COLUMN reply      text NOT NULL DEFAULT '' CHECK (reply IN ('', 'answered', 'interested', 'not_interested', 'no_answer')),
  ADD COLUMN reply_on   date,
  ADD COLUMN reply_note text NOT NULL DEFAULT '' CHECK (length(reply_note) <= 1000),
  ADD COLUMN reply_by   text NOT NULL DEFAULT '',
  ADD COLUMN reply_at   timestamptz;

-- ate aqui o recado do e-mail era gravado como observacao
UPDATE office_contacts SET message = note, note = '' WHERE channel = 'email' AND subject <> '';

-- Um contato como o painel o recebe, com o nome de quem registrou.
CREATE FUNCTION contact_json(c office_contacts) RETURNS jsonb
LANGUAGE sql STABLE AS $function$
  SELECT jsonb_build_object(
    'id', c.id, 'office_id', c.office_id, 'at', c.at, 'channel', c.channel, 'subject', c.subject, 'result', c.result,
    'next_at', c.next_at, 'next_done', c.next_done, 'note', c.note, 'message', c.message,
    'by_user', c.by_user,
    'by_name', COALESCE(NULLIF((SELECT u.display_name FROM admin_users u WHERE u.username = lower(c.by_user)), ''), c.by_user),
    'reply', c.reply, 'reply_on', c.reply_on, 'reply_note', c.reply_note, 'reply_at', c.reply_at,
    'reply_by_name', COALESCE(NULLIF((SELECT u.display_name FROM admin_users u WHERE u.username = lower(c.reply_by)), ''), c.reply_by))
$function$;
