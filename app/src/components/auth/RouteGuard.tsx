import React, { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { usePermission } from '../../hooks/usePermission';
import { usePlan } from '../../contexts/PlanContext.tsx';
import { Role } from '../../config/rbac-rules';
import { FeatureKey } from '../../config/plans.ts';
import LoadingSpinner from '../ui/LoadingSpinner';
import UpgradeNotice, { canSeeUpgradeNotice } from '../plans/UpgradeNotice.tsx';

// Item 276.1 (Parte E, E4) — o guard único das rotas: papel E plano.
// Papel insuficiente → Dashboard (como o <Protect minRole> das rotas fazia desde o Item 269).
// Plano sem a função → owner/admin/manager veem o cadeado na própria rota; team/member voltam ao Dashboard.
// Nunca decide com o plano ainda não carregado (spinner).

interface RouteGuardProps {
  minRole?: Role;
  feature?: FeatureKey | FeatureKey[];
  children: ReactNode;
}

const RouteGuard: React.FC<RouteGuardProps> = ({ minRole, feature, children }) => {
  const { hasMinRole, role } = usePermission();
  const plan = usePlan();

  if (minRole && !hasMinRole(minRole)) return <Navigate to="/dashboard" replace />;

  if (feature) {
    if (plan.isLoading) return <LoadingSpinner />;
    if (!plan.has(feature)) {
      const list = Array.isArray(feature) ? feature : [feature];
      const missing = list.find((f) => !plan.has(f)) ?? list[0];
      return canSeeUpgradeNotice(role) ? <UpgradeNotice feature={missing} variant="page" /> : <Navigate to="/dashboard" replace />;
    }
  }

  return <>{children}</>;
};

export default RouteGuard;
