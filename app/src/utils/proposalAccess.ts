// Item 269 (#64, decisão do Pedro em 16/10/2026): proposta só para owner, admin e manager.
// Regra única de "proposta aberta": a mesma da página do projeto — o quadro, o Gantt, o modal de tarefa
// e os links "abrir projeto" usam estas funções, para não existirem duas regras (BUG-19).

export const PROPOSAL_ROLES = ['owner', 'admin', 'manager'];

export const canSeeProposals = (role?: string | null): boolean => PROPOSAL_ROLES.includes(role || '');

const normalise = (s?: string | null) => (s || '').toLowerCase().trim();

/**
 * Proposta aberta = sem fechamento (`closed_at`), status fora da produção ('Em Andamento' / 'Em Obra')
 * e com linha em `project_proposals`, status "Proposta" ou status/etapa do funil.
 */
export const isOpenProposalProject = (
  project: { status?: string | null; stage?: string | null },
  proposal: { closed_at?: string | null } | null,
  crmStages: string[],
): boolean => {
  // Item 265 (#54 / BUG-29): proposta FECHADA nunca volta para a tela de proposta
  if (proposal?.closed_at) return false;
  // 'Em Andamento' e 'Em Obra' são sempre produção, qualquer que seja a etapa do funil
  if (project.status === 'Em Obra' || project.status === 'Em Andamento') return false;
  const statusNorm = normalise(project.status);
  const stageNorm = normalise(project.stage);
  const isInCrmFunnel = crmStages.some(s => normalise(s) === statusNorm)
    || (!!project.stage && crmStages.some(s => normalise(s) === stageNorm));
  return !!proposal || statusNorm === 'proposta' || isInCrmFunnel;
};
