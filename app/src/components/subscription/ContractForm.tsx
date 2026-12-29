import React, { useState } from 'react';
import type { Catalog, CatalogPlan, CouponPreview, Cycle, Installments, PaymentMethod } from '../../services/subscriptionApi.ts';
import { CYCLE_LABELS, METHOD_LABELS, money } from '../../utils/subscriptionFormat.ts';

// Contratar: ciclo, plano, forma de pagar, parcelas, cupom e aceite. Todos os valores vem da API; aqui nada e calculado
// alem de mostrar o que ela devolveu.

export interface ContractChoice {
  planCode: string;
  cycle: Cycle;
  method: PaymentMethod;
  installments: number;
  couponCode: string;
}

interface Props {
  catalog: Catalog;
  busy: boolean;
  onCheckCoupon: (code: string, planCode: string, cycle: Cycle) => Promise<{ data?: CouponPreview; error?: string }>;
  onContract: (choice: ContractChoice) => void;
}

const priceOf = (plan: CatalogPlan, cycle: Cycle) => plan.prices[cycle];

const usersText = (plan: CatalogPlan) => {
  const max = plan.resources.limits.max_users;
  return max === null || max === undefined ? 'Usuários sem limite' : `Até ${max} usuários`;
};

const ContractForm: React.FC<Props> = ({ catalog, busy, onCheckCoupon, onContract }) => {
  const [cycle, setCycle] = useState<Cycle>('monthly');
  const [planCode, setPlanCode] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('card');
  const [installments, setInstallments] = useState(1);
  const [couponText, setCouponText] = useState('');
  const [coupon, setCoupon] = useState<CouponPreview | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [accepted, setAccepted] = useState(false);

  // o cupom vale para um plano e um ciclo: mudou um dos dois, confere de novo
  const dropCoupon = () => {
    setCoupon(null);
    setCouponError(null);
    setInstallments(1);
  };

  const plan = catalog.plans.find((p) => p.code === planCode && priceOf(p, cycle) !== null && p.fits_team) ?? null;
  const price = plan ? priceOf(plan, cycle)! : 0;
  const firstCharge = coupon ? coupon.first_charge_cents : price;
  const offered: Installments | null =
    cycle === 'annual' && method === 'card' && plan ? (coupon?.installments ?? plan.annual_installments) : null;
  const chosenInstallments = offered ? Math.min(installments, offered.max) : 1;

  const applyCoupon = async () => {
    if (!plan || !couponText.trim()) return;
    setChecking(true);
    setCouponError(null);
    const r = await onCheckCoupon(couponText.trim(), plan.code, cycle);
    setChecking(false);
    if (r.data) setCoupon(r.data);
    else {
      setCoupon(null);
      setCouponError(r.error || 'Cupom não aceito.');
    }
  };

  const couponDuration = (c: CouponPreview) =>
    c.duration === 'forever' ? 'em todas as cobranças'
      : c.duration === 'repeating' ? `nas primeiras ${c.duration_charges} cobranças`
        : 'só na primeira cobrança';

  return (
    <section className="space-y-5" aria-label="Contratar um plano">
      <div className="inline-flex rounded-lg border border-gray-200 bg-white p-1">
        {(['monthly', 'annual'] as Cycle[]).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={cycle === c}
            onClick={() => { setCycle(c); dropCoupon(); }}
            className={`px-4 py-1.5 text-sm font-semibold rounded-md ${cycle === c ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
          >
            {CYCLE_LABELS[c]}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {catalog.plans.map((p) => {
          const value = priceOf(p, cycle);
          const disabled = value === null || !p.fits_team;
          const selected = plan?.code === p.code;
          return (
            <button
              key={p.code}
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              onClick={() => { setPlanCode(p.code); dropCoupon(); }}
              className={`text-left rounded-xl border p-4 bg-white disabled:opacity-50 disabled:cursor-not-allowed ${selected ? 'border-primary-600 ring-2 ring-primary-200' : 'border-gray-200 hover:border-primary-300'}`}
            >
              <span className="block text-base font-bold text-gray-900">{p.name}</span>
              <span className="block mt-1 text-xl font-bold text-gray-900">
                {value === null ? '—' : money(value)}
                <span className="text-xs font-medium text-gray-500"> {cycle === 'monthly' ? 'por mês' : 'por ano'}</span>
              </span>
              <span className="block mt-2 text-xs text-gray-500">{usersText(p)}</span>
              {!p.fits_team && (
                <span className="block mt-1 text-xs text-red-700">
                  A equipe tem {catalog.team.active_users} pessoas ativas: não cabe neste plano.
                </span>
              )}
              {value === null && <span className="block mt-1 text-xs text-gray-500">Sem opção {CYCLE_LABELS[cycle].toLowerCase()}.</span>}
            </button>
          );
        })}
      </div>

      {plan && (
        <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium text-gray-700">
              Forma de pagamento
              <select
                value={method}
                onChange={(e) => { setMethod(e.target.value as PaymentMethod); setInstallments(1); }}
                className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
              >
                {(Object.keys(METHOD_LABELS) as PaymentMethod[]).map((m) => <option key={m} value={m}>{METHOD_LABELS[m]}</option>)}
              </select>
            </label>

            {offered && offered.max > 1 && (
              <label className="block text-sm font-medium text-gray-700">
                Parcelas
                <select
                  value={chosenInstallments}
                  onChange={(e) => setInstallments(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                >
                  {offered.options.map((o) => (
                    <option key={o.n} value={o.n}>
                      {o.n === 1 ? `À vista: ${money(o.first_cents)}` : `${o.n}x de ${money(o.other_cents)} + juros`}
                    </option>
                  ))}
                </select>
                {chosenInstallments > 1 && (
                  <span className="mt-1 block text-xs font-normal text-gray-500">Os juros do parcelamento aparecem na página de pagamento.</span>
                )}
              </label>
            )}
          </div>

          <div>
            <label htmlFor="cupom" className="block text-sm font-medium text-gray-700">Cupom de desconto</label>
            <div className="mt-1 flex gap-2">
              <input
                id="cupom"
                value={couponText}
                maxLength={40}
                autoCapitalize="characters"
                onChange={(e) => { setCouponText(e.target.value.toUpperCase()); setCoupon(null); setCouponError(null); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyCoupon(); } }}
                className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
              />
              <button type="button" onClick={applyCoupon} disabled={checking || !couponText.trim()} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
                {checking ? 'Conferindo…' : 'Aplicar'}
              </button>
            </div>
            {couponError && <p role="alert" className="mt-1 text-xs text-red-700">{couponError}</p>}
            {coupon && <p className="mt-1 text-xs text-green-700">Cupom {coupon.code}: menos {money(coupon.discount_cents)}, {couponDuration(coupon)}.</p>}
          </div>

          <div className="border-t border-gray-100 pt-4">
            <p className="text-sm text-gray-500">Primeira cobrança</p>
            <p className="text-2xl font-bold text-gray-900">
              {money(firstCharge)}
              {coupon && <span className="ml-2 text-sm font-medium text-gray-400 line-through">{money(price)}</span>}
            </p>
          </div>

          <label className="flex items-start gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5 h-4 w-4" />
            <span>Li e aceito os Termos de Uso do Tramo.</span>
          </label>

          <button
            type="button"
            disabled={!accepted || busy || (!!couponText.trim() && !coupon)}
            onClick={() => onContract({ planCode: plan.code, cycle, method, installments: chosenInstallments, couponCode: coupon?.code ?? '' })}
            className="w-full rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
          >
            {busy ? 'Abrindo o pagamento…' : 'Ir para o pagamento'}
          </button>
          {!!couponText.trim() && !coupon && <p className="text-xs text-gray-500">Aplique o cupom ou apague o campo para continuar.</p>}
        </div>
      )}
    </section>
  );
};

export default ContractForm;
