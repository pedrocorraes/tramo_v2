-- tramo-admin 008: modelos dos e-mails de cobranca, editaveis no painel (Sistema > E-mails).
-- Cada tipo de e-mail que a cobranca envia tem UM modelo: assunto e corpo em HTML, com marcadores {{nome}} e blocos
-- {{#if nome}}...{{/if}} (o bloco so aparece se a variavel tiver valor). O que vale em cada tipo (variaveis e dados de
-- exemplo para a previa) fica na propria linha. default_* guarda o modelo de fabrica, para "Restaurar o padrao".
-- O e-mail enviado guarda o assunto e o HTML que de fato foram montados (email_outbox.subject e .html).

CREATE TABLE email_templates (
  kind             text PRIMARY KEY,
  label            text NOT NULL,
  sent_when        text NOT NULL,
  variables        jsonb NOT NULL,
  sample           jsonb NOT NULL,
  subject          text NOT NULL,
  html             text NOT NULL,
  default_subject  text NOT NULL,
  default_html     text NOT NULL,
  updated_at       timestamptz,
  updated_by       text
);

ALTER TABLE email_outbox ADD COLUMN subject text NOT NULL DEFAULT '';
ALTER TABLE email_outbox ADD COLUMN html text NOT NULL DEFAULT '';

INSERT INTO email_templates (kind, label, sent_when, variables, sample, subject, html, default_subject, default_html) VALUES
  ('payment_confirmed', 'Pagamento confirmado', 'Quando o pagamento de uma cobrança é aprovado (primeira contratação, renovação, ajuste ou pacote).',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"@escritorio","format":"text"},{"name":"responsavel","label":"Nome de quem recebe o e-mail","source":"@responsavel","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"},{"name":"valor","label":"Valor pago","source":"amount_cents","format":"money"},{"name":"valido_ate","label":"Data até a qual o pagamento vale","source":"valid_until","format":"date"},{"name":"fatura","label":"Código da cobrança","source":"invoice_id","format":"text"}]' AS jsonb), CAST('{"invoice_id":"3f1c2b9e-0000-4a1b-9c2d-aaaaaaaaaaaa","amount_cents":10000,"kind":"first","valid_until":"2027-01-19"}' AS jsonb),
   'Recebemos o seu pagamento', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Pagamento confirmado</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Recebemos o pagamento de <strong>{{valor}}</strong> do plano do escritório <strong>{{escritorio}}</strong>.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{#if valido_ate}}O acesso do escritório está garantido até <strong>{{valido_ate}}</strong>.{{/if}}</p><p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">Código da cobrança: {{fatura}}. Se algo não estiver certo, responda este e-mail ou fale com o suporte.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'Recebemos o seu pagamento', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Pagamento confirmado</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Recebemos o pagamento de <strong>{{valor}}</strong> do plano do escritório <strong>{{escritorio}}</strong>.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{#if valido_ate}}O acesso do escritório está garantido até <strong>{{valido_ate}}</strong>.{{/if}}</p><p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">Código da cobrança: {{fatura}}. Se algo não estiver certo, responda este e-mail ou fale com o suporte.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'));

INSERT INTO email_templates (kind, label, sent_when, variables, sample, subject, html, default_subject, default_html) VALUES
  ('payment_failed', 'Pagamento recusado', 'Quando uma tentativa de pagamento é recusada ou cancelada pelo meio de pagamento.',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"@escritorio","format":"text"},{"name":"responsavel","label":"Nome de quem recebe o e-mail","source":"@responsavel","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"},{"name":"fatura","label":"Código da cobrança","source":"invoice_id","format":"text"},{"name":"motivo","label":"Motivo informado pelo meio de pagamento (vazio se desconhecido)","source":"detail","format":"text","map":{"cc_rejected_insufficient_amount":"saldo ou limite insuficiente","cc_rejected_bad_filled_security_code":"código de segurança incorreto","cc_rejected_bad_filled_date":"data de validade incorreta","cc_rejected_bad_filled_other":"dados do cartão incorretos","cc_rejected_call_for_authorize":"o banco pede autorização para este pagamento","cc_rejected_card_disabled":"cartão desabilitado","cc_rejected_high_risk":"recusado pela análise de segurança","cc_rejected_max_attempts":"número máximo de tentativas atingido","_":""}}]' AS jsonb), CAST('{"invoice_id":"3f1c2b9e-0000-4a1b-9c2d-aaaaaaaaaaaa","status":"rejected","detail":"cc_rejected_insufficient_amount"}' AS jsonb),
   'Não conseguimos processar o seu pagamento', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">O pagamento não foi aprovado</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">A tentativa de pagamento do plano do escritório <strong>{{escritorio}}</strong> não foi aprovada.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{#if motivo}}Motivo informado: {{motivo}}.{{/if}}</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Você pode tentar de novo com outro cartão ou escolher outra forma de pagamento em <strong>Gerenciar assinatura</strong>, dentro do Tramo.</p><p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">Código da cobrança: {{fatura}}.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'Não conseguimos processar o seu pagamento', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">O pagamento não foi aprovado</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">A tentativa de pagamento do plano do escritório <strong>{{escritorio}}</strong> não foi aprovada.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{#if motivo}}Motivo informado: {{motivo}}.{{/if}}</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Você pode tentar de novo com outro cartão ou escolher outra forma de pagamento em <strong>Gerenciar assinatura</strong>, dentro do Tramo.</p><p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">Código da cobrança: {{fatura}}.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'));

INSERT INTO email_templates (kind, label, sent_when, variables, sample, subject, html, default_subject, default_html) VALUES
  ('renewal_invoice', 'Cobrança de renovação (Pix, boleto ou anual parcelado)', 'Alguns dias antes do vencimento, quando a renovação é paga por link (Pix, boleto ou anual parcelado). Leva o link de pagamento.',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"@escritorio","format":"text"},{"name":"responsavel","label":"Nome de quem recebe o e-mail","source":"@responsavel","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"},{"name":"valor","label":"Valor da cobrança","source":"amount_cents","format":"money"},{"name":"link_pagamento","label":"Endereço (link) para pagar","source":"checkout.url","format":"text"},{"name":"fatura","label":"Código da cobrança","source":"invoice_id","format":"text"}]' AS jsonb), CAST('{"invoice_id":"3f1c2b9e-0000-4a1b-9c2d-aaaaaaaaaaaa","amount_cents":10000,"checkout":{"url":"https://www.mercadopago.com.br/checkout/exemplo"}}' AS jsonb),
   'A cobrança da renovação do seu plano chegou', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Renovação do seu plano</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">A renovação do plano do escritório <strong>{{escritorio}}</strong> já pode ser paga: <strong>{{valor}}</strong>.</p>{{#if link_pagamento}}<p style="margin:24px 0 8px;"><a href="{{link_pagamento}}" style="display:inline-block;background:#2f9fc4;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:6px;">Pagar agora</a></p>{{/if}}<p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">Se o botão não abrir, copie este endereço no navegador: {{link_pagamento}}<br>Código da cobrança: {{fatura}}.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'A cobrança da renovação do seu plano chegou', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Renovação do seu plano</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">A renovação do plano do escritório <strong>{{escritorio}}</strong> já pode ser paga: <strong>{{valor}}</strong>.</p>{{#if link_pagamento}}<p style="margin:24px 0 8px;"><a href="{{link_pagamento}}" style="display:inline-block;background:#2f9fc4;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:6px;">Pagar agora</a></p>{{/if}}<p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">Se o botão não abrir, copie este endereço no navegador: {{link_pagamento}}<br>Código da cobrança: {{fatura}}.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'));

INSERT INTO email_templates (kind, label, sent_when, variables, sample, subject, html, default_subject, default_html) VALUES
  ('renewal_auto_notice', 'Aviso de renovação no cartão', 'Antes da renovação paga com cartão recorrente: avisa que a cobrança será feita automaticamente.',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"@escritorio","format":"text"},{"name":"responsavel","label":"Nome de quem recebe o e-mail","source":"@responsavel","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"},{"name":"vencimento","label":"Data da cobrança","source":"due_date","format":"date"},{"name":"valor","label":"Valor que será cobrado","source":"amount_cents","format":"money"}]' AS jsonb), CAST('{"due_date":"2027-01-19","amount_cents":10000}' AS jsonb),
   'Seu plano será renovado no cartão', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Renovação automática no cartão</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O plano do escritório <strong>{{escritorio}}</strong> será renovado em <strong>{{vencimento}}</strong>, com a cobrança de <strong>{{valor}}</strong> no cartão cadastrado.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Não precisa fazer nada. Para trocar o cartão ou cancelar, use em <strong>Gerenciar assinatura</strong>, dentro do Tramo, antes dessa data.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'Seu plano será renovado no cartão', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Renovação automática no cartão</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O plano do escritório <strong>{{escritorio}}</strong> será renovado em <strong>{{vencimento}}</strong>, com a cobrança de <strong>{{valor}}</strong> no cartão cadastrado.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Não precisa fazer nada. Para trocar o cartão ou cancelar, use em <strong>Gerenciar assinatura</strong>, dentro do Tramo, antes dessa data.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'));

INSERT INTO email_templates (kind, label, sent_when, variables, sample, subject, html, default_subject, default_html) VALUES
  ('due_reminder', 'Lembrete de vencimento', 'No dia do vencimento de uma cobrança de renovação que ainda está em aberto.',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"@escritorio","format":"text"},{"name":"responsavel","label":"Nome de quem recebe o e-mail","source":"@responsavel","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"},{"name":"vencimento","label":"Data de vencimento","source":"due_date","format":"date"},{"name":"fatura","label":"Código da cobrança","source":"invoice_id","format":"text"}]' AS jsonb), CAST('{"invoice_id":"3f1c2b9e-0000-4a1b-9c2d-aaaaaaaaaaaa","due_date":"2027-01-19"}' AS jsonb),
   'A cobrança do seu plano vence hoje', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Sua cobrança vence hoje</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">A cobrança do plano do escritório <strong>{{escritorio}}</strong>, com vencimento em <strong>{{vencimento}}</strong>, ainda está em aberto.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Pague em <strong>Gerenciar assinatura</strong>, dentro do Tramo, para manter o acesso sem interrupção.</p><p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">Código da cobrança: {{fatura}}. Se já pagou, desconsidere este aviso.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'A cobrança do seu plano vence hoje', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Sua cobrança vence hoje</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">A cobrança do plano do escritório <strong>{{escritorio}}</strong>, com vencimento em <strong>{{vencimento}}</strong>, ainda está em aberto.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Pague em <strong>Gerenciar assinatura</strong>, dentro do Tramo, para manter o acesso sem interrupção.</p><p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">Código da cobrança: {{fatura}}. Se já pagou, desconsidere este aviso.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'));

INSERT INTO email_templates (kind, label, sent_when, variables, sample, subject, html, default_subject, default_html) VALUES
  ('overdue_notice', 'Cobrança em atraso', 'Quando uma cobrança vence sem pagamento e a assinatura entra em atraso.',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"@escritorio","format":"text"},{"name":"responsavel","label":"Nome de quem recebe o e-mail","source":"@responsavel","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"},{"name":"vencimento","label":"Data de vencimento","source":"due_date","format":"date"},{"name":"fatura","label":"Código da cobrança","source":"invoice_id","format":"text"}]' AS jsonb), CAST('{"invoice_id":"3f1c2b9e-0000-4a1b-9c2d-aaaaaaaaaaaa","due_date":"2027-01-19"}' AS jsonb),
   'Sua cobrança está em atraso', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Cobrança em atraso</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">A cobrança do plano do escritório <strong>{{escritorio}}</strong>, vencida em <strong>{{vencimento}}</strong>, não foi paga.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Sobre o valor em atraso incidem multa e juros, calculados no momento do pagamento. Se a cobrança continuar em aberto, o acesso do escritório pode passar a somente leitura.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Para regularizar, pague em <strong>Gerenciar assinatura</strong>, dentro do Tramo.</p><p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">Código da cobrança: {{fatura}}. Se já pagou, desconsidere este aviso.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'Sua cobrança está em atraso', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Cobrança em atraso</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">A cobrança do plano do escritório <strong>{{escritorio}}</strong>, vencida em <strong>{{vencimento}}</strong>, não foi paga.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Sobre o valor em atraso incidem multa e juros, calculados no momento do pagamento. Se a cobrança continuar em aberto, o acesso do escritório pode passar a somente leitura.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Para regularizar, pague em <strong>Gerenciar assinatura</strong>, dentro do Tramo.</p><p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">Código da cobrança: {{fatura}}. Se já pagou, desconsidere este aviso.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'));

INSERT INTO email_templates (kind, label, sent_when, variables, sample, subject, html, default_subject, default_html) VALUES
  ('rescission_notice', 'Aviso formal de rescisão', 'Quando o atraso passa do prazo configurado: a assinatura é suspensa e sai o aviso formal de rescisão (Termos de Uso). TEXTO QUE PEDE REVISÃO JURÍDICA.',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"@escritorio","format":"text"},{"name":"responsavel","label":"Nome de quem recebe o e-mail","source":"@responsavel","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"},{"name":"prazo_exportar","label":"Dias para exportar os dados","source":"export_days","format":"number"},{"name":"fatura","label":"Código da cobrança","source":"invoice_id","format":"text"}]' AS jsonb), CAST('{"invoice_id":"3f1c2b9e-0000-4a1b-9c2d-aaaaaaaaaaaa","export_days":30}' AS jsonb),
   'Aviso formal de rescisão da assinatura', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Aviso formal de rescisão</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Como a cobrança do plano do escritório <strong>{{escritorio}}</strong> continua em aberto, a assinatura foi suspensa e este e-mail é o aviso formal de rescisão previsto nos Termos de Uso.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Você tem <strong>{{prazo_exportar}} dias</strong> para exportar os dados do escritório. Se o pagamento for feito nesse prazo, o acesso volta como estava.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Para pagar ou exportar, use em <strong>Gerenciar assinatura</strong>, dentro do Tramo.</p><p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">Código da cobrança: {{fatura}}.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'Aviso formal de rescisão da assinatura', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Aviso formal de rescisão</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Como a cobrança do plano do escritório <strong>{{escritorio}}</strong> continua em aberto, a assinatura foi suspensa e este e-mail é o aviso formal de rescisão previsto nos Termos de Uso.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Você tem <strong>{{prazo_exportar}} dias</strong> para exportar os dados do escritório. Se o pagamento for feito nesse prazo, o acesso volta como estava.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Para pagar ou exportar, use em <strong>Gerenciar assinatura</strong>, dentro do Tramo.</p><p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">Código da cobrança: {{fatura}}.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'));

INSERT INTO email_templates (kind, label, sent_when, variables, sample, subject, html, default_subject, default_html) VALUES
  ('cancel_confirmed', 'Cancelamento confirmado', 'Quando o cancelamento (ou a desistência, na primeira semana) é registrado.',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"@escritorio","format":"text"},{"name":"responsavel","label":"Nome de quem recebe o e-mail","source":"@responsavel","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"},{"name":"tipo","label":"Tipo de cancelamento","source":"kind","format":"text","map":{"monthly_end":"Cancelamento ao fim do período já pago","annual":"Cancelamento do plano anual","withdrawal":"Desistência no prazo de arrependimento","pending":"Cancelamento da contratação que ainda não foi paga","_":"Cancelamento"}},{"name":"acesso_ate","label":"Data até a qual o acesso continua (vazio se não continua)","source":"access_until","format":"date"},{"name":"reembolso","label":"Valor que será devolvido (vazio se não há devolução)","source":"refund_cents","format":"money","empty_if_zero":true}]' AS jsonb), CAST('{"kind":"monthly_end","access_until":"2027-01-19","refund_cents":0}' AS jsonb),
   'O cancelamento da sua assinatura foi registrado', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Cancelamento registrado</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{tipo}} do plano do escritório <strong>{{escritorio}}</strong>: registrado.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{#if acesso_ate}}O acesso continua liberado até <strong>{{acesso_ate}}</strong>.{{/if}}</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{#if reembolso}}O valor de <strong>{{reembolso}}</strong> será devolvido pelo mesmo meio de pagamento.{{/if}}</p><p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">Mudou de ideia? Fale com o suporte antes de o acesso terminar.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'O cancelamento da sua assinatura foi registrado', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Cancelamento registrado</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{tipo}} do plano do escritório <strong>{{escritorio}}</strong>: registrado.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{#if acesso_ate}}O acesso continua liberado até <strong>{{acesso_ate}}</strong>.{{/if}}</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{#if reembolso}}O valor de <strong>{{reembolso}}</strong> será devolvido pelo mesmo meio de pagamento.{{/if}}</p><p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">Mudou de ideia? Fale com o suporte antes de o acesso terminar.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'));

INSERT INTO email_templates (kind, label, sent_when, variables, sample, subject, html, default_subject, default_html) VALUES
  ('refund_done', 'Estorno concluído', 'Quando um estorno é feito no meio de pagamento (desistência, cancelamento do anual, pagamento em duplicidade ou ajuste).',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"@escritorio","format":"text"},{"name":"responsavel","label":"Nome de quem recebe o e-mail","source":"@responsavel","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"},{"name":"valor","label":"Valor devolvido","source":"amount_cents","format":"money"},{"name":"motivo","label":"Motivo do estorno","source":"reason","format":"text","map":{"withdrawal":"desistência no prazo de arrependimento","annual_cancel":"cancelamento do plano anual","duplicate_payment":"pagamento em duplicidade","admin":"ajuste feito pela nossa equipe","provider":"ajuste do meio de pagamento","_":""}}]' AS jsonb), CAST('{"amount_cents":10000,"reason":"withdrawal"}' AS jsonb),
   'Devolvemos o valor ao seu meio de pagamento', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Estorno concluído</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Devolvemos <strong>{{valor}}</strong> ao meio de pagamento usado no plano do escritório <strong>{{escritorio}}</strong>.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{#if motivo}}Motivo: {{motivo}}.{{/if}}</p><p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">O prazo para o valor aparecer na fatura do cartão ou na conta depende do banco ou da operadora.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'Devolvemos o valor ao seu meio de pagamento', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Estorno concluído</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Devolvemos <strong>{{valor}}</strong> ao meio de pagamento usado no plano do escritório <strong>{{escritorio}}</strong>.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{#if motivo}}Motivo: {{motivo}}.{{/if}}</p><p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">O prazo para o valor aparecer na fatura do cartão ou na conta depende do banco ou da operadora.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'));

INSERT INTO email_templates (kind, label, sent_when, variables, sample, subject, html, default_subject, default_html) VALUES
  ('plan_change_notice', 'Aviso de mudança no plano', 'Quando uma nova versão do plano é publicada e prejudica quem já assina (preço maior, função ou limite a menos). Sai com a antecedência definida na publicação.',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"@escritorio","format":"text"},{"name":"responsavel","label":"Nome de quem recebe o e-mail","source":"@responsavel","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"},{"name":"vigencia","label":"Data em que a mudança passa a valer","source":"effective_at","format":"date"},{"name":"aviso_dias","label":"Dias de antecedência do aviso","source":"notice_days","format":"number"}]' AS jsonb), CAST('{"effective_at":"2027-02-19","from_version":1,"to_version":2,"notice_days":30}' AS jsonb),
   'Vamos atualizar o seu plano', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Mudança no seu plano</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Publicamos uma nova versão do plano do escritório <strong>{{escritorio}}</strong>. Ela passa a valer em <strong>{{vigencia}}</strong>, na renovação da assinatura.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Estamos avisando com {{aviso_dias}} dias de antecedência. O preço, as funções e os limites da nova versão estão em <strong>Gerenciar assinatura</strong>, dentro do Tramo.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Se não quiser seguir com a mudança, você pode cancelar antes dessa data.</p><p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">Qualquer dúvida, responda este e-mail ou fale com o suporte.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'Vamos atualizar o seu plano', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Mudança no seu plano</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Publicamos uma nova versão do plano do escritório <strong>{{escritorio}}</strong>. Ela passa a valer em <strong>{{vigencia}}</strong>, na renovação da assinatura.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Estamos avisando com {{aviso_dias}} dias de antecedência. O preço, as funções e os limites da nova versão estão em <strong>Gerenciar assinatura</strong>, dentro do Tramo.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Se não quiser seguir com a mudança, você pode cancelar antes dessa data.</p><p style="margin:18px 0 0;font-size:13px;line-height:1.5;color:#5b6870;">Qualquer dúvida, responda este e-mail ou fale com o suporte.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'));

INSERT INTO email_templates (kind, label, sent_when, variables, sample, subject, html, default_subject, default_html) VALUES
  ('plan_change_reminder', 'Lembrete da mudança no plano', 'Nos dias configurados (Configurações > Lembretes antes da mudança), antes de a mudança do plano passar a valer.',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"@escritorio","format":"text"},{"name":"responsavel","label":"Nome de quem recebe o e-mail","source":"@responsavel","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"},{"name":"vigencia","label":"Data em que a mudança passa a valer","source":"effective_at","format":"date"},{"name":"dias_antes","label":"Quantos dias faltam","source":"days_before","format":"number"}]' AS jsonb), CAST('{"effective_at":"2027-02-19","days_before":30}' AS jsonb),
   'Lembrete: a mudança no seu plano está chegando', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Lembrete da mudança no plano</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Faltam <strong>{{dias_antes}} dias</strong> para a nova versão do plano do escritório <strong>{{escritorio}}</strong> passar a valer, em <strong>{{vigencia}}</strong>.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Veja o que muda em <strong>Gerenciar assinatura</strong>, dentro do Tramo.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'Lembrete: a mudança no seu plano está chegando', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Lembrete da mudança no plano</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Faltam <strong>{{dias_antes}} dias</strong> para a nova versão do plano do escritório <strong>{{escritorio}}</strong> passar a valer, em <strong>{{vigencia}}</strong>.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Veja o que muda em <strong>Gerenciar assinatura</strong>, dentro do Tramo.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'));
