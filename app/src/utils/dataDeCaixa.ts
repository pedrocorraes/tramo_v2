// Item 298 (D1) — a regra ÚNICA das datas do Financeiro.
//
// • O que JÁ ACONTECEU (Painel: Receitas/Despesas do Mês, comparativo, gráfico, Top Despesas e Saldo Atual; Fluxo de
//   Caixa; DRE; Realizado das metas e do orçamento) são só os lançamentos PAGOS, pela DATA DO PAGAMENTO — dia, mês e
//   ANO (um lançamento de dez/2026 pago em jan/2027 é de janeiro de 2027). Sem data de pagamento (lançamentos anteriores
//   ao Item 262), vale o vencimento.
// • O que VAI ACONTECER (A Receber & A Pagar, Contas a Pagar/Receber, Projeção) são só os PENDENTES, pelo vencimento.
// • A lista de Receitas/Despesas é o extrato do mês: pelo vencimento. O Programado (previsão) também.
// • O saldo inicial é o dinheiro no banco na data de início: nada pago antes dela entra no caixa.
//
// Toda conta do Financeiro que usa data passa por aqui. Nenhum campo novo no banco.
import { storedDayISO } from './dateOnly.ts';

export interface LancamentoComDatas {
  data_transacao: string;
  pago?: boolean | null;
  data_pagamento?: string | null;
}

/** 'YYYY-MM' de um ano e mês (1–12). */
export const chaveMes = (ano: number, mes: number): string => `${ano}-${String(mes).padStart(2, '0')}`;

/** Primeiro e último dia do mês, como dia gravado ('YYYY-MM-DD'), sem passar pelo fuso. */
export const primeiroDiaDoMes = (ano: number, mes: number): string => `${chaveMes(ano, mes)}-01`;
export const ultimoDiaDoMes = (ano: number, mes: number): string =>
  `${chaveMes(ano, mes)}-${String(new Date(ano, mes, 0).getDate()).padStart(2, '0')}`;

/** A data de caixa: a do pagamento quando pago e preenchida, senão o vencimento ('YYYY-MM-DD'). */
export const dataDeCaixa = (l: LancamentoComDatas): string =>
  storedDayISO(l.pago && l.data_pagamento ? l.data_pagamento : l.data_transacao);

/** O vencimento como dia gravado ('YYYY-MM-DD'). */
export const dataDeVencimento = (l: LancamentoComDatas): string => storedDayISO(l.data_transacao);

/** [ano, mês] de um dia gravado. */
export const anoMesDe = (iso: string): [number, number] => [Number(iso.slice(0, 4)), Number(iso.slice(5, 7))];

/** Pago, com a data de caixa no mês. */
export const pagoNoMesDeCaixa = (l: LancamentoComDatas, ano: number, mes: number): boolean =>
  !!l.pago && dataDeCaixa(l).startsWith(chaveMes(ano, mes));

/** Pago, com a data de caixa no ano. */
export const pagoNoAnoDeCaixa = (l: LancamentoComDatas, ano: number): boolean =>
  !!l.pago && dataDeCaixa(l).startsWith(`${ano}-`);

/** Pago, com a data de caixa entre `de` e `ate` (inclusive; cada ponta é opcional). */
export const pagoNoPeriodoDeCaixa = (l: LancamentoComDatas, de?: string | null, ate?: string | null): boolean => {
  if (!l.pago) return false;
  const d = dataDeCaixa(l);
  return (!de || d >= de) && (!ate || d <= ate);
};

/** Vencimento no mês (a lista do mês, o Programado, as pendências do mês). */
export const vencimentoNoMes = (l: LancamentoComDatas, ano: number, mes: number): boolean =>
  dataDeVencimento(l).startsWith(chaveMes(ano, mes));

/** Vencimento no ano. */
export const vencimentoNoAno = (l: LancamentoComDatas, ano: number): boolean =>
  dataDeVencimento(l).startsWith(`${ano}-`);

/** Pendente (não pago) com vencimento no mês — "o que vai acontecer". */
export const pendenteNoMes = (l: LancamentoComDatas, ano: number, mes: number): boolean =>
  !l.pago && vencimentoNoMes(l, ano, mes);

/**
 * Pago em outro mês que não o do vencimento (a lista do mês mostra "pago em dd/mm"): a data de caixa existe e o seu
 * 'YYYY-MM' é diferente do vencimento.
 */
export const pagoEmOutroMes = (l: LancamentoComDatas): boolean =>
  !!l.pago && dataDeCaixa(l).slice(0, 7) !== dataDeVencimento(l).slice(0, 7);
