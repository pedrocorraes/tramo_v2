import React, { useState, useEffect, useRef } from 'react';
import { taskDayKey, localISODate, moveTaskStampToDay } from '../../utils/dateOnly.ts';
import { useIsDark } from '../../hooks/useIsDark.ts';
import { useHeaderLayout } from '../../hooks/useHeaderLayout.ts';
import { changedFields } from '../../utils/changedFields.ts';
import { managementLabels } from '../../utils/roleLabels.ts';
import { useRoleLabels } from '../../contexts/RoleLabelsContext.tsx';
import { useSystemDialog } from '../../hooks/useSystemDialog.tsx';
import type { SetURLSearchParams } from 'react-router-dom';
import {
  ArrowLeft, Edit, User, Users, Heart, MapPin, FileText, Eye,
  List, LayoutGrid, Plus, Save, X, CalendarRange, Clock,
  Phone, Mail, MessageSquare, Calendar, DollarSign, Layout,
  Lock, Unlock, AlertTriangle, HardHat, Layers, Folder, UserPlus, BookOpen, History, RotateCcw, CheckCircle2, Cake, Receipt
} from 'lucide-react';
import { memberAge, memberBirthLabel } from '../../utils/projectMembers.ts';
import { formatDayMonth } from '../../services/clientPrivateService.ts';
import * as LucideIcons from 'lucide-react';
import ProjectConstructionTracker from './ProjectConstructionTracker';
import ProjectFilesTab from './files/ProjectFilesTab';
import ProjectGuestsModal from './ProjectGuestsModal';
import ProjectTeamModal from './ProjectTeamModal.tsx';
import ProjectBriefingStartModal, { type BriefingCopyOptions } from './modals/ProjectBriefingStartModal.tsx';
import { briefingCopyCandidates, buildBriefingCopy, type BriefingCopyCandidate } from '../../utils/briefingCopy.ts';
import ProjectCotacoesTab from './cotacoes/ProjectCotacoesTab.tsx';
import { useProjectAccess } from '../../hooks/useProjectAccess.ts';
import { usePlan } from '../../contexts/PlanContext.tsx';

import { briefingService, BriefingRecord } from '../../services/briefingService';
import { templateService } from '../../services/templateService';
import { projectTaskService } from '../../services/projectTaskService';
import { projectLifecycleService, OpenRecolhimento, ReaberturaResult } from '../../services/projectLifecycleService.ts';
import { taskOverviewService } from '../../services/taskOverviewService.ts';
import { useUserRole } from '../../hooks/useUserRole';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import ProjectReferencesCard from './references/ProjectReferencesCard';
import ProjectItemsCard from './items/ProjectItemsCard';

import ProjectProcessBoard from './ProjectProcessBoard';
import ProjectTaskList from './ProjectTaskList';
import TaskDetailsModal from './modals/TaskDetailsModal';
import ProjectMeetingMinutes from './ProjectMeetingMinutes';
import ProjectFinanceModal from './modals/ProjectFinanceModal';
import ProjectTimeDashboard from './ProjectTimeDashboard';
import ProjectActivityFeed from './ProjectActivityFeed';
import { Protect } from '../auth/Protect';

import { Gantt, Task, ViewMode } from 'gantt-task-react';
import "gantt-task-react/dist/index.css";
import ScheduleTimeline, { ScheduleLegend, ScheduleDateNav } from '../schedule/ScheduleTimeline.tsx';
import PageLink from '../ui/PageLink.tsx';
import { canOpenClientPageRule } from '../../utils/projectAccess.ts';
import { scheduleService } from '../../services/scheduleService.ts';
import { buildRealizedByTask } from '../../utils/realizedSegments.ts';
import { buildTaskRow, rowStart, rowSpan, stepScheduleDate, type ScheduleTaskRow, type ScheduleView } from '../../utils/scheduleRows.ts';

// Item 301 (parte 4a, decisão do Pedro): o Cronograma do PROJETO é SÓ LEITURA, como o Cronograma Geral — o clique abre a
// janela da tarefa, e ele mostra o planejado (barra clara) e o realizado pelas horas lançadas (barra cheia), pela linha do
// tempo própria (components/schedule/ScheduleTimeline). O Gantt EDITÁVEL da biblioteca (arrastar barras: loadGanttTasks,
// handleGanttDateChange, "Modo Leitura / Edição Liberada", as tarefas sem data no modo edição) fica ADORMECIDO — desligado
// por esta constante, não apagado — para ser corrigido e religado no futuro (o arrasto mexe nas datas reais sem pedir
// confirmação e a biblioteca não desenha o realizado). Religar = trocar para true; nada mais muda.
const GANTT_EDIT_ENABLED = false;

/** A escala da linha do tempo pela escala escolhida (os mesmos botões Dia / Semana / Mês) */
const scheduleViewOf = (m: ViewMode): ScheduleView => (m === ViewMode.Day ? 'day' : m === ViewMode.Week ? 'week' : 'month');
const DAY_MS = 24 * 60 * 60 * 1000;
const todayMidnight = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

const c = String.fromCharCode;
const TXT_GANTT_EDICAO_LIBERADA = 'Edi' + c(231) + c(227) + 'o Liberada';
const TXT_GANTT_MODO_LEITURA = 'Modo Leitura';
const TXT_GANTT_ATENCAO = 'Aten' + c(231) + c(227) + 'o:';
const TXT_GANTT_BANNER = 'Voc' + c(234) + ' est' + c(225) + ' no modo de edi' + c(231) + c(227) + 'o. Arrastar as tarefas altera os prazos reais.';
const TXT_GANTT_MODO_VISUALIZACAO = '* Modo visualiza' + c(231) + c(227) + 'o.';
// Item 266 (R4): "Concluir Projeto" vira "Recolher para acompanhamento" — o valor gravado continua 'Em Obra'
// e a tela mostra "Acompanhamento". Recolher e reabrir passam pelas funções do banco (Bloco G).
const TXT_ACOMPANHAMENTO = 'Acompanhamento';
const TXT_RECOLHER = 'Recolher para acompanhamento';
const TXT_RECOLHER_TITLE = 'Recolher para acompanhamento?';
const TXT_RECOLHER_BODY_1 = 'As etapas do projeto ficam recolhidas ' + c(8212) + ' s' + c(243) + ' a Geral continua aberta, para as tarefas do acompanhamento.';
const TXT_RECOLHER_BODY_2 = 'Voc' + c(234) + ' poder' + c(225) + ' desfazer isso ao reabrir o projeto.';
// Item 266 (R4b): os nomes das tarefas que o recolher vai concluir (até 8) e o resto contado
const RECOLHER_MAX_NOMES = 8;
const txtEMais = (n: number) => n === 1 ? 'e mais 1 tarefa' : 'e mais ' + n + ' tarefas';
const TXT_RECOLHER_SEM_PENDENTES = 'Todas as tarefas das etapas est' + c(227) + 'o conclu' + c(237) + 'das. Passar o projeto para Acompanhamento?';
const txtRecolherPendentes = (n: number) => n === 1
  ? 'H' + c(225) + ' 1 tarefa aberta nas etapas. Concluir e passar para Acompanhamento?'
  : 'H' + c(225) + ' ' + n + ' tarefas abertas nas etapas. Concluir todas e passar para Acompanhamento?';
const TXT_CONCLUIR_E_RECOLHER = 'Concluir e recolher';
const TXT_RECOLHER_CONFIRMA = 'Recolher';
const TXT_REABRIR_PROJETO = 'Reabrir projeto';
const TXT_REABRIR_TITLE = 'Reabrir projeto?';
const TXT_REABRIR_BODY = 'O projeto volta para Em Andamento e as etapas voltam a aparecer. As tarefas ficam como est' + c(227) + 'o.';
const TXT_REABRIR_CONFIRMA = 'Reabrir';
// Item 266 (R4b, Bloco J): devolver ao status anterior as tarefas que o último recolhimento concluiu
const txtReabrirPergunta = (n: number) => n === 1
  ? '1 tarefa foi conclu' + c(237) + 'da automaticamente quando o projeto foi recolhido. O que fazer com ela?'
  : n + ' tarefas foram conclu' + c(237) + 'das automaticamente quando o projeto foi recolhido. O que fazer com elas?';
const TXT_DEVOLVER = 'Devolver ao status anterior';
const TXT_MANTER = 'Manter conclu' + c(237) + 'das';
const txtDevolvidas = (n: number) => n === 0
  ? 'Nenhuma tarefa voltou ao status anterior.'
  : n === 1 ? '1 tarefa voltou ao status anterior.' : n + ' tarefas voltaram ao status anterior.';
const txtPuladas = (n: number) => n === 1
  ? '1 tarefa ficou como est' + c(225) + ', porque foi alterada depois do recolhimento.'
  : n + ' tarefas ficaram como est' + c(227) + 'o, porque foram alteradas depois do recolhimento.';
const TXT_TUDO_CONCLUIDO = 'Todas as etapas conclu' + c(237) + 'das ' + c(8212) + ' recolher para acompanhamento?';

const CustomTaskListHeader: React.FC<{ headerHeight: number; rowWidth: string; fontFamily: string; fontSize: string; }> = ({ headerHeight, fontFamily, fontSize, rowWidth }) => {
  return (
    <div className="flex items-center border-b border-r border-gray-200 bg-gray-50" style={{ fontFamily, fontSize, height: headerHeight, width: rowWidth }}>
      <div className="flex-1 pl-4 text-xs font-bold uppercase text-gray-500">Tarefa</div>
      <div className="w-20 border-l border-gray-100 text-center text-xs font-bold uppercase text-gray-500">Início</div>
      <div className="w-20 border-l border-gray-100 text-center text-xs font-bold uppercase text-gray-500">Fim</div>
    </div>
  );
};

const CustomTaskListTable: React.FC<{ rowHeight: number; rowWidth: string; tasks: Task[]; fontFamily: string; fontSize: string; onExpanderClick: (task: Task) => void; }> = ({ rowHeight, rowWidth, tasks, fontFamily, fontSize }) => {
  return (
    <div style={{ fontFamily, fontSize, width: rowWidth }}>
      {tasks.map(t => (
        <div key={t.id} className="flex items-center border-b border-r border-gray-200 bg-white" style={{ height: rowHeight, width: rowWidth }}>
          <div className="flex-1 truncate pl-4 text-[13px] font-medium text-gray-800" title={t.name}>
            {t.name}
          </div>
          <div className="w-20 border-l border-gray-100 text-center font-mono text-[11px] text-gray-500">
            {t.start.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
          </div>
          <div className="w-20 border-l border-gray-100 text-center font-mono text-[11px] text-gray-500">
            {t.end.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
          </div>
        </div>
      ))}
    </div>
  );
};

interface TeamMember { nome: string; relacao: string; ocupacao?: string; dataNascimento?: string; email?: string; telefone?: string; cpf?: string; rg?: string; observacoes?: string; }
interface Pet { nome: string; tipo: string; necessidadesEspeciais?: string; }
interface EnderecoObra { cep?: string; logradouro?: string; numero?: string; complemento?: string; bairro?: string; cidade?: string; estado?: string; }
interface Client {
  id: string; name: string; email: string; phone: string;
  projects: number; status: string; fullData?: any;
  subtitle?: string; document?: string; cpf?: string; cnpj?: string;
  rg?: string; data_nascimento?: string | null; ocupacao?: string;
  /** Bloco 36: o dia e o mês vêm para quem lê o cliente; `data_nascimento` (com o ano) só para a gestão */
  birth_day?: number | null; birth_month?: number | null;
  tipo_pessoa?: string;
  rua?: string; numero?: string; complemento?: string;
  bairro?: string; cidade?: string; estado?: string; cep?: string;
}
interface Project { id: string; nome_project: string; client_id: string; clienteName?: string; tipo_project?: string; status: string; progress: number | null; budget: number; expected_margin?: number | null; start_date?: string | null; team?: number; observacoes_contratante?: string; team_members?: TeamMember[]; pets?: Pet[]; endereco_obra?: EnderecoObra; created_at: string; categoria?: { id: string; name: string; icone: string; cor: string; }; }

interface ProjectDetailsProps {
  project: Project;
  client?: Client;
  isEditMode: boolean;
  onBack?: () => void;
  onEdit: () => void;
  onSave: (projectData: any) => void;
  onCancelEdit: () => void;
  onViewBriefing?: (briefingId: string) => void;
  /** Item 270 (Q-270.12): "Criar briefing" — a página abre o formulário do modelo escolhido ligado a este projeto */
  onCreateBriefing?: (templateId: string, templateName: string) => void;
  showFinancials: boolean;
  onApplyTemplate?: () => void;
  onApplyConstructionTemplate?: () => void;
  trackerRefreshKey?: number;
  projectStatus?: string;
  /** Item 266 (R4): depois de recolher ou reabrir, a página recarrega o projeto (status e progresso novos) */
  onLifecycleChanged?: () => void;
  searchParams?: URLSearchParams;
  setSearchParams?: SetURLSearchParams;
  onMarginUpdated?: (newValue: number | null) => void;
}

const maskPhone = (v: string) => v ? v.replace(/\D/g, '').replace(/^(\d{2})(\d)/g, '($1) $2').replace(/(\d)(\d{4})$/, '$1-$2') : '';
const maskCPF = (v: string) => v ? v.replace(/\D/g, '').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})/, '$1-$2').replace(/(-\d{2})\d+?$/, '$1') : '';
const maskRG = (v: string) => v ? v.replace(/\D/g, '').replace(/(\d{2})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1})$/, '$1-$2') : '';

// Item 271.16 (#58): projects.start_date é timestamptz com a meia-noite de São Paulo (Item 265); a tela mostra e
// edita só a data, no fuso de São Paulo
const startDateToInput = (iso?: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
};
const startDateToDisplay = (iso?: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
};

// Item 274.12: o formulário do cliente como ele abre — serve para saber o que mudou ao salvar
const buildClientForm = (client: any) => ({
  name: client?.name || '',
  email: client?.email || '',
  phone: client?.phone || '',
  ocupacao: client?.ocupacao || '',
  cpf: client?.cpf || '',
  rg: client?.rg || '',
  dataNascimento: client?.data_nascimento ? client.data_nascimento.split('T')[0] : '',
  endereco: {
    logradouro: client?.rua || '',
    numero: client?.numero || '',
    complemento: client?.complemento || '',
    bairro: client?.bairro || '',
    cidade: client?.cidade || '',
    estado: client?.estado || '',
    cep: client?.cep || '',
  },
});

const ProjectDetailsView: React.FC<ProjectDetailsProps> = ({
  project, client, isEditMode, onBack, onEdit, onSave, onCancelEdit, onViewBriefing, onCreateBriefing,
  showFinancials, onApplyTemplate, onApplyConstructionTemplate, trackerRefreshKey = 0,
  projectStatus, onLifecycleChanged,
  searchParams, setSearchParams,
  onMarginUpdated,
}) => {
  const isDark = useIsDark(); // A-6: a faixa de hoje do Gantt embutido no escuro
  // Item 297: o arranjo do topo sai das larguras (topo, abas, botões), nunca do tamanho do nome
  const headerRef = useRef<HTMLDivElement>(null);
  const headerTabsRef = useRef<HTMLDivElement>(null);
  const headerActionsRef = useRef<HTMLDivElement>(null);
  const headerLinesRef = useRef<HTMLDivElement>(null);
  const headerLayout = useHeaderLayout(headerLinesRef, headerActionsRef, headerTabsRef);
  // â”€â”€ Tab state (URL-persisted) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Item 305, Bloco 43: a aba 'cotacoes' — os orçamentos de fornecedores da obra (ProjectCotacoesTab). Só a gestão a vê
  // (o banco também só deixa a gestão ler); quem não pode e chega pelo endereço cai em Processos.
  type MainTab = 'processos' | 'documentos' | 'obra' | 'arquivos' | 'cotacoes';
  type TaskViewMode = 'list' | 'board' | 'gantt' | 'hours' | 'history';
  const requestedTab = (searchParams?.get('tab') as MainTab) || 'processos';
  const taskViewMode = (searchParams?.get('view') as TaskViewMode) || 'list';
  const setTab = (tab: MainTab) => {
    if (setSearchParams) setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.set('tab', tab);
      return next;
    }, { replace: true });
  };
  const setTaskViewMode = (view: TaskViewMode) => {
    if (setSearchParams) setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.set('view', view);
      return next;
    }, { replace: true });
  };
  const role = useUserRole();
  // Item 306 (decisão do Pedro de 07/11/2026, no lugar da Q-270.2): "Editar Projeto" — owner/admin/manager e o team
  // (Coordenador), em qualquer projeto do escritório a que ele chega. Para o Coordenador, os dados do cliente ficam só para
  // leitura (V1-30b: só a gestão grava cliente) e o Valor Contratado não vai (Bloco 8 do Item 305; o formulário não o
  // mostra); arquivar, perdido, ciclo, funil, categoria, margem e modelo são ações da gestão fora deste formulário.
  const isManagerPlusRole = ['owner', 'admin', 'manager'].includes(role || '');
  const activeTab: MainTab = requestedTab === 'cotacoes' && !isManagerPlusRole ? 'processos' : requestedTab;
  const canEditProject = isManagerPlusRole || role === 'team';
  const canEditClientData = isManagerPlusRole;
  // Bloco 36 (V1-05 parte 2): para quem não é da gestão o banco entrega só o dia e o mês do nascimento do cliente
  const clientBirthDayMonth = formatDayMonth(client?.birth_day, client?.birth_month);
  const canManageLifecycle = ['owner', 'admin', 'manager'].includes(role || ''); // Item 266 (R4, D5): recolher e reabrir
  const isMember = role === 'member';
  // Item 303 (achado 4): vindo de "Abrir o projeto" na janela "Este projeto não pode ser excluído" (?recolher=1), o botão
  // "Recolher para acompanhamento" aparece destacado por alguns segundos; o pedido sai do endereço logo depois
  const recolherRef = useRef<HTMLButtonElement>(null);
  const [destacarRecolher, setDestacarRecolher] = useState(false);
  const pediuRecolher = searchParams?.get('recolher') === '1';
  useEffect(() => {
    if (!pediuRecolher) return;
    setDestacarRecolher(true);
    if (setSearchParams) setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.delete('recolher');
      return next;
    }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pediuRecolher]);
  useEffect(() => {
    if (!destacarRecolher) return;
    const scroll = window.setTimeout(() => recolherRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' }), 300);
    const fim = window.setTimeout(() => setDestacarRecolher(false), 6000);
    return () => { window.clearTimeout(scroll); window.clearTimeout(fim); };
  }, [destacarRecolher]);
  const { user } = useAuth();
  const officeId = user?.office_id || '';
  const { primaryColor } = useTheme();

  // Guest access modal
  const [isGuestsModalOpen, setIsGuestsModalOpen] = useState(false);
  // Item 274.13: avisos e confirmações pela janela do sistema (no lugar do alert/confirm do navegador)
  const { alert: systemAlert, dialog: systemDialog } = useSystemDialog();
  const canManageGuests = ['owner', 'admin', 'manager'].includes(role || '');
  // R6 (ajustes do Ralph, 09/11/2026): a dica do "+ Equipe" com os nomes dos papéis em vigor no escritório
  const { plural: rolePluralOf } = useRoleLabels();
  // Item 270 (#65): "+ Equipe" (antes "Add Equipe"; manager+) — quem está na equipe edita tarefas, fases, atas e obra
  // deste projeto; o cronograma (modo edição) segue a mesma regra
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const projectAccess = useProjectAccess(project.id);
  const canEditSchedule = projectAccess.canWorkOnProject;
  // Item 270 (Q-270.12): "Criar briefing" no card Briefings — owner/admin/manager sempre; o team em qualquer projeto a que
  // chega (Item 306 — antes, Item 292 (c), só na equipe); o member nunca (mesmo na equipe). A mesma regra do "Editar" do
  // briefing (useProjectAccess.canEditBriefing). Item 302 (Parte 1): um briefing por projeto — o botão só aparece quando o
  // projeto ainda não tem nenhum (a lista é declarada abaixo; a conferência fica no uso)
  const canCreateBriefing = !!onCreateBriefing && projectAccess.canEditBriefing;
  const [isBriefingStartOpen, setIsBriefingStartOpen] = useState(false);
  // Item 3 (12/2026): "Copiar o briefing de outro projeto deste cliente" — a lista (os briefings do escritório filtrados
  // pelo cliente, utils/briefingCopy.ts) é lida ao abrir a janela; projeto sem cliente = a opção não aparece (null)
  const [briefingCopyOptions, setBriefingCopyOptions] = useState<BriefingCopyOptions | null>(null);
  const [isCopyingBriefing, setIsCopyingBriefing] = useState(false);

  // Item 266 (R1): o "Editar Projeto" não envia status nem progresso (o status muda pelas ações do projeto; o progresso, pelo banco)
  const [formData, setFormData] = useState({ nome_project: project.nome_project, budget: project.budget, start_date: startDateToInput(project.start_date), observacoes_contratante: project.observacoes_contratante || '', team_members: (project.team_members || []) as TeamMember[], pets: (project.pets || []) as Pet[], endereco_obra: project.endereco_obra || {} });
  const [clientData, setClientData] = useState(() => buildClientForm(client));

  const [briefings, setBriefings] = useState<BriefingRecord[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const { has: planHas } = usePlan(); // Item 276.3
  const [isLoadingBriefings, setIsLoadingBriefings] = useState(false);

  const [ganttTasks, setGanttTasks] = useState<Task[]>([]);
  // Item 300 (R4-19): o agendamento gravado de cada barra, para o arrasto mudar o dia sem perder a hora
  const ganttStampsRef = useRef<Map<string, { start_date: string | null; due_date: string | null }>>(new Map());
  const [ganttViewMode, setGanttViewMode] = useState<ViewMode>(ViewMode.Month);
  const [isGanttEditMode, setIsGanttEditMode] = useState(false); // Estado de ediÃ§Ã£o do Gantt
  // Item 301 (parte 4): a linha do tempo só leitura — as linhas e o estado da leitura
  const [scheduleRows, setScheduleRows] = useState<ScheduleTaskRow[]>([]);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  // Item 303 (sugestão 5): "◀ Hoje ▶" do Cronograma Geral — a data vista; a aba abre em hoje, como antes
  const [scheduleDate, setScheduleDate] = useState<Date>(todayMidnight);

  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<any>(null);
  const [targetColumnId, setTargetColumnId] = useState<string | null>(null);
  const [taskListRefreshKey, setTaskListRefreshKey] = useState(0);
  const [isFinanceModalOpen, setIsFinanceModalOpen] = useState(false);
  const [isEmObraModalOpen, setIsEmObraModalOpen] = useState(false);
  const [emObraPendingCount, setEmObraPendingCount] = useState<number | null>(null);
  const [emObraPendingNames, setEmObraPendingNames] = useState<string[]>([]); // Item 266 (R4b)
  const [isLoadingEmObra, setIsLoadingEmObra] = useState(false);
  // Item 266 (R4): reabrir, e o envio/erro das funções do banco
  const [isReabrirModalOpen, setIsReabrirModalOpen] = useState(false);
  const [isLifecycleSubmitting, setIsLifecycleSubmitting] = useState(false);
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);
  // Item 266 (R4b, Bloco J): o último recolhimento (para perguntar o que fazer com as tarefas) e o resultado
  const [reabrirCiclo, setReabrirCiclo] = useState<OpenRecolhimento | null>(null);
  const [isLoadingReabrir, setIsLoadingReabrir] = useState(false);
  const [reabrirResult, setReabrirResult] = useState<ReaberturaResult | null>(null);

  const [newMember, setNewMember] = useState<TeamMember>({ nome: '', relacao: '', ocupacao: '', email: '', telefone: '', cpf: '', rg: '', dataNascimento: '', observacoes: '' });
  const [newPet, setNewPet] = useState<Pet>({ nome: '', tipo: '', necessidadesEspeciais: '' });

  useEffect(() => { loadBriefingsAndTemplates(); }, [project.id]);
  useEffect(() => {
    setFormData({ nome_project: project.nome_project, budget: project.budget, start_date: startDateToInput(project.start_date), observacoes_contratante: project.observacoes_contratante || '', team_members: project.team_members || [], pets: project.pets || [], endereco_obra: project.endereco_obra || {} }); setClientData({
      name: client?.name || '',
      email: client?.email || '',
      phone: client?.phone || '',
      ocupacao: client?.ocupacao || '',
      cpf: client?.cpf || '',
      rg: client?.rg || '',
      dataNascimento: client?.data_nascimento ? client.data_nascimento.split('T')[0] : '',
      endereco: {
        logradouro: client?.rua || '',
        numero: client?.numero || '',
        complemento: client?.complemento || '',
        bairro: client?.bairro || '',
        cidade: client?.cidade || '',
        estado: client?.estado || '',
        cep: client?.cep || '',
      },
    });
  }, [project, isEditMode, client]);
  useEffect(() => { if (taskViewMode === 'gantt') reloadSchedule(); }, [taskViewMode, project.id, canEditSchedule, isGanttEditMode]);
  useEffect(() => { if (activeTab === 'processos' && taskViewMode === 'gantt') setScheduleDate(todayMidnight()); }, [activeTab, taskViewMode, project.id]);

  const getTaskColor = (status: string, completed: boolean) => {
    if (completed || status === 'done') return '#00c875';
    if (status === 'stuck') return '#e2445c';
    if (status === 'doing' || status === 'in_progress') return '#fdab3d';
    if (status === 'review') return '#0073ea';
    return '#c4c4c4';
  };

  // Item 301 (parte 4): as tarefas do projeto e as horas lançadas nelas → planejado e realizado de cada uma
  const loadScheduleRows = async () => {
    setScheduleLoading(true);
    const tasksRes = await scheduleService.getProjectTasks(project.id);
    if (!tasksRes.success) { setScheduleError(tasksRes.error); setScheduleLoading(false); return; }
    const logsRes = await scheduleService.getLogsForTasks(tasksRes.data.map((t) => t.id));
    if (!logsRes.success) { setScheduleError(logsRes.error); setScheduleLoading(false); return; }
    const realized = buildRealizedByTask(logsRes.data);
    // entram as agendadas, as concluídas (a marca) e as que têm horas lançadas mesmo sem agendamento
    setScheduleRows(
      tasksRes.data
        .map((t) => buildTaskRow(t, realized.get(t.id)))
        .filter((r) => r.plannedStart || r.realized || (r.done && r.doneAt))
        .sort((a, b) => rowStart(a) - rowStart(b)),
    );
    setScheduleError(null);
    setScheduleLoading(false);
  };
  // Item 301 (parte 4a): o editável só com GANTT_EDIT_ENABLED
  const reloadSchedule = () => (GANTT_EDIT_ENABLED ? loadGanttTasks() : loadScheduleRows());
  // o período da linha do tempo: tudo o que as tarefas desenham, hoje e a data vista (◀ ▶ além do projeto), com folga
  // dos dois lados
  const scheduleRange = (() => {
    const today = todayMidnight();
    let a = Math.min(today.getTime(), scheduleDate.getTime());
    let b = Math.max(today.getTime(), scheduleDate.getTime()) + DAY_MS;
    scheduleRows.forEach((r) => { const sp = rowSpan(r); if (sp) { a = Math.min(a, sp.start); b = Math.max(b, sp.end); } });
    const from = new Date(a); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - 7);
    const to = new Date(b); to.setHours(0, 0, 0, 0); to.setDate(to.getDate() + 15);
    if (ganttViewMode === ViewMode.Month) { from.setDate(1); to.setMonth(to.getMonth() + 1, 1); }
    return { from, to };
  })();
  const stepScheduleView = (direction: -1 | 1) => setScheduleDate(prev => stepScheduleDate(prev, scheduleViewOf(ganttViewMode), direction));
  // "Hoje" de novo depois de rolar à mão: a data muda 1 ms para a linha do tempo rolar outra vez (como no Cronograma Geral)
  const scheduleToday = () => setScheduleDate(prev => {
    const t = todayMidnight();
    return prev.getTime() === t.getTime() ? new Date(t.getTime() + 1) : t;
  });
  const openScheduleTask = async (taskId: string) => {
    const res = await scheduleService.getTask(taskId);
    if (res.success) { setSelectedTask(res.data); setIsTaskModalOpen(true); }
    else await systemAlert(res.error);
  };

  const loadGanttTasks = async () => {
    const ganttRes = await taskOverviewService.getGanttTasks({ projectId: project.id, requireDueDate: false, includePendingNoDate: isGanttEditMode });
    const pendingNoDateData: any[] = ganttRes.data?.pendingNoDate || [];

    if (ganttRes.success && ganttRes.data) {
      const dbTasks = ganttRes.data.scheduled;
      ganttStampsRef.current = new Map([...dbTasks, ...pendingNoDateData].map((t: any) => [t.id, { start_date: t.start_date ?? null, due_date: t.due_date ?? null }]));
      const allCompletedNoDate = ganttRes.data.completedNoDate;
      const resolveTaskDate = (t: any): Date => new Date(t.completed_at || t.created_at);
      const sortedDbTasks = dbTasks.sort((a: any, b: any) =>
        new Date(a.start_date).getTime() - new Date(b.start_date).getTime()
      );
      allCompletedNoDate.sort((a: any, b: any) => resolveTaskDate(a).getTime() - resolveTaskDate(b).getTime());

      const tasks: Task[] = sortedDbTasks.map((t: any) => {
        // Item 283.3: o dia de calendário da tarefa ("Dia todo" = o dia gravado; com hora = o dia local)
        const startString = taskDayKey(t.start_date);
        const endString = t.due_date ? taskDayKey(t.due_date) : startString;
        const startDate = new Date(startString + 'T00:00:00');
        const endDate = new Date(endString + 'T23:59:59');
        const color = getTaskColor(t.status || t.task_status, t.completed);

        return {
          start: startDate,
          end: endDate,
          name: t.content,
          id: t.id,
          type: 'task',
          progress: t.completed ? 100 : 0,
          isDisabled: !isGanttEditMode || !canEditSchedule,
          styles: { progressColor: color, progressSelectedColor: color, backgroundColor: color, backgroundSelectedColor: color, barCornerRadius: 4, barFill: 70 }
        };
      });
      const completedChildren: Task[] = allCompletedNoDate.map((t: any) => {
        const resolved = resolveTaskDate(t);
        const endDate = new Date(resolved);
        endDate.setHours(23, 59, 59, 999);
        return {
          start: resolved,
          end: endDate,
          name: t.content,
          id: t.id,
          type: 'task',
          progress: 100,
          isDisabled: true,
          styles: {
            progressColor: '#00c875',
            progressSelectedColor: '#00c875',
            backgroundColor: '#00c875',
            backgroundSelectedColor: '#00c875',
            barCornerRadius: 4,
            barFill: 70
          },
          // @ts-ignore
          alwaysDisabled: true,
          // @ts-ignore
          originalStatus: 'done'
        };
      });
      const pendingNoDateTasks: Task[] = pendingNoDateData
        .sort((a: any, b: any) => (a.order_index ?? 0) - (b.order_index ?? 0))
        .map((t: any) => {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const endDate = new Date(today);
          endDate.setHours(23, 59, 59, 999);
          const color = getTaskColor(t.status || t.task_status, t.completed);
          return {
            start: today,
            end: endDate,
            name: t.content,
            id: t.id,
            type: 'task',
            progress: 0,
            isDisabled: false,
            styles: { progressColor: color, progressSelectedColor: color, backgroundColor: color, backgroundSelectedColor: color, barCornerRadius: 4, barFill: 70 }
          };
        });
      const allTasks = [...tasks, ...completedChildren, ...pendingNoDateTasks];
      allTasks.sort((a, b) => a.start.getTime() - b.start.getTime());
      setGanttTasks(allTasks);
    }
  };

  const handleGanttDateChange = async (task: Task) => {
    if (!canEditSchedule || !isGanttEditMode) return; // SeguranÃ§a na movimentaÃ§Ã£o
    setGanttTasks(prev => prev.map(t => (t.id === task.id ? task : t)));
    try {
      // Item 300 (R4-19): a barra é por dia; o que muda é o DIA — a hora gravada fica (antes ia só o dia e a tarefa com
      // hora virava "Dia todo"). Sem fim gravado, o fim só é gravado se a barra passou a ocupar mais de um dia.
      // a biblioteca não encaixa no dia: cada ponta vai para o dia mais próximo (meio-dia como corte) — senão alguns pixels
      // a mais levavam o fim para o dia seguinte
      const HALF_DAY = 12 * 60 * 60 * 1000;
      const startKey = localISODate(new Date(task.start.getTime() + HALF_DAY));
      const endKeyRaw = localISODate(new Date(task.end.getTime() - HALF_DAY));
      const endKey = endKeyRaw < startKey ? startKey : endKeyRaw;
      const orig = ganttStampsRef.current.get(task.id);
      const start_date = moveTaskStampToDay(orig?.start_date, startKey);
      const due_date = orig?.due_date
        ? moveTaskStampToDay(orig.due_date, endKey)
        : endKey !== startKey || !orig ? endKey : undefined;
      const result = await projectTaskService.updateTask(task.id, { start_date, ...(due_date !== undefined ? { due_date } : {}) });
      if (result.success) ganttStampsRef.current.set(task.id, { start_date, due_date: due_date ?? orig?.due_date ?? null });
      if (!result.success) {
        await systemAlert(result.error || 'Não foi possível mudar o prazo.');
        loadGanttTasks();
      }
    } catch (error: any) {
      console.error("Erro ao atualizar data:", error);
      await systemAlert(error?.message || 'Não foi possível mudar o prazo.'); // Item 274.14 (A19)
      loadGanttTasks();
    }
  };

  const handleGanttDoubleClick = async (task: Task) => {
    const res = await projectTaskService.getTaskById(task.id);
    if (res.success && res.data) { setSelectedTask(res.data); setIsTaskModalOpen(true); }
  };

  const loadBriefingsAndTemplates = async () => {
    setIsLoadingBriefings(true);
    try {
      const [briefingRes, templateRes] = await Promise.all([briefingService.getBriefingsByProject(project.id), templateService.getTemplates()]);
      if (templateRes.data) setTemplates(templateRes.data);
      if (briefingRes.success && briefingRes.data) setBriefings(briefingRes.data);
    } catch (error) { console.error("Erro ao carregar dados:", error); } finally { setIsLoadingBriefings(false); }
  };

  // Item 3 (12/2026): abre "Criar briefing" e lê a lista da opção de copiar (leitura que falha não vira "não há nada")
  const openBriefingStart = async () => {
    setIsBriefingStartOpen(true);
    const clientId = client?.id || project.client_id || null;
    if (!clientId) { setBriefingCopyOptions(null); return; }
    setBriefingCopyOptions({ loading: true, error: null, candidates: [] });
    const res = await briefingService.getBriefingsByUser();
    if (!res.success || !res.data) {
      setBriefingCopyOptions({ loading: false, error: 'Não foi possível ler os briefings deste cliente. Feche a janela e abra de novo.', candidates: [] });
      return;
    }
    setBriefingCopyOptions({ loading: false, error: null, candidates: briefingCopyCandidates(res.data, clientId, project.id, (b) => getBriefingDisplayName(b as BriefingRecord)) });
  };

  // Item 3 (12/2026): a cópia EXATA do briefing escolhido (utils/briefingCopy.ts), pelo caminho de criação de sempre (um
  // briefing por projeto); ao terminar, abre o briefing novo
  const handleCopyBriefing = async (candidate: BriefingCopyCandidate) => {
    if (isCopyingBriefing) return;
    setIsCopyingBriefing(true);
    try {
      // Item 3 (Bloco 57): a cópia pelo banco (continue_briefing: a mesma cópia exata, com as conferências e a ligação
      // "Continuação de…"); sem a função no banco, a cópia de antes, pelo caminho de criação de sempre
      const pelaFuncao = await briefingService.continueBriefing(candidate.briefingId, project.id);
      if (pelaFuncao.success && pelaFuncao.id) {
        setIsBriefingStartOpen(false);
        if (onViewBriefing) onViewBriefing(pelaFuncao.id);
        else void loadBriefingsAndTemplates();
        return;
      }
      if (!pelaFuncao.missing) {
        if (pelaFuncao.existing) {
          setIsBriefingStartOpen(false);
          await systemAlert('Este projeto já tem um briefing.');
          void loadBriefingsAndTemplates();
          return;
        }
        await systemAlert(pelaFuncao.error || 'Não foi possível copiar o briefing.');
        return;
      }
      const source = await briefingService.getBriefingById(candidate.briefingId); // relido agora, não a cópia da lista
      if (!source.success || !source.data) {
        await systemAlert(source.error || 'Não foi possível ler o briefing de origem.');
        return;
      }
      if (source.data.project_id === project.id || source.data.project_id !== candidate.projectId) {
        await systemAlert('Escolha o briefing de outro projeto deste cliente.');
        return;
      }
      const copy = buildBriefingCopy(source.data);
      const created = await briefingService.createBriefing({
        formData: copy.formData,
        projectId: project.id,
        templateId: copy.templateId,
        templateName: copy.templateName,
        visibility: copy.visibility as BriefingRecord['visibility'],
        title: copy.title,
      });
      if (!created.success || !created.data) {
        if (created.existingBriefingId) {
          setIsBriefingStartOpen(false);
          await systemAlert('Este projeto já tem um briefing. Vamos abrir o que existe.');
          onViewBriefing?.(created.existingBriefingId);
          return;
        }
        await systemAlert(created.error || 'Não foi possível copiar o briefing.');
        return;
      }
      setIsBriefingStartOpen(false);
      // (a cópia de antes, sem o Bloco 57 no banco, não guarda a ligação "Continuação de…")
      if (onViewBriefing) onViewBriefing(created.data.id);
      else void loadBriefingsAndTemplates();
    } finally {
      setIsCopyingBriefing(false);
    }
  };

  const getBriefingDisplayName = (b: BriefingRecord) => {
    if (b.template_name === 'Template' || !b.template_name) {
      const t = templates.find(tpl => tpl.id === b.template_id);
      return t ? (t.title || t.name) : 'Briefing Residencial';
    }
    return b.template_name;
  };

  const handleSave = async () => {
    if (!formData.nome_project?.trim()) {
      await systemAlert("O nome do projeto é obrigatório.");
      return;
    }
    // Convert ISO date (yyyy-mm-dd) → dd/mm/yyyy for clientService.updateClient
    const isoToDisplay = (iso: string) => {
      if (!iso || iso.length !== 10) return '';
      const [y, m, d] = iso.split('-');
      return `${d}/${m}/${y}`;
    };
    // Item 274.12: só o que mudou vai para o banco — o cliente só se algum campo dele mudou; o projeto, campo a campo.
    // Item 306: o Coordenador não grava o cliente (os campos ficam só para leitura) nem o Valor Contratado
    const clientChanged = canEditClientData && JSON.stringify(clientData) !== JSON.stringify(buildClientForm(client));
    const clientUpdate = clientChanged ? {
      name: clientData.name,
      email: clientData.email,
      telefone: clientData.phone,
      ocupacao: clientData.ocupacao,
      cpf: clientData.cpf,
      rg: clientData.rg,
      dataNascimento: isoToDisplay(clientData.dataNascimento),
      endereco: clientData.endereco,
    } : undefined;
    const projectChanges = changedFields(
      {
        nome_project: formData.nome_project,
        startDate: formData.start_date || null,
        teamMembers: formData.team_members,
        pets: formData.pets,
        enderecoObra: formData.endereco_obra,
        observacoesContratante: formData.observacoes_contratante,
        ...(isManagerPlusRole ? { budget: Number(formData.budget) } : {}),
      },
      {
        nome_project: project.nome_project,
        startDate: startDateToInput(project.start_date) || null,
        teamMembers: project.team_members || [],
        pets: project.pets || [],
        enderecoObra: project.endereco_obra || {},
        observacoesContratante: project.observacoes_contratante || '',
        ...(isManagerPlusRole ? { budget: Number(project.budget) } : {}),
      },
    );
    onSave({ ...projectChanges, clientUpdate });
  };

  const handleOpenAddTask = (columnId?: string) => { setTargetColumnId(columnId || null); setSelectedTask(null); setIsTaskModalOpen(true); };
  const handleCloseTaskModal = () => { setIsTaskModalOpen(false); setSelectedTask(null); setTargetColumnId(null); };
  const handleTaskSaved = () => { handleCloseTaskModal(); if (taskViewMode === 'gantt') reloadSchedule(); else setTaskListRefreshKey(k => k + 1); };
  // Item 275.4: as duas devolvem o resultado — recusa → a janela da tarefa avisa (uma vez) e continua aberta
  const handleTaskUpdate = async (taskId: string, updates: any) => {
    const result = await projectTaskService.updateTask(taskId, updates);
    if (taskViewMode === 'gantt') reloadSchedule();
    return result;
  };
  const handleTaskDelete = async (taskId: string) => {
    const result = await projectTaskService.deleteTask(taskId);
    if (result.success) setIsTaskModalOpen(false);
    if (taskViewMode === 'gantt') reloadSchedule();
    return result;
  };

  // Item 266 (R4): conta pelo serviço as tarefas abertas fora da Geral — as que o recolher vai concluir
  const handleInitiateEmObra = async () => {
    setEmObraPendingCount(null);
    setEmObraPendingNames([]);
    setLifecycleError(null);
    setIsLoadingEmObra(true);
    setIsEmObraModalOpen(true);
    const result = await projectLifecycleService.getOpenPhaseTasks(project.id);
    if (result.success && result.data) {
      setEmObraPendingCount(result.data.count);
      setEmObraPendingNames(result.data.names);
    } else {
      setLifecycleError(result.error || 'Erro ao contar as tarefas abertas.');
    }
    setIsLoadingEmObra(false);
  };
  const handleConfirmEmObra = async () => {
    setIsLifecycleSubmitting(true);
    setLifecycleError(null);
    const result = await projectLifecycleService.recolherProjeto(project.id);
    setIsLifecycleSubmitting(false);
    if (!result.success) { setLifecycleError(result.error || 'Erro ao recolher o projeto.'); return; }
    setIsEmObraModalOpen(false);
    onLifecycleChanged?.();
  };
  // Item 266 (R4b, Bloco J): ao abrir o modal, lê o último recolhimento — se ele concluiu tarefas, pergunta o que fazer
  const handleOpenReabrir = async () => {
    setLifecycleError(null);
    setReabrirResult(null);
    setReabrirCiclo(null);
    setIsLoadingReabrir(true);
    setIsReabrirModalOpen(true);
    const result = await projectLifecycleService.getOpenRecolhimento(project.id);
    if (result.success) setReabrirCiclo(result.data ?? null);
    else setLifecycleError(result.error || 'Erro ao ler o último recolhimento.');
    setIsLoadingReabrir(false);
  };
  // Item 266 (R4, D6; R4b): reabrir volta para Em Andamento; "devolver" restaura as tarefas que o recolhimento
  // concluiu e ninguém alterou depois — o resultado aparece antes de recarregar
  const handleConfirmReabrir = async (devolver: boolean) => {
    setIsLifecycleSubmitting(true);
    setLifecycleError(null);
    const result = await projectLifecycleService.reabrirProjeto(project.id, devolver);
    setIsLifecycleSubmitting(false);
    if (!result.success) { setLifecycleError(result.error || 'Erro ao reabrir o projeto.'); return; }
    if (devolver && result.data) { setReabrirResult(result.data); return; }
    setIsReabrirModalOpen(false);
    onLifecycleChanged?.();
  };
  const handleCloseReabrirResult = () => {
    setIsReabrirModalOpen(false);
    setReabrirResult(null);
    onLifecycleChanged?.();
  };

  const getColumnWidth = () => {
    if (ganttViewMode === ViewMode.Month) return 100;
    if (ganttViewMode === ViewMode.Week) return 250;
    return 65;
  };

  const addTeamMember = async () => { if (!newMember.nome) return await systemAlert("Digite o nome do integrante"); setFormData({ ...formData, team_members: [...formData.team_members, newMember] }); setNewMember({ nome: '', relacao: '', ocupacao: '', email: '', telefone: '', cpf: '', rg: '', dataNascimento: '', observacoes: '' }); };
  const removeTeamMember = (index: number) => { setFormData({ ...formData, team_members: formData.team_members.filter((_, i) => i !== index) }); };
  // Item 271.5 (BUG-20): integrante editável depois de criado (como os pets); CPF/RG são só do contratante
  const updateTeamMember = (index: number, field: keyof TeamMember, value: string) => { const updated = [...formData.team_members]; updated[index] = { ...updated[index], [field]: value }; setFormData({ ...formData, team_members: updated }); };
  const addPet = async () => { if (!newPet.nome) return await systemAlert("Digite o nome do pet"); setFormData({ ...formData, pets: [...formData.pets, newPet] }); setNewPet({ nome: '', tipo: '', necessidadesEspeciais: '' }); };
  const removePet = (index: number) => { setFormData({ ...formData, pets: formData.pets.filter((_, i) => i !== index) }); };
  const updatePet = (index: number, field: keyof Pet, value: string) => { const updated = [...formData.pets]; updated[index] = { ...updated[index], [field]: value }; setFormData({ ...formData, pets: updated }); };
  const formatDateTime = (d: string) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  return (<>{systemDialog}
    <div className="flex flex-col h-full bg-gray-50/50">
      <style>{`._3_y5 { display: none !important; }`}</style>

      {/* HEADER — Item 297: o mesmo arranjo em todos os projetos, qualquer que seja o nome. O nome ocupa no máximo 2
          linhas e termina com reticências (inteiro no title).
          O cabeçalho invertido (pedido do Pedro, 12/11/2026, à noite): duas linhas.
            linha 1 → o nome (com mais espaço) e, à direita, as AÇÕES: + Convidado, + Equipe, Acompanhamento (o "Recolher para
                      acompanhamento" com o rótulo curto; o nome completo na dica — o mesmo para o Reabrir), Financeiro e, por
                      último, Editar (o botão principal); o Adicionar Template, quando aparece, vem primeiro
            linha 2 → "Cliente: …" e o selo do tipo à esquerda; as ABAS à direita, logo acima da barra das vistas
          Sem espaço, as ações ficam só com o ícone aos poucos (primeiro + Convidado e + Equipe, depois as outras) e as abas
          só com o ícone; a dica ao passar o mouse diz o nome (useHeaderLayout). Se nem assim couber, a linha quebra. Sem
          nenhuma ação (o Colaborador), a linha 1 fica só com o nome — sem buraco. */}
      <div ref={headerRef} className="bg-white border-b border-gray-200 px-4 md:px-6 py-3 md:py-4 sticky top-0 z-20 shadow-sm flex items-start gap-3 md:gap-4 whitespace-nowrap">
        {onBack && (
          <button onClick={onBack} className="p-2 hover:bg-gray-100 rounded-full text-gray-500 transition-colors shrink-0">
            <ArrowLeft size={20} />
          </button>
        )}
        <div ref={headerLinesRef} className="flex-1 min-w-0 flex flex-col gap-2">
          {/* linha 1: o nome e as ações */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <h1 className="min-w-0 flex-1 basis-64 whitespace-normal text-2xl font-bold text-gray-900 line-clamp-2 break-words" title={formData.nome_project}>
              {formData.nome_project}
            </h1>
            <div ref={headerActionsRef} className="ml-auto flex items-center gap-2 shrink-0 empty:hidden">
              {/* Botão Adicionar Template */}
              {onApplyTemplate && !isEditMode && (
                <button onClick={onApplyTemplate} title="Adicionar Template" aria-label="Adicionar Template" className="flex items-center gap-2 px-3 md:px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium transition-colors">
                  <Layout size={16} /><span data-header-label="2" className={headerLayout.acoes >= 2 ? 'hidden' : 'hidden sm:inline'}>Adicionar Template</span>
                </button>
              )}
              {/* R6 (ajustes do Ralph, 09/11/2026; decisão do Pedro): "+ Convidado" abre a janela "Convidados do portal", com Cliente
                  e Construtor dentro; "+ Equipe" abre a equipe do projeto. Item 276.3: o portal do cliente é Pro+ — fora do
                  plano, o cadeado no lugar do + Convidado */}
              {canManageGuests && !isEditMode && (
                <Protect feature="client_portal" hintVariant="chip" hintLabel="+ Convidado">
                <button
                  onClick={() => setIsGuestsModalOpen(true)}
                  title="+ Convidado — dar acesso ao portal ao cliente ou ao construtor deste projeto"
                  aria-label="+ Convidado"
                  className="flex items-center gap-2 px-3 md:px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors shadow-sm"
                >
                  <UserPlus size={16} />
                  <span data-header-label="1" className={headerLayout.acoes >= 1 ? 'hidden' : 'hidden sm:inline'}>+ Convidado</span>
                </button>
                </Protect>
              )}
              {/* Item 270 (#65): equipe do projeto — separado do + Convidado (que é do portal) */}
              {canManageGuests && !isEditMode && (
                <button
                  onClick={() => setIsTeamModalOpen(true)}
                  title={`+ Equipe — incluir ${rolePluralOf('team')} e ${rolePluralOf('member')} do escritório neste projeto`}
                  aria-label="+ Equipe"
                  className="flex items-center gap-2 px-3 md:px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors shadow-sm"
                >
                  <Users size={16} />
                  <span data-header-label="1" className={headerLayout.acoes >= 1 ? 'hidden' : 'hidden sm:inline'}>+ Equipe</span>
                </button>
              )}
              {/* Item 266 (R4): em acompanhamento, o rótulo para todos; recolher e reabrir só owner, admin e manager. O rótulo
                  curto "Acompanhamento" no Recolher e "Reabrir" no Reabrir projeto — o nome completo na dica (12/11/2026) */}
              {!isEditMode && projectStatus === 'Em Obra' && (
                <span title="O projeto está em acompanhamento" className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium bg-primary-50 text-primary-700 border border-primary-200">
                  <HardHat size={16} /> <span data-header-label="2" className={headerLayout.acoes >= 2 ? 'hidden' : 'hidden sm:inline'}>{TXT_ACOMPANHAMENTO}</span>
                </span>
              )}
              {!isEditMode && canManageLifecycle && projectStatus === 'Em Obra' && (
                <button
                  onClick={handleOpenReabrir}
                  title={TXT_REABRIR_PROJETO}
                  aria-label={TXT_REABRIR_PROJETO}
                  className="flex items-center gap-2 px-3 md:px-4 py-2 text-sm rounded-lg font-medium transition-colors border bg-white text-primary-600 border-primary-600 hover:bg-primary-50"
                >
                  <RotateCcw size={16} />
                  <span data-header-label="2" className={headerLayout.acoes >= 2 ? 'hidden' : 'hidden sm:inline'}>Reabrir</span>
                </button>
              )}
              {!isEditMode && canManageLifecycle && projectStatus === 'Em Andamento' && (
                <button
                  ref={recolherRef}
                  onClick={handleInitiateEmObra}
                  title={TXT_RECOLHER}
                  aria-label={TXT_RECOLHER}
                  className={`flex items-center gap-2 px-3 md:px-4 py-2 text-sm rounded-lg font-medium transition-colors border bg-white text-primary-600 border-primary-600 hover:bg-primary-50 ${destacarRecolher ? 'ring-4 ring-primary-300 ring-offset-2' : ''}`}
                >
                  <HardHat size={16} />
                  <span data-header-label="2" className={headerLayout.acoes >= 2 ? 'hidden' : 'hidden sm:inline'}>{TXT_ACOMPANHAMENTO}</span>
                </button>
              )}
              {!isEditMode && showFinancials && !isMember && (
                <button onClick={() => setIsFinanceModalOpen(true)} title="Financeiro do projeto" aria-label="Financeiro" className="flex items-center gap-2 px-3 md:px-4 py-2 text-sm bg-green-50 text-green-700 border border-green-200 rounded-lg hover:bg-green-100 font-medium transition-colors">
                  <DollarSign size={16} /><span data-header-label="2" className={headerLayout.acoes >= 2 ? 'hidden' : 'hidden sm:inline'}>Financeiro</span>
                </button>
              )}
              {canEditProject && (
                !isEditMode ? (
                  /* "Editar Projeto" passou a "Editar" (pedido do Pedro, 12/11/2026) — o botão principal, por último */
                  <button onClick={onEdit} aria-label="Editar" className="flex items-center gap-2 px-3 md:px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium transition-colors shadow-sm" title="Editar as informações do projeto"><Edit size={16} /> <span data-header-label="2" className={headerLayout.acoes >= 2 ? 'hidden' : 'hidden sm:inline'}>Editar</span></button>
                ) : (
                  <div className="flex gap-2">
                    <button onClick={onCancelEdit} className="px-4 py-2 text-gray-600 font-medium hover:bg-gray-100 rounded-lg transition-colors">Cancelar</button>
                    <button onClick={handleSave} className="flex items-center gap-2 px-6 py-2 bg-primary-600 text-white font-bold rounded-lg hover:bg-primary-700 shadow-md transition-colors"><Save size={18} /> Salvar</button>
                  </div>
                )
              )}
            </div>
          </div>

          {/* linha 2: o cliente e o selo do tipo; as abas */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="min-w-0 flex-1 basis-56 flex items-center gap-2">
              {/* Item 304: o cliente abre a ficha dele (só a gestão; fora da edição, para não sair com o que foi digitado) */}
              <p className="min-w-0 text-sm text-gray-500 truncate" title={`Cliente: ${clientData.name || 'Interno'}`}>
                Cliente:{' '}
                {clientData.name && (client?.id || project.client_id) && !isEditMode && canOpenClientPageRule(user?.role, user?.is_guest)
                  ? <PageLink to={`/clients/${client?.id || project.client_id}`} title="Abrir a ficha do cliente">{clientData.name}</PageLink>
                  : (clientData.name || 'Interno')}
              </p>
              {project.categoria && <div className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 bg-gray-100 rounded text-xs font-normal text-gray-600 border border-gray-200 whitespace-nowrap">{(() => { const Icon = (LucideIcons as any)[project.categoria!.icone] || LucideIcons.Circle; return <Icon size={10} style={{ color: project.categoria!.cor }} />; })()}{project.categoria.name}</div>}
            </div>
            <div ref={headerTabsRef} className="ml-auto flex bg-gray-100 p-1 rounded-lg shrink-0">
              <button
                disabled={isEditMode}
                onClick={() => setTab('processos')}
                title="Processos"
                className={`px-3 py-1.5 rounded-md text-sm font-semibold flex items-center gap-2 transition-all ${isEditMode
                  ? 'opacity-40 cursor-not-allowed text-gray-400'
                  : activeTab === 'processos'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                  }`}
              >
                <Layers size={16} />
                <span data-tab-label className={headerLayout.abasCompactas ? 'hidden' : 'hidden sm:inline'}>Processos</span>
              </button>
              <button
                onClick={() => setTab('documentos')}
                title="Documentos"
                className={`px-3 py-1.5 rounded-md text-sm font-semibold flex items-center gap-2 transition-all ${activeTab === 'documentos'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
                  }`}
              >
                <BookOpen size={16} />
                <span data-tab-label className={headerLayout.abasCompactas ? 'hidden' : 'hidden sm:inline'}>Documentos</span>
              </button>
              <button
                disabled={isEditMode}
                onClick={() => setTab('obra')}
                title="Obra"
                className={`px-3 py-1.5 rounded-md text-sm font-semibold flex items-center gap-2 transition-all ${isEditMode
                  ? 'opacity-40 cursor-not-allowed text-gray-400'
                  : activeTab === 'obra'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                  }`}
              >
                <HardHat size={16} />
                <span data-tab-label className={headerLayout.abasCompactas ? 'hidden' : 'hidden sm:inline'}>Obra</span>
              </button>
              <button
                disabled={isEditMode}
                onClick={() => setTab('arquivos')}
                title="Arquivos"
                className={`px-3 py-1.5 rounded-md text-sm font-semibold flex items-center gap-2 transition-all ${isEditMode
                  ? 'opacity-40 cursor-not-allowed text-gray-400'
                  : activeTab === 'arquivos'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                  }`}
              >
                <Folder size={16} />
                <span data-tab-label className={headerLayout.abasCompactas ? 'hidden' : 'hidden sm:inline'}>Arquivos</span>
              </button>
              {/* Item 305, Bloco 43: Cotações — só a gestão (antes do bloco, a aba mostra o aviso calmo; sem o plano, o cadeado) */}
              {isManagerPlusRole && (
                <button
                  disabled={isEditMode}
                  onClick={() => setTab('cotacoes')}
                  title="Cotações da obra"
                  className={`px-3 py-1.5 rounded-md text-sm font-semibold flex items-center gap-2 transition-all ${isEditMode
                    ? 'opacity-40 cursor-not-allowed text-gray-400'
                    : activeTab === 'cotacoes'
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-500 hover:text-gray-700'
                    }`}
                >
                  <Receipt size={16} />
                  <span data-tab-label className={headerLayout.abasCompactas ? 'hidden' : 'hidden sm:inline'}>Cotações</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* SUB BAR — as vistas das tarefas (só na aba Processos). Recolher/Reabrir e o Financeiro subiram para o topo
          (12/11/2026); nas outras abas, a barra não aparece */}
      {!isEditMode && activeTab === 'processos' && (
        <div className="bg-white border-b border-gray-200 px-6 py-3 flex flex-wrap items-center gap-2 shadow-sm whitespace-nowrap">
          <div className="flex bg-gray-100 p-1 rounded-lg">
            <button onClick={() => setTaskViewMode('list')} className={`px-3 py-1.5 rounded-md text-sm font-medium flex items-center gap-2 transition-all ${taskViewMode === 'list' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}><List size={16} /> <span className="hidden sm:inline">Lista</span></button>
            <button onClick={() => setTaskViewMode('board')} className={`px-3 py-1.5 rounded-md text-sm font-medium flex items-center gap-2 transition-all ${taskViewMode === 'board' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}><LayoutGrid size={16} /> <span className="hidden sm:inline">Quadro</span></button>
            <button onClick={() => setTaskViewMode('gantt')} className={`px-3 py-1.5 rounded-md text-sm font-medium flex items-center gap-2 transition-all ${taskViewMode === 'gantt' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}><CalendarRange size={16} /> <span className="hidden sm:inline">Cronograma</span></button>
            {/* Item 278.6 (roadmap 131): Histórico antes de Horas */}
            {!user?.is_guest && (
              <Protect minRole="manager">
                <button onClick={() => setTaskViewMode('history')} className={`px-3 py-1.5 rounded-md text-sm font-medium flex items-center gap-2 transition-all ${taskViewMode === 'history' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}><History size={16} /> <span className="hidden sm:inline">Histórico</span></button>
              </Protect>
            )}
            {!user?.is_guest && (
              /* Item 276.3: a aba Horas (análise) é Pro+ — fora do plano, o cadeado */
              <Protect minRole="manager" feature="time_cost_analysis" hintVariant="chip" hintLabel="Horas">
                <button onClick={() => setTaskViewMode('hours')} className={`px-3 py-1.5 rounded-md text-sm font-medium flex items-center gap-2 transition-all ${taskViewMode === 'hours' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}><Clock size={16} /> <span className="hidden sm:inline">Horas</span></button>
              </Protect>
            )}
          </div>
        </div>
      )}

      {/* CONTEÃšDO */}
      <div className="flex-1 overflow-y-auto pb-20">
        {/* Item 266 (R4): todas as etapas concluídas (progresso gravado = 100) — sugere recolher */}
        {!isEditMode && canManageLifecycle && projectStatus === 'Em Andamento' && project.progress === 100 && (
          <div className="mx-6 mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-green-50 border border-green-200 rounded-xl">
            <p className="text-sm font-medium text-green-800 flex items-center gap-2">
              <CheckCircle2 size={18} className="text-green-600 shrink-0" /> {TXT_TUDO_CONCLUIDO}
            </p>
            <button onClick={handleInitiateEmObra} className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-primary-600 text-white hover:bg-primary-700 transition-colors shrink-0">
              <HardHat size={16} /> {TXT_RECOLHER}
            </button>
          </div>
        )}
        {/* â”€â”€ ABA: OBRA â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        {activeTab === 'obra' && (
          <div className="flex flex-col">
            <ProjectConstructionTracker
              projectId={project.id}
              refreshKey={trackerRefreshKey}
              onRequestTemplate={onApplyConstructionTemplate || (() => { })}
            />
          </div>
        )}

        {/* â”€â”€ ABA: ARQUIVOS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        {activeTab === 'arquivos' && (
          <ProjectFilesTab projectId={project.id} isGuest={false} />
        )}

        {/* ── ABA: COTAÇÕES (só a gestão) ─────────────────────────────────────────── */}
        {activeTab === 'cotacoes' && isManagerPlusRole && (
          <ProjectCotacoesTab projectId={project.id} />
        )}

        {/* â”€â”€ ABA: PROCESSOS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        {activeTab === 'processos' && (
          <div className="p-6 space-y-8">
            {!isEditMode && (
              <div className={`bg-white border border-gray-200 rounded-xl p-1 min-h-[400px] shadow-sm ${taskViewMode === 'gantt' ? 'overflow-x-hidden' : 'overflow-visible'} flex flex-col transition-all ${isGanttEditMode && taskViewMode === 'gantt' ? 'ring-2 ring-gray-100 border-gray-300' : ''}`}>
                {taskViewMode === 'list' && <ProjectTaskList projectId={project.id} onAddTask={(colId: string) => handleOpenAddTask(colId)} refreshKey={taskListRefreshKey} projectStatus={projectStatus} />}
                {taskViewMode === 'board' && <div className="overflow-x-auto"><ProjectProcessBoard projectId={project.id} projectStatus={projectStatus} /></div>}

                {/* Item 301 (parte 4a): só leitura — planejado e realizado (o Gantt editável abaixo fica adormecido) */}
                {taskViewMode === 'gantt' && !GANTT_EDIT_ENABLED && (
                  <div className="flex flex-col w-full bg-white p-4 gap-3">
                    <div className="flex flex-col md:flex-row justify-between items-center gap-3">
                      <div className="flex items-center gap-1.5 text-xs text-gray-500">
                        <LucideIcons.Eye size={13} /> Só leitura · clique numa tarefa para abrir — as datas mudam na janela da tarefa.
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <ScheduleDateNav onStep={stepScheduleView} onToday={scheduleToday} />
                        <div className="flex bg-gray-100 p-1 rounded-lg">
                          <button onClick={() => setGanttViewMode(ViewMode.Day)} className={`px-3 py-1 text-xs font-medium rounded ${ganttViewMode === ViewMode.Day ? 'bg-white shadow-sm' : 'text-gray-500'}`}>Dia</button>
                          <button onClick={() => setGanttViewMode(ViewMode.Week)} className={`px-3 py-1 text-xs font-medium rounded ${ganttViewMode === ViewMode.Week ? 'bg-white shadow-sm' : 'text-gray-500'}`}>Semana</button>
                          <button onClick={() => setGanttViewMode(ViewMode.Month)} className={`px-3 py-1 text-xs font-medium rounded ${ganttViewMode === ViewMode.Month ? 'bg-white shadow-sm' : 'text-gray-500'}`}>Mês</button>
                        </div>
                      </div>
                    </div>
                    {scheduleError ? (
                      <div className="flex flex-col items-center justify-center gap-2 py-12 text-sm text-gray-500">
                        <p>Não foi possível carregar o cronograma: {scheduleError}</p>
                        <button onClick={() => reloadSchedule()} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">Tentar de novo</button>
                      </div>
                    ) : scheduleRows.length > 0 ? (
                      <div className="relative rounded-lg border border-gray-200" style={{ height: Math.min(640, 52 + scheduleRows.length * 40) }}>
                        <ScheduleTimeline
                          className="absolute inset-0"
                          rows={scheduleRows}
                          view={scheduleViewOf(ganttViewMode)}
                          from={scheduleRange.from}
                          to={scheduleRange.to}
                          onTaskClick={openScheduleTask}
                          listTitle="Tarefa"
                          scrollToDate={scheduleDate}
                        />
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center h-[300px] text-gray-400">
                        {scheduleLoading ? <LucideIcons.Loader2 size={28} className="animate-spin" /> : <><CalendarRange size={48} className="mb-4 opacity-20" /><p>Nenhuma tarefa agendada ou concluída.</p></>}
                      </div>
                    )}
                    <ScheduleLegend />
                  </div>
                )}

                {/* Gantt EDITÁVEL (adormecido — GANTT_EDIT_ENABLED, Item 301) */}
                {taskViewMode === 'gantt' && GANTT_EDIT_ENABLED && (
                  <div className="flex flex-col w-full bg-white p-4">
                    <div className="flex flex-col md:flex-row justify-between items-center gap-4 mb-4">
                      <div className="flex items-center gap-3">
                        <div className="text-sm text-gray-500 italic hidden md:block">
                          {!canEditSchedule ? TXT_GANTT_MODO_VISUALIZACAO : "* Duplo clique para detalhes."}
                        </div>
                        {canEditSchedule && (
                          <button onClick={() => setIsGanttEditMode(!isGanttEditMode)} className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${isGanttEditMode ? 'bg-gray-100 text-gray-800 border border-gray-600 shadow-inner' : 'text-gray-600 hover:bg-gray-100 border border-transparent bg-gray-50'}`}>
                            {isGanttEditMode ? <Unlock size={14} /> : <Lock size={14} />} {isGanttEditMode ? TXT_GANTT_EDICAO_LIBERADA : TXT_GANTT_MODO_LEITURA}
                          </button>
                        )}
                      </div>
                      <div className="flex bg-gray-100 p-1 rounded-lg">
                        <button onClick={() => setGanttViewMode(ViewMode.Day)} className={`px-3 py-1 text-xs font-medium rounded ${ganttViewMode === ViewMode.Day ? 'bg-white shadow-sm' : 'text-gray-500'}`}>Dia</button>
                        <button onClick={() => setGanttViewMode(ViewMode.Week)} className={`px-3 py-1 text-xs font-medium rounded ${ganttViewMode === ViewMode.Week ? 'bg-white shadow-sm' : 'text-gray-500'}`}>Semana</button>
                        <button onClick={() => setGanttViewMode(ViewMode.Month)} className={`px-3 py-1 text-xs font-medium rounded ${ganttViewMode === ViewMode.Month ? 'bg-white shadow-sm' : 'text-gray-500'}`}>Mês</button>
                      </div>
                    </div>
                    {isGanttEditMode && (
                      <div className="bg-gray-50 border-b border-gray-600 text-gray-800 px-4 py-2 mb-2 rounded text-xs flex items-center gap-2 animate-in fade-in">
                        <AlertTriangle size={14} /> <span><strong>{TXT_GANTT_ATENCAO}</strong> {TXT_GANTT_BANNER}</span>
                      </div>
                    )}
                    <div className="flex-1">
                      {ganttTasks.length > 0 ? (
                        <Gantt
                          tasks={ganttTasks}
                          viewMode={ganttViewMode}
                          locale="pt-BR"
                          listCellWidth="350px"
                          columnWidth={getColumnWidth()}
                          rowHeight={50}
                          barFill={70}
                          barCornerRadius={4}
                          handleWidth={8}
                          fontSize="12px"
                          onDateChange={handleGanttDateChange}
                          onDoubleClick={handleGanttDoubleClick}
                          TaskListHeader={CustomTaskListHeader}
                          TaskListTable={CustomTaskListTable}
                          todayColor={isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(252, 248, 227, 0.5)'}
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center h-[300px] text-gray-400">
                          <CalendarRange size={48} className="mb-4 opacity-20" />
                          <p>Nenhuma tarefa encontrada.</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {!user?.is_guest && taskViewMode === 'hours' && (
                  <Protect minRole="manager">
                    <ProjectTimeDashboard projectId={project.id} projectBudget={project.budget} projectExpectedMargin={project.expected_margin} onMarginUpdated={onMarginUpdated} />
                  </Protect>
                )}
                {!user?.is_guest && taskViewMode === 'history' && (
                  <Protect minRole="manager">
                    <ProjectActivityFeed projectId={project.id} />
                  </Protect>
                )}
              </div>
            )}

            {!isEditMode && <hr className="border-gray-200" />}

            {/* Processos — task panel only */}
            <div className="flex flex-col gap-6 w-full max-w-6xl mx-auto">
              {/* placeholder for spacing when in edit mode */}
            </div>
          </div>
        )}

        {/* ── ABA: DOCUMENTOS ─────────────────────────────────────────────────────── */}
        {activeTab === 'documentos' && (
          <div className="p-6 space-y-8">
            <div className="flex flex-col gap-6 w-full max-w-6xl mx-auto">

              {/* 1. Ficha Técnica */}
              <div className="w-full">
                <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2 mb-4"><Users style={{ color: primaryColor }} /> Ficha Técnica do Cliente</h3>
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                  <div className="p-6 border-b border-gray-100 bg-gray-50/50">
                    <div className="flex items-center justify-between mb-4"><span className="text-xs font-bold uppercase tracking-wider flex items-center gap-1" style={{ color: primaryColor }}><User size={14} /> Contratante Principal</span></div>
                    {isEditMode ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        <div className="lg:col-span-2">
                          <label className="block text-xs font-medium text-gray-500 mb-1">Nome do Projeto</label>
                          <input
                            type="text"
                            value={formData.nome_project}
                            onChange={e => setFormData({ ...formData, nome_project: e.target.value })}
                            className="w-full p-2 border border-gray-300 rounded-lg text-sm font-semibold focus:ring-2 focus:ring-primary-500 outline-none"
                            required
                          />
                        </div>
                        {/* Item 271.16 (#58): data de início do projeto (Editar Projeto: a gestão e, desde o Item 306, o Coordenador) */}
                        <div>
                          <label className="block text-xs font-medium text-gray-500 mb-1">Início do projeto</label>
                          <input
                            type="date"
                            value={formData.start_date}
                            onChange={e => setFormData({ ...formData, start_date: e.target.value })}
                            className="w-full p-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
                          />
                        </div>
                        {/* Item 306 (V1-30b): o Coordenador vê os dados do cliente, mas só a gestão os grava */}
                        {!canEditClientData && <p className="lg:col-span-3 text-xs text-gray-500">Os dados do cliente são alterados pela gestão ({managementLabels()}) — aqui ficam só para leitura.</p>}
                        <div className="lg:col-span-2"><label className="block text-xs font-medium text-gray-500 mb-1">Nome</label><input disabled={!canEditClientData} type="text" value={clientData.name} onChange={e => setClientData({ ...clientData, name: e.target.value })} className="w-full p-2 border border-gray-300 rounded-lg text-sm disabled:opacity-60 disabled:cursor-not-allowed" /></div>
                        <div><label className="block text-xs font-medium text-gray-500 mb-1">Ocupação / Cargo</label><input disabled={!canEditClientData} type="text" value={clientData.ocupacao} onChange={e => setClientData({ ...clientData, ocupacao: e.target.value })} className="w-full p-2 border border-gray-300 rounded-lg text-sm disabled:opacity-60 disabled:cursor-not-allowed" /></div>
                        <div><label className="block text-xs font-medium text-gray-500 mb-1">CPF</label><input disabled={!canEditClientData} type="text" value={maskCPF(clientData.cpf)} onChange={e => setClientData({ ...clientData, cpf: maskCPF(e.target.value) })} className="w-full p-2 border border-gray-300 rounded-lg text-sm disabled:opacity-60 disabled:cursor-not-allowed" placeholder="000.000.000-00" /></div>
                        <div><label className="block text-xs font-medium text-gray-500 mb-1">RG</label><input disabled={!canEditClientData} type="text" value={maskRG(clientData.rg)} onChange={e => setClientData({ ...clientData, rg: maskRG(e.target.value) })} className="w-full p-2 border border-gray-300 rounded-lg text-sm disabled:opacity-60 disabled:cursor-not-allowed" /></div>
                        {/* Bloco 36 (V1-05 parte 2): a data completa só para a gestão; quem não grava o cliente vê só o dia e o mês */}
                        <div><label className="block text-xs font-medium text-gray-500 mb-1">Data de Nascimento</label>{canEditClientData
                          ? <input type="date" value={clientData.dataNascimento} onChange={e => setClientData({ ...clientData, dataNascimento: e.target.value })} className="w-full p-2 border border-gray-300 rounded-lg text-sm" />
                          : <input disabled type="text" value={clientBirthDayMonth || ''} placeholder="—" className="w-full p-2 border border-gray-300 rounded-lg text-sm disabled:opacity-60 disabled:cursor-not-allowed" />}</div>
                        <div><label className="block text-xs font-medium text-gray-500 mb-1">E-mail</label><input disabled={!canEditClientData} type="email" value={clientData.email} onChange={e => setClientData({ ...clientData, email: e.target.value })} className="w-full p-2 border border-gray-300 rounded-lg text-sm disabled:opacity-60 disabled:cursor-not-allowed" /></div>
                        <div><label className="block text-xs font-medium text-gray-500 mb-1">Telefone</label><input disabled={!canEditClientData} type="text" value={maskPhone(clientData.phone)} onChange={e => setClientData({ ...clientData, phone: maskPhone(e.target.value) })} className="w-full p-2 border border-gray-300 rounded-lg text-sm disabled:opacity-60 disabled:cursor-not-allowed" /></div>
                        <div className="lg:col-span-3 border-t border-gray-100 pt-4 mt-2"><span className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1 mb-3"><MapPin size={12} /> Endereço</span></div>
                        <div><label className="block text-xs font-medium text-gray-500 mb-1">CEP</label><input disabled={!canEditClientData} type="text" value={clientData.endereco.cep} onChange={e => setClientData({ ...clientData, endereco: { ...clientData.endereco, cep: e.target.value } })} className="w-full p-2 border border-gray-300 rounded-lg text-sm disabled:opacity-60 disabled:cursor-not-allowed" /></div>
                        <div className="lg:col-span-2"><label className="block text-xs font-medium text-gray-500 mb-1">Logradouro</label><input disabled={!canEditClientData} type="text" value={clientData.endereco.logradouro} onChange={e => setClientData({ ...clientData, endereco: { ...clientData.endereco, logradouro: e.target.value } })} className="w-full p-2 border border-gray-300 rounded-lg text-sm disabled:opacity-60 disabled:cursor-not-allowed" /></div>
                        <div><label className="block text-xs font-medium text-gray-500 mb-1">Número</label><input disabled={!canEditClientData} type="text" value={clientData.endereco.numero} onChange={e => setClientData({ ...clientData, endereco: { ...clientData.endereco, numero: e.target.value } })} className="w-full p-2 border border-gray-300 rounded-lg text-sm disabled:opacity-60 disabled:cursor-not-allowed" /></div>
                        <div><label className="block text-xs font-medium text-gray-500 mb-1">Complemento</label><input disabled={!canEditClientData} type="text" value={clientData.endereco.complemento} onChange={e => setClientData({ ...clientData, endereco: { ...clientData.endereco, complemento: e.target.value } })} className="w-full p-2 border border-gray-300 rounded-lg text-sm disabled:opacity-60 disabled:cursor-not-allowed" /></div>
                        <div><label className="block text-xs font-medium text-gray-500 mb-1">Bairro</label><input disabled={!canEditClientData} type="text" value={clientData.endereco.bairro} onChange={e => setClientData({ ...clientData, endereco: { ...clientData.endereco, bairro: e.target.value } })} className="w-full p-2 border border-gray-300 rounded-lg text-sm disabled:opacity-60 disabled:cursor-not-allowed" /></div>
                        <div><label className="block text-xs font-medium text-gray-500 mb-1">Cidade</label><input disabled={!canEditClientData} type="text" value={clientData.endereco.cidade} onChange={e => setClientData({ ...clientData, endereco: { ...clientData.endereco, cidade: e.target.value } })} className="w-full p-2 border border-gray-300 rounded-lg text-sm disabled:opacity-60 disabled:cursor-not-allowed" /></div>
                        <div><label className="block text-xs font-medium text-gray-500 mb-1">Estado</label><input disabled={!canEditClientData} type="text" value={clientData.endereco.estado} onChange={e => setClientData({ ...clientData, endereco: { ...clientData.endereco, estado: e.target.value } })} className="w-full p-2 border border-gray-300 rounded-lg text-sm disabled:opacity-60 disabled:cursor-not-allowed" /></div>
                      </div>
                    ) : (
                      <div className="space-y-5">
                        <div>
                          <h2 className="text-xl font-bold text-gray-900">{clientData.name || <span className="text-gray-400 italic font-normal text-base">Não informado</span>}</h2>
                          {clientData.ocupacao && <p className="text-sm text-gray-500 mt-0.5">{clientData.ocupacao}</p>}
                          {/* Item 271.16 (#58): início do projeto (preenchido no Fechar Contrato ou pelo Editar Projeto) */}
                          <p className="text-xs text-gray-500 mt-2"><span className="uppercase tracking-wider text-gray-400">Início do projeto:</span> <span className="font-medium text-gray-800">{startDateToDisplay(project.start_date) || '—'}</span></p>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
                          <div><p className="text-xs text-gray-400 uppercase tracking-wider mb-0.5">CPF</p><p className="text-sm font-medium text-gray-800">{clientData.cpf ? maskCPF(clientData.cpf) : <span className="text-gray-400 italic font-normal">Não informado</span>}</p></div>
                          <div><p className="text-xs text-gray-400 uppercase tracking-wider mb-0.5">RG</p><p className="text-sm font-medium text-gray-800">{clientData.rg ? maskRG(clientData.rg) : <span className="text-gray-400 italic font-normal">Não informado</span>}</p></div>
                          {/* Bloco 36: a gestão vê a data completa; os outros, só o dia e o mês (o ano não sai do banco para eles) */}
                          <div><p className="text-xs text-gray-400 uppercase tracking-wider mb-0.5">Nascimento</p><p className="text-sm font-medium text-gray-800">{clientData.dataNascimento ? new Date(clientData.dataNascimento + 'T12:00:00').toLocaleDateString('pt-BR') : clientBirthDayMonth ? clientBirthDayMonth : <span className="text-gray-400 italic font-normal">Não informado</span>}</p></div>
                          <div><p className="text-xs text-gray-400 uppercase tracking-wider mb-0.5">E-mail</p><p className="text-sm font-medium text-gray-800 flex items-center gap-1">{clientData.email ? <><Mail size={13} className="text-gray-400" />{clientData.email}</> : <span className="text-gray-400 italic font-normal">Não informado</span>}</p></div>
                          <div><p className="text-xs text-gray-400 uppercase tracking-wider mb-0.5">Telefone</p><p className="text-sm font-medium text-gray-800 flex items-center gap-1">{clientData.phone ? <><Phone size={13} className="text-gray-400" />{maskPhone(clientData.phone)}</> : <span className="text-gray-400 italic font-normal">Não informado</span>}</p></div>
                        </div>
                        {(clientData.endereco.logradouro || clientData.endereco.cidade) ? (
                          <div className="pt-3 border-t border-gray-100">
                            <p className="text-xs text-gray-400 uppercase tracking-wider mb-1 flex items-center gap-1"><MapPin size={11} /> Endereço</p>
                            <p className="text-sm font-medium text-gray-800">{[clientData.endereco.logradouro, clientData.endereco.numero, clientData.endereco.complemento].filter(Boolean).join(', ')}</p>
                            <p className="text-sm text-gray-600">{[clientData.endereco.bairro, clientData.endereco.cidade, clientData.endereco.estado].filter(Boolean).join(' · ')}{clientData.endereco.cep ? ' · CEP ' + clientData.endereco.cep : ''}</p>
                          </div>
                        ) : (
                          <div className="pt-3 border-t border-gray-100"><p className="text-xs text-gray-400 uppercase tracking-wider mb-1 flex items-center gap-1"><MapPin size={11} /> Endereço</p><p className="text-sm text-gray-400 italic font-normal">Não informado</p></div>
                        )}
                        {formData.observacoes_contratante && <div className="mt-2 p-4 bg-white border border-gray-200 rounded-lg text-sm text-gray-600 italic relative"><MessageSquare size={16} className="absolute top-3 right-3 text-gray-300" />{formData.observacoes_contratante}</div>}
                      </div>
                    )}
                  </div>
                  <div className="p-6">
                    <div className="flex items-center justify-between mb-4"><span className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2"><Users size={14} /> Integrantes</span></div>
                    <div className="space-y-4">
                      {formData.team_members.map((m, i) => (
                        <div key={i} className="group relative bg-white border border-gray-200 rounded-xl p-4 hover:border-primary-300 hover:shadow-sm transition-all">
                          {isEditMode && <button onClick={() => removeTeamMember(i)} className="absolute top-2 right-2 text-gray-300 hover:text-red-500 p-1"><X size={16} /></button>}
                          <div className="flex items-start gap-3">
                            <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center text-gray-500 font-bold text-sm border border-gray-200 mt-1">{m.nome.charAt(0)}</div>
                            <div className="flex-1 w-full">
                              {isEditMode ? (
                                /* Item 271.5 (BUG-20): campos do integrante editáveis (sem CPF/RG — só o contratante tem) */
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pr-6">
                                  <input type="text" placeholder="Nome *" className="p-2 text-sm border rounded" value={m.nome} onChange={e => updateTeamMember(i, 'nome', e.target.value)} />
                                  <input type="text" placeholder="Relação" className="p-2 text-sm border rounded" value={m.relacao || ''} onChange={e => updateTeamMember(i, 'relacao', e.target.value)} />
                                  <input type="text" placeholder="Ocupação" className="p-2 text-sm border rounded" value={m.ocupacao || ''} onChange={e => updateTeamMember(i, 'ocupacao', e.target.value)} />
                                  {/* Bloco 36: a data completa do integrante só para a gestão; o Coordenador vê DD/MM e não a altera (o valor gravado fica) */}
                                  {isManagerPlusRole
                                    ? <input type="date" className="p-2 text-sm border rounded text-gray-500" value={m.dataNascimento || ''} onChange={e => updateTeamMember(i, 'dataNascimento', e.target.value)} />
                                    : <input type="text" disabled className="p-2 text-sm border rounded text-gray-500 disabled:opacity-60 disabled:cursor-not-allowed" value={memberBirthLabel(m, false)} placeholder="Nascimento" title="A data de nascimento completa é vista pela gestão" />}
                                  <input type="text" placeholder="Telefone" className="p-2 text-sm border rounded" value={m.telefone || ''} onChange={e => updateTeamMember(i, 'telefone', maskPhone(e.target.value))} />
                                  <input type="email" placeholder="E-mail" className="p-2 text-sm border rounded" value={m.email || ''} onChange={e => updateTeamMember(i, 'email', e.target.value)} />
                                  <textarea placeholder="Obs..." className="md:col-span-2 p-2 text-sm border rounded h-16 resize-none" value={m.observacoes || ''} onChange={e => updateTeamMember(i, 'observacoes', e.target.value)} />
                                </div>
                              ) : (
                                <>
                                  <div className="flex items-baseline justify-between"><h4 className="font-bold text-gray-800">{m.nome}</h4><span className="text-xs font-medium bg-primary-50 px-2 py-0.5 rounded" style={{ color: primaryColor }}>{m.relacao}</span></div>
                                  <p className="text-xs text-gray-500 mt-0.5">{m.ocupacao}</p>
                                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-gray-600">
                                    {m.telefone && <div className="flex items-center gap-1"><Phone size={12} /> {maskPhone(m.telefone)}</div>}
                                    {/* Bloco 36: nascimento — a gestão vê a data completa e a idade; os outros, só o dia e o mês */}
                                    {m.dataNascimento && (
                                      <div className="flex items-center gap-1" title="Nascimento">
                                        <Cake size={12} /> {memberBirthLabel(m, isManagerPlusRole)}
                                        {isManagerPlusRole && memberAge(m.dataNascimento) !== null && <span className="text-gray-400">· {memberAge(m.dataNascimento)} anos</span>}
                                      </div>
                                    )}
                                    {m.email && <div className="flex items-center gap-1 col-span-2"><Mail size={12} /> {m.email}</div>}
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                      {isEditMode && (
                        <div className="bg-gray-50 border border-dashed border-gray-300 rounded-xl p-4 mt-4">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                            <input type="text" placeholder="Nome *" className="p-2 text-sm border rounded" value={newMember.nome} onChange={e => setNewMember({ ...newMember, nome: e.target.value })} />
                            <input type="text" placeholder="Relação" className="p-2 text-sm border rounded" value={newMember.relacao} onChange={e => setNewMember({ ...newMember, relacao: e.target.value })} />
                            <input type="text" placeholder="Ocupação" className="p-2 text-sm border rounded" value={newMember.ocupacao} onChange={e => setNewMember({ ...newMember, ocupacao: e.target.value })} />
                            <input type="date" className="p-2 text-sm border rounded text-gray-500" value={newMember.dataNascimento} onChange={e => setNewMember({ ...newMember, dataNascimento: e.target.value })} />
                            <input type="text" placeholder="Telefone" className="p-2 text-sm border rounded" value={newMember.telefone} onChange={e => setNewMember({ ...newMember, telefone: maskPhone(e.target.value) })} />
                            <input type="email" placeholder="E-mail" className="p-2 text-sm border rounded" value={newMember.email} onChange={e => setNewMember({ ...newMember, email: e.target.value })} />
                            <textarea placeholder="Obs..." className="md:col-span-2 p-2 text-sm border rounded h-16 resize-none" value={newMember.observacoes} onChange={e => setNewMember({ ...newMember, observacoes: e.target.value })} />
                          </div>
                          <button onClick={addTeamMember} className="w-full py-2 bg-white border border-gray-300 text-gray-600 font-medium text-sm rounded hover:bg-gray-100 flex items-center justify-center gap-2"><Plus size={16} /> Adicionar</button>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="p-6 border-t border-gray-100">
                    <div className="flex items-center justify-between mb-4"><span className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2"><Heart size={14} /> Pets</span></div>
                    <div className="space-y-3">
                      {formData.pets.map((p, i) => (
                        <div key={i} className="flex items-start justify-between bg-white border border-gray-200 rounded-lg p-3">
                          <div className="flex items-start gap-3 w-full">
                            <div className="mt-1"><Heart size={16} className="text-red-400" /></div>
                            <div className="w-full">
                              {isEditMode ? (
                                <div className="grid grid-cols-2 gap-2">
                                  <input className="p-1 text-sm border rounded" value={p.nome} onChange={(e) => updatePet(i, 'nome', e.target.value)} placeholder="Nome" />
                                  <input className="p-1 text-sm border rounded" value={p.tipo} onChange={(e) => updatePet(i, 'tipo', e.target.value)} placeholder="Tipo" />
                                  <input className="p-1 text-sm border rounded col-span-2" value={p.necessidadesEspeciais} onChange={(e) => updatePet(i, 'necessidadesEspeciais', e.target.value)} placeholder="Necessidades" />
                                </div>
                              ) : (
                                <>
                                  <p className="text-sm font-bold text-gray-800">{p.nome} <span className="font-normal text-gray-500">({p.tipo})</span></p>
                                  {p.necessidadesEspeciais && <p className="text-xs text-gray-500 mt-1">{p.necessidadesEspeciais}</p>}
                                </>
                              )}
                            </div>
                          </div>
                          {isEditMode && <button onClick={() => removePet(i)} className="text-gray-300 hover:text-red-500 ml-2"><X size={16} /></button>}
                        </div>
                      ))}
                      {isEditMode && (
                        <div className="bg-gray-50 border border-dashed border-gray-300 rounded-xl p-4 mt-2">
                          <div className="grid grid-cols-2 gap-2 mb-2">
                            <input type="text" placeholder="Nome *" className="p-2 text-sm border rounded" value={newPet.nome} onChange={e => setNewPet({ ...newPet, nome: e.target.value })} />
                            <input type="text" placeholder="Tipo" className="p-2 text-sm border rounded" value={newPet.tipo} onChange={e => setNewPet({ ...newPet, tipo: e.target.value })} />
                            <input type="text" placeholder="Obs..." className="col-span-2 p-2 text-sm border rounded" value={newPet.necessidadesEspeciais} onChange={e => setNewPet({ ...newPet, necessidadesEspeciais: e.target.value })} />
                          </div>
                          <button onClick={addPet} className="w-full py-1.5 bg-white border border-gray-300 text-gray-600 text-xs font-bold rounded hover:bg-gray-100">+ Adicionar Pet</button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Local da Obra */}
              <div className="w-full">
                <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2 mb-4"><MapPin style={{ color: primaryColor }} /> Documentação & Local</h3>
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                  <h4 className="text-sm font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2 mb-4"><MapPin size={14} style={{ color: primaryColor }} /> Local da Obra</h4>
                  {isEditMode ? (
                    <div className="space-y-3 bg-gray-50 p-4 rounded-xl border border-gray-200">
                      <div className="grid grid-cols-3 gap-3">
                        <div className="col-span-1"><label className="text-xs font-bold text-gray-400 mb-1 block">CEP</label><input type="text" className="w-full p-2 border rounded text-sm" value={formData.endereco_obra?.cep || ''} onChange={e => setFormData({ ...formData, endereco_obra: { ...formData.endereco_obra, cep: e.target.value } })} /></div>
                        <div className="col-span-2"><label className="text-xs font-bold text-gray-400 mb-1 block">Logradouro</label><input type="text" className="w-full p-2 border rounded text-sm" value={formData.endereco_obra?.logradouro || ''} onChange={e => setFormData({ ...formData, endereco_obra: { ...formData.endereco_obra, logradouro: e.target.value } })} /></div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div><label className="text-xs font-bold text-gray-400 mb-1 block">Número</label><input type="text" className="w-full p-2 border rounded text-sm" value={formData.endereco_obra?.numero || ''} onChange={e => setFormData({ ...formData, endereco_obra: { ...formData.endereco_obra, numero: e.target.value } })} /></div>
                        <div><label className="text-xs font-bold text-gray-400 mb-1 block">Bairro</label><input type="text" className="w-full p-2 border rounded text-sm" value={formData.endereco_obra?.bairro || ''} onChange={e => setFormData({ ...formData, endereco_obra: { ...formData.endereco_obra, bairro: e.target.value } })} /></div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div><label className="text-xs font-bold text-gray-400 mb-1 block">Cidade</label><input type="text" className="w-full p-2 border rounded text-sm" value={formData.endereco_obra?.cidade || ''} onChange={e => setFormData({ ...formData, endereco_obra: { ...formData.endereco_obra, cidade: e.target.value } })} /></div>
                        <div><label className="text-xs font-bold text-gray-400 mb-1 block">Estado</label><input type="text" className="w-full p-2 border rounded text-sm" value={formData.endereco_obra?.estado || ''} onChange={e => setFormData({ ...formData, endereco_obra: { ...formData.endereco_obra, estado: e.target.value } })} /></div>
                      </div>
                    </div>
                  ) : (
                    project.endereco_obra ? (
                      <div className="flex items-start gap-4">
                        <div className="mt-1 p-2 bg-green-50 rounded-lg" style={{ color: primaryColor }}><MapPin size={24} /></div>
                        <div>
                          <p className="text-lg font-bold text-gray-800">{project.endereco_obra.logradouro}, {project.endereco_obra.numero}</p>
                          <p className="text-gray-600">{project.endereco_obra.bairro}</p>
                          <p className="text-sm text-gray-500">{project.endereco_obra.cidade} - {project.endereco_obra.estado}</p>
                          {project.endereco_obra.cep && <p className="text-xs text-gray-400 mt-1 font-mono">CEP: {project.endereco_obra.cep}</p>}
                        </div>
                      </div>
                    ) : <p className="text-sm text-gray-400 italic">Endereço não cadastrado.</p>
                  )}
                </div>
              </div>

              {/* 3. Briefings */}
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 w-full">
                <div className="flex items-center justify-between mb-4">
                  <h4 className="text-sm font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2"><FileText size={14} style={{ color: primaryColor }} /> Briefings</h4>
                  {canCreateBriefing && !isEditMode && !isLoadingBriefings && briefings.length === 0 && (
                    <button
                      onClick={() => void openBriefingStart()}
                      className="flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-primary-700 bg-primary-50 border border-primary-200 rounded-lg hover:bg-primary-100 transition-colors"
                    >
                      <Plus size={12} /> Criar briefing
                    </button>
                  )}
                </div>
                {isLoadingBriefings ? <div className="text-center py-4 text-gray-400">Carregando...</div> : briefings.length === 0 ? <p className="text-sm text-gray-400 italic">Nenhum briefing vinculado.</p> : (
                  <div className="space-y-3">
                    {briefings.map(b => (
                      <div key={b.id} className="group p-4 border border-gray-100 bg-gray-50 rounded-xl hover:border-primary-200 hover:bg-primary-50 transition-all cursor-pointer flex justify-between items-center" onClick={() => onViewBriefing && onViewBriefing(b.id)}>
                        <div>
                          <p className="font-bold text-gray-800 group-hover:text-primary-700">{getBriefingDisplayName(b)}</p>
                          <p className="text-xs text-gray-500 mt-1 flex items-center gap-1"><Calendar size={10} /> {formatDateTime(b.created_at)}</p>
                        </div>
                        <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-gray-400 group-hover:text-primary-500 shadow-sm border border-gray-100"><Eye size={16} /></div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 4. Referências */}
              <ProjectReferencesCard projectId={project.id} />

              {/* 5. Eletros e mobiliário (Item 302: agrupado pelo briefing do projeto) */}
              <ProjectItemsCard projectId={project.id} />

              {/* 6. Atas de Reunião */}
              {!isEditMode && <ProjectMeetingMinutes projectId={project.id} />}

            </div>
          </div>
        )}
        {isTaskModalOpen && (
          <TaskDetailsModal
            isOpen={isTaskModalOpen}
            onClose={handleCloseTaskModal}
            task={selectedTask}
            fixedProjectId={project.id}
            fixedColumnId={targetColumnId || undefined}
            onSave={handleTaskSaved}
            onUpdate={handleTaskUpdate}
            onDelete={handleTaskDelete}
          />
        )}

        <ProjectGuestsModal
          projectId={project.id}
          officeId={officeId}
          isOpen={isGuestsModalOpen}
          onClose={() => setIsGuestsModalOpen(false)}
        />

        <ProjectTeamModal
          projectId={project.id}
          isOpen={isTeamModalOpen}
          onClose={() => setIsTeamModalOpen(false)}
        />

        <ProjectBriefingStartModal
          isOpen={isBriefingStartOpen}
          templates={planHas('briefing_custom_templates') ? templates : templates.filter((t: any) => t.is_system_template)} // Item 276.3: sem modelos personalizados no plano, só os de sistema
          onClose={() => { if (!isCopyingBriefing) setIsBriefingStartOpen(false); }}
          onStart={(t) => { setIsBriefingStartOpen(false); onCreateBriefing?.(t.id, t.name); }}
          copyOptions={briefingCopyOptions}
          onCopy={(c) => void handleCopyBriefing(c)}
          copying={isCopyingBriefing}
        />

        {isFinanceModalOpen && (
          <ProjectFinanceModal
            projectId={project.id}
            isOpen={isFinanceModalOpen}
            onClose={() => setIsFinanceModalOpen(false)}
          />
        )}

        {/* Item 266 (R4): recolher para acompanhamento — pergunta quando há tarefa aberta fora da Geral */}
        {isEmObraModalOpen && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
              <div className="flex items-center gap-3 mb-5">
                <div className="p-2 rounded-lg bg-primary-50">
                  <HardHat size={22} className="text-primary-600" />
                </div>
                <h2 className="text-lg font-bold text-gray-900">{TXT_RECOLHER_TITLE}</h2>
              </div>

              {isLoadingEmObra ? (
                <div className="flex items-center justify-center py-8">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-500" />
                </div>
              ) : (
                <div className="space-y-3 mb-6">
                  {emObraPendingCount !== null && (emObraPendingCount > 0 ? (
                    <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                      <AlertTriangle size={16} className="text-amber-600 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-amber-800">{txtRecolherPendentes(emObraPendingCount)}</p>
                        {/* Item 266 (R4b): quais tarefas serão concluídas */}
                        <ul className="mt-2 list-disc pl-5 space-y-0.5 text-sm text-amber-900">
                          {emObraPendingNames.slice(0, RECOLHER_MAX_NOMES).map((name, i) => (
                            <li key={i} className="truncate">{name}</li>
                          ))}
                        </ul>
                        {emObraPendingCount > RECOLHER_MAX_NOMES && (
                          <p className="mt-1 text-xs text-amber-700">{txtEMais(emObraPendingCount - RECOLHER_MAX_NOMES)}</p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm font-medium text-gray-800">{TXT_RECOLHER_SEM_PENDENTES}</p>
                  ))}
                  <p className="text-sm text-gray-600">{TXT_RECOLHER_BODY_1}</p>
                  <p className="text-sm text-gray-600">{TXT_RECOLHER_BODY_2}</p>
                  {lifecycleError && <p className="text-sm font-medium text-red-600">{lifecycleError}</p>}
                </div>
              )}

              <div className="flex gap-3 justify-end">
                <button
                  onClick={() => setIsEmObraModalOpen(false)}
                  disabled={isLifecycleSubmitting}
                  className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 border border-gray-300 rounded-lg transition-colors disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleConfirmEmObra}
                  disabled={isLoadingEmObra || isLifecycleSubmitting || emObraPendingCount === null}
                  className="px-4 py-2 text-sm font-medium bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 transition-colors flex items-center gap-2"
                >
                  <HardHat size={14} />
                  {(emObraPendingCount ?? 0) > 0 ? TXT_CONCLUIR_E_RECOLHER : TXT_RECOLHER_CONFIRMA}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Item 266 (R4, D6): reabrir com confirmação */}
        {isReabrirModalOpen && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
              <div className="flex items-center gap-3 mb-5">
                <div className="p-2 rounded-lg bg-primary-50">
                  <RotateCcw size={22} className="text-primary-600" />
                </div>
                <h2 className="text-lg font-bold text-gray-900">{TXT_REABRIR_TITLE}</h2>
              </div>
              {isLoadingReabrir ? (
                <div className="flex items-center justify-center py-8">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-500" />
                </div>
              ) : reabrirResult ? (
                /* Item 266 (R4b): o que o reabrir fez com as tarefas do recolhimento */
                <div className="space-y-3 mb-6">
                  <p className="text-sm font-medium text-gray-800">{txtDevolvidas(reabrirResult.devolvidas)}</p>
                  {reabrirResult.puladas > 0 && (
                    <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                      <AlertTriangle size={16} className="text-amber-600 mt-0.5 shrink-0" />
                      <p className="text-sm text-amber-800">{txtPuladas(reabrirResult.puladas)}</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3 mb-6">
                  {(reabrirCiclo?.tarefas_concluidas ?? 0) > 0 ? (
                    <p className="text-sm font-medium text-gray-800">{txtReabrirPergunta(reabrirCiclo!.tarefas_concluidas)}</p>
                  ) : (
                    <p className="text-sm text-gray-600">{TXT_REABRIR_BODY}</p>
                  )}
                  {lifecycleError && <p className="text-sm font-medium text-red-600">{lifecycleError}</p>}
                </div>
              )}
              <div className="flex flex-wrap gap-3 justify-end">
                {reabrirResult ? (
                  <button
                    onClick={handleCloseReabrirResult}
                    className="px-4 py-2 text-sm font-medium bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
                  >
                    OK
                  </button>
                ) : (reabrirCiclo?.tarefas_concluidas ?? 0) > 0 ? (
                  <>
                    <button
                      onClick={() => handleConfirmReabrir(true)}
                      disabled={isLifecycleSubmitting}
                      className="px-4 py-2 text-sm font-medium bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 transition-colors flex items-center gap-2"
                    >
                      <RotateCcw size={14} />
                      {TXT_DEVOLVER}
                    </button>
                    <button
                      onClick={() => handleConfirmReabrir(false)}
                      disabled={isLifecycleSubmitting}
                      className="px-4 py-2 text-sm font-medium text-primary-600 bg-white border border-primary-600 rounded-lg hover:bg-primary-50 disabled:opacity-50 transition-colors"
                    >
                      {TXT_MANTER}
                    </button>
                    <button
                      onClick={() => setIsReabrirModalOpen(false)}
                      disabled={isLifecycleSubmitting}
                      className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 border border-gray-300 rounded-lg transition-colors disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => setIsReabrirModalOpen(false)}
                      disabled={isLifecycleSubmitting}
                      className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 border border-gray-300 rounded-lg transition-colors disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={() => handleConfirmReabrir(false)}
                      disabled={isLifecycleSubmitting || isLoadingReabrir}
                      className="px-4 py-2 text-sm font-medium bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 transition-colors flex items-center gap-2"
                    >
                      <RotateCcw size={14} />
                      {TXT_REABRIR_CONFIRMA}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  </>);
};

export default ProjectDetailsView;