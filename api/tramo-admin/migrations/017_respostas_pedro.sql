-- tramo-admin 017: respostas do Pedro (24/12/2026) sobre a nota fiscal.
-- A nota e criada no Bling e NAO e enviada a prefeitura (Receita) ate alguem ligar de proposito.

ALTER TABLE tax_invoices ADD COLUMN sent_to_city boolean NOT NULL DEFAULT true;

UPDATE integration_fields SET default_value = 'nao',
  help = 'Desligado (como vem): a nota fica criada no Bling, sem ir para a prefeitura nem para a Receita, para alguém conferir. Ligado: é enviada assim que é criada.'
WHERE provider = 'nfse' AND key = 'send_to_city';

UPDATE integration_values SET value = 'nao', updated_at = now(), updated_by = 'migration 017'
WHERE provider = 'nfse' AND key = 'send_to_city';
