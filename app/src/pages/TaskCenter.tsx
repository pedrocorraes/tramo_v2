import React, { useEffect, useState, useRef, useMemo } from 'react';
import { keepOneCardPerSeries } from '../utils/recurrenceView.ts';
import { comparePriorityDesc } from '../utils/priorityOrder.ts';

// Item 295.5: ordem do Backlog — por prioridade ou por prazo final (data mais próxima primeiro; empate e sem prazo pela
// prioridade). O Prazo final é uma data (AAAA-MM-DD): comparar o texto basta.
type BacklogSort = 'priority' | 'deadline';
const BACKLOG_SORT_KEY = '@tramo:taskCenterBacklogSort';
const compareByDeadline = (a: { deadline_date?: string | null; priority?: string | null }, b: { deadline_date?: string | null; priority?: string | null }) => {
    const da = a.deadline_date ? a.deadline_date.slice(0, 10) : null;
    const db = b.deadline_date ? b.deadline_date.slice(0, 10) : null;
    if (da && db && da !== db) return da < db ? -1 : 1;
    if (da && !db) return -1;
    if (!da && db) return 1;
    return comparePriorityDesc(a, b);
};
import { useRecurrenceFrequencies } from '../hooks/useRecurrenceFrequencies.ts';
import RecurrenceBadge from '../components/ui/RecurrenceBadge.tsx';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { sessionService } from '../services/sessionService.ts';
import { taskOverviewService } from '../services/taskOverviewService.ts';
import { teamService, ProfileRecord } from '../services/teamService';
import { projectTaskService } from '../services/projectTaskService';
import { taskRecurrenceService } from '../services/taskRecurrenceService';
import TaskDetailsModal from '../components/projects/modals/TaskDetailsModal';
import {
    RefreshCw, Search, LayoutList, AlertCircle,
    CheckCircle2, Clock, Briefcase,
    PauseCircle, PlayCircle, ChevronDown, ChevronUp, GripVertical,
    Crown, Shield, UserCheck, User, Mail, ArrowUpDown, CircleDashed,
    SortAsc, Check, Archive, Flag, Users, AlignLeft, MessageSquare, CheckSquare, X, Building2
} from 'lucide-react';
import { format, parseISO, isPast, isToday } from 'date-fns';
import { taskTimeBlockService } from '../services/taskTimeBlockService.ts';
import { needsRescheduleCheck, REMOVER_RESPONSAVEL_MSG } from '../utils/taskSchedule.ts';
import TaskTimingBadges from '../components/ui/TaskTimingBadges.tsx';
import { useLiveRefresh } from '../hooks/useLiveRefresh.ts';
import { priorityBadgeClass } from '../utils/priorityColors.ts';
import { useIsMobile } from '../hooks/useIsMobile.ts';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useTeamLoad } from '../hooks/useTeamLoad.ts';
import { LOAD_HOW_TEXT, LOAD_LEVEL_LABELS, LoadTask } from '../utils/teamLoad.ts';
import TeamLoadTasksPanel, { LoadPanelFocus } from '../components/dashboard/TeamLoadTasksPanel.tsx';
import { formatHoursShort } from '../utils/estimateHours.ts';
import { useRoleLabels } from '../contexts/RoleLabelsContext.tsx';
import { roleDescription } from '../utils/roleLabels.ts';
import { systemDialogs } from '../utils/systemDialogs.ts';
import { humanizeDbMessage } from '../utils/dbRoleMessage.ts';
import { useViewMemory } from '../hooks/useViewMemory.ts';
import SectorDot from '../components/ui/SectorDot.tsx';
import { projectNameOf } from '../utils/projectLabel.ts'; // Bloco 37: projeto que não se lê = "Projeto indisponível"

const ROLE_CONFIG: any = {
    owner: { icon: Crown, badgeColor: 'bg-primary-900', borderColor: 'border-primary-900', textColor: 'text-white' },
    admin: { icon: Shield, badgeColor: 'bg-primary-700', borderColor: 'border-primary-700', textColor: 'text-white' },
    manager: { icon: Briefcase, badgeColor: 'bg-primary-500', borderColor: 'border-primary-500', textColor: 'text-white' },
    team: { icon: UserCheck, badgeColor: 'bg-primary-300', borderColor: 'border-primary-300', textColor: 'text-primary-900' },
    member: { icon: User, badgeColor: 'bg-primary-100', borderColor: 'border-primary-200', textColor: 'text-primary-800' }
};

const PRIORITY_OPTIONS = [
    { id: 'all', label: 'Todas' },
    { id: 'urgent', label: 'Urgente' },
    { id: 'high', label: 'Alta' },
    { id: 'medium', label: 'Média' },
    { id: 'low', label: 'Baixa' },
];

const STATUS_OPTIONS = [
    { id: 'all', label: 'Todos' },
    { id: 'standby', label: 'Standby' },
    { id: 'todo', label: 'A Fazer' },
    { id: 'doing', label: 'Fazendo' },
    { id: 'review', label: 'Revisão' },
    { id: 'stuck', label: 'Travado' },
];

// Item 300 (R4-17): "Fazendo" e "Travado" acham os dois nomes de cada status — a janela da tarefa grava in_progress e
// blocked; o filtro comparava só com doing/stuck (CLAUDE.md §7: tratar os sinônimos juntos)
const STATUS_ALIASES: Record<string, string[]> = { doing: ['doing', 'in_progress'], stuck: ['stuck', 'blocked'] };
const statusMatches = (taskStatus: string, filter: string): boolean =>
    filter === 'all' || (STATUS_ALIASES[filter] || [filter]).includes(taskStatus);

type SortMode = 'role' | 'load' | 'alpha' | 'custom';


interface Task {
    id: string;
    content: string;
    description?: string;
    status: string;
    priority: 'low' | 'medium' | 'high' | 'urgent';
    start_date?: string | null; // Bloco 25: o início do agendamento (a tarefa vem com todas as colunas)
    due_date: string | null;
    deadline_date: string | null;
    completed_at?: string | null;
    updated_at?: string;
    created_at?: string;
    assignee_id: string | null;
    project_id: string | null;
    recurrence_id?: string | null; // FK para task_recurrences — mesmo campo de projectTaskService.ts
    project?: { nome_project: string } | null;
    // Tarefa de setor: project_id NULL, column_id aponta pra uma coluna de
    // office_sectors (project_columns.sector_id preenchido). Mesmo padrão de GlobalCalendar.tsx.
    column?: { sector_id?: string | null; sector?: { name: string; color?: string | null } | null } | null;
    assignee?: { full_name: string; work_capacity?: number };
    // Colaborador de Tarefa — Etapa 4: mesmo padrão de getAllTasksGlobal/UserKanban.tsx.
    collaborator_ids?: string[];
    // Item 195 — mesma convenção is_checklist_item/parent_task_id/original_id de
    // GlobalCalendar.tsx/projectTaskService.ts (Item 194), NÃO a convenção
    // is_checklist/real_id do Dashboard.tsx.
    is_checklist_item?: boolean;
    parent_task_id?: string;
    original_id?: string;
    parent_task_title?: string;
}

const CentralTarefas: React.FC = () => {
    const { plural: rolePluralOf } = useRoleLabels(); // Item 291
    const [tasks, setTasks] = useState<Task[]>([]);
    // Item 275.10: um cartão por série recorrente (cards e backlog): a repetição pendente mais antiga, com "+N atrasadas";
    // a lista completa fica guardada, e ao concluir uma repetição a seguinte aparece na hora
    const seriesView = useMemo(() => keepOneCardPerSeries(tasks as any[]), [tasks]);
    const visibleTasks = seriesView.list as Task[];
    const recurrenceFreq = useRecurrenceFrequencies(tasks as any[]);
    const [teamMembers, setTeamMembers] = useState<ProfileRecord[]>([]);
    // Item 299 (D4): pessoas arquivadas (id → nome) — as tarefas abertas delas vão para o Backlog com a etiqueta
    // "responsável arquivado" (antes não apareciam em lugar nenhum: a Central só tem as pessoas ativas)
    const [archivedAssignees, setArchivedAssignees] = useState<Map<string, string>>(new Map());
    // Item 288: a barra de cada pessoa com a mesma conta da carga do Dashboard (utils/teamLoad.ts), nos próximos 7 dias
    // (hoje incluído) — a Central não tem seletor de janela. Usa TODAS as tarefas (cada repetição conta só se cair no
    // período), não só o cartão de cada série.
    const { user: authUser } = useAuth();
    const CENTRAL_LOAD_DAYS = 7;
    const teamLoadState = useTeamLoad({
        tasks: tasks as unknown as LoadTask[],
        people: teamMembers,
        windowDays: CENTRAL_LOAD_DAYS,
        officeId: authUser?.office_id,
        enabled: teamMembers.length > 0,
    });
    // a barra de cada pessoa abre a lista das tarefas que entram na conta (a mesma do Dashboard)
    const [loadPanel, setLoadPanel] = useState<{ id: string; focus: LoadPanelFocus } | null>(null);
    // Indicador de "tem comentário" — mesmo padrão de GlobalCalendar.tsx.
    const [tasksWithComments, setTasksWithComments] = useState<Set<string>>(new Set());
    const [loading, setLoading] = useState(true);

    // Item 304: voltando de um projeto aberto pela janela da tarefa, a Central abre como estava (busca, filtros e quem
    // estava aberto)
    const [searchTerm, setSearchTerm] = useViewMemory('central:busca', '');
    const [priorityFilter, setPriorityFilter] = useViewMemory<string>('central:prioridade', 'all');
    const [statusFilter, setStatusFilter] = useViewMemory<string>('central:status', 'all');
    // Item 295.5: o ⇅ do Backlog alterna entre "por prioridade" (Urgente → Baixa) e "por prazo final" (o mais próximo
    // primeiro; sem Prazo final no fim). A escolha fica no aparelho (preferência de tela).
    const [backlogSort, setBacklogSort] = useState<BacklogSort>(() => {
        try { return localStorage.getItem(BACKLOG_SORT_KEY) === 'deadline' ? 'deadline' : 'priority'; } catch { return 'priority'; }
    });
    const toggleBacklogSort = () => {
        const next: BacklogSort = backlogSort === 'priority' ? 'deadline' : 'priority';
        setBacklogSort(next);
        try { localStorage.setItem(BACKLOG_SORT_KEY, next); } catch { /* sem armazenamento no aparelho: vale só nesta visita */ }
    };

    const [expandedRoles, setExpandedRoles] = useViewMemory<string[]>('central:papeisAbertos', ['owner', 'admin', 'manager', 'team', 'member']);
    const [expandedMembers, setExpandedMembers, membrosLembrados] = useViewMemory<string[]>('central:pessoasAbertas', []);
    const knownMembersRef = useRef<Set<string>>(new Set()); // Item 300: pessoas já vistas (abertas na primeira vez)
    const membrosLembradosRef = useRef(membrosLembrados); // Item 304: voltou como estava — a primeira leitura não reabre
    // Item 189 — expande/colapsa a lista de tarefas em Standby (com projeto)
    // de um colaborador, escondida por padrão de getMemberTasks (Item 187).
    const [expandedStandbyMembers, setExpandedStandbyMembers] = useState<string[]>([]);
    const [selectedTask, setSelectedTask] = useState<any>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    // Item 278.1a — arrasto em andamento (a atualização automática espera)
    const draggingRef = useRef(false);

    const backlogProjectsRef = useRef<HTMLDivElement>(null);
    const backlogAvulsaRef = useRef<HTMLDivElement>(null);
    const backlogEscritorioRef = useRef<HTMLDivElement>(null);

    const [cardMode, setCardMode] = useState<'task' | 'project'>(() => {
        const saved = localStorage.getItem('@tramo:calendarCardMode');
        return saved === 'project' ? 'project' : 'task';
    });

    const [sortMode, setSortMode] = useState<SortMode>('role');
    // Item 283.11: no celular o Backlog fica numa gaveta (ocupava a tela e a área de cada pessoa virava uma tira)
    const [backlogOpen, setBacklogOpen] = useState(false);
    // Item 284.8: no celular não se arrasta tarefa entre pessoas (só no computador)
    const isMobile = useIsMobile();
    const [showSortDropdown, setShowSortDropdown] = useState(false);
    const sortRef = useRef<HTMLDivElement>(null);

    const [customOrder, setCustomOrder] = useState<Record<string, string[]>>({});
    // Item 283.4: grava a ordem só quando ela MUDA — antes cada recarga (ao abrir, a cada minuto e ao voltar o foco)
    // regravava no perfil o mesmo valor que acabara de ler
    const persistedOrderJsonRef = useRef<string | null>(null);

    useEffect(() => {
        const json = JSON.stringify(customOrder);
        if (persistedOrderJsonRef.current === null || json === persistedOrderJsonRef.current) return;
        persistedOrderJsonRef.current = json;
        teamService.saveTaskCenterOrder(customOrder);
    }, [customOrder]);

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (sortRef.current && !sortRef.current.contains(e.target as Node)) setShowSortDropdown(false);
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    useEffect(() => { loadData(); }, []);

    // Re-estica a janela de tarefas recorrentes (avulsas) que estejam perto de acabar
    // — mesmo padrão do generateLancamentosForMonth do financeiro, com 3 pontos de
    // entrada redundantes (aqui, GlobalCalendar.tsx e UserKanban.tsx), protegidos
    // contra corrida pelo índice único no banco (idx_unique_task_per_recurrence_date).
    useEffect(() => {
        taskRecurrenceService.retopActiveRecurrences()
            .then((result) => { if (result.success && result.generated) loadData(false); })
            .catch((err) => console.error('Erro ao re-esticar recorrências de tarefas:', err));
    }, []);

    // Item 278.1a — atualização automática (ao voltar para a aba ou para a janela e a cada 60 s), sem a tela de
    // carregando; espera janela aberta e arrasto
    useLiveRefresh(['tasks', 'checklists', 'collaborators'], () => loadData(false), {
        enabled: !loading,
        isBusy: () => isModalOpen || !!selectedTask || !!loadPanel || draggingRef.current,
    });

    const loadData = async (showLoading = true) => {
        if (showLoading) setLoading(true);
        try {
            const userId = await sessionService.getUserId();
            if (!userId) return;
            const officeId = await sessionService.getOfficeId(userId);

            const teamResult = await teamService.getProfiles();
            if (teamResult.data) {
                setTeamMembers(teamResult.data);
                // Item 300 (R4-18): só a primeira leitura abre todos — a recarga automática (60 s) desfazia o "Recolher
                // tudo"; depois, só quem aparece de novo na equipe entra aberto
                const ids = teamResult.data.map(m => m.id);
                const novos = ids.filter(id => !knownMembersRef.current.has(id));
                ids.forEach(id => knownMembersRef.current.add(id));
                if (membrosLembradosRef.current) membrosLembradosRef.current = false;
                else if (novos.length > 0) setExpandedMembers(prev => [...prev, ...novos.filter(id => !prev.includes(id))]);
            }
            const archivedResult = await teamService.getArchivedProfiles();
            if (archivedResult.success) {
                setArchivedAssignees(new Map((archivedResult.data || []).map(p => [p.id, p.full_name || p.email] as [string, string])));
            }
            const savedOrder = await teamService.getTaskCenterOrder();
            persistedOrderJsonRef.current = JSON.stringify(savedOrder);
            setCustomOrder(savedOrder);

            // Tarefas abertas (e as concluídas há menos de 7 dias, não arquivadas), com projeto, responsável, colaboradores e setor;
            // itens de checklist com responsável; quem tem comentário; e as listas do filtro arquivado / Em Obra (vazias no modo API:
            // o servidor já filtrou)
            const rowsRes = await taskOverviewService.getTaskCenterRows(officeId);
            if (!rowsRes.success || !rowsRes.data) throw new Error(rowsRes.error || 'Erro ao carregar as tarefas');
            const data = rowsRes.data.tasks;
            const checklistData = rowsRes.data.checklists;
            setTasksWithComments(new Set(rowsRes.data.commentTaskIds));

            const archivedIds = new Set(rowsRes.data.archivedProjectIds);
            const emObraProjectIds = new Set(rowsRes.data.emObraProjectIds);
            const geralColumnIds = new Set(rowsRes.data.geralColumnIds);
            const filteredData = (data || [])
                .filter((t: any) =>
                    !archivedIds.has(t.project_id) &&
                    (!emObraProjectIds.has(t.project_id) || geralColumnIds.has(t.column_id))
                )
                // Colaborador de Tarefa — Etapa 4: mesmo padrão de getAllTasksGlobal/UserKanban.tsx.
                .map((t: any) => ({
                    ...t,
                    collaborator_ids: t.collaborators ? t.collaborators.map((c: any) => c.user_id) : []
                }));

            // Item 195 — item de checklist vira tarefa virtual, escondida por completo
            // (não entra no array) se a tarefa-pai estiver concluída, em Standby com
            // projeto (Item 187) ou arquivada/fora do Em Obra (mesmos filtros já
            // calculados acima pras tarefas reais). Decisão do Pedro: sem "grace period"
            // — some imediatamente quando a tarefa-pai conclui, diferente da tarefa real
            // (que tem 7 dias de graça na query principal) — as duas regras são
            // independentes de propósito. Mesma lógica de normalização de status já
            // usada em Dashboard.tsx (getNormalizedStatus) — não existe helper
            // compartilhado entre as duas páginas, duplicada aqui de propósito (mesmo
            // padrão de isAllDayTimestamp/keepOnlyNextRecurrenceOccurrence). Verificado
            // no banco (Pedro, 23/09/2026): 0 tarefas sem status, 0 com status/task_status
            // vazio, 0 com as duas colunas divergentes — sem caso de borda a tratar.
            const getNormalizedStatus = (task: any) => {
                if (task.completed || task.task_status === 'done') return 'done';
                if (task.task_status) return task.task_status;
                if (task.status) return task.status;
                return 'standby';
            };
            const profileByUserId = new Map((teamResult.data || []).map((m: any) => [m.id, m]));
            const virtualChecklistTasks = (checklistData || [])
                .filter((chk: any) => {
                    const pt = chk.parent_task;
                    if (!pt) return false;
                    if (officeId && pt.office_id !== officeId) return false;
                    if (archivedIds.has(pt.project_id)) return false;
                    if (emObraProjectIds.has(pt.project_id) && !geralColumnIds.has(pt.column_id)) return false;
                    const parentStatus = getNormalizedStatus(pt);
                    if (parentStatus === 'done') return false;
                    if (pt.project_id && parentStatus === 'standby') return false;
                    return true;
                })
                .map((chk: any) => {
                    const pt = chk.parent_task;
                    const parentStatus = getNormalizedStatus(pt);
                    return {
                        id: `chk_${chk.id}`,
                        original_id: chk.id,
                        parent_task_id: chk.task_id,
                        parent_task_title: pt.content,
                        is_checklist_item: true,
                        content: chk.content,
                        completed: chk.completed,
                        status: parentStatus,
                        task_status: parentStatus,
                        priority: pt.priority || 'medium',
                        deadline_date: pt.deadline_date,
                        due_date: pt.due_date,
                        project_id: pt.project_id,
                        project: pt.project,
                        assignee_id: chk.assignee_id,
                        created_by: chk.created_by ?? null, // Item 306: quem criou o item (apagar: a gestão ou o autor)
                        assignee: profileByUserId.get(chk.assignee_id),
                        recurrence_id: pt.recurrence_id ?? null, // Item 274.28: o item segue a série da tarefa
                        estimated_hours: 0,
                        programmed_hours: 0,
                        collaborator_ids: [] as string[],
                    };
                });

            if (filteredData) {
                // Item 271.2 (#59): fim do último bloco adicional, para o selo "A reagendar" olhar o agendamento inteiro
                // Item 271 rev2: só as tarefas com o agendamento principal no passado e não concluídas
                // Item 291.4: também as em revisão sem o agendamento principal (a mesma leitura do Dashboard, Item 290)
                const lastBlockEnds = await taskTimeBlockService.getLastBlockEnds(
                    filteredData.filter((t: any) => needsRescheduleCheck(t, !!t.completed || t.status === 'done')).map((t: any) => t.id),
                );
                const withBlocks = filteredData.map((t: any) => ({ ...t, last_block_end: lastBlockEnds.get(t.id) ?? null }));
                setTasks([...withBlocks, ...virtualChecklistTasks] as any); // Item 274.28: a regra das séries vai em visibleTasks
            }
        } catch (error) { console.error('Erro:', error); } finally { setLoading(false); }
    };

    // Item 300 (R4-18): arquivar (tirar da Central) pede confirmação com o número certo e confere a gravação — antes
    // arquivava no clique, sem conferir, e o botão da pessoa contava também as concluídas em que ela era só colaboradora
    // (que ele não arquiva: o arquivo é da tarefa, e ela continua no cartão do responsável)
    const archiveDone = async (ids: string[]) => {
        const archivedAt = new Date().toISOString();
        const results = await Promise.all(ids.map(id => projectTaskService.updateTask(id, { archived_at: archivedAt })));
        const falharam = results.filter(r => !r.success).length;
        if (falharam > 0) {
            const motivo = '(sem permissão ou sem conexão)';
            await systemDialogs.alert(
                falharam === ids.length
                    ? `Nada foi arquivado ${motivo}.`
                    : `${falharam === 1 ? '1 tarefa não pôde ser arquivada' : `${falharam} tarefas não puderam ser arquivadas`} ${motivo}; as outras saíram da Central.`,
                { title: 'Arquivar concluídas' }
            );
        }
        loadData(false);
    };
    const doneOf = (pred: (t: Task) => boolean) => tasks.filter(t => t.status === 'done' && !t.is_checklist_item && pred(t)).map(t => t.id);
    const tarefasTxt = (n: number) => (n === 1 ? '1 tarefa concluída' : `${n} tarefas concluídas`);
    const arquivarTxt = (n: number) => (n === 1 ? 'Arquivar a tarefa concluída' : `Arquivar as ${n} tarefas concluídas`);
    const saiTxt = (n: number) => (n === 1 ? 'Ela sai' : 'Elas saem');
    const continuaTxt = (n: number) => (n === 1 ? 'continua concluída' : 'continuam concluídas');

    // Arquiva (oculta) todas as tarefas concluídas
    const handleClearAllDone = async () => {
        const doneIds = doneOf(() => true);
        if (doneIds.length === 0) return;
        const ok = await systemDialogs.confirm(
            `${arquivarTxt(doneIds.length)} da Central de Tarefas? ${saiTxt(doneIds.length)} daqui e ${continuaTxt(doneIds.length)} no projeto e no histórico.`,
            { title: 'Arquivar concluídas', confirmLabel: 'Arquivar' }
        );
        if (!ok) return;
        setTasks(prev => prev.filter(t => !doneIds.includes(t.id)));
        await archiveDone(doneIds);
    };

    // Arquiva (oculta) tarefas concluídas de um membro específico — as de que ele é o responsável
    const memberDoneIds = (memberId: string) => doneOf(t => t.assignee_id === memberId);
    const handleClearMemberDone = async (member: ProfileRecord) => {
        const doneIds = memberDoneIds(member.id);
        if (doneIds.length === 0) return;
        const nome = member.full_name || member.email;
        const ok = await systemDialogs.confirm(
            `${arquivarTxt(doneIds.length)} de ${nome} (como responsável)? ${saiTxt(doneIds.length)} da Central e ${continuaTxt(doneIds.length)} no projeto e no histórico.`,
            { title: 'Arquivar concluídas', confirmLabel: 'Arquivar' }
        );
        if (!ok) return;
        setTasks(prev => prev.filter(t => !doneIds.includes(t.id)));
        await archiveDone(doneIds);
    };

    const onDragEnd = async (result: DropResult) => {
        const { destination, source, draggableId } = result;
        if (!destination) return;
        // Item 299 (D4): arrastar dentro da mesma lista não troca o responsável — no Backlog, a tarefa de quem foi
        // arquivado perderia o responsável sem ninguém pedir (as listas seguem a ordem de prioridade/prazo)
        if (destination.droppableId === source.droppableId) return;
        const newAssigneeId = destination.droppableId === 'unassigned' ? null : destination.droppableId;
        // Trava "não agendar sem responsável" (Bloco 25; decisões do Pedro de 08/11/2026, inclusive a A.3): arrastar para o
        // Backlog uma tarefa agendada — com início e fim ou com agendamento a mais desta rodada — pergunta e desagenda junto,
        // em três passos (projectTaskService.removeAssigneeAndUnschedule). Cancelar não muda nada (o cartão volta).
        const arrastada = tasks.find(t => t.id === draggableId);
        if (!newAssigneeId && arrastada && !arrastada.is_checklist_item) {
            let agendada = !!(arrastada.start_date || arrastada.due_date);
            if (!agendada) {
                const impacto = await projectTaskService.getUnscheduleImpact(draggableId);
                if (!impacto.success) {
                    await systemDialogs.alert('Não foi possível conferir os agendamentos da tarefa. Nada foi alterado; tente de novo.');
                    return;
                }
                agendada = impacto.scheduled;
            }
            if (agendada) {
                const ok = await systemDialogs.confirm(REMOVER_RESPONSAVEL_MSG, { title: 'Tirar o responsável', confirmLabel: 'Tirar e desagendar' });
                if (!ok) return;
                setTasks(tasks.map(t => t.id === draggableId ? { ...t, assignee_id: null, start_date: null, due_date: null } : t));
                const res = await projectTaskService.removeAssigneeAndUnschedule(draggableId);
                if (!res.success) {
                    loadData();
                    await systemDialogs.alert(humanizeDbMessage(res.error) || 'Não foi possível tirar o responsável.');
                }
                return;
            }
        }
        const updatedTasks = tasks.map(t => t.id === draggableId ? { ...t, assignee_id: newAssigneeId } : t);
        setTasks(updatedTasks);
        const resultUpdate = await projectTaskService.updateTask(draggableId, { assignee_id: newAssigneeId });
        if (!resultUpdate.success) { console.error("Erro ao reatribuir:", resultUpdate.error); loadData(); }
    };

    const handleUpdateTaskFromModal = async (taskId: string, updates: any) => {
        setTasks(prev => prev.map(t => t.id === taskId ? { ...t, ...updates } : t));
        const result = await projectTaskService.updateTask(taskId, updates);
        loadData(false); // recusa → o recarregamento desfaz a mudança otimista
        return result; // Item 274.4: a janela avisa se o banco recusou
    };

    // Item 195 — mesmo padrão de GlobalCalendar.tsx (handleSelectEvent)/Dashboard.tsx
    // (openTaskFromPriorities): item de checklist não tem modal próprio, sempre abre
    // a tarefa-pai. As restrições do Item 111 (isChecklistItemOwnerOnly) se aplicam
    // sozinhas dentro do TaskDetailsModal, a partir do id real da tarefa-pai.
    const openTaskDetails = async (task: any) => {
        if (task.is_checklist_item && task.parent_task_id) {
            const parentRes = await projectTaskService.getTaskById(task.parent_task_id);
            if (parentRes.success && parentRes.data) { setSelectedTask(parentRes.data as any); setIsModalOpen(true); }
            return;
        }
        setSelectedTask(task);
        setIsModalOpen(true);
    };

    const toggleRole = (role: string) => {
        setExpandedRoles(prev => prev.includes(role) ? prev.filter(r => r !== role) : [...prev, role]);
    };
    const toggleMember = (id: string) => {
        setExpandedMembers(prev => prev.includes(id) ? prev.filter(m => m !== id) : [...prev, id]);
    };
    const toggleStandbyMember = (id: string) => {
        setExpandedStandbyMembers(prev => prev.includes(id) ? prev.filter(m => m !== id) : [...prev, id]);
    };

    const getMemberTasks = (memberId: string) => {
        // Colaborador de Tarefa — Etapa 4: aparece na lista do colaborador também, mesmo
        // peso de uma tarefa própria (sem dividir/diminuir nada, só mais uma entrada).
        return visibleTasks
            .filter(t => t.assignee_id === memberId || (t.collaborator_ids && t.collaborator_ids.includes(memberId)))
            // Tarefa com projeto em Standby com responsável (Item 187) tem home própria
            // no board do projeto — não deveria poluir o card do responsável aqui.
            .filter(t => !(t.project_id && t.status === 'standby'))
            .sort(comparePriorityDesc);
    };

    // Item 189 — espelho de getMemberTasks, só as tarefas em Standby que a
    // função acima esconde. Sempre tem project_id preenchido (única forma de
    // uma tarefa chegar em Standby com responsável, desde o Item 187).
    const getMemberStandbyTasks = (memberId: string) => {
        return visibleTasks
            .filter(t => t.assignee_id === memberId || (t.collaborator_ids && t.collaborator_ids.includes(memberId)))
            .filter(t => t.project_id && t.status === 'standby')
            .sort(comparePriorityDesc);
    };
    const getMembersByRole = (role: string) => teamMembers.filter(m => m.role === role);

    const getSortedMembers = (roleKey: string) => {
        const members = getMembersByRole(roleKey);
        if (sortMode === 'alpha') return [...members].sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''));
        // Item 300 (R4-18): "Carga" pelas horas da barra (a mesma conta da carga, Item 288) — antes pelo número de cartões;
        // enquanto a carga é calculada, pelo número de cartões
        if (sortMode === 'load') {
            const hours = (id: string) => teamLoadState.byPerson?.get(id)?.hours ?? null;
            return [...members].sort((a, b) => {
                const ha = hours(a.id); const hb = hours(b.id);
                if (ha != null && hb != null && ha !== hb) return hb - ha;
                return getMemberTasks(b.id).length - getMemberTasks(a.id).length;
            });
        }
        if (sortMode === 'custom' && customOrder[roleKey]) {
            const order = customOrder[roleKey];
            return [...members].sort((a, b) => {
                const ai = order.indexOf(a.id);
                const bi = order.indexOf(b.id);
                if (ai === -1) return 1;
                if (bi === -1) return -1;
                return ai - bi;
            });
        }
        return members;
    };

    // Item 299 (D4): nome do responsável arquivado de uma tarefa aberta (itens de checklist ficam na tarefa deles)
    const archivedAssigneeName = (t: Task): string | undefined =>
        !t.is_checklist_item && t.assignee_id && t.status !== 'done' ? archivedAssignees.get(t.assignee_id) : undefined;

    const getFilteredBacklog = () => {
        let list = visibleTasks.filter(t => {
            const isUnassigned = !t.assignee_id || !!archivedAssigneeName(t);
            const matchesSearch = t.content.toLowerCase().includes(searchTerm.toLowerCase()) ||
                (t.project?.nome_project ?? '').toLowerCase().includes(searchTerm.toLowerCase());
            const matchesPriority = priorityFilter === 'all' || t.priority === priorityFilter;
            const taskStatus = t.status || 'standby';
            const matchesStatus = statusMatches(taskStatus, statusFilter);
            // Item 300 (R4-18): o Backlog é o que falta atribuir — concluídas não entram
            return isUnassigned && taskStatus !== 'done' && matchesSearch && matchesPriority && matchesStatus;
        });
        list = list.sort(backlogSort === 'deadline' ? compareByDeadline : comparePriorityDesc);
        return list;
    };

    // Item 301 (parte 3): três grupos — Projetos; Avulsas (sem projeto e sem setor); Escritório (tarefa de setor: a coluna é
    // de um setor). Antes as tarefas do Escritório entravam em "Avulsas".
    const isSectorTask = (t: Task) => !t.project_id && !!t.column?.sector_id;
    const getBacklogWithProject = () => getFilteredBacklog().filter(t => t.project_id);
    const getBacklogAvulsa = () => getFilteredBacklog().filter(t => !t.project_id && !isSectorTask(t));
    const getBacklogEscritorio = () => getFilteredBacklog().filter(isSectorTask);

    const hasDoneTasks = tasks.some(t => t.status === 'done');

    // Item 278.2: fundo, texto e borda da prioridade pela função única (utils/priorityColors.ts)
    const getPriorityColor = (p: string) => priorityBadgeClass(p);

    const getStatusBadge = (s: string) => {
        switch (s) {
            case 'done': return <CheckCircle2 size={14} className="text-green-500" />;
            case 'doing':
            case 'in_progress': return <PlayCircle size={14} className="text-yellow-500" />;
            case 'review': return <AlertCircle size={14} className="text-blue-500" />; // Item 271 rev: cor de status
            case 'stuck':
            case 'blocked': return <PauseCircle size={14} className="text-red-500" />;
            case 'standby': return <CircleDashed size={14} className="text-gray-300" />;
            default: return <CheckCircle2 size={14} className="text-gray-400" />;
        }
    };

    const getStatusBorderColor = (s: string) => {
        switch (s) {
            case 'done': return '#00c875';
            case 'doing':
            case 'in_progress': return '#fdab3d';
            case 'review': return '#0073ea';
            case 'stuck':
            case 'blocked': return '#e2445c';
            case 'todo': return '#94a3b8';
            default: return '#e2e8f0';
        }
    };

    const handleModalSave = () => { setIsModalOpen(false); loadData(false); };

    const SORT_OPTIONS: { id: SortMode; label: string }[] = [
        { id: 'role', label: 'Cargo' },
        { id: 'load', label: 'Carga' },
        { id: 'alpha', label: 'Alfabética' },
    ];

    if (loading) return <div className="flex items-center justify-center h-screen bg-gray-50"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div></div>;

    return (
        <div className="flex h-full md:h-[calc(100vh-5rem)] bg-gray-50 overflow-hidden">
            <DragDropContext onDragStart={() => { draggingRef.current = true; }} onDragEnd={(r) => { draggingRef.current = false; return onDragEnd(r); }}>

                {/* SIDEBAR BACKLOG — no celular, gaveta pela esquerda aberta pelo botão "Backlog" (com fundo escuro) */}
                {backlogOpen && <div className="md:hidden fixed inset-0 z-40 bg-black/40" onClick={() => setBacklogOpen(false)} aria-hidden="true" />}
                <div className={`${backlogOpen ? 'fixed inset-y-0 left-0 z-50 w-[85vw] max-w-xs flex' : 'hidden'} md:static md:z-20 md:w-80 md:max-w-none md:flex bg-white border-r border-gray-200 flex-col h-full shadow-xl flex-shrink-0`}>
                    <div className="p-4 border-b border-gray-100 bg-gray-50 flex flex-col gap-4">
                        <div className="flex items-center justify-between">
                            <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wide flex items-center gap-2">
                                <LayoutList size={16} className="text-gray-400" /> Backlog
                                <button type="button" onClick={() => setBacklogOpen(false)} className="md:hidden ml-1 p-1 rounded text-gray-400 hover:text-gray-700" aria-label="Fechar o Backlog">
                                    <X size={16} />
                                </button>
                            </h2>
                            <div className="flex items-center gap-1.5">
                                <span className="bg-gray-200 text-gray-600 text-[10px] font-bold px-2 py-0.5 rounded-full">{getFilteredBacklog().length}</span>
                                {getBacklogWithProject().length > 0 && (
                                    <button onClick={() => backlogProjectsRef.current?.scrollIntoView({ behavior: 'instant', block: 'start' })}
                                        className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 hover:bg-gray-200 transition-colors">Proj</button>
                                )}
                                {getBacklogAvulsa().length > 0 && (
                                    <button onClick={() => backlogAvulsaRef.current?.scrollIntoView({ behavior: 'instant', block: 'start' })}
                                        className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 hover:bg-gray-200 transition-colors">Avul</button>
                                )}
                                {getBacklogEscritorio().length > 0 && (
                                    <button onClick={() => backlogEscritorioRef.current?.scrollIntoView({ behavior: 'instant', block: 'start' })}
                                        title="Ir para as tarefas do Escritório"
                                        className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 hover:bg-gray-200 transition-colors">Escr</button>
                                )}
                            </div>
                        </div>

                        <div className="flex items-center bg-gray-100 rounded-lg p-0.5 text-xs font-bold">
                            <button type="button" onClick={() => { setCardMode('task'); localStorage.setItem('@tramo:calendarCardMode', 'task'); }}
                                className={`flex-1 py-1.5 rounded-md transition-all ${cardMode === 'task' ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}>Tarefa</button>
                            <button type="button" onClick={() => { setCardMode('project'); localStorage.setItem('@tramo:calendarCardMode', 'project'); }}
                                className={`flex-1 py-1.5 rounded-md transition-all ${cardMode === 'project' ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}>Projeto</button>
                        </div>

                        <div className="flex gap-2">
                            <div className="relative flex-1">
                                <Search className="absolute left-2.5 top-1/2 transform -translate-y-1/2 text-gray-400" size={14} />
                                <input type="text" placeholder="Buscar tarefa ou projeto..." value={searchTerm}
                                    onChange={e => setSearchTerm(e.target.value)}
                                    className="w-full pl-8 pr-3 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-primary-500 outline-none" />
                            </div>
                            <button type="button" onClick={toggleBacklogSort}
                                title={backlogSort === 'priority' ? 'Ordenado por prioridade — clique para ordenar por prazo final' : 'Ordenado por prazo final — clique para ordenar por prioridade'}
                                aria-label={backlogSort === 'priority' ? 'Ordem do Backlog: por prioridade. Trocar para por prazo final' : 'Ordem do Backlog: por prazo final. Trocar para por prioridade'}
                                className={`flex shrink-0 items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap transition-colors ${backlogSort === 'deadline' ? 'bg-primary-50 border-primary-200 text-primary-600' : 'bg-white border-gray-200 text-gray-500 hover:text-gray-700'}`}>
                                {backlogSort === 'deadline' ? <Flag size={14} /> : <ArrowUpDown size={14} />}
                                <span>{backlogSort === 'deadline' ? 'Prazo final' : 'Prioridade'}</span>
                            </button>
                        </div>

                        <div>
                            <h3 className="text-[10px] font-bold text-gray-400 uppercase mb-1.5 ml-1">Prioridade</h3>
                            <div className="flex gap-1 overflow-x-auto pb-1 scrollbar-hide">
                                {PRIORITY_OPTIONS.map(opt => (
                                    <button key={opt.id} onClick={() => setPriorityFilter(opt.id)}
                                        className={`px-2 py-1 text-[10px] font-medium rounded border whitespace-nowrap transition-colors ${priorityFilter === opt.id ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}>
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div>
                            <h3 className="text-[10px] font-bold text-gray-400 uppercase mb-1.5 ml-1">Status</h3>
                            <div className="flex gap-1 overflow-x-auto pb-1 scrollbar-hide">
                                {STATUS_OPTIONS.map(opt => (
                                    <button key={opt.id} onClick={() => setStatusFilter(opt.id)}
                                        className={`px-2 py-1 text-[10px] font-medium rounded border whitespace-nowrap transition-colors ${statusFilter === opt.id ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}>
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    <Droppable droppableId="unassigned">
                        {(provided, snapshot) => (
                            <div {...provided.droppableProps} ref={provided.innerRef}
                                className={`flex-1 overflow-y-auto p-4 space-y-3 transition-colors ${snapshot.isDraggingOver ? 'bg-gray-100' : ''}`}>

                                {getBacklogWithProject().length > 0 && (
                                    <>
                                        <div ref={backlogProjectsRef} className="flex items-center gap-2 mb-1">
                                            <Briefcase size={11} className="text-gray-400" />
                                            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">De Projetos</span>
                                            <span className="bg-gray-100 text-gray-500 text-[9px] font-bold px-1.5 py-0.5 rounded-full">{getBacklogWithProject().length}</span>
                                        </div>
                                        {getBacklogWithProject().map((task, index) => (
                                            <Draggable key={task.id} draggableId={task.id} index={index} isDragDisabled={isMobile}>
                                                {(provided, snapshot) => (
                                                    <div ref={provided.innerRef} {...provided.draggableProps} {...provided.dragHandleProps}
                                                        onClick={() => openTaskDetails(task)}
                                                        className={`bg-white p-3 rounded-lg border border-gray-200 shadow-sm hover:shadow-md cursor-pointer group transition-all relative ${snapshot.isDragging ? 'rotate-2 shadow-xl ring-2 ring-primary-500 z-50' : ''}`}>
                                                        <div className="flex justify-between items-start mb-2">
                                                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase ${getPriorityColor(task.priority)}`}>
                                                                {PRIORITY_OPTIONS.find(p => p.id === task.priority)?.label || task.priority}
                                                            </span>
                                                            <div className="flex items-center gap-1.5">
                                                                {/* Indicadores de Descrição/Comentário — mesmo padrão de
                                                                    GlobalCalendar.tsx / seção "Visão da Equipe" abaixo. */}
                                                                {task.description && (
                                                                    <span title="Tem descrição" className="flex items-center flex-shrink-0">
                                                                        <AlignLeft size={10} className="text-amber-400" />
                                                                    </span>
                                                                )}
                                                                {tasksWithComments.has(task.id) && (
                                                                    <span title="Tem comentário" className="flex items-center flex-shrink-0">
                                                                        <MessageSquare size={10} className="text-primary-400" />
                                                                    </span>
                                                                )}
                                                                {/* Item 146: indicador de tarefa recorrente — mesmo ícone do botão
                                                                    "Repetir" em TaskDetailsModal.tsx, pra consistência visual. */}
                                                                {task.recurrence_id && <RecurrenceBadge frequency={recurrenceFreq[task.recurrence_id]} dueDate={task.due_date ?? null} extraOverdue={seriesView.extraOverdue.get(task.id)} done={task.status === 'done'} />}
                                                                {task.deadline_date && (
                                                                    <span title={`Prazo Final: ${format(parseISO(task.deadline_date), 'dd/MM/yyyy')}`}>
                                                                        <Flag size={10} className="text-gray-400" />
                                                                    </span>
                                                                )}
                                                                {task.status === 'done' ? (
                                                                    task.completed_at && (
                                                                        <span className="text-[10px] flex items-center gap-1 font-medium text-gray-400">
                                                                            <Clock size={10} /> {format(parseISO(task.completed_at), 'dd/MM')}
                                                                        </span>
                                                                    )
                                                                ) : (
                                                                    task.deadline_date && (
                                                                        <span className={`text-[10px] flex items-center gap-1 font-medium ${isPast(parseISO(task.deadline_date)) && !isToday(parseISO(task.deadline_date)) ? 'text-red-600' : 'text-gray-400'}`}>
                                                                            <Clock size={10} /> {format(parseISO(task.deadline_date), 'dd/MM')}
                                                                        </span>
                                                                    )
                                                                )}
                                                            </div>
                                                        </div>
                                                        {/* Item 291.4: "Atrasado" só pelo Prazo final; o agendamento terminado é "A reagendar" — com o motivo, como nas Prioridades do Dashboard (Item 293) */}
                                                        <TaskTimingBadges task={task} isDone={task.status === 'done'} showReason className="flex flex-wrap justify-end gap-x-2 gap-y-0.5 mb-1 text-right" />
                                                        {/* Item 299 (D4) */}
                                                        {archivedAssigneeName(task) && (
                                                            <p className="mb-1 inline-block max-w-full truncate rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700" title="A pessoa foi arquivada — arraste a tarefa para quem vai assumir">
                                                                responsável arquivado: {archivedAssigneeName(task)}
                                                            </p>
                                                        )}
                                                        {cardMode === 'project' ? (
                                                            <>
                                                                <p className="text-sm font-semibold text-gray-800 truncate mb-1 flex items-center gap-1">
                                                                    <Briefcase size={11} className="text-primary-500 flex-shrink-0" />{projectNameOf(task)}
                                                                </p>
                                                                <p className="text-xs font-medium text-gray-500 line-clamp-2 mb-2">{task.content}</p>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <p className="text-sm font-semibold text-gray-800 leading-tight mb-2 group-hover:text-primary-600 transition-colors line-clamp-2">{task.content}</p>
                                                                <div className="flex items-center gap-1.5 text-[10px] text-gray-500 truncate">
                                                                    <Briefcase size={10} className="flex-shrink-0" />
                                                                    <span className="truncate">{projectNameOf(task)}</span>
                                                                </div>
                                                            </>
                                                        )}
                                                        <div className="absolute right-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity text-gray-300">
                                                            <GripVertical size={16} />
                                                        </div>
                                                    </div>
                                                )}
                                            </Draggable>
                                        ))}
                                    </>
                                )}

                                {/* Item 301 (parte 3): Avulsas e Escritório, cada uma no seu grupo (o mesmo cartão) */}
                                {[
                                    { key: 'avulsa', label: 'Avulsas', tasks: getBacklogAvulsa(), ref: backlogAvulsaRef, offset: getBacklogWithProject().length },
                                    { key: 'escritorio', label: 'Escritório', tasks: getBacklogEscritorio(), ref: backlogEscritorioRef, offset: getBacklogWithProject().length + getBacklogAvulsa().length },
                                ].map((group) => (
                                <React.Fragment key={group.key}>
                                {group.tasks.length > 0 && (
                                    <>
                                        {group.offset > 0 && <div className="border-t border-dashed border-gray-200 my-2" />}
                                        <div ref={group.ref} className="flex items-center gap-2 mb-1">
                                            {/* Item 301 (ajuste 0, pedido do Pedro): os três títulos no mesmo cinza neutro de "De Projetos" */}
                                            {group.key === 'escritorio' ? <Building2 size={11} className="text-gray-400" /> : <User size={11} className="text-gray-400" />}
                                            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">{group.label}</span>
                                            <span className="bg-gray-100 text-gray-500 text-[9px] font-bold px-1.5 py-0.5 rounded-full">{group.tasks.length}</span>
                                        </div>
                                        {group.tasks.map((task, index) => (
                                            <Draggable key={task.id} draggableId={task.id} index={group.offset + index} isDragDisabled={isMobile}>
                                                {(provided, snapshot) => (
                                                    <div ref={provided.innerRef} {...provided.draggableProps} {...provided.dragHandleProps}
                                                        onClick={() => openTaskDetails(task)}
                                                        className={`bg-white p-3 rounded-lg border border-primary-100 shadow-sm hover:shadow-md cursor-pointer group transition-all relative ${snapshot.isDragging ? 'rotate-2 shadow-xl ring-2 ring-primary-300 z-50' : ''}`}>
                                                        <div className="flex justify-between items-start mb-2">
                                                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase ${getPriorityColor(task.priority)}`}>
                                                                {PRIORITY_OPTIONS.find(p => p.id === task.priority)?.label || task.priority}
                                                            </span>
                                                            <div className="flex items-center gap-1.5">
                                                                {/* Indicadores de Descrição/Comentário — mesmo padrão de
                                                                    GlobalCalendar.tsx / seção "Visão da Equipe" abaixo. */}
                                                                {task.description && (
                                                                    <span title="Tem descrição" className="flex items-center flex-shrink-0">
                                                                        <AlignLeft size={10} className="text-amber-400" />
                                                                    </span>
                                                                )}
                                                                {tasksWithComments.has(task.id) && (
                                                                    <span title="Tem comentário" className="flex items-center flex-shrink-0">
                                                                        <MessageSquare size={10} className="text-primary-400" />
                                                                    </span>
                                                                )}
                                                                {/* Item 146: indicador de tarefa recorrente — mesmo ícone do botão
                                                                    "Repetir" em TaskDetailsModal.tsx, pra consistência visual. */}
                                                                {task.recurrence_id && <RecurrenceBadge frequency={recurrenceFreq[task.recurrence_id]} dueDate={task.due_date ?? null} extraOverdue={seriesView.extraOverdue.get(task.id)} done={task.status === 'done'} />}
                                                                {task.deadline_date && (
                                                                    <span title={`Prazo Final: ${format(parseISO(task.deadline_date), 'dd/MM/yyyy')}`}>
                                                                        <Flag size={10} className="text-gray-400" />
                                                                    </span>
                                                                )}
                                                                {task.status === 'done' ? (
                                                                    task.completed_at && (
                                                                        <span className="text-[10px] flex items-center gap-1 font-medium text-gray-400">
                                                                            <Clock size={10} /> {format(parseISO(task.completed_at), 'dd/MM')}
                                                                        </span>
                                                                    )
                                                                ) : (
                                                                    task.deadline_date && (
                                                                        <span className={`text-[10px] flex items-center gap-1 font-medium ${isPast(parseISO(task.deadline_date)) && !isToday(parseISO(task.deadline_date)) ? 'text-red-600' : 'text-gray-400'}`}>
                                                                            <Clock size={10} /> {format(parseISO(task.deadline_date), 'dd/MM')}
                                                                        </span>
                                                                    )
                                                                )}
                                                            </div>
                                                        </div>
                                                        {/* Item 291.4: "Atrasado" só pelo Prazo final; o agendamento terminado é "A reagendar" — com o motivo, como nas Prioridades do Dashboard (Item 293) */}
                                                        <TaskTimingBadges task={task} isDone={task.status === 'done'} showReason className="flex flex-wrap justify-end gap-x-2 gap-y-0.5 mb-1 text-right" />
                                                        {/* Item 299 (D4) */}
                                                        {archivedAssigneeName(task) && (
                                                            <p className="mb-1 inline-block max-w-full truncate rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700" title="A pessoa foi arquivada — arraste a tarefa para quem vai assumir">
                                                                responsável arquivado: {archivedAssigneeName(task)}
                                                            </p>
                                                        )}
                                                        <p className="text-sm font-semibold text-gray-800 leading-tight mb-2 group-hover:text-primary-600 transition-colors line-clamp-2">{task.content}</p>
                                                        <div className="flex items-center gap-1.5 text-[10px] text-primary-400 italic truncate">
                                                            <User size={10} className="flex-shrink-0" />
                                                            {/* Tarefa de setor: column_id aponta pra uma coluna de office_sectors
                                                                (project_id NULL) — mostra o setor no lugar de "Tarefa Avulsa" genérico. */}
                                                            {/* Item 311: a cor do setor ao lado do nome */}
                                                            <SectorDot color={task.column?.sector?.color} />
                                                            <span>{task.column?.sector?.name || 'Tarefa Avulsa'}</span>
                                                        </div>
                                                        <div className="absolute right-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity text-gray-300">
                                                            <GripVertical size={16} />
                                                        </div>
                                                    </div>
                                                )}
                                            </Draggable>
                                        ))}
                                    </>
                                )}
                                </React.Fragment>
                                ))}

                                {provided.placeholder}

                                {getFilteredBacklog().length === 0 && (
                                    <div className="text-center py-10 text-gray-400 text-sm border-2 border-dashed border-gray-100 rounded-lg">
                                        Nenhuma tarefa encontrada.
                                    </div>
                                )}
                            </div>
                        )}
                    </Droppable>
                </div>

                {/* ÁREA PRINCIPAL */}
                <div className="flex-1 min-w-0 overflow-y-auto p-3 md:p-6 bg-gray-50 h-full">
                    <div className="w-full space-y-4 md:space-y-6">
                        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                            <div>
                                <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><LayoutList className="text-primary-600" /> Distribuição de Tarefas</h1>
                                <p className="text-gray-500 mt-1">
                                    <span className="hidden md:inline">Gerencie a carga de trabalho arrastando tarefas.</span>
                                    {/* Item 284.8: no celular não se arrasta — uma pessoa por vez, deslizando para o lado */}
                                    <span className="md:hidden">A carga de cada pessoa — deslize para o lado para ver a próxima.</span>
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2 items-center">
                                <button type="button" onClick={() => setBacklogOpen(true)}
                                    className="md:hidden flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-semibold text-gray-700">
                                    <LayoutList size={14} /> Backlog ({getFilteredBacklog().length})
                                </button>
                                {hasDoneTasks && (
                                    <button onClick={() => { void handleClearAllDone(); }}
                                        className="flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-medium text-gray-500 hover:border-red-300 hover:text-red-500 transition-colors shadow-sm">
                                        <Archive size={14} /> Arquivar concluídas
                                    </button>
                                )}
                                <button onClick={() => setExpandedMembers(teamMembers.map(m => m.id))}
                                    className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-medium text-gray-600 hover:border-primary-300 hover:text-primary-600 transition-colors shadow-sm">
                                    Expandir tudo
                                </button>
                                <button onClick={() => setExpandedMembers([])}
                                    className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-medium text-gray-600 hover:border-primary-300 hover:text-primary-600 transition-colors shadow-sm">
                                    Recolher tudo
                                </button>
                                <div className="relative" ref={sortRef}>
                                    <button onClick={() => setShowSortDropdown(!showSortDropdown)}
                                        className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:border-primary-300 hover:text-primary-600 transition-colors shadow-sm">
                                        <SortAsc size={16} />
                                        {SORT_OPTIONS.find(o => o.id === sortMode)?.label}
                                        <ChevronDown size={14} />
                                    </button>
                                    {showSortDropdown && (
                                        <div className="absolute right-0 top-full mt-1 bg-white border border-gray-200 rounded-xl shadow-xl z-50 overflow-hidden w-44">
                                            {SORT_OPTIONS.map(opt => (
                                                <button key={opt.id} onClick={() => { setSortMode(opt.id); setShowSortDropdown(false); }}
                                                    className={`w-full text-left px-4 py-2.5 text-sm flex items-center justify-between transition-colors ${sortMode === opt.id ? 'bg-primary-50 text-primary-700 font-medium' : 'text-gray-700 hover:bg-gray-50'}`}>
                                                    {opt.label}
                                                    {sortMode === opt.id && <Check size={14} className="text-primary-600" />}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                {/* Item 300 (R4-18): o ícone era um funil, mas o botão só recarrega */}
                                <button onClick={() => loadData()} className="p-2 hover:bg-gray-200 rounded-lg text-gray-500" title="Atualizar" aria-label="Atualizar"><RefreshCw size={20} /></button>
                            </div>
                        </div>

                        {Object.keys(ROLE_CONFIG).map((roleKey) => {
                            const config = ROLE_CONFIG[roleKey];
                            const roleMembers = getMembersByRole(roleKey);
                            const sortedMembers = getSortedMembers(roleKey);
                            const isRoleExpanded = expandedRoles.includes(roleKey);
                            const Icon = config.icon;
                            if (roleMembers.length === 0) return null;

                            return (
                                <div key={roleKey} className={`bg-white rounded-xl shadow-sm border-2 overflow-hidden ${config.borderColor} transition-all`}>
                                    <div onClick={() => toggleRole(roleKey)} className="px-4 py-3 md:px-6 md:py-4 flex items-center justify-between cursor-pointer hover:bg-gray-50 transition-colors">
                                        <div className="flex items-center gap-4">
                                            <div className={`${config.badgeColor} ${config.textColor} p-3 rounded-lg`}><Icon size={24} /></div>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <h3 className="text-xl font-bold text-gray-900">{rolePluralOf(roleKey)}</h3>
                                                    <span className={`${config.badgeColor} ${config.textColor} text-xs font-bold px-2 py-1 rounded-full`}>{roleMembers.length}</span>
                                                </div>
                                                <p className="text-sm text-gray-600 mt-1">{roleDescription(roleKey)}</p>
                                            </div>
                                        </div>
                                        <div className="text-gray-400">
                                            {isRoleExpanded ? <ChevronUp size={24} /> : <ChevronDown size={24} />}
                                        </div>
                                    </div>

                                    {isRoleExpanded && (
                                        <div className="p-3 pt-0 md:p-6 md:pt-0">
                                            {/* Item 284.8: no celular as pessoas ficam lado a lado, uma por vez, com encaixe (como Minhas Tarefas) —
                                                a página não rola de lado; no computador, uma embaixo da outra, como sempre */}
                                            <div className="flex items-start gap-3 overflow-x-auto snap-x snap-mandatory -mx-3 px-3 pb-1 mt-3 md:grid md:grid-cols-1 md:gap-4 md:overflow-visible md:snap-none md:mx-0 md:px-0 md:pb-0 md:mt-4">
                                                {sortedMembers.map(member => {
                                                    const memberTasks = getMemberTasks(member.id);
                                                    const memberStandbyTasks = getMemberStandbyTasks(member.id);
                                                    const isMemberStandbyExpanded = expandedStandbyMembers.includes(member.id);
                                                    const memberTasksWithProject = memberTasks.filter(t => t.project_id);
                                                    const memberTasksAvulsa = memberTasks.filter(t => !t.project_id);
                                                    // Item 195 — item de checklist não pode ser arrastado pra reatribuir
                                                    // (responsável é sempre da tarefa-pai, Item 110/111) — renderizado fora
                                                    // do Draggable, como card extra no fim de cada grid, pra não afetar o
                                                    // índice dos cards Draggable normais (mesmo espírito do "+N em Standby").
                                                    const memberTasksWithProjectReal = memberTasksWithProject.filter(t => !t.is_checklist_item);
                                                    const memberTasksWithProjectChecklist = memberTasksWithProject.filter(t => t.is_checklist_item);
                                                    const memberTasksAvulsaReal = memberTasksAvulsa.filter(t => !t.is_checklist_item);
                                                    const memberTasksAvulsaChecklist = memberTasksAvulsa.filter(t => t.is_checklist_item);
                                                    const isMemberExpanded = expandedMembers.includes(member.id);
                                                    const memberDoneCount = memberDoneIds(member.id).length; // Item 300: o que o botão arquiva

                                                    const stuckCount = memberTasks.filter(t => t.status === 'stuck' || t.status === 'blocked').length;
                                                    const reviewCount = memberTasks.filter(t => t.status === 'review').length;
                                                    const doingCount = memberTasks.filter(t => t.status === 'doing' || t.status === 'in_progress').length;

                                                    // Item 288: a mesma conta da carga do Dashboard (antes: o "Tempo programado" de todas as
                                                    // tarefas do cartão — inclusive concluídas, Standby avulso, vencidas e de meses depois —
                                                    // contra a capacidade semanal da 1ª tarefa da lista, que podia ser de outra pessoa)
                                                    const memberLoad = teamLoadState.byPerson?.get(member.id) ?? null;
                                                    const hoursUsed = memberLoad?.hours ?? 0;
                                                    const capacity = memberLoad?.capacityHours ?? 0;
                                                    const pct = memberLoad?.percent != null ? Math.min(memberLoad.percent, 100) : 0;
                                                    const barColor = memberLoad?.level === 'cheio' ? 'bg-red-400' : memberLoad?.level === 'moderado' ? 'bg-yellow-400' : 'bg-green-400';
                                                    const loadTitle = memberLoad
                                                        ? [
                                                            `Ocupação nos próximos ${CENTRAL_LOAD_DAYS} dias (hoje incluído): ${formatHoursShort(hoursUsed)} de ${formatHoursShort(capacity)}${memberLoad.percent != null ? ` — ${LOAD_LEVEL_LABELS[memberLoad.level ?? 'tranquilo']} (${memberLoad.percent}%)` : ''}.`,
                                                            memberLoad.collabHours > 0 ? `Inclui ${formatHoursShort(memberLoad.collabHours)} como colaborador.` : '',
                                                            memberLoad.capacityDefault ? 'Jornada não configurada: a conta usa 40 h por semana.' : '', // Item 300 (R4-26)
                                                            memberLoad.rescheduleTasks > 0 ? `A reagendar (o agendamento já terminou; fora da %): ${memberLoad.rescheduleTasks} ${memberLoad.rescheduleTasks === 1 ? 'tarefa' : 'tarefas'}.` : '',
                                                            memberLoad.checklistItems > 0 ? `${memberLoad.checklistItems} ${memberLoad.checklistItems === 1 ? 'item' : 'itens'} de checklist (não contam horas).` : '',
                                                            LOAD_HOW_TEXT,
                                                        ].filter(Boolean).join('\n')
                                                        : teamLoadState.error ? 'Não foi possível calcular a carga.' : 'Calculando a carga…';

                                                    return (
                                                        <Droppable key={member.id} droppableId={member.id}>
                                                            {(provided, snapshot) => (
                                                                <div ref={provided.innerRef} {...provided.droppableProps}
                                                                    className={`w-[88%] shrink-0 snap-center md:w-auto md:shrink bg-white rounded-xl border transition-all duration-300 ${snapshot.isDraggingOver ? 'border-primary-400 ring-2 ring-primary-100 shadow-lg' : 'border-gray-200 shadow-sm hover:shadow-md'}`}>

                                                                    <div onClick={() => toggleMember(member.id)} className="p-4 md:p-5 flex items-center justify-between gap-3 md:gap-6 cursor-pointer hover:bg-gray-50 transition-colors rounded-t-xl">
                                                                        <div className="flex items-center gap-4 flex-1 min-w-0">
                                                                            <div className={`w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold shadow-sm ${config.badgeColor} ${config.textColor}`}>
                                                                                {member.full_name?.substring(0, 2).toUpperCase()}
                                                                            </div>
                                                                            <div className="flex-1 min-w-0">
                                                                                <h4 className="font-bold text-gray-900 truncate text-base">{member.full_name}</h4>
                                                                                <p className="text-sm text-gray-500 truncate flex items-center gap-1 mb-1.5">
                                                                                    <Mail size={12} /> {member.email}
                                                                                </p>
                                                                                <div className="flex items-center gap-2 min-w-0">
                                                                                    <button
                                                                                        type="button"
                                                                                        disabled={!memberLoad}
                                                                                        onClick={(e) => { e.stopPropagation(); setLoadPanel({ id: member.id, focus: 'active' }); }}
                                                                                        title={memberLoad ? `${loadTitle}\nClique para ver as tarefas.` : loadTitle}
                                                                                        className="flex flex-1 items-center gap-2 min-w-0 max-w-[180px] rounded py-1 -my-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 disabled:cursor-default"
                                                                                    >
                                                                                        <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden max-w-[120px]">
                                                                                            <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
                                                                                        </div>
                                                                                        <span className="text-[9px] text-gray-400 font-medium whitespace-nowrap underline decoration-dotted underline-offset-2">
                                                                                            {memberLoad ? `${formatHoursShort(hoursUsed)}/${formatHoursShort(capacity)}` : '—'}
                                                                                        </span>
                                                                                    </button>
                                                                                    {memberLoad && memberLoad.rescheduleTasks > 0 && (
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={(e) => { e.stopPropagation(); setLoadPanel({ id: member.id, focus: 'reschedule' }); }}
                                                                                            title="A reagendar (fora da %): o último agendamento terminou antes de hoje. Clique para ver."
                                                                                            className="shrink-0 rounded py-1 -my-1 text-[9px] font-medium text-amber-700 whitespace-nowrap underline decoration-dotted underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300"
                                                                                        >
                                                                                            {memberLoad.rescheduleTasks} a reagendar
                                                                                        </button>
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                        </div>
                                                                        <div className="flex items-center gap-3">
                                                                            <div className="flex items-center gap-1.5 hidden sm:flex">
                                                                                {stuckCount > 0 && (
                                                                                    <div className="flex items-center gap-1 bg-red-50 text-red-600 px-2 py-0.5 rounded-full">
                                                                                        <PauseCircle size={11} /><span className="text-[10px] font-bold">{stuckCount}</span>
                                                                                    </div>
                                                                                )}
                                                                                {reviewCount > 0 && (
                                                                                    <div className="flex items-center gap-1 bg-primary-50 text-primary-600 px-2 py-0.5 rounded-full">
                                                                                        <AlertCircle size={11} /><span className="text-[10px] font-bold">{reviewCount}</span>
                                                                                    </div>
                                                                                )}
                                                                                {doingCount > 0 && (
                                                                                    <div className="flex items-center gap-1 bg-yellow-50 text-yellow-600 px-2 py-0.5 rounded-full">
                                                                                        <PlayCircle size={11} /><span className="text-[10px] font-bold">{doingCount}</span>
                                                                                    </div>
                                                                                )}
                                                                                {memberDoneCount > 0 && (
                                                                                    <button
                                                                                        onClick={(e) => { e.stopPropagation(); void handleClearMemberDone(member); }}
                                                                                        className="flex items-center gap-1 bg-green-50 text-green-600 px-2 py-0.5 rounded-full hover:bg-green-100 transition-colors"
                                                                                        title={`Arquivar ${tarefasTxt(memberDoneCount)} (como responsável)`}
                                                                                    >
                                                                                        <Archive size={11} /><span className="text-[10px] font-bold">{memberDoneCount}</span>
                                                                                    </button>
                                                                                )}
                                                                            </div>
                                                                            <div className="px-4 border-l border-gray-200 text-right hidden sm:block">
                                                                                <span className={`block text-xl font-bold ${memberTasks.length > 5 ? 'text-red-600' : 'text-gray-900'}`}>{memberTasks.length}</span>
                                                                                <span className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">Tarefas</span>
                                                                            </div>
                                                                            <div className="pl-4 border-l border-gray-200 text-gray-400">
                                                                                {isMemberExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                                                                            </div>
                                                                        </div>
                                                                    </div>

                                                                    {isMemberExpanded && (
                                                                        <div className="border-t border-gray-100 bg-gray-50/30 p-4 rounded-b-xl min-h-[100px]">
                                                                            {memberTasks.length > 0 ? (
                                                                                <>
                                                                                    {memberTasksWithProject.length > 0 && (
                                                                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                                                                            {memberTasksWithProjectReal.map((task, index) => (
                                                                                                <Draggable key={task.id} draggableId={task.id} index={index} isDragDisabled={isMobile}>
                                                                                                    {(provided, snapshot) => (
                                                                                                        <div ref={provided.innerRef} {...provided.draggableProps} {...provided.dragHandleProps}
                                                                                                            onClick={(e) => { e.stopPropagation(); openTaskDetails(task); }}
                                                                                                            className={`bg-white p-3 rounded-lg border border-gray-200 shadow-sm hover:border-primary-300 group transition-all ${snapshot.isDragging ? 'opacity-50' : ''} ${task.status === 'done' ? 'opacity-70' : ''}`}
                                                                                                            style={{ borderLeft: `4px solid ${getStatusBorderColor(task.status)}` }}>
                                                                                                            <div className="flex justify-between items-start mb-2">
                                                                                                                <div className="flex items-center gap-1">
                                                                                                                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase ${getPriorityColor(task.priority)}`}>
                                                                                                                        {PRIORITY_OPTIONS.find(p => p.id === task.priority)?.label || task.priority}
                                                                                                                    </span>
                                                                                                                    {/* Indicadores de Descrição/Comentário — mesmo ícone/cor de
                                                                                                                        GlobalCalendar.tsx (sidebar "A Agendar"), title adicionado. */}
                                                                                                                    {task.description && (
                                                                                                                        <span title="Tem descrição" className="flex items-center flex-shrink-0">
                                                                                                                            <AlignLeft size={10} className="text-amber-400" />
                                                                                                                        </span>
                                                                                                                    )}
                                                                                                                    {tasksWithComments.has(task.id) && (
                                                                                                                        <span title="Tem comentário" className="flex items-center flex-shrink-0">
                                                                                                                            <MessageSquare size={10} className="text-primary-400" />
                                                                                                                        </span>
                                                                                                                    )}
                                                                                                                    {/* Colaborador de Tarefa — Etapa 4: relativo a ESTE membro
                                                                                                                        (a mesma tarefa pode ser própria de outro e colaborativa
                                                                                                                        aqui — por isso o cálculo usa member.id, não o usuário logado) */}
                                                                                                                    {task.assignee_id !== member.id && task.collaborator_ids?.includes(member.id) && (
                                                                                                                        <span title="Este membro é colaborador, não o responsável principal" className="flex items-center flex-shrink-0">
                                                                                                                            <Users size={10} className="text-gray-400" />
                                                                                                                        </span>
                                                                                                                    )}
                                                                                                                </div>
                                                                                                                <div className="flex items-center gap-1.5">
                                                                                                                    {/* Item 146: indicador de tarefa recorrente */}
                                                                                                                    {task.recurrence_id && <RecurrenceBadge frequency={recurrenceFreq[task.recurrence_id]} dueDate={task.due_date ?? null} extraOverdue={seriesView.extraOverdue.get(task.id)} done={task.status === 'done'} />}
                                                                                                                    {task.deadline_date && (
                                                                                                                        <span title={`Prazo Final: ${format(parseISO(task.deadline_date), 'dd/MM/yyyy')}`}>
                                                                                                                            <Flag size={10} className="text-gray-400" />
                                                                                                                        </span>
                                                                                                                    )}
                                                                                                                    {task.status === 'done' ? (
                                                                                                                        task.completed_at && (
                                                                                                                            <span className="text-[10px] flex items-center gap-1 font-medium text-gray-400">
                                                                                                                                <Clock size={10} /> {format(parseISO(task.completed_at), 'dd/MM')}
                                                                                                                            </span>
                                                                                                                        )
                                                                                                                    ) : (
                                                                                                                        task.deadline_date && (
                                                                                                                            <span className={`text-[10px] flex items-center gap-1 font-medium ${isPast(parseISO(task.deadline_date)) && !isToday(parseISO(task.deadline_date)) ? 'text-red-600' : 'text-gray-400'}`}>
                                                                                                                                <Clock size={10} /> {format(parseISO(task.deadline_date), 'dd/MM')}
                                                                                                                            </span>
                                                                                                                        )
                                                                                                                    )}
                                                                                                                </div>
                                                                                                            </div>
                                                                                                            {/* Item 291.4: "Atrasado" só pelo Prazo final; o agendamento terminado é "A reagendar" — com o motivo, como nas Prioridades do Dashboard (Item 293) */}
                                                                                                            <TaskTimingBadges task={task} isDone={task.status === 'done'} showReason className="flex flex-wrap justify-end gap-x-2 gap-y-0.5 mb-1 text-right" />
                                                                                                            <p className={`text-sm font-medium line-clamp-2 mb-2 ${task.status === 'done' ? 'text-gray-400 line-through' : 'text-gray-800'}`}>{task.content}</p>
                                                                                                            <div className="flex items-center gap-1.5">
                                                                                                                {getStatusBadge(task.status)}
                                                                                                                <p className="text-[10px] text-gray-400 truncate flex-1">{projectNameOf(task)}</p>
                                                                                                            </div>
                                                                                                        </div>
                                                                                                    )}
                                                                                                </Draggable>
                                                                                            ))}
                                                                                            {memberTasksWithProjectChecklist.map((task) => (
                                                                                                <div
                                                                                                    key={task.id}
                                                                                                    onClick={(e) => { e.stopPropagation(); openTaskDetails(task); }}
                                                                                                    className="bg-white p-3 rounded-lg border border-primary-200 shadow-sm hover:border-primary-400 group transition-all cursor-pointer"
                                                                                                    style={{ borderLeft: `4px solid ${getStatusBorderColor(task.status)}` }}
                                                                                                >
                                                                                                    <div className="flex justify-between items-start mb-2">
                                                                                                        <div className="flex items-center gap-1">
                                                                                                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase ${getPriorityColor(task.priority)}`}>
                                                                                                                {PRIORITY_OPTIONS.find(p => p.id === task.priority)?.label || task.priority}
                                                                                                            </span>
                                                                                                            <span title="Item de Checklist" className="flex items-center flex-shrink-0 text-primary-500">
                                                                                                                <CheckSquare size={11} />
                                                                                                            </span>
                                                                                                        </div>
                                                                                                        {task.deadline_date && (
                                                                                                            <span title={`Prazo Final: ${format(parseISO(task.deadline_date), 'dd/MM/yyyy')}`}>
                                                                                                                <Flag size={10} className="text-gray-400" />
                                                                                                            </span>
                                                                                                        )}
                                                                                                    </div>
                                                                                                    <p className="text-sm font-medium line-clamp-2 mb-1 text-gray-800">{task.content}</p>
                                                                                                    {task.parent_task_title && (
                                                                                                        <p className="text-[10px] text-primary-500 italic truncate mb-2">Item de: {task.parent_task_title}</p>
                                                                                                    )}
                                                                                                    <div className="flex items-center gap-1.5">
                                                                                                        {getStatusBadge(task.status)}
                                                                                                        <p className="text-[10px] text-gray-400 truncate flex-1">{projectNameOf(task)}</p>
                                                                                                    </div>
                                                                                                </div>
                                                                                            ))}
                                                                                        </div>
                                                                                    )}
                                                                                    {memberTasksWithProject.length > 0 && memberTasksAvulsa.length > 0 && (
                                                                                        <div className="border-t border-dashed border-gray-200 my-3" />
                                                                                    )}
                                                                                    {memberTasksAvulsa.length > 0 && (
                                                                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                                                                            {memberTasksAvulsaReal.map((task, index) => (
                                                                                                <Draggable key={task.id} draggableId={task.id} index={memberTasksWithProjectReal.length + index} isDragDisabled={isMobile}>
                                                                                                    {(provided, snapshot) => (
                                                                                                        <div ref={provided.innerRef} {...provided.draggableProps} {...provided.dragHandleProps}
                                                                                                            onClick={(e) => { e.stopPropagation(); openTaskDetails(task); }}
                                                                                                            className={`bg-white p-3 rounded-lg border border-primary-100 shadow-sm hover:border-primary-300 group transition-all ${snapshot.isDragging ? 'opacity-50' : ''} ${task.status === 'done' ? 'opacity-70' : ''}`}
                                                                                                            style={{ borderLeft: `4px solid ${getStatusBorderColor(task.status)}` }}>
                                                                                                            <div className="flex justify-between items-start mb-2">
                                                                                                                <div className="flex items-center gap-1">
                                                                                                                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase ${getPriorityColor(task.priority)}`}>
                                                                                                                        {PRIORITY_OPTIONS.find(p => p.id === task.priority)?.label || task.priority}
                                                                                                                    </span>
                                                                                                                    {/* Indicadores de Descrição/Comentário — mesmo ícone/cor de
                                                                                                                        GlobalCalendar.tsx (sidebar "A Agendar"), title adicionado. */}
                                                                                                                    {task.description && (
                                                                                                                        <span title="Tem descrição" className="flex items-center flex-shrink-0">
                                                                                                                            <AlignLeft size={10} className="text-amber-400" />
                                                                                                                        </span>
                                                                                                                    )}
                                                                                                                    {tasksWithComments.has(task.id) && (
                                                                                                                        <span title="Tem comentário" className="flex items-center flex-shrink-0">
                                                                                                                            <MessageSquare size={10} className="text-primary-400" />
                                                                                                                        </span>
                                                                                                                    )}
                                                                                                                    {/* Colaborador de Tarefa — Etapa 4: relativo a ESTE membro */}
                                                                                                                    {task.assignee_id !== member.id && task.collaborator_ids?.includes(member.id) && (
                                                                                                                        <span title="Este membro é colaborador, não o responsável principal" className="flex items-center flex-shrink-0">
                                                                                                                            <Users size={10} className="text-gray-400" />
                                                                                                                        </span>
                                                                                                                    )}
                                                                                                                </div>
                                                                                                                <div className="flex items-center gap-1.5">
                                                                                                                    {/* Item 146: indicador de tarefa recorrente */}
                                                                                                                    {task.recurrence_id && <RecurrenceBadge frequency={recurrenceFreq[task.recurrence_id]} dueDate={task.due_date ?? null} extraOverdue={seriesView.extraOverdue.get(task.id)} done={task.status === 'done'} />}
                                                                                                                    {task.deadline_date && (
                                                                                                                        <span title={`Prazo Final: ${format(parseISO(task.deadline_date), 'dd/MM/yyyy')}`}>
                                                                                                                            <Flag size={10} className="text-gray-400" />
                                                                                                                        </span>
                                                                                                                    )}
                                                                                                                    {task.status === 'done' ? (
                                                                                                                        task.completed_at && (
                                                                                                                            <span className="text-[10px] flex items-center gap-1 font-medium text-gray-400">
                                                                                                                                <Clock size={10} /> {format(parseISO(task.completed_at), 'dd/MM')}
                                                                                                                            </span>
                                                                                                                        )
                                                                                                                    ) : (
                                                                                                                        task.deadline_date && (
                                                                                                                            <span className={`text-[10px] flex items-center gap-1 font-medium ${isPast(parseISO(task.deadline_date)) && !isToday(parseISO(task.deadline_date)) ? 'text-red-600' : 'text-gray-400'}`}>
                                                                                                                                <Clock size={10} /> {format(parseISO(task.deadline_date), 'dd/MM')}
                                                                                                                            </span>
                                                                                                                        )
                                                                                                                    )}
                                                                                                                </div>
                                                                                                            </div>
                                                                                                            {/* Item 291.4: "Atrasado" só pelo Prazo final; o agendamento terminado é "A reagendar" — com o motivo, como nas Prioridades do Dashboard (Item 293) */}
                                                                                                            <TaskTimingBadges task={task} isDone={task.status === 'done'} showReason className="flex flex-wrap justify-end gap-x-2 gap-y-0.5 mb-1 text-right" />
                                                                                                            <p className={`text-sm font-medium line-clamp-2 mb-2 ${task.status === 'done' ? 'text-gray-400 line-through' : 'text-gray-800'}`}>{task.content}</p>
                                                                                                            <div className="flex items-center gap-1.5">
                                                                                                                {getStatusBadge(task.status)}
                                                                                                                {/* Tarefa de setor: mesma troca do card de backlog acima. */}
                                                                                                                {/* Item 311: a cor do setor ao lado do nome */}
                                                                                                                <SectorDot color={task.column?.sector?.color} />
                                                                                                                <p className="text-[10px] text-primary-400 italic truncate flex-1">{task.column?.sector?.name || 'Tarefa Avulsa'}</p>
                                                                                                            </div>
                                                                                                        </div>
                                                                                                    )}
                                                                                                </Draggable>
                                                                                            ))}
                                                                                            {memberTasksAvulsaChecklist.map((task) => (
                                                                                                <div
                                                                                                    key={task.id}
                                                                                                    onClick={(e) => { e.stopPropagation(); openTaskDetails(task); }}
                                                                                                    className="bg-white p-3 rounded-lg border border-primary-200 shadow-sm hover:border-primary-400 group transition-all cursor-pointer"
                                                                                                    style={{ borderLeft: `4px solid ${getStatusBorderColor(task.status)}` }}
                                                                                                >
                                                                                                    <div className="flex justify-between items-start mb-2">
                                                                                                        <div className="flex items-center gap-1">
                                                                                                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase ${getPriorityColor(task.priority)}`}>
                                                                                                                {PRIORITY_OPTIONS.find(p => p.id === task.priority)?.label || task.priority}
                                                                                                            </span>
                                                                                                            <span title="Item de Checklist" className="flex items-center flex-shrink-0 text-primary-500">
                                                                                                                <CheckSquare size={11} />
                                                                                                            </span>
                                                                                                        </div>
                                                                                                        {task.deadline_date && (
                                                                                                            <span title={`Prazo Final: ${format(parseISO(task.deadline_date), 'dd/MM/yyyy')}`}>
                                                                                                                <Flag size={10} className="text-gray-400" />
                                                                                                            </span>
                                                                                                        )}
                                                                                                    </div>
                                                                                                    <p className="text-sm font-medium line-clamp-2 mb-1 text-gray-800">{task.content}</p>
                                                                                                    {task.parent_task_title && (
                                                                                                        <p className="text-[10px] text-primary-500 italic truncate mb-2">Item de: {task.parent_task_title}</p>
                                                                                                    )}
                                                                                                    <div className="flex items-center gap-1.5">
                                                                                                        {getStatusBadge(task.status)}
                                                                                                    </div>
                                                                                                </div>
                                                                                            ))}
                                                                                        </div>
                                                                                    )}
                                                                                </>
                                                                            ) : (
                                                                                <div className="text-center py-8 text-gray-400 text-xs border-2 border-dashed border-gray-200 rounded-lg bg-gray-50/50">
                                                                                    <span className="hidden md:inline">Arraste tarefas para cá</span>
                                                                                    <span className="md:hidden">Sem tarefas</span>
                                                                                </div>
                                                                            )}
                                                                            {/* Item 189 — tarefas com projeto em Standby (escondidas de
                                                                                memberTasks pelo Item 187) ficam disponíveis aqui, um
                                                                                clique de distância, em vez de somem por completo. */}
                                                                            {memberStandbyTasks.length > 0 && (
                                                                                <div className="mt-3 pt-3 border-t border-dashed border-gray-200">
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={(e) => { e.stopPropagation(); toggleStandbyMember(member.id); }}
                                                                                        className="flex items-center gap-1.5 text-xs font-semibold text-gray-400 hover:text-primary-600 transition-colors"
                                                                                    >
                                                                                        <CircleDashed size={12} />
                                                                                        {isMemberStandbyExpanded ? 'Ocultar' : `+ ${memberStandbyTasks.length} em Standby`}
                                                                                        {isMemberStandbyExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                                                                                    </button>

                                                                                    {isMemberStandbyExpanded && (
                                                                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
                                                                                            {memberStandbyTasks.map(task => (
                                                                                                <div
                                                                                                    key={task.id}
                                                                                                    onClick={(e) => { e.stopPropagation(); openTaskDetails(task); }}
                                                                                                    className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm hover:border-primary-300 group transition-all cursor-pointer opacity-90"
                                                                                                    style={{ borderLeft: `4px solid ${getStatusBorderColor(task.status)}` }}
                                                                                                >
                                                                                                    <div className="flex justify-between items-start mb-2">
                                                                                                        <div className="flex items-center gap-1">
                                                                                                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase ${getPriorityColor(task.priority)}`}>
                                                                                                                {PRIORITY_OPTIONS.find(p => p.id === task.priority)?.label || task.priority}
                                                                                                            </span>
                                                                                                            {task.description && (
                                                                                                                <span title="Tem descrição" className="flex items-center flex-shrink-0">
                                                                                                                    <AlignLeft size={10} className="text-amber-400" />
                                                                                                                </span>
                                                                                                            )}
                                                                                                            {tasksWithComments.has(task.id) && (
                                                                                                                <span title="Tem comentário" className="flex items-center flex-shrink-0">
                                                                                                                    <MessageSquare size={10} className="text-primary-400" />
                                                                                                                </span>
                                                                                                            )}
                                                                                                            {task.assignee_id !== member.id && task.collaborator_ids?.includes(member.id) && (
                                                                                                                <span title="Este membro é colaborador, não o responsável principal" className="flex items-center flex-shrink-0">
                                                                                                                    <Users size={10} className="text-gray-400" />
                                                                                                                </span>
                                                                                                            )}
                                                                                                        </div>
                                                                                                        {task.deadline_date && (
                                                                                                            <span title={`Prazo Final: ${format(parseISO(task.deadline_date), 'dd/MM/yyyy')}`}>
                                                                                                                <Flag size={10} className="text-gray-400" />
                                                                                                            </span>
                                                                                                        )}
                                                                                                    </div>
                                                                                                    <p className="text-sm font-medium line-clamp-2 mb-2 text-gray-800">{task.content}</p>
                                                                                                    <div className="flex items-center gap-1.5">
                                                                                                        {getStatusBadge(task.status)}
                                                                                                        <p className="text-[10px] text-gray-400 truncate flex-1">{projectNameOf(task)}</p>
                                                                                                    </div>
                                                                                                </div>
                                                                                            ))}
                                                                                        </div>
                                                                                    )}
                                                                                </div>
                                                                            )}
                                                                            {provided.placeholder}
                                                                        </div>
                                                                    )}
                                                                    {!isMemberExpanded && <div className="hidden">{provided.placeholder}</div>}
                                                                </div>
                                                            )}
                                                        </Droppable>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>

            </DragDropContext>

            <TaskDetailsModal
                isOpen={isModalOpen}
                task={selectedTask}
                onClose={() => setIsModalOpen(false)}
                onUpdate={handleUpdateTaskFromModal}
                onDelete={async (id) => {
                    // Item 274.4: só fecha e recarrega se apagou
                    const result = await projectTaskService.deleteTask(id);
                    if (result.success) { setIsModalOpen(false); loadData(false); }
                    return result;
                }}
                onSave={handleModalSave}
            />

            {(() => {
                const load = loadPanel ? teamLoadState.byPerson?.get(loadPanel.id) : undefined;
                const person = loadPanel ? teamMembers.find(m => m.id === loadPanel.id) : undefined;
                if (!loadPanel || !load) return null;
                return (
                    <TeamLoadTasksPanel
                        personName={person?.full_name || person?.email || 'Pessoa'}
                        load={load}
                        focus={loadPanel.focus}
                        period={teamLoadState.period}
                        onClose={() => setLoadPanel(null)}
                        onTaskClosed={() => loadData(false)}
                    />
                );
            })()}
        </div>
    );
};

export default CentralTarefas;