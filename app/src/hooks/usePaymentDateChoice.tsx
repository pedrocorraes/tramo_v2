import { useCallback, useRef, useState } from 'react';
import PaymentDateChoiceModal from '../components/finance/PaymentDateChoiceModal.tsx';
import { isProgrammedLancamento, notAfterToday, todayISO, type PaymentDateSource } from '../utils/paymentDate.ts';

// Item 272.30: a data do pagamento ao marcar pago/recebido. Comum = a data do próprio lançamento, sem perguntar (nunca
// depois de hoje); programado = pergunta "hoje ou na data prevista" só quando a prevista já passou (prevista hoje ou no
// futuro → hoje, sem janela). Devolve null se o usuário desistiu.

export const usePaymentDateChoice = () => {
  const [pending, setPending] = useState<{ tipo: 'receita' | 'despesa'; today: string; scheduled: string } | null>(null);
  const resolverRef = useRef<((date: string | null) => void) | null>(null);

  const choosePaymentDate = useCallback((l: PaymentDateSource): Promise<string | null> => {
    const today = todayISO();
    const scheduled = l.data_transacao || today;
    if (!isProgrammedLancamento(l)) return Promise.resolve(notAfterToday(scheduled));
    if (scheduled >= today) return Promise.resolve(today); // Item 272.30 (ajuste): prevista hoje ou no futuro → hoje
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setPending({ tipo: l.tipo, today, scheduled });
    });
  }, []);

  const finish = useCallback((date: string | null) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setPending(null);
    resolve?.(date);
  }, []);

  const dialog = pending ? (
    <PaymentDateChoiceModal
      tipo={pending.tipo}
      today={pending.today}
      scheduled={pending.scheduled}
      onChoose={(date) => finish(date)}
      onCancel={() => finish(null)}
    />
  ) : null;

  return { choosePaymentDate, dialog };
};
