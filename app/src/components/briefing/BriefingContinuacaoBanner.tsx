import React from 'react';
import { CornerDownRight, CornerUpLeft } from 'lucide-react';
import { useProjectAccess } from '../../hooks/useProjectAccess.ts';
import { canOpenProjectPageRule } from '../../utils/projectAccess.ts';
import PageLink from '../ui/PageLink.tsx';

// Item 3 (decisões do Pedro, 09/12/2026; Bloco 57) — a faixa da ligação entre briefings, para a equipe: no briefing copiado,
// "Continuação do briefing de [projeto]"; no de origem, "Continuado em [projeto]". O nome do projeto abre a página dele para
// quem pode abrir (utils/projectAccess.ts); para os outros, texto. O portal mostra só o nome, sem link (GuestProjectView).

export interface BriefingLinkProjeto { projectId: string | null; nome: string; status: string | null }

interface ProjetoNomeProps { projeto: BriefingLinkProjeto }

const ProjetoNome: React.FC<ProjetoNomeProps> = ({ projeto }) => {
  const access = useProjectAccess(projeto.projectId);
  const pode = !!projeto.projectId && !access.isLoading && canOpenProjectPageRule(access, projeto.status);
  return pode
    ? <PageLink to={`/projects/${projeto.projectId}`} title="Abrir o projeto" className="font-semibold">{projeto.nome}</PageLink>
    : <span className="font-semibold">{projeto.nome}</span>;
};

interface BriefingContinuacaoBannerProps {
  origem: BriefingLinkProjeto | null;
  continuacoes: BriefingLinkProjeto[];
}

const BriefingContinuacaoBanner: React.FC<BriefingContinuacaoBannerProps> = ({ origem, continuacoes }) => {
  if (!origem && continuacoes.length === 0) return null;
  return (
    <div className="mt-1 flex flex-col gap-0.5 text-xs text-gray-600" data-briefing-ligacao>
      {origem && (
        <span className="flex items-center gap-1">
          <CornerUpLeft className="h-3.5 w-3.5 shrink-0 text-primary-500" />
          Continuação do briefing de <ProjetoNome projeto={origem} />
        </span>
      )}
      {continuacoes.length > 0 && (
        <span className="flex flex-wrap items-center gap-1">
          <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-primary-500" />
          Continuado em{' '}
          {continuacoes.map((c, i) => (
            <React.Fragment key={c.projectId || i}>
              {i > 0 && ', '}
              <ProjetoNome projeto={c} />
            </React.Fragment>
          ))}
        </span>
      )}
    </div>
  );
};

export default BriefingContinuacaoBanner;
