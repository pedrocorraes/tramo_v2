import React, { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback } from 'react';
import { useSystemDialog } from '../hooks/useSystemDialog.tsx';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Plus, Search, MoreVertical, Trash2, ChevronRight, ChevronDown, Layers, Archive, RefreshCcw, User, CalendarClock, AlertOctagon, ArrowUpDown, Check, XCircle, GripVertical, LayoutGrid, HardHat, Flag, AlertCircle } from 'lucide-react';
import { sessionService } from '../services/sessionService.ts';
import { taskOverviewService } from '../services/taskOverviewService.ts';
import { teamService } from '../services/teamService.ts';
import { projectService } from '../services/projectService.ts';
import { projectDeletionService, type ProjectDeleteImpact } from '../services/projectDeletionService.ts';
import { confirmByTyping, systemDialogs } from '../utils/systemDialogs.ts';
import { textoHoras } from '../utils/horasLancadas.ts';
import { proposalService } from '../services/proposalService.ts';
import { projectTeamService } from '../services/projectTeamService.ts';
import { templateOrderService } from '../services/templateOrderService.ts';
import NewProjectModal from '../components/projects/modals/NewProjectModal.tsx';
import { useCrmFunnel } from '../contexts/CrmFunnelContext.tsx';
import { useUserRole } from '../hooks/useUserRole.ts';
import { useBackOriginState, useOpenFromHere } from '../hooks/useBackNavigation.ts';
import { useViewMemory } from '../hooks/useViewMemory.ts';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { sortProjectsBy, ProjectSortOption } from '../utils/projectSort.ts';
import { AcompanhamentoPlacement, readAcompanhamentoPlacement, saveAcompanhamentoPlacement } from '../utils/acompanhamentoPlacement.ts';
import AcompanhamentoPlacementToggle from '../components/projects/AcompanhamentoPlacementToggle.tsx';
import { taskTimeBlockService } from '../services/taskTimeBlockService.ts';
import { needsRescheduleCheck, rescheduleReason } from '../utils/taskSchedule.ts';
import { formatStoredDay, isStoredDayPast } from '../utils/dateOnly.ts';
import { isOpenProposalProject } from '../utils/proposalAccess.ts';
import { usePlan } from '../contexts/PlanContext.tsx';
import { priorityFillClass, normalizePriority, PRIORITY_LABELS } from '../utils/priorityColors.ts';
import { showToast } from '../utils/toasts.ts'; // B3: o aviso discreto das tarefas do Quadro Geral arquivadas/devolvidas

// Item 283.6: UMA régua de colunas para o cabeçalho e todas as linhas, com mínimo FIXO por coluna — cada linha era
// uma grade própria com colunas pelo conteúdo daquela linha (as colunas mudavam de linha para linha, a "Tarefa Atual"
// ficava sem largura, o "Atrasado" vazava por baixo do selo de status). Vale no celular e no computador; abaixo da
// largura mínima a tabela rola por dentro do cartão (a página nunca rola de lado). A string fica literal (Tailwind).
const PROJECT_ROW_GRID = 'grid grid-cols-[minmax(170px,2fr)_minmax(104px,1.5fr)_minmax(40px,0.5fr)_minmax(140px,2fr)_minmax(104px,1fr)_minmax(80px,1fr)_minmax(120px,1.5fr)_minmax(36px,0.5fr)] gap-3 md:gap-4 px-4 md:px-6';

interface Project {
  id: string;
  nomeProject: string;
  clienteId: string;
  clienteName: string;
  templateName: string;
  /** Item 266 (R6): em acompanhamento (status 'Em Obra') — vai para o grupo "Acompanhamento" ou fica no do template */
  isAcompanhamento: boolean;
  status: string;
  /** Item 303 (achado 4): o status gravado do projeto ('Proposta', 'Em Andamento', 'Em Obra') — o `status` acima é o nome da etapa atual */
  projectStatus?: string;
  progress: number | null; // Item 266 (R3): o gravado pelo banco; NULL = sem tarefa fora da Geral (sem barra)
  createdAt: string;
  archived: boolean;
  lost?: boolean;
  activeTask?: {
    name: string;
    status: string;
    priority: string;
    responsibleAvatar?: string;
    responsibleName?: string;
    dueDate?: string;
    /** Item 291.4: o motivo do "A reagendar" (o agendamento inteiro já terminou) */
    rescheduleReason?: string;
    /** Item 295.2: a tarefa mostrada é uma Travada (vem no lugar da tarefa atual) e o motivo gravado, se houver */
    blocked?: boolean;
    blockedReason?: string;
  };
}

type SortOption = ProjectSortOption;

const Projects: React.FC = () => {
  const { stages: crmStages } = useCrmFunnel();
  const crmStagesRef = useRef<string[]>(crmStages);
  useEffect(() => { crmStagesRef.current = crmStages; }, [crmStages]);

  const userRole = useUserRole();
  // Item 276.3 / 276.4 (E6): sem o funil no plano as propostas somem da lista (nada é apagado; voltam no upgrade)
  const { has: planHas } = usePlan();
  const funnelEnabled = planHas('crm_funnel');
  const canOrganize = ['owner', 'admin', 'manager'].includes(userRole || '');
  // Item 270 (Q-270.11): para team e member a página é só leitura dos projetos da equipe — sem Novo Projeto,
  // Arquivados, Recusadas, Organizar e o menu de cada projeto (Arquivar, Marcar como Recusada, Excluir)
  const canManageProjects = canOrganize;
  // F-1 (V1-30, Bloco 13; decisão do Pedro de 06/11/2026): excluir projeto e proposta perdida é da gestão, o Gerente
  // incluído — o banco protege os dados para qualquer papel (horas, lançamentos e programações nunca saem junto; o nome
  // do projeto fica nos lançamentos pelo gatilho do Bloco 4). Antes (Item 299), só os sócios, por segurança
  const canDeleteProjects = canManageProjects;
  // o Gerente não lê o Financeiro: a janela de excluir não sabe quantos lançamentos o projeto tem
  const canSeeFinance = ['owner', 'admin'].includes(userRole || '');

  const [projects, setProjects] = useState<Project[]>([]);
  // Item 274.13: avisos e confirmações pela janela do sistema (no lugar do alert/confirm do navegador)
  const { alert: systemAlert, confirm: systemConfirm, dialog: systemDialog } = useSystemDialog();
  // Item 274.15. Item 304: o projeto aberto daqui volta para a lista como estava (a busca)
  const openFromHere = useOpenFromHere();
  const originState = useBackOriginState();
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useViewMemory('projetos:busca', '');
  const [showArchived, setShowArchived] = useState(false);
  const [showLost, setShowLost] = useState(false);
  // Item 266 (R6, D7): projetos em acompanhamento "no fim" (grupo próprio) ou "junto do template"
  const [placement, setPlacement] = useState<AcompanhamentoPlacement>('fim');

  const [sortBy, setSortBy] = useState<SortOption>('date');
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
  const sortMenuRef = useRef<HTMLDivElement>(null);

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  // Item 191 — posição calculada do botão "..." clicado (getBoundingClientRect),
  // usada pelo menu de contexto renderizado via Portal (ver dropdownRef abaixo).
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(null);
  // Item 295.4b: o botão clicado e a borda de baixo do grupo — o menu abre para cima quando passaria dela (antes, na
  // última linha de um grupo, ele abria por cima do grupo seguinte e parecia ser de outro projeto)
  const menuAnchorRef = useRef<{ top: number; bottom: number; right: number; limit: number } | null>(null);
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<string[]>([]);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [isOrganizeMode, setIsOrganizeMode] = useState(false);
  // Item 284 (acerto 3b): a ordem salva dos grupos carregou? Se a leitura falhou, "Organizar" fica desligado — salvar
  // regravaria a ordem de todos os grupos a partir da ordem padrão
  const [templateOrderLoaded, setTemplateOrderLoaded] = useState(false);
  const [groupOrder, setGroupOrder] = useState<string[]>([]);
  const [templateIdMap, setTemplateIdMap] = useState<Record<string, string>>({});
  const currentOfficeIdRef = useRef<string | null>(null);
  const currentUserIdRef = useRef<string | null>(null);
  const previousExpandedRef = useRef<string[]>([]);

  // Item 197 — persistência de ordenação/grupos recolhidos, chave por escritório
  // + usuário, leitura/escrita sempre em try/catch (decisão do Pedro).
  const getSortStorageKey = () => currentOfficeIdRef.current && currentUserIdRef.current
    ? `tramo:projects:sortBy:${currentOfficeIdRef.current}_${currentUserIdRef.current}` : null;
  const getCollapsedStorageKey = () => currentOfficeIdRef.current && currentUserIdRef.current
    ? `tramo:projects:collapsedGroups:${currentOfficeIdRef.current}_${currentUserIdRef.current}` : null;

  useEffect(() => {
    loadProjects();
  }, [showArchived, showLost, crmStages]);

  // Item 266 (R6, BUG-34): ao voltar para a aba, recarrega com a carga ATUAL (a da visão aberta agora) — antes este
  // efeito guardava a do primeiro render, que buscava os ativos mesmo com "Ver Arquivados" aberto;
  // e cada carga leva um número: a resposta de uma carga antiga (de outra visão) é descartada
  const loadProjectsRef = useRef<() => void>(() => {});
  const loadSeqRef = useRef(0);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        loadProjectsRef.current();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(event.target as Node)) {
        setIsSortMenuOpen(false);
      }
      // Item 191 — dropdownRef agora envolve o conteúdo do menu renderizado via
      // Portal (fora da posição original no DOM), não mais o botão "...". Sem o
      // escape hatch abaixo, clicar no próprio botão pra FECHAR um menu já
      // aberto seria tratado como "clique fora" e reabriria na sequência.
      const target = event.target as HTMLElement;
      if (dropdownRef.current && !dropdownRef.current.contains(target) && !target.closest('[data-project-menu-trigger]')) {
        setOpenMenuId(null);
        setMenuPosition(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Item 191 — fecha o menu de contexto ao rolar a página (a posição em
  // `position: fixed` não acompanha o scroll, ficaria desalinhada do botão).
  useEffect(() => {
    if (!openMenuId) return;
    const closeOnScroll = () => {
      setOpenMenuId(null);
      setMenuPosition(null);
    };
    window.addEventListener('scroll', closeOnScroll, true);
    return () => window.removeEventListener('scroll', closeOnScroll, true);
  }, [openMenuId]);

  const loadProjects = async () => {
    const seq = ++loadSeqRef.current; // Item 266 (R6, BUG-34)
    setLoading(true);
    try {
      const userId = await sessionService.getUserId();
      if (!userId) throw new Error('Usu\u00e1rio n\u00e3o autenticado');

      const officeId = await sessionService.getOfficeId(userId);
      if (!officeId) throw new Error('Usu\u00e1rio sem escrit\u00f3rio');

      const listRes = await projectService.getProjectsForList({ showArchived, showLost });
      if (seq !== loadSeqRef.current) return; // Item 266 (R6, BUG-34): resposta de uma visão anterior
      if (!listRes.success || !listRes.data) throw new Error(listRes.error || 'Erro ao carregar os projetos');
      const fetchedProjects = listRes.data.rows;

      // Item 270 (Q-270.11): team e member veem só os projetos em que estão na equipe ("Add Equipe") — ser
      // responsável ou colaborador de tarefa não basta — e nunca proposta aberta (Item 269)
      let rawProjects = fetchedProjects || [];
      if (!canManageProjects && !listRes.data.serverFiltered && rawProjects.length > 0) {
        const [mine, hiddenProposals] = await Promise.all([
          projectTeamService.listMyProjectIds(userId, officeId),
          proposalService.getOpenProposalProjectIds(officeId, crmStagesRef.current),
        ]);
        if (seq !== loadSeqRef.current) return;
        rawProjects = rawProjects.filter((p: any) => mine.has(p.id) && !hiddenProposals.has(p.id));
      }

      if (!rawProjects || rawProjects.length === 0) {
        setProjects([]);
        setLoading(false);
        return;
      }

      const projectIds = rawProjects.map(p => p.id);

      // CORREÇÃO: tarefas buscadas em lotes para superar limite de 1000 linhas por consulta.
      // Colunas e perfis continuam em Promise.all pois raramente excedem o limite.
      const [columnsRes, profilesList, allTasks, proposalRowsRes] = await Promise.all([
        projectService.getColumnsOfProjects(projectIds),
        teamService.getAllOfficeProfiles(),
        taskOverviewService.getTasksOfProjects(projectIds),
        proposalService.listByProjectIds(projectIds)
      ]);
      if (seq !== loadSeqRef.current) return; // Item 266 (R6, BUG-34)
      // Item 271.2 (#59): fim do último bloco adicional, para o selo "A reagendar" olhar o agendamento inteiro
      // Item 271 rev2: só as tarefas com o agendamento principal no passado e não concluídas
      // Item 291.4: também as em revisão sem o agendamento principal (a mesma leitura do Dashboard, Item 290)
      const lastBlockEnds = await taskTimeBlockService.getLastBlockEnds(
        (allTasks || []).filter((t: any) => {
          const st = (t.status || t.task_status || '').toLowerCase();
          return needsRescheduleCheck(t, t.completed === true || st === 'done' || st === 'feito' || st === 'concluido');
        }).map((t: any) => t.id),
      );
      if (seq !== loadSeqRef.current) return;

      const allColumns = columnsRes.data || [];
      const allProfiles = profilesList;
      const profilesMap = new Map(allProfiles.map(p => [p.id, p]));
      // Item 265 (#54): só a proposta ABERTA conta para o grupo "Propostas"; a fechada é produção.
      // Item 271 rev2 (271.6): a regra é a ÚNICA do Item 269 (isOpenProposalProject) — a mesma de Métricas, Clientes
      // e do filtro de team/member; saíram a lista local de status e o modelo chamado "Propostas".
      // Com mais de uma linha de proposta no projeto, a fechada prevalece (como antes).
      const proposalByProject = new Map<string, { closed_at: string | null }>();
      for (const r of proposalRowsRes) {
        const cur = proposalByProject.get(r.project_id);
        if (!cur || r.closed_at) proposalByProject.set(r.project_id, r);
      }

      const mountedProjects = rawProjects.map((p: any) => {
        const clientName = p.cliente?.name || p.cliente?.nome || 'Cliente n\u00e3o identificado';
        const rawTemplateName = p.template?.[0]?.name || p.template?.name || 'Sem Template';

        const isEmObra = p.status === 'Em Obra';
        const isOpenProposal = isOpenProposalProject(p, proposalByProject.get(p.id) ?? null, crmStagesRef.current);
        // Item 266 (R6, D7): o projeto em acompanhamento guarda o grupo do template; o grupo "Acompanhamento"
        // ('Em Obra') é escolhido na hora de agrupar, conforme a preferência "no fim | junto do template"
        const templateName = isEmObra ? rawTemplateName
          : isOpenProposal ? 'Propostas'
          : rawTemplateName;

        const pColumns = allColumns.filter((c: any) => c.project_id === p.id);
        pColumns.sort((a: any, b: any) => a.order_index - b.order_index);

        const pTasks = allTasks.filter((t: any) => t.project_id === p.id);

        const isTaskDone = (t: any) => {
          if (t.completed === true) return true;
          const s = (t.status || t.task_status || '').toLowerCase();
          return s === 'done' || s === 'feito' || s === 'concluido';
        };
        // Item 295.2: "Travado" — stuck e blocked são sinônimos (CLAUDE.md §7), com os dois campos de status
        const isBlockedTask = (t: any) => ['stuck', 'blocked', 'travado'].some((s) =>
          (t.status || '').toLowerCase() === s || (t.task_status || '').toLowerCase() === s);

        // Item 266 (R3): o progresso é o gravado pelo banco (tarefas fora da Geral; NULL = nenhuma) —
        // o quadro deixa de calcular o próprio, que contava também a Geral
        const progress: number | null = typeof p.progress === 'number' ? p.progress : null;

        // Item 266 (R6): sem fase fora da Geral (ou sem coluna) a Etapa fica vazia — a tela mostra "—", como o
        // Progresso (antes: 'Novo Projeto' sem coluna, e o nome da Geral com só a Geral)
        let currentStageName = '';
        let activeColId: string | null = null;

        if (pColumns.length > 0) {
          if (progress === 100) { // selo "CONCLUÍDO": indicador do progresso gravado, não status (Item 266, R3)
            currentStageName = 'Conclu\u00eddo';
          } else {
            // Item 266 (R3): a Geral nunca é etapa — a busca olha só as fases
            const stageColumns = pColumns.filter((c: any) => !c.is_general);
            for (const col of stageColumns) {
              const colTasks = pTasks.filter((t: any) => t.column_id === col.id);
              if (colTasks.length === 0) continue;

              const colDone = colTasks.filter((t: any) => isTaskDone(t)).length;

              if (colDone < colTasks.length) {
                currentStageName = col.title;
                activeColId = col.id;
                break;
              }
            }
            if (!activeColId && stageColumns.length > 0) {
              currentStageName = stageColumns[0].title;
            }
          }
        }

        let activeTask = null;
        if (pTasks.length > 0) {
          const sortedTasks = [...pTasks].sort((a: any, b: any) => {
            const colIndexA = pColumns.findIndex((c: any) => c.id === a.column_id);
            const colIndexB = pColumns.findIndex((c: any) => c.id === b.column_id);
            const sortA = colIndexA === -1 ? 9999 : colIndexA;
            const sortB = colIndexB === -1 ? 9999 : colIndexB;
            if (sortA !== sortB) return sortA - sortB;
            if ((a.order_index ?? 0) !== (b.order_index ?? 0)) {
              return (a.order_index ?? 0) - (b.order_index ?? 0);
            }
            return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
          });

          // Item 295.2: com alguma tarefa Travada no projeto, o cartão mostra a travada (a primeira na ordem das fases,
          // a Geral incluída) no lugar da tarefa atual
          activeTask = sortedTasks.find((t: any) => !isTaskDone(t) && isBlockedTask(t));

          const PENDING_STATUSES = ['todo', 'a fazer', 'in_progress', 'fazendo', 'review', 'standby', 'stuck', 'travado', 'blocked'];
          if (!activeTask) {
            activeTask = sortedTasks.find((t: any) =>
              !isTaskDone(t) && PENDING_STATUSES.includes((t.status || t.task_status || '').toLowerCase())
            );
          }

          if (!activeTask) {
            activeTask = sortedTasks.find((t: any) => !isTaskDone(t));
          }
          // Item 266 (R6): sem tarefa aberta (inclusive na Geral), "Sem tarefas ativas" — antes mostrava a última
          // tarefa concluída, riscada, com o selo "FEITO"
        }

        let responsibleInfo = null;
        const userId = activeTask?.assignee_id || activeTask?.responsible_id;
        if (userId) {
          responsibleInfo = profilesMap.get(userId);
        }

        return {
          id: p.id,
          nomeProject: p.nome_project,
          clienteId: p.client_id,
          clienteName: clientName,
          templateName,
          isAcompanhamento: isEmObra,
          status: currentStageName,
          projectStatus: p.status,
          progress,
          createdAt: p.created_at,
          archived: p.archived || false,
          lost: p.lost || false,
          activeTask: activeTask ? {
            name: activeTask.content,
            status: isTaskDone(activeTask) ? 'done' : (activeTask.status || activeTask.task_status || 'todo'),
            priority: activeTask.priority || 'low',
            responsibleAvatar: responsibleInfo?.avatar_url,
            responsibleName: responsibleInfo?.full_name,
            dueDate: activeTask.deadline_date,
            // Item 291.4: o motivo do "A reagendar" (o agendamento inteiro já terminou), pela regra única do Dashboard
            rescheduleReason: rescheduleReason({ ...activeTask, last_block_end: lastBlockEnds.get(activeTask.id) ?? null }, isTaskDone(activeTask)) ?? undefined,
            blocked: !isTaskDone(activeTask) && isBlockedTask(activeTask),
            blockedReason: typeof activeTask.blocked_reason === 'string' && activeTask.blocked_reason.trim() ? activeTask.blocked_reason.trim() : undefined
          } : undefined
        };
      });

      currentOfficeIdRef.current = officeId;
      currentUserIdRef.current = userId;
      setPlacement(readAcompanhamentoPlacement(officeId, userId)); // Item 266 (R6, D7)
      try {
        const sortKey = getSortStorageKey();
        const savedSort = sortKey ? localStorage.getItem(sortKey) : null;
        if (savedSort && ['date', 'priority', 'name', 'progress', 'status'].includes(savedSort)) {
          setSortBy(savedSort as SortOption);
        }
      } catch (e) { console.error('Erro ao ler ordenação salva:', e); }

      // Build templateIdMap: templateName -> template_id (from rawProjects)
      const idMap: Record<string, string> = {};
      rawProjects.forEach((p: any) => {
        const tName = mountedProjects.find(mp => mp.id === p.id)?.templateName;
        if (tName && p.template_id && !idMap[tName]) {
          idMap[tName] = p.template_id;
        }
      });
      setTemplateIdMap(idMap);

      setProjects(mountedProjects);
      // Item 266 (R6): o grupo "Acompanhamento" ('Em Obra') entra na lista quando há projeto em acompanhamento
      const groupsFound = [...new Set([
        ...mountedProjects.map(p => p.templateName),
        ...(mountedProjects.some(p => p.isAcompanhamento) ? ['Em Obra'] : []),
      ])];
      // Item 197 — restaura recolhidos salvos (grupo novo nasce aberto, por
      // não estar em nenhum set salvo ainda).
      let collapsedSet = new Set<string>();
      try {
        const collapsedKey = getCollapsedStorageKey();
        const savedCollapsed = collapsedKey ? localStorage.getItem(collapsedKey) : null;
        if (savedCollapsed) collapsedSet = new Set(JSON.parse(savedCollapsed));
      } catch (e) { console.error('Erro ao ler grupos recolhidos salvos:', e); }
      setExpandedGroups(groupsFound.filter(g => !collapsedSet.has(g)));

      // Load saved template order
      const savedOrderRes = await templateOrderService.getTemplateOrder(officeId);
      if (seq !== loadSeqRef.current) return; // Item 266 (R6, BUG-34)
      setTemplateOrderLoaded(savedOrderRes !== null);
      const savedOrder = savedOrderRes ?? {};
      if (Object.keys(savedOrder).length > 0) {
        const realGroups = groupsFound.filter(g => g !== 'Propostas' && g !== 'Sem Template' && g !== 'Em Obra');
        const sorted = realGroups.sort((a, b) => {
          const idA = idMap[a];
          const idB = idMap[b];
          const orderA = idA ? (savedOrder[idA] ?? 999) : 999;
          const orderB = idB ? (savedOrder[idB] ?? 999) : 999;
          return orderA - orderB;
        });
        setGroupOrder(['Propostas', ...sorted, ...(groupsFound.includes('Sem Template') ? ['Sem Template'] : [])]);
      } else {
        setGroupOrder(['Propostas', ...groupsFound.filter(g => g !== 'Propostas' && g !== 'Sem Template' && g !== 'Em Obra'), ...(groupsFound.includes('Sem Template') ? ['Sem Template'] : [])]);
      }

    } catch (err) {
      console.error('Error loading projects:', err);
    } finally {
      if (seq === loadSeqRef.current) setLoading(false); // Item 266 (R6, BUG-34): só a carga da visão atual
    }
  };
  loadProjectsRef.current = loadProjects; // Item 266 (R6, BUG-34)

  // Item 266 (R6, D7): a mesma preferência do Pipeline
  const handlePlacementChange = (next: AcompanhamentoPlacement) => {
    setPlacement(next);
    saveAcompanhamentoPlacement(currentOfficeIdRef.current, currentUserIdRef.current, next);
  };

  const getStatusConfig = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'done': case 'feito': case 'concluido': return { bg: 'bg-[#00c875]', text: 'text-white', label: 'Feito' };
      case 'stuck': case 'travado': case 'blocked': return { bg: 'bg-[#e2445c]', text: 'text-white', label: 'Travado' };
      case 'in_progress': case 'fazendo': return { bg: 'bg-[#fdab3d]', text: 'text-white', label: 'Andamento' };
      case 'review': return { bg: 'bg-[#0073ea]', text: 'text-white', label: 'Revis\u00e3o' };
      case 'todo': case 'a fazer': return { bg: 'bg-[#c4c4c4]', text: 'text-white', label: 'A Fazer' };
      case 'standby': return { bg: 'bg-gray-100', text: 'text-gray-400', label: 'Standby' };
      default: return { bg: 'bg-[#c4c4c4]', text: 'text-white', label: 'A Fazer' };
    }
  };

  // Item 278.2: fundo e texto da prioridade pela função única (utils/priorityColors.ts)
  const getPriorityConfig = (priority: string) => ({ bg: priorityFillClass(priority), label: PRIORITY_LABELS[normalizePriority(priority)] });

  const handleArchiveProject = async (project: Project) => {
    const newStatus = !project.archived;
    const actionText = newStatus ? 'arquivar' : 'desarquivar';
    if (!await systemConfirm(`Tem certeza que deseja ${actionText} o projeto "${project.nomeProject}"?`)) return;
    try {
      const userId = await sessionService.getUserId();
      if (!userId) return;
      const officeId = await sessionService.getOfficeId(userId);

      const { error } = await projectService.setArchivedRaw(project.id, officeId, newStatus);

      if (error) throw error;
      setProjects(prev => prev.filter(p => p.id !== project.id));
      setOpenMenuId(null);
    } catch (error) { await systemAlert(`Erro ao ${actionText}.`); }
  };

  // R5 (ajustes do Ralph, 09/11/2026): na tela a proposta é "Recusada" (antes "Perdida") — só o texto; o banco continua
  // gravando projects.lost e lost_at, e os nomes internos (lost, showLost, markProjectAsLost) ficam
  // B3 (decis\u00e3o do Pedro de 11/11/2026): recusar arquiva as tarefas abertas do Quadro Geral da proposta; restaurar as devolve
  const handleMarkAsLost = async (project: Project) => {
    if (!await systemConfirm(`Marcar a proposta "${project.nomeProject}" como recusada? Ela sair\u00e1 do funil ativo e as tarefas abertas do Quadro Geral dela ser\u00e3o arquivadas (voltam se a proposta for restaurada).`)) return;
    const result = await projectService.markProjectAsLost(project.id);
    if (result.success) {
      setProjects(prev => prev.filter(p => p.id !== project.id));
      setOpenMenuId(null);
      if (result.tasksError) await systemAlert(`A proposta foi marcada como recusada, mas ${result.tasksError}.`, { title: 'Marcar como Recusada' });
      else if (result.archivedTasks) showToast(result.archivedTasks === 1 ? 'Proposta recusada \u00b7 1 tarefa do Quadro Geral arquivada' : `Proposta recusada \u00b7 ${result.archivedTasks} tarefas do Quadro Geral arquivadas`);
    } else { await systemAlert(result.error ? `Erro ao marcar como recusada: ${result.error}` : 'Erro ao marcar como recusada.'); }
  };

  const handleRestoreFromLost = async (project: Project) => {
    const result = await projectService.restoreFromLost(project.id);
    if (result.success) {
      setProjects([]);
      setLoading(true);
      setShowLost(false);
      setOpenMenuId(null);
      if (result.tasksError) await systemAlert(`A proposta foi restaurada, mas as tarefas do Quadro Geral n\u00e3o voltaram: ${result.tasksError}.`, { title: 'Restaurar Proposta' });
      else if (result.restoredTasks) showToast(result.restoredTasks === 1 ? 'Proposta restaurada \u00b7 1 tarefa do Quadro Geral de volta' : `Proposta restaurada \u00b7 ${result.restoredTasks} tarefas do Quadro Geral de volta`);
    } else { await systemAlert(result.error ? `Erro ao restaurar proposta: ${result.error}` : 'Erro ao restaurar proposta.'); }
  };

  const handleProjectCreated = () => { setShowNewProjectModal(false); loadProjects(); };
  // Item 299 (D1 + D3): excluir projeto ou proposta perdida pela janela do Tramo. Com horas lançadas → não exclui (as horas
  // nunca saem junto) e oferece Arquivar / abrir o projeto (onde fica o "Recolher para acompanhamento"). Sem horas → a
  // janela lista o que sai e pede "excluir"; os lançamentos ficam, com o nome do projeto; os arquivos saem do Storage.
  const showHoursBlock = async (project: Project, horas: NonNullable<ProjectDeleteImpact['horas']>, isProposal: boolean) => {
    // Item 303 (achado 4): pelo status gravado do projeto — `project.status` é o nome da etapa, e a dica "abra o projeto"
    // para recolher nunca aparecia
    const emAndamento = !project.archived && !isProposal && project.projectStatus === 'Em Andamento';
    const escolha = await systemDialogs.choose(
      `${isProposal ? 'A proposta' : 'O projeto'} "${project.nomeProject}" tem ${textoHoras(horas)} nas tarefas. As horas lançadas nunca são apagadas junto com o projeto.\n\n${project.archived ? 'Ele já está arquivado.' : 'Você pode arquivar.'}${emAndamento ? ' Para recolher para acompanhamento, abra o projeto.' : ''}`,
      {
        title: `${isProposal ? 'Esta proposta' : 'Este projeto'} não pode ser excluído`,
        danger: true,
        choices: [
          ...(!project.archived ? [{ value: 'arquivar', label: 'Arquivar o projeto' }] : []),
          { value: 'abrir', label: 'Abrir o projeto', tone: 'primary' as const },
        ],
      },
    );
    if (escolha === 'arquivar') await handleArchiveProject(project);
    // Item 303 (achado 4): em andamento, o projeto abre com o botão "Recolher para acompanhamento" destacado
    else if (escolha === 'abrir') openFromHere(emAndamento ? `/projects/${project.id}?recolher=1` : `/projects/${project.id}`);
  };

  const handleDeleteProject = async (project: Project, isProposal: boolean) => {
    setOpenMenuId(null);
    const impacto = await projectDeletionService.getImpact(project.id);
    if (!impacto.success) {
      await systemAlert(`Não foi possível conferir ${isProposal ? 'a proposta' : 'o projeto'} (${impacto.error}). Nada foi excluído.`);
      return;
    }
    const i = impacto.data;
    if (i.horas) { await showHoursBlock(project, i.horas, isProposal); return; }
    const linhas: string[] = [];
    const add = (n: number, um: string, varios: string) => { if (n > 0) linhas.push(`• ${n} ${n === 1 ? um : varios}`); };
    add(i.tarefas, 'tarefa (sem horas lançadas)', 'tarefas (sem horas lançadas)');
    add(i.arquivos, 'arquivo da aba Arquivos', 'arquivos da aba Arquivos');
    add(i.pastas, 'pasta', 'pastas');
    add(i.referencias, 'referência', 'referências');
    add(i.eletros, 'eletro', 'eletros');
    add(i.atas, 'ata', 'atas');
    add(i.briefings, 'briefing', 'briefings');
    add(i.etapasObra, 'etapa de obra', 'etapas de obra');
    add(i.notasObra, 'nota do diário de obra', 'notas do diário de obra');
    add(i.convidados, 'convite do portal', 'convites do portal');
    add(i.propostas, 'proposta comercial', 'propostas comerciais');
    add(i.cotacoes, 'cotação', 'cotações');
    const sai = linhas.length ? `Sai junto:\n${linhas.join('\n')}` : `${isProposal ? 'A proposta' : 'O projeto'} não tem conteúdo.`;
    const armazenamento = i.arquivosNoArmazenamento > 0
      ? `\n\n${i.arquivosNoArmazenamento === 1 ? '1 arquivo sai' : `${i.arquivosNoArmazenamento} arquivos saem`} também do armazenamento (arquivos, imagens de referências e eletros, arquivos das cotações, fotos do diário).`
      : '';
    const fin = !canSeeFinance
      ? '\n\nSe houver lançamentos no Financeiro, eles ficam, com o nome do projeto guardado.'
      : i.lancamentos + i.previstos > 0
        ? `\n\nFicam no Financeiro: ${i.lancamentos === 1 ? '1 lançamento' : `${i.lancamentos} lançamentos`} (com o nome do projeto guardado)${i.previstos ? ` e ${i.previstos === 1 ? '1 lançamento previsto' : `${i.previstos} lançamentos previstos`} (sem o vínculo com o projeto)` : ''}.`
        : '';
    const conversao = isProposal ? '\n\nA proposta sai também do histórico de conversão (Métricas).' : '';
    const ok = await confirmByTyping(`Excluir "${project.nomeProject}" de vez?\n\n${sai}${armazenamento}${fin}${conversao}\n\nNão dá para desfazer.`, { title: isProposal ? 'Excluir proposta' : 'Excluir projeto' });
    if (!ok) return;
    const result = await projectDeletionService.deleteProject(project.id, project.nomeProject);
    if (!result.success) {
      if (result.blockedByHours) {
        const novo = await projectDeletionService.getImpact(project.id);
        if (novo.success && novo.data.horas) { await showHoursBlock(project, novo.data.horas, isProposal); return; }
      }
      await systemAlert(result.error || 'Erro ao excluir.');
      return;
    }
    setProjects(prev => prev.filter(p => p.id !== project.id));
    if (result.arquivosFalharam) {
      await systemAlert(`${isProposal ? 'Proposta excluída' : 'Projeto excluído'}, mas ${result.arquivosFalharam === 1 ? '1 arquivo não pôde ser apagado' : `${result.arquivosFalharam} arquivos não puderam ser apagados`} do armazenamento (fotos do diário de obra enviadas por outras pessoas só saem pela mão de quem enviou).`);
    }
  };

  // Item 191 — calcula a posição do botão clicado (getBoundingClientRect) pra
  // o menu de contexto, renderizado via Portal em document.body. Corrige o
  // menu abrindo sobre a linha errada: antes, "top-full" era relativo a um
  // wrapper pequeno e centralizado verticalmente (items-center do grid da
  // linha), não à linha inteira — o menu "nascia" no meio da própria linha e
  // se estendia por cima da(s) linha(s) seguinte(s), só sem esse problema
  // visível na última linha de cada grupo (nada abaixo pra sobrepor).
  const handleMenuToggle = (projectId: string, event: React.MouseEvent<HTMLButtonElement>) => {
    if (openMenuId === projectId) {
      setOpenMenuId(null);
      setMenuPosition(null);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const rows = event.currentTarget.closest('[data-project-rows]');
    const viewportLimit = window.innerHeight - 8;
    menuAnchorRef.current = {
      top: rect.top,
      bottom: rect.bottom,
      right: rect.right,
      limit: rows ? Math.min(viewportLimit, rows.getBoundingClientRect().bottom) : viewportLimit,
    };
    setMenuPosition({ top: rect.bottom + 4, left: rect.right - 224 }); // 224px = w-56, alinha borda direita do menu com a do botão
    setOpenMenuId(projectId);
  };

  // Item 295.4b: com o menu já na tela (antes de pintar), mede a altura dele — se passar da borda de baixo do grupo ou
  // da tela, abre para cima, colado no botão; e nunca sai da tela
  useLayoutEffect(() => {
    const anchor = menuAnchorRef.current;
    const el = dropdownRef.current;
    if (!openMenuId || !anchor || !el || !menuPosition) return;
    const h = el.offsetHeight;
    const w = el.offsetWidth;
    let top = anchor.bottom + 4;
    if (top + h > anchor.limit && anchor.top - 4 - h >= 8) top = anchor.top - 4 - h;
    top = Math.max(8, Math.min(top, window.innerHeight - 8 - h));
    const left = Math.max(8, Math.min(anchor.right - w, window.innerWidth - 8 - w));
    if (top !== menuPosition.top || left !== menuPosition.left) setMenuPosition({ top, left });
  }, [openMenuId, menuPosition]);

  const filteredProjects = projects.filter((project) =>
    project.nomeProject.toLowerCase().includes(searchTerm.toLowerCase()) ||
    project.clienteName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const groupedProjects = useMemo(() => {
    const groups: { [key: string]: Project[] } = { 'Propostas': [] };

    filteredProjects.forEach(p => {
      // Item 266 (R6, D7): "no fim" → o grupo "Acompanhamento" ('Em Obra'); "junto do template" → o grupo do template
      const key = p.isAcompanhamento && placement === 'fim' ? 'Em Obra' : p.templateName;
      if (!groups[key]) groups[key] = [];
      groups[key].push(p);
    });

    Object.keys(groups).forEach(key => {
      const priorityMap: Record<string, number> = { urgent: 4, urgente: 4, high: 3, alta: 3, medium: 2, media: 2, low: 1, baixa: 1 };
      groups[key] = sortProjectsBy(groups[key], sortBy, (p) => ({
        name: p.nomeProject,
        createdAt: p.createdAt,
        status: p.status, // Etapa: texto (currentStageName), alfabético — igual hoje
        priority: priorityMap[p.activeTask?.priority?.toLowerCase() || ''] || 0,
        progress: p.progress,
      }));
    });

    const allKeys = Object.keys(groups);
    const orderedKeys = groupOrder.length > 0
      ? [
          ...groupOrder.filter(k => allKeys.includes(k)),
          ...allKeys.filter(k => !groupOrder.includes(k) && k !== 'Propostas' && k !== 'Sem Template'),
          ...(allKeys.includes('Sem Template') && !groupOrder.includes('Sem Template') ? ['Sem Template'] : []),
        ]
      : allKeys.sort((a, b) => {
          if (a === 'Propostas') return -1;
          if (b === 'Propostas') return 1;
          if (a === 'Sem Template') return 1;
          if (b === 'Sem Template') return -1;
          return a.localeCompare(b);
        });

    return Object.fromEntries(orderedKeys.map(k => [k, groups[k] || []]));
  }, [filteredProjects, sortBy, groupOrder, placement]);

  const handleOrganizeDragEnd = useCallback((result: DropResult) => {
    if (!result.destination) return;
    const allKeys = Object.keys(groupedProjects);
    const draggableKeys = allKeys.filter(k => k !== 'Propostas' && k !== 'Sem Template' && k !== 'Em Obra');
    const src = result.source.index;
    const dst = result.destination.index;
    if (src === dst) return;
    const reordered = [...draggableKeys];
    const [moved] = reordered.splice(src, 1);
    reordered.splice(dst, 0, moved);
    const hasSemTemplate = allKeys.includes('Sem Template');
    setGroupOrder(['Propostas', ...reordered, ...(hasSemTemplate ? ['Sem Template'] : [])]);
  }, [groupedProjects]);

  const handleSaveOrder = useCallback(async () => {
    const officeId = currentOfficeIdRef.current;
    if (!officeId) return;
    const draggableKeys = groupOrder.filter(k => k !== 'Propostas' && k !== 'Sem Template' && k !== 'Em Obra');
    const orders = draggableKeys
      .map((name, index) => ({ templateId: templateIdMap[name], displayOrder: index }))
      .filter(o => !!o.templateId) as { templateId: string; displayOrder: number }[];
    if (orders.length > 0) {
      // Item 274.14 (A13): recusa → aviso e continua no modo de organizar (antes a ordem parecia salva)
      const saved = await templateOrderService.saveTemplateOrder(officeId, orders);
      if (!saved.success) {
        await systemAlert(saved.error || 'Não foi possível salvar a ordem dos grupos.');
        return;
      }
    }
    setExpandedGroups(previousExpandedRef.current);
    setIsOrganizeMode(false);
  }, [groupOrder, templateIdMap, systemAlert]);

  const handleEnterOrganize = useCallback(() => {
    previousExpandedRef.current = [...expandedGroups];
    setExpandedGroups([]);
    setIsOrganizeMode(true);
  }, [expandedGroups]);

  const toggleGroup = (groupName: string) => {
    setExpandedGroups(prev => {
      const wasExpanded = prev.includes(groupName);
      const next = wasExpanded ? prev.filter(g => g !== groupName) : [...prev, groupName];
      try {
        const key = getCollapsedStorageKey();
        if (key) {
          const saved = localStorage.getItem(key);
          const collapsedSet = new Set<string>(saved ? JSON.parse(saved) : []);
          if (wasExpanded) collapsedSet.add(groupName); else collapsedSet.delete(groupName);
          localStorage.setItem(key, JSON.stringify([...collapsedSet]));
        }
      } catch (e) { console.error('Erro ao salvar estado recolhido:', e); }
      return next;
    });
  };

  const handleSortChange = (next: SortOption) => {
    setSortBy(next);
    try {
      const key = getSortStorageKey();
      if (key) localStorage.setItem(key, next);
    } catch (e) { console.error('Erro ao salvar ordenação:', e); }
  };

  const proposalsGroup = groupedProjects['Propostas'];
  const emObraGroup = groupedProjects['Em Obra'];
  const semTemplateGroup = groupedProjects['Sem Template'];
  const draggableEntries = Object.entries(groupedProjects).filter(([k]) => k !== 'Propostas' && k !== 'Sem Template' && k !== 'Em Obra') as [string, Project[]][];

  const renderGroupRows = (templateName: string, groupProjects: Project[]) => {
    if (!expandedGroups.includes(templateName)) return null;
    // Item 280 (C-3): no celular a tabela do grupo rola de lado por dentro (a página nunca rola na horizontal)
    return (
      <div className="overflow-x-auto" data-project-rows="true">
      <div className="min-w-[910px] md:min-w-[954px] divide-y divide-gray-100">
        <div className={`${PROJECT_ROW_GRID} py-2 bg-gray-50/50 text-[10px] font-bold text-gray-400 uppercase tracking-wider`}>
          <div>Projeto</div>
          <div className="text-center border-l border-gray-200/50">Etapa</div>
          <div className="text-center border-l border-gray-200/50">Resp.</div>
          <div className="pl-4 border-l border-gray-200/50">Tarefa Atual</div>
          <div className="text-center border-l border-gray-200/50">Status</div>
          <div className="text-center border-l border-gray-200/50">Prioridade</div>
          <div className="text-center border-l border-gray-200/50">Progresso</div>
          <div></div>
        </div>
        {groupProjects.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-gray-400 gap-3">
            {showLost
              ? <><XCircle size={36} className="opacity-20 text-red-400" /><p className="text-sm">Nenhuma proposta recusada encontrada.</p></>
              : <><Search size={36} className="opacity-20" /><p className="text-sm">Nenhuma proposta ativa no momento.</p></>}
          </div>
        ) : groupProjects.map((project) => {
          const statusConfig = getStatusConfig(project.activeTask?.status || 'todo');
          const priorityConfig = getPriorityConfig(project.activeTask?.priority || 'low');
          // Item 291.4: "Atrasado" só pelo Prazo final passado (o dia do prazo inteiro conta, sem fuso — Item 283.3); o
          // agendamento já terminado é "A reagendar", com o motivo (regra do Item 288/290)
          const isOverdue = !!project.activeTask?.dueDate && isStoredDayPast(project.activeTask.dueDate) &&
            project.activeTask.status !== 'done';
          const rescheduleText = project.activeTask?.rescheduleReason
            ? project.activeTask.rescheduleReason.charAt(0).toLowerCase() + project.activeTask.rescheduleReason.slice(1)
            : null;
          return (
            <div key={project.id} className={`${PROJECT_ROW_GRID} py-4 items-center hover:bg-gray-50 transition-colors group border-t border-gray-100 first:border-t-0 ${showArchived ? 'opacity-75' : showLost ? 'bg-red-50/40 opacity-70' : ''}`}>
              <div className="min-w-0 pr-4">
                <Link to={`/projects/${project.id}`} state={originState} className="block group-hover:translate-x-1 transition-transform duration-200">
                  <h3 className="text-sm font-bold text-gray-900 group-hover:text-primary-600 truncate">{project.nomeProject}</h3>
                  <p className="text-xs text-gray-500 truncate mt-0.5 font-medium">{project.clienteName}</p>
                  {/* Item 266 (R6): em acompanhamento, dentro do grupo do template */}
                  {project.isAcompanhamento && placement === 'template' && (
                    <span className="inline-block mt-1 text-[10px] font-bold text-primary-600 bg-primary-50 px-2 py-0.5 rounded-full border border-primary-200">Acompanhamento</span>
                  )}
                </Link>
              </div>
              <div className="flex justify-center items-center h-full border-l border-gray-100 px-2">
                {/* Item 266 (R6): sem fase fora da Geral → "—", como o Progresso */}
                {project.status ? (
                  <span className={`inline-block px-3 py-1 text-[10px] font-bold rounded-full border truncate max-w-full uppercase tracking-wider ${project.status === 'Concluído' ? 'bg-green-100 text-green-700 border-green-200' : 'bg-gray-100 text-gray-700 border-gray-200'}`}>
                    {project.status}
                  </span>
                ) : (
                  <span className="text-xs text-gray-300 font-bold" title="Sem fase fora da Geral">—</span>
                )}
              </div>
              <div className="flex justify-center items-center h-full border-l border-gray-100">
                <div className="shrink-0" title={project.activeTask?.responsibleName || 'Sem responsável'}>
                  {project.activeTask?.responsibleAvatar ? (
                    <img src={project.activeTask.responsibleAvatar} className="w-8 h-8 rounded-full border-2 border-white shadow-sm object-cover" />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center border border-gray-200 text-gray-400">
                      <User size={14} />
                    </div>
                  )}
                </div>
              </div>
              <div className="flex flex-col justify-center h-full border-l border-gray-100 px-4 min-w-0">
                {project.activeTask ? (
                  <>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-semibold truncate ${isOverdue ? 'text-red-600' : (project.activeTask.status === 'done' ? 'text-gray-400 line-through' : 'text-gray-700')}`} title={project.activeTask.name}>
                        {project.activeTask.name}
                      </span>
                      {project.activeTask.dueDate && (
                        <span title={`Prazo Final: ${formatStoredDay(project.activeTask.dueDate)}`} className="shrink-0 flex items-center">
                          <Flag size={11} className="text-gray-400" />
                        </span>
                      )}
                      {isOverdue && <AlertOctagon size={12} className="text-red-500 shrink-0 animate-pulse" />}
                    </div>
                    {/* Item 295.2: a tarefa travada vem no lugar da atual, com o selo e o motivo */}
                    {project.activeTask.blocked && (
                      <span title={project.activeTask.blockedReason ? `Travada: ${project.activeTask.blockedReason}` : 'Tarefa travada'} className="text-[10px] text-red-600 font-bold flex items-start gap-1 mt-0.5 leading-snug">
                        <XCircle size={10} className="flex-shrink-0 mt-px" />
                        <span className="line-clamp-2">Travada{project.activeTask.blockedReason ? ` · ${project.activeTask.blockedReason}` : ''}</span>
                      </span>
                    )}
                    {isOverdue && project.activeTask.dueDate && (
                      <span title="O Prazo final já passou e a tarefa não foi concluída" className="text-[10px] text-red-600 font-bold flex items-center gap-1 mt-0.5">
                        <AlertCircle size={10} className="flex-shrink-0" />
                        Atrasado · prazo {formatStoredDay(project.activeTask.dueDate).slice(0, 5)}
                      </span>
                    )}
                    {rescheduleText && (
                      <span title={`A reagendar: ${rescheduleText}. O último agendamento já terminou e a tarefa não foi concluída.`} className="text-[10px] text-amber-700 font-semibold flex items-start gap-1 mt-0.5 leading-snug">
                        <CalendarClock size={10} className="flex-shrink-0 mt-px" />
                        <span className="line-clamp-2">A reagendar · {rescheduleText}</span>
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-xs text-gray-300 italic">Sem tarefas ativas</span>
                )}
              </div>
              <div className="flex justify-center items-center h-full border-l border-gray-100 px-2">
                {/* Item 270 (R2b): cada selo usa a letra da própria config — o text-white fixo deixava o Standby ilegível */}
                {project.activeTask && (
                  <span className={`w-full text-center px-1 py-1 rounded text-[10px] font-bold uppercase tracking-wide shadow-sm whitespace-nowrap overflow-hidden text-ellipsis ${statusConfig.bg} ${statusConfig.text}`}>
                    {statusConfig.label}
                  </span>
                )}
              </div>
              <div className="flex justify-center items-center h-full border-l border-gray-100 px-2">
                {project.activeTask && (
                  <span className={`w-full text-center px-1 py-1 rounded text-[10px] font-bold uppercase tracking-wide shadow-sm whitespace-nowrap overflow-hidden text-ellipsis ${priorityConfig.bg}`}>
                    {priorityConfig.label}
                  </span>
                )}
              </div>
              <div className="px-4 h-full flex flex-col justify-center border-l border-gray-100">
                {/* Item 266 (R3): sem progresso (NULL — sem tarefa fora da Geral) = sem barra */}
                {project.progress === null ? (
                  <div className="text-center text-xs text-gray-300 font-bold" title="Sem tarefas fora da Geral">—</div>
                ) : (
                  <>
                    <div className="flex justify-between gap-1 text-[10px] text-gray-400 mb-1 font-bold uppercase"><span>{'Conclusão'}</span><span>{project.progress}%</span></div>
                    <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                      <div className={`h-full rounded-full transition-all duration-700 ease-out ${project.progress === 100 ? 'bg-[#00c875]' : 'bg-primary-500'}`} style={{ width: `${project.progress}%` }} />
                    </div>
                  </>
                )}
              </div>
              <div className="flex justify-end relative">
                {canManageProjects && (
                <button
                  data-project-menu-trigger="true"
                  onClick={(e) => handleMenuToggle(project.id, e)}
                  className="p-2 rounded-lg hover:bg-gray-200 text-gray-400 hover:text-gray-600 transition-colors"
                ><MoreVertical size={18} /></button>
                )}
                {openMenuId === project.id && menuPosition && createPortal(
                  <div
                    ref={dropdownRef}
                    style={{ position: 'fixed', top: menuPosition.top, left: menuPosition.left }}
                    className="w-56 bg-white rounded-xl shadow-xl border border-gray-100 py-1 z-[200] animate-in fade-in zoom-in-95"
                  >
                    {templateName === 'Propostas' && (
                      project.lost ? (
                        <button onClick={() => handleRestoreFromLost(project)} className="w-full flex items-center space-x-2 px-4 py-2.5 text-sm text-primary-600 hover:bg-primary-50 transition-colors border-b border-gray-100">
                          <RefreshCcw size={16} className="text-primary-600" /><span>Restaurar Proposta</span>
                        </button>
                      ) : (
                        <button onClick={() => handleMarkAsLost(project)} className="w-full flex items-center space-x-2 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors border-b border-gray-100">
                          <XCircle size={16} className="text-red-500" /><span>Marcar como Recusada</span>
                        </button>
                      )
                    )}
                    <button onClick={() => handleArchiveProject(project)} className="w-full flex items-center space-x-2 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors border-b border-gray-100">
                      {project.archived ? <RefreshCcw size={16} className="text-primary-600" /> : <Archive size={16} className="text-orange-600" />}
                      <span>{project.archived ? 'Desarquivar' : 'Arquivar'}</span>
                    </button>
                    {/* F-1 (V1-30): excluir é da gestão, o Gerente incluído */}
                    {canDeleteProjects && (showLost && templateName === 'Propostas' ? (
                      <button onClick={() => handleDeleteProject(project, true)} className="w-full flex items-center space-x-2 px-4 py-2.5 text-sm text-red-700 hover:bg-red-50 transition-colors font-semibold">
                        <Trash2 size={16} /><span>Excluir Permanentemente</span>
                      </button>
                    ) : (
                      <button onClick={() => handleDeleteProject(project, false)} className="w-full flex items-center space-x-2 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"><Trash2 size={16} /><span>Excluir</span></button>
                    ))}
                  </div>,
                  document.body
                )}
              </div>
            </div>
          );
        })}
      </div>
      </div>
    );
  };

  const proposalsCount = projects.filter(p => p.templateName === 'Propostas').length;
  const ongoingCount = projects.length - proposalsCount;

  return (<>{systemDialog}
    <div className="p-3 sm:p-6 space-y-4 sm:space-y-6">
      {/* Item 301 (parte 6): cabeçalho compacto no celular (abaixo de 768 px) — o título com o "+" redondo ao lado, Organizar
          e Ver Arquivados só com o ícone (o nome na dica e para leitores de tela), na mesma linha; a lista aparece já na
          primeira tela. No computador nada muda (o cabeçalho abaixo). */}
      <div className="md:hidden">
        <div className="flex items-center gap-2">
          <h1 className="min-w-0 truncate text-xl font-bold text-gray-800 flex items-center gap-2">
            {showArchived ? <><Archive size={20} className="shrink-0 text-gray-400" /> Arquivo</> : 'Projetos Ativos'}
          </h1>
          {canManageProjects && !showArchived && !isOrganizeMode && (
            <button
              onClick={() => setShowNewProjectModal(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-600 text-white shadow-sm hover:bg-primary-700"
              title="Novo Projeto"
              aria-label="Novo Projeto"
            >
              <Plus size={20} />
            </button>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            {canOrganize && !showArchived && (
              isOrganizeMode ? (
                <button onClick={handleSaveOrder} className="flex h-9 w-9 items-center justify-center rounded-lg border border-primary-600 bg-primary-600 text-white hover:bg-primary-700" title="Concluir a organização" aria-label="Concluir a organização">
                  <Check size={18} />
                </button>
              ) : (
                <button onClick={handleEnterOrganize} disabled={!templateOrderLoaded} className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-300 bg-white text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50" title={templateOrderLoaded ? 'Organizar' : 'A ordem salva dos grupos não carregou — recarregue a página para organizar'} aria-label="Organizar">
                  <LayoutGrid size={18} />
                </button>
              )
            )}
            {canManageProjects && (
              <button
                onClick={() => { setProjects([]); setLoading(true); setShowArchived(!showArchived); }}
                className={`flex h-9 w-9 items-center justify-center rounded-lg border ${showArchived ? 'border-gray-800 bg-gray-800 text-white' : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-50'}`}
                title={showArchived ? 'Voltar aos Ativos' : 'Ver Arquivados'}
                aria-label={showArchived ? 'Voltar aos Ativos' : 'Ver Arquivados'}
              >
                <Archive size={18} />
              </button>
            )}
          </div>
        </div>
        <p className="mt-0.5 text-sm text-gray-400">
          {showArchived
            ? `${projects.length} projeto${projects.length !== 1 ? 's' : ''} arquivados`
            : showLost
              ? `${projects.length} ${projects.length === 1 ? 'proposta recusada' : 'propostas recusadas'}`
            : proposalsCount > 0 && funnelEnabled
              ? `${ongoingCount} ${ongoingCount === 1 ? 'projeto' : 'projetos'} em andamento \u2022 ${proposalsCount} ${proposalsCount === 1 ? 'proposta' : 'propostas'}`
              : `${ongoingCount} ${ongoingCount === 1 ? 'projeto' : 'projetos'} em andamento`
          }
        </p>
      </div>

      {/* Item 280 (C-3): título e botões quebram linha no celular */}
      <div className="hidden md:flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            {showArchived ? <><Archive size={24} className="text-gray-400" /> Arquivo</> : 'Projetos Ativos'}
          </h1>
          <p className="text-gray-400 mt-1">
            {showArchived
              ? `${projects.length} projeto${projects.length !== 1 ? 's' : ''} arquivados`
              : showLost
                /* Item 266: na visão "Recusadas" (R5: antes "Perdidas") a lista só traz propostas recusadas (antes: "0 projetos em andamento • N propostas") */
                ? `${projects.length} ${projects.length === 1 ? 'proposta recusada' : 'propostas recusadas'}`
              : proposalsCount > 0 && funnelEnabled
                ? `${ongoingCount} ${ongoingCount === 1 ? 'projeto' : 'projetos'} em andamento \u2022 ${proposalsCount} ${proposalsCount === 1 ? 'proposta' : 'propostas'}`
                : `${ongoingCount} ${ongoingCount === 1 ? 'projeto' : 'projetos'} em andamento`
            }
          </p>
        </div>
        <div className="flex flex-wrap gap-2 sm:gap-3">
          {canOrganize && !showArchived && (
            isOrganizeMode ? (
              <button onClick={handleSaveOrder} className="px-4 py-2 rounded-lg transition-colors flex items-center gap-2 font-medium border bg-primary-600 text-white border-primary-600 hover:bg-primary-700">
                <Check size={18} /> Concluir
              </button>
            ) : (
              <button onClick={handleEnterOrganize} disabled={!templateOrderLoaded} title={templateOrderLoaded ? undefined : 'A ordem salva dos grupos não carregou — recarregue a página para organizar'} className="px-4 py-2 rounded-lg transition-colors flex items-center gap-2 font-medium border bg-white text-gray-600 border-gray-300 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed">
                <LayoutGrid size={18} /> Organizar
              </button>
            )
          )}
          {/* Item 266 (R6, BUG-34): trocar de visão limpa a lista e mostra o carregando (como o botão das perdidas) */}
          {canManageProjects && (
          <button onClick={() => { setProjects([]); setLoading(true); setShowArchived(!showArchived); }} className={`px-4 py-2 rounded-lg transition-colors flex items-center gap-2 font-medium border ${showArchived ? 'bg-gray-800 text-white border-gray-800' : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'}`}>
            <Archive size={18} /> {showArchived ? 'Voltar aos Ativos' : 'Ver Arquivados'}
          </button>
          )}
          {canManageProjects && !showArchived && !isOrganizeMode && (
            <button onClick={() => setShowNewProjectModal(true)} className="bg-primary-600 text-white px-4 py-2 rounded-lg hover:bg-primary-700 transition-colors flex items-center space-x-2 shadow-sm">
              <Plus size={20} /> <span>Novo Projeto</span>
            </button>
          )}
        </div>
      </div>

      {/* Item 301 (parte 6): no celular a busca ocupa a linha e "no fim / junto do template" divide a linha de baixo com o Ordenar */}
      <div className="flex flex-col md:flex-row gap-2 md:gap-4 bg-white p-3 md:p-4 rounded-xl shadow-sm border border-gray-100">
        <div className="flex-1 relative">
          <Search size={20} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
          <input type="text" placeholder="Buscar projetos..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500" />
        </div>

        <div className="flex items-center justify-between gap-2 md:justify-start md:gap-4">
        {!isOrganizeMode && (
          <AcompanhamentoPlacementToggle value={placement} onChange={handlePlacementChange} />
        )}

        <div className="relative" ref={sortMenuRef}>
          <button
            onClick={() => setIsSortMenuOpen(!isSortMenuOpen)}
            className="flex items-center space-x-2 px-4 py-2 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors text-gray-600 font-medium"
          >
            <ArrowUpDown size={18} />
            <span>Ordenar</span>
          </button>

          {isSortMenuOpen && (
            <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-xl border border-gray-100 py-1 z-50 animate-in fade-in zoom-in-95">
              <div className="px-4 py-2 text-xs font-bold text-gray-400 uppercase tracking-wider border-b border-gray-50 mb-1">Ordenar por</div>
              {[
                { id: 'date', label: 'Mais Recentes' },
                { id: 'priority', label: 'Prioridade' },
                { id: 'status', label: 'Etapa' },
                { id: 'progress', label: 'Progresso' },
                { id: 'name', label: 'Nome (A-Z)' },
              ].map((option) => (
                <button
                  key={option.id}
                  onClick={() => { handleSortChange(option.id as SortOption); setIsSortMenuOpen(false); }}
                  className={`w-full text-left px-4 py-2 text-sm flex items-center justify-between hover:bg-gray-50 ${sortBy === option.id ? 'text-primary-600 font-bold bg-primary-50' : 'text-gray-700'}`}
                >
                  <span>{option.label}</span>
                  {sortBy === option.id && <Check size={16} />}
                </button>
              ))}
            </div>
          )}
        </div>
        </div>
      </div>

      {loading && projects.length === 0 ? (
        <div className="flex items-center justify-center py-20"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-500"></div></div>
      ) : filteredProjects.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-12 text-center">
          <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4">{showArchived ? <Archive size={24} className="text-gray-400" /> : <Search size={24} className="text-gray-400" />}</div>
          <h3 className="text-lg font-medium text-gray-800 mb-2">
            {searchTerm
              ? 'Nenhum projeto encontrado'
              : showArchived
                ? 'Nenhum projeto arquivado'
                : showLost
                  ? 'Nenhuma proposta recusada encontrada'
                  : 'Nenhum projeto ativo'}
          </h3>
          {showLost && !showArchived && (
            <button onClick={() => setShowLost(false)} className="mt-4 px-4 py-2 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 transition">
              ← Voltar para Ativas
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          {/* Item 270 (R2b): team e member não veem o grupo Propostas (nem o filtro Ativas/Recusadas) */}
          {canManageProjects && funnelEnabled && proposalsGroup !== undefined && (
            <div className={`rounded-xl shadow-sm border overflow-visible ${showArchived ? 'bg-gray-50 border-gray-200' : showLost ? 'bg-red-50/30 border-red-100' : 'bg-white border-gray-200'}`}>
              <div className="w-full flex items-center justify-between p-4 border-b border-gray-200 rounded-t-xl">
                <div className="flex items-center gap-3 flex-1">
                  <div className="p-2 rounded-lg bg-gray-200 text-gray-600"><Layers size={20} /></div>
                  <h2 className="text-lg font-bold text-gray-800 uppercase tracking-wide">Propostas</h2>
                  <span className="bg-white px-2 py-0.5 rounded-full text-xs font-bold text-gray-500 border border-gray-200">{proposalsGroup.length}</span>
                </div>
                {!isOrganizeMode && (
                  <button onClick={() => toggleGroup('Propostas')} className="p-1 hover:bg-gray-100 rounded transition-colors">
                    {expandedGroups.includes('Propostas') ? <ChevronDown size={20} className="text-gray-400" /> : <ChevronRight size={20} className="text-gray-400" />}
                  </button>
                )}
              </div>
              {!showArchived && (
                <div className="flex items-center gap-1 px-5 py-2.5 border-b border-gray-100 bg-gray-50/60">
                  <button onClick={(e) => { e.stopPropagation(); setShowLost(false); }} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${!showLost ? 'bg-white text-gray-900 shadow-sm border border-gray-200' : 'text-gray-500 hover:text-gray-700'}`}>Ativas</button>
                  <button onClick={(e) => { e.stopPropagation(); setProjects([]); setLoading(true); setShowLost(true); }} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${showLost ? 'bg-red-50 text-red-600 shadow-sm border border-red-200' : 'text-gray-500 hover:text-gray-700'}`}><XCircle size={11} className="shrink-0" /> Recusadas</button>
                  {showLost && (
                    <button onClick={(e) => { e.stopPropagation(); setShowLost(false); }} className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-all">
                      ← Voltar para Ativas
                    </button>
                  )}
                </div>
              )}
              {renderGroupRows('Propostas', proposalsGroup)}
            </div>
          )}

          {!showLost && (
            <DragDropContext onDragEnd={handleOrganizeDragEnd}>
              <Droppable droppableId="template-groups" isDropDisabled={!isOrganizeMode}>
                {(provided) => (
                  <div className="space-y-8" ref={provided.innerRef} {...provided.droppableProps}>
                    {draggableEntries.map(([templateName, groupProjects], index) => {
                      if (groupProjects.length === 0) return null;
                      const isExpanded = expandedGroups.includes(templateName);
                      return (
                        <Draggable key={templateName} draggableId={templateName} index={index} isDragDisabled={!isOrganizeMode}>
                          {(dragProvided, dragSnapshot) => (
                            <div ref={dragProvided.innerRef} {...dragProvided.draggableProps} className={`rounded-xl shadow-sm border overflow-visible ${dragSnapshot.isDragging ? 'shadow-xl ring-2 ring-primary-300' : ''} ${showArchived ? 'bg-gray-50 border-gray-200' : 'bg-white border-gray-200'}`}>
                              <div className="w-full flex items-center justify-between p-4 border-b border-gray-200 rounded-t-xl">
                                <div className="flex items-center gap-3 flex-1">
                                  {isOrganizeMode && (
                                    <div {...dragProvided.dragHandleProps} className="cursor-grab active:cursor-grabbing text-gray-400 hover:text-gray-600 p-1">
                                      <GripVertical size={20} />
                                    </div>
                                  )}
                                  <div className="p-2 rounded-lg bg-gray-200 text-gray-600"><Layers size={20} /></div>
                                  <h2 className="text-lg font-bold text-gray-800 uppercase tracking-wide">{templateName}</h2>
                                  <span className="bg-white px-2 py-0.5 rounded-full text-xs font-bold text-gray-500 border border-gray-200">{groupProjects.length}</span>
                                  {isOrganizeMode && <span className="text-xs text-gray-400 italic ml-1">arraste para reordenar</span>}
                                </div>
                                {!isOrganizeMode && (
                                  <button onClick={() => toggleGroup(templateName)} className="p-1 hover:bg-gray-100 rounded transition-colors">
                                    {isExpanded ? <ChevronDown size={20} className="text-gray-400" /> : <ChevronRight size={20} className="text-gray-400" />}
                                  </button>
                                )}
                              </div>
                              {renderGroupRows(templateName, groupProjects)}
                            </div>
                          )}
                        </Draggable>
                      );
                    })}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            </DragDropContext>
          )}

          {!showLost && emObraGroup !== undefined && emObraGroup.length > 0 && (
            <div className="rounded-xl shadow-sm border overflow-visible bg-white border-primary-200">
              <div className="w-full flex items-center justify-between p-4 border-b border-primary-100 rounded-t-xl bg-primary-50/30">
                <div className="flex items-center gap-3 flex-1">
                  <div className="p-2 rounded-lg bg-primary-100 text-primary-600"><HardHat size={20} /></div>
                  {/* Item 266 (R4): rótulo "Acompanhamento"; o grupo (e o status gravado) continua 'Em Obra' */}
                  <h2 className="text-lg font-bold text-primary-700 uppercase tracking-wide">Acompanhamento</h2>
                  <span className="bg-white px-2 py-0.5 rounded-full text-xs font-bold text-primary-600 border border-primary-200">{emObraGroup.length}</span>
                </div>
                <button onClick={() => toggleGroup('Em Obra')} className="p-1 hover:bg-primary-100 rounded transition-colors">
                  {expandedGroups.includes('Em Obra') ? <ChevronDown size={20} className="text-primary-400" /> : <ChevronRight size={20} className="text-primary-400" />}
                </button>
              </div>
              {renderGroupRows('Em Obra', emObraGroup)}
            </div>
          )}

          {!showLost && semTemplateGroup !== undefined && semTemplateGroup.length > 0 && (
            <div className={`rounded-xl shadow-sm border overflow-visible ${showArchived ? 'bg-gray-50 border-gray-200' : 'bg-white border-gray-200'}`}>
              <div className="w-full flex items-center justify-between p-4 border-b border-gray-200 rounded-t-xl">
                <div className="flex items-center gap-3 flex-1">
                  <div className="p-2 rounded-lg bg-gray-200 text-gray-600"><Layers size={20} /></div>
                  <h2 className="text-lg font-bold text-gray-800 uppercase tracking-wide">Sem Template</h2>
                  <span className="bg-white px-2 py-0.5 rounded-full text-xs font-bold text-gray-500 border border-gray-200">{semTemplateGroup.length}</span>
                </div>
                {!isOrganizeMode && (
                  <button onClick={() => toggleGroup('Sem Template')} className="p-1 hover:bg-gray-100 rounded transition-colors">
                    {expandedGroups.includes('Sem Template') ? <ChevronDown size={20} className="text-gray-400" /> : <ChevronRight size={20} className="text-gray-400" />}
                  </button>
                )}
              </div>
              {renderGroupRows('Sem Template', semTemplateGroup)}
            </div>
          )}
        </div>
      )}

      <NewProjectModal isOpen={showNewProjectModal} onClose={() => setShowNewProjectModal(false)} onSuccess={handleProjectCreated} onCreated={(id) => openFromHere(`/projects/${id}?tab=processos`)} />
    </div>
  </>);
};

export default Projects;