import { taskOverviewService } from './taskOverviewService.ts';
import { comparePriorityDesc } from '../utils/priorityOrder.ts';

// Item 293 (v1): as leituras da Central de Tarefas. Na API as três vêm numa consulta só, já filtrada no servidor
// (GET da Central em taskOverviewService.getTaskCenterRows); este service mantém os nomes que as telas do v1 chamam.

export const taskCenterService = {
    /** As tarefas abertas e as concluídas desde `doneSince` (não arquivadas), por prioridade (a mais alta primeiro). */
    async getTasks(officeId: string | null, _doneSince: string): Promise<any[]> {
        const res = await taskOverviewService.getTaskCenterRows(officeId);
        if (!res.success || !res.data) throw new Error(res.error || 'Erro ao carregar as tarefas');
        return [...res.data.tasks].sort((a, b) => comparePriorityDesc(a, b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    },

    /** Ids das tarefas do escritório que têm comentário (o ícone do cartão). */
    async getCommentedTaskIds(officeId: string): Promise<string[]> {
        const res = await taskOverviewService.getTaskCenterRows(officeId);
        if (!res.success || !res.data) throw new Error(res.error || 'Erro ao carregar os comentários');
        return res.data.commentTaskIds;
    },

    /** Item 195 — itens de checklist não concluídos e com responsável, com os campos da tarefa-pai. */
    async getAssignedOpenChecklistItems(): Promise<any[]> {
        const res = await taskOverviewService.getTaskCenterRows(null);
        if (!res.success || !res.data) throw new Error(res.error || 'Erro ao carregar os itens de checklist');
        return res.data.checklists;
    },
};
