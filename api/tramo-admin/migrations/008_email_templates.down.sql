ALTER TABLE email_outbox DROP COLUMN IF EXISTS html;
ALTER TABLE email_outbox DROP COLUMN IF EXISTS subject;
DROP TABLE IF EXISTS email_templates;
