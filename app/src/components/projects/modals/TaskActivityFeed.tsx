import React, { useState, useEffect } from 'react';
import {
    CheckCircle2, Flag, User, Calendar, CheckSquare, Clock,
    MessageSquare, Trash2, Repeat, History, Edit3, AlertCircle
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { taskActivityService, ActivityEvent } from '../../../services/taskActivityService';

interface TaskActivityFeedProps {
    taskId: string;
}

// Mesmo mapeamento de ícone por tipo de evento de ProjectActivityFeed.tsx
// (getEventVisual) — duplicado aqui de propósito, não importado: os dois
// arquivos não compartilham módulo de utilidades (mesmo padrão já usado em
// outros pontos do projeto, ex: parseDateSafe/isAllDayTimestamp). Manter em
// sincronia se a lista de event_type mudar em algum dos dois lugares.
const getEventVisual = (event: ActivityEvent) => {
    const neutral = 'text-gray-400';
    switch (event.event_type) {
        case 'status_change': {
            const isBlocked = ['blocked', 'stuck'].includes(event.payload?.to_status);
            return { Icon: CheckCircle2, colorClass: isBlocked ? 'text-red-500' : neutral };
        }
        case 'revision_edit':
            return { Icon: History, colorClass: neutral };
        case 'priority_changed':
            return { Icon: Flag, colorClass: neutral };
        case 'assignee_changed':
            return { Icon: User, colorClass: neutral };
        case 'content_edited':
            return { Icon: Edit3, colorClass: neutral };
        case 'rescheduled':
            return { Icon: Calendar, colorClass: neutral };
        case 'checklist_item_created':
        case 'checklist_item_toggled':
        case 'checklist_item_deleted':
        case 'checklist_item_assignee_changed':
            return { Icon: CheckSquare, colorClass: neutral };
        case 'comment_added':
            return { Icon: MessageSquare, colorClass: neutral };
        case 'hours_logged':
            return { Icon: Clock, colorClass: neutral };
        case 'schedule_block_created':
        case 'schedule_block_rescheduled':
            return { Icon: Repeat, colorClass: neutral };
        case 'schedule_block_deleted':
            return { Icon: Trash2, colorClass: neutral };
        case 'task_deleted':
            return { Icon: Trash2, colorClass: 'text-red-500' };
        default:
            return { Icon: CheckCircle2, colorClass: neutral };
    }
};

// Lista simples de eventos de UMA tarefa — diferente de ProjectActivityFeed.tsx
// (que agrupa por tarefa, pensado pra visão de projeto inteiro com várias
// tarefas). Aqui já é uma tarefa só, então a lista é sempre plana, sem
// agrupamento/expansão. Funciona igual pra tarefa de projeto e avulsa — o
// filtro é só por task_id, project_id não entra na conta.
const TaskActivityFeed: React.FC<TaskActivityFeedProps> = ({ taskId }) => {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [events, setEvents] = useState<ActivityEvent[]>([]);

    useEffect(() => {
        let isMounted = true;

        const loadActivity = async () => {
            setLoading(true);
            setError(null);

            const result = await taskActivityService.getTaskActivity(taskId);
            if (!isMounted) return;

            if (result.success && result.data) {
                setEvents(result.data);
            } else {
                setError(result.error || 'Erro ao carregar o histórico da tarefa.');
            }
            setLoading(false);
        };

        loadActivity();
        return () => { isMounted = false; };
    }, [taskId]);

    if (loading) {
        return (
            <div className="space-y-2 animate-pulse">
                {[...Array(3)].map((_, i) => (
                    <div key={i} className="h-14 bg-gray-100 rounded-xl border border-gray-200"></div>
                ))}
            </div>
        );
    }

    if (error) {
        return (
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex flex-col items-center gap-2 text-center">
                <AlertCircle className="text-red-600" size={28} />
                <p className="text-xs font-semibold text-red-800">{error}</p>
            </div>
        );
    }

    if (events.length === 0) {
        return (
            <div className="text-center py-8 text-gray-400 bg-gray-50 rounded-lg border border-dashed border-gray-200">
                <History size={24} className="mx-auto mb-2 opacity-30" />
                <p className="text-xs">Nenhuma atividade registrada ainda.</p>
            </div>
        );
    }

    return (
        <div className="divide-y divide-gray-50 bg-white border border-gray-100 rounded-xl overflow-hidden">
            {events.map(event => {
                const { Icon, colorClass } = getEventVisual(event);
                return (
                    <div key={event.id} className="flex items-start gap-3 px-4 py-3">
                        <Icon size={16} className={`mt-0.5 flex-shrink-0 ${colorClass}`} />
                        <div className="flex-1 min-w-0 text-sm text-gray-600">
                            <span className="font-bold text-gray-800">{event.actor_name}</span>{' '}
                            {taskActivityService.translateActivityEvent(event)}
                        </div>
                        <span className="text-xs text-gray-400 flex-shrink-0">
                            {format(parseISO(event.created_at), 'dd/MM HH:mm')}
                        </span>
                    </div>
                );
            })}
        </div>
    );
};

export default TaskActivityFeed;
