import React, { useState, useEffect, useMemo } from 'react';
import {
    CheckCircle2, Flag, User, Calendar, CheckSquare, Clock,
    MessageSquare, Trash2, Repeat, History, Edit3, AlertCircle, PlusCircle
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { taskActivityService, ActivityEvent, ActivityScope } from '../../services/taskActivityService';

interface ProjectActivityFeedProps {
    projectId: string;
}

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
            return { Icon: MessageSquare, colorClass: 'text-primary-600' };
        case 'hours_logged':
            return { Icon: Clock, colorClass: neutral };
        case 'schedule_block_created':
        case 'schedule_block_rescheduled':
            return { Icon: Repeat, colorClass: neutral };
        case 'schedule_block_deleted':
            return { Icon: Trash2, colorClass: neutral };
        case 'task_created':
            return { Icon: PlusCircle, colorClass: neutral };
        case 'task_deleted':
            return { Icon: Trash2, colorClass: 'text-red-500' };
        default:
            return { Icon: CheckCircle2, colorClass: neutral };
    }
};

const SCOPES: { value: ActivityScope; label: string }[] = [
    { value: 'main', label: 'Principais' },
    { value: 'all', label: 'Tudo' }
];

const ProjectActivityFeed: React.FC<ProjectActivityFeedProps> = ({ projectId }) => {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [events, setEvents] = useState<ActivityEvent[]>([]);
    const [scope, setScope] = useState<ActivityScope>('main');

    useEffect(() => {
        let isMounted = true;

        const loadActivity = async () => {
            setLoading(true);
            setError(null);

            const result = await taskActivityService.getProjectActivity(projectId, scope);
            if (!isMounted) return;

            if (result.success && result.data) {
                setEvents(result.data);
            } else {
                setError(result.error || 'Erro ao carregar o histórico de atividade.');
            }
            setLoading(false);
        };

        loadActivity();
        return () => { isMounted = false; };
    }, [projectId, scope]);

    const days = useMemo(() => taskActivityService.groupActivityByDay(events), [events]);

    const scopeToggle = (
        <div className="inline-flex p-0.5 bg-gray-100 rounded-lg" role="tablist" aria-label="Quais eventos mostrar">
            {SCOPES.map(option => (
                <button
                    key={option.value}
                    type="button"
                    role="tab"
                    aria-selected={scope === option.value}
                    onClick={() => setScope(option.value)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors ${scope === option.value ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );

    if (error) {
        return (
            <div className="p-8 text-center max-w-xl mx-auto">
                <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex flex-col items-center gap-3">
                    <AlertCircle className="text-red-600" size={40} />
                    <p className="text-sm font-semibold text-red-800">{error}</p>
                </div>
            </div>
        );
    }

    return (
        <div className="p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
                {scopeToggle}
                {!loading && (
                    <span className="text-xs text-gray-400">{events.length} evento{events.length !== 1 ? 's' : ''}</span>
                )}
            </div>

            {loading ? (
                <div className="space-y-3 animate-pulse">
                    {[...Array(4)].map((_, i) => (
                        <div key={i} className="h-14 bg-gray-100 rounded-xl border border-gray-200"></div>
                    ))}
                </div>
            ) : days.length === 0 ? (
                <div className="p-8 text-center text-gray-400 bg-gray-50 rounded-lg border border-dashed border-gray-200">
                    <p className="text-sm">
                        {scope === 'main'
                            ? 'Nenhuma atividade principal ainda. Veja "Tudo" para os detalhes.'
                            : 'Nenhuma atividade registrada ainda.'}
                    </p>
                </div>
            ) : (
                days.map(day => (
                    <div key={day.dayKey} className="bg-white border border-gray-100 rounded-xl shadow-sm overflow-hidden">
                        <div className="flex items-center justify-between px-4 py-2.5 bg-gray-50 border-b border-gray-100">
                            <span className="text-sm font-bold text-gray-700 capitalize">{day.label}</span>
                            <span className="text-xs text-gray-400">
                                {day.events.length} evento{day.events.length !== 1 ? 's' : ''}
                            </span>
                        </div>

                        <div className="divide-y divide-gray-50">
                            {day.events.map(event => {
                                const { Icon, colorClass } = getEventVisual(event);
                                const { text, quote } = taskActivityService.describeActivityEvent(event);
                                const titles: string[] = event.event_type === 'task_created' && Array.isArray(event.payload?.titles) ? event.payload.titles : [];
                                const taskLabel = titles.length > 1
                                    ? `${titles.slice(0, 3).join(', ')}${titles.length > 3 ? ` e mais ${titles.length - 3}` : ''}`
                                    : event.task_title;
                                return (
                                    <div key={event.id} className="flex items-start gap-3 px-4 py-3">
                                        <Icon size={16} className={`mt-0.5 flex-shrink-0 ${colorClass}`} />
                                        <div className="flex-1 min-w-0 text-sm text-gray-600">
                                            <div>
                                                <span className="font-bold text-gray-800">{event.actor_name}</span>{' '}
                                                {text}
                                                <span className="text-gray-400"> · </span>
                                                <span className="font-medium text-gray-700">{taskLabel}</span>
                                            </div>
                                            {quote && (
                                                <blockquote className="mt-1.5 border-l-2 border-primary-300 bg-primary-50/50 rounded-r px-3 py-1.5 text-sm text-gray-700 whitespace-pre-wrap break-words">
                                                    {quote}
                                                </blockquote>
                                            )}
                                        </div>
                                        <span className="text-xs text-gray-400 flex-shrink-0">
                                            {format(parseISO(event.created_at), 'HH:mm')}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ))
            )}
        </div>
    );
};

export default ProjectActivityFeed;
