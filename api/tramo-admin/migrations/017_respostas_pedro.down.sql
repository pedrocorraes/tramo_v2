-- desfaz a 017
UPDATE integration_fields SET default_value = 'sim',
  help = 'Ligado: a nota é enviada à prefeitura assim que é criada no Bling. Desligado: fica criada no Bling para alguém conferir e enviar.'
WHERE provider = 'nfse' AND key = 'send_to_city';

ALTER TABLE tax_invoices DROP COLUMN sent_to_city;
