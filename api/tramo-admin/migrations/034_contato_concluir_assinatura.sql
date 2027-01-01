-- tramo-admin 034: tres textos de contato para quem chegou perto de assinar (pedido do Ralph, 31/12/2026), editaveis no painel:
-- oferecer ajuda, oferecer um cupom e fazer uma pergunta. O texto que tem o marcador "cupom" exige um cupom valendo no envio
-- (AdminCouponU.AddCouponOffer).

INSERT INTO email_templates (kind, label, sent_when, variables, sample, subject, html, default_subject, default_html)
SELECT m.kind, m.label, m.sent_when, CAST(m.variables AS jsonb), CAST(m.sample AS jsonb), m.subject, m.html, m.subject, m.html FROM (VALUES
  ('contact_finish_help',
   'Contato: concluir a assinatura (oferecer ajuda)',
   'Quando você escreve pelo painel a quem olhou os planos ou começou a assinar e parou, para oferecer ajuda.',
   '[{"name":"escritorio","label":"Nome do escritório","source":"escritorio","format":"text"},{"name":"responsavel","label":"Primeiro nome de quem recebe o e-mail","source":"responsavel","format":"text"},{"name":"recado","label":"Recado escrito na hora do envio (pode ficar vazio)","source":"recado","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"}]',
   '{"escritorio":"Estúdio Exemplo Arquitetura","responsavel":"Maria","recado":""}',
   'Posso ajudar com a sua assinatura?',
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Posso ajudar com a sua assinatura?</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Vi que você começou a olhar a assinatura do Tramo para <strong>{{escritorio}}</strong> e ainda não concluiu.</p>{{#if recado}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{recado}}</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Posso ajudar a escolher o plano, explicar as formas de pagamento ou resolver algo que não funcionou.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Para continuar de onde parou, abra o Tramo em <strong>Configurações, aba Assinatura</strong>. Se preferir, é só responder este e-mail.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>')),
  ('contact_finish_coupon',
   'Contato: concluir a assinatura (oferecer cupom)',
   'Quando você escreve pelo painel oferecendo um cupom a quem ainda não assinou. O cupom é escolhido na hora do envio.',
   '[{"name":"escritorio","label":"Nome do escritório","source":"escritorio","format":"text"},{"name":"responsavel","label":"Primeiro nome de quem recebe o e-mail","source":"responsavel","format":"text"},{"name":"recado","label":"Recado escrito na hora do envio (pode ficar vazio)","source":"recado","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"},{"name":"cupom","label":"Código do cupom escolhido no envio","source":"cupom","format":"text"},{"name":"desconto","label":"O desconto, por extenso","source":"desconto","format":"text"},{"name":"condicoes","label":"Em que ciclo e planos o cupom vale (vazio se vale em todos)","source":"condicoes","format":"text"},{"name":"validade","label":"Último dia do cupom (vazio se não tem data)","source":"validade","format":"date"}]',
   '{"escritorio":"Estúdio Exemplo Arquitetura","responsavel":"Maria","recado":"","cupom":"BEMVINDO15","desconto":"15% de desconto na primeira cobrança","condicoes":"Vale só no pagamento anual.","validade":"2027-01-31"}',
   'Um desconto para você assinar o Tramo',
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Um desconto para você assinar o Tramo</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Separei um cupom para a assinatura de <strong>{{escritorio}}</strong>: <strong>{{desconto}}</strong>.</p><p style="margin:20px 0;padding:14px 18px;background:#eef6f9;border:1px dashed #2f9fc4;border-radius:6px;text-align:center;font-size:20px;font-weight:bold;letter-spacing:2px;color:#0c1317;">{{cupom}}</p>{{#if recado}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{recado}}</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Para usar, abra o Tramo em <strong>Configurações, aba Assinatura</strong>, escolha o plano e digite o código em <strong>Cupom de desconto</strong>.</p>{{#if condicoes}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{condicoes}}</p>{{/if}}{{#if validade}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O cupom vale até <strong>{{validade}}</strong>.</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Se tiver alguma dúvida, é só responder este e-mail.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>')),
  ('contact_finish_question',
   'Contato: concluir a assinatura (fazer uma pergunta)',
   'Quando você escreve pelo painel para perguntar o que falta para o cliente decidir pela assinatura.',
   '[{"name":"escritorio","label":"Nome do escritório","source":"escritorio","format":"text"},{"name":"responsavel","label":"Primeiro nome de quem recebe o e-mail","source":"responsavel","format":"text"},{"name":"recado","label":"Recado escrito na hora do envio (pode ficar vazio)","source":"recado","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"}]',
   '{"escritorio":"Estúdio Exemplo Arquitetura","responsavel":"Maria","recado":""}',
   'O que faltou para você decidir?',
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">O que faltou para você decidir?</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Vi que você conheceu os planos do Tramo para <strong>{{escritorio}}</strong>, mas ainda não assinou.</p>{{#if recado}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">{{recado}}</p>{{/if}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Pode me contar o que faltou? Pode ser o preço, alguma função ou uma dúvida sobre o uso.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">É só responder este e-mail. A sua resposta chega a uma pessoa da equipe.</p>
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
