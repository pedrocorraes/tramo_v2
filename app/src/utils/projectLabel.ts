// Bloco 37 (V1-12): o projeto em proposta só se lê pela gestão. Para o Coordenador e o Colaborador, a tarefa de um projeto
// assim chega com o embed `project` NULO (o project_id continua lá) — como já acontece para o Colaborador fora da equipe
// desde o Bloco 31. A tela mostra a tarefa sem o nome do projeto, com este rótulo em cinza, e nunca `project.nome_project`
// sem `?.`. Regra única: quem desenha o nome do projeto de uma tarefa passa por aqui.
//
// B2 (decisão do Pedro de 11/11/2026): o nome do projeto que não se lê vem da função do banco task_project_titles
// (Bloco 41; services/taskProjectTitleService.ts). A tarefa que recebeu o nome por ela ganha a marca `project_hidden`
// — a tela escreve o nome, mas NUNCA abre a página do projeto (o botão "Projeto" some; o clique abre a tarefa). Enquanto
// a função não existe, tudo fica como antes ("Projeto indisponível" onde a tarefa chega à tela).

import type { TaskProjectTitle, TaskProjectTitles } from '../services/taskProjectTitleService.ts';

export const PROJECT_UNAVAILABLE = 'Projeto indisponível';

export interface TaskWithProject {
  id?: string;
  project_id?: string | null;
  /** null = a tarefa tem projeto mas quem está logado não o lê; undefined = a lista não trouxe o embed */
  project?: { id?: string | null; nome_project?: string | null; name?: string | null; title?: string | null } | null;
  /** B2: o nome do projeto veio da função do banco (o projeto não se lê) — escrever o nome sim, abrir a página nunca */
  project_hidden?: boolean;
}

/** true quando a tarefa tem projeto e o embed veio nulo (o projeto não se lê). */
export const isProjectUnavailable = (task: TaskWithProject | null | undefined): boolean =>
  !!task?.project_id && task.project === null;

/** B2: a tarefa tem projeto, mas a página dele não se abre para quem está logado (o nome veio da função do banco). */
export const isProjectHidden = (task: TaskWithProject | null | undefined): boolean =>
  !!task?.project_id && task.project_hidden === true;

const nameOfEmbed = (task: TaskWithProject): string =>
  (task.project?.nome_project || task.project?.title || task.project?.name || '').trim();

/**
 * O nome do projeto da tarefa: o do embed; sem embed e com project_id, o nome que a função do banco devolveu (`titles`,
 * pela id da tarefa) ou "Projeto indisponível"; sem projeto, `fallback`.
 * Chamadas: `projectNameOf(task)`, `projectNameOf(task, 'Projeto')` (o texto da tarefa sem projeto) e
 * `projectNameOf(task, titles)` / `projectNameOf(task, titles, 'Projeto')`.
 * `project` undefined (a lista não pediu o embed) também cai em "Projeto indisponível" só quando há project_id — quem
 * quer outro texto nesse caso passa `fallback` e confere `isProjectUnavailable` antes.
 */
export const projectNameOf = (
  task: TaskWithProject | null | undefined,
  fallbackOrTitles: string | TaskProjectTitles = '',
  fallback = '',
): string => {
  const titles: TaskProjectTitles | null = typeof fallbackOrTitles === 'string' ? null : fallbackOrTitles;
  const semProjeto = typeof fallbackOrTitles === 'string' ? fallbackOrTitles : fallback;
  if (!task) return semProjeto;
  const name = nameOfEmbed(task);
  if (name) return name;
  if (task.project_id) {
    const fromFn = titles && task.id ? titles.get(task.id)?.nome?.trim() : '';
    return fromFn || PROJECT_UNAVAILABLE;
  }
  return semProjeto;
};

/**
 * A tarefa com o nome do projeto vindo da função do banco, quando o embed veio nulo (ou não veio) e a função a devolveu:
 * `project = { id, nome_project }` e `project_hidden = true`. Projeto arquivado não ganha nome (quem chama corta, como hoje).
 * Sem título para ela, volta a mesma tarefa.
 */
export const withProjectTitle = <T extends TaskWithProject>(task: T, titles: TaskProjectTitles | null | undefined): T => {
  if (!titles || !task.id || !task.project_id || nameOfEmbed(task)) return task;
  const t = titles.get(task.id);
  if (!t || t.archived || t.project_id !== task.project_id) return task;
  return { ...task, project: { id: t.project_id, nome_project: t.nome || PROJECT_UNAVAILABLE }, project_hidden: true };
};

/** O título da função para a tarefa (ou null). */
export const titleOfTask = (task: TaskWithProject | null | undefined, titles: TaskProjectTitles | null | undefined): TaskProjectTitle | null =>
  (task?.id && titles?.get(task.id)) || null;
