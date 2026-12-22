import { isStoredDayPast } from '../utils/dateOnly.ts';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { keepOneCardPerSeries } from '../utils/recurrenceView.ts';
import { useRecurrenceFrequencies } from '../hooks/useRecurrenceFrequencies.ts';
import RecurrenceBadge from '../components/ui/RecurrenceBadge.tsx';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { ClipboardList, Loader2, AlertCircle, CheckCircle2, Clock, FolderOpen, PlayCircle, AlertTriangle, Eye, ListTodo, Archive, Users, AlignLeft, MessageSquare, CircleDashed, Lock } from 'lucide-react';
import { useOpenFromHere, useSearchParamsKeepingOrigin } from '../hooks/useBackNavigation.ts';
import PersonalKanbanBoard from '../components/personal/PersonalKanbanBoard.tsx';
import { sessionService } from '../services/sessionService.ts';
import { calendarService } from '../services/calendarService.ts';
import { projectTaskService, ProjectTask } from '../services/projectTaskService';
import { taskRecurrenceService } from '../services/taskRecurrenceService';
import { useAuth } from '../contexts/AuthContext';
import BlockedReasonPrompt from '../components/projects/modals/BlockedReasonPrompt.tsx';
import TaskDetailsModal from '../components/projects/modals/TaskDetailsModal';
import { projectService } from '../services/projectService';
import Notification, { NotificationType } from '../components/ui/Notification';
import { useHiddenProposalIds } from '../hooks/useHiddenProposalIds.ts';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useLiveRefresh } from '../hooks/useLiveRefresh.ts';
import { priorityBadgeClass } from '../utils/priorityColors.ts';
import SectorDot from '../components/ui/SectorDot.tsx';
import { isProjectHidden, isProjectUnavailable, projectNameOf } from '../utils/projectLabel.ts'; // Bloco 37: projeto que não se lê; B2: o nome pela função, sem abrir a página

interface TaskWithProject extends ProjectTask {
  project?: { nome_project: string };
  // Tarefa de setor: project_id NULL, column_id aponta pra uma coluna de
  // office_sectors (project_columns.sector_id preenchido). Mesmo padrão de GlobalCalendar.tsx.
  column?: { sector_id?: string | null; sector?: { name: string; color?: string | null } | null } | null;
  completed?: boolean;
  status?: string;
  followers_ids?: string[];
  // Colaborador de Tarefa — Etapa 4: colaborador (não responsável) aparece aqui com
  // o mesmo peso de uma tarefa própria — is_collaborator_only marca isso para o badge (desde o Item 306, o colaborador
  // da tarefa muda o status como o responsável).
  collaborator_ids?: string[];
  is_collaborator_only?: boolean;
}

const TASK_STATUSES = {
  STANDBY: 'standby',
  TODO: 'todo',
  DOING: 'doing',
  REVIEW: 'review',
  BLOCKED: 'blocked',
  DONE: 'done'
};


const UserKanban: React.FC = () => {
  const { user } = useAuth();
  // O Meu Kanban (pedido do Pedro, 12/11/2026; Bloco 45): a aba "Meu Kanban" — o quadro pessoal, que só a própria pessoa vê. A aba e o
  // cartão aberto ficam no endereço (?aba=meu-kanban&cartao=<id>): o clique no cartão pessoal do Calendário chega assim.
  const [searchParams, setSearchParams] = useSearchParamsKeepingOrigin();
  const aba: 'tarefas' | 'meu-kanban' = searchParams.get('aba') === 'meu-kanban' ? 'meu-kanban' : 'tarefas';
  const trocarAba = (nova: 'tarefas' | 'meu-kanban') => setSearchParams(prev => {
    const next = new URLSearchParams(prev);
    if (nova === 'meu-kanban') next.set('aba', 'meu-kanban'); else next.delete('aba');
    next.delete('cartao');
    return next;
  }, { replace: true });
  // Item 269 (#64): o selo do projeto não leva a uma proposta aberta para quem está abaixo de manager
  const hiddenProposalIds = useHiddenProposalIds();
  // Q-269.1: tarefa sendo arrastada — a coluna Standby só aceita tarefa de projeto
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  // Item 274.27: a biblioteca de arrastar escolhe a coluna pela posição do CARTÃO, não do ponteiro — pegando o cartão
  // pela borda direita e soltando no começo da Standby, o corpo dele ainda está sobre "Concluído" e o destino vira
  // Concluído (a avulsa ia para Concluído). Guardamos onde o ponteiro estava para saber se a intenção era a Standby.
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const track = (e: PointerEvent | MouseEvent) => { lastPointerRef.current = { x: e.clientX, y: e.clientY }; };
    window.addEventListener('pointermove', track, { passive: true });
    window.addEventListener('mousemove', track, { passive: true });
    return () => {
      window.removeEventListener('pointermove', track);
      window.removeEventListener('mousemove', track);
    };
  }, []);
  // A coluna sob o ponteiro (pelo retângulo de cada coluna marcada com data-column-id)
  const columnUnderPointer = (): string | null => {
    const p = lastPointerRef.current;
    if (!p) return null;
    const cols = Array.from(document.querySelectorAll<HTMLElement>('[data-column-id]'));
    const hit = cols.find(el => {
      const r = el.getBoundingClientRect();
      return p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
    });
    return hit?.dataset.columnId || null;
  };
  const openFromHere = useOpenFromHere();
  const [tasks, setTasks] = useState<TaskWithProject[]>([]);
  // Item 275.10: um cartão por série recorrente (a repetição pendente mais antiga, com "+N atrasadas") — recalculado
  // a cada mudança, então ao concluir uma repetição a seguinte aparece na hora
  const seriesView = useMemo(() => keepOneCardPerSeries(tasks), [tasks]);
  const visibleTasks = seriesView.list;
  const recurrenceFreq = useRecurrenceFrequencies(tasks);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTask, setSelectedTask] = useState<TaskWithProject | null>(null);
  // Item 272.7: arrasto para Travado espera o motivo (mesma janela do modal); até confirmar, o card volta sozinho
  const [blockedDrag, setBlockedDrag] = useState<{ taskId: string; title: string; newStatus: string; dbStatus: string; reason: string } | null>(null);
  const [notification, setNotification] = useState<{ type: NotificationType; message: string } | null>(null);
  // Indicador de "tem comentário" — mesmo padrão de GlobalCalendar.tsx (tasksWithComments).
  const [tasksWithComments, setTasksWithComments] = useState<Set<string>>(new Set());

  const [isFirstLoad, setIsFirstLoad] = useState(true);

  // Item 278.1a — atualização automática (ao voltar para a aba ou para a janela e a cada 60 s); espera janela aberta,
  // motivo do Travado pendente e arrasto
  const liveBusyRef = useRef(false);
  liveBusyRef.current = !!selectedTask || !!blockedDrag || !!draggingTaskId;
  useLiveRefresh(['tasks', 'checklists', 'collaborators'], () => loadMyTasks(false), {
    enabled: !!user && !isFirstLoad,
    isBusy: () => liveBusyRef.current,
  });

  useEffect(() => {
    if (user) {
      loadMyTasks();
    }
  }, [user]);

  // Re-estica a janela de tarefas recorrentes (avulsas) que estejam perto de acabar
  // — mesmo padrão do generateLancamentosForMonth do financeiro, com 3 pontos de
  // entrada redundantes (aqui, GlobalCalendar.tsx e TaskCenter.tsx), protegidos
  // contra corrida pelo índice único no banco (idx_unique_task_per_recurrence_date).
  useEffect(() => {
    taskRecurrenceService.retopActiveRecurrences()
      .then((result) => { if (result.success && result.generated) loadMyTasks(false); })
      .catch((err) => console.error('Erro ao re-esticar recorrências de tarefas:', err));
  }, []);

  const loadMyTasks = async (showLoading = true) => {
    if (!user) return;

    if (isFirstLoad && showLoading) {
      setLoading(true);
    }

    setError(null);
    try {
      const result = await projectTaskService.getAllTasksGlobal(user.id);

      if (!result.success || !result.data) {
        throw new Error(result.error || 'Erro ao carregar tarefas');
      }

      const rawTasks = result.data as any[];

      const processedTasks = rawTasks.map(t => ({
        ...t,
        followers_ids: t.followers_ids || (t.followers ? t.followers.map((f: any) => f.user_id) : []),
        collaborator_ids: t.collaborator_ids || (t.collaborators ? t.collaborators.map((c: any) => c.user_id) : [])
      }));

      const officeId = await sessionService.getOfficeId(user.id);

      // --- FILTRO DE VISUALIZAÇÃO ---
      // Mostra se for Assignee, Follower OU Colaborador — mesmo peso visual de uma
      // tarefa própria, sem dividir/diminuir nada, só mais uma entrada na lista.
      // is_collaborator_only marca o card pro badge. Item 306 (Bloco 21, resposta 4): o colaborador da tarefa conta como o
      // responsável — muda o status arrastando, como no banco (antes, Item 270 / Q-270.8, só se estivesse na equipe).
      const myTasks = processedTasks
        .filter(t => {
          const isAssignee = t.assignee_id === user.id;
          const isFollower = t.followers_ids && t.followers_ids.includes(user.id);
          const isCollaborator = t.collaborator_ids && t.collaborator_ids.includes(user.id);
          return isAssignee || isFollower || isCollaborator;
        })
        .map(t => ({
          ...t,
          is_collaborator_only: t.assignee_id !== user.id && !!(t.collaborator_ids && t.collaborator_ids.includes(user.id)),
        }));

      const tasksWithStatus = myTasks.map(task => {
        let status = task.status || task.task_status;

        if (task.completed === true) status = TASK_STATUSES.DONE;

        if (status === 'in_progress') status = TASK_STATUSES.DOING;
        if (status === 'stuck') status = TASK_STATUSES.BLOCKED;
        if (!status) status = TASK_STATUSES.STANDBY;

        return { ...task, status };
      });

      // Indicador de "tem comentário": só entre as tarefas da pessoa (itens virtuais de checklist não têm comentário próprio)
      if (officeId) {
        setTasksWithComments(await calendarService.getTasksWithComments(officeId, myTasks.filter(t => !String(t.id).startsWith('chk_')).map(t => t.id)));
      }

      // --- LÓGICA DE RETENÇÃO (7 DIAS) ---
      // Tarefas concluídas aparecem por 7 dias após completed_at (mantido por trigger no banco —
      // ver Item 1 do changelog). updated_at não é gravado de forma confiável pelo app (não está
      // em allowedKeys do updateTask), por isso não serve para essa janela.
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const filteredTasks = tasksWithStatus.filter(task => {
        if (task.status !== TASK_STATUSES.DONE) return true; // Se não for Done, mostra sempre

        // Se for Done, verifica a data. completed_at é o campo confiável; created_at só como
        // fallback defensivo para dado legado sem completed_at.
        const taskDate = new Date(task.completed_at || task.created_at);
        return taskDate >= sevenDaysAgo;
      });

      // Item 146: só a PRÓXIMA ocorrência ainda não concluída de cada série recorrente fica
      // visível no board — as demais do mesmo grupo ficam ocultas até a vez delas (quando a
      // atual for concluída, a próxima assume o lugar sozinha, recalculado a cada
      // carregamento). Aplicado DEPOIS da retenção de 7 dias acima, sem interagir com ela —
      // o helper só regroupa tarefas pendentes (completed = false); tarefas concluídas
      // (inclusive as recém-concluídas retidas pela regra dos 7 dias) passam intactas.
      // Arrastar a "próxima" ocorrência entre colunas de status continua 100% normal — ela
      // é uma tarefa como outra qualquer no board, só a composição da lista é filtrada; o
      // onDragEnd não recarrega a lista imediatamente (de propósito, evita "pulo" visual),
      // então a ocorrência seguinte da mesma série só aparece no próximo carregamento.
      // Item 274.28: a lista completa fica guardada; a regra das séries é aplicada na hora de mostrar (visibleTasks)
      setTasks(filteredTasks);
    } catch (err: any) {
      console.error('Error loading tasks:', err);
      // Item 284.1: numa recarga de fundo (60 s, voltar para a aba) que falha, as tarefas continuam na tela — antes a
      // página inteira virava "Erro ao carregar tarefas" até a próxima recarga
      if (showLoading) setError('Erro ao carregar tarefas');
    } finally {
      setLoading(false);
      setIsFirstLoad(false);
    }
  };

  const checkAndAdvanceProjectStage = async (taskId: string) => {
    if (!user) return;
    try {
      const task = tasks.find(t => t.id === taskId);
      if (!task || task.is_checklist_item || !task.project_id || !task.column_id) return;

      const tasksRes = await projectTaskService.getTasksByProject(task.project_id);
      if (!tasksRes.success || !tasksRes.data) return;
      const allProjectTasks = tasksRes.data;

      const tasksInColumn = allProjectTasks.filter((t: any) => t.column_id === task.column_id);
      if (tasksInColumn.length === 0) return;

      const allDone = tasksInColumn.every((t: any) => {
        if (t.id === taskId) return true;
        return t.status === 'done' || t.completed === true;
      });

      if (allDone) {
        const colsRes = await projectService.getProjectColumns(task.project_id);
        const columns = colsRes.data;
        if (columns) {
          const currentIndex = columns.findIndex((c: any) => c.id === task.column_id);
          if (currentIndex !== -1 && currentIndex < columns.length - 1) {
            const nextColumn = columns[currentIndex + 1];
            await projectService.updateProject(task.project_id, { current_column_id: nextColumn.id });
          }
        }
      }
    } catch (err) { console.error('Erro ao verificar avanço:', err); }
  };

  const onDragEnd = async (result: DropResult) => {
    const { source, draggableId } = result;
    let destination = result.destination;
    setDraggingTaskId(null);

    // Item 274.27: soltou com o ponteiro sobre a Standby → a intenção é a Standby, mesmo que a biblioteca tenha
    // escolhido outra coluna (o cartão encostado em "Concluído") ou nenhuma (a Standby fica desativada para avulsa).
    // Só no arrasto com mouse/toque (no teclado o ponteiro não diz nada).
    if (result.mode === 'FLUID' && columnUnderPointer() === TASK_STATUSES.STANDBY && destination?.droppableId !== TASK_STATUSES.STANDBY) {
      const pointed = tasks.find(t => t.id === draggableId);
      if (!pointed?.project_id) {
        setNotification({ type: 'warning', message: 'Só tarefa de projeto fica em Standby.' });
        return; // nada é gravado: o cartão volta para onde estava
      }
      destination = { droppableId: TASK_STATUSES.STANDBY, index: 0 };
    }

    if (!destination) return;
    if (destination.droppableId === source.droppableId && destination.index === source.index) return;

    // Item 306 (Bloco 21, resposta 4): o colaborador da tarefa muda o status como o responsável (a Etapa 4 travava o card)
    const draggedTask = tasks.find(t => t.id === draggableId);
    // Q-269.1: só tarefa de projeto fica em Standby — avulsa e de Escritório com responsável voltam para
    // "A Fazer" no banco (gatilho do Item 187)
    if (destination.droppableId === TASK_STATUSES.STANDBY && !draggedTask?.project_id) {
      setNotification({ type: 'warning', message: 'Só tarefa de projeto fica em Standby.' });
      return;
    }

    let newStatus = destination.droppableId;
    let dbStatus = newStatus;

    if (newStatus === TASK_STATUSES.DOING) dbStatus = 'in_progress';

    // Item 272.7: Travado pede o motivo antes de qualquer mudança — sem tocar em `tasks`, o card volta à coluna de origem
    if (dbStatus === TASK_STATUSES.BLOCKED) {
      setBlockedDrag({ taskId: draggableId, title: draggedTask?.content || '', newStatus, dbStatus, reason: (draggedTask as any)?.blocked_reason || '' });
      return;
    }
    await applyStatusChange(draggableId, newStatus, dbStatus);
  };

  // Item 272.7: a troca de status do arrasto (estado local otimista + banco); `extra` leva o motivo do travamento junto
  const applyStatusChange = async (taskId: string, newStatus: string, dbStatus: string, extra: Record<string, unknown> = {}) => {
    // Atualização Otimista
    setTasks(prev => prev.map(t =>
      t.id === taskId ? {
        ...t,
        status: newStatus,
        task_status: dbStatus, // Item 272.6: o modal lê task_status primeiro — sem isto ele abria com o status velho
        completed: newStatus === TASK_STATUSES.DONE,
        ...(extra as Partial<TaskWithProject>),
        updated_at: new Date().toISOString() // Atualiza data localmente para não sumir
      } : t
    ));

    const updates: any = {
      status: dbStatus,
      task_status: dbStatus,
      completed: newStatus === TASK_STATUSES.DONE,
      updated_at: new Date().toISOString(),
      ...extra
    };

    try {
      const result = await projectTaskService.updateTask(taskId, updates);
      // Item 270: o banco recusou (ex.: tarefa de outra pessoa, sem autorização no projeto) → o card volta e avisa
      if (!result.success) {
        setNotification({ type: 'error', message: result.error || 'Não foi possível mudar o status.' });
        loadMyTasks(false);
        return;
      }
      const isChecklist = taskId.startsWith('chk_');
      if (result.success && newStatus === TASK_STATUSES.DONE && !isChecklist) {
        await checkAndAdvanceProjectStage(taskId);
      }
      // Não recarregamos imediatamente para evitar "pulo" visual, o estado local já está atualizado
    } catch (error) {
      console.error("Erro ao mover tarefa:", error);
      loadMyTasks(true); // Recarrega em caso de erro
    }
  };

  const handleTaskClick = async (task: TaskWithProject) => {
    if (task.is_checklist_item && task.parent_task_id) {
      const parentRes = await projectTaskService.getTaskById(task.parent_task_id);
      if (parentRes.success && parentRes.data) setSelectedTask(parentRes.data as any);
    } else {
      setSelectedTask(task);
    }
  };

  // --- FUNÇÃO PARA LIMPAR TAREFAS CONCLUÍDAS VISUALMENTE ---
  const handleClearDoneTasks = () => {
    setTasks(prev => prev.filter(t => t.status !== TASK_STATUSES.DONE));
  };

  // Item 278.2: fundo, texto e borda da prioridade pela função única (utils/priorityColors.ts)
  const getPriorityColor = (priority?: string) => priorityBadgeClass(priority);

  const getPriorityLabel = (priority?: string) => {
    switch (priority) {
      case 'urgent': return 'Urgente';
      case 'high': return 'Alta';
      case 'medium': return 'Média';
      default: return 'Baixa';
    }
  };

  // Item 283.3: o prazo é um DIA — atrasada só a partir do dia seguinte (new Date('AAAA-MM-DD') era a véspera às 21h)
  const isOverdue = (dueDate?: string) => isStoredDayPast(dueDate);

  const handleGoToProject = (e: React.MouseEvent, projectId?: string) => {
    // proposta aberta que o papel não vê: o clique segue para o cartão e abre a tarefa
    if (projectId && hiddenProposalIds.has(projectId)) return;
    e.stopPropagation();
    if (projectId) openFromHere(`/projects/${projectId}`); // Item 304: o voltar do projeto volta para Minhas Tarefas
  };

  // --- FILTRAGEM DE COLUNAS ---
  // Item 90 (08/2026) tirou a coluna Standby desta tela; o Item 187 restringiu o gatilho a tarefa sem projeto,
  // então tarefa de PROJETO com responsável pode estar em Standby — a coluna volta no fim do quadro (Q-269.1).
  const todoTasks = visibleTasks.filter(t => t.status === TASK_STATUSES.TODO);
  const doingTasks = visibleTasks.filter(t => t.status === TASK_STATUSES.DOING || t.status === 'in_progress');
  const reviewTasks = visibleTasks.filter(t => t.status === TASK_STATUSES.REVIEW);
  const stuckTasks = visibleTasks.filter(t => t.status === TASK_STATUSES.BLOCKED || t.status === 'stuck');
  const doneTasks = visibleTasks.filter(t => t.status === TASK_STATUSES.DONE);
  // Q-269.1 (17/10/2026): coluna Standby no fim do quadro — só tarefa de projeto (avulsa e de Escritório com
  // responsável não ficam em Standby: gatilho do Item 187), agrupada por projeto como na Central de Tarefas
  const standbyTasks = visibleTasks
    .filter(t => t.status === TASK_STATUSES.STANDBY && !!t.project_id)
    .sort((a, b) => (a.project?.nome_project || '').localeCompare(b.project?.nome_project || '', 'pt-BR'));
  const standbyCountByProject = standbyTasks.reduce<Record<string, number>>((acc, t) => {
    if (t.project_id) acc[t.project_id] = (acc[t.project_id] || 0) + 1;
    return acc;
  }, {});
  const draggingTask = draggingTaskId ? tasks.find(t => t.id === draggingTaskId) : null;
  const standbyDropDisabled = !!draggingTask && !draggingTask.project_id;

  const renderColumn = (title: string, id: string, columnTasks: TaskWithProject[], colorClass: string, icon: React.ReactNode, groupByProject = false) => (
    <div data-column-id={id} className="flex flex-col min-w-[280px] max-w-[280px] snap-center bg-gray-100/50 rounded-xl border border-gray-200/60 h-full">
      <div className="p-3 border-b border-gray-200/60 flex items-center justify-between bg-white rounded-t-xl sticky top-0 z-10">
        <h2 className="font-bold text-gray-700 flex items-center gap-2 text-xs uppercase tracking-wide">
          <span className={`w-2 h-2 rounded-full ${colorClass}`}></span> {title}
        </h2>

        {/* Lógica Especial para Coluna Concluído */}
        {id === TASK_STATUSES.DONE && columnTasks.length > 0 ? (
          <button
            onClick={handleClearDoneTasks}
            className="text-[10px] flex items-center gap-1 text-gray-400 hover:text-red-500 bg-gray-50 hover:bg-red-50 px-2 py-0.5 rounded transition-colors"
            title="Ocultar tarefas concluídas agora"
          >
            <Archive size={10} /> Arquivar
          </button>
        ) : (
          <span className="bg-gray-100 text-gray-500 text-[10px] font-bold px-2 py-0.5 rounded-full">{columnTasks.length}</span>
        )}
      </div>

      <Droppable droppableId={id} isDropDisabled={id === TASK_STATUSES.STANDBY && standbyDropDisabled}>
        {(provided, snapshot) => (
          <div
            {...provided.droppableProps}
            ref={provided.innerRef}
            className={`flex-1 p-2 overflow-y-auto custom-scrollbar transition-colors ${snapshot.isDraggingOver ? 'bg-gray-200/50' : ''}`}
          >
            {/* Aviso na coluna Concluído */}
            {id === TASK_STATUSES.DONE && columnTasks.length > 0 && (
              <div className="text-center text-[9px] text-gray-400 mb-2 italic">
                Visíveis por 7 dias após conclusão.
              </div>
            )}

            {columnTasks.length > 0 ? (
              columnTasks.map((task, index) => (
                <React.Fragment key={task.id}>
                {/* Q-269.1: cabeçalho do projeto (mesmo estilo dos grupos da Central de Tarefas) */}
                {groupByProject && (index === 0 || columnTasks[index - 1].project_id !== task.project_id) && (
                  <>
                    {index > 0 && <div className="border-t border-dashed border-gray-200 my-2" />}
                    <div className="flex items-center gap-2 mb-1 min-w-0">
                      <FolderOpen size={11} className="text-primary-400 flex-shrink-0" />
                      <span className="text-[10px] font-bold text-primary-400 uppercase tracking-wide truncate">{projectNameOf(task, 'Projeto')}</span>
                      <span className="bg-primary-50 text-primary-500 text-[9px] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0">{standbyCountByProject[task.project_id || ''] || 0}</span>
                    </div>
                  </>
                )}
                <Draggable draggableId={task.id} index={index}>
                  {(provided, snapshot) => (
                    <div
                      ref={provided.innerRef}
                      {...provided.draggableProps}
                      {...provided.dragHandleProps}
                      className={`bg-white rounded-lg p-3 shadow-sm border border-gray-200 hover:shadow-md transition-all cursor-pointer group mb-2 ${snapshot.isDragging ? 'rotate-2 shadow-xl ring-2 ring-primary-500 z-50' : ''} ${task.is_checklist_item ? 'opacity-90 border-dashed bg-gray-50/50' : ''}`}
                      onClick={() => handleTaskClick(task)}
                    >
                      <div className={`flex items-center ${(task.project_id || task.column?.sector) ? 'justify-between mb-2' : 'justify-end'}`}>
                        {/* Tarefa de setor: project_id NULL, column_id aponta pra uma coluna
                            de office_sectors — badge mostra o setor no lugar do projeto.
                            Bloco 37 (V1-12): projeto que não se lê (embed nulo) = "Projeto indisponível" em cinza, sem abrir a página. */}
                        {/* B2 (11/11/2026): o projeto que não se lê, mas cujo nome veio da função do banco (a proposta) — o nome aparece
                            na cor normal e o clique segue para o cartão (abre a tarefa), nunca a página do projeto */}
                        {(task.project_id || task.column?.sector) &&
                        <span
                          onClick={(e) => { if (isProjectUnavailable(task) || isProjectHidden(task)) return; handleGoToProject(e, task.project_id); }}
                          className={`text-[10px] font-medium px-2 py-0.5 rounded bg-gray-50 border border-gray-100 flex items-center gap-1 max-w-[120px] truncate transition-colors z-10 ${isProjectUnavailable(task) ? 'text-gray-400 italic' : isProjectHidden(task) ? 'text-gray-600' : 'text-gray-600 hover:bg-primary-50 hover:text-primary-600 hover:border-primary-200'}`}
                          title={isProjectUnavailable(task) ? 'Você não tem acesso a este projeto' : isProjectHidden(task) ? 'Você não tem acesso à página deste projeto' : 'Ir para o Projeto'}
                        >
                          <FolderOpen size={10} />
                          {/* Item 311: a cor do setor (tarefa de setor) */}
                          {!task.project_id && <SectorDot color={task.column?.sector?.color} />}
                          {task.project_id ? projectNameOf(task) : (task.column?.sector?.name || 'S/ Projeto')}
                        </span>
                        }
                        <div className="flex items-center gap-1.5">
                          {/* Indicadores de Descrição/Comentário — mesmo ícone/cor já usados
                              em GlobalCalendar.tsx (sidebar "A Agendar"), com title adicionado
                              (padrão de tooltip já usado no resto do card). */}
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
                          {/* Colaborador de Tarefa — ícone só, mesmo padrão dos outros
                              indicadores do card (Prazo Final/Tarefa recorrente): size={12},
                              cor neutra, tooltip via title. */}
                          {task.is_collaborator_only && (
                            <span title="Você é colaborador desta tarefa, não o responsável principal" className="flex items-center flex-shrink-0">
                              <Users size={12} className="text-gray-400" />
                            </span>
                          )}
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${getPriorityColor(task.priority)}`}>
                            {getPriorityLabel(task.priority)}
                          </span>
                        </div>
                      </div>

                      <h3 className={`font-semibold text-gray-900 mb-2 line-clamp-2 text-xs leading-snug flex items-start gap-1.5 ${task.is_checklist_item ? 'italic text-gray-700' : ''}`}>
                        {task.is_checklist_item && <ListTodo size={14} className="flex-shrink-0 mt-0.5 text-primary-500" />}
                        {task.content}
                      </h3>
                      {/* Item 274.28: selo da série ("Repete toda semana") no lugar do ícone sozinho do Item 146 */}
                      {task.recurrence_id && (
                        <div className="-mt-1 mb-2"><RecurrenceBadge frequency={recurrenceFreq[task.recurrence_id]} dueDate={task.due_date ?? null} extraOverdue={seriesView.extraOverdue.get(task.id)} done={task.completed === true || task.status === 'done'} /></div>
                      )}

                      {id === TASK_STATUSES.DONE ? (
                        task.completed_at && (
                          <div className="flex items-center gap-1 text-[10px] text-gray-500">
                            <Clock size={10} /> {format(parseISO(task.completed_at), 'dd MMM', { locale: ptBR })}
                          </div>
                        )
                      ) : (
                        task.deadline_date && (
                          <div className={`flex items-center gap-1 text-[10px] ${isOverdue(task.deadline_date) && task.status !== 'done' ? 'text-red-600 font-bold' : 'text-gray-500'}`}>
                            <Clock size={10} /> {format(parseISO(task.deadline_date), 'dd MMM', { locale: ptBR })}
                            {isOverdue(task.deadline_date) && task.status !== 'done' && ' (!)'}
                          </div>
                        )
                      )}
                    </div>
                  )}
                </Draggable>
                </React.Fragment>
              ))
            ) : (
              <div className="text-center py-10 text-gray-300 flex flex-col items-center">
                <div className="opacity-30 mb-1">{icon}</div>
                <span className="text-[10px]">Vazio</span>
              </div>
            )}
            {provided.placeholder}
          </div>
        )}
      </Droppable>
    </div>
  );

  if (loading) return <div className="flex items-center justify-center h-screen bg-gray-50"><Loader2 className="w-8 h-8 animate-spin text-primary-600" /></div>;
  if (error) return <div className="flex items-center justify-center h-screen text-red-600 bg-gray-50"><AlertCircle className="w-6 h-6 mr-2" />{error}</div>;

  return (
    // A altura da área da tela (h-full), não a da janela inteira (h-screen): com h-screen a página passava 80 px da
    // área (a barra do topo) — o pé das colunas ficava fora da tela e abrir um campo lá embaixo rolava a página e
    // escondia o cabeçalho com as abas (achado em 12/11/2026; vinha da versão de 20/10). O Escritório e a Central já
    // descontam a barra.
    <div className="h-full flex flex-col bg-gray-50 pb-0 overflow-hidden">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4 flex-shrink-0">
        <div className="flex flex-wrap items-center gap-3">
          <div className="p-2 bg-primary-50 rounded-lg">
            <ClipboardList className="w-6 h-6 text-primary-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-900">Minhas Tarefas</h1>
            <p className="text-xs text-gray-500">{aba === 'meu-kanban' ? 'Seu quadro pessoal' : 'Fluxo de trabalho completo'}</p>
          </div>
          {/* Tarefas | Meu Kanban (12/11/2026; o Meu Kanban grava no banco — Bloco 45) */}
          <div className="ml-auto flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl bg-gray-100 p-1" role="tablist" aria-label="Minhas Tarefas">
            <button type="button" role="tab" aria-selected={aba === 'tarefas'} onClick={() => trocarAba('tarefas')}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${aba === 'tarefas' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
              Tarefas
            </button>
            <button type="button" role="tab" aria-selected={aba === 'meu-kanban'} onClick={() => trocarAba('meu-kanban')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${aba === 'meu-kanban' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
              <Lock size={12} /> Meu Kanban
            </button>
          </div>
          </div>
        </div>
      </div>

      {aba === 'meu-kanban' && user && (
        <div className="flex-1 min-h-0">
          <PersonalKanbanBoard
            userId={user.id}
            openCardId={searchParams.get('cartao')}
            onOpenCardHandled={() => setSearchParams(prev => { const next = new URLSearchParams(prev); next.delete('cartao'); return next; }, { replace: true })}
          />
        </div>
      )}

      {/* Kanban Board */}
      {/* Item 280 (C-3): no celular as colunas rolam de lado com encaixe (uma coluna por vez) */}
      {aba === 'tarefas' && <div className="flex-1 overflow-x-auto overflow-y-hidden p-3 sm:p-6 snap-x snap-mandatory sm:snap-none">
        <DragDropContext onDragStart={(start) => setDraggingTaskId(start.draggableId)} onDragEnd={onDragEnd}>
          <div className="h-full flex gap-4 w-max mx-auto">
            {renderColumn("A Fazer", TASK_STATUSES.TODO, todoTasks, "bg-gray-500", <ClipboardList size={20} />)}
            {renderColumn("Em Andamento", TASK_STATUSES.DOING, doingTasks, "bg-yellow-400", <PlayCircle size={20} />)}
            {renderColumn("Em Revisão", TASK_STATUSES.REVIEW, reviewTasks, "bg-blue-400", <Eye size={20} />) /* Item 271 rev: cor de status */}
            {renderColumn("Travado", TASK_STATUSES.BLOCKED, stuckTasks, "bg-red-500", <AlertTriangle size={20} />)}
            {renderColumn("Concluído", TASK_STATUSES.DONE, doneTasks, "bg-green-500", <CheckCircle2 size={20} />)}
            {renderColumn("Standby", TASK_STATUSES.STANDBY, standbyTasks, "bg-gray-300", <CircleDashed size={20} />, true)}
          </div>
        </DragDropContext>
      </div>}

      {/* Task Details Modal */}
      {selectedTask && (
        <TaskDetailsModal
          isOpen={!!selectedTask}
          onClose={() => setSelectedTask(null)}
          task={selectedTask}
          onUpdate={async (id, updates) => {
            const anyUpdates = updates as any;
            const result = await projectTaskService.updateTask(id, anyUpdates);
            if (result.success && (anyUpdates.task_status === 'done' || anyUpdates.completed || anyUpdates.status === 'done')) {
              if (!id.startsWith('chk_')) {
                await checkAndAdvanceProjectStage(id);
              }
            }
            loadMyTasks(false);
            return result; // Item 274.4: a janela avisa se o banco recusou
          }}
          onDelete={async (id) => {
            const result = await projectTaskService.deleteTask(id);
            if (result.success) {
              setSelectedTask(null);
              loadMyTasks(false);
            }
            return result; // Item 274.4
          }}
          onSave={() => {
            loadMyTasks(false);
            setSelectedTask(null);
          }}
        />
      )}

      {/* Item 272.7: motivo do travamento ao arrastar para Travado — Cancelar deixa a tarefa onde estava */}
      {blockedDrag && (
        <BlockedReasonPrompt
          taskTitle={blockedDrag.title}
          initialReason={blockedDrag.reason}
          onCancel={() => setBlockedDrag(null)}
          onConfirm={(reason) => { const d = blockedDrag; setBlockedDrag(null); void applyStatusChange(d.taskId, d.newStatus, d.dbStatus, { blocked_reason: reason || null }); }}
        />
      )}

      {notification && <Notification type={notification.type} message={notification.message} onClose={() => setNotification(null)} />}
    </div>
  );
};

export default UserKanban;