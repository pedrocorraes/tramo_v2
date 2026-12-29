// Formatos e rotulos da tela da assinatura.

export const money = (cents: number): string => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Quanto o anual custa a menos que 12 mensalidades (null = nada, ou falta um dos precos). */
export const annualSaving = (prices: { monthly: number | null; annual: number | null }): { cents: number; percent: number } | null => {
  if (!prices.monthly || !prices.annual) return null;
  const year = prices.monthly * 12;
  const cents = year - prices.annual;
  const percent = Math.floor((cents * 100) / year);
  return percent >= 1 ? { cents, percent } : null;
};

/** Data "AAAA-MM-DD" (ou instante ISO) em pt-BR, sem deslocar o dia pelo fuso. */
export const day = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return d && m && y ? `${d}/${m}/${y}` : '—';
};

/** Instante (com hora e fuso) no dia do navegador: um pagamento a noite nao pode aparecer no dia seguinte. */
export const localDay = (iso: string): string => new Date(iso).toLocaleDateString('pt-BR');

export const CYCLE_LABELS = { monthly: 'Mensal', annual: 'Anual' } as const;

export const METHOD_LABELS = { card: 'Cartão de crédito', pix: 'Pix', boleto: 'Boleto' } as const;

export const SUBSCRIPTION_STATUS: Record<string, { text: string; className: string }> = {
  pending: { text: 'Aguardando o primeiro pagamento', className: 'bg-amber-50 text-amber-800' },
  active: { text: 'Ativa', className: 'bg-green-50 text-green-700' },
  past_due: { text: 'Pagamento pendente', className: 'bg-amber-50 text-amber-800' },
  suspended: { text: 'Suspensa por falta de pagamento', className: 'bg-red-50 text-red-700' },
  canceled: { text: 'Cancelada', className: 'bg-gray-100 text-gray-600' },
};

export const INVOICE_STATUS: Record<string, string> = {
  pending: 'Em aberto',
  overdue: 'Vencida',
  paid: 'Paga',
  canceled: 'Cancelada',
  refunded: 'Devolvida',
  partially_refunded: 'Devolvida em parte',
  chargeback: 'Contestada no cartão',
};
