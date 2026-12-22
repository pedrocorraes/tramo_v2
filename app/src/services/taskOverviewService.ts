import { api } from '../lib/apiClient.ts';
import { teamService } from './teamService.ts';
import { calendarService } from './calendarService.ts';

export type ChecklistProgress = Record<string, { completed: number; total: number }>;
export interface BoardTasks { tasks: any[]; progress: ChecklistProgress }
export interface GanttTasks { scheduled: any[]; completedNoDate: any[]; pendingNoDate: any[] }

type Result<T> = { success: boolean; data?: T; error?: string };

// --- apoio ---------------------------------------------------------------------------------------------------------------------

const progressFromApi = (rows: Array<{ task_id: string; total: number; done: number }>): ChecklistProgress => {
    const out: ChecklistProgress = {};
    for (const r of rows || []) {
        if (r.total > 0) out[r.task_id] = { completed: r.done, total: r.total };
    }
    return out;
};

/** Os perfis do escritorio por id, inclusive arquivados (a tarefa continua apontando para quem saiu). */
const loadProfileMap = async (): Promise<Map<string, any>> => {
    const profiles = await teamService.getAllOfficeProfiles();
    return new Map<string, any>(profiles.map((p: any) => [p.id, p]));
};

const asUserIds = (ids: string[] | undefined) => (ids || []).map((user_id) => ({ user_id }));

// --- quadros (Processos do projeto e Setor) -------------------------------------------------------------------------------------

export const taskOverviewService = {
    /** Tarefas do projeto por ordem, com o responsavel, e o andamento do checklist de cada uma. */
    async getProjectBoardTasks(projectId: string): Promise<Result<BoardTasks>> {
        try {
            {
                const [tasks, progress] = await Promise.all([
                    api.get<any[]>('/api/v1/tasks', { project_id: projectId, with: 'assignee' }),
                    api.get<any[]>('/api/v1/task-checklists/progress', { project_id: projectId }),
                ]);
                if (!tasks.success) return { success: false, error: tasks.error };
                return { success: true, data: { tasks: tasks.data || [], progress: progress.success ? progressFromApi(progress.data || []) : {} } };
            }
        } catch (error: any) {
            return { success: false, error: error.message };
        }
    },

    /** Tarefas das colunas de um setor por ordem, com o responsavel, e o andamento do checklist de cada uma. */
    async getSectorBoardTasks(sectorId: string, columnIds: string[]): Promise<Result<BoardTasks>> {
        try {
            {
                if (columnIds.length === 0) return { success: true, data: { tasks: [], progress: {} } };
                const [tasks, progress] = await Promise.all([
                    api.get<any[]>('/api/v1/tasks', { sector_id: sectorId, with: 'assignee' }),
                    api.get<any[]>('/api/v1/task-checklists/progress', { sector_id: sectorId }),
                ]);
                if (!tasks.success) return { success: false, error: tasks.error };
                return { success: true, data: { tasks: tasks.data || [], progress: progress.success ? progressFromApi(progress.data || []) : {} } };
            }
        } catch (error: any) {
            return { success: false, error: error.message };
        }
    },

    /** So o andamento do checklist (a Lista do projeto, que ja tem as tarefas). */
    async getChecklistProgress(projectId: string, taskIds: string[]): Promise<ChecklistProgress> {
        if (taskIds.length === 0) return {};
        try {
            const res = await api.get<any[]>('/api/v1/task-checklists/progress', { project_id: projectId });
            return res.success ? progressFromApi(res.data || []) : {};
        } catch (error) {
            console.error('❌ Erro ao ler o andamento dos checklists:', error);
            return {};
        }
    },

    /** Todas as tarefas dos projetos (a lista de Meus Projetos). Em lotes de ids, porque a URL tem limite. */
    async getTasksOfProjects(projectIds: string[]): Promise<any[]> {
        if (projectIds.length === 0) return [];
        try {
            const res = await api.getChunked<any>('/api/v1/tasks', 'project_ids', projectIds, 200);
            return res.success ? res.data || [] : [];
        } catch (error) {
            console.error('❌ Erro ao ler as tarefas dos projetos:', error);
            return [];
        }
    },

    /** Tarefas de uma coluna (com o responsavel). `projectId` nulo = coluna de setor (so tarefas sem projeto). */
    async getTasksInColumn(columnId: string, projectId: string | null): Promise<any[]> {
        try {
            const res = await api.get<any[]>('/api/v1/tasks', { column_id: columnId, ...(projectId ? { project_id: projectId } : {}), with: 'assignee' });
            const rows = res.success ? res.data || [] : [];
            // com project_id a rota devolve tambem as avulsas da coluna; a tela quer so as do projeto (ou so as sem projeto)
            return rows.filter((t: any) => (projectId ? t.project_id === projectId : !t.project_id));
        } catch (error) {
            console.error('❌ Erro ao ler as tarefas da coluna:', error);
            return [];
        }
    },

    // --- Gantt ---------------------------------------------------------------------------------------------------------------

    /**
     * Tarefas para o Gantt. Sem `projectId` = o escritorio inteiro. `requireDueDate` = so as agendadas com inicio E prazo (os
     * Gantts de tela cheia); sem ele, basta o inicio (a aba do projeto). `includePendingNoDate` traz tambem as abertas sem data
     * (o modo de edicao da aba do projeto).
     */
    async getGanttTasks(opts: { projectId?: string; requireDueDate?: boolean; includePendingNoDate?: boolean }): Promise<Result<GanttTasks>> {
        const { projectId, requireDueDate = true, includePendingNoDate = false } = opts;
        try {
            const res = projectId
                ? await api.get<any[]>('/api/v1/tasks', { project_id: projectId })
                : await api.get<any[]>('/api/v1/tasks', { gantt: 1 });
            if (!res.success) return { success: false, error: res.error };
            const all = res.data || [];
            return {
                success: true,
                data: {
                    scheduled: all.filter((t: any) => !!t.start_date && (!requireDueDate || !!t.due_date)),
                    completedNoDate: all.filter((t: any) => t.completed === true && !t.start_date),
                    pendingNoDate: includePendingNoDate ? all.filter((t: any) => t.completed === false && !t.start_date) : [],
                },
            };
        } catch (error: any) {
            return { success: false, error: error.message };
        }
    },

    // --- Dashboard e Central de Tarefas ---------------------------------------------------------------------------------------------

    /**
     * Tudo que o Dashboard cruza: tarefas do escritorio (responsavel, seguidores, colaboradores, projeto), os itens de checklist com
     * responsavel ainda abertos (com a tarefa-mae) e as listas para o filtro "arquivado / Em Obra so na Geral". No modo API o servidor
     * ja aplicou esse filtro, entao as tres listas voltam vazias e o filtro da tela nao tira mais nada.
     */
    async getDashboardRows(_officeId: string): Promise<Result<{ tasks: any[]; checklists: any[]; archivedProjectIds: string[]; emObraProjectIds: string[]; geralColumnIds: string[] }>> {
        try {
            {
                const [res, profiles] = await Promise.all([api.get<{ tasks: any[]; checklist_items: any[] }>('/api/v1/task-overview'), loadProfileMap()]);
                if (!res.success || !res.data) return { success: false, error: res.error };
                const tasks = (res.data.tasks || []).map((t: any) => ({
                    ...t,
                    assignee: t.assignee_id ? profiles.get(t.assignee_id) ?? null : null,
                    followers: asUserIds(t.followers_ids),
                    collaborators: asUserIds(t.collaborator_ids),
                    project: t.project_id ? { id: t.project_id, nome_project: t.project?.nome_project } : null,
                }));
                const byId = new Map(tasks.map((t: any) => [t.id, t]));
                const checklists = (res.data.checklist_items || [])
                    .filter((k: any) => !k.completed && !!k.assignee_id && !!k.parent_task)
                    .map((k: any) => {
                        const parent = byId.get(k.parent_task.id) as any;
                        return {
                            ...k,
                            parent_task: {
                                ...k.parent_task,
                                completed: parent ? !!parent.completed : (k.parent_task.status || k.parent_task.task_status) === 'done',
                                project: k.parent_task.project_id ? { id: k.parent_task.project_id, nome_project: k.parent_task.project?.nome_project } : null,
                            },
                        };
                    });
                return { success: true, data: { tasks, checklists, archivedProjectIds: [], emObraProjectIds: [], geralColumnIds: [] } };
            }
        } catch (error: any) {
            console.error('❌ Erro ao carregar os dados do Dashboard:', error);
            return { success: false, error: error.message };
        }
    },

    /**
     * Tudo que a Central de Tarefas cruza: tarefas abertas (mais as concluidas ha menos de 7 dias e ainda nao arquivadas), com
     * projeto, responsavel, colaboradores e setor; os itens de checklist com responsavel abertos; as tarefas com comentario; e as
     * listas do filtro arquivado / Em Obra (vazias no modo API: o servidor ja filtrou).
     */
    async getTaskCenterRows(officeId: string | null): Promise<Result<{ tasks: any[]; checklists: any[]; archivedProjectIds: string[]; emObraProjectIds: string[]; geralColumnIds: string[]; commentTaskIds: string[] }>> {
        try {
            const sevenDaysAgo = new Date();
            sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
            const [res, profiles] = await Promise.all([api.get<{ tasks: any[]; checklist_items: any[] }>('/api/v1/task-overview'), loadProfileMap()]);
            if (!res.success || !res.data) return { success: false, error: res.error };
            const cutoff = sevenDaysAgo.getTime();
            const tasks = (res.data.tasks || [])
                // abertas, ou concluidas ha menos de 7 dias e nao arquivadas
                .filter((t: any) => t.status !== 'done' || (!!t.completed_at && new Date(t.completed_at).getTime() >= cutoff && !t.archived_at))
                .map((t: any) => ({
                    ...t,
                    assignee: t.assignee_id ? { full_name: profiles.get(t.assignee_id)?.full_name, work_capacity: profiles.get(t.assignee_id)?.work_capacity } : null,
                    collaborators: asUserIds(t.collaborator_ids),
                }))
                // prioridade, decrescente, como a consulta (ORDER BY priority DESC: no Postgres o NULL vem primeiro)
                .sort((a: any, b: any) => {
                    const pa = a.priority ?? null, pb = b.priority ?? null;
                    if (pa === pb) return 0;
                    if (pa === null) return -1;
                    if (pb === null) return 1;
                    return pa < pb ? 1 : -1;
                });
            const checklists = (res.data.checklist_items || []).filter((k: any) => !k.completed && !!k.assignee_id && !!k.parent_task).map((k: any) => {
                const parent = (res.data!.tasks || []).find((t: any) => t.id === k.parent_task.id);
                return { ...k, parent_task: { ...k.parent_task, completed: parent ? !!parent.completed : (k.parent_task.status || k.parent_task.task_status) === 'done' } };
            });
            // quem tem comentario: so entre as tarefas que a tela mostra
            const ids = new Set(tasks.map((t: any) => t.id));
            checklists.forEach((k: any) => ids.add(k.parent_task.id));
            const withComments = await calendarService.getTasksWithComments(officeId || '', [...ids]);
            return { success: true, data: { tasks, checklists, archivedProjectIds: [], emObraProjectIds: [], geralColumnIds: [], commentTaskIds: [...withComments] } };
        } catch (error: any) {
            console.error('❌ Erro ao carregar a Central de Tarefas:', error);
            return { success: false, error: error.message };
        }
    },

    // --- Controle de horas do projeto -----------------------------------------------------------------------------------------------

    /** Tarefas (com colaboradores), fases, perfis do escritorio (inclusive arquivados) e todos os lancamentos de horas do projeto. */
    async getProjectTimeData(projectId: string): Promise<Result<{ tasks: any[]; columns: any[]; profiles: any[]; logs: any[] }>> {
        try {
            {
                const [tasks, columns, logs, profiles] = await Promise.all([
                    api.get<any[]>('/api/v1/tasks', { project_id: projectId, with: 'collaborators' }),
                    api.get<any[]>(`/api/v1/projects/${projectId}/columns`),
                    api.get<any[]>('/api/v1/time-logs', { project_id: projectId }),
                    loadProfileMap(),
                ]);
                if (!tasks.success) return { success: false, error: tasks.error };
                if (!columns.success) return { success: false, error: columns.error };
                if (!logs.success) return { success: false, error: logs.error };
                const sorted = [...(logs.data || [])].sort((a: any, b: any) => (a.start_time < b.start_time ? 1 : a.start_time > b.start_time ? -1 : 0));
                return { success: true, data: { tasks: tasks.data || [], columns: columns.data || [], profiles: [...profiles.values()], logs: sorted } };
            }
        } catch (error: any) {
            console.error('❌ Erro ao carregar os dados do controle de horas:', error);
            return { success: false, error: error.message };
        }
    },
};
