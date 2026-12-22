-- tramo-admin 011: textos de ajuda do Mercado Pago. Desde esta versao o Tramo confere com o Mercado Pago de quem e o Access
-- Token antes de gravar (homologacao so aceita o vendedor de teste da aplicacao; producao so a conta real) e preenche sozinho
-- os dados do vendedor de teste. So muda texto; nenhuma estrutura.

UPDATE integration_fields SET help = 'Homologação: no Mercado Pago Developers, abra Suas integrações > a aplicação > Credenciais de teste e copie o Access Token (começa com APP_USR-); ele pertence ao vendedor de teste que o Mercado Pago cria junto com a aplicação. Produção: Credenciais de produção da conta real. Ao gravar, o Tramo confere com o Mercado Pago de quem é o token e recusa o tipo errado. Fica cifrado e nunca volta para a tela.'
  WHERE provider = 'mercadopago' AND key = 'access_token';

UPDATE integration_fields SET help = 'A Public Key da mesma página do Access Token (os dois são um par). Não é secreta.'
  WHERE provider = 'mercadopago' AND key = 'public_key';

UPDATE integration_fields SET help = 'Preenchido pelo Tramo ao gravar o Access Token de teste: é a conta dona do token.'
  WHERE provider = 'mercadopago' AND key IN ('test_seller_user', 'test_seller_id', 'test_seller_email');

UPDATE integration_fields SET help = 'Preenchido pelo Tramo (os 6 últimos dígitos do User ID). É o código que o Mercado Pago pede ao entrar com o vendedor de teste.'
  WHERE provider = 'mercadopago' AND key = 'test_seller_code';

UPDATE integration_fields SET help = 'A senha do vendedor de teste, em Suas integrações > a aplicação > Contas de teste. Só é preciso para entrar no Mercado Pago como ele. Fica cifrada; o botão Mostrar exibe e registra na auditoria quem viu.'
  WHERE provider = 'mercadopago' AND key = 'test_seller_password';

UPDATE integration_fields SET help = 'Em Suas integrações > a aplicação > Contas de teste, o comprador. É com ele que se entra no link de pagamento.'
  WHERE provider = 'mercadopago' AND key = 'test_buyer_user';
