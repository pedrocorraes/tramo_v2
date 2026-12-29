import React from 'react';
import { Check, Crown, Minus } from 'lucide-react';
import { usePlan } from '../contexts/PlanContext.tsx';
import { PLAN_MODULES, LIMIT_LABELS, LimitKey } from '../config/plans.ts';
import { CatalogPlan } from '../services/planCatalogService.ts';
import { useAuth } from '../contexts/AuthContext';
import SubscribeButton from '../components/plans/SubscribeButton.tsx';

// Item 276.1 — "Conhecer os planos": a página que o cadeado abre (owner, admin e manager). Os planos, o que cada um inclui e
// os textos vêm do painel administrativo (planCatalogService); a tabela segue os módulos de "Tramo — Planos".

const fmtLimit = (v: number | null | undefined) => (v === undefined ? '—' : v === null ? 'sem limite' : v === 0 ? '—' : String(v));

const Included: React.FC<{ yes: boolean }> = ({ yes }) => (
  <>
    {yes ? <Check size={18} className="mx-auto text-green-600" aria-hidden /> : <Minus size={16} className="mx-auto text-gray-300" aria-hidden />}
    <span className="sr-only">{yes ? 'Incluído' : 'Não incluído'}</span>
  </>
);

const Plans: React.FC = () => {
  const { plan: current, planLabel, info, catalog, featureText, isLoading } = usePlan();
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';

  // A coluna do plano do escritório mostra o que ele TEM (a licença guarda o que foi contratado), mesmo que o plano já
  // tenha mudado no painel ou saído de venda; as outras mostram o que está à venda agora.
  const plans: CatalogPlan[] = catalog.plans
    .filter((p) => p.on_sale || p.code === current)
    .map((p) => (info && p.code === current ? { ...p, name: planLabel, features: info.features, limits: info.limits } : p));
  if (info && !plans.some((p) => p.code === current)) {
    plans.push({ code: info.plan, name: planLabel, sort: 0, on_sale: false, features: info.features, limits: info.limits });
  }

  const nameCell = 'sticky left-0 z-10 bg-white px-4 py-2 text-left font-medium text-gray-900';
  const column = (p: CatalogPlan) => (p.code === current ? 'bg-primary-50' : '');

  const section = (title: string) => (
    <tr className="border-y border-gray-200 bg-gray-50">
      <th scope="rowgroup" colSpan={plans.length + 2} className="px-4 py-1.5 text-left text-xs font-bold uppercase tracking-wide text-gray-600">
        <span className="sticky left-4">{title}</span>
      </th>
    </tr>
  );

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><Crown size={22} className="text-amber-500" /> Planos do Tramo</h1>
        <p className="text-gray-500 mt-1">
          Seu escritório está no plano <strong className="text-gray-800">{isLoading ? '…' : planLabel}</strong>.
        </p>
      </div>

      {isOwner
        ? <SubscribeButton />
        : <p className="text-sm text-gray-500">A contratação e a troca de plano são feitas pelo Titular do escritório.</p>}

      <div className="relative overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th scope="col" className={`${nameCell} text-gray-500`}>Função</th>
              {plans.map((p) => (
                <th key={p.code} scope="col" className={`min-w-[88px] px-2 py-3 text-center align-top font-bold text-gray-900 ${column(p)}`}>
                  {p.name}
                  {p.code === current && <span className="block text-[11px] font-bold uppercase tracking-wide text-primary-700">Seu plano</span>}
                </th>
              ))}
              <th scope="col" className="hidden px-4 py-2 text-left font-medium text-gray-500 lg:table-cell">O que é</th>
            </tr>
          </thead>
          <tbody>
            {section('Limites')}
            {(Object.keys(LIMIT_LABELS) as LimitKey[]).map((k) => (
              <tr key={k} className="border-t border-gray-100">
                <th scope="row" className={nameCell}>{LIMIT_LABELS[k]}</th>
                {plans.map((p) => <td key={p.code} className={`px-2 py-2 text-center text-gray-800 ${column(p)}`}>{fmtLimit(p.limits[k])}</td>)}
                <td className="hidden px-4 py-2 text-gray-500 lg:table-cell">
                  {k === 'max_users' ? 'Só a equipe conta: convidados e colaboradores arquivados não contam.' : k === 'max_guests_client' ? 'Acesso do cliente ao portal do projeto.' : 'Acesso do construtor ao portal da obra.'}
                </td>
              </tr>
            ))}
            <tr className="border-t border-gray-100">
              <th scope="row" className={nameCell}>Projetos e clientes</th>
              {plans.map((p) => <td key={p.code} className={`px-2 py-2 text-center text-gray-800 ${column(p)}`}>sem limite</td>)}
              <td className="hidden lg:table-cell" />
            </tr>
          </tbody>
          {PLAN_MODULES.map((m) => (
            <tbody key={m.name}>
              {section(m.name)}
              {m.rows.map((r) => {
                const key = 'feature' in r ? r.feature : r.base;
                const { label, description } = featureText(key);
                return (
                  <tr key={key} className="border-t border-gray-100">
                    <th scope="row" className={nameCell}>
                      {label}
                      {description && <span className="mt-0.5 block max-w-[16rem] text-xs font-normal text-gray-500 lg:hidden">{description}</span>}
                    </th>
                    {plans.map((p) => (
                      <td key={p.code} className={`px-2 py-2 text-center ${column(p)}`}><Included yes={!('feature' in r) || p.features.includes(r.feature)} /></td>
                    ))}
                    <td className="hidden px-4 py-2 text-gray-500 lg:table-cell">{description}</td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  );
};

export default Plans;
