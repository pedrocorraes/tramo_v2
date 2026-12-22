import { taskDayKey, formatStoredDay } from '../utils/dateOnly.ts';
import React, { useEffect, useState } from 'react';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { sessionService } from '../services/sessionService.ts';
import { taskOverviewService } from '../services/taskOverviewService.ts';
import { calendarService } from '../services/calendarService.ts';
import { sectorService, SectorColumn } from '../services/sectorService';
import { projectTaskService, ProjectTask } from '../services/projectTaskService';
import { Columns, Loader2, AlertCircle, Plus, CheckCircle2, ListTodo, User, Calendar, Trash2, AlignLeft, MessageSquare, Pencil, Check, X, MoreHorizontal, ArrowLeft, ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import { useIsMobile } from '../hooks/useIsMobile.ts';
import ActionSheet from '../components/ui/ActionSheet.tsx';
import TaskDetailsModal from '../components/projects/modals/TaskDetailsModal';
import { useSystemDialog } from '../hooks/useSystemDialog.tsx';
import { useUserRole } from '../hooks/useUserRole';
import { priorityEdgeClass } from '../utils/priorityColors.ts';
import { taskStatusLabel } from '../utils/taskStatusLabel.ts';
import { buildSectorCards } from '../utils/sectorSeriesCards.ts';
import { occurrenceDateLabel } from '../utils/recurrenceView.ts';
import { useRecurrenceFrequencies } from '../hooks/useRecurrenceFrequencies.ts';
import RecurrenceBadge from '../components/ui/RecurrenceBadge.tsx';
import { textoHoras } from '../utils/horasLancadas.ts';
import { humanizeDbMessage } from '../utils/dbRoleMessage.ts';

// ============================================================================
// HELPER: CORES (mesmo padrão de ProjectProcessBoard.tsx — copiado, não
// compartilhado, seguindo o pedido de "cópia estrutural" em vez de abstração)
// ============================================================================

// Item 278.2: faixa da prioridade pela função única (utils/priorityColors.ts)
const getPriorityBorderClass = (priority?: string) => priorityEdgeClass(priority);

const getStatusColorClass = (status?: string) => {
    switch (status) {
        case 'done': return 'bg-[#00c875]';
        case 'stuck':
        case 'blocked': return 'bg-[#e2445c]';
        case 'review': return 'bg-[#0073ea]';
        case 'doing':
        case 'in_progress': return 'bg-[#fdab3d]';
        case 'todo': return 'bg-[#c4c4c4]';
        default: return 'bg-gray-200';
    }
};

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
    // Cor do card (faixa no topo, estilo Trello) — campo exclusivo de tarefa de
    // setor, editado em TaskDetailsModal.tsx. Paleta fixa (project_tasks.card_color,
    // CHECK constraint no banco); null = sem faixa.
    card_color?: string | null;
}

interface BoardColumn extends Partial<SectorColumn> {
    id: string;
    title: string;
}

interface SectorBoardProps {
    // Item de aba do módulo Escritório (Escritorio.tsx) — o nome/cor do setor
    // já vêm da aba selecionada, este componente só carrega colunas/tarefas
    // do setor sob demanda quando a aba fica ativa (ver key={activeSectorId}
    // no componente pai, que força remontagem/recarga ao trocar de aba).
    sectorId: string;
}

const SectorBoard: React.FC<SectorBoardProps> = ({ sectorId }) => {
    const role = useUserRole();
    const isReadOnly = role === 'member';

    const [columns, setColumns] = useState<BoardColumn[]>([]);
    const [tasks, setTasks] = useState<TaskWithDetails[]>([]);
    // Indicador de "tem comentário" — mesmo padrão de GlobalCalendar.tsx/TaskCenter.tsx.
    const [tasksWithComments, setTasksWithComments] = useState<Set<string>>(new Set());
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    // Item 274.4: mover um cartão recusado pelo banco → aviso e a ordem volta (B4 da varredura)
    const { alert: systemAlert, confirm: systemConfirm, dialog: systemDialog } = useSystemDialog();

    const [addingTaskToColumn, setAddingTaskToColumn] = useState<string | null>(null);
    const [newTaskContent, setNewTaskContent] = useState('');
    const [selectedTask, setSelectedTask] = useState<ProjectTask | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);

    const [isAddingColumn, setIsAddingColumn] = useState(false);
    const [newColumnTitle, setNewColumnTitle] = useState('');

    // Item 283.4: renomear coluna (computador: lápis ao passar o mouse; celular: menu "⋯") e trocar colunas de lugar
    // (computador: arrastando pelo cabeçalho; celular: "Mover para a esquerda/direita" no menu "⋯")
    const isMobile = useIsMobile();
    const [editingColumnId, setEditingColumnId] = useState<string | null>(null);
    const [editingTitle, setEditingTitle] = useState('');
    const [columnActions, setColumnActions] = useState<BoardColumn | null>(null);

    const [isFirstLoad, setIsFirstLoad] = useState(true);
    // Item 301 (parte 5): as séries num cartão só — quais cartões estão abertos (mostrando as repetições)
    const [openSeries, setOpenSeries] = useState<Set<string>>(new Set());
    const recurrenceFreq = useRecurrenceFrequencies(tasks);
    const toggleSeries = (key: string) => setOpenSeries(prev => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
    });

    useEffect(() => {
        loadBoardData(true);
    }, [sectorId]);

    const loadBoardData = async (showLoading = false) => {
        if (!sectorId) return;
        if (showLoading && isFirstLoad) setLoading(true);
        setError(null);

        try {
            const columnsResult = await sectorService.getSectorColumns(sectorId);
            if (!columnsResult.success || !columnsResult.data) {
                throw new Error(columnsResult.error || 'Erro ao carregar colunas');
            }
            setColumns(columnsResult.data);

            const columnIds = columnsResult.data.map(c => c.id);

            // project_tasks não tem sector_id próprio: o dono é resolvido pela coluna (column_id -> project_columns.sector_id)
            const boardRes = await taskOverviewService.getSectorBoardTasks(sectorId, columnIds);
            if (!boardRes.success || !boardRes.data) throw new Error(boardRes.error || 'Erro ao carregar tarefas');
            const tasksData: any[] = boardRes.data.tasks;
            const checklistProgress = boardRes.data.progress;

            // Indicador de "tem comentário": só as tarefas deste setor
            if (tasksData.length > 0) {
                const officeId = await sessionService.getOfficeId();
                setTasksWithComments(await calendarService.getTasksWithComments(officeId || '', tasksData.map((t: any) => t.id)));
            } else {
                setTasksWithComments(new Set());
            }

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

        } catch (err: any) {
            console.error('Error loading sector board:', err);
            setError('Erro ao carregar quadro: ' + (err.message || 'Erro desconhecido'));
        } finally {
            setLoading(false);
            setIsFirstLoad(false);
        }
    };

    const getTasksForColumn = (columnId: string) => {
        return tasks.filter(task => task.column_id === columnId);
    };

    const handleAddColumn = async () => {
        if (isReadOnly) return;
        if (!newColumnTitle.trim()) return;
        try {
            const result = await sectorService.createSectorColumn(sectorId, newColumnTitle);
            if (!result.success) throw new Error(result.error);

            setNewColumnTitle('');
            setIsAddingColumn(false);
            loadBoardData(false);
        } catch (error) {
            await systemAlert('Erro ao criar coluna');
        }
    };

    const handleDeleteColumn = async (columnId: string) => {
        if (isReadOnly) return;
        // Item 299 (D1, R4-21): a coluna com tarefas saía em silêncio e as tarefas ficavam avulsas — agora a janela diz quantas.
        // Item 309 (decisão de 07/11/2026): coluna com tarefas com horas não se exclui — as tarefas ficariam avulsas e as
        // horas sairiam do Escritório. A conta das tarefas e das horas vem do serviço, no momento do clique.
        const coluna = columns.find(c => c.id === columnId);
        const nome = coluna?.title ? `"${coluna.title}"` : 'esta coluna';
        const impacto = await sectorService.getColumnDeleteImpact(columnId);
        if (!impacto.success) {
            await systemAlert(`Não foi possível conferir a coluna (${impacto.error}). Nada foi excluído.`);
            return;
        }
        const { taskCount: qtd, horas } = impacto.data;
        if (horas) {
            await systemAlert(
                `A coluna ${nome} tem tarefas com horas lançadas (${textoHoras(horas)}). As horas são do Escritório, então a coluna não pode ser excluída.\n\nPara tirá-la, exclua essas tarefas (as horas ficam no Escritório) ou mova-as para outra coluna.`,
                { title: 'Esta coluna não pode ser excluída' },
            );
            return;
        }
        const texto = qtd > 0
            ? `A coluna ${nome} tem ${qtd === 1 ? '1 tarefa' : `${qtd} tarefas`}, sem horas lançadas. ${qtd === 1 ? 'Ela fica avulsa' : 'Elas ficam avulsas'}, fora do setor, com o mesmo responsável.\n\nExcluir a coluna?`
            : `Excluir a coluna ${nome}?`;
        if (!await systemConfirm(texto, { title: 'Excluir coluna', danger: true, confirmLabel: 'Excluir' })) return;
        const result = await sectorService.deleteSectorColumn(columnId);
        if (!result.success) await systemAlert(`Não foi possível excluir a coluna: ${humanizeDbMessage(result.error)}`);
        loadBoardData(false);
    };

    const startRenameColumn = (column: BoardColumn) => {
        if (isReadOnly) return;
        setEditingColumnId(column.id);
        setEditingTitle(column.title);
    };

    const handleRenameColumn = async (columnId: string) => {
        const title = editingTitle.trim();
        const current = columns.find(c => c.id === columnId);
        setEditingColumnId(null);
        if (!current || !title || title === current.title) return;
        setColumns(prev => prev.map(c => (c.id === columnId ? { ...c, title } : c)));
        const result = await sectorService.updateSectorColumn(columnId, { title });
        if (!result.success) {
            await systemAlert(result.error || 'Não foi possível renomear a coluna.');
            loadBoardData(false);
        }
    };

    // Grava a nova ordem das colunas (renumera 0, 1, 2…); se o banco recusar, avisa e a ordem volta
    const saveColumnOrder = async (next: BoardColumn[]) => {
        const previous = columns;
        setColumns(next.map((c, idx) => ({ ...c, order_index: idx })));
        const result = await sectorService.reorderSectorColumns(next.map(c => ({ id: c.id, order_index: previous.find(p => p.id === c.id)?.order_index ?? null })));
        if (!result.success) {
            await systemAlert(result.error || 'Não foi possível mudar a ordem das colunas.');
            loadBoardData(false);
        }
    };

    const moveColumn = async (columnId: string, delta: -1 | 1) => {
        const index = columns.findIndex(c => c.id === columnId);
        const target = index + delta;
        if (index < 0 || target < 0 || target >= columns.length) return;
        const next = [...columns];
        [next[index], next[target]] = [next[target], next[index]];
        await saveColumnOrder(next);
        // no celular, a faixa rola até a coluna movida
        setTimeout(() => {
            document.querySelector(`[data-column-id="${columnId}"]`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }, 60);
    };

    const handleAddTask = async (columnId: string) => {
        if (isReadOnly) return;
        if (!newTaskContent.trim()) return;
        try {
            const result = await projectTaskService.createTask({
                column_id: columnId,
                status: 'todo',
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
                // Item 300 (R4-21): a falha não passa mais em silêncio (o texto digitado fica no campo)
                await systemAlert(result.error ? `Não foi possível criar a tarefa: ${result.error}` : 'Não foi possível criar a tarefa.');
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
        loadBoardData(false); // recusa → o recarregamento desfaz a mudança otimista
        return result; // Item 274.4: a janela avisa se o banco recusou
    };

    const handleDeleteTask = async (taskId: string) => {
        if (isReadOnly) return { success: false, error: 'Este quadro é só de leitura.' };
        const result = await projectTaskService.deleteTask(taskId);
        if (result.success) {
            setTasks(prev => prev.filter(t => t.id !== taskId));
            setIsModalOpen(false);
        }
        return result; // Item 274.4
    };

    const onDragEnd = async (result: DropResult) => {
        if (isReadOnly) return;

        const { destination, source, draggableId } = result;
        if (!destination) return;
        if (destination.droppableId === source.droppableId && destination.index === source.index) return;

        // Item 283.4c: arrastar uma COLUNA (pelo cabeçalho) muda a ordem das colunas
        if (result.type === 'COLUMN') {
            const next = [...columns];
            const [moved] = next.splice(source.index, 1);
            next.splice(destination.index, 0, moved);
            await saveColumnOrder(next);
            return;
        }

        // Item 301 (parte 5): o que se arrasta é o CARTÃO — uma tarefa ou a série inteira (todas as repetições dela nesta
        // coluna vão juntas, para a série não se partir entre colunas). Os índices são os dos cartões na tela.
        const isSameColumn = destination.droppableId === source.droppableId;

        // Setor não tem conceito de status "padrão" ligado à coluna (isso é uma
        // convenção do fluxo de projeto/template) — reordenar/mover entre
        // colunas de setor não altera status, só posição/column_id.
        const cardsOf = (colId: string) => buildSectorCards(tasks.filter(t => t.column_id === colId));

        const sourceCards = cardsOf(source.droppableId);
        const movedIdx = sourceCards.findIndex(c => c.key === draggableId);
        if (movedIdx < 0) return;
        const [movedCard] = sourceCards.splice(movedIdx, 1);
        const movedIds = new Set(movedCard.members.map(m => m.id));

        const destCards = isSameColumn ? sourceCards : cardsOf(destination.droppableId);
        destCards.splice(destination.index, 0, movedCard);

        const batchUpdates: { id: string; order_index: number; column_id?: string }[] = [];
        const reindex = (cards: typeof sourceCards, colId: string) => {
            let idx = 0;
            cards.forEach(card => {
                [...card.members].sort((a, b) => (a.order_index || 0) - (b.order_index || 0)).forEach(m => {
                    const update: { id: string; order_index: number; column_id?: string } = { id: m.id, order_index: idx++ };
                    if (!isSameColumn && movedIds.has(m.id)) update.column_id = colId;
                    batchUpdates.push(update);
                });
            });
        };
        if (!isSameColumn) reindex(sourceCards, source.droppableId);
        reindex(destCards, destination.droppableId);

        setTasks(prev => prev.map(t => {
            const upd = batchUpdates.find(u => u.id === t.id);
            if (!upd) return t;
            return {
                ...t,
                order_index: upd.order_index,
                column_id: upd.column_id !== undefined ? upd.column_id : t.column_id,
            };
        }));

        const moveResult = await projectTaskService.batchUpdateOrderIndexes(batchUpdates);
        if (!moveResult.success) {
            // Item 274.4 (B4): o banco recusou — avisa e a ordem volta ao que estava
            await systemAlert(moveResult.error || 'Não foi possível mover a tarefa.');
        }
        loadBoardData(false);
    };

    const handleCloseModal = () => {
        setIsModalOpen(false);
        setSelectedTask(null);
        loadBoardData(false);
    };

    const getInitials = (name?: string) => name ? name.substring(0, 2).toUpperCase() : 'U';

    if (loading && tasks.length === 0 && columns.length === 0) {
        return <div className="flex items-center justify-center h-64"><Loader2 className="w-8 h-8 animate-spin text-primary-600" /></div>;
    }

    return (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-2 md:p-6 flex flex-col h-full">
            {systemDialog}
            {/* Item 283.4a: no celular o cabeçalho quebra linha (o "Nova Coluna" vai para baixo) e os recuos encolhem */}
            <div className="flex flex-wrap md:flex-nowrap items-center justify-between gap-2 mb-3 md:mb-6 flex-shrink-0">
                <div className="flex items-center space-x-3">
                    <Columns className="w-5 h-5 text-primary-600" />
                    <h3 className="text-lg font-semibold text-gray-900 whitespace-nowrap">Quadro do Setor</h3>
                    <span className="text-sm text-gray-500 whitespace-nowrap">({columns.length} {columns.length === 1 ? 'coluna' : 'colunas'})</span>
                </div>

                {!isReadOnly && !isAddingColumn ? (
                    <button onClick={() => setIsAddingColumn(true)} className="text-sm text-primary-600 hover:text-primary-700 font-medium flex items-center gap-1 hover:bg-primary-50 px-3 py-1.5 rounded-lg transition-colors">
                        <Plus size={16} /> Nova Coluna
                    </button>
                ) : !isReadOnly && (
                    <div className="flex items-center gap-2 w-full md:w-auto animate-in fade-in slide-in-from-right-5 duration-200">
                        <input
                            autoFocus
                            type="text"
                            placeholder="Nome da coluna..."
                            value={newColumnTitle}
                            onChange={(e) => setNewColumnTitle(e.target.value)}
                            className="text-sm border border-gray-300 rounded px-2 py-1 outline-none focus:ring-2 focus:ring-primary-500 flex-1 min-w-0 md:flex-none md:w-40"
                            onKeyPress={(e) => e.key === 'Enter' && handleAddColumn()}
                        />
                        <button onClick={handleAddColumn} className="p-1 bg-primary-600 text-white rounded hover:bg-primary-700"><Plus size={16} /></button>
                        <button onClick={() => setIsAddingColumn(false)} className="p-1 text-gray-500 hover:bg-gray-100 rounded"><Columns size={16} className="rotate-45" /></button>
                    </div>
                )}
            </div>

            {error && <div className="p-4 mb-4 text-red-600 flex items-center gap-2 bg-red-50 rounded-lg"><AlertCircle size={18} /> {error}</div>}

            {columns.length === 0 ? (
                // Estado vazio — setor recém-criado, sem nenhuma coluna ainda.
                <div className="flex-1 flex flex-col items-center justify-center text-center py-16 bg-gray-50 rounded-xl border-2 border-dashed border-gray-200">
                    <Columns size={40} className="text-gray-300 mb-3" />
                    <p className="text-gray-500 font-medium mb-1">Nenhuma coluna neste setor ainda</p>
                    <p className="text-gray-400 text-sm mb-4">Crie a primeira coluna para começar a organizar as tarefas.</p>
                    {!isReadOnly && !isAddingColumn && (
                        <button onClick={() => setIsAddingColumn(true)} className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors text-sm font-medium">
                            <Plus size={16} /> Criar Primeira Coluna
                        </button>
                    )}
                </div>
            ) : (
                // Item 283.4a: no celular uma coluna por vez, na largura da faixa, com encaixe (como Minhas Tarefas)
                // Item 284.3: as colunas cabem na altura da janela (mínimo de 320 px; antes 500 — numa janela de notebook o
                // quadro inteiro rolava e os cartões passavam por cima do título da coluna); só a lista de cada coluna rola
                <div className="bg-gray-100 rounded-xl p-2 md:p-4 overflow-x-auto flex-1 border border-gray-200/60 inner-shadow snap-x snap-mandatory md:snap-none">
                    <DragDropContext onDragEnd={onDragEnd}>
                        <Droppable droppableId="sector-columns" type="COLUMN" direction="horizontal" isDropDisabled={isReadOnly}>
                        {(colsProvided) => (
                        <div ref={colsProvided.innerRef} {...colsProvided.droppableProps} className="flex space-x-4 h-full min-h-0 md:min-h-[320px]">
                            {columns.map((column, columnIndex) => {
                                const columnTasks = getTasksForColumn(column.id);
                                // Item 301 (parte 5): as repetições de uma série num cartão só
                                const columnCards = buildSectorCards(columnTasks);
                                const isAddingTask = addingTaskToColumn === column.id;
                                const allDone = columnTasks.length > 0 && columnTasks.every(t => t.completed || t.status === 'done');

                                const isEditing = editingColumnId === column.id;
                                return (
                                    <Draggable key={column.id} draggableId={`col-${column.id}`} index={columnIndex} isDragDisabled={isReadOnly || isMobile || isEditing}>
                                    {(colDrag, colSnap) => (
                                    <div
                                        ref={colDrag.innerRef}
                                        {...colDrag.draggableProps}
                                        data-column-id={column.id}
                                        className={`flex-shrink-0 w-full max-w-[20rem] md:w-80 md:max-w-none snap-center rounded-xl flex flex-col transition-colors border h-fit max-h-full group/col ${allDone ? 'bg-green-50/80 border-green-200' : 'bg-gray-200/80 border-gray-300/50'} ${colSnap.isDragging ? 'shadow-xl ring-2 ring-primary-300' : ''}`}
                                    >
                                        <div
                                            {...colDrag.dragHandleProps}
                                            title={!isReadOnly && !isMobile && !isEditing ? 'Arraste pelo cabeçalho para mudar a coluna de lugar' : undefined}
                                            className={`p-3 border-b border-gray-300/50 flex justify-between items-center gap-2 relative z-10 rounded-t-xl ${allDone ? 'board-col-head-done' : 'board-col-head'} ${!isReadOnly && !isMobile && !isEditing ? 'cursor-grab' : ''}`}
                                        >
                                            {isEditing ? (
                                                <div className="flex items-center gap-1 flex-1 min-w-0">
                                                    <input
                                                        autoFocus
                                                        onFocus={(e) => e.target.select()}
                                                        value={editingTitle}
                                                        onChange={(e) => setEditingTitle(e.target.value)}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') handleRenameColumn(column.id);
                                                            if (e.key === 'Escape') setEditingColumnId(null);
                                                        }}
                                                        aria-label="Nome da coluna"
                                                        className="flex-1 min-w-0 text-sm font-bold border border-primary-300 rounded-lg px-2 py-1 outline-none focus:ring-2 focus:ring-primary-200 bg-white"
                                                    />
                                                    <button onClick={() => handleRenameColumn(column.id)} className="p-1 text-green-600 hover:text-green-700" title="Salvar nome"><Check size={15} /></button>
                                                    <button onClick={() => setEditingColumnId(null)} className="p-1 text-gray-400 hover:text-gray-600" title="Cancelar"><X size={15} /></button>
                                                </div>
                                            ) : (
                                            <h4 className={`font-bold text-sm truncate min-w-0 md:max-w-[150px] ${allDone ? 'text-green-800' : 'text-gray-700'}`} title={column.title}>{column.title}</h4>
                                            )}
                                            <div className="flex items-center gap-2 flex-shrink-0">
                                                {allDone ? (
                                                    <span className="text-[10px] bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-bold flex items-center gap-1"><CheckCircle2 size={10} /> Feito</span>
                                                ) : (
                                                    <span className="text-[10px] bg-white/50 text-gray-600 px-2 py-0.5 rounded-full font-bold border border-gray-300/50 shadow-sm" title={columnCards.length !== columnTasks.length ? `${columnCards.length} cartões · ${columnTasks.length} tarefas (as repetições de cada série ficam num cartão)` : undefined}>{columnCards.length}</span>
                                                )}

                                                {!isReadOnly && !isEditing && (
                                                    <>
                                                        <button onClick={() => startRenameColumn(column)} className="hidden md:block opacity-0 group-hover/col:opacity-100 text-gray-400 hover:text-primary-600 transition-opacity p-1" title="Renomear coluna">
                                                            <Pencil size={13} />
                                                        </button>
                                                        {/* ícones de passar o mouse só no computador — no celular continuariam tocáveis, invisíveis */}
                                                        <button onClick={() => handleDeleteColumn(column.id)} className="hidden md:block opacity-0 group-hover/col:opacity-100 text-gray-400 hover:text-red-500 transition-opacity p-1" title="Excluir coluna">
                                                            <Trash2 size={14} />
                                                        </button>
                                                        <button onClick={() => setColumnActions(column)} className="md:hidden p-1 -mr-1 text-gray-500 hover:text-gray-800" aria-label={`Ações da coluna ${column.title}`}>
                                                            <MoreHorizontal size={18} />
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        <Droppable droppableId={column.id} isDropDisabled={isReadOnly}>
                                            {(provided, snapshot) => (
                                                <div
                                                    {...provided.droppableProps}
                                                    ref={provided.innerRef}
                                                    className={`flex-1 p-2 space-y-2 overflow-y-auto min-h-[150px] transition-colors rounded-b-xl ${snapshot.isDraggingOver ? 'bg-primary-50/50 ring-2 ring-primary-200 ring-inset' : ''}`}
                                                >
                                                    {columnCards.map((card, index) => {
                                                        const task = card.shown;
                                                        const seriesOpen = card.isSeries && card.members.length > 1 && openSeries.has(card.key);
                                                        const progress = task.checklistProgress;
                                                        const hasChecklist = progress && progress.total > 0;
                                                        const progressPercent = hasChecklist ? Math.round((progress.completed / progress.total) * 100) : 0;
                                                        const assigneeName = task.assignee?.full_name || '';

                                                        const borderClass = getPriorityBorderClass(task.priority);
                                                        const statusColorClass = getStatusColorClass(task.task_status);

                                                        return (
                                                            <Draggable key={card.key} draggableId={card.key} index={index} isDragDisabled={isReadOnly}>
                                                                {(provided, snapshot) => (
                                                                    <div
                                                                        ref={provided.innerRef}
                                                                        {...provided.draggableProps}
                                                                        {...provided.dragHandleProps}
                                                                        onClick={() => (card.isSeries && card.members.length > 1 ? toggleSeries(card.key) : handleTaskClick(task))}
                                                                        title={card.isSeries && card.members.length > 1 ? `Série com ${card.members.length} repetições — clique para ${seriesOpen ? 'fechar' : 'ver as repetições'}` : undefined}
                                                                        className={`bg-white rounded-lg p-3 shadow-sm hover:shadow-md transition-all cursor-pointer border-l-[4px] overflow-hidden ${borderClass} ${task.completed ? 'opacity-60 bg-gray-50' : ''} ${snapshot.isDragging ? 'rotate-2 shadow-xl ring-2 ring-primary-500 z-50' : ''}`}
                                                                    >
                                                                        {/* Faixa de cor do card, estilo Trello — exclusiva de tarefa de
                                                                            setor (card_color, definido em TaskDetailsModal.tsx). Sem
                                                                            faixa quando null ("sem cor"). */}
                                                                        {task.card_color && (
                                                                            <div className="-mx-3 -mt-3 mb-2 h-1.5" style={{ backgroundColor: task.card_color }} />
                                                                        )}
                                                                        <div className="flex items-center justify-between mb-2">
                                                                            <div className={`w-2.5 h-2.5 rounded-full ${statusColorClass}`} title={`Status: ${taskStatusLabel(task.task_status)}`} />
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

                                                                        {/* Item 301 (parte 5): o selo da série (frequência, data da repetição à mostra, atrasadas) e quantas há */}
                                                                        {task.recurrence_id && (
                                                                            <div className="mb-2 flex flex-wrap items-center gap-1">
                                                                                <RecurrenceBadge frequency={recurrenceFreq[task.recurrence_id]} dueDate={task.due_date ?? null} extraOverdue={card.extraOverdue} done={!!task.completed} />
                                                                                {card.members.length > 1 && (
                                                                                    <span className="inline-flex items-center gap-0.5 rounded-full border border-primary-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-primary-700">
                                                                                        {card.members.length} repetições{card.pending !== card.members.length ? ` · ${card.pending} ${card.pending === 1 ? 'aberta' : 'abertas'}` : ''}
                                                                                        {seriesOpen ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                        )}
                                                                        {seriesOpen && (
                                                                            <ul className="mb-2 space-y-1 rounded-md border border-gray-100 bg-gray-50 p-1.5" onClick={(e) => e.stopPropagation()}>
                                                                                {card.members.map((m) => (
                                                                                    <li key={m.id}>
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={() => handleTaskClick(m)}
                                                                                            className={`flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-xs hover:bg-white ${m.id === task.id ? 'bg-white font-semibold text-gray-900 shadow-sm' : 'text-gray-600'}`}
                                                                                            title={`Abrir a repetição de ${occurrenceDateLabel(m.due_date, true) || 'sem data'}`}
                                                                                        >
                                                                                            <span className={`h-2 w-2 shrink-0 rounded-full ${getStatusColorClass(m.task_status)}`} />
                                                                                            <span className="w-11 shrink-0 font-mono text-[11px]">{occurrenceDateLabel(m.due_date) || 'sem data'}</span>
                                                                                            <span className={`min-w-0 flex-1 truncate ${m.completed ? 'line-through text-gray-400' : ''}`}>{taskStatusLabel(m.task_status)}</span>
                                                                                            {m.completed && <CheckCircle2 size={12} className="shrink-0 text-green-500" />}
                                                                                        </button>
                                                                                    </li>
                                                                                ))}
                                                                            </ul>
                                                                        )}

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
                                                    {columnCards.length === 0 && !isAddingTask && (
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
                                                !isReadOnly && (
                                                    <button onClick={() => setAddingTaskToColumn(column.id)} className="w-full flex items-center justify-center gap-1 px-3 py-2 text-xs font-bold text-gray-500 hover:text-gray-800 hover:bg-white/50 rounded-lg transition-all group">
                                                        <Plus size={14} className="group-hover:scale-110 transition-transform" /> <span>Nova Tarefa</span>
                                                    </button>
                                                )
                                            )}
                                        </div>
                                    </div>
                                    )}
                                    </Draggable>
                                );
                            })}
                            {colsProvided.placeholder}
                        </div>
                        )}
                        </Droppable>
                    </DragDropContext>
                </div>
            )}

            {columnActions && (() => {
                const idx = columns.findIndex(c => c.id === columnActions.id);
                return (
                    <ActionSheet
                        title={columnActions.title}
                        subtitle="Coluna do quadro"
                        onClose={() => setColumnActions(null)}
                        items={[
                            { label: 'Renomear', icon: Pencil, onSelect: () => startRenameColumn(columnActions) },
                            { label: 'Mover para a esquerda', icon: ArrowLeft, onSelect: () => moveColumn(columnActions.id, -1), disabled: idx <= 0 },
                            { label: 'Mover para a direita', icon: ArrowRight, onSelect: () => moveColumn(columnActions.id, 1), disabled: idx < 0 || idx >= columns.length - 1 },
                            { label: 'Excluir coluna', icon: Trash2, onSelect: () => handleDeleteColumn(columnActions.id), danger: true },
                        ]}
                    />
                );
            })()}

            <TaskDetailsModal
                isOpen={isModalOpen}
                task={selectedTask}
                onClose={handleCloseModal}
                onUpdate={handleUpdateTask}
                onDelete={handleDeleteTask}
                onSave={() => loadBoardData(false)}
                fixedSectorId={sectorId}
                fixedColumnId={addingTaskToColumn || selectedTask?.column_id}
            />
        </div>
    );
};

export default SectorBoard;
