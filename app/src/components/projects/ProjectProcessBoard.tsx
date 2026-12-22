import { taskDayKey, formatStoredDay } from '../../utils/dateOnly.ts';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSystemDialog } from '../../hooks/useSystemDialog.tsx';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { projectService } from '../../services/projectService';
import { projectTaskService, ProjectTask } from '../../services/projectTaskService';
import { sessionService } from '../../services/sessionService.ts';
import { taskOverviewService } from '../../services/taskOverviewService.ts';
import { calendarService } from '../../services/calendarService.ts';
import { Columns, Loader2, AlertCircle, Plus, CheckCircle2, ListTodo, User, Calendar, Trash2, AlignLeft, MessageSquare } from 'lucide-react';
import TaskDetailsModal from './modals/TaskDetailsModal';
import { useProjectAccess } from '../../hooks/useProjectAccess.ts';
import { useLiveRefresh } from '../../hooks/useLiveRefresh.ts';
import { priorityEdgeClass } from '../../utils/priorityColors.ts';

// ============================================================================
// HELPER: CORES (Sincronizadas com Modal e Lista)
// ============================================================================

// 1. Cor da Borda Lateral (Prioridade) — Item 278.2: pela função única (utils/priorityColors.ts)
const getPriorityBorderClass = (priority?: string) => priorityEdgeClass(priority);

// 2. Cor do Indicador de Status (Círculo)
const getStatusColorClass = (status?: string) => {
    switch (status) {
        case 'done': return 'bg-[#00c875]';      // Verde
        case 'stuck':
        case 'blocked': return 'bg-[#e2445c]';   // Vermelho
        case 'review': return 'bg-[#0073ea]';    // Azul
        case 'doing':
        case 'in_progress': return 'bg-[#fdab3d]'; // Laranja/Amarelo
        case 'todo': return 'bg-[#c4c4c4]';      // Cinza Escuro
        default: return 'bg-gray-200';           // Standby/Outros
    }
};

export interface ProjectColumn {
    id: string;
    project_id: string;
    title: string;
    order_index: number;
    /** Item 266 (R2): a coluna Geral do projeto (marcada pelo banco; uma por projeto). */
    is_general?: boolean;
    /** Item 270 (Q-270.9): quem criou a fase (fases antigas e do template: nulo ou o manager) */
    user_id?: string | null;
}

interface ProjectProcessBoardProps {
    projectId: string;
    /** Item 266 (R5, D8): em acompanhamento ('Em Obra'), a Geral vem na frente e as fases ficam recolhidas */
    projectStatus?: string;
}

interface TaskWithDetails extends Omit<ProjectTask, 'status'> {
    status?: string;
    checklistProgress?: { completed: number; total: number };
    completed?: boolean;
    task_status?: string;
    assignee?: {
        id: string;
        full_name: string;
        email: string;
    };
}

interface BoardColumn extends Partial<ProjectColumn> {
    id: string;
    title: string;
}

const ProjectProcessBoard: React.FC<ProjectProcessBoardProps> = ({ projectId, projectStatus }) => {
    // Item 270 (#65): mover tarefas e criar tarefa ou fase é de manager+ e de quem está na equipe do projeto;
    // apagar: manager+, e o autorizado só a fase vazia e a tarefa sem horas que ele criou (Q-270.9); fase com tarefa
    // ninguém apaga (BUG-36, gatilho do Bloco D) — a lixeira só aparece na fase vazia.
    // Os outros veem o quadro e abrem as tarefas.
    const projectAccess = useProjectAccess(projectId);
    const canMoveTasks = projectAccess.canWorkOnProject;

    const [columns, setColumns] = useState<BoardColumn[]>([]);
    // Item 274.13: avisos e confirmações pela janela do sistema (no lugar do alert/confirm do navegador)
    const { alert: systemAlert, confirm: systemConfirm, dialog: systemDialog } = useSystemDialog();
    const [tasks, setTasks] = useState<TaskWithDetails[]>([]);
    // Indicador de "tem comentário" — mesmo padrão de GlobalCalendar.tsx/TaskCenter.tsx.
    const [tasksWithComments, setTasksWithComments] = useState<Set<string>>(new Set());
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [addingTaskToColumn, setAddingTaskToColumn] = useState<string | null>(null);
    const [newTaskContent, setNewTaskContent] = useState('');
    const [selectedTask, setSelectedTask] = useState<ProjectTask | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);

    const [isAddingColumn, setIsAddingColumn] = useState(false);
    const [newColumnTitle, setNewColumnTitle] = useState('');

    // Item 266 (R5, D8): em acompanhamento, a Geral na frente e as fases recolhidas ("Mostrar etapas" abre)
    const isAcompanhamento = projectStatus === 'Em Obra';
    const [showPhases, setShowPhases] = useState(false);
    const phaseCount = columns.filter(c => !c.is_general).length;
    const displayColumns = useMemo(() => {
        if (!isAcompanhamento) return columns;
        const geral = columns.filter(c => c.is_general);
        return showPhases ? [...geral, ...columns.filter(c => !c.is_general)] : geral;
    }, [columns, isAcompanhamento, showPhases]);

    const [isFirstLoad, setIsFirstLoad] = useState(true);

    useEffect(() => {
        loadBoardData(true);
    }, [projectId]);

    // Item 278.1a — atualização automática (ao voltar para a aba ou para a janela e a cada 60 s); espera janela
    // aberta, tarefa ou fase sendo criada e arrasto
    const draggingRef = useRef(false);
    useLiveRefresh(['tasks', 'columns', 'checklists', 'collaborators'], () => loadBoardData(false), {
        enabled: !isFirstLoad,
        isBusy: () => isModalOpen || addingTaskToColumn !== null || isAddingColumn || draggingRef.current,
    });

    const loadBoardData = async (showLoading = false) => {
        if (showLoading && isFirstLoad) setLoading(true);
        setError(null);

        try {
            const columnsResult = await projectService.getProjectColumns(projectId);
            if (columnsResult.success && columnsResult.data) {
                setColumns(columnsResult.data);
            } else {
                throw new Error(columnsResult.error || 'Erro ao carregar colunas');
            }

            // Tarefas por order_index (a mesma ordem da Lista; as reordenações do DnD gravadas no banco valem aqui)
            // com o andamento do checklist de cada uma
            const boardRes = await taskOverviewService.getProjectBoardTasks(projectId);
            if (!boardRes.success || !boardRes.data) throw new Error(boardRes.error || 'Erro ao carregar tarefas');
            const tasksData: any[] = boardRes.data.tasks;
            const checklistProgress = boardRes.data.progress;

            // Indicador de "tem comentário": só as tarefas deste quadro
            if (tasksData.length > 0) {
                const officeId = await sessionService.getOfficeId();
                setTasksWithComments(await calendarService.getTasksWithComments(officeId || '', tasksData.map((t: any) => t.id)));
            } else {
                setTasksWithComments(new Set());
            }

            if (tasksData) {
                const processedTasks = tasksData.map((task: any) => {
                    const progress = checklistProgress[task.id];

                    const status = task.status || task.task_status || (task.completed ? 'done' : 'standby');
                    const isDone = status === 'done';

                    return {
                        ...task,
                        completed: isDone,
                        task_status: status,
                        status: status,
                        checklistProgress: progress,
                        assignee: task.assignee
                    };
                });

                setTasks(processedTasks);
            }

        } catch (err: any) {
            console.error('Error loading board:', err);
            // Item 284.1: numa recarga de fundo que falha, o quadro continua na tela (antes virava a mensagem de erro)
            if (showLoading) setError('Erro ao carregar quadro: ' + (err.message || 'Erro desconhecido'));
        } finally {
            setLoading(false);
            setIsFirstLoad(false);
        }
    };

    const getTasksForColumn = (columnId: string) => {
        return tasks.filter(task => task.column_id === columnId);
    };

    const handleAddColumn = async () => {
        if (!projectAccess.canManagePhases) return;
        if (!newColumnTitle.trim()) return;
        // Item 266 (R2): todo projeto já tem a coluna Geral — o banco ignoraria uma segunda sem avisar
        if (newColumnTitle.trim().toLowerCase() === 'geral') {
            await systemAlert('Este projeto já tem a coluna "Geral". Dê outro nome para a nova fase.');
            return;
        }
        try {
            const res = await projectService.createProjectColumn(projectId, newColumnTitle, columns.length);
            if (!res.success) {
                await systemAlert(res.error || 'Erro ao criar coluna');
                return;
            }

            setNewColumnTitle('');
            setIsAddingColumn(false);
            if (isAcompanhamento) setShowPhases(true); // a fase nova aparece mesmo em acompanhamento
            loadBoardData(false);
        } catch (error) {
            await systemAlert('Erro ao criar coluna');
        }
    };

    const handleDeleteColumn = async (columnId: string) => {
        const column = columns.find(c => c.id === columnId);
        if (!projectAccess.canDeletePhase(column, getTasksForColumn(columnId).length === 0)) return;
        if (!await systemConfirm('Tem certeza que deseja excluir esta fase?')) return;
        try {
            const res = await projectService.deleteProjectColumn(columnId);
            if (!res.success) await systemAlert(res.error || 'Erro ao excluir coluna');
            loadBoardData(false);
        } catch (error) { await systemAlert('Erro ao excluir coluna'); }
    };

    const handleAddTask = async (columnId: string) => {
        if (!projectAccess.canWorkOnProject) return;
        if (!newTaskContent.trim()) return;
        try {
            const result = await projectTaskService.createTask({
                project_id: projectId,
                column_id: columnId,
                status: 'todo',
                task_status: 'todo',
                content: newTaskContent.trim()
            } as any);

            if (result.success && result.data) {
                const newTask: TaskWithDetails = {
                    ...result.data!,
                    completed: false,
                    task_status: 'todo',
                    status: 'todo',
                    checklistProgress: undefined,
                    assignee: undefined
                } as unknown as TaskWithDetails;

                setTasks(prev => [...prev, newTask]);
                setNewTaskContent('');
                setAddingTaskToColumn(null);
                loadBoardData(false);
            } else {
                await systemAlert(result.error || 'Erro ao criar tarefa');
            }
        } catch (err) { await systemAlert('Erro ao criar tarefa'); }
    };

    const handleTaskClick = (task: TaskWithDetails) => {
        setSelectedTask(task as unknown as ProjectTask);
        setIsModalOpen(true);
    };

    const handleUpdateTask = async (taskId: string, updates: any) => {
        setTasks(prev => prev.map(t => {
            if (t.id === taskId) {
                const updated = { ...t, ...updates };
                if (updates.completed !== undefined) {
                    updated.status = updates.completed ? 'done' : 'todo';
                    updated.task_status = updated.status;
                }
                if (updates.status) {
                    updated.task_status = updates.status;
                    updated.completed = updates.status === 'done';
                }
                return updated;
            }
            return t;
        }));

        const finalUpdates = { ...updates };
        if (finalUpdates.status) {
            finalUpdates.task_status = finalUpdates.status;
            finalUpdates.completed = finalUpdates.status === 'done';
        }

        const result = await projectTaskService.updateTask(taskId, finalUpdates);
        loadBoardData(false); // se o banco recusou, isto também desfaz a mudança na tela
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

    const onDragEnd = async (result: DropResult) => {
        if (!canMoveTasks) return;

        const { destination, source, draggableId } = result;
        if (!destination) return;
        if (destination.droppableId === source.droppableId && destination.index === source.index) return;

        const movedTask = tasks.find(t => t.id === draggableId);
        if (!movedTask) return;

        const isSameColumn = destination.droppableId === source.droppableId;

        // Item 267 (Q-267.1): mudar de fase não muda o status — Standby continua Standby
        // (reordenar dentro da mesma fase também nunca mexeu no status).
        const newStatus = movedTask.status;

        // ── Reconstrói as listas ordenadas das colunas afetadas ───────────────
        const getColTasks = (colId: string) =>
            [...tasks.filter(t => t.column_id === colId)]
                .sort((a, b) => (a.order_index || 0) - (b.order_index || 0));

        const sourceList = getColTasks(source.droppableId);
        // Remove a tarefa arrastada da lista de origem
        sourceList.splice(source.index, 1);

        const destList = isSameColumn
            ? sourceList
            : getColTasks(destination.droppableId);

        // Insere na posição de destino com metadados atualizados
        const updatedMovedTask: TaskWithDetails = {
            ...movedTask,
            column_id: destination.droppableId,
            status: newStatus,
            task_status: newStatus,
            completed: newStatus === 'done'
        };
        destList.splice(destination.index, 0, updatedMovedTask);

        // ── Calcula batch de updates de order_index ───────────────────────────
        const batchUpdates: { id: string; order_index: number; column_id?: string }[] = [];

        if (!isSameColumn) {
            // Reindexar coluna de origem
            sourceList.forEach((t, idx) => {
                batchUpdates.push({ id: t.id, order_index: idx });
            });
        }
        // Reindexar coluna de destino (inclui a tarefa movida com novo column_id)
        destList.forEach((t, idx) => {
            const update: { id: string; order_index: number; column_id?: string } = {
                id: t.id,
                order_index: idx
            };
            if (t.id === draggableId && !isSameColumn) {
                update.column_id = destination.droppableId;
            }
            batchUpdates.push(update);
        });

        // ── Atualização otimista do estado local ──────────────────────────────
        setTasks(prev => prev.map(t => {
            const upd = batchUpdates.find(u => u.id === t.id);
            if (!upd) return t;
            return {
                ...t,
                order_index: upd.order_index,
                column_id: upd.column_id !== undefined ? upd.column_id : t.column_id,
                status: t.id === draggableId ? (newStatus ?? t.status) : t.status,
                task_status: t.id === draggableId ? (newStatus ?? t.task_status) : t.task_status,
                completed: t.id === draggableId ? newStatus === 'done' : t.completed
            };
        }));

        // ── Persiste no banco ─────────────────────────────────────────────────
        // batchUpdateOrderIndexes cuida só de order_index/column_id; o status não muda ao arrastar (Q-267.1).
        const saved = await projectTaskService.batchUpdateOrderIndexes(batchUpdates);
        loadBoardData(false); // recusado pelo banco → o reload devolve as tarefas ao lugar
        if (!saved.success) await systemAlert(saved.error || 'Não foi possível mover a tarefa.');
    };

    const handleCloseModal = () => {
        setIsModalOpen(false);
        setSelectedTask(null);
        loadBoardData(false);
    };

    const getInitials = (name?: string) => name ? name.substring(0, 2).toUpperCase() : 'U';

    if (loading && tasks.length === 0) return <div className="p-8 text-center text-gray-500"><Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />Carregando quadro...</div>;
    if (error) return <div className="p-6 text-red-600 flex items-center gap-2"><AlertCircle /> {error}</div>;

    return (<>{systemDialog}
        <>
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 flex flex-col h-full">
                <div className="flex items-center justify-between mb-6 flex-shrink-0">
                    <div className="flex items-center space-x-3">
                        <Columns className="w-5 h-5 text-primary-600" />
                        <h3 className="text-lg font-semibold text-gray-900">Quadro de Tarefas</h3>
                        <span className="text-sm text-gray-500">({columns.length} fases)</span>
                        {isAcompanhamento && phaseCount > 0 && (
                            <button onClick={() => setShowPhases(v => !v)} className="text-xs font-medium text-primary-600 hover:text-primary-700 hover:bg-primary-50 px-2 py-1 rounded-lg transition-colors">
                                {showPhases ? 'Recolher etapas' : `Mostrar etapas (${phaseCount})`}
                            </button>
                        )}
                    </div>

                    {projectAccess.canManagePhases && !isAddingColumn ? (
                        <button onClick={() => setIsAddingColumn(true)} className="text-sm text-primary-600 hover:text-primary-700 font-medium flex items-center gap-1 hover:bg-primary-50 px-3 py-1.5 rounded-lg transition-colors">
                            <Plus size={16} /> Nova Fase
                        </button>
                    ) : projectAccess.canManagePhases && (
                        <div className="flex items-center gap-2 animate-in fade-in slide-in-from-right-5 duration-200">
                            <input
                                autoFocus
                                type="text"
                                placeholder="Nome da fase..."
                                value={newColumnTitle}
                                onChange={(e) => setNewColumnTitle(e.target.value)}
                                className="text-sm border border-gray-300 rounded px-2 py-1 outline-none focus:ring-2 focus:ring-primary-500 w-40"
                                onKeyPress={(e) => e.key === 'Enter' && handleAddColumn()}
                            />
                            <button onClick={handleAddColumn} className="p-1 bg-primary-600 text-white rounded hover:bg-primary-700"><Plus size={16} /></button>
                            <button onClick={() => setIsAddingColumn(false)} className="p-1 text-gray-500 hover:bg-gray-100 rounded"><Columns size={16} className="rotate-45" /></button>
                        </div>
                    )}
                </div>

                <div className="bg-gray-100 rounded-xl p-4 overflow-x-auto flex-1 border border-gray-200/60 inner-shadow">
                    <DragDropContext onDragStart={() => { draggingRef.current = true; }} onDragEnd={(r) => { draggingRef.current = false; return onDragEnd(r); }}>
                        <div className="flex space-x-4 h-full min-h-[500px]">
                            {displayColumns.map((column) => {
                                const columnTasks = getTasksForColumn(column.id);
                                const isAddingTask = addingTaskToColumn === column.id;
                                const allDone = columnTasks.length > 0 && columnTasks.every(t => t.completed || t.status === 'done');

                                return (
                                    <div key={column.id} className={`flex-shrink-0 w-80 rounded-xl flex flex-col transition-all duration-300 border h-fit max-h-full group/col ${allDone ? 'bg-green-50/80 border-green-200' : 'bg-gray-200/80 border-gray-300/50'}`}>
                                        {/* Item 284.3: título com fundo sólido e sem "grudar" (como no Escritório) */}
                                        <div className={`p-3 border-b border-gray-300/50 flex justify-between items-center relative z-10 rounded-t-xl ${allDone ? 'board-col-head-done' : 'board-col-head'}`}>
                                            <h4 className={`font-bold text-sm truncate max-w-[150px] ${allDone ? 'text-green-800' : 'text-gray-700'}`}>{column.title}</h4>
                                            <div className="flex items-center gap-2">
                                                {allDone ? (
                                                    <span className="text-[10px] bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-bold flex items-center gap-1"><CheckCircle2 size={10} /> Feito</span>
                                                ) : (
                                                    <span className="text-[10px] bg-white/50 text-gray-600 px-2 py-0.5 rounded-full font-bold border border-gray-300/50 shadow-sm">{columnTasks.length}</span>
                                                )}

                                                {/* Item 266 (R2): a coluna Geral não se apaga */}
                                                {!column.is_general && projectAccess.canDeletePhase(column, columnTasks.length === 0) && (
                                                    <button onClick={() => handleDeleteColumn(column.id)} className="opacity-0 group-hover/col:opacity-100 text-gray-400 hover:text-red-500 transition-opacity p-1">
                                                        <Trash2 size={14} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        <Droppable droppableId={column.id} isDropDisabled={!canMoveTasks}>
                                            {(provided, snapshot) => (
                                                <div
                                                    {...provided.droppableProps}
                                                    ref={provided.innerRef}
                                                    className={`flex-1 p-2 space-y-2 overflow-y-auto min-h-[150px] transition-colors rounded-b-xl ${snapshot.isDraggingOver ? 'bg-primary-50/50 ring-2 ring-primary-200 ring-inset' : ''}`}
                                                >
                                                    {columnTasks.map((task, index) => {
                                                        const progress = task.checklistProgress;
                                                        const hasChecklist = progress && progress.total > 0;
                                                        const progressPercent = hasChecklist ? Math.round((progress.completed / progress.total) * 100) : 0;
                                                        const assigneeName = task.assignee?.full_name || '';

                                                        // --- ESTILOS DINÂMICOS ---
                                                        const borderClass = getPriorityBorderClass(task.priority);
                                                        const statusColorClass = getStatusColorClass(task.task_status);

                                                        return (
                                                            <Draggable key={task.id} draggableId={task.id} index={index} isDragDisabled={!canMoveTasks}>
                                                                {(provided, snapshot) => (
                                                                    <div
                                                                        ref={provided.innerRef}
                                                                        {...provided.draggableProps}
                                                                        {...provided.dragHandleProps}
                                                                        onClick={() => handleTaskClick(task)}
                                                                        className={`bg-white rounded-lg p-3 shadow-sm hover:shadow-md transition-all cursor-pointer border-l-[4px] ${borderClass} ${task.completed ? 'opacity-60 bg-gray-50' : ''} ${snapshot.isDragging ? 'rotate-2 shadow-xl ring-2 ring-primary-500 z-50' : ''}`}
                                                                    >
                                                                        {/* CABEÇALHO DO CARD (NOVO) */}
                                                                        <div className="flex items-center justify-between mb-2">
                                                                            <div className={`w-2.5 h-2.5 rounded-full ${statusColorClass}`} title={`Status: ${task.task_status || 'Standby'}`} />
                                                                            <div className="flex items-center gap-1.5">
                                                                                {/* Indicadores de Descrição/Comentário — mesmo padrão de
                                                                                    GlobalCalendar.tsx, ao lado do indicador de checklist. */}
                                                                                {task.description && (
                                                                                    <span title="Tem descrição" className="flex items-center flex-shrink-0">
                                                                                        <AlignLeft size={12} className="text-amber-400" />
                                                                                    </span>
                                                                                )}
                                                                                {tasksWithComments.has(task.id) && (
                                                                                    <span title="Tem comentário" className="flex items-center flex-shrink-0">
                                                                                        <MessageSquare size={12} className="text-primary-400" />
                                                                                    </span>
                                                                                )}
                                                                                {task.completed && <CheckCircle2 size={14} className="text-green-500" />}
                                                                            </div>
                                                                        </div>

                                                                        <div className="mb-2">
                                                                            <p className={`text-sm font-semibold leading-tight ${task.completed ? 'text-gray-500 line-through' : 'text-gray-800'}`}>{task.content}</p>
                                                                        </div>

                                                                        {hasChecklist && (
                                                                            <div className="mt-2 mb-2">
                                                                                <div className="flex items-center justify-between text-[10px] text-gray-400 mb-1 font-medium uppercase tracking-wide">
                                                                                    <div className="flex items-center gap-1"><ListTodo size={10} /> Checklist</div>
                                                                                    <span>{progress.completed}/{progress.total}</span>
                                                                                </div>
                                                                                <div className={`w-full bg-gray-100 rounded-full h-1.5 overflow-hidden border ${task.completed && progress.completed === 0 ? 'border-red-500' : 'border-gray-100'}`}>
                                                                                    <div className={`h-full rounded-full transition-all duration-500 ${progressPercent === 100 ? 'bg-green-500' : task.completed ? 'bg-red-500' : 'bg-primary-500'}`} style={{ width: `${progressPercent}%` }} />
                                                                                </div>
                                                                            </div>
                                                                        )}

                                                                        <div className="mt-3 flex items-center justify-between pt-2 border-t border-gray-50">
                                                                            <div className="text-[10px] font-medium text-gray-400 flex items-center gap-1">
                                                                                {task.due_date && <><Calendar size={10} /> {formatStoredDay(taskDayKey(task.due_date)).slice(0, 5)}</>}
                                                                            </div>
                                                                            {task.assignee ? (
                                                                                <div className="w-6 h-6 rounded-full bg-primary-100 flex items-center justify-center border-2 border-white shadow-sm text-[10px] font-bold text-primary-700 ml-auto" title={assigneeName}>
                                                                                    {getInitials(assigneeName)}
                                                                                </div>
                                                                            ) : (
                                                                                <div className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center border-2 border-white text-gray-300 ml-auto"><User size={12} /></div>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                )}
                                                            </Draggable>
                                                        );
                                                    })}
                                                    {provided.placeholder}
                                                    {columnTasks.length === 0 && !isAddingTask && (
                                                        <div className="flex flex-col items-center justify-center py-6 text-gray-400 opacity-50">
                                                            <div className="w-full border-t border-dashed border-gray-300 mb-2"></div>
                                                            <p className="text-sm uppercase font-bold tracking-wider">Vazio</p>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </Droppable>

                                        <div className="p-2 border-t border-gray-300/50">
                                            {isAddingTask ? (
                                                <div className="bg-white p-2 rounded-lg shadow-sm border border-gray-200 animate-in fade-in zoom-in-95 duration-100">
                                                    <input autoFocus type="text" value={newTaskContent} onChange={(e) => setNewTaskContent(e.target.value)} onKeyPress={(e) => e.key === 'Enter' && handleAddTask(column.id)} placeholder="Nova tarefa..." className="w-full px-2 py-1.5 text-sm border border-gray-200 rounded focus:outline-none focus:ring-2 focus:ring-primary-500 mb-2" />
                                                    <div className="flex gap-2">
                                                        <button onClick={() => handleAddTask(column.id)} className="flex-1 px-3 py-1 text-xs font-bold bg-primary-600 text-white rounded hover:bg-primary-700 transition-colors">Adicionar</button>
                                                        <button onClick={() => { setAddingTaskToColumn(null); setNewTaskContent(''); }} className="px-3 py-1 text-xs font-bold bg-gray-100 text-gray-600 rounded hover:bg-gray-200 transition-colors">Cancelar</button>
                                                    </div>
                                                </div>
                                            ) : (
                                                projectAccess.canWorkOnProject && (
                                                    <button onClick={() => setAddingTaskToColumn(column.id)} className="w-full flex items-center justify-center gap-1 px-3 py-2 text-xs font-bold text-gray-500 hover:text-gray-800 hover:bg-white/50 rounded-lg transition-all group">
                                                        <Plus size={14} className="group-hover:scale-110 transition-transform" /> <span>Nova Tarefa</span>
                                                    </button>
                                                )
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                            {/* Item 266 (R5): fases recolhidas em acompanhamento */}
                            {isAcompanhamento && !showPhases && phaseCount > 0 && (
                                <div className="flex-shrink-0 w-56 h-fit rounded-xl border-2 border-dashed border-gray-300 bg-white/60 p-4 flex flex-col items-center gap-2 text-center">
                                    <p className="text-sm text-gray-500">{phaseCount === 1 ? '1 etapa recolhida' : `${phaseCount} etapas recolhidas`}</p>
                                    <button onClick={() => setShowPhases(true)} className="text-sm font-medium text-primary-600 hover:text-primary-700 hover:bg-primary-50 px-3 py-1.5 rounded-lg transition-colors">
                                        Mostrar etapas
                                    </button>
                                </div>
                            )}
                        </div>
                    </DragDropContext>
                </div>
            </div>

            <TaskDetailsModal
                isOpen={isModalOpen}
                task={selectedTask}
                onClose={handleCloseModal}
                onUpdate={handleUpdateTask}
                onDelete={handleDeleteTask}
                onSave={() => loadBoardData(false)}
                fixedProjectId={projectId}
                fixedColumnId={addingTaskToColumn || selectedTask?.column_id}
            />
        </>
    </>);
};

export default ProjectProcessBoard;