DELETE FROM integration_values WHERE provider = 'email';
DELETE FROM integration_fields WHERE provider = 'email';
UPDATE integration_providers SET description = 'Envio dos e-mails da cobrança pelo serviço de e-mail do Tramo (SMTP).' WHERE provider = 'email';
INSERT INTO integration_fields (provider, key, label, help, kind, secret, required, default_value, legacy_cfg, sort) VALUES
  ('email', 'sendmail_url', 'Endereço do serviço de e-mail', 'No compose é http://sendmail:8025.', 'url', false, true, 'http://sendmail:8025', '', 10),
  ('email', 'sendmail_api_key', 'Chave do serviço de e-mail', 'A SENDMAIL_API_KEY do serviço de e-mail.', 'text', true, true, '', '', 20),
  ('email', 'smtp_url', 'Conexão SMTP', 'smtps://usuario:senha@servidor:465', 'text', true, true, '', '', 30),
  ('email', 'from_address', 'Remetente', 'Tramo <nao-responda@seudominio.com.br>', 'text', false, true, '', '', 40);
