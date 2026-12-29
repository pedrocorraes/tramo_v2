// Os nomes em português do que a API de cobrança devolve em inglês.

import type { Assinatura, AssinaturaDaLista, FormaDePagamento } from './api';

export type Tom = 'ok' | 'aviso' | 'marca' | 'mudo';

export const SITUACAO_ASSINATURA: Record<AssinaturaDaLista['status'], { texto: string; tom: Tom }> = {
  pending: { texto: 'Aguardando pagamento', tom: 'aviso' },
  active: { texto: 'Ativa', tom: 'ok' },
  past_due: { texto: 'Em atraso', tom: 'aviso' },
  suspended: { texto: 'Suspensa', tom: 'aviso' },
  canceled: { texto: 'Cancelada', tom: 'mudo' },
};

export const SITUACAO_COBRANCA: Record<string, { texto: string; tom: Tom }> = {
  pending: { texto: 'Em aberto', tom: 'aviso' },
  overdue: { texto: 'Vencida', tom: 'aviso' },
  paid: { texto: 'Paga', tom: 'ok' },
  canceled: { texto: 'Cancelada', tom: 'mudo' },
  refunded: { texto: 'Estornada', tom: 'mudo' },
  partially_refunded: { texto: 'Estorno parcial', tom: 'mudo' },
  chargeback: { texto: 'Contestada', tom: 'aviso' },
};

export const FORMA: Record<FormaDePagamento, string> = { card: 'Cartão', pix: 'Pix', boleto: 'Boleto' };
export const CICLO: Record<Assinatura['cycle'], string> = { monthly: 'Mensal', annual: 'Anual' };

export const TIPO_COBRANCA: Record<string, string> = {
  first: 'Primeira cobrança',
  renewal: 'Renovação',
  proration: 'Ajuste de troca de plano',
  pack: 'Pacote',
};

export const SITUACOES_PARA_FILTRAR: Array<{ valor: string; texto: string }> = [
  { valor: '', texto: 'Todas' },
  { valor: 'pending', texto: 'Aguardando pagamento' },
  { valor: 'active', texto: 'Ativas' },
  { valor: 'past_due', texto: 'Em atraso' },
  { valor: 'suspended', texto: 'Suspensas' },
  { valor: 'canceled', texto: 'Canceladas' },
];

export const EVENTO: Record<string, string> = {
  contracted: 'Contratada (aceitou os Termos de Uso)',
  checkout_expired: 'Cancelada: o link da primeira cobrança venceu sem pagamento',
  payment_applied: 'Pagamento aplicado',
  free_period: 'Período sem cobrança: o cupom cobriu o valor inteiro',
  payment_failed: 'Pagamento recusado',
  renewal_invoice_created: 'Cobrança de renovação criada',
  past_due: 'Entrou em atraso',
  suspended: 'Suspensa por falta de pagamento',
  canceled: 'Cancelada',
  cancel_requested: 'Cancelamento pedido',
  refund_done: 'Estorno feito',
  external_refund: 'Estorno feito fora do Tramo',
  chargeback: 'Contestação do pagamento',
  amount_mismatch: 'Pagamento com valor diferente do cobrado',
  replaced: 'Substituída por uma contratação nova',
  plan_version_applied: 'Nova versão do plano aplicada',
  plan_change_scheduled: 'Troca de plano agendada',
};

export const SITUACAO_NOTA: Record<string, string> = {
  pending: 'Na fila',
  issued: 'Emitida',
  canceled: 'Cancelada',
  review: 'Pede conferência',
  failed: 'Falhou',
};

/** As pendências: o que cada tipo quer dizer e o que se faz com ele. `estorna` = o botão Estornar vale para ele. */
export const PENDENCIA: Record<string, { titulo: string; explica: string; estorna?: boolean }> = {
  duplicate_payment: {
    titulo: 'Pagamento em duplicidade',
    explica: 'O cliente pagou duas vezes a mesma cobrança. O segundo pagamento não foi aplicado: estorne ou resolva com uma anotação.',
    estorna: true,
  },
  amount_mismatch: {
    titulo: 'Valor diferente do cobrado',
    explica: 'Chegou um pagamento com valor diferente do link. A cobrança continua em aberto até alguém decidir.',
    estorna: true,
  },
  payment_closed_invoice: {
    titulo: 'Pagamento de cobrança já fechada',
    explica: 'O pagamento chegou depois de a cobrança ser cancelada ou paga por outro meio.',
    estorna: true,
  },
  payment_reused: {
    titulo: 'Pagamento já usado em outra cobrança',
    explica: 'O mesmo pagamento do Mercado Pago apareceu para duas cobranças. Ele não foi aplicado de novo.',
    estorna: true,
  },
  reactivation_conflict: {
    titulo: 'Pagamento de assinatura encerrada',
    explica: 'O pagamento chegou para uma assinatura que já tinha sido cancelada.',
    estorna: true,
  },
  refund_failed: {
    titulo: 'Estorno que falhou',
    explica: 'O Mercado Pago recusou ou não respondeu ao estorno. “Tentar o estorno de novo” repete o mesmo pedido, sem risco de estornar duas vezes.',
    estorna: true,
  },
  chargeback: { titulo: 'Contestação no cartão', explica: 'O comprador contestou a compra no banco. Responda pelo painel do Mercado Pago e anote aqui o que foi feito.' },
  external_refund: { titulo: 'Estorno feito fora do Tramo', explica: 'Alguém estornou direto no Mercado Pago. O Tramo já registrou; confira se a nota fiscal precisa ser cancelada.' },
  tax_review: { titulo: 'Nota fiscal para conferir', explica: 'Houve estorno de um pagamento com nota emitida: confira com o contador se a nota precisa ser cancelada.' },
  tax_failed: { titulo: 'Nota fiscal que não saiu', explica: 'O Bling recusou a nota depois de várias tentativas.' },
  tax_blocked: { titulo: 'Nota fiscal travada', explica: 'A nota não foi emitida porque o ambiente não deixa (por exemplo, valor acima do máximo da homologação). Emita no Bling, se for o caso, e anote aqui.' },
  renewal_no_price: { titulo: 'Renovação sem preço', explica: 'A versão do plano desta assinatura não tem preço para o ciclo dela, então a renovação não foi cobrada.' },
  plan_change_held: { titulo: 'Troca de plano parada', explica: 'O aviso da mudança não chegou ao cliente, então a troca não foi aplicada. Resolver solta a troca.' },
};

export function pendencia(kind: string): { titulo: string; explica: string; estorna?: boolean } {
  if (PENDENCIA[kind]) return PENDENCIA[kind];
  if (kind.endsWith('_delivery_rejected')) return { titulo: 'O Tramo recusou uma atualização', explica: 'A licença ou o catálogo enviado ao Tramo voltou com erro.' };
  if (kind.endsWith('_delivery_expired')) return { titulo: 'Atualização não entregue ao Tramo', explica: 'O Tramo não respondeu durante o prazo de novas tentativas.' };
  return { titulo: kind, explica: '' };
}

/** O que o servidor respondeu ao conferir um pagamento no Mercado Pago, dito para quem usa o painel. */
export function resultadoDaConferencia(codigo: string): { texto: string; ok: boolean } {
  switch (codigo) {
    case 'applied':
      return { texto: 'Pagamento aprovado e aplicado: a cobrança foi paga.', ok: true };
    case 'already_applied':
      return { texto: 'Este pagamento já estava aplicado.', ok: true };
    case 'pending':
      return { texto: 'O pagamento existe, mas o Mercado Pago ainda não aprovou.', ok: false };
    case 'failure_recorded':
      return { texto: 'O pagamento foi recusado. A tentativa ficou registrada.', ok: false };
    case 'amount_mismatch':
      return { texto: 'Pagamento com valor diferente do cobrado: foi para as Pendências financeiras, para uma pessoa decidir.', ok: false };
    case 'duplicate_payment':
      return { texto: 'Pagamento em duplicidade: foi para as Pendências financeiras, para decidir o estorno.', ok: false };
    case 'payment_closed_invoice':
      return { texto: 'A cobrança já estava fechada: o pagamento foi para as Pendências financeiras.', ok: false };
    case 'chargeback':
      return { texto: 'O comprador contestou o pagamento.', ok: false };
    case 'external_refund':
      return { texto: 'O pagamento foi estornado no Mercado Pago.', ok: false };
    case 'ignored':
      return { texto: 'O Mercado Pago tem um pagamento com situação que o Tramo ignora (por exemplo, cancelado).', ok: false };
    default:
      return { texto: `Resultado: ${codigo}.`, ok: false };
  }
}
