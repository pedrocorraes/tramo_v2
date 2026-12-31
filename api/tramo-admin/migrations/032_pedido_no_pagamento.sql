-- tramo-admin 032: na HOMOLOGACAO, cada pagamento confirmado cria no Bling um pedido de venda de TESTE (so o pedido: sem
-- nota, sem contas e sem estoque), para o contato "TESTE TRAMO - NAO FATURAR". Fila propria: o pedido de teste do botao
-- (021) nao muda. Desfaz: 032_pedido_no_pagamento.down.sql.

CREATE TABLE bling_payment_orders (
  invoice_id      bigint PRIMARY KEY REFERENCES invoices (id) ON DELETE CASCADE,
  -- pending: na fila; sending: indo agora; created: esta no Bling; failed: nao deu; unknown: sem resposta (conferir no Bling)
  status          text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'created', 'failed', 'unknown')),
  attempts        integer NOT NULL DEFAULT 0,
  bling_id        text NOT NULL DEFAULT '',
  number          text NOT NULL DEFAULT '',
  error           text NOT NULL DEFAULT '',
  next_attempt_at timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX bling_payment_orders_pending_idx ON bling_payment_orders (next_attempt_at) WHERE status = 'pending';

-- a nota que espera alguem mandar emitir (configuracao tax_auto_issue desligada)
ALTER TABLE tax_invoices ADD COLUMN awaiting_command boolean NOT NULL DEFAULT false;

INSERT INTO integration_fields (provider, key, label, help, kind, secret, required, default_value, sort)
VALUES ('bling', 'order_on_payment', 'Criar pedido de teste a cada pagamento',
  'Vale só no servidor de homologação. Ligado (como vem): cada pagamento confirmado cria no Bling um pedido de venda para o contato TESTE TRAMO - NAO FATURAR, sem nota, contas a receber nem estoque.',
  'bool', false, false, 'sim', 30);
