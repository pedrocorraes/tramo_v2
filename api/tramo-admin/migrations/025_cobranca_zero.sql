-- tramo-admin 025: cobranca de valor zero (pedido do Ralph, 29/12/2026). Quando o cupom cobre o preco inteiro, a cobranca
-- nasce quitada: nada vai ao Mercado Pago, nao ha nota fiscal, e a cobranca comeca no proximo vencimento. Vale para
-- qualquer tipo de cobranca (primeira, renovacao, ajuste e pacote).
--   - cupom percentual vai ate 100%;
--   - uma cobranca so pode ser zero por causa de desconto; o valor pago so pode ser zero numa cobranca de valor zero;
--   - e-mail novo: free_period (Periodo sem cobranca), editavel no painel como os outros.

ALTER TABLE coupons DROP CONSTRAINT coupons_value_check;
ALTER TABLE coupons ADD CONSTRAINT coupons_value_check CHECK (
  (kind = 'percent' AND percent_bps BETWEEN 1 AND 10000 AND amount_cents IS NULL) OR
  (kind = 'fixed' AND amount_cents > 0 AND percent_bps IS NULL));

ALTER TABLE invoices DROP CONSTRAINT invoices_principal_cents_check;
ALTER TABLE invoices ADD CONSTRAINT invoices_principal_cents_check CHECK (
  principal_cents > 0 OR (principal_cents = 0 AND discount_cents > 0));
ALTER TABLE invoices DROP CONSTRAINT invoices_paid_cents_check;
ALTER TABLE invoices ADD CONSTRAINT invoices_paid_cents_check CHECK (
  paid_cents IS NULL OR paid_cents > 0 OR (paid_cents = 0 AND principal_cents = 0));

INSERT INTO email_templates (kind, label, sent_when, variables, sample, subject, html, default_subject, default_html) VALUES
  ('free_period', 'Período sem cobrança', 'Quando o cupom cobre o valor inteiro (primeira contratação ou renovação): o plano vale, sem pagamento e sem nota fiscal.',
   CAST('[{"name":"escritorio","label":"Nome do escritório","source":"@escritorio","format":"text"},{"name":"responsavel","label":"Nome de quem recebe o e-mail","source":"@responsavel","format":"text"},{"name":"empresa","label":"Nome da empresa que cobra (Configurações > Dados da empresa)","source":"@empresa","format":"text"},{"name":"email_suporte","label":"E-mail de suporte da empresa","source":"@email_suporte","format":"text"},{"name":"telefone","label":"Telefone da empresa","source":"@telefone","format":"text"},{"name":"valido_ate","label":"Data do próximo vencimento","source":"valid_until","format":"date"},{"name":"cupom","label":"Código do cupom","source":"coupon_code","format":"text"},{"name":"valor_sem_desconto","label":"Valor do plano sem o desconto","source":"price_cents","format":"money"}]' AS jsonb), CAST('{"valid_until":"2027-02-19","coupon_code":"PRIMEIROMES","price_cents":10000}' AS jsonb),
   'Seu plano está ativo, sem cobrança neste período', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Nada a pagar neste período</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O plano do escritório <strong>{{escritorio}}</strong> está ativo até <strong>{{valido_ate}}</strong>. O cupom <strong>{{cupom}}</strong> cobriu o valor inteiro deste período ({{valor_sem_desconto}}): não há nada a pagar.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">A próxima cobrança vence em <strong>{{valido_ate}}</strong>. Antes disso, você recebe um aviso por e-mail. Para acompanhar ou cancelar, use <strong>Gerenciar assinatura</strong>, dentro do Tramo.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'), 'Seu plano está ativo, sem cobrança neste período', ('<' || chr(33) || 'doctype html>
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
<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:#0c1317;">Nada a pagar neste período</h1><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Olá, {{responsavel}}.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O plano do escritório <strong>{{escritorio}}</strong> está ativo até <strong>{{valido_ate}}</strong>. O cupom <strong>{{cupom}}</strong> cobriu o valor inteiro deste período ({{valor_sem_desconto}}): não há nada a pagar.</p><p style="margin:0 0 14px;font-size:15px;line-height:1.55;">A próxima cobrança vence em <strong>{{valido_ate}}</strong>. Antes disso, você recebe um aviso por e-mail. Para acompanhar ou cancelar, use <strong>Gerenciar assinatura</strong>, dentro do Tramo.</p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e8eb;font-size:12px;line-height:1.5;color:#6b7880;">
{{empresa}}{{#if email_suporte}} · Suporte: {{email_suporte}}{{/if}}{{#if telefone}} · {{telefone}}{{/if}}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>'));
