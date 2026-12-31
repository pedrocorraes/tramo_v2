-- Desfaz a 033.
DELETE FROM email_outbox WHERE status = 'pending' AND kind IN ('payment_link', 'tax_issued');
DELETE FROM email_templates WHERE kind IN ('payment_link', 'tax_issued');
