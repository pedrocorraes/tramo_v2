import { api } from '../lib/apiClient.ts';
import { asPostgrest } from '../lib/serviceResult.ts';
import { taskTimeBlockService } from './taskTimeBlockService.ts';
import { recalculateTaskEstimate } from './taskEstimateService.ts';

// Item 270 (#65): o banco (RLS) recusa alterar e apagar sem dar erro — 0 linhas; criar sem permissão dá 42501.
// As mensagens abaixo trocam o silêncio por um aviso claro (a tela desfaz a mudança e recarrega).
const TASK_NO_PERMISSION_CREATE = 'Sem permissão para criar tarefa neste projeto — só quem está na equipe do projeto e owner, admin e manager criam.';
const TASK_NO_PERMISSION_EDIT = 'Sem permissão para alterar esta tarefa — só o responsável, quem está na equipe do projeto e owner, admin e manager alteram (o colaborador lança hora, marca o item dele e comenta).';
const TASK_NO_PERMISSION_MOVE = 'Sem permissão para mover tarefas neste projeto — só quem está na equipe do projeto e owner, admin e manager movem.';
const TASK_NO_PERMISSION_DELETE = 'Sem permissão para apagar esta tarefa — owner, admin e manager apagam qualquer uma; quem está na equipe do projeto apaga só a que criou, se ninguém lançou hora nela.';

// ============================================================================
// INTERFACES
// ============================================================================

export interface ProjectTask {
    id: string;
    project_id?: string;
    office_id: string;
    column_id?: string;
    content: string;
    description?: string;
    priority?: 'low' | 'medium' | 'high' | 'urgent';
    status?: string;
    task_status?: string;
    completed?: boolean;
    assignee_id?: string;
    start_date?: string;
    due_date?: string;
    deadline_date?: string;
    blocked_reason?: string | null;
    revision_count?: number;
    estimated_hours?: number;
    programmed_hours?: number;
    order_index: number;
    user_id: string;
    created_at: string;
    /** quem criou a tarefa (Bloco 21 do v1: o Coordenador não apaga a tarefa de outra pessoa) */
    created_by?: string | null;
    updated_at?: string;
    completed_at?: string | null;
    archived_at?: string | null;
    recurrence_id?: string | null;

    // --- CAMPOS PARA ITENS DE CHECKLIST (TAREFAS VIRTUAIS) ---
    is_checklist_item?: boolean;
    parent_task_id?: string;
    parent_task_title?: string;
    original_id?: string;

    // --- Campo auxiliar para filtro no Frontend ---
    followers_ids?: string[];
    // Colaborador de Tarefa — Etapa 4: mesmo padrão de followers_ids acima.
    collaborator_ids?: string[];
}

export interface CreateTaskParams {
    project_id?: string;
    column_id?: string;
    content: string;
    description?: string;
    priority?: 'low' | 'medium' | 'high' | 'urgent';
    status?: string;
    assignee_id?: string | null;
    start_date?: string | null;
    due_date?: string | null;
    deadline_date?: string | null;
    estimated_hours?: number;
    position?: number;
    user_id?: string;
}

export interface UpdateTaskParams {
    content?: string;
    description?: string;
    priority?: 'low' | 'medium' | 'high' | 'urgent';
    status?: string;
    task_status?: string;
    assignee_id?: string | null;
    start_date?: string | null;
    due_date?: string | null;
    deadline_date?: string | null;
    blocked_reason?: string | null;
    archived_at?: string | null;
    estimated_hours?: number;
    column_id?: string | null;
    order_index?: number;
    completed?: boolean;
    completed_at?: string | null;
}

// ============================================================================
// SERVICE
// ============================================================================

export const projectTaskService = {

    // --- BUSCA GLOBAL UNIFICADA (TAREFAS + CHECKLISTS) ---
    // Item 275.8 (H do 274.14): gravações que as telas faziam direto no banco — a MESMA chamada e a MESMA resposta
    // ({ data, error }) de antes; quem chama trata o resultado como já tratava (sem mudar comportamento).
    updateCardColorRaw(taskId: string, cardColor: string | null, _officeId: string | null): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
        return api.patch(`/api/v1/tasks/${taskId}`, { card_color: cardColor || null }).then(asPostgrest);
    },

    async getAllTasksGlobal(_userId: string) {
        // UMA chamada: tarefas do escritorio (sem o corte de 1000), com projeto, fase/setor, seguidores e colaboradores, status normalizado,
        // sem projeto arquivado e, em projeto "Em Obra", so a Geral; mais os itens de checklist com responsavel (viram tarefas virtuais aqui)
        const res = await api.get<{ tasks: any[]; checklist_items: any[] }>('/api/v1/task-overview');
        if (!res.success || !res.data) return { success: false, error: res.error };
        const realTasks = (res.data.tasks || []).map((t: any) => ({
            ...t,
            status: t.status || t.task_status || (t.completed ? 'done' : 'standby'),
            followers_ids: t.followers_ids || [],
            collaborator_ids: t.collaborator_ids || [],
        }));
        const virtualTasks = (res.data.checklist_items || [])
            .filter((item: any) => !!item.parent_task)
            .map((item: any) => {
                const parent = item.parent_task;
                const itemStatus = item.status || (item.completed ? 'done' : 'todo');
                return {
                    id: `chk_${item.id}`,
                    original_id: item.id,
                    project_id: parent.project_id,
                    office_id: parent.office_id,
                    column_id: parent.column_id,
                    content: item.content,
                    description: `Item de checklist em: ${parent.content}`,
                    priority: parent.priority,
                    start_date: parent.start_date,
                    due_date: parent.due_date,
                    deadline_date: parent.deadline_date,
                    status: itemStatus,
                    task_status: itemStatus,
                    completed: item.completed,
                    assignee_id: item.assignee_id,
                    order_index: 9999,
                    user_id: item.user_id,
                    created_at: item.created_at,
                    is_checklist_item: true,
                    parent_task_id: parent.id,
                    parent_task_title: parent.content,
                    project: parent.project,
                    recurrence_id: parent.recurrence_id ?? null,
                } as ProjectTask;
            });
        return { success: true, data: [...realTasks, ...virtualTasks] };
    },

    // --- MÉTODOS ORIGINAIS ---

    async getTasksByProject(projectId: string) {
        const res = await api.get<ProjectTask[]>('/api/v1/tasks', { project_id: projectId });
        return res.success ? { success: true, data: (res.data || []) as ProjectTask[] } : { success: false, error: res.error };
    },

    async createTask(params: CreateTaskParams) {
        // nasce "A Fazer" e vai para o fim da fase; escritorio e autor vem do token (user_id no corpo daria 400); projeto, fase e responsavel tem de ser do escritorio
        const res = await api.post<ProjectTask>('/api/v1/tasks', {
            project_id: params.project_id || undefined,
            column_id: params.column_id || undefined,
            content: params.content,
            description: params.description,
            priority: params.priority || 'low',
            status: params.status || 'todo',
            assignee_id: params.assignee_id || undefined,
            start_date: params.start_date || undefined,
            due_date: params.due_date || undefined,
            deadline_date: params.deadline_date || undefined,
            estimated_hours: params.estimated_hours,
            order_index: params.position,
        });
        if (res.success) return { success: true, data: res.data as ProjectTask };
        console.error('Error creating task:', res.error);
        return { success: false, error: res.status === 403 ? TASK_NO_PERMISSION_CREATE : res.error };
    },

    // Duplica uma tarefa avulsa (project_id null) pra uma nova data — mesma restrição
    // já aplicada no botão "Repetir" (recorrência). Copia conteúdo e checklist; não
    // copia horas/comentários/histórico (nascem vazios naturalmente numa tarefa nova).
    async duplicateTask(taskId: string, newDate: string): Promise<{ success: boolean; data?: ProjectTask; error?: string }> {
        // mesma hora e duracao em outra data (UTC), nasce "A Fazer", com o checklist; so tarefa avulsa (422 para as de projeto)
        const res = await api.post<ProjectTask>(`/api/v1/tasks/${taskId}/duplicate`, { new_date: newDate });
        if (res.success) return { success: true, data: res.data };
        return { success: false, error: res.status === 422 ? 'Duplicação disponível apenas para tarefas avulsas.' : res.error };
    },

    // Uma tarefa por id (Item 234 — Header abre o TaskDetailsModal a partir do cronômetro)
    /**
     * Item 301 (v1, Bloco 25): tirar o responsável de uma tarefa agendada também a desagenda (o banco não deixa tarefa
     * agendada sem responsável). scheduled = a tarefa tem início/fim ou agendamento a mais nesta rodada.
     */
    async getUnscheduleImpact(taskId: string): Promise<{ success: boolean; scheduled: boolean; error?: string }> {
        const task = await api.get<{ start_date: string | null; due_date: string | null; revision_count: number | null }>(`/api/v1/tasks/${taskId}`);
        if (!task.success || !task.data) return { success: false, scheduled: false, error: task.error || 'Tarefa não encontrada.' };
        if (task.data.start_date || task.data.due_date) return { success: true, scheduled: true };
        const blocos = await api.get<{ id: string; revision_number: number | null }[]>(`/api/v1/tasks/${taskId}/time-blocks`);
        if (!blocos.success) return { success: false, scheduled: false, error: blocos.error };
        const rodada = task.data.revision_count ?? 0;
        return { success: true, scheduled: (blocos.data || []).some((b) => b.revision_number == null || b.revision_number === rodada) };
    },

    /** Item 301 (v1): tira o início e o fim, os agendamentos a mais desta rodada e, por fim, o responsável. */
    async removeAssigneeAndUnschedule(taskId: string): Promise<{ success: boolean; error?: string }> {
        const task = await api.get<{ start_date: string | null; due_date: string | null; revision_count: number | null }>(`/api/v1/tasks/${taskId}`);
        if (!task.success || !task.data) return { success: false, error: task.error || 'Tarefa não encontrada.' };
        const blocos = await api.get<{ id: string; revision_number: number | null }[]>(`/api/v1/tasks/${taskId}/time-blocks`);
        if (!blocos.success) return { success: false, error: blocos.error };
        // (1) o início e o fim
        if (task.data.start_date || task.data.due_date) {
            const upd = await this.updateTask(taskId, { start_date: null, due_date: null } as UpdateTaskParams);
            if (!upd.success) return { success: false, error: upd.error };
        }
        // (2) os agendamentos a mais desta rodada
        const rodada = task.data.revision_count ?? 0;
        const ids = (blocos.data || []).filter((b) => b.revision_number == null || b.revision_number === rodada).map((b) => b.id);
        if (ids.length > 0) {
            const del = await taskTimeBlockService.deleteBlocksByIds(ids);
            if (del.error) return { success: false, error: 'A tarefa ficou sem início e fim, mas os agendamentos a mais não foram removidos, e o responsável continua. Tente de novo.' };
        }
        // (3) o responsável
        const sem = await this.updateTask(taskId, { assignee_id: null } as UpdateTaskParams);
        if (!sem.success) return { success: false, error: `A tarefa foi desagendada, mas o responsável não foi tirado: ${sem.error || 'o banco recusou.'}` };
        const recalc = await recalculateTaskEstimate(taskId);
        if (!recalc.success) console.error('Erro ao recalcular estimativa:', recalc.error);
        return { success: true };
    },

    async getTaskById(taskId: string): Promise<{ success: boolean; data?: ProjectTask; error?: string }> {
        const res = await api.get<ProjectTask>(`/api/v1/tasks/${taskId}`);
        return res.success ? { success: true, data: res.data as ProjectTask } : { success: false, error: res.error };
    },

    async updateTask(taskId: string, updates: UpdateTaskParams) {
        // --- INTERCEPTAÇÃO PARA CHECKLISTS ---
        if (taskId.startsWith('chk_')) {
            const realId = taskId.replace('chk_', '');
            const updatePayload: any = {};

            if (updates.status) updatePayload.status = updates.status;
            if (updates.task_status) updatePayload.status = updates.task_status;

            if (updates.completed !== undefined) {
                updatePayload.completed = updates.completed;
                if (updates.completed) updatePayload.status = 'done';
                else if (updatePayload.status === 'done') updatePayload.status = 'todo';
            }
            else if (updatePayload.status) {
                updatePayload.completed = (updatePayload.status === 'done');
            }

            // marcar = completed + status juntos; desmarcar um item `done` volta para `todo`
            if (Object.keys(updatePayload).length > 0) {
                const res = await api.patch(`/api/v1/checklist-items/${realId}`, updatePayload);
                if (!res.success) return { success: false, error: res.error };
            }
            return { success: true };
        }

        // --- ATUALIZAÇÃO NORMAL DE TAREFAS ---
        // a regra de status do front (`completed` <-> `done`, status e task_status iguais) e o carimbo do completed_at rodam no servidor;
        // o completed_at enviado seria ignorado, entao nem vai
        const apiKeys = ['content', 'description', 'priority', 'status', 'task_status', 'assignee_id', 'start_date', 'due_date', 'deadline_date', 'blocked_reason', 'archived_at', 'estimated_hours', 'column_id', 'order_index', 'completed'];
        const body = Object.fromEntries(Object.entries(updates).filter(([key, v]) => apiKeys.includes(key) && v !== undefined));
        const res = await api.patch<ProjectTask>(`/api/v1/tasks/${taskId}`, body);
        if (res.success) return { success: true, data: res.data as ProjectTask };
        if (res.status === 403 || res.status === 404) return { success: false, error: TASK_NO_PERMISSION_EDIT };
        // fase, projeto ou responsavel de outro escritorio (ou apagados com a janela aberta)
        if (res.code && res.code.startsWith('REF-')) return { success: false, error: 'A fase, o projeto ou o responsável escolhido não existe mais. Feche a janela e abra a tarefa de novo.' };
        return { success: false, error: res.error };
    },

    async batchUpdateOrderIndexes(updates: { id: string; order_index: number; column_id?: string }[]) {
        if (!updates || updates.length === 0) return { success: true };

        // TUDO OU NADA numa transacao: uma tarefa que o banco nao deixa mexer desfaz o lote inteiro (nunca a lista pela metade)
        const res = await api.post('/api/v1/tasks/reorder', { updates: updates.map(({ id, order_index, column_id }) => ({ id, order_index, column_id })) });
        if (res.success) return { success: true };
        console.error('Erro em batchUpdateOrderIndexes:', res.error);
        return { success: false, error: res.status === 403 ? TASK_NO_PERMISSION_MOVE : res.error };
    },

    // --- ÚNICO PONTO DE ESCRITA DE revision_count (Item 16) ---
    // Não adicionamos revision_count a UpdateTaskParams/allowedKeys de propósito — a única forma
    // de editar esse campo deve ser por aqui, com auditoria em task_status_history.
    //
    // LIMITAÇÃO DE ATOMICIDADE: duas escritas em tabelas diferentes não têm transação entre si sem uma
    // função de banco (RPC). Por isso a auditoria é gravada PRIMEIRO, e só se ela tiver sucesso é
    // que o contador é atualizado — isso garante que o contador nunca muda sem uma linha de
    // auditoria correspondente já existir. O caso residual não coberto: se a auditoria gravar mas
    // a atualização do contador falhar logo em seguida (ex.: rede caiu no meio), fica uma linha de
    // auditoria "órfã" registrando uma mudança que não chegou a valer. Uma função no banco (RPC)
    // envolvendo as duas escritas na mesma transação seria a forma de fechar esse gap por completo.
    async updateRevisionCount(taskId: string, _oldCount: number, newCount: number) {
        // auditoria e contador na MESMA transacao; o valor antigo vem do banco (oldCount nao e mais usado)
        const res = await api.put<ProjectTask>(`/api/v1/tasks/${taskId}/revision-count`, { new_count: newCount });
        return res.success ? { success: true, data: res.data as ProjectTask } : { success: false, error: res.error };
    },

    async deleteTask(taskId: string) {
        if (taskId.startsWith('chk_')) {
            const out = await api.del(`/api/v1/checklist-items/${taskId.replace('chk_', '')}`);
            return out.success ? { success: true } : { success: false, error: out.error };
        }
        // a serie de repeticoes passa para a proxima pelo gatilho do banco; sem como passar, 422 e nada e apagado
        const res = await api.del(`/api/v1/tasks/${taskId}`);
        if (res.success) return { success: true };
        if (res.status === 403 || res.status === 404) return { success: false, error: TASK_NO_PERMISSION_DELETE };
        if (res.status === 422) {
            return { success: false, error: `A tarefa não foi apagada: ela é a primeira de uma série de repetições e não deu para passar a série para a próxima repetição (${res.error}). Tente de novo.` };
        }
        return { success: false, error: res.error };
    }
};