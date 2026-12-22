import { isStoredDayPast } from '../../utils/dateOnly.ts';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import FloatingLayer from '../ui/FloatingLayer.tsx';
import { useSystemDialog } from '../../hooks/useSystemDialog.tsx';
import { taskOverviewService } from '../../services/taskOverviewService.ts';
import { projectTaskService, ProjectTask } from '../../services/projectTaskService';
import { teamService, ProfileRecord } from '../../services/teamService';
import { projectService } from '../../services/projectService';
import { User, Plus, ChevronDown, ChevronRight, MoreHorizontal, Clock, Search, Flag, ListTodo } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { usePermission } from '../../hooks/usePermission';
import { useProjectAccess } from '../../hooks/useProjectAccess.ts';

import BlockedReasonPrompt from './modals/BlockedReasonPrompt.tsx';
import TaskDetailsModal from './modals/TaskDetailsModal';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { taskTimeBlockService } from '../../services/taskTimeBlockService.ts';
import { taskCollaboratorService } from '../../services/taskCollaboratorService.ts';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { needsRescheduleCheck, REMOVER_RESPONSAVEL_MSG } from '../../utils/taskSchedule.ts';
import TaskTimingBadges from '../ui/TaskTimingBadges.tsx';
import { useLiveRefresh } from '../../hooks/useLiveRefresh.ts';
import { priorityFillClass, normalizePriority, PRIORITY_LABELS } from '../../utils/priorityColors.ts';
import { humanizeDbMessage } from '../../utils/dbRoleMessage.ts';

interface ProjectColumn {
    id: string;
    title: string;
    order_index: number;
    /** Item 266 (R2): a coluna Geral do projeto (marcada pelo banco). */
    is_general?: boolean;
}

interface ProjectTaskListProps {
    projectId: string;
    onAddTask?: (columnId: string) => void;
    refreshKey?: number;
    projectStatus?: string;
    /** B3 (11/11/2026): o Quadro Geral na página da proposta — só a fase Geral, sem o cartão e o cabeçalho da fase (quem
     *  chama é o cartão "Quadro Geral"), sempre aberta, sem as tarefas arquivadas (a recusa da proposta as arquiva; o
     *  "Restaurar Proposta" as devolve) e com a linha "N arquivadas" */
    onlyGeneral?: boolean;
}

interface TaskWithDetails extends Omit<ProjectTask, 'status'> {
    /** Item 271.2: fim do último bloco adicional (task_time_blocks), para o selo "Atrasado" */
    last_block_end?: string | null;
    task_status: string;
    status?: string;
    checklistProgress?: { completed: number; total: number };
}

const ProjectTaskList: React.FC<ProjectTaskListProps> = ({ projectId, onAddTask, refreshKey, projectStatus, onlyGeneral = false }) => {
    const { canManage } = usePermission();
    // Item 270 (#65): reordenar e criar tarefa é de manager+ e de quem está na equipe do projeto; status e prioridade
    // na linha, de quem pode alterar aquela tarefa (inclui o responsável e — Item 306 — o colaborador da tarefa); trocar o
    // responsável, só manager+ (Q-D.16)
    const projectAccess = useProjectAccess(projectId);
    const { user: authUser } = useAuth();
    const canReorder = projectAccess.canWorkOnProject;
    // Item 306 (Bloco 21; 08/11/2026): o responsável também pelo Coordenador que está na equipe do projeto
    const canChangeAssignee = projectAccess.canChangeAssignee;
    const canEditRow = (task: TaskWithDetails) => projectAccess.canEditTask(task);

    const [tasks, setTasks] = useState<TaskWithDetails[]>([]);
    // Item 274.13: avisos e confirmações pela janela do sistema (no lugar do alert/confirm do navegador)
    const { alert: systemAlert, confirm: systemConfirm, dialog: systemDialog } = useSystemDialog();
    const [columns, setColumns] = useState<ProjectColumn[]>([]);
    const [teamMembers, setTeamMembers] = useState<ProfileRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

    const [openDropdowns, setOpenDropdowns] = useState<Record<string, 'status' | 'priority' | null>>({});
    const [assigneeDropdown, setAssigneeDropdown] = useState<string | null>(null);
    const [memberSearch, setMemberSearch] = useState('');
    const [editingRevisionTaskId, setEditingRevisionTaskId] = useState<string | null>(null);
    // Item 295 (ajuste 3): o elemento que abriu o menu da linha (Status, Prioridade, Responsável, revisão) — o menu sai num
    // portal por cima de tudo; antes era `absolute` dentro da grade com rolagem da fase e ficava cortado (Item 280, C-3)
    const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
    const [revisionInput, setRevisionInput] = useState('');

    const [selectedTask, setSelectedTask] = useState<ProjectTask | null>(null);
    // Item 272.7: Travado pelo seletor da Lista também pede o motivo (mesma janela do modal)
    const [blockedPrompt, setBlockedPrompt] = useState<{ taskId: string; title: string; reason: string } | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);

    // Controle de primeira carga
    const [isFirstLoad, setIsFirstLoad] = useState(true);

    // Item 278.1a — atualização automática (ao voltar para a aba ou para a janela e a cada 60 s); espera janela
    // aberta, motivo do Travado pendente, escolha de responsável, edição da revisão e arrasto
    const draggingRef = useRef(false);
    useLiveRefresh(['tasks', 'columns', 'checklists', 'collaborators'], () => loadData(false), {
        enabled: !isFirstLoad,
        isBusy: () => isModalOpen || !!blockedPrompt || assigneeDropdown !== null || editingRevisionTaskId !== null || draggingRef.current,
    });

    useEffect(() => {
        if (refreshKey) loadData(false);
    }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        loadData(true);
        const handleClickOutside = () => {
            setOpenDropdowns({});
            setAssigneeDropdown(null);
            setEditingRevisionTaskId(null);
        };
        document.addEventListener('click', handleClickOutside);
        return () => document.removeEventListener('click', handleClickOutside);
    }, [projectId]);

    useEffect(() => {
        if (columns.length === 0) return;
        const next: Record<string, boolean> = {};
        columns.forEach(c => { next[c.id] = projectStatus !== 'Em Obra' || !!c.is_general; });
        setExpandedGroups(next);
    }, [projectStatus]); // eslint-disable-line react-hooks/exhaustive-deps

    const loadData = async (showLoading = false) => {
        if (showLoading && isFirstLoad) setLoading(true);
        try {
            const [tasksRes, teamRes, colsRes] = await Promise.all([
                projectTaskService.getTasksByProject(projectId),
                teamService.getProfiles(),
                projectService.getProjectColumns(projectId)
            ]);

            if (tasksRes.success && tasksRes.data) {
                // Indicador compacto de checklist — mesma técnica de ProjectProcessBoard.tsx/
                // SectorBoard.tsx: query separada em task_checklists, filtrada por task_id
                // IN (...), cruzada no JS (sem embed na query principal).
                const taskIds = tasksRes.data.map((t: any) => t.id);
                const checklistProgress = await taskOverviewService.getChecklistProgress(projectId, taskIds);
                // Item 271.2 (#59): fim do último bloco adicional, para o selo "Atrasado" olhar o agendamento inteiro
                // Item 271 rev2: só as tarefas com o agendamento principal no passado e não concluídas
                // Item 291.4: também as em revisão sem o agendamento principal (a mesma leitura do Dashboard, Item 290)
                const lastBlockEnds = await taskTimeBlockService.getLastBlockEnds(
                    tasksRes.data.filter((t: any) => needsRescheduleCheck(t, !!t.completed || (t.status || t.task_status) === 'done')).map((t: any) => t.id),
                );
                // Item 306 (Bloco 21, resposta 4): as tarefas em que a pessoa é colaboradora — a linha libera status e prioridade
                // como para o responsável (a gestão e a equipe do projeto já mexem em todas)
                const myCollaborations = authUser?.id && !projectAccess.isManagerPlus && !projectAccess.isAuthorized
                    ? await taskCollaboratorService.listMyCollaborationTaskIds(authUser.id, taskIds)
                    : new Set<string>();

                const mappedTasks: TaskWithDetails[] = tasksRes.data.map((t: any) => {
                    const progress = checklistProgress[t.id];

                    return {
                        ...t,
                        task_status: t.status || t.task_status || (t.completed ? 'done' : 'standby'),
                        status: t.status,
                        last_block_end: lastBlockEnds.get(t.id) ?? null,
                        collaborator_ids: myCollaborations.has(t.id) && authUser?.id ? [authUser.id] : t.collaborator_ids,
                        checklistProgress: progress
                    };
                });
                setTasks(mappedTasks);
            }
            if (teamRes.success && teamRes.data) setTeamMembers(teamRes.data);
            if (colsRes.success && colsRes.data) {
                setColumns(colsRes.data);
                const initialExpanded: Record<string, boolean> = {};
                colsRes.data.forEach((c: any) => {
                    initialExpanded[c.id] = projectStatus !== 'Em Obra' || !!c.is_general;
                });
                setExpandedGroups(initialExpanded);
            }
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
            setIsFirstLoad(false);
        }
    };

    const onDragEnd = async (result: DropResult) => {
        if (!canReorder) return;

        const { destination, source } = result;
        if (!destination) return;
        if (destination.droppableId !== source.droppableId) {
            // Regra: Drag and drop apenas dentro da mesma etapa (coluna)
            return;
        }
        if (destination.index === source.index) return;

        // 1. Salvar o estado anterior para reverter se necessário
        const previousTasks = [...tasks];

        // 2. Obter e ordenar as tarefas da mesma coluna
        const colTasks = [...tasks.filter(t => t.column_id === source.droppableId)]
            .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));

        // 3. Mover o item na lista da coluna
        const [movedTask] = colTasks.splice(source.index, 1);
        colTasks.splice(destination.index, 0, movedTask);

        // 4. Calcular os novos order_index para as tarefas dessa coluna
        const updatedColTasks = colTasks.map((t, idx) => ({
            ...t,
            order_index: idx
        }));

        // 5. Atualizar o estado local mesclando com as outras tarefas
        const newTasks = tasks.map(t => {
            if (t.column_id === source.droppableId) {
                const updatedTask = updatedColTasks.find(ut => ut.id === t.id);
                return updatedTask ? updatedTask : t;
            }
            return t;
        });

        // Atualizar estado síncrono local imediatamente
        setTasks(newTasks);

        // 6. Preparar payload de batch updates
        const batchUpdates = updatedColTasks.map(t => ({
            id: t.id,
            order_index: t.order_index,
            column_id: t.column_id
        }));

        // 7. Chamar o banco em paralelo
        try {
            const res = await projectTaskService.batchUpdateOrderIndexes(batchUpdates);
            if (!res.success) {
                throw new Error(res.error || 'Erro ao reordenar tarefas no banco');
            }
            // Sincronizar em tempo real com background
            loadData(false);
        } catch (error: any) {
            console.error('Erro ao salvar reordenação das tarefas:', error);
            // Reverter estado local em caso de falha
            setTasks(previousTasks);
            loadData(false);
            await systemAlert(error?.message || 'Não foi possível reordenar as tarefas.');
        }
    };

    const handleTaskClick = (task: TaskWithDetails) => {
        setSelectedTask(task as unknown as ProjectTask);
        setIsModalOpen(true);
    };

    const handleUpdateTaskFromModal = async (taskId: string, updates: any) => {
        setTasks(prev => prev.map(t => {
            if (t.id === taskId) {
                const updated = { ...t, ...updates };
                if (updates.status) {
                    updated.task_status = updates.status;
                    updated.status = updates.status;
                }
                return updated;
            }
            return t;
        }));

        const result = await projectTaskService.updateTask(taskId, updates);
        loadData(false); // Background update — se o banco recusou, isto também desfaz a mudança na tela
        return result; // Item 275.4: recusa → a janela da tarefa avisa (uma vez) e continua aberta
    };

    const handleDeleteTask = async (taskId: string) => {
        const target = tasks.find(t => t.id === taskId);
        // as horas o modal já conferiu (e o banco confere de novo) — aqui só barra quem nunca poderia apagar
        if (target && !projectAccess.canDeleteTask(target, { hasTimeLogs: false })) return { success: false, error: 'Você não pode apagar esta tarefa.' };
        const result = await projectTaskService.deleteTask(taskId);
        if (result.success) {
            setTasks(prev => prev.filter(t => t.id !== taskId));
            setIsModalOpen(false);
        }
        return result; // Item 275.4: recusa → a janela da tarefa avisa (uma vez) e continua aberta
    };

    // Item 272.7: Travado passa pela janela do motivo; os outros status gravam direto
    const requestBlockedStatus = (task: TaskWithDetails) => {
        if (!canEditRow(task)) return;
        setOpenDropdowns({});
        setBlockedPrompt({ taskId: task.id, title: task.content || '', reason: (task as any).blocked_reason || '' });
    };

    const updateTaskStatus = async (taskId: string, newStatus: string, extra: Record<string, unknown> = {}) => {
        const target = tasks.find(t => t.id === taskId);
        if (!target || !canEditRow(target)) return;

        const updatedTasks = tasks.map(t => t.id === taskId ? {
            ...t,
            task_status: newStatus,
            status: newStatus,
            completed: newStatus === 'done',
            ...(extra as Partial<TaskWithDetails>)
        } : t);

        setTasks(updatedTasks);
        setOpenDropdowns({});

        try {
            const result = await projectTaskService.updateTask(taskId, {
                status: newStatus,
                task_status: newStatus,
                completed: newStatus === 'done',
                ...extra
            } as any);
            // Item 270: recusado pelo banco → volta o status de antes e avisa
            if (!result.success) {
                loadData(false);
                await systemAlert(result.error || 'Não foi possível mudar o status.');
                return;
            }
            // Item 225 (nova direção) — 'review' pode disparar o trigger que
            // arquiva o agendamento e zera start_date/due_date/incrementa
            // revision_count no banco. updateTask já devolve a linha
            // atualizada (pós-trigger) — evita "Atrasado" (due_date antigo)
            // sobrevivendo no estado local até o próximo reload.
            if (result.success && newStatus === 'review' && result.data) {
                setTasks(prev => prev.map(t => t.id === taskId ? {
                    ...t,
                    start_date: result.data!.start_date,
                    due_date: result.data!.due_date,
                    revision_count: result.data!.revision_count
                } : t));
            }
        } catch (error) {
            console.error("Erro ao atualizar status:", error);
            loadData(false);
        }
    };

    const updateTaskPriority = async (taskId: string, newPriority: string) => {
        const target = tasks.find(t => t.id === taskId);
        if (!target || !canEditRow(target)) return;
        setTasks(prev => prev.map(t => t.id === taskId ? { ...t, priority: newPriority as any } : t));
        setOpenDropdowns({});
        const result = await projectTaskService.updateTask(taskId, { priority: newPriority as any });
        if (!result.success) {
            loadData(false);
            await systemAlert(result.error || 'Não foi possível mudar a prioridade.');
        }
    };

    const handleUpdateRevisionCount = async (taskId: string, oldCount: number) => {
        if (!canManage) return;
        const newCount = parseInt(revisionInput, 10);
        if (isNaN(newCount) || newCount < 0) { await systemAlert('Digite um número válido (0 ou maior).'); return; }
        const result = await projectTaskService.updateRevisionCount(taskId, oldCount, newCount);
        if (result.success) {
            setTasks(prev => prev.map(t => t.id === taskId ? { ...t, revision_count: newCount } : t));
            setEditingRevisionTaskId(null);
        } else {
            await systemAlert('Erro ao atualizar revisão: ' + result.error);
        }
    };

    const updateTaskAssignee = async (taskId: string, assigneeId: string | null) => {
        if (!canChangeAssignee) return;
        // Trava "não agendar sem responsável" (Bloco 25; decisões do Pedro de 08/11/2026, inclusive a A.3): tirar o
        // responsável de uma tarefa agendada — com início e fim ou com agendamento a mais desta rodada — pergunta e desagenda
        // junto, em três passos (projectTaskService.removeAssigneeAndUnschedule). Cancelar não muda nada.
        const alvo = tasks.find(t => t.id === taskId);
        if (!assigneeId && alvo) {
            setAssigneeDropdown(null);
            setMemberSearch('');
            let agendada = !!(alvo.start_date || alvo.due_date);
            if (!agendada) {
                const impacto = await projectTaskService.getUnscheduleImpact(taskId);
                if (!impacto.success) {
                    await systemAlert('Não foi possível conferir os agendamentos da tarefa. Nada foi alterado; tente de novo.');
                    return;
                }
                agendada = impacto.scheduled;
            }
            if (agendada) {
                if (!(await systemConfirm(REMOVER_RESPONSAVEL_MSG, { title: 'Tirar o responsável', confirmLabel: 'Tirar e desagendar' }))) return;
                setTasks(prev => prev.map(t => t.id === taskId ? { ...t, assignee_id: null as unknown as string, start_date: null as unknown as string, due_date: null as unknown as string } : t));
                const res = await projectTaskService.removeAssigneeAndUnschedule(taskId);
                if (!res.success) {
                    loadData(false);
                    await systemAlert(humanizeDbMessage(res.error) || 'Não foi possível tirar o responsável.');
                }
                return;
            }
        }
        setTasks(prev => prev.map(t => t.id === taskId ? { ...t, assignee_id: assigneeId as string } : t));
        setAssigneeDropdown(null);
        setMemberSearch('');
        const result = await projectTaskService.updateTask(taskId, { assignee_id: assigneeId });
        if (!result.success) {
            loadData(false);
            await systemAlert(result.error || 'Não foi possível trocar o responsável.');
        }
    };

    const toggleGroup = (groupId: string) => {
        setExpandedGroups(prev => ({ ...prev, [groupId]: !prev[groupId] }));
    };

    const toggleDropdown = (e: React.MouseEvent, taskId: string, type: 'status' | 'priority') => {
        const target = tasks.find(t => t.id === taskId);
        if (!target || !canEditRow(target)) return;
        e.stopPropagation();
        setMenuAnchor(e.currentTarget as HTMLElement);
        setOpenDropdowns(prev => prev[taskId] === type ? {} : { [taskId]: type });
    };

    const toggleAssigneeDropdown = (e: React.MouseEvent, taskId: string) => {
        if (!canChangeAssignee) return;
        e.stopPropagation();
        setMenuAnchor(e.currentTarget as HTMLElement);
        setAssigneeDropdown(prev => prev === taskId ? null : taskId);
        setMemberSearch('');
    };

    const getStatusConfig = (status: string) => {
        switch (status) {
            case 'done': return { bg: 'bg-[#00c875]', hover: 'hover:bg-[#00b66a]', label: 'Concluído', text: 'text-white' };
            case 'blocked':
            case 'stuck': return { bg: 'bg-[#e2445c]', hover: 'hover:bg-[#ce3b52]', label: 'Travado', text: 'text-white' };
            case 'doing':
            case 'in_progress': return { bg: 'bg-[#fdab3d]', hover: 'hover:bg-[#e69830]', label: 'Em Andamento', text: 'text-white' };
            case 'review': return { bg: 'bg-[#0073ea]', hover: 'hover:bg-[#0060c4]', label: 'Em Revisão', text: 'text-white' };
            case 'todo': return { bg: 'bg-[#c4c4c4]', hover: 'hover:bg-[#b0b0b0]', label: 'A Fazer', text: 'text-white' };
            case 'standby': return { bg: 'bg-gray-100', hover: 'hover:bg-gray-200', label: 'Standby', text: 'text-gray-400' };
            default: return { bg: 'bg-gray-100', hover: 'hover:bg-gray-200', label: 'Standby', text: 'text-gray-400' };
        }
    };

    // Item 278.2: fundo e texto da prioridade pela função única (utils/priorityColors.ts)
    const getPriorityConfig = (priority: string) => ({ bg: priorityFillClass(priority), label: PRIORITY_LABELS[normalizePriority(priority)] });

    const getAssignee = (id?: string) => teamMembers.find(m => m.id === id);

    const filteredMembers = teamMembers.filter(m =>
        m.full_name?.toLowerCase().includes(memberSearch.toLowerCase()) ||
        m.email?.toLowerCase().includes(memberSearch.toLowerCase())
    );

    const orderedColumns = useMemo(() => {
        // B3: na página da proposta, só a Geral
        if (onlyGeneral) return columns.filter(c => c.is_general);
        if (projectStatus !== 'Em Obra') return columns;
        const geral = columns.find(c => c.is_general);
        const rest = columns.filter(c => !c.is_general);
        return geral ? [geral, ...rest] : columns;
    }, [columns, projectStatus, onlyGeneral]);

    if (loading) return <div className="p-10 text-center text-gray-400">Carregando tarefas...</div>;

    return (<>{systemDialog}
        <>
            <DragDropContext onDragStart={() => { draggingRef.current = true; }} onDragEnd={(r) => { draggingRef.current = false; return onDragEnd(r); }}>
                <div className={onlyGeneral ? 'flex flex-col' : 'flex flex-col gap-6 pb-20'}>
                    {orderedColumns.map(column => {
                        // B3: no Quadro Geral da proposta as arquivadas ficam de fora (só a linha com a contagem)
                        const groupTasks = tasks
                            .filter(t => t.column_id === column.id && (!onlyGeneral || !t.archived_at))
                            .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
                        const archivedCount = onlyGeneral ? tasks.filter(t => t.column_id === column.id && !!t.archived_at).length : 0;
                        const isExpanded = onlyGeneral || expandedGroups[column.id];
                        const allDone = groupTasks.length > 0 && groupTasks.every(t => t.task_status === 'done' || t.status === 'done');

                        return (
                            <div key={column.id} className={onlyGeneral ? 'overflow-visible' : `bg-white rounded-xl shadow-sm border transition-colors overflow-visible ${allDone ? 'border-green-200 bg-green-50/30' : 'border-gray-200'}`}>
                                {!onlyGeneral && (
                                <div
                                    className={`px-4 py-3 flex items-center gap-2 cursor-pointer hover:bg-gray-50 transition-colors border-l-4 ${allDone ? 'border-l-green-500' : 'border-l-primary-500'} ${isExpanded ? 'rounded-t-xl' : 'rounded-xl'}`}
                                    onClick={() => toggleGroup(column.id)}
                                >
                                    {isExpanded ? <ChevronDown size={18} className="text-gray-400" /> : <ChevronRight size={18} className="text-gray-400" />}
                                    <h3 className={`font-bold ${allDone ? 'text-green-800' : 'text-gray-800'} ${!isExpanded && 'opacity-70'}`}>
                                        {column.title}
                                    </h3>
                                    <span className="text-xs text-gray-400 font-medium px-2 py-0.5 bg-gray-100 rounded-full">{groupTasks.length} tarefas</span>
                                </div>
                                )}
                                {/* B3: a Geral da proposta sem tarefas (as arquivadas não contam) */}
                                {onlyGeneral && groupTasks.length === 0 && (
                                    <p className="px-6 py-4 text-sm text-gray-400 italic">Nenhuma tarefa no Quadro Geral ainda.</p>
                                )}

                                {isExpanded && (
                                    <div className="overflow-x-auto">
                                    {/* Item 280 (C-3): no celular a grade da fase rola de lado por dentro do cartão. Item 283.6: mínimo 720 px até 1024 (computador estreito também) — com 640, "PRAZO" e "Prioridade" passavam da coluna */}
                                    <div className="min-w-[720px] lg:min-w-0">
                                        <div className="grid grid-cols-12 gap-4 px-4 py-2 bg-gray-50 border-y border-gray-100 text-xs font-bold text-gray-400 uppercase">
                                            <div className="col-span-5 pl-8">Tarefa</div>
                                            <div className="col-span-2 text-center">Responsável</div>
                                            <div className="col-span-2 text-center">Status</div>
                                            <div className="col-span-2 text-center">Prioridade</div>
                                            <div className="col-span-1 text-center">Prazo</div>
                                        </div>

                                        <Droppable droppableId={column.id} isDropDisabled={!canReorder}>
                                            {(provided, snapshot) => (
                                                <div
                                                    ref={provided.innerRef}
                                                    {...provided.droppableProps}
                                                    className={`divide-y divide-gray-50 transition-colors ${snapshot.isDraggingOver ? 'bg-primary-50/20' : ''}`}
                                                >
                                                    {groupTasks.map((task, index) => {
                                                        const status = getStatusConfig(task.task_status);
                                                        const priority = getPriorityConfig(task.priority || 'low');
                                                        const assignee = getAssignee(task.assignee_id);
                                                        const isOverdue = isStoredDayPast(task.deadline_date) && task.task_status !== 'done'; // Item 283.3: só depois do dia do prazo

                                                        // CORREÇÃO 4: Sinalização visual de tarefas travadas
                                                        const isBlocked = task.task_status === 'blocked' || task.task_status === 'stuck';
                                                        const canEditThisRow = canEditRow(task);

                                                        return (
                                                            <Draggable key={task.id} draggableId={task.id} index={index} isDragDisabled={!canReorder}>
                                                                {(provided, snapshot) => (
                                                                    <div
                                                                        ref={provided.innerRef}
                                                                        {...provided.draggableProps}
                                                                        className={`grid grid-cols-12 gap-4 px-4 py-2 items-center hover:bg-gray-50 transition-colors group relative ${isBlocked ? 'bg-red-50/60 border-l-2 border-red-400' : ''} ${snapshot.isDragging ? 'bg-primary-50/40 shadow-sm ring-1 ring-primary-100 rounded-lg z-50' : ''}`}
                                                                    >
                                                                        <div className="col-span-5 flex items-center gap-2 pl-2 border-r border-gray-50 h-full">
                                                                            {canReorder && (
                                                                                <div
                                                                                    {...provided.dragHandleProps}
                                                                                    className="opacity-0 group-hover:opacity-100 text-gray-300 cursor-grab px-1 py-1 hover:text-gray-500 rounded transition-opacity"
                                                                                >
                                                                                    <MoreHorizontal size={14} />
                                                                                </div>
                                                                            )}

                                                                            <div className="flex-1 min-w-0">
                                                                                <div className="flex items-center gap-1.5 min-w-0">
                                                                                    <span
                                                                                        className={`text-sm font-medium truncate cursor-pointer hover:text-primary-600 hover:underline min-w-0 ${task.task_status === 'done' ? 'text-gray-400 line-through decoration-gray-300' : isBlocked ? 'text-red-700 font-semibold' : 'text-gray-700'}`}
                                                                                        onClick={() => handleTaskClick(task)}
                                                                                    >
                                                                                        {task.content}
                                                                                    </span>
                                                                                    {/* Indicador compacto de checklist — mesmo ícone de
                                                                                        ProjectProcessBoard.tsx/SectorBoard.tsx, mas sem a barra
                                                                                        de progresso (só texto), pra caber na linha única desta
                                                                                        tela. Ausente de verdade quando não há checklist. */}
                                                                                    {!!task.checklistProgress && task.checklistProgress.total > 0 && (
                                                                                        <span
                                                                                            title={`Checklist: ${task.checklistProgress.completed}/${task.checklistProgress.total}`}
                                                                                            className={`flex-shrink-0 flex items-center gap-0.5 text-[10px] font-medium ${task.checklistProgress.completed === task.checklistProgress.total ? 'text-green-600' : task.task_status === 'done' ? 'text-red-600' : 'text-gray-400'}`}
                                                                                        >
                                                                                            <ListTodo size={12} />
                                                                                            {task.checklistProgress.completed}/{task.checklistProgress.total}
                                                                                        </span>
                                                                                    )}
                                                                                    {task.deadline_date && (
                                                                                        <span title={`Prazo Final: ${format(parseISO(task.deadline_date), 'dd/MM/yyyy')}`} className="flex-shrink-0 flex items-center">
                                                                                            <Flag size={12} className="text-gray-400" />
                                                                                        </span>
                                                                                    )}
                                                                                    {!!task.revision_count && task.revision_count > 0 && (
                                                                                        <span className="relative flex-shrink-0">
                                                                                            <span
                                                                                                onClick={(e) => {
                                                                                                    if (!canManage) return;
                                                                                                    e.stopPropagation();
                                                                                                    setMenuAnchor(e.currentTarget as HTMLElement);
                                                                                                    setRevisionInput(String(task.revision_count));
                                                                                                    setEditingRevisionTaskId(prev => prev === task.id ? null : task.id);
                                                                                                }}
                                                                                                title={canManage ? "Clique para corrigir o número de revisão" : undefined}
                                                                                                className={`text-xs font-bold px-1.5 py-0.5 rounded bg-primary-100 text-primary-700 ${canManage ? "cursor-pointer hover:bg-primary-200" : ""}`}
                                                                                            >
                                                                                                Revisão {String(task.revision_count).padStart(2, "0")}
                                                                                            </span>
                                                                                            {editingRevisionTaskId === task.id && canManage && (
                                                                                                <FloatingLayer
                                                                                                    anchor={menuAnchor} gap={8} className="bg-white border border-gray-200 rounded-xl shadow-xl p-3 w-40"
                                                                                                    onClick={(e) => e.stopPropagation()}
                                                                                                >
                                                                                                    <span className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Corrigir revisão</span>
                                                                                                    <input
                                                                                                        type="number" min={0} value={revisionInput}
                                                                                                        onChange={(e) => setRevisionInput(e.target.value)}
                                                                                                        className="w-full px-2 py-1.5 border border-gray-200 rounded text-sm mb-2"
                                                                                                        autoFocus
                                                                                                    />
                                                                                                    <div className="flex gap-2">
                                                                                                        <button type="button" onClick={() => handleUpdateRevisionCount(task.id, task.revision_count || 0)} className="flex-1 px-2 py-1 bg-primary-600 text-white rounded text-xs font-bold hover:bg-primary-700">Salvar</button>
                                                                                                        <button type="button" onClick={() => setEditingRevisionTaskId(null)} className="flex-1 px-2 py-1 bg-gray-100 text-gray-600 rounded text-xs font-bold hover:bg-gray-200">Cancelar</button>
                                                                                                    </div>
                                                                                                </FloatingLayer>
                                                                                            )}
                                                                                        </span>
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                        </div>

                                                                        <div className="col-span-2 flex justify-center border-r border-gray-50 h-full items-center relative">
                                                                            {/* BOTÃO DO RESPONSÁVEL COM DROPDOWN */}
                                                                            <div className="relative group/assignee">
                                                                                <button
                                                                                    onClick={(e) => toggleAssigneeDropdown(e, task.id)}
                                                                                    disabled={!canChangeAssignee}
                                                                                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${!canChangeAssignee ? 'cursor-default' : 'cursor-pointer hover:ring-2 hover:ring-primary-100'}`}
                                                                                >
                                                                                    {assignee ? (
                                                                                        <div className="w-7 h-7 rounded-full bg-gray-200 overflow-hidden border border-white shadow-sm" title={assignee.full_name || ''}>
                                                                                            {assignee.avatar_url
                                                                                                ? <img src={assignee.avatar_url} className="w-full h-full object-cover" alt={assignee.full_name || 'Avatar'} />
                                                                                                : <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-gray-500">{assignee.full_name?.substring(0, 2).toUpperCase()}</div>
                                                                                            }
                                                                                        </div>
                                                                                    ) : (
                                                                                        <div className="w-7 h-7 rounded-full border border-dashed border-gray-300 flex items-center justify-center text-gray-300 hover:border-gray-400 hover:text-gray-400 bg-white"><User size={14} /></div>
                                                                                    )}
                                                                                </button>

                                                                                {/* DROPDOWN DE SELEÇÃO */}
                                                                                {assigneeDropdown === task.id && canChangeAssignee && (
                                                                                    <FloatingLayer
                                                                                        anchor={menuAnchor} align="center" gap={8} className="w-56 bg-white border border-gray-200 rounded-xl shadow-xl p-2"
                                                                                        onClick={(e) => e.stopPropagation()} // Impede fechar ao clicar dentro
                                                                                    >
                                                                                        <div className="flex items-center gap-2 px-2 py-1.5 border-b border-gray-100 mb-1">
                                                                                            <Search size={14} className="text-gray-400" />
                                                                                            <input
                                                                                                type="text"
                                                                                                placeholder="Buscar..."
                                                                                                autoFocus
                                                                                                className="w-full text-xs outline-none text-gray-700 placeholder-gray-400"
                                                                                                value={memberSearch}
                                                                                                onChange={(e) => setMemberSearch(e.target.value)}
                                                                                            />
                                                                                        </div>
                                                                                        <div className="max-h-48 overflow-y-auto custom-scrollbar">
                                                                                            <button onClick={() => updateTaskAssignee(task.id, null)} className="w-full text-left px-2 py-1.5 text-xs text-red-500 hover:bg-red-50 rounded mb-1">
                                                                                                Remover responsável
                                                                                            </button>
                                                                                            {filteredMembers.map(m => (
                                                                                                <button
                                                                                                    key={m.id}
                                                                                                    onClick={() => updateTaskAssignee(task.id, m.id)}
                                                                                                    className="w-full text-left px-2 py-1.5 text-xs text-gray-700 hover:bg-gray-50 rounded flex items-center gap-2"
                                                                                                >
                                                                                                    <div className="w-5 h-5 rounded-full bg-gray-200 flex items-center justify-center text-[9px] font-bold text-gray-500">{m.full_name?.substring(0, 1)}</div>
                                                                                                    <span className="truncate">{m.full_name}</span>
                                                                                                </button>
                                                                                            ))}
                                                                                            {filteredMembers.length === 0 && <div className="text-center py-2 text-xs text-gray-400">Ninguém encontrado</div>}
                                                                                        </div>
                                                                                    </FloatingLayer>
                                                                                )}
                                                                            </div>
                                                                        </div>

                                                                        <div className="col-span-2 flex justify-center border-r border-gray-50 h-full items-center relative">
                                                                            <div className="relative group/status w-full px-2">
                                                                                <button
                                                                                    onClick={(e) => toggleDropdown(e, task.id, 'status')}
                                                                                    disabled={!canEditThisRow}
                                                                                    className={`w-full h-8 ${status.bg} ${status.text} ${canEditThisRow && status.hover} font-medium text-xs rounded-md transition-all flex items-center justify-center shadow-sm ${!canEditThisRow ? 'cursor-default opacity-80' : ''}`}
                                                                                >
                                                                                    {status.label}
                                                                                </button>
                                                                                {openDropdowns[task.id] === 'status' && canEditThisRow && (
                                                                                    <FloatingLayer anchor={menuAnchor} align="stretch" gap={8}>
                                                                                        <div className="bg-white shadow-xl rounded-lg overflow-hidden border border-gray-100">
                                                                                            {[
                                                                                                { id: 'done', l: 'Concluído' }, // UNIFICADO
                                                                                                { id: 'doing', l: 'Andamento' },
                                                                                                { id: 'review', l: 'Revisão' },
                                                                                                { id: 'blocked', l: 'Travado' },
                                                                                                { id: 'todo', l: 'A Fazer' },
                                                                                                { id: 'standby', l: 'Standby' }
                                                                                            ].map(s => {
                                                                                                const cfg = getStatusConfig(s.id);
                                                                                                return (
                                                                                                    <div
                                                                                                        key={s.id}
                                                                                                        onClick={() => (s.id === 'blocked' ? requestBlockedStatus(task) : updateTaskStatus(task.id, s.id))}
                                                                                                        className={`px-2 py-2 text-xs text-center cursor-pointer hover:opacity-80 ${cfg.bg} ${cfg.text}`}
                                                                                                    >
                                                                                                        {cfg.label}
                                                                                                    </div>
                                                                                                )
                                                                                            })}
                                                                                        </div>
                                                                                    </FloatingLayer>
                                                                                )}
                                                                            </div>
                                                                        </div>

                                                                        <div className="col-span-2 flex justify-center border-r border-gray-50 h-full items-center relative">
                                                                            <div className="relative group/prio w-full px-2">
                                                                                <button
                                                                                    onClick={(e) => toggleDropdown(e, task.id, 'priority')}
                                                                                    disabled={!canEditThisRow}
                                                                                    className={`w-full h-8 ${priority.bg} font-medium text-xs rounded-md transition-all flex items-center justify-center shadow-sm ${!canEditThisRow ? 'cursor-default opacity-80' : ''}`}
                                                                                >
                                                                                    {priority.label}
                                                                                </button>
                                                                                {openDropdowns[task.id] === 'priority' && canEditThisRow && (
                                                                                    <FloatingLayer anchor={menuAnchor} align="stretch" gap={8}>
                                                                                        <div className="bg-white shadow-xl rounded-lg overflow-hidden border border-gray-100">
                                                                                            {['low', 'medium', 'high', 'urgent'].map(p => {
                                                                                                const cfg = getPriorityConfig(p);
                                                                                                return <div key={p} onClick={() => updateTaskPriority(task.id, p)} className={`px-2 py-2 text-xs text-center cursor-pointer hover:opacity-90 ${cfg.bg}`}>{cfg.label}</div>
                                                                                            })}
                                                                                        </div>
                                                                                    </FloatingLayer>
                                                                                )}
                                                                            </div>
                                                                        </div>

                                                                        <div className="col-span-1 text-center h-full flex flex-col items-center justify-center gap-0.5">
                                                                            {task.deadline_date ? (
                                                                                <div className={`flex items-center gap-1 text-xs font-medium ${isOverdue ? 'text-red-500' : 'text-gray-500'}`}>
                                                                                    {isOverdue && <Clock size={12} />}
                                                                                    {format(parseISO(task.deadline_date), 'dd MMM', { locale: ptBR })}
                                                                                </div>
                                                                            ) : '-'}
                                                                            {/* Item 291.4: "Atrasado" só pelo Prazo final; o agendamento inteiro (principal + blocos)
                                                                                já terminado é "A reagendar", com o motivo no título */}
                                                                            <TaskTimingBadges task={task} isDone={task.task_status === 'done'} className="flex flex-col items-center gap-0.5" />
                                                                        </div>
                                                                    </div>
                                                                )}
                                                            </Draggable>
                                                        );
                                                    })}
                                                    {provided.placeholder}
                                                </div>
                                            )}
                                        </Droppable>

                                        {projectAccess.canWorkOnProject && (projectStatus !== 'Em Obra' || column.is_general) && (
                                            <div
                                                onClick={() => onAddTask && onAddTask(column.id)}
                                                className="px-4 py-2 hover:bg-gray-50 cursor-pointer text-gray-400 hover:text-gray-600 transition-colors flex items-center gap-2 pl-12 border-t border-dashed border-gray-200"
                                            >
                                                <Plus size={16} /> <span className="text-sm">Adicionar tarefa</span>
                                            </div>
                                        )}
                                        {/* B3: as tarefas da Geral arquivadas (a recusa da proposta arquiva as abertas; o Restaurar as devolve) */}
                                        {onlyGeneral && archivedCount > 0 && (
                                            <p className="px-4 py-2 text-xs text-gray-400 border-t border-gray-100">
                                                {archivedCount === 1 ? '1 tarefa arquivada' : `${archivedCount} tarefas arquivadas`} — fora da lista (voltam quando a proposta é restaurada, se foram arquivadas com a recusa).
                                            </p>
                                        )}
                                    </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                    {columns.length === 0 && !loading && <div className="text-center py-10 text-gray-400 bg-gray-50 rounded-lg border border-dashed border-gray-300">Nenhuma fase definida.</div>}
                    {onlyGeneral && columns.length > 0 && orderedColumns.length === 0 && !loading && <p className="px-6 py-4 text-sm text-gray-400 italic">A fase Geral ainda não existe neste projeto.</p>}
                </div>
            </DragDropContext>

            {/* Item 272.7: motivo do travamento ao escolher Travado no seletor da Lista */}
            {blockedPrompt && (
                <BlockedReasonPrompt
                    taskTitle={blockedPrompt.title}
                    initialReason={blockedPrompt.reason}
                    onCancel={() => setBlockedPrompt(null)}
                    onConfirm={(reason) => { const p = blockedPrompt; setBlockedPrompt(null); void updateTaskStatus(p.taskId, 'blocked', { blocked_reason: reason || null }); }}
                />
            )}
            <TaskDetailsModal
                isOpen={isModalOpen}
                task={selectedTask}
                onClose={() => { setIsModalOpen(false); setSelectedTask(null); }}
                onUpdate={handleUpdateTaskFromModal}
                onDelete={handleDeleteTask}
                onSave={() => loadData(false)}
                fixedProjectId={projectId}
            />
        </>
    </>);
};

export default ProjectTaskList;