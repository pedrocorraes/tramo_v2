-- tramo-admin 015: os e-mails de renovacao falam do cupom. Com desconto, dizem o cupom, o desconto e o valor sem ele; na
-- primeira renovacao depois de o desconto acabar, avisam que o valor volta ao preco do plano (para o cliente nao achar que
-- foi reajuste ou erro). Quatro variaveis novas em renewal_invoice e renewal_auto_notice: desconto, cupom,
-- valor_sem_desconto e cupom_terminou (vazias quando nao se aplicam, entao os blocos {{#if}} somem).
-- O modelo de fabrica (default_html) ganha os dois paragrafos; o modelo em uso (html) so muda se ainda era o de fabrica:
-- quem editou no painel nao perde o texto e ve as variaveis novas para usar.

UPDATE email_templates SET
  variables = variables || CAST('[{"name":"desconto","label":"Desconto do cupom nesta cobrança (vazio se não houver)","source":"discount_cents","format":"money","empty_if_zero":true},{"name":"cupom","label":"Código do cupom com desconto nesta cobrança","source":"coupon_code","format":"text"},{"name":"valor_sem_desconto","label":"Valor sem o desconto (o preço do plano)","source":"price_cents","format":"money","empty_if_zero":true},{"name":"cupom_terminou","label":"Código do cupom cujo desconto terminou na cobrança anterior (vazio nas outras)","source":"coupon_ended_code","format":"text"}]' AS jsonb),
  sample = sample || CAST('{"amount_cents":8000,"discount_cents":2000,"coupon_code":"BEMVINDO20","price_cents":10000}' AS jsonb),
  html = CASE WHEN html = default_html THEN replace(html, 'já pode ser paga: <strong>{{valor}}</strong>.</p>',
    'já pode ser paga: <strong>{{valor}}</strong>.</p>{{#if desconto}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Esta cobrança já vem com o desconto do cupom <strong>{{cupom}}</strong>: {{desconto}} a menos (o valor do plano é {{valor_sem_desconto}}).</p>{{/if}}{{#if cupom_terminou}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O desconto do cupom <strong>{{cupom_terminou}}</strong> terminou na cobrança anterior. A partir desta renovação, o valor volta ao preço do plano.</p>{{/if}}') ELSE html END,
  default_html = replace(default_html, 'já pode ser paga: <strong>{{valor}}</strong>.</p>',
    'já pode ser paga: <strong>{{valor}}</strong>.</p>{{#if desconto}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Esta cobrança já vem com o desconto do cupom <strong>{{cupom}}</strong>: {{desconto}} a menos (o valor do plano é {{valor_sem_desconto}}).</p>{{/if}}{{#if cupom_terminou}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O desconto do cupom <strong>{{cupom_terminou}}</strong> terminou na cobrança anterior. A partir desta renovação, o valor volta ao preço do plano.</p>{{/if}}')
  WHERE kind = 'renewal_invoice';

UPDATE email_templates SET
  variables = variables || CAST('[{"name":"desconto","label":"Desconto do cupom nesta cobrança (vazio se não houver)","source":"discount_cents","format":"money","empty_if_zero":true},{"name":"cupom","label":"Código do cupom com desconto nesta cobrança","source":"coupon_code","format":"text"},{"name":"valor_sem_desconto","label":"Valor sem o desconto (o preço do plano)","source":"price_cents","format":"money","empty_if_zero":true},{"name":"cupom_terminou","label":"Código do cupom cujo desconto terminou na cobrança anterior (vazio nas outras)","source":"coupon_ended_code","format":"text"}]' AS jsonb),
  sample = sample || CAST('{"coupon_ended_code":"BEMVINDO20"}' AS jsonb),
  html = CASE WHEN html = default_html THEN replace(html, 'no cartão cadastrado.</p>',
    'no cartão cadastrado.</p>{{#if desconto}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Esta cobrança já vem com o desconto do cupom <strong>{{cupom}}</strong>: {{desconto}} a menos (o valor do plano é {{valor_sem_desconto}}).</p>{{/if}}{{#if cupom_terminou}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O desconto do cupom <strong>{{cupom_terminou}}</strong> terminou na cobrança anterior. A partir desta renovação, o valor volta ao preço do plano.</p>{{/if}}') ELSE html END,
  default_html = replace(default_html, 'no cartão cadastrado.</p>',
    'no cartão cadastrado.</p>{{#if desconto}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">Esta cobrança já vem com o desconto do cupom <strong>{{cupom}}</strong>: {{desconto}} a menos (o valor do plano é {{valor_sem_desconto}}).</p>{{/if}}{{#if cupom_terminou}}<p style="margin:0 0 14px;font-size:15px;line-height:1.55;">O desconto do cupom <strong>{{cupom_terminou}}</strong> terminou na cobrança anterior. A partir desta renovação, o valor volta ao preço do plano.</p>{{/if}}')
  WHERE kind = 'renewal_auto_notice';
