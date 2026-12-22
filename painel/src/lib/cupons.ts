import type { Cupom, CupomDaAssinatura, SituacaoDoCupom } from './api';
import { reais } from './format';

/** O mínimo de uma cobrança com cupom (o desconto é limitado para não passar disto): igual a COUPON_MIN_CHARGE_CENTS. */
export const MINIMO_DA_COBRANCA = 100;

type ComRegra = Pick<Cupom | CupomDaAssinatura, 'kind' | 'percent' | 'amount_cents' | 'duration' | 'duration_charges'>;

const pct = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;

/** "15% de desconto" ou "R$ 50,00 de desconto". */
export function descontoDoCupom(c: ComRegra): string {
  return c.kind === 'percent' ? `${pct(c.percent ?? 0)} de desconto` : `${reais(c.amount_cents ?? 0)} de desconto`;
}

/** "só na primeira cobrança", "nas 3 primeiras cobranças", "em todas as cobranças". */
export function duracaoDoCupom(c: ComRegra): string {
  if (c.duration === 'once') return 'só na primeira cobrança';
  if (c.duration === 'repeating') return `nas ${c.duration_charges} primeiras cobranças`;
  return 'em todas as cobranças, enquanto a assinatura durar';
}

/** A regra inteira numa frase: "15% de desconto só na primeira cobrança". */
export const regraDoCupom = (c: ComRegra) => `${descontoDoCupom(c)} ${duracaoDoCupom(c)}`;

/** O desconto para um preço, com o mesmo limite do servidor (AdminCouponU.CouponDiscountCents). */
export function descontoPara(c: Pick<ComRegra, 'kind' | 'percent' | 'amount_cents'>, preco: number): number {
  if (preco <= MINIMO_DA_COBRANCA) return 0;
  const bruto = c.kind === 'percent' ? Math.floor((preco * Math.round((c.percent ?? 0) * 100) * 2 + 10000) / 20000) : (c.amount_cents ?? 0);
  return Math.max(0, Math.min(bruto, preco - MINIMO_DA_COBRANCA));
}

export const SITUACAO_CUPOM: Record<SituacaoDoCupom, { texto: string; tom: 'ok' | 'aviso' | 'marca' | 'mudo' }> = {
  active: { texto: 'Valendo', tom: 'ok' },
  scheduled: { texto: 'Ainda não começou', tom: 'marca' },
  expired: { texto: 'Vencido', tom: 'mudo' },
  exhausted: { texto: 'Esgotado', tom: 'aviso' },
  inactive: { texto: 'Desativado', tom: 'mudo' },
};

/** O que pode mudar num cupom depois de criado (e que também se escolhe ao criar). */
export interface Alcance {
  description: string;
  forMonthly: boolean;
  forAnnual: boolean;
  /** Vazio = todos os planos. */
  planCodes: string[];
  validFrom: string;
  validUntil: string;
  /** Texto do campo; vazio = sem limite. */
  maxRedemptions: string;
}

export const alcanceVazio: Alcance = { description: '', forMonthly: true, forAnnual: true, planCodes: [], validFrom: '', validUntil: '', maxRedemptions: '' };

/** Problema do alcance, para o botão ficar parado e o campo mostrar o porquê; null = ok. */
export function problemaDoAlcance(a: Alcance): string | null {
  if (!a.forMonthly && !a.forAnnual) return 'Marque o mensal, o anual ou os dois.';
  if (a.validFrom && a.validUntil && a.validUntil < a.validFrom) return 'A data final vem antes da inicial.';
  if (a.maxRedemptions.trim() && !/^[1-9]\d{0,6}$/.test(a.maxRedemptions.trim())) return 'O limite de usos é um número inteiro de 1 em diante (ou vazio, sem limite).';
  return null;
}

/** O corpo da API para o alcance. */
export function corpoDoAlcance(a: Alcance) {
  return {
    description: a.description.trim(),
    for_monthly: a.forMonthly,
    for_annual: a.forAnnual,
    plan_codes: a.planCodes,
    valid_from: a.validFrom || null,
    valid_until: a.validUntil || null,
    max_redemptions: a.maxRedemptions.trim() ? Number(a.maxRedemptions.trim()) : null,
  };
}
