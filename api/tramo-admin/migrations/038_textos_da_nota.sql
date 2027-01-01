-- tramo-admin 038: a tela Integracoes, Nota fiscal (pedido do Ralph, 01/01/2027): o valor maximo se digita em reais e os
-- textos dizem o que acontece. O valor guardado continua em centavos: nada muda no que ja esta gravado.

ALTER TABLE integration_fields DROP CONSTRAINT integration_fields_kind_check;
ALTER TABLE integration_fields ADD CONSTRAINT integration_fields_kind_check
  CHECK (kind IN ('text', 'url', 'number', 'bool', 'email', 'money'));

UPDATE integration_providers SET description = 'A nota de serviço, feita pelo Bling. Gravar esta tela não emite nada: depois de um pagamento, a nota espera o botão Emitir nota, em Notas fiscais.'
WHERE provider = 'nfse';

UPDATE integration_fields SET kind = 'money', label = 'Valor máximo por nota (R$)',
  help = 'Uma trava de segurança. Nota acima deste valor não é criada e vira pendência. Exemplo com 5,00: uma cobrança de teste de R$ 3,00 pode virar nota; uma de R$ 89,00, não. Na produção, deixe vazio: sem limite.'
WHERE provider = 'nfse' AND key = 'max_cents';

UPDATE integration_fields SET help = 'O item da lista de serviços, confirmado pelo contador. Licenciamento de software costuma ser o 01.05. Um código errado muda o imposto.'
WHERE provider = 'nfse' AND key = 'service_code';

UPDATE integration_fields SET help = 'Não (como vem): a nota fica só no Bling, como rascunho, para alguém conferir. Sim: vai para a prefeitura assim que é criada, e passa a valer.'
WHERE provider = 'nfse' AND key = 'send_to_city';
