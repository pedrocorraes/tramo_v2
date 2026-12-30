-- Desfaz a 031. Apaga as respostas registradas; o recado do e-mail volta a ficar como observacao.
DROP FUNCTION contact_json(office_contacts);
UPDATE office_contacts SET note = message WHERE note = '' AND message <> '';
ALTER TABLE office_contacts
  DROP COLUMN message, DROP COLUMN reply, DROP COLUMN reply_on, DROP COLUMN reply_note, DROP COLUMN reply_by,
  DROP COLUMN reply_at;
