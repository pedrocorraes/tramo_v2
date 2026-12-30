import React, { useCallback, useEffect, useState } from 'react';
import TramoLogo from '../ui/TramoLogo.tsx';
import TrustSeals from './TrustSeals.tsx';
import { paymentPage, readGestaoSession, type CheckoutResult, type PaymentMethod, type PaymentPage } from '../../services/subscriptionApi.ts';
import { CYCLE_LABELS, METHOD_LABELS, day, money } from '../../utils/subscriptionFormat.ts';

// Pagina de pagamento de uma renovacao (/assinatura?pagar=...). Chega pelo link do e-mail, sem entrar no Tramo. O cliente
// escolhe a forma e so entao a API cria o link do Mercado Pago, que volta para ca depois do pagamento.

const METHOD_HINTS: Record<PaymentMethod, string> = {
  pix: 'Aprovação na hora.',
  card: 'Os dados do cartão são informados no Mercado Pago.',
  boleto: 'Pode levar até 3 dias úteis para confirmar.',
};

const LEFT_KEY = 'tramo:pagando';
const RECHECK_MS = 5000;
const RECHECKS = 24;

/** Se a pessoa saiu daqui para pagar esta cobranca (a aba guarda ate ela ser confirmada). */
const leftToPay = (id: string): boolean => {
  try {
    return sessionStorage.getItem(LEFT_KEY) === id;
  } catch {
    return false;
  }
};

const markLeft = (id: string | null) => {
  try {
    if (id) sessionStorage.setItem(LEFT_KEY, id);
    else sessionStorage.removeItem(LEFT_KEY);
  } catch {
    /* sem armazenamento */
  }
};

const PayInvoice: React.FC<{ invoiceId: string }> = ({ invoiceId }) => {
  const [invoice, setInvoice] = useState<PaymentPage | null>(null);
  const [chosen, setChosen] = useState<PaymentMethod | null>(null);
  const [installments, setInstallments] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState<CheckoutResult | null>(null);
  const [waiting, setWaiting] = useState(() => leftToPay(invoiceId));

  const load = useCallback(async () => {
    const r = await paymentPage.load(invoiceId);
    if (!r.data) {
      setError(r.status === 404 ? 'Esta cobrança não existe. Confira se o endereço foi copiado inteiro.' : r.error || 'Não foi possível abrir a cobrança.');
      return;
    }
    setError(null);
    setInvoice(r.data);
    if (!r.data.open) {
      markLeft(null);
      setWaiting(false);
    }
  }, [invoiceId]);

  useEffect(() => { load(); }, [load]);

  // voltou do pagamento: confere sozinha por dois minutos
  useEffect(() => {
    if (!waiting) return;
    let left = RECHECKS;
    const timer = window.setInterval(() => {
      left -= 1;
      load();
      if (left <= 0) window.clearInterval(timer);
    }, RECHECK_MS);
    return () => window.clearInterval(timer);
  }, [waiting, load]);

  // o botao Voltar do navegador restaura a tela como estava: destrava o botao
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      setBusy(false);
      setWaiting(leftToPay(invoiceId));
      load();
    };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, [invoiceId, load]);

  const methods = invoice?.payment_methods ?? [];
  const method = chosen && methods.includes(chosen) ? chosen : null;
  const offered = method === 'card' && invoice?.installments && invoice.installments.max > 1 ? invoice.installments : null;
  const parts = offered ? Math.min(installments, offered.max) : 1;

  const pay = async () => {
    if (!method) return;
    setBusy(true);
    setError(null);
    const r = await paymentPage.pay(invoiceId, method, parts);
    if (r.data?.checkout.url) {
      markLeft(invoiceId);
      window.location.assign(r.data.checkout.url);
      return;
    }
    if (r.data) setCodes(r.data);
    else {
      await load();
      setError(r.error || 'Não foi possível gerar o pagamento.');
    }
    setBusy(false);
  };

  const inSession = !!readGestaoSession();

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-xl items-center gap-4 px-4 py-3">
          <TramoLogo className="h-6 w-auto" />
          <h1 className="flex-1 text-base font-bold text-gray-900">Renovação do plano</h1>
          <a href={inSession ? '/assinatura' : '/'} className="text-sm font-medium text-primary-600 hover:underline">
            {inSession ? 'Voltar à assinatura' : 'Ir para o Tramo'}
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
        {!invoice && !error && <p className="text-sm text-gray-500" role="status">Carregando…</p>}

        {invoice && (
          <section className="rounded-xl border border-gray-200 bg-white p-5" aria-label="Cobrança">
            <p className="text-sm text-gray-600">{invoice.office}</p>
            <p className="font-semibold text-gray-900">Plano {invoice.plan}, {CYCLE_LABELS[invoice.cycle].toLowerCase()}</p>
            <p className="mt-3 text-3xl font-bold text-gray-900">{money(invoice.amount_cents)}</p>
            <p className="mt-1 text-sm text-gray-600">
              {invoice.days_late > 0
                ? `Venceu em ${day(invoice.due_date)}. Inclui ${money(invoice.fee_cents)} de multa e ${money(invoice.interest_cents)} de juros, calculados hoje.`
                : `Vencimento em ${day(invoice.due_date)}.`}
              {invoice.discount_cents > 0 && ` Já com ${money(invoice.discount_cents)} de desconto do cupom.`}
            </p>
          </section>
        )}

        {invoice && !invoice.open && (
          <p role="status" className={`rounded-lg border p-4 text-sm ${invoice.status === 'paid' ? 'border-green-200 bg-green-50 text-green-800' : 'border-gray-200 bg-white text-gray-700'}`}>
            {invoice.status === 'paid'
              ? `Pagamento confirmado. O plano está renovado até ${day(invoice.period_end)}.`
              : 'Esta cobrança não está mais em aberto. Não há nada a pagar aqui.'}
          </p>
        )}

        {invoice?.open && waiting && (
          <p role="status" className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
            Já pagou? Estamos aguardando a confirmação do Mercado Pago, e esta página se atualiza sozinha. Não pague de novo.
          </p>
        )}

        {codes && (
          <div className="space-y-2 rounded-xl border border-gray-200 bg-white p-5">
            <p className="text-sm font-semibold text-gray-900">Para pagar {money(codes.amount_cents)}</p>
            {codes.checkout.pix_code && <p className="text-xs text-gray-600">Pix copia e cola:<code className="mt-1 block select-all break-all rounded bg-gray-50 p-2">{codes.checkout.pix_code}</code></p>}
            {codes.checkout.boleto_line && <p className="text-xs text-gray-600">Linha do boleto:<code className="mt-1 block select-all break-all rounded bg-gray-50 p-2">{codes.checkout.boleto_line}</code></p>}
          </div>
        )}

        {invoice?.open && (
          <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-5">
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-gray-900">Como você quer pagar?</legend>
              <div className="space-y-2">
                {methods.map((m) => (
                  <label key={m} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${method === m ? 'border-primary-600 bg-primary-50' : 'border-gray-200 hover:bg-gray-50'}`}>
                    <input type="radio" name="forma" value={m} checked={method === m} onChange={() => { setChosen(m); setInstallments(1); }} className="mt-0.5 h-4 w-4" />
                    <span className="text-sm">
                      <span className="block font-medium text-gray-900">{METHOD_LABELS[m]}</span>
                      <span className="block text-gray-600">{METHOD_HINTS[m]}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            {offered && (
              <label className="block text-sm font-medium text-gray-700">
                Parcelas
                <select value={parts} onChange={(e) => setInstallments(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">
                  {offered.options.map((o) => (
                    <option key={o.n} value={o.n}>{o.n === 1 ? `À vista: ${money(o.first_cents)}` : `${o.n}x de ${money(o.other_cents)} + juros`}</option>
                  ))}
                </select>
                {parts > 1 && <span className="mt-1 block text-xs font-normal text-gray-500">Os juros do parcelamento aparecem na página de pagamento.</span>}
              </label>
            )}

            <button type="button" disabled={!method || busy} onClick={pay} className="w-full rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50">
              {busy ? 'Abrindo o pagamento…' : 'Ir para o pagamento'}
            </button>
            {!method && <p className="text-xs text-gray-500">Escolha uma forma de pagamento para continuar.</p>}
          </section>
        )}

        {invoice?.open && <TrustSeals />}
      </main>
    </div>
  );
};

export default PayInvoice;
