import React, { useState } from 'react';
import { Check, Minus } from 'lucide-react';
import { BaseKey, FeatureKey, PLAN_MODULES, SHOWN_LIMITS, formatLimit } from '../../config/plans.ts';

// A tabela que compara os planos, por módulo: em "Conhecer os planos" e na tela da assinatura. Só mostra o que recebe.

export interface ComparedPlan {
  code: string;
  name: string;
  features: string[];
  limits: Record<string, number | null | undefined>;
}

interface Props {
  plans: ComparedPlan[];
  textOf: (key: FeatureKey | BaseKey) => { label: string; description: string };
  /** a coluna em destaque e o que ela é ("Seu plano") */
  highlight?: string | null;
  highlightLabel?: string;
  /** começa só com as funções em que os planos diferem */
  startWithDifferences?: boolean;
}

const Included: React.FC<{ yes: boolean }> = ({ yes }) => (
  <>
    {yes ? <Check size={18} className="mx-auto text-green-600" aria-hidden /> : <Minus size={16} className="mx-auto text-gray-300" aria-hidden />}
    <span className="sr-only">{yes ? 'Incluído' : 'Não incluído'}</span>
  </>
);

const PlanComparison: React.FC<Props> = ({ plans, textOf, highlight, highlightLabel = 'Seu plano', startWithDifferences = false }) => {
  const [onlyDifferences, setOnlyDifferences] = useState(startWithDifferences);
  const nameCell = 'sticky left-0 z-10 bg-white px-4 py-2 text-left font-medium text-gray-900';
  const column = (p: ComparedPlan) => (p.code === highlight ? 'bg-primary-50' : '');

  const has = (p: ComparedPlan, row: (typeof PLAN_MODULES)[number]['rows'][number]) => !('feature' in row) || p.features.includes(row.feature);
  const modules = PLAN_MODULES
    .map((m) => ({ ...m, rows: onlyDifferences ? m.rows.filter((r) => plans.some((p) => has(p, r) !== has(plans[0], r))) : m.rows }))
    .filter((m) => m.rows.length > 0);

  const section = (title: string) => (
    <tr className="border-y border-gray-200 bg-gray-50">
      <th scope="rowgroup" colSpan={plans.length + 2} className="px-4 py-1.5 text-left text-xs font-bold uppercase tracking-wide text-gray-600">
        <span className="sticky left-4">{title}</span>
      </th>
    </tr>
  );

  return (
    <div className="space-y-3">
      {plans.length > 1 && (
        <label className="inline-flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={onlyDifferences} onChange={(e) => setOnlyDifferences(e.target.checked)} className="h-4 w-4" />
          Mostrar só o que muda entre os planos
        </label>
      )}
      <div className="relative overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th scope="col" className={`${nameCell} text-gray-500`}>Função</th>
              {plans.map((p) => (
                <th key={p.code} scope="col" className={`min-w-[88px] px-2 py-3 text-center align-top font-bold text-gray-900 ${column(p)}`}>
                  {p.name}
                  {p.code === highlight && <span className="block text-[11px] font-bold uppercase tracking-wide text-primary-700">{highlightLabel}</span>}
                </th>
              ))}
              <th scope="col" className="hidden px-4 py-2 text-left font-medium text-gray-500 lg:table-cell">O que é</th>
            </tr>
          </thead>
          <tbody>
            {section('Limites')}
            {SHOWN_LIMITS.map((l) => (
              <tr key={l.key} className="border-t border-gray-100">
                <th scope="row" className={nameCell}>{l.label}</th>
                {plans.map((p) => <td key={p.code} className={`px-2 py-2 text-center text-gray-800 ${column(p)}`}>{formatLimit(l.key, p.limits[l.key])}</td>)}
                <td className="hidden px-4 py-2 text-gray-500 lg:table-cell">{l.description}</td>
              </tr>
            ))}
            <tr className="border-t border-gray-100">
              <th scope="row" className={nameCell}>Projetos e clientes</th>
              {plans.map((p) => <td key={p.code} className={`px-2 py-2 text-center text-gray-800 ${column(p)}`}>sem limite</td>)}
              <td className="hidden lg:table-cell" />
            </tr>
          </tbody>
          {modules.map((m) => (
            <tbody key={m.name}>
              {section(m.name)}
              {m.rows.map((r) => {
                const key = 'feature' in r ? r.feature : r.base;
                const { label, description } = textOf(key);
                return (
                  <tr key={key} className="border-t border-gray-100">
                    <th scope="row" className={nameCell}>
                      {label}
                      {description && <span className="mt-0.5 block max-w-[16rem] text-xs font-normal text-gray-500 lg:hidden">{description}</span>}
                    </th>
                    {plans.map((p) => <td key={p.code} className={`px-2 py-2 text-center ${column(p)}`}><Included yes={has(p, r)} /></td>)}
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

export default PlanComparison;
