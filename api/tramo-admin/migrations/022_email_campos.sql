-- tramo-admin 022: o e-mail deixa de pedir dados tecnicos. Fora da producao nada e cadastrado (os e-mails vao para a caixa
-- de testes do servidor); na producao o painel pede a conta que envia. O endereco e a chave do servico de envio vem do
-- ambiente do servidor, e a conexao SMTP e montada pelo sistema.

DELETE FROM integration_values WHERE provider = 'email';
DELETE FROM integration_env WHERE provider = 'email';
DELETE FROM integration_fields WHERE provider = 'email';

UPDATE integration_providers SET description = 'A conta de e-mail que envia os avisos da cobrança.' WHERE provider = 'email';

INSERT INTO integration_fields (provider, key, label, help, kind, secret, required, default_value, legacy_cfg, sort) VALUES
  ('email', 'smtp_user', 'E-mail que envia', 'O endereço completo da caixa de e-mail, por exemplo nao-responda@seudominio.com.br.', 'email', false, true, '', '', 10),
  ('email', 'smtp_password', 'Senha desse e-mail', 'A senha da caixa de e-mail (não é a da conta da hospedagem). Fica cifrada e nunca volta para a tela.', 'text', true, true, '', '', 20),
  ('email', 'smtp_host', 'Servidor de envio (SMTP)', 'Na Hostinger é smtp.hostinger.com.', 'text', false, false, 'smtp.hostinger.com', '', 30),
  ('email', 'smtp_port', 'Porta', 'Na Hostinger é 465.', 'number', false, false, '465', '', 40),
  ('email', 'from_address', 'Nome e endereço do remetente', 'Só se quiser mudar, por exemplo Tramo <nao-responda@seudominio.com.br>. Vazio = Tramo com o e-mail que envia.', 'text', false, false, '', '', 50);
