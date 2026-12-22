-- tramo-admin 010: campos que so existem em UM ambiente (os usuarios de teste do Mercado Pago, so em homologacao), secoes
-- para agrupar os campos na tela e o tipo e-mail. A senha de um usuario de teste e segredo (cifrada como os tokens), mas
-- pode ser MOSTRADA a pedido (revealable), com registro na auditoria: e preciso le-la para entrar no Mercado Pago como
-- vendedor ou comprador de teste. Tokens e chaves continuam nunca saindo da API.

ALTER TABLE integration_fields
  ADD COLUMN only_env   text CHECK (only_env IN ('homologacao', 'producao')),
  ADD COLUMN section    text NOT NULL DEFAULT '',
  ADD COLUMN revealable boolean NOT NULL DEFAULT false;

ALTER TABLE integration_fields DROP CONSTRAINT integration_fields_kind_check;
ALTER TABLE integration_fields ADD CONSTRAINT integration_fields_kind_check
  CHECK (kind IN ('text', 'url', 'number', 'bool', 'email'));

ALTER TABLE integration_fields ADD CONSTRAINT integration_fields_revealable_check
  CHECK (NOT revealable OR (secret AND only_env = 'homologacao'));

INSERT INTO integration_fields (provider, key, label, help, kind, secret, required, default_value, legacy_cfg, sort, only_env, section, revealable) VALUES
  ('mercadopago', 'test_seller_user', 'Vendedor de teste: usuário', 'O usuário (TESTUSER…) do vendedor de teste, em Suas integrações > Contas de teste. O Access Token acima deve ser de uma aplicação criada entrando no Mercado Pago como ele.', 'text', false, false, '', '', 100, 'homologacao', 'Usuários de teste', false),
  ('mercadopago', 'test_seller_id', 'Vendedor de teste: User ID', 'O número da conta. O botão Testar mostra o número da conta do token: tem que ser este.', 'text', false, false, '', '', 110, 'homologacao', 'Usuários de teste', false),
  ('mercadopago', 'test_seller_email', 'Vendedor de teste: e-mail', 'O e-mail da conta (test_user_…@testuser.com).', 'email', false, false, '', '', 120, 'homologacao', 'Usuários de teste', false),
  ('mercadopago', 'test_seller_password', 'Vendedor de teste: senha', 'Fica cifrada; o botão Mostrar exibe e registra na auditoria quem viu.', 'text', true, false, '', '', 130, 'homologacao', 'Usuários de teste', true),
  ('mercadopago', 'test_seller_code', 'Vendedor de teste: código de verificação', 'O código que o Mercado Pago pede ao entrar (são os 6 últimos dígitos do User ID).', 'text', false, false, '', '', 140, 'homologacao', 'Usuários de teste', false),
  ('mercadopago', 'test_buyer_user', 'Comprador de teste: usuário', 'O usuário (TESTUSER…) do comprador de teste. É com ele que se entra no link de pagamento.', 'text', false, false, '', '', 200, 'homologacao', 'Usuários de teste', false),
  ('mercadopago', 'test_buyer_id', 'Comprador de teste: User ID', 'O número da conta do comprador.', 'text', false, false, '', '', 210, 'homologacao', 'Usuários de teste', false),
  ('mercadopago', 'test_buyer_email', 'Comprador de teste: e-mail', 'Usado como e-mail do cliente em "Criar assinatura de teste" quando aquele campo fica vazio (o Mercado Pago só aceita comprador de teste com e-mail @testuser.com).', 'email', false, false, '', '', 220, 'homologacao', 'Usuários de teste', false),
  ('mercadopago', 'test_buyer_password', 'Comprador de teste: senha', 'Fica cifrada; o botão Mostrar exibe e registra na auditoria quem viu.', 'text', true, false, '', '', 230, 'homologacao', 'Usuários de teste', true),
  ('mercadopago', 'test_buyer_code', 'Comprador de teste: código de verificação', 'O código que o Mercado Pago pede ao entrar (são os 6 últimos dígitos do User ID).', 'text', false, false, '', '', 240, 'homologacao', 'Usuários de teste', false);

UPDATE integration_fields SET section = 'Credenciais da aplicação' WHERE provider = 'mercadopago' AND section = '';
