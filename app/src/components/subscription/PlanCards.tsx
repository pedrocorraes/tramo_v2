import React from 'react';
import { Check } from 'lucide-react';
import type { CatalogPlan, Cycle } from '../../services/subscriptionApi.ts';
import { BaseKey, FeatureKey, PLAN_MODULES } from '../../config/plans.ts';
import { annualSaving, money } from '../../utils/subscriptionFormat.ts';

// Os planos lado a lado: preço no ciclo escolhido, limites e o que cada um acrescenta ao anterior.

interface Props {
  plans: CatalogPlan[];
  cycle: Cycle;
  selected: string | null;
  activeUsers: number;
  textOf: (key: FeatureKey | BaseKey) => { label: string; description: string };
  onSelect: (code: string) => void;
}

const MAX_ITEMS = 7;
const ROWS = PLAN_MODULES.flatMap((m) => m.rows);
const FEATURE_ORDER = ROWS.flatMap((r) => ('feature' in r ? [r.feature] : []));
const BASE_COUNT = ROWS.length - FEATURE_ORDER.length;

const featuresOf = (p: CatalogPlan) => FEATURE_ORDER.filter((f) => p.resources.features[f]);

const limitsOf = (p: CatalogPlan): string[] => {
  const { max_users: users, max_guests_client: clients, max_guests_builder: builders, storage_gb: storage } = p.resources.limits;
  const out = [users === null || users === undefined ? 'Usuários sem limite' : users === 1 ? '1 usuário' : `Até ${users} usuários`];
  if (storage === null) out.push('Armazenamento sem limite');
  else if (storage) out.push(`${storage} GB para arquivos`);
  if (clients === null) out.push('Clientes no portal sem limite');
  else if (clients) out.push(`${clients} ${clients === 1 ? 'cliente' : 'clientes'} no portal, por projeto`);
  if (builders === null) out.push('Construtores no portal sem limite');
  else if (builders) out.push(`${builders} ${builders === 1 ? 'construtor' : 'construtores'} no portal, por projeto`);
  return out;
};

const PlanCards: React.FC<Props> = ({ plans, cycle, selected, activeUsers, textOf, onSelect }) => (
  <div className="grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))]">
    {plans.map((p, i) => {
      const value = p.prices[cycle];
      const saving = annualSaving(p.prices);
      const features = featuresOf(p);
      const previous = i > 0 ? plans[i - 1] : null;
      // "Tudo do anterior" só quando é verdade: o painel pode montar um plano que não contém o de baixo
      const contains = !!previous && featuresOf(previous).every((f) => features.includes(f));
      const items = contains && previous ? features.filter((f) => !previous.resources.features[f]) : features;
      const shown = items.length > MAX_ITEMS ? items.slice(0, MAX_ITEMS - 1) : items;
      const isSelected = selected === p.code;
      const installments = p.annual_installments?.max ?? 1;
      return (
        <section key={p.code} aria-label={`Plano ${p.name}`} className={`flex flex-col rounded-2xl border bg-white p-5 ${isSelected ? 'border-primary-600 ring-2 ring-primary-200' : 'border-gray-200'}`}>
          <h3 className="text-lg font-bold text-gray-900">{p.name}</h3>
          <p className="mt-2 text-3xl font-bold tracking-tight text-gray-900">
            {value === null ? '—' : money(value)}
            <span className="text-sm font-medium tracking-normal text-gray-500"> {cycle === 'monthly' ? 'por mês' : 'por ano'}</span>
          </p>
          <div className="mt-1 min-h-[2.5rem] text-sm text-gray-600">
            {value === null && <p>Este plano não tem pagamento {cycle === 'monthly' ? 'mensal' : 'anual'}.</p>}
            {value !== null && cycle === 'annual' && (
              <>
                <p>Equivale a {money(Math.round(value / 12))} por mês{installments > 1 ? `, em até ${installments}x no cartão` : ''}.</p>
                {saving && <p className="font-semibold text-green-700">Economia de {money(saving.cents)} por ano ({saving.percent}%).</p>}
              </>
            )}
            {value !== null && cycle === 'monthly' && saving && <p>No anual, você economiza {money(saving.cents)} por ano ({saving.percent}%).</p>}
          </div>

          <button
            type="button"
            disabled={value === null || !p.fits_team}
            aria-pressed={isSelected}
            onClick={() => onSelect(p.code)}
            className={`mt-3 w-full rounded-lg px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${isSelected ? 'bg-primary-600 text-white' : 'border border-primary-600 text-primary-700 hover:bg-primary-50'}`}
          >
            {isSelected ? `${p.name} escolhido` : `Escolher ${p.name}`}
          </button>
          {!p.fits_team && <p className="mt-2 text-xs text-red-700">Sua equipe tem {activeUsers} pessoas ativas e não cabe neste plano.</p>}

          <ul className="mt-4 space-y-1.5 border-t border-gray-100 pt-4 text-sm font-medium text-gray-900">
            {limitsOf(p).map((t) => <li key={t}>{t}</li>)}
          </ul>

          <p className="mt-4 text-sm font-semibold text-gray-900">{contains && previous ? `Tudo do ${previous.name}, mais:` : 'Inclui:'}</p>
          <ul className="mt-2 space-y-1.5 text-sm text-gray-700">
            {shown.map((f) => (
              <li key={f} className="flex items-start gap-2"><Check size={16} className="mt-0.5 shrink-0 text-green-600" aria-hidden /> {textOf(f).label}</li>
            ))}
            {shown.length < items.length && <li className="pl-6 text-gray-500">e mais {items.length - shown.length} funções, na comparação abaixo</li>}
            {!contains && <li className="pl-6 text-gray-500">e as {BASE_COUNT} funções que todo plano tem</li>}
          </ul>
        </section>
      );
    })}
  </div>
);

export default PlanCards;
