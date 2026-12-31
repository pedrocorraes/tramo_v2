-- tramo-admin 033: dois e-mails novos ao cliente (pedido do Ralph, 31/12/2026), editaveis no painel como os outros:
--   payment_link  o link da primeira cobranca, quando ele e gerado (a renovacao ja tem o e-mail dela);
--   tax_issued    a nota fiscal emitida, com o numero.
-- Os dois saem do agendador (StepPaymentLinks e StepTaxEmails), que confere na hora se ainda fazem sentido.

INSERT INTO email_templates (kind, label, sent_when, variables, sample, subject, html, default_subject, default_html)
SELECT m.kind, m.label, m.sent_when, CAST(m.variables AS jsonb), CAST(m.sample AS jsonb), m.subject, m.html, m.subject, m.html FROM (VALUES
  ('payment_link',
   'Link de pagamento da contratação',
   'Até um minuto depois de o cliente gerar o link da primeira cobrança, se ela ainda não foi paga. Cada link novo gera um e-mail.',
   '[{"name":"escritorio","label":"Nome do escritório","source":"@escritorio","format":"text"},{"name":"responsavel","label":"Nome de quem recebe o e-mail","source":"@responsavel","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"},{"name":"valor","label":"Valor a pagar","source":"amount_cents","format":"money"},{"name":"plano","label":"Nome do plano","source":"plan","format":"text"},{"name":"link_pagamento","label":"Endereço do link de pagamento","source":"checkout.url","format":"text"},{"name":"valido_ate","label":"Último dia de validade do link","source":"expires_on","format":"date"},{"name":"fatura","label":"Código da cobrança","source":"invoice_id","format":"text"}]',
   '{"invoice_id":"3f1c2b9e-0000-4a1b-9c2d-aaaaaaaaaaaa","amount_cents":10000,"plan":"Pro","expires_on":"2027-01-22","checkout":{"url":"https://www.mercadopago.com.br/checkout/exemplo"}}',
   'Seu link de pagamento do Tramo',
   ('<' || chr(33) || 'doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tramo</title>
</head>
<body style="margin:0;padding:0;background:#eef1f3;font-family:Arial,Helvetica,sans-serif;color:#1c2428;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f3;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
<tr><td style="background:#0c1317;padding:18px 28px;font-size:20px;font-weight:bold;letter-spacing:2px;color:#ffffff;">TRAMO</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Falta só o pagamento</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Este é o link para pagar <strong>{{valor}}</strong> e ativar o plano <strong>{{plano}}</strong> do escritório <strong>{{escritorio}}</strong>.</p><p style="margin:24px 0 8px;"><a href="{{link_pagamento}}" style="display:inline-block;background:#2f9fc4;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:6px;">Pagar agora</a></p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O link vale até <strong>{{valido_ate}}</strong>. O plano é ativado assim que o pagamento for confirmado.</p><p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">Se você já pagou, desconsidere este e-mail. Código da cobrança: {{fatura}}.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>')),
  ('tax_issued',
   'Nota fiscal emitida',
   'Quando a nota de um pagamento está emitida (enviada à prefeitura ou registrada pelo painel) e já tem número. Sai uma vez por nota.',
   '[{"name":"escritorio","label":"Nome do escritório","source":"@escritorio","format":"text"},{"name":"responsavel","label":"Nome de quem recebe o e-mail","source":"@responsavel","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"},{"name":"numero","label":"Número da nota","source":"number","format":"text"},{"name":"valor","label":"Valor da nota","source":"amount_cents","format":"money"},{"name":"emitida_em","label":"Data da emissão","source":"issued_on","format":"date"},{"name":"link_nota","label":"Endereço da nota (vazio se o Bling não informou)","source":"pdf_url","format":"text"},{"name":"fatura","label":"Código da cobrança","source":"invoice_id","format":"text"}]',
   '{"invoice_id":"3f1c2b9e-0000-4a1b-9c2d-aaaaaaaaaaaa","number":"123","amount_cents":10000,"issued_on":"2027-01-20","pdf_url":"https://www.exemplo.com.br/nota.pdf"}',
   'Nota fiscal nº {{numero}} emitida',
   ('<' || chr(33) || 'doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tramo</title>
</head>
<body style="margin:0;padding:0;background:#eef1f3;font-family:Arial,Helvetica,sans-serif;color:#1c2428;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f3;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;">
<tr><td style="background:#0c1317;padding:18px 28px;font-size:20px;font-weight:bold;letter-spacing:2px;color:#ffffff;">TRAMO</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Sua nota fiscal foi emitida</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">A nota fiscal de serviço nº <strong>{{numero}}</strong>, de <strong>{{valor}}</strong>, foi emitida em <strong>{{emitida_em}}</strong> para o escritório <strong>{{escritorio}}</strong>.</p>{{#if link_nota}}<p style="margin:24px 0 8px;"><a href="{{link_nota}}" style="display:inline-block;background:#2f9fc4;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:6px;">Ver a nota fiscal</a></p>{{/if}}<p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">Código da cobrança: {{fatura}}. Se algum dado não estiver certo, responda este e-mail ou fale com o suporte.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'))
) AS m (kind, label, sent_when, variables, sample, subject, html);
