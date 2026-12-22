import { api } from '../lib/apiClient.ts';
import { currentUser } from '../lib/currentUser.ts';
import { unwrap } from '../lib/serviceResult.ts';

// Item 278.1b — as leituras do Calendário (antes direto na tela, GlobalCalendar.tsx). Mesmas consultas e mesmos
// campos de antes; o que mudou: as tarefas vêm em páginas de 1.000, as
// consultas independentes podem rodar juntas, e uma tarefa sozinha pode ser relida depois de uma gravação (sem
// recarregar o escritório inteiro). Só leitura: as gravações continuam nos serviços de sempre.

/** Os campos da tarefa no Calendário: projeto, colaboradores e o setor da fase (tarefa de Escritório). */
export const CALENDAR_TASK_SELECT =
  '*, project:projects (nome_project), collaborators:task_collaborators(user_id), column:project_columns(sector_id, sector:office_sectors(name))';

export interface CalendarBlockRow {
  id: string;
  task_id: string;
  start_time: string;
  end_time: string;
  created_at: string;
  revision_number?: number | null;
}

// A API aceita ate 5000 ids por lista em /calendar/task-extras
const EXTRAS_MAX = 5000;

interface TaskExtras {
  blocks?: CalendarBlockRow[];
  review_entered_at?: Record<string, string>;
  tasks_with_comments?: string[];
}

const chunks = <T,>(list: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};

export const calendarService = {
  /** V1-16 (Bloco 31): os projetos que quem está logado lê (o Colaborador, só os dele) — o Calendário esconde o resto. */
  async getReadableProjects(_officeId: string): Promise<{ id: string; status: string | null; archived: boolean | null }[]> {
    const res = await api.get<any[]>('/api/v1/projects', { include_lost: true });
    if (!res.success) throw new Error(res.error || 'Erro ao ler os projetos.');
    return (res.data || []).map((p) => ({ id: p.id, status: p.status ?? null, archived: p.archived ?? null }));
  },

  /** Projetos não arquivados do escritório (id e status). */
  async getActiveProjects(_officeId: string): Promise<{ id: string; status: string | null }[]> {
    return unwrap(await api.get<{ id: string; status: string | null }[]>('/api/v1/calendar/projects'));
  },

  /** Tarefas com data do escritório (todas as páginas). */
  async getDatedTasks(_officeId: string): Promise<any[]> {
    // sem o corte de 1000 linhas; project, collaborators e column{sector} no mesmo formato do PostgREST
    return unwrap(await api.get<any[]>('/api/v1/calendar/dated-tasks'));
  },

  /** Tarefas sem data e com responsável (a lista "A agendar"), todas as páginas. */
  async getUndatedAssignedTasks(_officeId: string): Promise<any[]> {
    return unwrap(await api.get<any[]>('/api/v1/calendar/undated-tasks'));
  },

  /** Tarefas antigas sem escritório, dos projetos do escritório (legado; hoje vêm vazias). Em lotes de 20 projetos. */
  async getLegacyTasks(_projectIds: string[], onlyAssigneeId: string | null): Promise<any[]> {
    // o servidor ja cruza com os projetos ativos do escritorio (e o banco esconde as sem escritorio: vem vazio)
    return unwrap(await api.get<any[]>('/api/v1/calendar/legacy-tasks', onlyAssigneeId ? { assignee_id: onlyAssigneeId } : undefined));
  },

  /** Ids das fases Geral dos projetos em acompanhamento ("Em Obra"). */
  async getGeneralColumnIds(projectIds: string[]): Promise<Set<string>> {
    if (projectIds.length === 0) return new Set();
    // o servidor devolve as fases Geral dos projetos "Em Obra"; a lista de projetos da tela filtra o resto
    return new Set(unwrap(await api.get<string[]>('/api/v1/calendar/general-columns')));
  },

  /** Itens de checklist com responsável (todos, ou só os da pessoa), com a tarefa principal. */
  async getAssignedChecklists(onlyAssigneeId: string | null): Promise<any[]> {
    return unwrap(await api.get<any[]>('/api/v1/calendar/assigned-checklists', onlyAssigneeId ? { assignee_id: onlyAssigneeId } : undefined));
  },

  /** Agendamentos adicionais (task_time_blocks) das tarefas, em lotes de 200 tarefas, juntos. */
  async getBlocksOfTasks(taskIds: string[]): Promise<CalendarBlockRow[]> {
    const ids = Array.from(new Set(taskIds.filter(Boolean)));
    if (ids.length === 0) return [];
    const parts = await Promise.all(chunks(ids, EXTRAS_MAX).map(async (batch) => unwrap(await api.post<TaskExtras>('/api/v1/calendar/task-extras', { block_task_ids: batch })).blocks || []));
    return parts.flat();
  },

  /** Última entrada em "Em Revisão" de cada tarefa (Item 224), em lotes de 200 tarefas, juntos. */
  async getReviewEnteredAt(taskIds: string[]): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    const ids = Array.from(new Set(taskIds.filter(Boolean)));
    if (ids.length === 0) return map;
    // um mapa tarefa -> ultima entrada em Revisao; quem nunca entrou fica de fora
    const parts = await Promise.all(chunks(ids, EXTRAS_MAX).map(async (batch) => unwrap(await api.post<TaskExtras>('/api/v1/calendar/task-extras', { review_task_ids: batch })).review_entered_at || {}));
    parts.forEach((part) => Object.entries(part).forEach(([taskId, at]) => map.set(taskId, at)));
    return map;
  },

  /** Quais destas tarefas têm pelo menos um comentário (só as da tela, em lotes de 200, juntos). */
  async getTasksWithComments(_officeId: string, taskIds: string[]): Promise<Set<string>> {
    const ids = Array.from(new Set(taskIds.filter(Boolean)));
    if (ids.length === 0) return new Set();
    const parts = await Promise.all(chunks(ids, EXTRAS_MAX).map(async (batch) => unwrap(await api.post<TaskExtras>('/api/v1/calendar/task-extras', { comment_task_ids: batch })).tasks_with_comments || []));
    return new Set(parts.flat());
  },

  /** Uma tarefa do Calendário, com os mesmos campos da carga (para reler só ela depois de uma gravação). */
  async getCalendarTask(taskId: string): Promise<any | null> {
    const res = await api.get<any>(`/api/v1/calendar/tasks/${taskId}`);
    if (res.status === 404) return null; // apagada (ou de outro escritorio): o PostgREST devolvia null
    return unwrap(res);
  },

  /** A linha inteira da tarefa, para abrir a janela da tarefa. */
  async getTaskRow(taskId: string): Promise<any | null> {
    const res = await api.get<any>(`/api/v1/tasks/${taskId}`);
    return res.success ? (res.data || null) : null;
  },

  /** Escritório da pessoa (reserva, quando a sessão ainda não trouxe o escritório). */
  async getOfficeIdOf(userId: string): Promise<string | null> {
    const me = currentUser.get();
    if (me && me.id === userId && me.officeId) return me.officeId;
    const res = await api.get<{ user?: { office_id?: string | null } }>('/api/v1/me');
    return res.success && res.data?.user?.office_id ? res.data.user.office_id : null;
  },
};
