-- tramo-admin 013: cada link de pagamento guarda a credencial do Mercado Pago que o criou (issuer: "sim" no simulado; no
-- real, o ambiente e uma impressao do token, nunca o token). Trocar o token ou o ambiente aposenta sozinho os links antigos:
-- deixam de aparecer e nao sao reaproveitados, e o proximo pedido gera um link novo com a credencial atual. Os links ja
-- existentes ficam com issuer vazio, ou seja, aposentados.

ALTER TABLE invoice_checkouts ADD COLUMN issuer text NOT NULL DEFAULT '';
