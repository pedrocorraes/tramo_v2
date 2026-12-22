import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { useMyAuthorizedProjectIds } from '../../hooks/useMyAuthorizedProjectIds.ts';
import { isManagerPlusRole } from '../../utils/projectAccess.ts';
import LoadingSpinner from '../ui/LoadingSpinner.tsx';

// Item 270 (Q-270.11): /projects ("Meus Projetos") abre para owner/admin/manager e para team e member que estão na
// equipe de pelo menos um projeto; os outros voltam para o Dashboard.
const ProjectTeamRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading } = useAuth();
  const isManagerPlus = !user?.is_guest && isManagerPlusRole(user?.role);
  const canHaveTeam = !user?.is_guest && (user?.role === 'team' || user?.role === 'member');
  const { ids, isLoading: idsLoading } = useMyAuthorizedProjectIds(canHaveTeam);

  if (isLoading || (canHaveTeam && idsLoading)) return <LoadingSpinner />;
  if (isManagerPlus) return <>{children}</>;
  if (canHaveTeam && ids.size > 0) return <>{children}</>;
  return <Navigate to="/dashboard" replace />;
};

export default ProjectTeamRoute;
