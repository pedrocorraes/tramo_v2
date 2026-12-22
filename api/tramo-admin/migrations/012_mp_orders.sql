-- tramo-admin 012: o Mercado Pago passou para a API de Orders (a de Preferences "sera descontinuada em breve"). Na API de
-- Orders o endereco dos avisos nao vai em cada cobranca: cadastra-se no painel do Mercado Pago. So muda texto de ajuda.

UPDATE integration_fields SET label = 'Endereço dos avisos (cadastrar no Mercado Pago)',
  help = 'Copie este endereço para o Mercado Pago: Suas integrações > a aplicação > Webhooks > Configurar notificações, no modo deste ambiente (teste ou produção), com o evento Order. Por exemplo https://homolog.seudominio.com.br/admin-api/v1/webhooks/mercadopago (precisa ser https e público). Sem aviso, o botão Conferir pagamento e a conferência diária continuam funcionando.'
  WHERE provider = 'mercadopago' AND key = 'notification_url';

UPDATE integration_fields SET help = 'Gerada pelo Mercado Pago ao salvar a configuração dos Webhooks (Suas integrações > a aplicação > Webhooks). Sem ela os avisos são recusados; o botão Conferir pagamento continua funcionando. Fica cifrada.'
  WHERE provider = 'mercadopago' AND key = 'webhook_secret';

UPDATE integration_providers SET description = 'Cobrança: link de pagamento (Checkout Pro, API de Orders), conferência do pagamento e estorno.'
  WHERE provider = 'mercadopago';
