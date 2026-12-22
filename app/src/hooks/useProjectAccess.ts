import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { projectTeamService } from '../services/projectTeamService.ts';
import {
    canChangeAssigneeRule,
    canChangeChecklistItemRule,
    canChangeOwnRule,
    canCreateMeetingRule,
    canDeleteContentRule,
    canDeleteFolderRule,
    canDeleteMeetingRule,
    canDeletePhaseRule,
    canEditMeetingRule,
    canDeleteTaskRule,
    canEditTaskRule,
    isManagerPlusRole,
    type PhaseAccessTarget,
    type ProjectAccessContext,
    type TaskAccessTarget,
} from '../utils/projectAccess.ts';

export interface ProjectAccess {
    /** a autorização ainda está sendo lida — até lá, o que depende dela fica escondido */
    isLoading: boolean;
    isManagerPlus: boolean;
    /** está na equipe autorizada deste projeto ("Add Equipe") */
    isAuthorized: boolean;
    /** = can_work_on_project: manager+ ou autorizado — criar tarefa, mover e reordenar, cronograma */
    canWorkOnProject: boolean;
    /** pode alterar a tarefa (manager+, autorizado, responsável ou — Item 306 — colaborador da tarefa, quando a lista vem junto) */
    canEditTask: (task: TaskAccessTarget | null | undefined) => boolean;
    /** pode apagar a tarefa (manager+; avulsa que a pessoa criou para si; o autorizado, a que ele criou e sem horas — Q-270.9) */
    canDeleteTask: (task: TaskAccessTarget | null | undefined, opts?: { hasTimeLogs?: boolean }) => boolean;
    /** criar e editar fases (manager+ ou autorizado) */
    canManagePhases: boolean;
    /** apagar fase: só vazia, para todos (BUG-36); manager+ qualquer fase vazia; o autorizado, a que ele criou — Q-270.9; a Geral nunca */
    canDeletePhase: (phase: PhaseAccessTarget | null | undefined, isEmpty: boolean) => boolean;
    /** etapas, roteiro e diário da Obra (manager+ ou autorizado) */
    canEditObra: boolean;
    /** criar atas — Item 306: manager+; o Coordenador em qualquer projeto a que chega; o Colaborador só na equipe */
    canCreateMeeting: boolean;
    /** alterar a ata — Item 306: manager+ todas; abaixo, só a que a pessoa criou (sem exigir a equipe) */
    canEditMeeting: (createdBy?: string | null) => boolean;
    /** apagar a ata — Item 306: só manager+ */
    canDeleteMeeting: boolean;
    /** eletros, referências, arquivos e pastas: ALTERAR — manager+ qualquer um; os outros, o que eles colocaram, dentro ou
     *  fora da equipe do projeto (Item 295, ajuste 4) */
    canEditOwn: (createdBy?: string | null) => boolean;
    /** eletros, referências e arquivos: APAGAR — Item 306: só manager+ (o cliente do portal continua apagando os eletros
     *  que ele mesmo cadastrou — regra do portal, Item 270) */
    canDeleteContent: (createdBy?: string | null) => boolean;
    /** pasta: APAGAR — Item 306: manager+ qualquer uma; abaixo, só a que a pessoa criou e vazia */
    canDeleteFolder: (createdBy: string | null | undefined, isEmpty: boolean) => boolean;
    /** item de checklist: apagar e mudar o texto — Item 306: manager+; abaixo, só o item que a pessoa criou */
    canChangeChecklistItem: (createdBy?: string | null) => boolean;
    /** o responsável e a estimativa da tarefa — Item 306 (08/11/2026): manager+; o team (Coordenador) só na equipe do projeto */
    canChangeAssignee: boolean;
    /** acrescentar eletros, referências, arquivos e pastas — todos com acesso ao projeto, dentro ou fora da equipe (Item 295,
     *  ajuste 4); o convidado do portal segue a regra do portal (o cliente cadastra os eletros dele) */
    canAddContent: boolean;
    /** criar e editar o briefing — manager+ sempre; o team (Coordenador) em qualquer projeto do escritório a que chega
     *  (Item 306, decisão de 07/11/2026 — antes, Item 292 (c), só na equipe); o member nunca */
    canEditBriefing: boolean;
}

// Item 270 (#65): o que a pessoa logada pode fazer neste projeto — espelha o banco (Bloco B).
// Sem projeto (tarefa avulsa ou de setor), só o papel e a autoria contam.
export const useProjectAccess = (projectId?: string | null): ProjectAccess => {
    const { user, isLoading: authLoading } = useAuth();
    const userId = user?.id || null;
    const officeId = user?.office_id || null;
    const isManagerPlus = !user?.is_guest && isManagerPlusRole(user?.role);
    const needsLookup = !authLoading && !!userId && !!officeId && !!projectId && !isManagerPlus && !user?.is_guest;

    // projeto confirmado como autorizado (guarda o id para não valer para outro projeto enquanto troca)
    const [authorizedProjectId, setAuthorizedProjectId] = useState<string | null>(null);
    const [checkedProjectId, setCheckedProjectId] = useState<string | null>(null);

    useEffect(() => {
        if (!needsLookup || !projectId || !userId || !officeId) {
            setAuthorizedProjectId(null);
            setCheckedProjectId(null);
            return;
        }
        let cancelled = false;
        projectTeamService.isMember(projectId, userId, officeId).then(isMember => {
            if (cancelled) return;
            setAuthorizedProjectId(isMember ? projectId : null);
            setCheckedProjectId(projectId);
        });
        return () => { cancelled = true; };
    }, [needsLookup, projectId, userId, officeId]);

    const isAuthorized = !!projectId && authorizedProjectId === projectId;
    const isLoading = authLoading || (needsLookup && checkedProjectId !== projectId);
    const ctx: ProjectAccessContext = useMemo(
        () => ({ userId, isManagerPlus, isAuthorized }),
        [userId, isManagerPlus, isAuthorized],
    );
    const canWorkOnProject = !!projectId && (isManagerPlus || isAuthorized);

    const canEditTask = useCallback((task: TaskAccessTarget | null | undefined) => canEditTaskRule(ctx, task), [ctx]);
    const canDeleteTask = useCallback(
        (task: TaskAccessTarget | null | undefined, opts?: { hasTimeLogs?: boolean }) => canDeleteTaskRule(ctx, task, opts?.hasTimeLogs),
        [ctx],
    );
    const canDeletePhase = useCallback(
        (phase: PhaseAccessTarget | null | undefined, isEmpty: boolean) => canDeletePhaseRule(ctx, phase, isEmpty),
        [ctx],
    );
    const role = user?.role || null;
    const isGuest = !!user?.is_guest;
    // Item 306 (decisões do Pedro de 07/11/2026, Bloco 21): atas — o Coordenador cria em qualquer projeto a que chega, o
    // Colaborador só na equipe; altera só a própria; apaga só a gestão
    const canCreateMeeting = !!projectId && !isGuest && canCreateMeetingRule(ctx, role);
    const canEditMeeting = useCallback((createdBy?: string | null) => !isGuest && canEditMeetingRule(ctx, createdBy), [ctx, isGuest]);
    const canDeleteMeeting = !isGuest && canDeleteMeetingRule(ctx);
    // Item 295 (ajuste 4): FORA da equipe do projeto, Coordenador e Colaborador acrescentam eletros, referências, arquivos e
    // pastas (como sempre puderam) e alteram o que eles colocaram. Item 306 (Bloco 21): abaixo da gestão ninguém APAGA
    // conteúdo do projeto — eletros, referências e arquivos só a gestão apaga; a pasta, quem a criou e só vazia. O cliente
    // do portal segue a regra do portal (Item 270, Q-270.7: altera e apaga os eletros que ele cadastrou).
    const canAddContent = !!user;
    const canEditOwn = useCallback((createdBy?: string | null) => canChangeOwnRule(ctx, createdBy), [ctx]);
    const canDeleteContent = useCallback(
        (createdBy?: string | null) => canDeleteContentRule(ctx) || (isGuest && !!userId && !!createdBy && createdBy === userId),
        [ctx, isGuest, userId],
    );
    const canDeleteFolder = useCallback(
        (createdBy: string | null | undefined, isEmpty: boolean) => !isGuest && canDeleteFolderRule(ctx, createdBy, isEmpty),
        [ctx, isGuest],
    );
    const canChangeChecklistItem = useCallback(
        (createdBy?: string | null) => !isGuest && canChangeChecklistItemRule(ctx, createdBy),
        [ctx, isGuest],
    );
    const canChangeAssignee = !isGuest && canChangeAssigneeRule(ctx, role);
    // Item 306 (decisão de 07/11/2026): o Coordenador edita e cria o briefing em qualquer projeto do escritório a que chega
    // (o banco já deixa; a regra "Team Edita Briefings" perde o apagar no Bloco 21)
    const canEditBriefing = !isGuest && (isManagerPlus || role === 'team');

    return {
        isLoading,
        isManagerPlus,
        isAuthorized,
        canWorkOnProject,
        canEditTask,
        canDeleteTask,
        canManagePhases: canWorkOnProject,
        canDeletePhase,
        canEditObra: canWorkOnProject,
        canCreateMeeting,
        canEditMeeting,
        canDeleteMeeting,
        canEditOwn,
        canDeleteContent,
        canDeleteFolder,
        canChangeChecklistItem,
        canChangeAssignee,
        canAddContent,
        canEditBriefing,
    };
};
