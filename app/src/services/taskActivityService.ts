import { api } from '../lib/apiClient.ts';
import { format, isToday, isYesterday, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

// ============================================================================
// INTERFACES
// ============================================================================

export interface ActivityEvent {
    id: string;
    task_id: string | null;
    task_title: string;
    project_id: string;
    event_type: string;
    actor_id: string | null;
    actor_name: string;
    payload: Record<string, any>;
    created_at: string;
}

export interface ActivityTaskGroup {
    taskTitle: string;
    taskId: string | null;
    isDeleted: boolean;
    lastEventAt: string;
    events: ActivityEvent[];
}

// Item 238 — "Principais" x "Tudo" no histórico do projeto, agrupado por dia
export type ActivityScope = 'main' | 'all';

export interface ActivityDayGroup {
    dayKey: string;       // yyyy-MM-dd (dia local)
    label: string;
    events: ActivityEvent[];
}

// Mesmos rótulos de TaskDetailsModal.tsx (getStatusConfig/getPriorityConfig) —
// manter em sincronia se aqueles mudarem.
const STATUS_LABELS: Record<string, string> = {
    done: 'Concluído',
    stuck: 'Travado',
    blocked: 'Travado',
    doing: 'Em Andamento',
    in_progress: 'Em Andamento',
    review: 'Em Revisão',
    todo: 'A Fazer',
};
const getStatusLabel = (s?: string | null) => (s && STATUS_LABELS[s]) || 'Standby';

const PRIORITY_LABELS: Record<string, string> = {
    urgent: 'Urgente',
    high: 'Alta',
    medium: 'Média',
};
const getPriorityLabel = (p?: string | null) => (p && PRIORITY_LABELS[p]) || 'Baixa';

const formatDate = (iso?: string | null) => (iso ? format(parseISO(iso), 'dd/MM/yyyy') : null);
const formatDateTime = (iso?: string | null) => (iso ? format(parseISO(iso), 'dd/MM/yyyy HH:mm') : null);

const formatDuration = (totalMinutes: number) => {
    const minutes = totalMinutes || 0;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return `${m}m`;
    return `${h}h ${m > 0 ? `${m}m` : ''}`.trim();
};

// Item 238 — o que é "Principal": comentário, edição de título/descrição, troca de responsável, exclusão, tarefa criada,
// mudança de status para Concluída/Revisão/Travada e mudança do PRAZO FINAL. Todo o resto é "Detalhe".
const MAIN_TO_STATUSES = ['done', 'review', 'stuck', 'blocked'];

// Várias tarefas criadas pela mesma pessoa em até 2 min (projeto novo a partir de template) viram uma linha só
const CREATION_BURST_MS = 2 * 60 * 1000;

// ============================================================================
// SERVICE
// ============================================================================

export const taskActivityService = {
    // Busca o histórico unido de task_status_history + task_activity_log para um
    // projeto (por project_id, não task_id — inclui tarefas já excluídas, cujo
    // task_id vira NULL mas task_title/project_id ficam denormalizados na linha).
    // scope 'main' (Principais, padrão do histórico do projeto — Item 238) busca só os eventos que importam; 'all' busca tudo.
    // "Tarefa criada" não existe como evento no log: vem de project_tasks (created_at/user_id), inclusive das tarefas antigas.
    async getProjectActivity(projectId: string, scope: ActivityScope = 'all'): Promise<{ success: boolean; data?: ActivityEvent[]; error?: string }> {
        // UMA consulta no servidor (o front fazia 3 em paginas de 1000 mais uma de nomes): historico + log + "tarefa criada", inclusive de tarefas ja
        // excluidas, com actor_name e os nomes nas trocas de responsavel. As frases e a juncao das criacoes em rajada continuam aqui
        const res = await api.get<ActivityEvent[]>('/api/v1/task-activity', { project_id: projectId, scope });
        if (!res.success) {
            console.error('Erro ao buscar histórico de atividade do projeto:', res.error);
            return { success: false, error: res.error };
        }
        const events = res.data || [];
        const visible = scope === 'main' ? events.filter((event) => taskActivityService.isMainEvent(event)) : events;
        const result = taskActivityService.collapseTaskCreations(visible);
        result.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        return { success: true, data: result };
    },

    // Busca o histórico unido de task_status_history + task_activity_log para UMA
    // tarefa específica (por task_id, não project_id) — mesmo padrão de
    // getProjectActivity acima, simétrico, só troca o filtro. Funciona igual pra
    // tarefa de projeto e avulsa (project_id fica só denormalizado na linha,
    // confirmado com dado real — não é usado aqui pra filtrar nada).
    async getTaskActivity(taskId: string): Promise<{ success: boolean; data?: ActivityEvent[]; error?: string }> {
        const res = await api.get<ActivityEvent[]>('/api/v1/task-activity', { task_id: taskId });
        if (!res.success) {
            console.error('Erro ao buscar histórico de atividade da tarefa:', res.error);
            return { success: false, error: res.error };
        }
        const events = [...(res.data || [])];
        events.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        return { success: true, data: events };
    },

    // Traduz um evento já resolvido (payload já enriquecido com *_name pela
    // getProjectActivity acima) para uma frase pronta pra exibir.
    translateActivityEvent(event: ActivityEvent): string {
        const p = event.payload || {};

        switch (event.event_type) {
            case 'status_change': {
                const base = `mudou o status de ${getStatusLabel(p.from_status)} para ${getStatusLabel(p.to_status)}`;
                return p.reason ? `${base} — motivo: ${p.reason}` : base;
            }

            case 'revision_edit':
                return `mudou a revisão de ${p.old_value} para ${p.new_value}`;

            case 'priority_changed':
                return `mudou a prioridade de ${getPriorityLabel(p.old_priority)} para ${getPriorityLabel(p.new_priority)}`;

            case 'assignee_changed': {
                if (!p.old_assignee_id) return `atribuiu a tarefa para ${p.new_assignee_name}`;
                if (!p.new_assignee_id) return `removeu ${p.old_assignee_name} como responsável`;
                return `trocou o responsável de ${p.old_assignee_name} para ${p.new_assignee_name}`;
            }

            case 'content_edited': {
                const parts: string[] = [];
                if (p.old_content !== p.new_content) parts.push('o título');
                if (p.old_description !== p.new_description) parts.push('a descrição');
                if (parts.length === 0) return 'editou a tarefa';
                return `editou ${parts.join(' e ')}`;
            }

            case 'rescheduled': {
                if (!p.new_start_date && !p.new_due_date && !p.new_deadline_date) {
                    return 'desagendou a tarefa';
                }
                const parts: string[] = [];
                // Início/Fim carregam hora real (agendamento) — mostra data + hora, mesmo
                // formatDateTime já usado logo abaixo pro reagendamento de bloco secundário.
                // Prazo Final é campo só de data (input type="date" no modal, sem hora
                // própria) — continua só com formatDate, "00:00" seria enganoso ali.
                if (p.old_start_date !== p.new_start_date) {
                    parts.push(`o início para ${formatDateTime(p.new_start_date) || 'sem data'}`);
                }
                if (p.old_due_date !== p.new_due_date) {
                    parts.push(`o fim para ${formatDateTime(p.new_due_date) || 'sem data'}`);
                }
                if (p.old_deadline_date !== p.new_deadline_date) {
                    parts.push(`o prazo final para ${formatDate(p.new_deadline_date) || 'sem data'}`);
                }
                if (parts.length === 0) return 'reagendou a tarefa';
                return `alterou ${parts.join(', ')}`;
            }

            case 'checklist_item_created':
                return `adicionou "${p.content}" ao checklist`;

            case 'checklist_item_toggled':
                return p.completed ? `marcou "${p.content}" como concluído` : `desmarcou "${p.content}"`;

            case 'checklist_item_deleted':
                return `removeu "${p.content}" do checklist`;

            case 'checklist_item_assignee_changed': {
                if (!p.old_assignee_id) return `atribuiu "${p.content}" a ${p.new_assignee_name}`;
                if (!p.new_assignee_id) return `removeu ${p.old_assignee_name} de "${p.content}"`;
                return `trocou o responsável de "${p.content}" de ${p.old_assignee_name} para ${p.new_assignee_name}`;
            }

            case 'comment_added':
                return `comentou: "${p.content}"`;

            case 'hours_logged':
                if (p.is_manual) {
                    // Item 228 — manager lançando para outra pessoa: actor = quem lançou
                    return p.for_user_name
                        ? `lançou ${formatDuration(p.duration_minutes)} (manual) para ${p.for_user_name}`
                        : `lançou ${formatDuration(p.duration_minutes)} (manual)`;
                }
                return p.auto_stopped
                    ? `lançou ${formatDuration(p.duration_minutes)} via cronômetro (encerrado automaticamente)`
                    : `lançou ${formatDuration(p.duration_minutes)} via cronômetro`;

            case 'schedule_block_created':
                return 'criou um agendamento adicional (novo horário)';

            case 'schedule_block_rescheduled':
                return `reagendou o horário adicional de ${formatDateTime(p.old_start_time)} para ${formatDateTime(p.new_start_time)}`;

            case 'schedule_block_deleted':
                return 'removeu um agendamento adicional';

            case 'task_deleted':
                return 'excluiu a tarefa';

            // Item 238 — criação de tarefa (montada de project_tasks; várias em rajada viram uma linha só)
            case 'task_created':
                return p.count > 1 ? `criou ${p.count} tarefas` : 'criou a tarefa';

            // Item 238 — tipos que só existem como NOTIFICAÇÃO (o sino reaproveita este tradutor)
            case 'deadline_changed':
                return `alterou o prazo final de ${formatDate(p.old_deadline_date) || 'sem data'} para ${formatDate(p.new_deadline_date) || 'sem data'}`;

            case 'rescheduled_digest': {
                const count = p.count || (Array.isArray(p.tasks) ? p.tasks.length : 1);
                return count === 1 ? 'reagendou 1 tarefa sua' : `reagendou ${count} tarefas suas`;
            }

            default:
                return event.event_type;
        }
    },

    // Item 238 — "Principais": comentário, edição de título/descrição, troca de responsável, exclusão, tarefa criada,
    // status para Concluída/Revisão/Travada e mudança do PRAZO FINAL. O resto (reagendamento de datas, blocos, horas,
    // prioridade, checklist, outros status, revisão manual) é "Detalhe" — aparece só em "Tudo".
    isMainEvent(event: ActivityEvent): boolean {
        const p = event.payload || {};
        switch (event.event_type) {
            case 'comment_added':
            case 'content_edited':
            case 'assignee_changed':
            case 'task_deleted':
            case 'task_created':
                return true;
            case 'status_change':
                return MAIN_TO_STATUSES.includes(p.to_status);
            case 'rescheduled':
                return (p.old_deadline_date ?? null) !== (p.new_deadline_date ?? null);
            default:
                return false;
        }
    },

    // Várias criações da mesma pessoa em até 2 min (template instanciado) viram um único evento "criou N tarefas"
    collapseTaskCreations(events: ActivityEvent[]): ActivityEvent[] {
        const created = events
            .filter(event => event.event_type === 'task_created')
            .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
        const others = events.filter(event => event.event_type !== 'task_created');

        const bursts: ActivityEvent[][] = [];
        created.forEach(event => {
            const burst = bursts[bursts.length - 1];
            const last = burst && burst[burst.length - 1];
            if (last && last.actor_id === event.actor_id
                && new Date(event.created_at).getTime() - new Date(last.created_at).getTime() <= CREATION_BURST_MS) {
                burst.push(event);
            } else {
                bursts.push([event]);
            }
        });

        const merged: ActivityEvent[] = bursts.map(burst => ({
            ...burst[0],
            id: burst.length === 1 ? burst[0].id : `created-burst-${burst[0].id}`,
            task_id: burst.length === 1 ? burst[0].task_id : null,
            task_title: burst.length === 1 ? burst[0].task_title : `${burst.length} tarefas`,
            payload: { count: burst.length, titles: burst.map(event => event.task_title) },
        }));

        return [...others, ...merged];
    },

    // Frase + citação para o histórico do projeto: o texto do comentário e o motivo do "Travado" aparecem em destaque
    describeActivityEvent(event: ActivityEvent): { text: string; quote?: string } {
        const p = event.payload || {};
        switch (event.event_type) {
            case 'comment_added':
                return { text: 'comentou', quote: p.content };
            case 'status_change':
                return {
                    text: `mudou o status de ${getStatusLabel(p.from_status)} para ${getStatusLabel(p.to_status)}`,
                    quote: p.reason ? `Motivo: ${p.reason}` : undefined,
                };
            default:
                return { text: taskActivityService.translateActivityEvent(event) };
        }
    },

    // Agrupa por dia (local), do mais recente para o mais antigo. Espera `events` já ordenados do mais novo ao mais velho.
    groupActivityByDay(events: ActivityEvent[]): ActivityDayGroup[] {
        const groups = new Map<string, ActivityDayGroup>();

        events.forEach(event => {
            const date = parseISO(event.created_at);
            const dayKey = format(date, 'yyyy-MM-dd');
            let group = groups.get(dayKey);
            if (!group) {
                const dayMonth = format(date, 'dd/MM');
                const label = isToday(date) ? `Hoje · ${dayMonth}`
                    : isYesterday(date) ? `Ontem · ${dayMonth}`
                    : format(date, "EEEE · dd/MM/yyyy", { locale: ptBR });
                group = { dayKey, label, events: [] };
                groups.set(dayKey, group);
            }
            group.events.push(event);
        });

        return Array.from(groups.values()).sort((a, b) => b.dayKey.localeCompare(a.dayKey));
    },

    // Agrupa por task_title (não task_id — tarefas excluídas têm task_id NULL em
    // todas as suas linhas, já que o FK usa ON DELETE SET NULL). Grupos ordenados
    // pelo evento mais recente primeiro.
    groupActivityByTask(events: ActivityEvent[]): ActivityTaskGroup[] {
        const groups = new Map<string, ActivityTaskGroup>();

        events.forEach(event => {
            const key = event.task_title;
            let group = groups.get(key);
            if (!group) {
                group = {
                    taskTitle: event.task_title,
                    taskId: event.task_id,
                    isDeleted: false,
                    lastEventAt: event.created_at,
                    events: [],
                };
                groups.set(key, group);
            }

            group.events.push(event);
            if (!group.taskId && event.task_id) group.taskId = event.task_id;
            if (event.event_type === 'task_deleted') group.isDeleted = true;
            if (new Date(event.created_at).getTime() > new Date(group.lastEventAt).getTime()) {
                group.lastEventAt = event.created_at;
            }
        });

        return Array.from(groups.values())
            .sort((a, b) => new Date(b.lastEventAt).getTime() - new Date(a.lastEventAt).getTime());
    },
};