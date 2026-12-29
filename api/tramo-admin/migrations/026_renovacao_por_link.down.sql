-- Desfaz a 026. O charge_mode nao volta a 'auto': a informacao de quais eram nao foi guardada, e o link serve a todos.
UPDATE email_templates SET
  variables = (SELECT COALESCE(jsonb_agg(v), CAST('[]' AS jsonb)) FROM jsonb_array_elements(variables) v WHERE v ->> 'name' <> 'link_pagamento'),
  sample = sample - 'checkout',
  html = CASE WHEN html = default_html THEN replace(html, '{{#if link_pagamento}}<p style="margin:24px 0 8px;"><a href="{{link_pagamento}}" style="display:inline-block;background:#2f9fc4;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:6px;">Escolher como pagar</a></p>{{/if}}<p style="margin:18px 0 0;', '<p style="margin:18px 0 0;') ELSE html END,
  default_html = replace(default_html, '{{#if link_pagamento}}<p style="margin:24px 0 8px;"><a href="{{link_pagamento}}" style="display:inline-block;background:#2f9fc4;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:6px;">Escolher como pagar</a></p>{{/if}}<p style="margin:18px 0 0;', '<p style="margin:18px 0 0;')
  WHERE kind IN ('due_reminder', 'overdue_notice', 'rescission_notice');

UPDATE email_templates SET label = 'Cobrança de renovação (Pix, boleto ou anual parcelado)',
  sent_when = 'Alguns dias antes do vencimento, quando a renovação é paga por link (Pix, boleto ou anual parcelado). Leva o link de pagamento.',
  sample = sample || CAST('{"checkout":{"url":"https://www.mercadopago.com.br/checkout/exemplo"}}' AS jsonb),
  html = CASE WHEN html = default_html THEN replace(replace(html, 'já pode ser paga: <strong>{{valor}}</strong>. Abra a página de pagamento, escolha a forma e o link é gerado na hora.</p>', 'já pode ser paga: <strong>{{valor}}</strong>.</p>'), '>Escolher como pagar</a>', '>Pagar agora</a>') ELSE html END,
  default_html = replace(replace(default_html, 'já pode ser paga: <strong>{{valor}}</strong>. Abra a página de pagamento, escolha a forma e o link é gerado na hora.</p>', 'já pode ser paga: <strong>{{valor}}</strong>.</p>'), '>Escolher como pagar</a>', '>Pagar agora</a>')
  WHERE kind = 'renewal_invoice';

ALTER TABLE invoice_checkouts DROP COLUMN installments;
ALTER TABLE invoice_checkouts DROP COLUMN payment_method;
