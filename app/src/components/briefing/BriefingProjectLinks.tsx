import React from 'react';
import { Home, User } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { useProjectAccess } from '../../hooks/useProjectAccess.ts';
import { canOpenClientPageRule, canOpenProjectPageRule } from '../../utils/projectAccess.ts';
import PageLink from '../ui/PageLink.tsx';

// Item 304 — no cabeçalho do briefing (leitura e edição), o nome do projeto abre a página do projeto e o do cliente, a
// ficha do cliente; o voltar de lá volta para o briefing. Só vira link para quem pode abrir a página (a regra em
// utils/projectAccess.ts); para os outros, continua texto. Na edição, `onNavigate` grava e sincroniza antes de sair.

interface BriefingProjectLinksProps {
  projectId?: string | null;
  projectName: string;
  projectStatus?: string | null;
  clientId?: string | null;
  clientName: string;
  onNavigate?: (to: string) => void;
}

const BriefingProjectLinks: React.FC<BriefingProjectLinksProps> = ({
  projectId,
  projectName,
  projectStatus,
  clientId,
  clientName,
  onNavigate,
}) => {
  const { user } = useAuth();
  const access = useProjectAccess(projectId ?? null);
  const canOpenProject = !!projectId && !access.isLoading && canOpenProjectPageRule(access, projectStatus);
  const canOpenClient = !!clientId && canOpenClientPageRule(user?.role, user?.is_guest);

  return (
    <>
      {projectName && (
        <span className="flex min-w-0 items-center gap-1">
          <Home className="h-3.5 w-3.5 shrink-0" />
          {canOpenProject ? (
            <PageLink to={`/projects/${projectId}`} title="Abrir o projeto" onNavigate={onNavigate} className="truncate">
              {projectName}
            </PageLink>
          ) : (
            <span className="truncate">{projectName}</span>
          )}
        </span>
      )}
      {clientName && (
        <span className="flex min-w-0 items-center gap-1">
          <User className="h-3.5 w-3.5 shrink-0" />
          {canOpenClient ? (
            <PageLink to={`/clients/${clientId}`} title="Abrir a ficha do cliente" onNavigate={onNavigate} className="truncate">
              {clientName}
            </PageLink>
          ) : (
            <span className="truncate">{clientName}</span>
          )}
        </span>
      )}
    </>
  );
};

export default BriefingProjectLinks;
