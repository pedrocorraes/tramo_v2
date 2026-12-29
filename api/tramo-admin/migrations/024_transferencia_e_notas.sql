-- tramo-admin 024: levar o catalogo da homologacao para a producao e cuidar das notas fiscais que ainda nao foram a prefeitura.

-- Codigo de uso unico que a producao gera para receber o catalogo. So o hash fica guardado.
CREATE TABLE catalog_receive_codes (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at    timestamptz
);

-- Quando a nota foi enviada a prefeitura, quando foi conferida no Bling e quando comecou um envio (dois cliques nao enviam duas vezes).
ALTER TABLE tax_invoices ADD COLUMN city_sent_at timestamptz;
ALTER TABLE tax_invoices ADD COLUMN checked_at timestamptz;
ALTER TABLE tax_invoices ADD COLUMN sending_at timestamptz;

INSERT INTO integration_fields (provider, key, label, help, kind, secret, required, default_value, sort)
VALUES ('nfse', 'manual_send', 'Permitir enviar à prefeitura pelo painel',
  'Desligado (como vem): a tela Notas fiscais só mostra e confere. Ligado: aparece o botão que envia a nota à prefeitura. É emissão de verdade: ligue só depois da resposta do contador.',
  'bool', false, false, 'nao', 50);
