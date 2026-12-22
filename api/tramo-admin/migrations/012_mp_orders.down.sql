-- desfaz a 012: volta os textos da 009.

UPDATE integration_fields SET label = 'Endereço dos avisos (webhook)',
  help = 'Endereço público desta API que o Mercado Pago chama, por exemplo https://homolog.seudominio.com.br/admin-api/v1/webhooks/mercadopago. Precisa ser https e público.'
  WHERE provider = 'mercadopago' AND key = 'notification_url';

UPDATE integration_fields SET help = 'Painel do Mercado Pago > Suas integrações > a aplicação > Webhooks. Sem ela os avisos de pagamento são recusados; o botão Conferir pagamento continua funcionando.'
  WHERE provider = 'mercadopago' AND key = 'webhook_secret';

UPDATE integration_providers SET description = 'Cobrança: link de pagamento (Checkout Pro), conferência do pagamento e estorno.'
  WHERE provider = 'mercadopago';
