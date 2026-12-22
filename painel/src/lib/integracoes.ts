import type { AmbienteDeIntegracao } from './api';

export const NOME_DO_AMBIENTE: Record<AmbienteDeIntegracao, string> = {
  simulado: 'Simulado',
  homologacao: 'Homologação',
  producao: 'Produção',
};

export const EXPLICA_AMBIENTE: Record<AmbienteDeIntegracao, string> = {
  simulado: 'Nada sai de verdade: o Tramo usa um provedor de mentira, só para testar o fluxo. Não existe em produção.',
  homologacao: 'Fala com o provedor de verdade, mas com credenciais de teste: ninguém é cobrado e a nota (quando liga) fica limitada a um valor baixo.',
  producao: 'Fala com o provedor de verdade, com as credenciais reais. Cobra de verdade, emite nota de verdade, envia e-mail de verdade.',
};

/** Os campos que faltam, em português, para a mensagem do cartão. */
export const ROTULO_DO_PROVEDOR: Record<string, string> = {
  mercadopago: 'Mercado Pago',
  bling: 'Bling',
  nfse: 'Nota fiscal de serviço',
  email: 'E-mail',
};
