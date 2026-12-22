-- desfaz a 015: tira os dois paragrafos do cupom, as quatro variaveis e os dados de exemplo.

UPDATE email_templates SET
  html = replace(replace(html,
    '{{#if desconto}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Esta cobrança já vem com o desconto do cupom <strong>{{cupom}}</strong>: {{desconto}} a menos (o valor do plano é {{valor_sem_desconto}}).</p>{{/if}}', ''),
    '{{#if cupom_terminou}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O desconto do cupom <strong>{{cupom_terminou}}</strong> terminou na cobrança anterior. A partir desta renovação, o valor volta ao preço do plano.</p>{{/if}}', ''),
  default_html = replace(replace(default_html,
    '{{#if desconto}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Esta cobrança já vem com o desconto do cupom <strong>{{cupom}}</strong>: {{desconto}} a menos (o valor do plano é {{valor_sem_desconto}}).</p>{{/if}}', ''),
    '{{#if cupom_terminou}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O desconto do cupom <strong>{{cupom_terminou}}</strong> terminou na cobrança anterior. A partir desta renovação, o valor volta ao preço do plano.</p>{{/if}}', ''),
  variables = (SELECT COALESCE(jsonb_agg(v), CAST('[]' AS jsonb)) FROM jsonb_array_elements(variables) v
    WHERE v ->> 'name' NOT IN ('desconto', 'cupom', 'valor_sem_desconto', 'cupom_terminou')),
  sample = sample - 'discount_cents' - 'coupon_code' - 'price_cents' - 'coupon_ended_code'
  WHERE kind IN ('renewal_invoice', 'renewal_auto_notice');

UPDATE email_templates SET sample = sample || CAST('{"amount_cents":10000}' AS jsonb) WHERE kind = 'renewal_invoice';
