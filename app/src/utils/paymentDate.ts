// Item 272.30: a data do pagamento ao marcar um lançamento como pago/recebido.
// - Lançamento comum (inclusive lançado depois do fato): a data do próprio lançamento, sem perguntar — mas nunca
//   depois de hoje (data futura → hoje, a mesma regra "a menor entre a data e hoje" do banco).
// - Lançamento programado (série/parcelas dos Orçamentos, receitas programadas, salário automático da Equipe — todos com
//   orcamento_origem_id): hoje ou a data prevista; a tela pergunta só quando a data prevista já passou; prevista hoje
//   ou no futuro → hoje, sem perguntar.
// A data continua editável na edição (linha fina embaixo da edição na linha e as janelas de edição).

export interface PaymentDateSource {
  tipo: 'receita' | 'despesa';
  /** a data do lançamento (vencimento); no programado, a data prevista */
  data_transacao: string;
  orcamento_origem_id?: string | null;
}

export const todayISO = (): string => new Date().toLocaleDateString('en-CA');

/** Item 272.30 (ajuste): a data do pagamento nunca fica no futuro — depois de hoje, vale hoje. */
export const notAfterToday = (date: string): string => {
  const today = todayISO();
  return date && date > today ? today : date;
};

export const isProgrammedLancamento = (l: { orcamento_origem_id?: string | null }): boolean => !!l.orcamento_origem_id;

/** "2026-10-05" → "05/10" */
export const dayMonthBR = (iso: string): string => {
  const [, month, day] = (iso || '').split('-');
  return day && month ? `${day}/${month}` : iso;
};
