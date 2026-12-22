/**
 * briefingCopy.ts — Item 3 da investigação de 12/2026 (decisões do Pedro, 09/12/2026): "Copiar o briefing de outro
 * projeto deste cliente", ao criar o briefing de um projeto. Funções PURAS: a lista dos briefings que podem ser copiados
 * e a montagem da cópia. A gravação é a de sempre (briefingService.createBriefing — um briefing por projeto).
 *
 * A cópia é EXATA: o mesmo modelo (template_id / template_name), a mesma visibilidade, o `data` inteiro MENOS
 * `data.itensProjeto` (o mapa aponta para os itens do projeto antigo — no projeto novo eles contariam como apagados e
 * nunca nasceriam; sem o mapa, o card mostra "Importar itens do briefing") e o título do original; nasce em andamento.
 * Não importa o modelo de processo dos projetos. Só projetos do MESMO cliente. Os itens do card não são copiados.
 *
 * Depois (depende das colunas do banco, com o Ralph): `continued_from` e `continued_from_project_name`, para a faixa
 * "Continuação de… / Continuado em…".
 */
import { ITENS_PROJETO_KEY } from './itensProjeto.ts';

/** o que a lista e a cópia precisam de um briefing (a leitura do escritório traz o projeto com o cliente) */
export interface BriefingCopySourceRow {
  id: string;
  project_id: string;
  template_id?: string | null;
  template_name?: string | null;
  visibility?: unknown;
  data?: unknown;
  title?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  project?: { nome_project?: string | null; client_id?: string | null } | null;
}

export interface BriefingCopyCandidate {
  briefingId: string;
  projectId: string;
  projectName: string;
  templateLabel: string;
  /** a última alteração do briefing (ou a criação, nos que nunca foram alterados) */
  updatedAt: string | null;
}

/**
 * Os briefings de OUTROS projetos do mesmo cliente, do alterado por último para o mais antigo. Sem cliente, nenhum
 * (a opção nem aparece). `templateLabel` dá o nome do modelo como a página do projeto mostra.
 */
export const briefingCopyCandidates = (
  briefings: BriefingCopySourceRow[],
  clientId: string | null | undefined,
  currentProjectId: string,
  templateLabel: (b: BriefingCopySourceRow) => string,
): BriefingCopyCandidate[] => {
  if (!clientId) return [];
  return briefings
    .filter((b) => b.project_id !== currentProjectId && !!b.project?.client_id && b.project.client_id === clientId)
    .map((b) => ({
      briefingId: b.id,
      projectId: b.project_id,
      projectName: (b.project?.nome_project || '').trim() || 'Projeto sem nome',
      templateLabel: templateLabel(b),
      updatedAt: b.updated_at || b.created_at || null,
    }))
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
};

export interface BriefingCopy {
  formData: Record<string, unknown>;
  templateId: string | null;
  templateName: string;
  visibility: unknown;
  title: string | null;
}

/** A cópia exata do briefing de origem, pronta para o caminho de criação de sempre. */
export const buildBriefingCopy = (source: BriefingCopySourceRow): BriefingCopy => {
  const data =
    source.data && typeof source.data === 'object' && !Array.isArray(source.data)
      ? (JSON.parse(JSON.stringify(source.data)) as Record<string, unknown>)
      : {};
  delete data[ITENS_PROJETO_KEY];
  return {
    formData: data,
    templateId: source.template_id ?? null,
    templateName: source.template_name || '',
    visibility: source.visibility ?? null,
    title: source.title?.trim() ? source.title : null,
  };
};
