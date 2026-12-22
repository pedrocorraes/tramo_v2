// Item 300 (R4-32): a fase do projeto escrita como a tela mostra — o status gravado 'Em Obra' aparece como
// "Acompanhamento" (Item 266); arquivado e perdido são campos próprios (`archived`, `lost`), não status.

export interface ProjectPhaseSource {
  status?: string | null;
  archived?: boolean | null;
  lost?: boolean | null;
}

export const projectPhaseLabel = (project: ProjectPhaseSource | null | undefined): string => {
  if (!project) return '';
  if (project.archived) return 'Arquivado';
  if (project.lost) return 'Proposta recusada'; // R5 (ajustes do Ralph, 09/11/2026): só o texto; o campo continua `lost`
  if (project.status === 'Em Obra') return 'Acompanhamento';
  return project.status || '';
};
