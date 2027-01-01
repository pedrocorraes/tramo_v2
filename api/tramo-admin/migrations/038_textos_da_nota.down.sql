-- Desfaz a 038.
UPDATE integration_providers SET description = 'Emissão da nota pelo Bling a cada pagamento. Em homologação emite nota de verdade, só até o valor máximo definido.'
WHERE provider = 'nfse';
UPDATE integration_fields SET kind = 'number', label = 'Valor máximo por nota (centavos)',
  help = 'Trava de segurança: nenhuma nota acima disso é emitida neste ambiente; o caso vira pendência. Em homologação use um valor baixo (ex.: 500 = R$ 5,00). Em produção, vazio = sem limite.'
WHERE provider = 'nfse' AND key = 'max_cents';
UPDATE integration_fields SET help = 'Conforme a tabela de serviços do município (o item da lista de serviços), por exemplo 01.05. Pergunte ao contador.'
WHERE provider = 'nfse' AND key = 'service_code';
UPDATE integration_fields SET help = 'Desligado (como vem): a nota fica criada no Bling, sem ir para a prefeitura nem para a Receita, para alguém conferir. Ligado: é enviada assim que é criada.'
WHERE provider = 'nfse' AND key = 'send_to_city';
ALTER TABLE integration_fields DROP CONSTRAINT integration_fields_kind_check;
ALTER TABLE integration_fields ADD CONSTRAINT integration_fields_kind_check
  CHECK (kind IN ('text', 'url', 'number', 'bool', 'email'));
