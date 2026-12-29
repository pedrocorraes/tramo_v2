import React from 'react';
import { Lock, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useUserRole } from '../../hooks/useUserRole';
import { usePlan } from '../../contexts/PlanContext.tsx';
import { FeatureKey } from '../../config/plans.ts';

// Item 276.1 (Parte E, E3 / Q-E.3 / I-3) — o cadeado: "Disponível no plano Pro/Premium" + "Conhecer os planos".
// Só owner, admin e manager veem (a mesma mensagem para os três); team, member e convidados não veem nada.
// Variantes: `chip` (um botão de barra de abas: só o cadeado e o nome, com a explicação no tooltip), `inline` (um botão
// ou campo), `block` (um bloco de tela), `page` (a rota inteira).

export const canSeeUpgradeNotice = (role: string | null | undefined): boolean =>
  role === 'owner' || role === 'admin' || role === 'manager';

interface UpgradeNoticeProps {
  feature: FeatureKey;
  variant?: 'chip' | 'inline' | 'block' | 'page';
  className?: string;
  /** rótulo do que está trancado (padrão: o nome da função no catálogo) */
  label?: string;
}

const UpgradeNotice: React.FC<UpgradeNoticeProps> = ({ feature, variant = 'inline', className = '', label }) => {
  const role = useUserRole();
  const navigate = useNavigate();
  const { featureText, planWith } = usePlan();
  if (!canSeeUpgradeNotice(role)) return null;

  const plan = planWith(feature);
  const name = label ?? featureText(feature).label;
  const available = plan ? `Disponível no plano ${plan}` : 'Não incluída no seu plano';
  const goPlans = (e?: React.MouseEvent) => { e?.preventDefault(); e?.stopPropagation(); navigate('/planos'); };

  if (variant === 'chip') {
    return (
      <button
        type="button"
        onClick={goPlans}
        title={`${name || featureText(feature).label} — ${available}. Clique para conhecer os planos.`}
        className={`px-3 py-1.5 rounded-md text-sm font-medium flex items-center gap-1.5 text-gray-400 hover:text-gray-600 ${className}`}
      >
        <Lock size={14} className="flex-shrink-0" />
        {name && <span className="hidden sm:inline">{name}</span>}
      </button>
    );
  }

  if (variant === 'inline') {
    return (
      <span
        className={`inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-dashed border-gray-300 bg-gray-50 px-2.5 py-1.5 text-xs text-gray-500 ${className}`}
        title={`${name} — ${available}`}
      >
        <Lock size={12} className="flex-shrink-0 text-gray-400" />
        <span className="font-medium text-gray-600">{name}</span>
        <span>· {available}</span>
        <button type="button" onClick={goPlans} className="font-semibold text-primary-600 hover:text-primary-700 hover:underline">
          Conhecer os planos
        </button>
      </span>
    );
  }

  if (variant === 'block') {
    return (
      <div className={`flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-gray-300 bg-gray-50 px-6 py-8 text-center ${className}`}>
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-sm">
          <Lock size={22} className="text-gray-400" />
        </div>
        <div>
          <p className="text-sm font-semibold text-gray-800">{name}</p>
          <p className="text-sm text-gray-500">{available}</p>
        </div>
        <button type="button" onClick={goPlans} className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700">
          <Sparkles size={14} /> Conhecer os planos
        </button>
      </div>
    );
  }

  return (
    <div className={`flex min-h-[60vh] flex-col items-center justify-center gap-4 p-8 text-center ${className}`}>
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gray-100">
        <Lock size={30} className="text-gray-400" />
      </div>
      <div>
        <h1 className="text-xl font-bold text-gray-900">{name}</h1>
        <p className="mt-1 text-gray-500">{available}</p>
      </div>
      <button type="button" onClick={goPlans} className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-700">
        <Sparkles size={16} /> Conhecer os planos
      </button>
    </div>
  );
};

export default UpgradeNotice;
