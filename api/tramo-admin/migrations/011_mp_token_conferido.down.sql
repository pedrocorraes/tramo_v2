-- desfaz a 011: volta os textos de ajuda da 009/010.

UPDATE integration_fields SET help = 'A credencial secreta da aplicação. Na homologação use a da conta vendedora de TESTE (APP_USR-… de um usuário de teste); em produção, a da conta real. Fica cifrada e nunca volta para a tela.'
  WHERE provider = 'mercadopago' AND key = 'access_token';

UPDATE integration_fields SET help = 'A chave pública da mesma aplicação. Não é secreta; serve para testes com cartão de teste.'
  WHERE provider = 'mercadopago' AND key = 'public_key';

UPDATE integration_fields SET help = 'O usuário (TESTUSER…) do vendedor de teste, em Suas integrações > Contas de teste. O Access Token acima deve ser de uma aplicação criada entrando no Mercado Pago como ele.'
  WHERE provider = 'mercadopago' AND key = 'test_seller_user';

UPDATE integration_fields SET help = 'O número da conta. O botão Testar mostra o número da conta do token: tem que ser este.'
  WHERE provider = 'mercadopago' AND key = 'test_seller_id';

UPDATE integration_fields SET help = 'O e-mail da conta (test_user_…@testuser.com).'
  WHERE provider = 'mercadopago' AND key = 'test_seller_email';

UPDATE integration_fields SET help = 'O código que o Mercado Pago pede ao entrar (são os 6 últimos dígitos do User ID).'
  WHERE provider = 'mercadopago' AND key = 'test_seller_code';

UPDATE integration_fields SET help = 'Fica cifrada; o botão Mostrar exibe e registra na auditoria quem viu.'
  WHERE provider = 'mercadopago' AND key = 'test_seller_password';

UPDATE integration_fields SET help = 'O usuário (TESTUSER…) do comprador de teste. É com ele que se entra no link de pagamento.'
  WHERE provider = 'mercadopago' AND key = 'test_buyer_user';
