-- Desfaz a 034.
DELETE FROM email_templates WHERE kind IN ('contact_finish_help', 'contact_finish_coupon', 'contact_finish_question');
