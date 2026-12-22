import { formatStoredDay, storedDayToLocalDate } from '../utils/dateOnly.ts';
import LoadErrorBanner from '../components/ui/LoadErrorBanner.tsx';
import React, { useEffect, useState, useMemo } from 'react';
import { keepOneCardPerSeries } from '../utils/recurrenceView.ts';
import { useRecurrenceFrequencies } from '../hooks/useRecurrenceFrequencies.ts';
import RecurrenceBadge from '../components/ui/RecurrenceBadge.tsx';
import { sessionService } from '../services/sessionService.ts';
import { taskOverviewService } from '../services/taskOverviewService.ts';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useUserRole } from '../hooks/useUserRole';
import { useSearchParams } from 'react-router-dom';
import {
  PieChart, Pie, Cell,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import {
  CheckCircle2, XCircle, PlayCircle, Eye, ClipboardList, Layout, Users, User as UserIcon, Briefcase, Clock, AlertCircle, FolderOpen, ListTodo, CheckSquare, Flag
} from 'lucide-react';
import StatsCard from '../components/ui/StatsCard.tsx';
import ChartTooltip from '../components/ui/ChartTooltip.tsx';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { projectTaskService, ProjectTask } from '../services/projectTaskService';
import TaskDetailsModal from '../components/projects/modals/TaskDetailsModal';
import TeamPresenceCard from '../components/dashboard/TeamPresenceCard.tsx';
import BirthdaysCard from '../components/dashboard/BirthdaysCard.tsx';
import { isProjectHidden, isProjectUnavailable, PROJECT_UNAVAILABLE, withProjectTitle } from '../utils/projectLabel.ts'; // Bloco 37: projeto que não se lê; B2: o nome pela função do banco
import { taskProjectTitleService } from '../services/taskProjectTitleService.ts';
import HoursReviewCard from '../components/hours/HoursReviewCard.tsx';
import { useHoursReview } from '../hooks/useHoursReview.ts';
import { HOURS_REVIEW } from '../config/hoursReview.ts';
import { useTeamPresence } from '../hooks/useTeamPresence.ts';
import { teamService, ProfileRecord } from '../services/teamService.ts';
import { useTeamLoad } from '../hooks/useTeamLoad.ts';
import TeamLoadCard from '../components/dashboard/TeamLoadCard.tsx';
import { useHiddenProposalIds } from '../hooks/useHiddenProposalIds.ts';
import { useOpenFromHere } from '../hooks/useBackNavigation.ts';
import { taskTimeBlockService } from '../services/taskTimeBlockService.ts';
import { getScheduleEnd, isOutOfSchedule, needsRescheduleCheck, rescheduleReason as rescheduleReasonOf } from '../utils/taskSchedule.ts';
import { comparePriorityDesc } from '../utils/priorityOrder.ts';
import { priorityCssColor, priorityFillClass, normalizePriority, PRIORITY_LABELS, themeBarColors } from '../utils/priorityColors.ts';


// CORES VISUAIS
const COLORS = {
  // Alinhado ao padrão canônico de status já usado em TaskCenter.tsx/ProjectProcessBoard.tsx
  // (getStatusBorderColor): done verde, doing/in_progress laranja, review azul, stuck/blocked
  // vermelho, todo cinza escuro. "Em Andamento" e "Em Revisão" estavam com as cores trocadas.
  standby: '#94A3B8',
  todo: '#94a3b8',
  doing: '#fdab3d',
  review: '#0073ea',
  blocked: '#e2445c',
  stuck: '#e2445c',
  done: '#00c875',

  // Item 278.2: as cores das prioridades calculadas da cor do tema (variáveis --color-priority-*), as mesmas dos selos
  low: priorityCssColor('low'),
  medium: priorityCssColor('medium'),
  high: priorityCssColor('high'),
  urgent: priorityCssColor('urgent')
};


// Item 147 (ajuste — correção de design): janela de tempo dos KPIs (cards de status,
// gráfico de prioridade, Carga da Equipe) — corte de janela PURO, sem passar por
// a regra das séries recorrentes (Item 274.28). Diferente do Item 146 (listas — lá o problema era
// mostrar TODAS as ocorrências futuras sem limite nenhum, então só a próxima ocorrência
// de cada série faz sentido mostrar): aqui, com uma janela definida, contar as
// ocorrências REAIS que caem dentro do período é a informação correta — se a janela é
// "2 semanas" e a tarefa repete toda semana, são 2 ocorrências reais nesse período, os
// KPIs devem contar 2, não 1. due_date no passado (atrasada) e tarefa sem due_date
// sempre incluídas, independente do tamanho da janela — só o que está muito à frente no
// futuro fica de fora. a regra das séries (utils/recurrenceView, Item 274.28) continua usada como
// antes nas 3 listas (TaskCenter.tsx, UserKanban.tsx, PrioritiesTable) — não é chamada
// aqui.
const KPI_WINDOW_OPTIONS = [
  { days: 7, label: '1 semana' },
  { days: 14, label: '2 semanas' },
  { days: 30, label: '1 mês' },
  { days: 90, label: '3 meses' },
];
const KPI_WINDOW_STORAGE_KEY = 'tramo:dashboard:kpiWindow';
// Item 294: quantas tarefas cada tabela de Prioridades mostra antes do "Ver todas"
const PRIORITIES_PAGE = 10;

const applyKpiWindow = (list: any[], windowDays: number): any[] => {
  const now = new Date();
  const windowEnd = new Date();
  windowEnd.setDate(windowEnd.getDate() + windowDays);
  return list.filter(t => {
    if (!t.due_date) return true;
    const d = new Date(t.due_date);
    return d < now || d <= windowEnd;
  });
};

// TIPAGEM
interface DashboardData {
  tasks: any[];
  myTasks: any[];
}


const Dashboard: React.FC = () => {
  const { user } = useAuth();
  // Item 278.8-b: as barras de "Tarefas por Responsável" na cor do tema
  const { primaryColor } = useTheme();
  const memberBar = themeBarColors(primaryColor || '#2C8EA9');
  // Item 269 (#64): o nome do projeto não leva a uma proposta aberta para quem está abaixo de manager
  const hiddenProposalIds = useHiddenProposalIds();
  const role = useUserRole();
  const openFromHere = useOpenFromHere();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null); // Item 274.11: o que não carregou

  // Controle de Abas
  const canViewTeam = ['owner', 'admin', 'manager'].includes(role || '');
  // Item 290: a aba fica no endereço (?visao=equipe) — o F5 volta para ela; sem acesso à Visão da Equipe, Meu Painel
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab: 'personal' | 'team' = canViewTeam && searchParams.get('visao') === 'equipe' ? 'team' : 'personal';
  const setActiveTab = (tab: 'personal' | 'team') => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (tab === 'team') next.set('visao', 'equipe');
      else next.delete('visao');
      return next;
    }, { replace: true });
  };

  // Item 234/E — "Equipe agora": só owner/admin/manager e só na aba da equipe. Hook ANTES do early return de loading.
  const presence = useTeamPresence(user?.office_id, canViewTeam && activeTab === 'team');

  // Item 285 (ajuste C): horas a conferir — uma leitura para os dois lugares do cartão (no alto quando há registro a
  // conferir; discreto no lugar de sempre quando não há). Meu Painel = as da pessoa; Visão da Equipe (gestão) = todas.
  const hoursScope: 'mine' | 'team' = activeTab === 'team' && canViewTeam ? 'team' : 'mine';
  const hoursReview = useHoursReview({
    personId: hoursScope === 'mine' ? user?.id ?? null : null,
    periodDays: HOURS_REVIEW.defaultPeriodDays,
    enabled: !!user?.id,
  });

  // Dados
  const [data, setData] = useState<DashboardData>({ tasks: [], myTasks: [] });
  const recurrenceFreq = useRecurrenceFrequencies(data.tasks as any[]); // Item 274.28: selo "Repete toda semana" nas Prioridades
  const [selectedProjectFilter, setSelectedProjectFilter] = useState<string>('all');
  const [onlyWithDeadline, setOnlyWithDeadline] = useState<boolean>(true);
  // Item 294: as tabelas de Prioridades abertas em "Ver todas" (chave: aba + de quem é a tabela)
  const [expandedPriorities, setExpandedPriorities] = useState<Set<string>>(() => new Set());

  // Item 147: janela de tempo dos KPIs — padrão 1 semana (7 dias), persistida em
  // localStorage (mesmo padrão dos Itens 134/142 desta sessão).
  const [kpiWindowDays, setKpiWindowDays] = useState<number>(() => {
    const saved = localStorage.getItem(KPI_WINDOW_STORAGE_KEY);
    const parsed = saved ? parseInt(saved, 10) : NaN;
    return KPI_WINDOW_OPTIONS.some(o => o.days === parsed) ? parsed : 7;
  });
  useEffect(() => {
    localStorage.setItem(KPI_WINDOW_STORAGE_KEY, String(kpiWindowDays));
  }, [kpiWindowDays]);

  // Modal de detalhes da tarefa, aberto a partir de PrioritiesTable — estado fica
  // aqui no Dashboard (não em PrioritiesTable) para não ser perdido a cada re-render,
  // já que PrioritiesTable é redefinida a cada render do componente pai.
  const [selectedTask, setSelectedTask] = useState<ProjectTask | null>(null);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);

  useEffect(() => {
    if (user) loadDashboardData();
  }, [user]);

  // showLoading = false: relê sem a tela de carregando (Item 288 — ao fechar uma tarefa aberta pela lista da carga)
  const loadDashboardData = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      if (!user) return;
      const officeId = await sessionService.getOfficeId(user.id);
      if (!officeId) return;

      // Tarefas do escritório (responsável, seguidores, colaboradores, projeto) e itens de checklist com responsável.
      // No modo API o servidor já tirou os arquivados e o "Em Obra fora da Geral" (as listas abaixo vêm vazias).
      const rowsRes = await taskOverviewService.getDashboardRows(officeId);
      if (!rowsRes.success || !rowsRes.data) throw new Error(rowsRes.error || 'Erro ao carregar as tarefas');
      const allTasks = rowsRes.data.tasks;
      const allChecklists = rowsRes.data.checklists;
      const archivedIds = new Set(rowsRes.data.archivedProjectIds);
      const emObraProjectIds = new Set(rowsRes.data.emObraProjectIds);
      const geralColumnIds = new Set(rowsRes.data.geralColumnIds);
      const passesEmObraFilter = (projectId: string, columnId: string) =>
        !emObraProjectIds.has(projectId) || geralColumnIds.has(columnId);

      if (allTasks) {
        // Normaliza e aplica filtros de arquivados e Em Obra nas tarefas reais
        // Item 271.2 (#59): fim do último bloco adicional, para o selo "Atrasado" olhar o agendamento inteiro
        // Item 271 rev2: só as tarefas com o agendamento principal no passado e não concluídas (o resultado não muda)
        // Item 290: também as tarefas em revisão sem o agendamento principal (zerado ao entrar em revisão; os antigos
        // ficam como blocos) — para o "A reagendar" das Prioridades
        // B2 (decisão do Pedro de 11/11/2026): a tarefa — e o item de checklist — de um projeto que a pessoa NÃO lê (o embed
        // `project` veio nulo: a proposta, para o Coordenador e o Colaborador, depois do Bloco 37) ganha o nome pela função
        // do banco task_project_titles, uma vez por carga; a de projeto arquivado (que a função diz arquivado) fica fora,
        // como as dos arquivados legíveis; sem a função, fica o "Projeto indisponível" de antes
        const unknownTaskIds = new Set<string>();
        allTasks.forEach((t: any) => { if (t.project_id && t.project === null) unknownTaskIds.add(t.id); });
        (allChecklists || []).forEach((chk: any) => {
          const pt = chk.parent_task;
          if (pt?.project_id && pt.project === null) unknownTaskIds.add(pt.id);
        });
        const [lastBlockEnds, titlesRes] = await Promise.all([
          taskTimeBlockService.getLastBlockEnds(
            allTasks.filter((t: any) => needsRescheduleCheck(t, !!t.completed || (t.status || t.task_status) === 'done')).map((t: any) => t.id),
          ),
          unknownTaskIds.size > 0 ? taskProjectTitleService.getTitles(Array.from(unknownTaskIds)) : Promise.resolve(null),
        ]);
        const titles = titlesRes?.data ?? null;
        const hiddenArchived = (taskId: string) => !!titles?.get(taskId)?.archived;
        const normalizedTasks = allTasks
          .filter((t: any) => !archivedIds.has(t.project_id) && !hiddenArchived(t.id) && passesEmObraFilter(t.project_id, t.column_id))
          .map((t: any) => ({
            ...withProjectTitle(t, titles),
            last_block_end: lastBlockEnds.get(t.id) ?? null,
            is_checklist: false,
            // Colaborador de Tarefa — Etapa 5: mesmo padrão de followers_ids já usado em
            // getAllTasksGlobal/UserKanban.tsx/TaskCenter.tsx.
            collaborator_ids: t.collaborators ? t.collaborators.map((c: any) => c.user_id) : []
          }));

        // --- PROCESSAMENTO DE TAREFAS VIRTUAIS (CHECKLISTS) ---
        const virtualChecklistTasks = (allChecklists || [])
          .filter((chk: any) => !archivedIds.has(chk.parent_task?.project_id) && !(chk.parent_task?.id && hiddenArchived(chk.parent_task.id)) && passesEmObraFilter(
            chk.parent_task?.project_id,
            chk.parent_task?.column_id
          ))
          .map((chk: any) => {
          const parent = chk.parent_task ? withProjectTitle(chk.parent_task, titles) : null; // B2: o projeto da tarefa principal, com o nome da função
          return {
          id: `chk_${chk.id}`,
          real_id: chk.task_id,
          content: chk.content,
          // Item 196 — herda status/task_status/completed reais da tarefa-pai (antes
          // fixos em 'todo'/false) — getNormalizedStatus (usado por PrioritiesTable e
          // teamLoad abaixo) já sabe interpretar os três juntos, igual já faz pras
          // tarefas reais. Sem isso, item de checklist de tarefa-pai concluída ou em
          // Standby nunca era filtrado, porque sempre se declarava "todo".
          status: chk.parent_task?.status,
          task_status: chk.parent_task?.task_status,
          priority: chk.parent_task?.priority || 'medium',
          deadline_date: chk.parent_task?.deadline_date,
          due_date: chk.parent_task?.due_date,
          project: parent?.project,
          project_hidden: parent?.project_hidden === true, // B2
          project_id: chk.parent_task?.project_id,
          is_checklist: true,
          recurrence_id: chk.parent_task?.recurrence_id ?? null, // Item 274.28: o item segue a série da tarefa
          assignee_id: chk.assignee_id,
          created_by: chk.created_by ?? null, // Item 306: quem criou o item (apagar: a gestão ou o autor)
          completed: !!chk.parent_task?.completed,
          followers: [], // Checklists não têm seguidores diretos neste nível
          assignee: allTasks.find(t => t.assignee_id === chk.assignee_id)?.assignee
          };
        });

        // --- MERGE GLOBAL ---
        const globalTasksWithChecklists = [...normalizedTasks, ...virtualChecklistTasks];

        // --- FILTRO MINHAS TAREFAS (Pessoal) ---
        const myTasks = globalTasksWithChecklists.filter((t: any) => {
          const isAssignee = t.assignee_id === user.id;
          // Usa encadeamento opcional e verifica explicitamente se followers existe
          const isFollower = !t.is_checklist && Array.isArray(t.followers) && t.followers.some((f: any) => f.user_id === user.id);
          // Colaborador de Tarefa — Etapa 5: mesmo peso de uma tarefa própria em "Minhas
          // Prioridades" — gap esquecido na Etapa 4 (Item 4 da investigação original já
          // citava "Dashboard, Minhas Prioridades" ao lado de teamLoad).
          const isCollaborator = !t.is_checklist && Array.isArray(t.collaborator_ids) && t.collaborator_ids.includes(user.id);
          return isAssignee || isFollower || isCollaborator;
        });

        setData({ tasks: globalTasksWithChecklists, myTasks });
        setLoadError(null); // Item 274.11
        // Item 147: Carga da Equipe (teamLoad/memberChartData) deixou de ser calculada aqui
        // dentro do fetch — agora é um useMemo abaixo, sobre data.tasks + kpiWindowDays, pra
        // reagir na hora quando o seletor de janela muda, sem precisar recarregar os dados.
      }

    } catch (error) {
      console.error("Erro crítico no dashboard:", error);
      setLoadError('o Dashboard'); // Item 274.11
    } finally {
      setLoading(false);
    }
  };

  const getNormalizedStatus = (task: any) => {
    if (task.completed || task.task_status === 'done') return 'done';
    if (task.task_status) return task.task_status;
    if (task.status) return task.status;
    return 'standby';
  };

  // Item 288: a carga da equipe pela forma A (utils/teamLoad.ts) — só as horas agendadas DENTRO do período da janela,
  // contra a capacidade da pessoa no mesmo período; atrasadas à parte; Standby e itens de checklist fora da conta.
  // (Antes, Item 147: somava o "Tempo programado" inteiro das tarefas que terminavam na janela, as vencidas e as sem
  // data, contra a capacidade de uma semana — tramo_investigacao_carga_equipe.md.)
  const [teamProfiles, setTeamProfiles] = useState<ProfileRecord[] | null>(null);
  const [teamProfilesError, setTeamProfilesError] = useState(false);
  const loadTeamProfiles = async () => {
    setTeamProfilesError(false);
    const res = await teamService.getProfiles();
    if (!res.success || !res.data) { setTeamProfilesError(true); return; }
    setTeamProfiles(res.data.filter((p) => !p.is_pending));
  };
  useEffect(() => {
    if (canViewTeam && activeTab === 'team' && !teamProfiles) loadTeamProfiles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canViewTeam, activeTab]);
  const teamLoadState = useTeamLoad({
    tasks: data.tasks,
    people: teamProfiles ?? [],
    windowDays: kpiWindowDays,
    officeId: user?.office_id,
    enabled: canViewTeam && activeTab === 'team' && !!teamProfiles,
  });
  const teamLoadRows = useMemo(() => {
    if (!teamProfiles || !teamLoadState.byPerson) return [];
    return teamProfiles
      .map((p) => {
        const full = p.full_name || p.email.split('@')[0];
        return { id: p.id, name: full.split(' ')[0], avatar_url: p.avatar_url, load: teamLoadState.byPerson!.get(p.id)! };
      })
      .filter((r) => !!r.load)
      .sort((a, b) => (b.load.percent ?? 0) - (a.load.percent ?? 0) || b.load.rescheduleTasks - a.load.rescheduleTasks || a.name.localeCompare(b.name, 'pt-BR'));
  }, [teamProfiles, teamLoadState.byPerson]);

  // "Tarefas por Responsável": as abertas de cada pessoa na janela (as ativas e as a reagendar; sem Standby e sem itens de checklist)
  const memberChartData = useMemo(
    () => teamLoadRows.map(r => ({ name: r.name, value: r.load.activeTasks + r.load.rescheduleTasks })).filter(r => r.value > 0),
    [teamLoadRows]
  );

  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'done': return { bg: 'bg-[#00c875]', text: 'text-white', label: 'Concluído' };
      case 'blocked':
      case 'stuck': return { bg: 'bg-[#e2445c]', text: 'text-white', label: 'Travado' };
      case 'doing':
      case 'in_progress': return { bg: 'bg-[#fdab3d]', text: 'text-white', label: 'Em Andamento' };
      case 'review': return { bg: 'bg-[#0073ea]', text: 'text-white', label: 'Em Revisão' };
      case 'todo': return { bg: 'bg-[#c4c4c4]', text: 'text-white', label: 'A Fazer' };
      case 'standby': return { bg: 'bg-gray-100', text: 'text-gray-400', label: 'Standby' };
      default: return { bg: 'bg-gray-100', text: 'text-gray-400', label: 'Standby' };
    }
  };

  // Item 278.2: fundo e texto da prioridade pela função única (utils/priorityColors.ts)
  const getPriorityConfig = (priority: string) => ({ bg: priorityFillClass(priority), label: PRIORITY_LABELS[normalizePriority(priority)] });

  const getDeadlineProgress = (task: any) => {
    if (!task.deadline_date) return { percent: 0, color: 'bg-gray-200' };

    const start = new Date(task.start_date || task.created_at).getTime();
    // Item 283.3: o prazo é um DIA — vence no fim desse dia local (new Date('AAAA-MM-DD') era a véspera às 21h)
    const deadlineDay = storedDayToLocalDate(task.deadline_date);
    const end = deadlineDay ? new Date(deadlineDay.getFullYear(), deadlineDay.getMonth(), deadlineDay.getDate() + 1).getTime() : NaN;
    const now = new Date().getTime();

    if (now > end) return { percent: 100, color: 'bg-red-800', isOverdue: true };
    if (now < start || end <= start) return { percent: 0, color: 'bg-green-500', isOverdue: false };

    const totalDuration = end - start;
    const elapsed = now - start;
    const percent = Math.min(100, Math.max(0, (elapsed / totalDuration) * 100));

    let color = 'bg-green-500';
    if (percent > 50) color = 'bg-yellow-500';
    if (percent > 85) color = 'bg-red-500';

    return { percent, color, isOverdue: false };
  };

  const getTaskCounts = (taskList: any[]) => {
    // Item 295.4d: donePrev = concluídas nos 7 dias anteriores (de 14 a 7 dias atrás), a base da variação do cartão
    const counts = { todo: 0, doing: 0, review: 0, stuck: 0, done: 0, donePrev: 0 };
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);

    taskList.forEach(t => {
      let status = getNormalizedStatus(t);
      if (status === 'blocked') status = 'stuck';
      if (status === 'in_progress') status = 'doing';

      // Standby fica de fora do gráfico de status e dos KPI cards (mesmo filtro conceitual do getPriorityData).
      if (status === 'standby') return;

      if (status === 'done') {
        // Só conta concluídas dentro da janela de 7 dias (mesmo critério dos Itens 17/18).
        if (!t.completed_at) return;
        const completedAt = new Date(t.completed_at);
        if (completedAt >= sevenDaysAgo) counts.done++;
        else if (completedAt >= fourteenDaysAgo) counts.donePrev++;
        return;
      }

      if (counts.hasOwnProperty(status)) {
        counts[status as keyof typeof counts]++;
      }
    });
    return counts;
  };

  const getPriorityData = (taskList: any[]) => {
    const pending = taskList.filter(t => {
      const status = getNormalizedStatus(t);
      return !t.completed && status !== 'done' && status !== 'standby';
    });
    return [
      { name: 'Baixa', value: pending.filter(t => t.priority === 'low').length, color: COLORS.low },
      { name: 'Média', value: pending.filter(t => t.priority === 'medium').length, color: COLORS.medium },
      { name: 'Alta', value: pending.filter(t => t.priority === 'high').length, color: COLORS.high },
      { name: 'Urgente', value: pending.filter(t => t.priority === 'urgent').length, color: COLORS.urgent },
    ];
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Bom dia';
    if (hour < 18) return 'Boa tarde';
    return 'Boa noite';
  };

  const handleProjectClick = (projectId: string) => {
    openFromHere(`/projects/${projectId}`); // Item 304: o voltar do projeto volta para o Dashboard, na mesma visão
  };

  // Abre o TaskDetailsModal a partir de uma linha de PrioritiesTable — a tarefa ali
  // vem com um select enxuto (sem office_id/description/blocked_reason/revision_count),
  // então busca a linha completa antes de abrir. Itens virtuais de checklist (is_checklist)
  // têm id fake ("chk_<uuid>") — o id real da tarefa-mãe está em real_id.
  const openTaskFromPriorities = async (task: any) => {
    const realId = task.is_checklist ? task.real_id : task.id;
    if (!realId || !user) return;

    const res = await projectTaskService.getTaskById(realId);

    if (res.success && res.data) {
      setSelectedTask(res.data);
      setIsTaskModalOpen(true);
    }
  };

  // Item 294: grupo da tarefa nas Prioridades — 0 Atrasada (Prazo final passado), 1 A reagendar, 2 Travada, 3 o resto
  const prioritiesGroup = (task: any): number => {
    if (getDeadlineProgress(task).isOverdue) return 0;
    if (isOutOfSchedule(task, getNormalizedStatus(task) === 'done')) return 1;
    if (['stuck', 'blocked'].includes(getNormalizedStatus(task))) return 2;
    return 3;
  };

  // --- COMPONENTE DE TABELA REUTILIZÁVEL ---
  // Colaborador de Tarefa: viewerId identifica de quem é este painel (o próprio
  // usuário logado em "Minhas Prioridades", ou member.id em "Detalhamento por
  // Membro") — precisa ser explícito porque a mesma tarefa pode ser própria de uma
  // pessoa e colaborativa para outra ao mesmo tempo.
  const PrioritiesTable = ({ tasks, onTaskClick, viewerId }: { tasks: any[]; onTaskClick: (task: any) => void; viewerId?: string }) => {
    // CORREÇÃO 5A: lista de projetos únicos para o filtro
    const projectOptions = Array.from(
      new Map(
        tasks
          .filter((t: any) => t.project?.nome_project && t.project_id)
          .map((t: any) => [t.project_id, t.project.nome_project])
      ).entries()
    );

    // Item 146: só a PRÓXIMA ocorrência ainda não concluída de cada série recorrente entra
    // nesta tabela — as demais do mesmo grupo ficam ocultas até a vez delas (quando a atual
    // for concluída, a próxima assume o lugar sozinha, recalculado a cada carregamento).
    // Aplicado logo após excluir concluídas, antes do toggle/filtro de projeto/sort/slice(10)
    // abaixo — evita que várias ocorrências da mesma série compitam pelas 10 vagas.
    // Item 275.10: um cartão por série — a repetição pendente mais antiga, com "+N atrasadas" (os números do
    // Dashboard não usam esta lista e não mudam)
    const seriesView = keepOneCardPerSeries(
      tasks.filter((t: any) => !t.completed && getNormalizedStatus(t) !== 'done')
    );
    const sortedPending = seriesView.list
      // Tarefa com projeto em Standby com responsável (Item 187) tem home própria no
      // board do projeto — não deveria poluir a lista de Prioridades daqui.
      .filter((t: any) => !(t.project_id && getNormalizedStatus(t) === 'standby'))
      // Com Prazo Final ou a reagendar (opcional — ligado por padrão): mostra se tem deadline_date (vencido ou não)
      // OU o último agendamento já terminou sem a tarefa estar concluída ("A reagendar", Item 290 — antes "Atrasado").
      // Desligado, mostra tudo, inclusive "Sem prazo".
      .filter((t: any) => !onlyWithDeadline || !!t.deadline_date || isOutOfSchedule(t, getNormalizedStatus(t) === 'done'))
      // CORREÇÃO 5B: filtro por projeto selecionado
      .filter((t: any) => selectedProjectFilter === 'all' || t.project_id === selectedProjectFilter)
      .sort((a: any, b: any) => {
        // Item 294: primeiro o que pede ação — Atrasadas (Prazo final passado), depois "A reagendar" (o último agendamento
        // terminou), depois as Travadas (CORREÇÃO 5C: antes iam sozinhas para o topo), depois o resto
        const ga = prioritiesGroup(a);
        const gb = prioritiesGroup(b);
        if (ga !== gb) return ga - gb;
        // Em cada grupo, o Prazo final mais próximo; sem Prazo final vai para o fim do grupo
        const aTime = a.deadline_date ? new Date(a.deadline_date).getTime() : Infinity;
        const bTime = b.deadline_date ? new Date(b.deadline_date).getTime() : Infinity;
        if (aTime !== bTime) return aTime - bTime;
        // Mesmo prazo: a prioridade (Urgente, Alta, Média, Baixa) e, nas "A reagendar", o agendamento que terminou antes
        const byPriority = comparePriorityDesc(a, b);
        if (byPriority !== 0) return byPriority;
        const aEnd = getScheduleEnd(a.due_date, a.last_block_end);
        const bEnd = getScheduleEnd(b.due_date, b.last_block_end);
        return (aEnd ? new Date(aEnd).getTime() : Infinity) - (bEnd ? new Date(bEnd).getTime() : Infinity);
      });
    // Item 294: 10 de cada vez, com "Ver todas"
    const expandKey = `${activeTab}:${viewerId || ''}`;
    const showAll = expandedPriorities.has(expandKey);
    const pendingWithDue = showAll ? sortedPending : sortedPending.slice(0, PRIORITIES_PAGE);
    const toggleShowAll = () => setExpandedPriorities(prev => {
      const next = new Set(prev);
      if (next.has(expandKey)) next.delete(expandKey);
      else next.add(expandKey);
      return next;
    });

    return (
      <div>
        {/* Filtro por projeto */}
        {projectOptions.length > 1 && (
          <div className="flex items-center gap-2 mb-3">
            <FolderOpen size={14} className="text-gray-400" />
            <select
              value={selectedProjectFilter}
              onChange={e => setSelectedProjectFilter(e.target.value)}
              className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-gray-600 focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="all">Todos os projetos</option>
              {projectOptions.map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
          </div>
        )}
        <label className="flex items-center gap-2 mb-3 text-xs text-gray-500 cursor-pointer select-none w-fit">
          <input
            type="checkbox"
            checked={onlyWithDeadline}
            onChange={e => setOnlyWithDeadline(e.target.checked)}
            className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
          />
          Com Prazo Final ou a reagendar
        </label>
        {/* Item 290: no celular a tabela rola de lado DENTRO do cartão, com os selos sem quebrar (como Projetos); a página
            nunca rola de lado. Item 291.5: sem coluna fixa — a tabela inteira rola junto (a coluna fixa deixava pouco
            espaço para o resto). No computador, como antes. */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] md:min-w-0">
            <thead>
              <tr className="text-left border-b border-gray-100">
                <th className="pb-3 pl-2 text-xs font-semibold text-gray-500 uppercase">Tarefa / Projeto</th>
                <th className="pb-3 text-xs font-semibold text-gray-500 uppercase text-center w-28">Prioridade</th>
                <th className="pb-3 text-xs font-semibold text-gray-500 uppercase text-center w-32">Status</th>
                <th className="pb-3 text-xs font-semibold text-gray-500 uppercase w-48">Prazo & Urgência</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {pendingWithDue.map((task: any) => {
                const statusKey = getNormalizedStatus(task);
                const statusConfig = getStatusConfig(statusKey);
                const priorityConfig = getPriorityConfig(task.priority || 'low');
                const { percent, color, isOverdue } = getDeadlineProgress(task);
                const isBlockedRow = statusKey === 'stuck' || statusKey === 'blocked';
                // Item 290 (regra do Item 288): "Atrasado" só com o Prazo final já passado (isOverdue, acima); o agendamento
                // inteiro (principal + blocos) já terminado é "A reagendar", com o motivo
                // Item 291.4: o motivo vem da regra única (utils/taskSchedule.ts), a mesma da Central e da lista do projeto
                const rescheduleReason = rescheduleReasonOf(task, statusKey === 'done');

                return (
                  <tr key={task.id} className={`hover:bg-gray-50 group ${isBlockedRow ? 'bg-red-50/50' : ''}`}>
                    <td className="p-0 text-sm text-gray-700 min-w-[200px] md:min-w-0">
                      <div className="flex flex-col py-3 pl-2 pr-3 md:pr-0">
                        {task.project?.nome_project && (
                          <div
                            onClick={() => {
                              if (!task.project_id) return;
                              // Item 269 / B2 (11/11/2026): proposta que o papel não abre (a lista das escondidas, ou o nome que veio da
                              // função do banco — project_hidden): o clique abre a tarefa, nunca a página do projeto
                              if (hiddenProposalIds.has(task.project_id) || isProjectHidden(task)) onTaskClick(task);
                              else handleProjectClick(task.project_id);
                            }}
                            title={isProjectHidden(task) ? 'Você não tem acesso à página deste projeto — abre a tarefa' : undefined}
                            className="flex items-center gap-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-0.5 cursor-pointer hover:text-primary-600 transition-colors w-fit"
                          >
                            <FolderOpen size={10} /> {task.project.nome_project}
                          </div>
                        )}
                        {/* Bloco 37 (V1-12): projeto que não se lê (embed nulo) — a tarefa aparece, sem link para o projeto */}
                        {isProjectUnavailable(task) && (
                          <div className="flex items-center gap-1 text-[10px] font-bold text-gray-400 italic uppercase tracking-wider mb-0.5 w-fit" title="Você não tem acesso a este projeto">
                            <FolderOpen size={10} /> {PROJECT_UNAVAILABLE}
                          </div>
                        )}
                        <span
                          onClick={() => onTaskClick(task)}
                          className="font-medium break-words md:truncate md:max-w-[350px] group-hover:text-primary-600 transition-colors flex items-center gap-2 cursor-pointer hover:text-primary-600"
                        >
                          {task.is_checklist && (
                            <span title="Item de Checklist" className="flex items-center">
                              <CheckSquare size={14} className="text-primary-500 flex-shrink-0" />
                            </span>
                          )}
                          {task.deadline_date && (
                            <span title={`Prazo Final: ${formatStoredDay(task.deadline_date)}`} className="flex items-center">
                              <Flag size={12} className="text-gray-400 flex-shrink-0" />
                            </span>
                          )}
                          {/* Item 146: indicador de tarefa recorrente — mesmo ícone do botão
                              "Repetir" em TaskDetailsModal.tsx, pra consistência visual. */}
                          {task.recurrence_id && <RecurrenceBadge frequency={recurrenceFreq[task.recurrence_id]} dueDate={task.due_date ?? null} extraOverdue={seriesView.extraOverdue.get(task.id)} done={task.completed === true || task.status === 'done'} />}
                          {/* Colaborador de Tarefa: mesmo padrão de ícone dos indicadores
                              acima — relativo ao viewerId (dono deste painel), não ao
                              assignee da tarefa, já que a mesma tarefa pode ser própria de
                              outra pessoa e colaborativa aqui. */}
                          {viewerId && task.assignee_id !== viewerId && task.collaborator_ids?.includes(viewerId) && (
                            <span title="Você é colaborador desta tarefa, não o responsável principal" className="flex items-center">
                              <Users size={12} className="text-gray-400 flex-shrink-0" />
                            </span>
                          )}
                          {/* CORREÇÃO 5C: badge vermelho para tarefas travadas */}
                          {isBlockedRow && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-600 bg-red-100 px-1.5 py-0.5 rounded uppercase tracking-wide animate-pulse">
                              <AlertCircle size={10} /> Travada
                            </span>
                          )}
                          {task.content}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 text-center">
                      <span className={`whitespace-nowrap px-2 py-1 rounded text-[10px] font-bold uppercase ${priorityConfig.bg}`}>
                        {priorityConfig.label}
                      </span>
                    </td>
                    <td className="py-3 text-center">
                      <span className={`whitespace-nowrap px-2 py-1 rounded-md text-xs font-medium capitalize ${statusConfig.bg} ${statusConfig.text}`}>
                        {statusConfig.label}
                      </span>
                    </td>
                    <td className="py-3">
                      <div className="flex flex-col w-full max-w-[180px]">
                        <div className="flex justify-between items-center mb-1">
                          <span className={`whitespace-nowrap text-xs font-medium ${isOverdue ? 'text-red-600 font-bold' : 'text-gray-600'}`}>
                            {task.deadline_date ? formatStoredDay(task.deadline_date).slice(0, 5) : 'Sem prazo'}
                          </span>
                          {isOverdue && <span title="O Prazo final já passou e a tarefa não foi concluída" className="whitespace-nowrap text-[10px] text-red-600 font-bold flex items-center gap-1"><AlertCircle size={10} /> Atrasado</span>}
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-1.5 overflow-hidden">
                          <div className={`h-1.5 rounded-full transition-all duration-500 ${color}`} style={{ width: `${percent}%` }}></div>
                        </div>
                        {rescheduleReason && (
                          <span title="O último agendamento já terminou e a tarefa não foi concluída" className="mt-1 text-[10px] leading-snug font-semibold text-amber-700">
                            A reagendar · {rescheduleReason.charAt(0).toLowerCase() + rescheduleReason.slice(1)}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {pendingWithDue.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-gray-400 text-sm italic">
                    <Clock size={24} className="mx-auto mb-2 opacity-20" />
                    Nenhuma prioridade urgente com prazo.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {sortedPending.length > PRIORITIES_PAGE && (
          <div className="flex items-center justify-between gap-3 pt-3 mt-1 border-t border-gray-100">
            <span className="text-xs text-gray-500">
              {showAll ? `${sortedPending.length} tarefas` : `${PRIORITIES_PAGE} de ${sortedPending.length} tarefas`}
            </span>
            <button type="button" onClick={toggleShowAll} className="text-xs font-semibold text-primary-600 hover:text-primary-700">
              {showAll ? `Mostrar só as ${PRIORITIES_PAGE} primeiras` : `Ver todas (${sortedPending.length})`}
            </button>
          </div>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen text-gray-50 animate-pulse">
        <div className="flex flex-col items-center gap-2">
          <div className="w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full animate-spin"></div>
          <p>Carregando indicadores...</p>
        </div>
      </div>
    );
  }

  // Item 147: dedup de recorrência + corte de janela, sempre nessa ordem (dedup primeiro).
  const activeDataset = applyKpiWindow(activeTab === 'personal' ? data.myTasks : data.tasks, kpiWindowDays);
  const counts = getTaskCounts(activeDataset);
  const priorityData = getPriorityData(activeDataset);
  // Item 295.4d: os cartões mostravam sempre "+0%" (valor fixo). Só "Concluídas (7 dias)" tem com o que comparar — os 7
  // dias anteriores; sem nenhuma concluída neles, não há base e a variação some. A Fazer, Em Andamento, Travada e Em
  // Revisão são a foto de agora: o sistema não guarda a foto de antes, então ficam sem variação.
  const doneChange = (() => {
    if (counts.donePrev <= 0) return undefined;
    const pct = Math.round(((counts.done - counts.donePrev) / counts.donePrev) * 100);
    return {
      value: Math.abs(pct),
      type: (pct > 0 ? 'increase' : pct < 0 ? 'decrease' : 'same') as 'increase' | 'decrease' | 'same',
      label: 'vs. 7 dias anteriores',
      title: `${counts.done} concluída(s) nos últimos 7 dias; ${counts.donePrev} nos 7 dias anteriores`,
    };
  })();

  const pieData = [
    { name: 'A Fazer', value: counts.todo, color: COLORS.todo },
    { name: 'Em Andamento', value: counts.doing, color: COLORS.doing },
    { name: 'Em Revisão', value: counts.review, color: COLORS.review },
    { name: 'Travada', value: counts.stuck, color: COLORS.blocked },
    { name: 'Concluído (7 dias)', value: counts.done, color: COLORS.done },
  ].filter(d => d.value > 0);

  return (
    <>
    <div className="p-4 md:p-6 space-y-6 md:space-y-8 animate-in fade-in duration-500 bg-gray-50 min-h-screen">
      {loadError && <LoadErrorBanner what={loadError} onRetry={loadDashboardData} />}

      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-gray-200 pb-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">{getGreeting()}, {user?.name?.split(' ')[0]}.</h1>
          <p className="text-gray-500 mt-1">Visão geral em {format(new Date(), "d 'de' MMMM", { locale: ptBR })}.</p>
        </div>

        {/* Item 290: no celular os dois botões com a mesma largura, ocupando a linha toda, sem quebrar o texto */}
        {canViewTeam && (
          <div className="grid w-full grid-cols-2 gap-1 bg-white p-1 rounded-lg border border-gray-200 shadow-sm md:flex md:w-auto md:gap-0">
            <button
              onClick={() => setActiveTab('personal')}
              aria-pressed={activeTab === 'personal'}
              className={`flex min-w-0 items-center justify-center gap-2 whitespace-nowrap px-2 md:px-4 py-2 rounded-md text-sm font-medium transition-all ${activeTab === 'personal' ? 'bg-primary-50 text-primary-700 shadow-sm' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'}`}
            >
              <UserIcon size={16} className="shrink-0" /> Meu Painel
            </button>
            <button
              onClick={() => setActiveTab('team')}
              aria-pressed={activeTab === 'team'}
              className={`flex min-w-0 items-center justify-center gap-2 whitespace-nowrap px-2 md:px-4 py-2 rounded-md text-sm font-medium transition-all ${activeTab === 'team' ? 'bg-primary-50 text-primary-700 shadow-sm' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'}`}
            >
              <Briefcase size={16} className="shrink-0" /> Visão da Equipe
            </button>
          </div>
        )}
      </div>

      {/* Item 285 (ajuste C): com registro de horas a conferir (sem contar os avisos leves), o cartão fica aqui, no alto */}
      <HoursReviewCard scope={hoursScope} review={hoursReview} placement="top" />

      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
          {activeTab === 'personal' ? <UserIcon size={24} className="text-primary-600" /> : <Users size={24} className="text-primary-600" />}
          {activeTab === 'personal' ? 'Seus Indicadores' : 'Indicadores do Escritório'}
        </h2>
        {/* Item 147: janela de tempo dos KPIs (cards de status, gráfico de prioridade, Carga
            da Equipe) — só a próxima ocorrência de cada série recorrente é julgada contra a
            janela; tarefa atrasada nunca fica de fora, independente do tamanho escolhido. */}
        <label className="flex w-full items-center justify-between gap-2 text-xs text-gray-500 sm:w-auto sm:justify-start">
          Janela dos indicadores:
          <select
            value={kpiWindowDays}
            onChange={e => setKpiWindowDays(Number(e.target.value))}
            className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-gray-600 focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            {KPI_WINDOW_OPTIONS.map(opt => (
              <option key={opt.days} value={opt.days}>{opt.label}</option>
            ))}
          </select>
        </label>
      </div>

      {/* CARDS DE STATUS */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <StatsCard title="A Fazer" value={counts.todo} icon={ClipboardList} color="primary" />
        <StatsCard title="Em Andamento" value={counts.doing} icon={PlayCircle} color="secondary" />
        <StatsCard title="Travada" value={counts.stuck} icon={XCircle} color="primary" />
        <StatsCard title="Em Revisão" value={counts.review} icon={Eye} color="secondary" />
        <StatsCard title="Concluídas (7 dias)" value={counts.done} icon={CheckCircle2} change={doneChange} color="primary" className="col-span-2 lg:col-span-1" />
      </div>

      {/* GRÁFICOS */}
      <div className={`grid grid-cols-1 gap-6 ${activeTab === 'team' ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}>
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col h-[350px]">
          <h3 className="font-semibold text-gray-700 mb-4 text-center">Distribuição por Status</h3>
          <div className="flex-1 w-full min-w-0">
            {pieData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value">
                    {pieData.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                  <Legend verticalAlign="bottom" height={36} />
                </PieChart>
              </ResponsiveContainer>
            ) : <div className="flex h-full items-center justify-center text-gray-400">Sem dados</div>}
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col h-[350px]">
          <h3 className="font-semibold text-gray-700 mb-4 text-center">Tarefas por Prioridade</h3>
          <div className="flex-1 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={priorityData} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} />
                <YAxis axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: 'transparent' }} content={<ChartTooltip />} />
                <Bar dataKey="value" name="Quantidade" radius={[4, 4, 0, 0]} barSize={40}>
                  {priorityData.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {activeTab === 'team' && (
          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col h-[350px]">
            <h3 className="font-semibold text-gray-700 mb-4 text-center">Tarefas por Responsável</h3>
            <div className="flex-1 w-full min-w-0">
              {memberChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={memberChartData} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f0f0f0" />
                    <XAxis type="number" hide />
                    <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} width={80} tick={{ fontSize: 11 }} />
                    <Tooltip cursor={{ fill: 'transparent' }} content={<ChartTooltip />} />
                    {/* Item 278.8-b: a cor do tema (antes um roxo fixo, #8B5CF6); quase branca ganha contorno */}
                    <Bar dataKey="value" name="Tarefas" radius={[0, 4, 4, 0]} barSize={20} fill={memberBar.fill} stroke={memberBar.stroke} />
                  </BarChart>
                </ResponsiveContainer>
              ) : <div className="flex h-full items-center justify-center text-gray-400">Sem dados</div>}
            </div>
          </div>
        )}
      </div>

      {/* Item 280 (Fase 3): aniversários de clientes e integrantes — só para quem já vê esses cadastros (manager+) */}
      {/* Item 281: o cartão é de todos (aniversário da equipe); clientes, integrantes e o atalho só para manager+ */}
      {/* Item 285: horas a conferir — no Meu Painel só as da pessoa; na Visão da Equipe (owner/admin/manager), as de todos.
          Ajuste C: aqui só a linha discreta (nada a conferir) ou o aviso de falha; com registro a conferir, o cartão vai para o alto */}
      <HoursReviewCard scope={hoursScope} review={hoursReview} placement="inline" />

      <BirthdaysCard officeId={user?.office_id} full={canViewTeam} />

      {/* MINHAS PRIORIDADES */}
      {activeTab === 'personal' && (
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
          <h3 className="font-semibold text-gray-700 mb-4 flex items-center gap-2">
            <Layout size={20} />
            Minhas Prioridades (Próximas Entregas)
          </h3>
          <PrioritiesTable tasks={data.myTasks} onTaskClick={openTaskFromPriorities} viewerId={user?.id} />
        </div>
      )}

      {/* DETALHAMENTO DE EQUIPE */}
      {activeTab === 'team' && (
        <>
          {/* EQUIPE AGORA (Item 234/E) — logo depois de "Indicadores do Escritório" e antes de "Monitoramento de Carga da
              Equipe". Dado ao vivo, fora da janela dos indicadores; só owner/admin/manager (aba da equipe). */}
          {canViewTeam && <TeamPresenceCard {...presence} />}

          {/* Item 288: a carga pela forma A — só as horas agendadas ("Tempo programado") dentro do período ÷ capacidade no
              mesmo período, sem estimativa; "A reagendar" à parte, só a quantidade; os números abrem a lista das tarefas */}
          <TeamLoadCard
            rows={teamLoadRows}
            period={teamLoadState.period}
            loading={!teamProfiles || teamLoadState.loading}
            failed={teamProfilesError || !!teamLoadState.error}
            onRetry={() => { if (teamProfilesError) loadTeamProfiles(); else teamLoadState.reload(); }}
            onTaskClosed={() => loadDashboardData(false)}
          />

          <div className="space-y-6">
            <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2 mt-4">
              <ListTodo size={24} className="text-primary-600" />
              Detalhamento de Prioridades por Membro
            </h3>
            {teamLoadRows.map((member) => {
              // Filtra tarefas e checklists para este membro
              // Colaborador de Tarefa — Etapa 5: consumidor separado do teamLoad acima, achado
              // ao verificar consistência (mesmo member.id agora pode ter carga vinda de
              // colaboração, e esta tabela ficaria vazia/desalinhada sem a mesma extensão).
              const memberTasks = data.tasks.filter((t: any) =>
                t.assignee_id === member.id ||
                (!t.is_checklist && Array.isArray(t.collaborator_ids) && t.collaborator_ids.includes(member.id))
              );

              const hasPendingTasks = memberTasks.some((t: any) => !t.completed && getNormalizedStatus(t) !== 'done');
              if (!hasPendingTasks) return null;

              return (
                <div key={member.id} className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                  <div className="flex items-center gap-3 mb-4 pb-2 border-b border-gray-100">
                    <div className="w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 font-bold text-sm overflow-hidden">
                      {member.avatar_url ? <img src={member.avatar_url} className="w-full h-full object-cover" alt="" /> : member.name.substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <h4 className="font-bold text-gray-800">{member.name}</h4>
                      <p className="text-xs text-gray-500">Prioridades e Prazos</p>
                    </div>
                  </div>
                  <PrioritiesTable tasks={memberTasks} onTaskClick={openTaskFromPriorities} viewerId={member.id} />
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>

    <TaskDetailsModal
      isOpen={isTaskModalOpen}
      onClose={() => { setIsTaskModalOpen(false); setSelectedTask(null); }}
      task={selectedTask}
      hideDelete={!!selectedTask?.project_id}
      // Item 275.4: devolvem o resultado — recusa → a janela avisa e continua aberta
      onUpdate={(id, updates) => projectTaskService.updateTask(id, updates)}
      onDelete={async (id) => { const r = await projectTaskService.deleteTask(id); if (r.success) { setIsTaskModalOpen(false); setSelectedTask(null); } return r; }}
      onSave={() => { setIsTaskModalOpen(false); setSelectedTask(null); }}
    />
    </>
  );
};

export default Dashboard;