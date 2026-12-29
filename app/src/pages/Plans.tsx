import React from 'react';
import { Check, Crown, Lock } from 'lucide-react';
import { usePlan } from '../contexts/PlanContext.tsx';
import {
  PlanId, PLAN_ORDER, PLAN_LABELS, PLAN_ADDITIONS, PLAN_LIMITS, FEATURE_LABELS, LIMIT_LABELS, LimitKey,
} from '../config/plans.ts';
import { useAuth } from '../contexts/AuthContext';
import SubscribeButton from '../components/plans/SubscribeButton.tsx';

// Item 276.1 — "Conhecer os planos": a página que o cadeado abre (owner, admin e manager). Tudo vem do catálogo.
// Sem cobrança nem troca de plano aqui (isso vem com a plataforma de licenças — E-7b).

const PLAN_INTRO: Record<PlanId, string> = {
  basic: 'Gestão de projetos, tarefas, equipe e o financeiro do dia a dia.',
  pro: 'Tudo do Basic, mais análise de horas, orçamento, relatórios, portal do cliente e obra completa.',
  premium: 'Tudo do Pro, mais propostas e funil, métricas, portal do construtor e a marca do escritório.',
};

const fmtLimit = (v: number | null) => (v === null ? 'sem limite' : String(v));

const Plans: React.FC = () => {
  const { plan: current, planLabel } = usePlan();
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><Crown size={22} className="text-amber-500" /> Planos do Tramo</h1>
        <p className="text-gray-500 mt-1">
          Seu escritório está no plano <strong className="text-gray-800">{planLabel}</strong>. Cada plano inclui tudo o que o anterior tem.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {PLAN_ORDER.map((id) => {
          const isCurrent = id === current;
          const included = current ? PLAN_ORDER.indexOf(id) <= PLAN_ORDER.indexOf(current) : false;
          return (
            <div key={id} className={`rounded-2xl border bg-white p-6 shadow-sm flex flex-col gap-4 ${isCurrent ? 'border-primary-400 ring-2 ring-primary-100' : 'border-gray-200'}`}>
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-gray-900">{PLAN_LABELS[id]}</h2>
                  {isCurrent && <span className="text-[11px] font-bold uppercase tracking-wide text-primary-700 bg-primary-50 px-2 py-0.5 rounded-full">Seu plano</span>}
                </div>
                <p className="text-sm text-gray-500 mt-1">{PLAN_INTRO[id]}</p>
              </div>

              <ul className="space-y-1.5 text-sm">
                {id !== 'basic' && <li className="text-gray-400 italic">Tudo do plano {PLAN_LABELS[PLAN_ORDER[PLAN_ORDER.indexOf(id) - 1]]}, mais:</li>}
                {PLAN_ADDITIONS[id].map((f) => (
                  <li key={f} className="flex items-start gap-2 text-gray-700">
                    {included ? <Check size={16} className="mt-0.5 flex-shrink-0 text-green-600" /> : <Lock size={14} className="mt-1 flex-shrink-0 text-gray-300" />}
                    <span>{FEATURE_LABELS[f]}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-auto border-t border-gray-100 pt-3 text-xs text-gray-500 space-y-1">
                {(Object.keys(LIMIT_LABELS) as LimitKey[]).map((k) => (
                  <p key={k}><span className="text-gray-400">{LIMIT_LABELS[k]}:</span> <strong className="text-gray-700">{fmtLimit(PLAN_LIMITS[id][k])}</strong></p>
                ))}
                <p><span className="text-gray-400">Projetos e clientes:</span> <strong className="text-gray-700">sem limite</strong></p>
              </div>
            </div>
          );
        })}
      </div>

      {isOwner
        ? <SubscribeButton />
        : <p className="text-sm text-gray-500">A contratação e a troca de plano são feitas pelo Titular do escritório.</p>}
    </div>
  );
};

export default Plans;
