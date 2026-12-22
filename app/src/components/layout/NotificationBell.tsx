import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useOpenFromHere } from '../../hooks/useBackNavigation.ts';
import { Bell } from 'lucide-react';
import { parseISO, formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { notificationService, AppNotification } from '../../services/notificationService';
import { projectTaskService, ProjectTask } from '../../services/projectTaskService';
import TaskDetailsModal from '../projects/modals/TaskDetailsModal';
import { useHiddenProposalIds } from '../../hooks/useHiddenProposalIds.ts';
import { useSystemDialog } from '../../hooks/useSystemDialog.tsx';

const NotificationBell: React.FC = () => {
    const openFromHere = useOpenFromHere();
    const wrapperRef = useRef<HTMLDivElement>(null);

    const [unreadCount, setUnreadCount] = useState(0);
    const [isOpen, setIsOpen] = useState(false);
    const [notifications, setNotifications] = useState<AppNotification[]>([]);
    const [loadingList, setLoadingList] = useState(false);

    const [selectedTask, setSelectedTask] = useState<ProjectTask | null>(null);
    const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
    // Item 274.14 (A14): aviso pela janela do sistema
    const { alert: systemAlert, dialog: systemDialog } = useSystemDialog();
    // Item 269 (#64): notificação de tarefa apagada não leva a uma proposta aberta para quem está abaixo de manager
    const hiddenProposalIds = useHiddenProposalIds(isOpen);

    const loadUnreadCount = useCallback(async () => {
        const result = await notificationService.getUnreadCount();
        if (result.success) setUnreadCount(result.data || 0);
    }, []);

    useEffect(() => {
        loadUnreadCount();
        const interval = setInterval(loadUnreadCount, 30000);
        return () => clearInterval(interval);
    }, [loadUnreadCount]);

    // Fecha só com o clique-fora do próprio dropdown, mesmo padrão dos dropdowns
    // de TaskDetailsModal.tsx (useRef + listener de mousedown dedicado).
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const loadNotifications = useCallback(async () => {
        setLoadingList(true);
        const result = await notificationService.getMyNotifications(20);
        if (result.success) setNotifications(result.data || []);
        setLoadingList(false);
    }, []);

    const toggleOpen = () => {
        const next = !isOpen;
        setIsOpen(next);
        if (next) loadNotifications();
    };

    // Item 274.14 (A14): recusa → aviso; a lista é recarregada do banco de qualquer jeito (antes parecia limpa e voltava)
    const handleMarkAllAsRead = async () => {
        const res = await notificationService.markAllAsRead();
        if (!res.success) await systemAlert(res.error || 'Não foi possível marcar as notificações como lidas.');
        await loadNotifications();
        await loadUnreadCount();
    };

    const handleClearRead = async () => {
        const res = await notificationService.clearReadNotifications();
        if (!res.success) await systemAlert(res.error || 'Não foi possível limpar as notificações lidas.');
        await loadNotifications();
        await loadUnreadCount();
    };

    const openTask = async (taskId: string) => {
        const res = await projectTaskService.getTaskById(taskId);
        if (res.success && res.data) {
            setSelectedTask(res.data);
            setIsTaskModalOpen(true);
        }
    };

    const handleNotificationClick = async (n: AppNotification) => {
        setIsOpen(false);
        if (!n.is_read) {
            await notificationService.markAsRead(n.id);
            setNotifications(prev => prev.map(item => item.id === n.id ? { ...item, is_read: true } : item));
            loadUnreadCount();
        }

        // Tarefa excluída (task_id nulo) — só dá pra levar até o projeto, não pra
        // abrir um modal de uma tarefa que não existe mais.
        if (n.task_id) {
            await openTask(n.task_id);
        } else if (n.project_id && !n.project_hidden && !hiddenProposalIds.has(n.project_id)) {
            // B2 (11/11/2026): project_hidden = o nome veio da função do banco (a proposta que a pessoa não lê) — a página não abre
            openFromHere(`/projects/${n.project_id}`); // Item 304: o voltar do projeto volta para a página em que o sino foi aberto
        }
    };

    const unreadLabel = unreadCount > 9 ? '9+' : String(unreadCount);

    return (
        <>
            {systemDialog}
            <div className="relative" ref={wrapperRef}>
                <button
                    type="button"
                    onClick={toggleOpen}
                    className="p-2 rounded-xl hover:bg-gray-100 transition-colors relative text-gray-500 hover:text-primary-600"
                >
                    <Bell size={22} />
                    {unreadCount > 0 && (
                        <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 flex items-center justify-center bg-red-500 text-white text-[10px] font-bold rounded-full border-2 border-white">
                            {unreadLabel}
                        </span>
                    )}
                </button>

                {isOpen && (
                    <div className="absolute right-0 top-full mt-2 w-80 bg-white rounded-xl shadow-xl border border-gray-100 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                        <div className="px-4 py-3 border-b border-gray-50 bg-gray-50 flex items-center justify-between">
                            <p className="text-sm font-bold text-gray-900">Notificações</p>
                            <div className="flex items-center gap-3">
                                <button
                                    type="button"
                                    onClick={handleMarkAllAsRead}
                                    className="text-xs font-medium text-primary-600 hover:text-primary-700"
                                >
                                    Marcar todas como lidas
                                </button>
                                <button
                                    type="button"
                                    onClick={handleClearRead}
                                    className="text-xs font-medium text-gray-400 hover:text-gray-600"
                                >
                                    Limpar lidas
                                </button>
                            </div>
                        </div>

                        <div className="max-h-96 overflow-y-auto">
                            {loadingList ? (
                                <div className="text-center py-6 text-gray-400 text-xs">Carregando...</div>
                            ) : notifications.length === 0 ? (
                                <div className="text-center py-8 text-gray-400">
                                    <p className="text-xs">Nenhuma notificação por enquanto.</p>
                                </div>
                            ) : (
                                notifications.map(n => (
                                    <button
                                        type="button"
                                        key={n.id}
                                        onClick={() => handleNotificationClick(n)}
                                        className={`w-full text-left px-4 py-3 border-b border-gray-50 last:border-0 hover:bg-gray-50 transition-colors flex gap-2 ${!n.is_read ? 'bg-primary-50/40' : ''}`}
                                    >
                                        {!n.is_read && <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-primary-600 flex-shrink-0" />}
                                        <div className={`flex-1 min-w-0 ${n.is_read ? 'pl-3.5' : ''}`}>
                                            <p className="text-xs text-gray-600">
                                                <span className="font-bold text-gray-800">{n.actor_name}</span>{' '}
                                                {notificationService.translateNotification(n)}
                                            </p>
                                            {/* Item 278.4: o projeto junto com a tarefa (tarefa avulsa ou de Escritório: só a tarefa) */}
                                            {n.project_name && (
                                                <p className="text-[11px] font-semibold text-gray-500 truncate mt-0.5" title={n.project_name}>{n.project_name}</p>
                                            )}
                                            <p className="text-[11px] text-gray-400 truncate mt-0.5">{notificationService.getTaskSummary(n)}</p>
                                            <p className="text-[10px] text-gray-400 mt-0.5">
                                                {formatDistanceToNow(parseISO(n.created_at), { addSuffix: true, locale: ptBR })}
                                            </p>
                                        </div>
                                    </button>
                                ))
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Portal pro final do document.body — o modal (z-50) é montado aqui de
                dentro do Header, que já tem seu próprio z-40/stacking context. Sem o
                portal, o z-50 interno fica preso nesse contexto e perde pra Sidebar
                (também z-40, mas depois no DOM) em vez de renderizar por cima dela. */}
            {createPortal(
                <TaskDetailsModal
                    isOpen={isTaskModalOpen}
                    onClose={() => { setIsTaskModalOpen(false); setSelectedTask(null); }}
                    task={selectedTask}
                    hideDelete={!!selectedTask?.project_id}
                    // Item 275.4: devolvem o resultado — recusa → a janela avisa e continua aberta
                    onUpdate={(id, updates) => projectTaskService.updateTask(id, updates)}
                    onDelete={async (id) => { const r = await projectTaskService.deleteTask(id); if (r.success) { setIsTaskModalOpen(false); setSelectedTask(null); } return r; }}
                    onSave={() => { setIsTaskModalOpen(false); setSelectedTask(null); }}
                />,
                document.body
            )}
        </>
    );
};

export default NotificationBell;
