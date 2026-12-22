// Item 270 (#65): regras de edição do projeto — as mesmas do banco (Bloco B), para a tela esconder o que o banco recusa.
//   can_work_on_project = owner/admin/manager do escritório OU autorizado no projeto (project_team_members)
//   project_tasks: altera manager+, o responsável e o autorizado — o colaborador não (Q-270.8, Bloco C);
//                  apaga manager+; o autorizado apaga a tarefa de projeto que ele criou, se ninguém lançou hora
//                  (Q-270.9); na avulsa (sem projeto e sem setor), quem a criou para si também apaga
//   fases: cria e edita manager+ e autorizado; só se apaga VAZIA, para todos (BUG-36, Bloco D) — manager+ qualquer
//          fase vazia; o autorizado, a fase vazia que ele criou (Q-270.9)
//   atas: cria manager+ e autorizado; altera e apaga manager+ e o autor (Q-270.10)
//   Obra: manager+ e autorizado
//   eletros, referências, arquivos e pastas: todos criam, dentro ou fora da equipe do projeto; altera e apaga quem criou
//   ou manager+ (Item 295, ajuste 4 — o Item 292 (c) tinha deixado quem está fora da equipe só vendo)
// Item 306 (decisões do Pedro de 07/11/2026, Bloco 21 do banco) — muda o que está acima:
//   abaixo da gestão ninguém APAGA conteúdo do projeto: eletros, referências e arquivos só a gestão apaga (alterar continua
//   com quem colocou); a pasta, quem a criou e só VAZIA (a pasta com arquivos, só a gestão);
//   atas: cria a gestão, o Coordenador em qualquer projeto a que chega e o Colaborador só na equipe; altera só a própria
//   (sem exigir a equipe); apaga só a gestão;
//   o colaborador da tarefa conta como o responsável (resposta 4);
//   item de checklist: apagar e mudar o texto — a gestão, ou quem criou o item (`created_by`; os antigos, sem autor, e os
//   do modelo ficam com a gestão).
// Regras por CAMPO (Q-D.1 member, Q-D.15 avulsa própria, Q-D.16 responsável) continuam na tela que usa.

export const MANAGER_PLUS_ROLES = ['owner', 'admin', 'manager'];

export const isManagerPlusRole = (role?: string | null): boolean => MANAGER_PLUS_ROLES.includes(role || '');

// Item 304 — o nome do projeto ou do cliente vira link só para quem pode abrir a página de lá; para os outros, é texto.
/** a página do projeto: a gestão sempre; o Coordenador e o Colaborador, só os projetos da equipe deles (Q-270.11) e
 *  nunca a proposta (Item 269 — a proposta aberta é só da gestão) */
export const canOpenProjectPageRule = (
    ctx: Pick<ProjectAccessContext, 'isManagerPlus' | 'isAuthorized'>,
    projectStatus?: string | null,
): boolean => ctx.isManagerPlus || (ctx.isAuthorized && (projectStatus === 'Em Andamento' || projectStatus === 'Em Obra'));

/** a ficha do cliente (/clients/:id): só a gestão (a rota é manager+, App.tsx) */
export const canOpenClientPageRule = (role?: string | null, isGuest?: boolean): boolean => !isGuest && isManagerPlusRole(role);

export interface TaskAccessTarget {
    project_id?: string | null;
    column_id?: string | null;
    assignee_id?: string | null;
    user_id?: string | null;
    /** Item 306: os colaboradores da tarefa, quando a tela os leu (sem a lista, só o responsável conta) */
    collaborator_ids?: string[] | null;
}

/** Tarefa avulsa = sem projeto e sem coluna — a mesma condição das policies (project_id IS NULL AND column_id IS NULL).
 *  A de Escritório não tem sector_id na tarefa: o setor vem pela coluna (project_columns.sector_id), então ela tem column_id. */
export const isAvulsaTask = (task: TaskAccessTarget): boolean => !task.project_id && !task.column_id;

export interface ProjectAccessContext {
    userId: string | null;
    isManagerPlus: boolean;
    isAuthorized: boolean;
}

/** = policy project_tasks_update / can_edit_task: manager+, responsável ou autorizado no projeto da tarefa — e, desde o
 *  Item 306 (Bloco 21, resposta 4), o colaborador da tarefa, como o responsável. */
// Sem tarefa (modal abrindo para criar) as duas regras abaixo respondem "não" — nunca leem campo de null.
export const canEditTaskRule = (ctx: ProjectAccessContext, task: TaskAccessTarget | null | undefined): boolean => {
    if (!ctx.userId || !task) return false;
    if (ctx.isManagerPlus) return true;
    if (task.assignee_id === ctx.userId) return true;
    if (task.collaborator_ids?.includes(ctx.userId)) return true;
    return !!task.project_id && ctx.isAuthorized;
};

/** = policy project_tasks_delete (Bloco C): manager+; avulsa que a pessoa criou para si; o autorizado, a tarefa de
 *  projeto que ele criou e sem horas — `hasTimeLogs` precisa vir confirmado como `false` (sem a informação, não). */
export const canDeleteTaskRule = (
    ctx: ProjectAccessContext,
    task: TaskAccessTarget | null | undefined,
    hasTimeLogs?: boolean,
): boolean => {
    if (!ctx.userId || !task) return false;
    if (ctx.isManagerPlus) return true;
    if (isAvulsaTask(task)) return task.assignee_id === ctx.userId && task.user_id === ctx.userId;
    return !!task.project_id && ctx.isAuthorized && task.user_id === ctx.userId && hasTimeLogs === false;
};

export interface PhaseAccessTarget {
    project_id?: string | null;
    user_id?: string | null;
    is_general?: boolean | null;
}

/** = gatilho do Bloco D (fase com tarefa não se apaga, nem por manager+) + policy project_columns_delete (Bloco C):
 *  manager+ apaga qualquer fase vazia; o autorizado, a fase vazia que ele criou. A Geral nunca. */
export const canDeletePhaseRule = (ctx: ProjectAccessContext, phase: PhaseAccessTarget | null | undefined, isEmpty: boolean): boolean => {
    if (!ctx.userId || !phase || phase.is_general || !isEmpty) return false;
    if (ctx.isManagerPlus) return true;
    return !!phase.project_id && ctx.isAuthorized && phase.user_id === ctx.userId;
};

/** Item 306 (Bloco 21, decisão 6): criar ata — manager+; o Coordenador (team) em qualquer projeto do escritório a que
 *  chega; o Colaborador (member) só na equipe do projeto. */
export const canCreateMeetingRule = (ctx: ProjectAccessContext, role?: string | null): boolean => {
    if (!ctx.userId) return false;
    if (ctx.isManagerPlus) return true;
    if (role === 'team') return true;
    return role === 'member' && ctx.isAuthorized;
};

/** = policy de UPDATE de project_meetings (Item 306, Bloco 21): manager+ todas; abaixo, só a ata que a pessoa criou — sem
 *  exigir a equipe (as atas antigas, sem autor, só a gestão). */
export const canEditMeetingRule = (ctx: ProjectAccessContext, createdBy?: string | null): boolean => {
    if (!ctx.userId) return false;
    if (ctx.isManagerPlus) return true;
    return !!createdBy && createdBy === ctx.userId;
};

/** = policy de DELETE de project_meetings (Item 306, Bloco 21): só manager+ (nem as próprias, resposta 6). */
export const canDeleteMeetingRule = (ctx: ProjectAccessContext): boolean => !!ctx.userId && ctx.isManagerPlus;

/** = policies de UPDATE de project_items, project_references, project_files e project_folders: quem colocou ou manager+. */
export const canChangeOwnRule = (ctx: ProjectAccessContext, createdBy?: string | null): boolean => {
    if (!ctx.userId) return false;
    if (ctx.isManagerPlus) return true;
    return !!createdBy && createdBy === ctx.userId;
};

/** = policies de DELETE de project_items, project_references e project_files (Item 306, Bloco 21): só manager+ — abaixo
 *  da gestão ninguém apaga conteúdo do projeto, nem o que colocou (resposta 11). */
export const canDeleteContentRule = (ctx: ProjectAccessContext): boolean => !!ctx.userId && ctx.isManagerPlus;

/** = policy de DELETE de project_folders (Item 306, Bloco 21, resposta 5): manager+ qualquer pasta (a pasta com arquivos
 *  sai com eles — Item 301); abaixo, só a pasta que a pessoa criou e VAZIA. */
export const canDeleteFolderRule = (ctx: ProjectAccessContext, createdBy: string | null | undefined, isEmpty: boolean): boolean => {
    if (!ctx.userId) return false;
    if (ctx.isManagerPlus) return true;
    return isEmpty && !!createdBy && createdBy === ctx.userId;
};

/** Item 306 (Bloco 21; decisão do Pedro de 08/11/2026): o responsável e a estimativa da tarefa — manager+; o team
 *  (Coordenador) só nos projetos em que está na equipe; fora da equipe, e o member (Colaborador), não. Espelha a guarda
 *  a_guard_project_tasks_campos do banco. Sem projeto (avulsa ou tarefa de setor), só manager+. */
export const canChangeAssigneeRule = (ctx: ProjectAccessContext, role?: string | null): boolean => {
    if (!ctx.userId) return false;
    if (ctx.isManagerPlus) return true;
    return role === 'team' && ctx.isAuthorized;
};

/** = guarda de task_checklists (Item 306, Bloco 21, resposta 9 e decisões 2 e 3): apagar um item e mudar o texto dele —
 *  manager+; abaixo, só o item que a pessoa criou (`created_by`). Os itens do modelo (gravados com quem aplicou o modelo,
 *  a gestão) e os antigos (sem autor) ficam com a gestão. Marcar como feito segue a regra de sempre. */
export const canChangeChecklistItemRule = (ctx: ProjectAccessContext, createdBy?: string | null): boolean => {
    if (!ctx.userId) return false;
    if (ctx.isManagerPlus) return true;
    return !!createdBy && createdBy === ctx.userId;
};
