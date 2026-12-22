-- tramo-admin 009: configuracao das integracoes (Mercado Pago, Bling, nota fiscal de servico e e-mail) pelo painel,
-- com UM ambiente em uso por integracao (simulado, homologacao ou producao) e as credenciais de cada ambiente guardadas
-- separadas. Segredos (tokens, senhas) ficam CIFRADOS com pgcrypto (a mesma chave dos tokens do Bling: bling.token_key) e
-- nunca saem pela API: o painel so mostra se estao preenchidos e os 4 ultimos caracteres.
-- Sem linha em integration_env, a integracao segue o jeito antigo (variaveis do servidor, .env): nada muda ate alguem salvar.

CREATE TABLE integration_providers (
  provider    text PRIMARY KEY,
  label       text NOT NULL,
  description text NOT NULL,
  sort        integer NOT NULL
);

CREATE TABLE integration_fields (
  provider      text NOT NULL REFERENCES integration_providers (provider) ON DELETE CASCADE,
  key           text NOT NULL,
  label         text NOT NULL,
  help          text NOT NULL DEFAULT '',
  kind          text NOT NULL DEFAULT 'text' CHECK (kind IN ('text', 'url', 'number', 'bool')),
  secret        boolean NOT NULL DEFAULT false,
  required      boolean NOT NULL DEFAULT false,
  default_value text NOT NULL DEFAULT '',
  legacy_cfg    text NOT NULL DEFAULT '',
  sort          integer NOT NULL,
  PRIMARY KEY (provider, key)
);

CREATE TABLE integration_values (
  provider    text NOT NULL,
  environment text NOT NULL CHECK (environment IN ('homologacao', 'producao')),
  key         text NOT NULL,
  value       text NOT NULL DEFAULT '',
  secret_enc  bytea,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  text NOT NULL DEFAULT '',
  PRIMARY KEY (provider, environment, key),
  FOREIGN KEY (provider, key) REFERENCES integration_fields (provider, key) ON DELETE CASCADE
);

CREATE TABLE integration_env (
  provider    text PRIMARY KEY REFERENCES integration_providers (provider) ON DELETE CASCADE,
  environment text NOT NULL CHECK (environment IN ('simulado', 'homologacao', 'producao')),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  text NOT NULL DEFAULT ''
);

INSERT INTO integration_providers (provider, label, description, sort) VALUES
  ('mercadopago', 'Mercado Pago', 'Cobrança: link de pagamento (Checkout Pro), conferência do pagamento e estorno.', 1),
  ('bling', 'Bling', 'Conferência dos SKUs no cadastro de planos (só leitura). A emissão da nota é a integração seguinte.', 2),
  ('nfse', 'Nota fiscal de serviço (NFS-e)', 'Emissão da nota pelo Bling a cada pagamento. Em homologação emite nota de verdade, só até o valor máximo definido.', 3),
  ('email', 'E-mail', 'Envio dos e-mails da cobrança pelo serviço de e-mail do Tramo (SMTP).', 4);

INSERT INTO integration_fields (provider, key, label, help, kind, secret, required, default_value, legacy_cfg, sort) VALUES
  ('mercadopago', 'access_token', 'Access Token', 'A credencial secreta da aplicação. Na homologação use a da conta vendedora de TESTE (APP_USR-… de um usuário de teste); em produção, a da conta real. Fica cifrada e nunca volta para a tela.', 'text', true, true, '', 'mercadopago.access_token', 10),
  ('mercadopago', 'public_key', 'Public Key', 'A chave pública da mesma aplicação. Não é secreta; serve para testes com cartão de teste.', 'text', false, false, '', '', 20),
  ('mercadopago', 'webhook_secret', 'Assinatura secreta dos avisos (webhook)', 'Painel do Mercado Pago > Suas integrações > a aplicação > Webhooks. Sem ela os avisos de pagamento são recusados; o botão Conferir pagamento continua funcionando.', 'text', true, false, '', 'mercadopago.webhook_secret', 30),
  ('mercadopago', 'notification_url', 'Endereço dos avisos (webhook)', 'Endereço público desta API que o Mercado Pago chama, por exemplo https://homolog.seudominio.com.br/admin-api/v1/webhooks/mercadopago. Precisa ser https e público.', 'url', false, false, '', 'mercadopago.notification_url', 40),
  ('mercadopago', 'return_url', 'Endereço de volta do comprador', 'Para onde o comprador volta depois de pagar, por exemplo https://homolog.seudominio.com.br/. Vazio = o Mercado Pago só mostra a tela dele.', 'url', false, false, '', 'mercadopago.return_url', 50),
  ('bling', 'client_id', 'Client ID', 'Do aplicativo cadastrado no Bling (Central de Extensões). Depois de salvar, use Conectar ao Bling.', 'text', false, true, '', 'bling.client_id', 10),
  ('bling', 'client_secret', 'Client Secret', 'Do mesmo aplicativo. Fica cifrado e nunca volta para a tela.', 'text', true, true, '', 'bling.client_secret', 20),
  ('nfse', 'max_cents', 'Valor máximo por nota (centavos)', 'Trava de segurança: nenhuma nota acima disso é emitida neste ambiente; o caso vira pendência. Em homologação use um valor baixo (ex.: 500 = R$ 5,00). Em produção, vazio = sem limite.', 'number', false, false, '500', '', 10),
  ('nfse', 'service_code', 'Código do serviço', 'Conforme a tabela de serviços do município (o item da lista de serviços), por exemplo 01.05. Pergunte ao contador.', 'text', false, true, '01.05', '', 20),
  ('nfse', 'service_description', 'Descrição que sai na nota', 'O texto do serviço na nota. Pergunte ao contador o que o município aceita.', 'text', false, true, 'Licenciamento de uso de software (SaaS), sem customização, com acesso remoto pela internet.', '', 30),
  ('nfse', 'send_to_city', 'Enviar à prefeitura ao criar', 'Ligado: a nota é enviada à prefeitura assim que é criada no Bling. Desligado: fica criada no Bling para alguém conferir e enviar.', 'bool', false, false, 'sim', '', 40),
  ('email', 'sendmail_url', 'Endereço do serviço de e-mail', 'O serviço de envio do Tramo (api/sendmail). No compose é http://sendmail:8025.', 'url', false, true, 'http://sendmail:8025', '', 10),
  ('email', 'sendmail_api_key', 'Chave do serviço de e-mail', 'A SENDMAIL_API_KEY (32+ caracteres) do serviço de e-mail. Fica cifrada.', 'text', true, true, '', '', 20),
  ('email', 'smtp_url', 'Conexão SMTP', 'Por exemplo smtps://usuario:senha@smtp.seuprovedor.com:465 (caracteres especiais da senha como %XX). Fica cifrada. Em desenvolvimento: smtp://mailpit:1025?tls=none.', 'text', true, true, '', '', 30),
  ('email', 'from_address', 'Remetente', 'Por exemplo Tramo <nao-responda@seudominio.com.br>. O domínio precisa ter SPF e DKIM, senão cai no spam.', 'text', false, true, '', '', 40);
