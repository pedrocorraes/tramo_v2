import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import TramoLogo from '../components/ui/TramoLogo.tsx';
import ContractForm, { type ContractChoice } from '../components/subscription/ContractForm.tsx';
import PlanComparison from '../components/plans/PlanComparison.tsx';
import SubscriptionSummary from '../components/subscription/SubscriptionSummary.tsx';
import PayInvoice from '../components/subscription/PayInvoice.tsx';
import ChargesHistory from '../components/subscription/ChargesHistory.tsx';
import {
  TERMS_VERSION,
  clearGestaoSession,
  exchangeCode,
  gestao,
  paymentPageUrl,
  readGestaoSession,
  type CancelPreview,
  type Catalog,
  type CheckoutResult,
  type Cycle,
  type GestaoSession,
  type Invoice,
  type OpenInvoice,
  type Result,
  type Subscription,
  type TaxInvoice,
} from '../services/subscriptionApi.ts';
import { useCheckoutVisit } from '../hooks/useCheckoutVisit.ts';
import { featureText, parseTexts } from '../services/planCatalogService.ts';
import { BaseKey, FeatureKey } from '../config/plans.ts';
import { day, money } from '../utils/subscriptionFormat.ts';

// Tela da assinatura (/assinatura?codigo=...). Abre fora da sessao do Tramo: quem identifica o escritorio e o codigo de
// uso unico que a API do Tramo pede para o Titular. Depois do pagamento, o Mercado Pago volta para este endereco, sem o
// codigo: vale a sessao guardada na aba.

interface Data {
  catalog: Catalog;
  subscription: Subscription | null;
  invoices: Invoice[];
  taxInvoices: TaxInvoice[];
}

const SETTINGS_URL = '/settings?tab=subscription';

/** /assinatura?pagar=<cobranca>: a pagina de pagamento da renovacao, aberta pelo e-mail e sem sessao. */
const Assinatura: React.FC = () => {
  const invoiceId = new URLSearchParams(useLocation().search).get('pagar');
  return invoiceId ? <PayInvoice key={invoiceId} invoiceId={invoiceId} /> : <ManageSubscription />;
};

const ManageSubscription: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [session, setSession] = useState<GestaoSession | null>(() => readGestaoSession());
  const [data, setData] = useState<Data | null>(null);
  const [expired, setExpired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<CancelPreview | null>(null);
  const [freeUntil, setFreeUntil] = useState<string | null>(null);
  const [payCodes, setPayCodes] = useState<CheckoutResult | null>(null);

  const code = new URLSearchParams(location.search).get('codigo');
  const simulated = location.pathname.includes('/sim-checkout/');

  const expire = useCallback(() => {
    clearGestaoSession();
    setSession(null);
    setData(null);
    setExpired(true);
  }, []);

  /** 401 encerra a sessao; o resto vira mensagem. Devolve true se deu certo. */
  const accept = useCallback(<T,>(r: Result<T>): r is Result<T> & { data: T } => {
    if (r.status === 401) expire();
    else if (r.error) setError(r.error);
    return r.data !== undefined;
  }, [expire]);

  // troca o codigo por uma sessao e tira o codigo do endereco
  useEffect(() => {
    if (!code) return;
    let alive = true;
    exchangeCode(code).then((r) => {
      if (!alive) return;
      if (r.data) {
        setSession(r.data);
        setExpired(false);
      } else if (r.status === 401) expire();
      else setError(r.error || 'Não foi possível abrir a assinatura.');
      navigate('/assinatura', { replace: true });
    });
    return () => { alive = false; };
  }, [code, expire, navigate]);

  const token = session?.token;
  const markChosen = useCheckoutVisit(token);

  const load = useCallback(async () => {
    if (!token) return;
    const api = gestao(token);
    const [catalog, subscription, invoices, taxInvoices] = await Promise.all([
      api.catalog(), api.subscription(), api.invoices(), api.taxInvoices(),
    ]);
    if (!accept(catalog) || !accept(subscription) || !accept(invoices) || !accept(taxInvoices)) return;
    setData({ catalog: catalog.data, subscription: subscription.data, invoices: invoices.data, taxInvoices: taxInvoices.data });
  }, [token, accept]);

  useEffect(() => { if (!code) load(); }, [code, load]);

  // voltar da pagina de pagamento pelo botao do navegador restaura a tela do cache: recarrega os dados
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) { setBusy(false); load(); } };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, [load]);

  const goToCheckout = (result: CheckoutResult) => {
    if (result.checkout.url) window.location.assign(result.checkout.url);
    else {
      setPayCodes(result);
      setBusy(false);
      load();
    }
  };

  const contract = async (choice: ContractChoice) => {
    if (!token) return;
    setBusy(true);
    setError(null);
    const r = await gestao(token).contract({
      plan_code: choice.planCode,
      cycle: choice.cycle,
      payment_method: choice.method,
      installments: choice.installments,
      accept_terms: true,
      terms_version: TERMS_VERSION,
      ...(choice.couponCode ? { coupon_code: choice.couponCode } : {}),
    });
    if (accept(r)) {
      if (r.data.checkout) return goToCheckout(r.data.checkout);
      setFreeUntil(r.data.invoice.period_end);
      await load();
      setBusy(false);
      window.scrollTo({ top: 0 });
    } else {
      setBusy(false);
      load();
    }
  };

  const pay = async ({ id: invoiceId, kind }: OpenInvoice) => {
    if (!token) return;
    // renovacao: escolhe a forma na pagina de pagamento; a primeira cobranca ja tem a forma da contratacao
    if (kind !== 'first') return navigate(paymentPageUrl(invoiceId));
    setBusy(true);
    setError(null);
    const r = await gestao(token).pay(invoiceId);
    if (accept(r)) goToCheckout(r.data);
    else setBusy(false);
  };

  /** Cria o link sem sair da tela (a primeira cobranca, quando o link venceu). */
  const generateLink = async ({ id: invoiceId }: OpenInvoice) => {
    if (!token) return;
    setBusy(true);
    setError(null);
    const r = await gestao(token).pay(invoiceId);
    if (accept(r)) {
      if (!r.data.checkout.url) setPayCodes(r.data);
      await load();
    }
    setBusy(false);
  };

  const askCancel = async () => {
    if (!token) return;
    setBusy(true);
    setError(null);
    const r = await gestao(token).cancelPreview();
    if (accept(r)) setPreview(r.data);
    setBusy(false);
  };

  const confirmCancel = async (why: { reason: string; note: string }) => {
    if (!token) return;
    setBusy(true);
    setError(null);
    const r = await gestao(token).cancel(why);
    if (accept(r)) setPreview(null);
    await load();
    setBusy(false);
  };

  const checkCoupon = async (couponCode: string, planCode: string, cycle: Cycle) => {
    if (!token) return { error: 'Sessão encerrada.' };
    const r = await gestao(token).coupon(couponCode, planCode, cycle);
    if (r.status === 401) expire();
    return r;
  };

  // os nomes das funcoes vem do painel, junto com os planos
  const texts = useMemo(() => parseTexts(data?.catalog.features), [data]);
  const textOf = (key: FeatureKey | BaseKey) => featureText({ texts }, key);

  const sub = data?.subscription ?? null;
  // renovacao: a pagina de pagamento do Tramo, que nao vence; primeira cobranca: o link que o provedor ja criou
  const open = sub?.open_invoice;
  const checkout = open && data?.invoices.find((i) => i.id === open.id)?.open_checkout;
  const payUrl = !open ? null
    : open.kind !== 'first' ? new URL(paymentPageUrl(open.id), window.location.origin).href
    : checkout?.url && new Date(checkout.expires_at).getTime() > Date.now() ? new URL(checkout.url, window.location.origin).href
    : null;
  const canContract = !sub || sub.status === 'canceled' || sub.status === 'pending';
  const loading = !expired && !data && (!!code || !!token) && !error;

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
          <TramoLogo className="h-6 w-auto" />
          <div className="min-w-0 flex-1">
            <h1 className="text-base font-bold text-gray-900">Assinatura</h1>
            {session && <p className="truncate text-xs text-gray-500">{session.office.name}</p>}
          </div>
          <a href={SETTINGS_URL} className="text-sm font-medium text-primary-600 hover:underline">Voltar ao Tramo</a>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6">
        {simulated && (
          <p className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
            Pagamento simulado: este ambiente não cobra de verdade. A confirmação é feita pelo painel administrativo.
          </p>
        )}

        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}

        {!session && !code && !error && (
          <div className="rounded-xl border border-gray-200 bg-white p-6 text-center space-y-3">
            <p className="text-sm text-gray-700">
              {expired ? 'O link venceu ou já foi usado.' : 'A assinatura é aberta por dentro do Tramo.'} Entre no Tramo como
              Titular do escritório e use o botão <strong>Assinar / Gerenciar</strong> em Configurações.
            </p>
            <a href={SETTINGS_URL} className="inline-block rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700">Ir para o Tramo</a>
          </div>
        )}

        {freeUntil && (
          <p role="status" className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
            Plano ativo. O cupom cobriu o valor inteiro e não há nada a pagar agora. A próxima cobrança vence em {day(freeUntil)}; o link chega por e-mail antes disso.
          </p>
        )}

        {loading && <p className="text-sm text-gray-500" role="status">Carregando…</p>}

        {payCodes && (
          <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-2">
            <p className="text-sm font-semibold text-gray-900">Para pagar {money(payCodes.amount_cents)}</p>
            {payCodes.checkout.pix_code && <p className="text-xs text-gray-600">Pix copia e cola:<code className="mt-1 block break-all rounded bg-gray-50 p-2 select-all">{payCodes.checkout.pix_code}</code></p>}
            {payCodes.checkout.boleto_line && <p className="text-xs text-gray-600">Linha do boleto:<code className="mt-1 block break-all rounded bg-gray-50 p-2 select-all">{payCodes.checkout.boleto_line}</code></p>}
          </div>
        )}

        {data && (
          <>
            {sub && sub.status !== 'canceled' && (
              <SubscriptionSummary
                subscription={sub}
                preview={preview}
                busy={busy}
                onPay={pay}
                payUrl={payUrl}
                onGenerateLink={generateLink}
                onAskCancel={askCancel}
                onDismissCancel={() => setPreview(null)}
                onConfirmCancel={confirmCancel}
              />
            )}

            {canContract && (
              <>
                {sub?.status === 'pending' && <p className="text-sm text-gray-600">Ainda não pagou? Você pode escolher de novo abaixo: a nova escolha substitui a anterior.</p>}
                {data.catalog.plans.length === 0
                  ? <p className="rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-600">Nenhum plano está à venda no momento. Fale com o suporte.</p>
                  : (
                    // mexeu em qualquer campo ou botao da compra: comecou a comprar
                    <div onChangeCapture={markChosen} onClickCapture={(e) => { if ((e.target as Element).closest('button')) markChosen(); }}>
                      <ContractForm catalog={data.catalog} busy={busy} textOf={textOf} onCheckCoupon={checkCoupon} onContract={contract} />
                    </div>
                  )}
              </>
            )}

            {data.catalog.plans.length > 0 && (
              <section aria-labelledby="comparar" className="space-y-3 pt-4">
                <h2 id="comparar" className="text-xl font-bold text-gray-900">Compare os planos</h2>
                <PlanComparison
                  plans={data.catalog.plans.map((p) => ({
                    code: p.code,
                    name: p.name,
                    features: Object.keys(p.resources.features).filter((k) => p.resources.features[k]),
                    limits: p.resources.limits,
                  }))}
                  textOf={textOf}
                  highlight={data.catalog.current_plan}
                  startWithDifferences
                />
              </section>
            )}

            <ChargesHistory invoices={data.invoices} taxInvoices={data.taxInvoices} />

            <button type="button" onClick={() => { setError(null); load(); }} className="text-sm font-medium text-gray-500 underline underline-offset-2 hover:text-gray-800">
              Atualizar a situação
            </button>
          </>
        )}
      </main>
    </div>
  );
};

export default Assinatura;
