import React from 'react';
import { Crown } from 'lucide-react';
import { usePlan } from '../contexts/PlanContext.tsx';
import { CatalogPlan } from '../services/planCatalogService.ts';
import { useAuth } from '../contexts/AuthContext';
import PlanComparison from '../components/plans/PlanComparison.tsx';
import SubscribeButton from '../components/plans/SubscribeButton.tsx';

// Item 276.1 — "Conhecer os planos": a página que o cadeado abre (owner, admin e manager). Os planos, o que cada um inclui e
// os textos vêm do painel administrativo (planCatalogService); a tabela segue os módulos de "Tramo — Planos".

const Plans: React.FC = () => {
  const { plan: current, planLabel, info, catalog, featureText, isLoading } = usePlan();
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';

  // A coluna do plano do escritório mostra o que ele TEM (a licença guarda o que foi contratado), mesmo que o plano já
  // tenha mudado no painel ou saído de venda; as outras mostram o que está à venda agora.
  const plans: CatalogPlan[] = catalog.plans
    .filter((p) => p.on_sale || p.code === current)
    .map((p) => (info && p.code === current ? { ...p, name: planLabel, features: info.features, limits: { ...info.limits, storage_gb: info.storage_gb } } : p));
  if (info && !plans.some((p) => p.code === current)) {
    plans.push({ code: info.plan, name: planLabel, sort: 0, on_sale: false, features: info.features, limits: { ...info.limits, storage_gb: info.storage_gb } });
  }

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

      <PlanComparison plans={plans} textOf={featureText} highlight={current} />
    </div>
  );
};

export default Plans;
