-- tramo-admin 026: toda renovacao e por link, inclusive a de quem contratou no cartao (decisao do Ralph, 29/12/2026).
-- O e-mail leva a uma pagina de pagamento; o cliente escolhe a forma (as ligadas no painel) e so entao o link do Mercado
-- Pago e criado. Cada link passa a guardar a forma e as parcelas com que foi criado: trocar de forma cria outro.
-- charge_mode 'auto' (cartao cobrado sozinho) fica so no historico: o Mercado Pago de verdade nunca chegou a faze-lo.

ALTER TABLE invoice_checkouts ADD COLUMN payment_method text NOT NULL DEFAULT '';
ALTER TABLE invoice_checkouts ADD COLUMN installments integer NOT NULL DEFAULT 1;
UPDATE invoice_checkouts k SET payment_method = i.payment_method, installments = i.installments FROM invoices i WHERE i.id = k.invoice_id;

UPDATE subscriptions SET charge_mode = 'link' WHERE charge_mode = 'auto' AND status <> 'canceled';
UPDATE invoices SET charge_mode = 'link' WHERE charge_mode = 'auto' AND status IN ('pending', 'overdue');

-- E-mails: o da renovacao explica a escolha; os de vencimento, atraso e rescisao ganham o mesmo link. O modelo em uso so
-- muda se ainda era o de fabrica. O aviso do cartao automatico (renewal_auto_notice) deixa de sair e some da lista.
UPDATE email_templates SET label = 'Cobrança de renovação',
  sent_when = 'Alguns dias antes do vencimento de cada renovação. Leva o endereço da página em que o cliente escolhe como pagar.',
  sample = sample || CAST('{"checkout":{"url":"https://app.exemplo.com.br/assinatura?pagar=3f1c2b9e-0000-4a1b-9c2d-aaaaaaaaaaaa"}}' AS jsonb),
  html = CASE WHEN html = default_html THEN replace(replace(html, 'já pode ser paga: <strong>{{valor}}</strong>.</p>', 'já pode ser paga: <strong>{{valor}}</strong>. Abra a página de pagamento, escolha a forma e o link é gerado na hora.</p>'), '>Pagar agora</a>', '>Escolher como pagar</a>') ELSE html END,
  default_html = replace(replace(default_html, 'já pode ser paga: <strong>{{valor}}</strong>.</p>', 'já pode ser paga: <strong>{{valor}}</strong>. Abra a página de pagamento, escolha a forma e o link é gerado na hora.</p>'), '>Pagar agora</a>', '>Escolher como pagar</a>')
  WHERE kind = 'renewal_invoice';

UPDATE email_templates SET
  variables = variables || CAST('[{"name":"link_pagamento","label":"Endereço da página de pagamento","source":"checkout.url","format":"text"}]' AS jsonb),
  sample = sample || CAST('{"checkout":{"url":"https://app.exemplo.com.br/assinatura?pagar=3f1c2b9e-0000-4a1b-9c2d-aaaaaaaaaaaa"}}' AS jsonb),
  html = CASE WHEN html = default_html THEN replace(html, '<p style="margin:18px 0 0;', '{{#if link_pagamento}}<p style="margin:24px 0 8px;"><a href="{{link_pagamento}}" style="display:inline-block;background:#2f9fc4;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:6px;">Escolher como pagar</a></p>{{/if}}<p style="margin:18px 0 0;') ELSE html END,
  default_html = replace(default_html, '<p style="margin:18px 0 0;', '{{#if link_pagamento}}<p style="margin:24px 0 8px;"><a href="{{link_pagamento}}" style="display:inline-block;background:#2f9fc4;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:6px;">Escolher como pagar</a></p>{{/if}}<p style="margin:18px 0 0;')
  WHERE kind IN ('due_reminder', 'overdue_notice', 'rescission_notice');
