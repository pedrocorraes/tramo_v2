import React, { useState } from 'react';
import PaymentLink from './PaymentLink.tsx';
import type { CancelPreview, OpenInvoice, Subscription } from '../../services/subscriptionApi.ts';
import { CYCLE_LABELS, METHOD_LABELS, SUBSCRIPTION_STATUS, day, money } from '../../utils/subscriptionFormat.ts';

// A assinatura atual: plano, situacao, cobranca em aberto e cancelamento (a previa vem da API antes de confirmar).

interface Props {
  subscription: Subscription;
  preview: CancelPreview | null;
  busy: boolean;
  onPay: (invoice: OpenInvoice) => void;
  /** o endereco de pagamento da cobranca em aberto; null quando ainda precisa ser gerado */
  payUrl: string | null;
  onGenerateLink: (invoice: OpenInvoice) => void;
  onAskCancel: () => void;
  onDismissCancel: () => void;
  onConfirmCancel: (why: { reason: string; note: string }) => void;
}

const cancelText = (p: CancelPreview): string => {
  if (p.kind === 'pending') return 'A contratação ainda não foi paga e será desfeita.';
  if (p.kind === 'withdrawal') {
    return `Desistência dentro do prazo: o acesso pago termina hoje e ${money(p.refund_cents)} volta pelo mesmo meio de pagamento.`;
  }
  const refund = p.refund_cents > 0 ? ` Devolução de ${money(p.refund_cents)}.` : '';
  return `O acesso continua até ${day(p.access_until)} e não há novas cobranças.${refund}`;
};

// o que se pergunta a quem esta cancelando (opcional); as chaves sao as que o painel conhece
const REASONS: Array<[string, string]> = [
  ['price', 'O preço'],
  ['not_using', 'Não estamos usando'],
  ['missing_feature', 'Faltou uma função'],
  ['difficult', 'Difícil de usar'],
  ['competitor', 'Vamos usar outro sistema'],
  ['closing', 'O escritório está encerrando'],
  ['other', 'Outro motivo'],
];

const Item: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div>
    <dt className="text-xs text-gray-500">{label}</dt>
    <dd className="text-sm font-semibold text-gray-900">{children}</dd>
  </div>
);

const SubscriptionSummary: React.FC<Props> = ({ subscription: s, preview, busy, onPay, payUrl, onGenerateLink, onAskCancel, onDismissCancel, onConfirmCancel }) => {
  const status = SUBSCRIPTION_STATUS[s.status] ?? { text: s.status, className: 'bg-gray-100 text-gray-600' };
  const open = s.open_invoice;
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5 space-y-4" aria-label="Assinatura atual">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold text-gray-900">Plano {s.plan.name}</h2>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${status.className}`}>{status.text}</span>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Item label="Valor">{money(s.price_cents)} ({CYCLE_LABELS[s.cycle].toLowerCase()})</Item>
        <Item label="Pagamento">{METHOD_LABELS[s.payment_method]}{s.installments > 1 ? ` em ${s.installments}x` : ''}</Item>
        <Item label={s.cancel_at_period_end ? 'Acesso até' : 'Próxima cobrança'}>
          {day(s.cancel_at_period_end ? s.period_end : s.next_charge_date)}
        </Item>
        {s.coupon && <Item label="Cupom">{s.coupon.code}</Item>}
      </dl>

      {s.scheduled_change && (
        <p className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800">
          A partir de {day(s.scheduled_change.effective_at)}
          {s.scheduled_change.new_price_cents !== null ? `, o valor passa a ${money(s.scheduled_change.new_price_cents)}.` : ', o plano será atualizado.'}
        </p>
      )}

      {open && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm text-amber-900">
            {open.status === 'overdue' ? 'Cobrança vencida em ' : 'Cobrança com vencimento em '}
            {day(open.due_date)}: <strong>{money(open.principal_cents)}</strong>
            {open.status === 'overdue' ? ' (mais multa e juros do dia)' : ''}
          </p>
          <button type="button" disabled={busy} onClick={() => onPay(open)} className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50">
            {open.kind === 'first' ? 'Pagar' : 'Escolher como pagar'}
          </button>
          <PaymentLink key={open.id} url={payUrl} test={!!open.test_payment} busy={busy} emailed={open.kind === 'first'} onGenerate={() => onGenerateLink(open)} />
        </div>
      )}

      {!s.cancel_at_period_end && s.status !== 'canceled' && (
        preview ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 space-y-3">
            <p className="text-sm text-red-900">{cancelText(preview)}</p>
            {preview.kind !== 'pending' && (
              <div className="grid gap-2 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
                <label className="text-xs font-medium text-red-900">
                  Por que está cancelando? (opcional)
                  <select value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 block w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-sm text-gray-900">
                    <option value="">Prefiro não dizer</option>
                    {REASONS.map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-red-900">
                  Quer contar mais? (opcional)
                  <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className="mt-1 block w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-sm text-gray-900" />
                </label>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => onConfirmCancel({ reason, note: note.trim() })} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">
                Confirmar cancelamento
              </button>
              <button type="button" onClick={onDismissCancel} className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700">
                Manter a assinatura
              </button>
            </div>
          </div>
        ) : (
          <button type="button" disabled={busy} onClick={onAskCancel} className="text-sm font-medium text-gray-500 underline underline-offset-2 hover:text-red-700">
            Cancelar assinatura
          </button>
        )
      )}
    </section>
  );
};

export default SubscriptionSummary;
