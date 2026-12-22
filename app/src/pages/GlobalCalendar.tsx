import { taskDayKey, storedDayISO, localISODate } from '../utils/dateOnly.ts';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSystemDialog } from '../hooks/useSystemDialog.tsx';
import { Calendar as BigCalendar, dateFnsLocalizer, Views } from 'react-big-calendar';
import withDragAndDrop from 'react-big-calendar/lib/addons/dragAndDrop';
import CalendarToolbar from '../components/calendar/CalendarToolbar.tsx';
import PageErrorBoundary from '../components/ui/PageErrorBoundary.tsx';
import ThreeDayView from '../components/calendar/ThreeDayView.tsx';
import DayTasksSheet, { DaySheetEvent } from '../components/calendar/DayTasksSheet.tsx';
import { format, parse, startOfWeek, getDay, startOfDay, endOfDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';

import 'react-big-calendar/lib/css/react-big-calendar.css';
import 'react-big-calendar/lib/addons/dragAndDrop/styles.css';

import { teamService, ProfileRecord } from '../services/teamService';
import { calendarService } from '../services/calendarService.ts';
import { useAuth } from '../contexts/AuthContext';
import { useIsMobile } from '../hooks/useIsMobile.ts';
import { useLiveRefresh } from '../hooks/useLiveRefresh.ts';
import { buildPriorityPalette, priorityCssColor, priorityCssTextColor, rgbCss, type PriorityKey, type PriorityPalette } from '../utils/priorityColors.ts';
import { comparePriorityDesc } from '../utils/priorityOrder.ts';
import { personCardTint, personCardTintVars, type PersonCardTint } from '../utils/personCardTint.ts';
import { projectTaskService, ProjectTask } from '../services/projectTaskService';
import { taskRecurrenceService } from '../services/taskRecurrenceService';
import { recalculateTaskEstimate, resolveWorkDaySplit, WorkDaySplitBlock } from '../services/taskEstimateService';
import { leaveStandbyOnSchedule } from '../utils/standbyRules.ts';
import { officeSettingsService } from '../services/officeSettingsService';
import { userPreferencesService } from '../services/userPreferencesService';
import { officeMemberColorsService } from '../services/officeMemberColorsService';
import { taskTimeBlockService } from '../services/taskTimeBlockService.ts';
import { getPersonColor, resolvePersonHue, clampThemeSaturationLightness, circularHueDiff, type PersonColor } from '../utils/personColors';
import { getContrastTextColorFromRgb, hexToRgb } from '../utils/colors';
import TaskDetailsModal from '../components/projects/modals/TaskDetailsModal';
import { useUserRole } from '../hooks/useUserRole';
import { useViewMemory } from '../hooks/useViewMemory.ts';
import { useTheme } from '../contexts/ThemeContext';
import SectorDot from '../components/ui/SectorDot.tsx';
import { humanizeDbMessage } from '../utils/dbRoleMessage.ts';
import { personalBoard as personalStore, usePersonalKanban } from '../hooks/usePersonalKanban.ts';
import PersonalCalendarEvent from '../components/personal/PersonalCalendarEvent.tsx';
import PersonalCardWindow from '../components/personal/PersonalCardWindow.tsx';
import { currentCardOfSeries, previewRepeatDates, type PersonalCalendarKind } from '../utils/personalKanban.ts';
import type { PersonalCard } from '../types/personalKanban.ts';

import { projectNameOf, withProjectTitle } from '../utils/projectLabel.ts'; // Bloco 37: projeto que não se lê = "Projeto indisponível"; B2: o nome pela função do banco
import { taskProjectTitleService, type TaskProjectTitles } from '../services/taskProjectTitleService.ts';
import {
    Loader2, Filter, Calendar as CalendarIcon, Clock,
    ChevronDown, GripVertical,
    ArrowUpDown, ListFilter, FolderOpen, CircleDashed, ListTodo,
    MessageSquare, AlignLeft, X, Users, AlertTriangle
} from 'lucide-react';

// Item 142, migrado pela Investigação 7 Etapa 2: até aqui, filtro de colaborador do
// sidebar persistido por navegador (localStorage). A partir de agora a fonte de
// verdade é a conta (tabela user_preferences, ver userPreferencesService) — esta
// chave só é LIDA, uma única vez dentro de loadData, pra migrar quem ainda não tem
// preferência salva na conta. Nunca mais é ESCRITA por este arquivo.
const CALENDAR_ASSIGNEE_STORAGE_KEY = 'tramo:calendar:selectedUserId';

const toLocalDateString = (d: Date): string => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
};

const parseDateSafe = (dateStr: string): Date => {
    const normalized = dateStr
        .replace(' ', 'T')
        .replace(/\+00$/, '+00:00');
    return new Date(normalized);
};

// Distingue tarefa "Dia Todo" (start/due gravados à meia-noite UTC) checando o HORÁRIO
// real após o parse — não o formato da string bruta (que sempre tem espaço vindo do
// banco, '2026-08-06 00:00:00+00', então checar 'T'/espaço nunca disparava certo pra
// tarefas carregadas do banco). Mesma lógica de TaskDetailsModal.tsx (isAllDayTimestamp),
// duplicada aqui de propósito — os dois arquivos não compartilham módulo de utilidades.
const isAllDayTimestamp = (startRaw: string, dueRaw: string): boolean => {
    const start = parseDateSafe(startRaw);
    const due = parseDateSafe(dueRaw);
    return start.getUTCHours() === 0 && start.getUTCMinutes() === 0 && due.getUTCHours() === 0 && due.getUTCMinutes() === 0;
};

// Item 144 (2º ajuste — "pisca-pisca" em tarefas com horário específico hoje):
// critério unificado pra comparar por DIA DE CALENDÁRIO local em TODOS os casos,
// nunca por instante exato — uma tarefa com due_date ainda hoje nunca conta como
// "no passado" por este critério, mesmo que o horário programado já tenha passado;
// só due_date de ontem ou anterior conta. (Precisão de hora pra outros usos do
// sistema não é afetada — esta função é só pro critério de "reaparecer no
// sidebar", não mexe em mais nada.)
//
// A extração do dia certo ainda precisa de método diferente conforme a convenção
// de armazenamento (não dá pra unificar isso sem reintroduzir bug): Dia Todo grava
// meia-noite UTC (mesma convenção de isAllDayTimestamp acima) — só getUTC* recupera
// o dia local pretendido corretamente, igual ao Item 144 original. Horário
// específico é um instante real — usar getUTC* nesse caso erraria o dia pra
// qualquer horário entre ~21h e 23h59 local (Brasil, UTC-3), onde o instante já
// virou o dia seguinte em UTC; getters locais (sem UTC) resolvem certo. A
// COMPARAÇÃO final, depois de extrair o dia certo dos dois jeitos, é uma linha só,
// sem diferença de precisão entre os dois casos.
const isDueDateInPast = (dueDateRaw: string): boolean => {
    const parsed = parseDateSafe(dueDateRaw);
    if (isNaN(parsed.getTime())) return false;
    const now = new Date();
    const todayLocalDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const looksAllDay = parsed.getUTCHours() === 0 && parsed.getUTCMinutes() === 0;
    const dueLocalDay = looksAllDay
        ? new Date(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
        : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
    return dueLocalDay < todayLocalDay;
};

// Item 224 (correção, 2º ajuste) — a tarefa já foi arquivada NESTA rodada de
// revisão se existir algum task_time_blocks dela com created_at >= a última
// entrada em 'review' (enteredReviewAt). Sem isso, cada ida-e-volta pelo
// calendário (mesmo dentro da mesma rodada) arquivava de novo — achado do Pedro
// testando "PLANTA BAIXA (EP01)" (3 blocos seguidos na mesma segunda-feira).
const hasArchivedBlockThisRound = (taskId: string, enteredReviewAt: string | undefined, blocks: { task_id: string; created_at: string }[]): boolean => {
    if (!enteredReviewAt) return false;
    const enteredAt = parseDateSafe(enteredReviewAt).getTime();
    return blocks.some(b => b.task_id === taskId && parseDateSafe(b.created_at).getTime() >= enteredAt);
};

// Item 224 (correção) — "stale" só se o agendamento for mais antigo que a ÚLTIMA
// vez que a tarefa reentrou em 'review' (via task_status_history, Item 15) E a
// tarefa ainda NÃO tiver sido arquivada nesta mesma rodada (no máximo 1
// arquivamento por rodada — 2º ajuste, ver hasArchivedBlockThisRound). Sem
// histórico (tarefa reentrou antes do Item 15 existir), cai no critério antigo
// do Item 144 — due_date só no passado, sem comparar timestamp nenhum.
const evaluateStaleReview = (t: { status?: string; due_date?: string | null }, enteredReviewAt: string | undefined, alreadyArchivedThisRound: boolean): boolean => {
    if (t.status !== 'review' || !t.due_date) return false;
    if (enteredReviewAt) {
        if (alreadyArchivedThisRound) return false;
        return parseDateSafe(t.due_date).getTime() < parseDateSafe(enteredReviewAt).getTime();
    }
    return isDueDateInPast(t.due_date);
};

const hexToRgba = (hex: string, alpha: number) => {
    let c: any;
    if (!hex) return `rgba(8, 145, 178, ${alpha})`;
    hex = hex.replace(/"/g, '');
    if (/^#([A-Fa-f0-9]{3}){1,2}$/.test(hex)) {
        c = hex.substring(1).split('');
        if (c.length === 3) c = [c[0], c[0], c[1], c[1], c[2], c[2]];
        c = '0x' + c.join('');
        return 'rgba(' + [(c >> 16) & 255, (c >> 8) & 255, c & 255].join(',') + ',' + alpha + ')';
    }
    return hex;
};

const getStatusBorderColor = (status?: string, completed?: boolean) => {
    if (completed || status === 'done') return '#00c875';
    switch (status) {
        case 'stuck':
        case 'blocked': return '#e2445c';
        case 'doing':
        case 'in_progress': return '#fdab3d';
        case 'review': return '#0073ea';
        case 'todo': return '#94a3b8';
        default: return '#e2e8f0';
    }
};

const locales = { 'pt-BR': ptBR };
const localizer = dateFnsLocalizer({ format, parse, startOfWeek, getDay, locales });

// Item 280 — A-2a (20/10/2026): datas e títulos em português, na ordem do português, no computador e no celular
// (a biblioteca só traduzia as palavras: "terça-feira out 20"). Dia: "terça-feira, 20 de out."; Semana/3 dias:
// "20 de out. – 26 de out. de 2026"; Mês: "outubro de 2026"; Agenda: "20/10/2026 – 19/11/2026" e "ter, 21/10".
type RbcRange = { start: Date; end: Date };
type RbcLocalizer = { format: (value: Date, fmt: string, culture?: string) => string };
const calendarFormats = {
    dayHeaderFormat: (date: Date, culture: string | undefined, loc: RbcLocalizer) => loc.format(date, "EEEE, d 'de' MMM'.'", culture),
    dayRangeHeaderFormat: ({ start, end }: RbcRange, culture: string | undefined, loc: RbcLocalizer) =>
        `${loc.format(start, "d 'de' MMM'.'", culture)} – ${loc.format(end, "d 'de' MMM'.' 'de' yyyy", culture)}`,
    monthHeaderFormat: (date: Date, culture: string | undefined, loc: RbcLocalizer) => loc.format(date, "MMMM 'de' yyyy", culture),
    agendaHeaderFormat: ({ start, end }: RbcRange, culture: string | undefined, loc: RbcLocalizer) =>
        `${loc.format(start, 'dd/MM/yyyy', culture)} – ${loc.format(end, 'dd/MM/yyyy', culture)}`,
    agendaDateFormat: (date: Date, culture: string | undefined, loc: RbcLocalizer) => loc.format(date, 'EEE, dd/MM', culture),
};
// A-2b: no celular o Mês tem os dias da semana com uma letra (D S T Q Q S S, como no iPhone) e o número sem o zero
const mobileCalendarFormats = {
    ...calendarFormats,
    weekdayFormat: (date: Date, culture: string | undefined, loc: RbcLocalizer) => loc.format(date, 'EEEEE', culture),
    dateFormat: (date: Date, culture: string | undefined, loc: RbcLocalizer) => loc.format(date, 'd', culture),
};
// os textos da biblioteca (barra, Agenda, "+N mais") — iguais em todas as larguras
const calendarMessages = {
    next: 'Próximo', previous: 'Anterior', today: 'Hoje', month: 'Mês', week: 'Semana', work_week: 'Semana', day: 'Dia', agenda: 'Agenda',
    threeDay: '3 dias',
    date: 'Data', time: 'Hora', event: 'Tarefa', allDay: 'Dia todo', noEventsInRange: 'Nenhuma tarefa neste período.',
    showMore: (total: number) => `+${total} mais`,
};
const HIDE_WEEKENDS_KEY = '@tramo:calendar:hideWeekends'; // Item 274.20
const DnDCalendar = withDragAndDrop(BigCalendar);
// Item 280 (C-1): no celular nenhum evento arrasta nem estica
const neverMoveOnMobile = (): boolean => false;
// Item 283.1: no celular cada horário da grade (Dia e 3 dias) leva a própria data, para o toque saber onde caiu
const mobileSlotProps = (d: Date) => ({ 'data-slot': String(d.getTime()) });
// Item 280 — A-2b (20/10/2026): as vistas do celular (Dia · 3 dias · Mês · Agenda) e as do computador (iguais às de
// sempre). No Mês do celular cada tarefa é só uma barrinha na cor da prioridade, sem texto (MobileMonthBar); tocar no
// dia abre a lista das tarefas daquele dia (DayTasksSheet). Objetos fora do componente para a identidade ser estável.
const MOBILE_VIEWS = { day: true, threeDay: ThreeDayView, month: true, agenda: true };
const DESKTOP_VIEWS = ['month', 'week', 'work_week', 'day', 'agenda'];
const MobileMonthBar = (): null => null;
// O número do dia no Mês do celular é um botão que abre a lista do dia. Fica fora do componente (regra do projeto:
// componente nunca é definido dentro de outro); a ação chega por contexto, porque a biblioteca só passa data e rótulo.
const MonthDayOpenContext = React.createContext<(d: Date) => void>(() => {});
const MobileMonthDateHeader = ({ date, label }: { date: Date; label: string }) => {
    const openDay = React.useContext(MonthDayOpenContext);
    return <button type="button" className="rbc-button-link tramo-month-day" onClick={() => openDay(date)}>{label}</button>;
};
const MOBILE_MONTH_COMPONENTS = { event: MobileMonthBar, dateHeader: MobileMonthDateHeader };

const PRIORITY_OPTIONS = [
    { id: 'all', label: 'Todas' }, { id: 'urgent', label: 'Urgente' },
    { id: 'high', label: 'Alta' }, { id: 'medium', label: 'Média' }, { id: 'low', label: 'Baixa' },
];

// Item 143: Standby e Concluído removidos das opções — decisão do Pedro, confirmado
// cosmeticamente inalcançáveis no sidebar "A Agendar" (Concluído bloqueado por
// !t.completed em unscheduledTasks; Standby inalcançável porque o filtro de
// colaborador nunca oferece um "Todos" real), então selecioná-los sempre resultava
// em lista vazia sem explicação. Sem mudança de comportamento, só clareza de UI.
const STATUS_OPTIONS = [
    { id: 'all', label: 'Todos' }, { id: 'todo', label: 'A Fazer' },
    { id: 'doing', label: 'Fazendo' }, { id: 'review', label: 'Revisão' }, { id: 'stuck', label: 'Travado' },
];

// Investigação 7, Etapa 1 — lista própria pro filtro do CALENDÁRIO (não da sidebar):
// inclui "Concluído" (removido do STATUS_OPTIONS acima só por motivo específico da
// sidebar, que não se aplica aqui — tarefa concluída aparece normalmente no
// calendário) e não inclui "Standby" (decisão do Pedro — o toggle "Mostrar Standby"
// já existente continua sendo o único controle disso no calendário). Usa 'in_progress'
// como id (valor real gravado no banco, confirmado em CLAUDE.md/TaskDetailsModal.tsx —
// 'doing' do STATUS_OPTIONS da sidebar é só rótulo, nunca é o valor persistido),
// evitando reproduzir aqui o mesmo problema.
const CALENDAR_STATUS_OPTIONS = [
    { id: 'all', label: 'Todos' }, { id: 'todo', label: 'A Fazer' },
    { id: 'in_progress', label: 'Fazendo' }, { id: 'review', label: 'Revisão' },
    { id: 'stuck', label: 'Travado' }, { id: 'done', label: 'Concluído' },
];

// Investigação 7, achado 1 — grupos de sinônimos confirmados no banco (dado legado
// 'doing'/'stuck', já padronizado pro Pedro em 23/09/2026 pra 'in_progress'/'blocked' —
// mantido aqui como defesa, caso alguma linha antiga volte a aparecer por qualquer
// caminho fora do app). Único ponto de verdade pros dois filtros de status deste
// arquivo (sidebar e calendário) — antes cada um tinha seu próprio if/else duplicado,
// e só cobria 'stuck'/'blocked', nunca 'doing'/'in_progress'.
const STATUS_SYNONYM_GROUPS: string[][] = [
    ['in_progress', 'doing'],
    ['stuck', 'blocked'],
];
const matchesStatusFilter = (task: { status?: string | null; completed?: boolean }, filterId: string): boolean => {
    if (filterId === 'all') return true;
    if (filterId === 'done') return task.status === 'done' || !!task.completed;
    const group = STATUS_SYNONYM_GROUPS.find(g => g.includes(filterId));
    return (group || [filterId]).includes(task.status || '');
};

interface TaskWithProject extends ProjectTask {
    project?: { id?: string | null; nome_project: string; } | null;
    // Tarefa de setor: project_id NULL, column_id aponta pra uma coluna de
    // office_sectors (project_columns.sector_id preenchido). Embed usado pra
    // exibir o nome do setor como fallback quando não há projeto.
    column?: { sector_id?: string | null; sector?: { name: string; color?: string | null } | null } | null;
    completed?: boolean;
    status?: string;
    task_status?: string;
    estimated_hours?: number;
    programmed_hours?: number;
    is_checklist_item?: boolean;
    parent_task_id?: string;
    original_id?: string;
}

interface CalendarEvent {
    id: string;
    title: string;
    start: Date;
    end: Date;
    resource: TaskWithProject;
    allDay?: boolean;
    blockId?: string;
    /** O "Meu Kanban" (12/11/2026): o cartão pessoal com data — só da própria pessoa; não é tarefa */
    personal?: PersonalCard;
    /** o cartão, o concluído ou a prévia de uma próxima repetição (o clique abre o cartão atual da série) */
    personalKind?: PersonalCalendarKind;
}

const hhmmDe = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

// Item 278.1b — as regras da carga, num lugar só (usadas pela carga inteira e pela releitura de uma tarefa).
interface CalendarLoadFilters {
    /** projetos do escritório não arquivados */
    projectIdSet: Set<string>;
    /** projetos em acompanhamento ("Em Obra") */
    emObraProjectIds: Set<string>;
    /** fases Geral dos projetos em acompanhamento */
    geralColumnIds: Set<string>;
    /** B2 (11/11/2026): o nome do projeto que a pessoa não lê (a proposta, depois do Bloco 37), por id da tarefa — vindo da
     *  função do banco task_project_titles; a tarefa que está aqui (e não é de projeto arquivado) passa, com o nome */
    titles: TaskProjectTitles | null;
}

/** B2: a função do banco devolveu a tarefa e o projeto dela não está arquivado — ela passa mesmo sem o projeto ser lido */
const passesHiddenProject = (taskId: string | undefined, f: CalendarLoadFilters): boolean => {
    if (!taskId || !f.titles) return false;
    const t = f.titles.get(taskId);
    return !!t && !t.archived;
};

/** Tarefa de projeto em acompanhamento só aparece se estiver na Geral; com projeto, só se o projeto não estiver arquivado (Item 192) — ou se a função do banco a devolveu (B2). */
const passesCalendarFilters = (t: { id?: string; project_id?: string | null; column_id?: string | null }, f: CalendarLoadFilters): boolean => {
    if (t.project_id && f.emObraProjectIds.has(t.project_id) && !(t.column_id && f.geralColumnIds.has(t.column_id))) return false;
    return !t.project_id || f.projectIdSet.has(t.project_id) || passesHiddenProject(t.id, f);
};

/** A tarefa entra na carga: com data (calendário) ou sem data e com responsável (lista "A agendar"). */
const isCalendarListed = (t: { due_date?: string | null; start_date?: string | null; assignee_id?: string | null }): boolean =>
    !!t.due_date || (!t.start_date && !!t.assignee_id);

const normalizeCalendarTask = (t: any, titles: TaskProjectTitles | null): TaskWithProject => ({
    ...withProjectTitle(t, titles), // B2: o nome do projeto que não se lê, pela função do banco (e a marca project_hidden)
    status: t.status || t.task_status || (t.completed ? 'done' : 'standby'),
    is_checklist_item: false,
    // Colaborador de Tarefa: mesmo padrão de collaborator_ids de getAllTasksGlobal/Dashboard.tsx/TaskCenter.tsx;
    // tarefas do legado (sem o join) ficam sem colaborador.
    collaborator_ids: t.collaborators ? t.collaborators.map((c: any) => c.user_id) : []
});

/** Item de checklist: com projeto, só se o projeto for do escritório e não arquivado (ou a função do banco devolveu a tarefa principal — B2); sem projeto, só do escritório. */
const checklistPassesFilters = (item: any, f: CalendarLoadFilters, officeId: string): boolean => {
    const pt = item?.parent_task;
    if (!pt) return false;
    if (pt.project_id) {
        if (!f.projectIdSet.has(pt.project_id) && !passesHiddenProject(pt.id, f)) return false;
    } else if (pt.office_id !== officeId) {
        return false;
    }
    return passesCalendarFilters({ id: pt.id, project_id: pt.project_id, column_id: pt.column_id }, f);
};

const checklistToCalendarTask = (item: any, titles: TaskProjectTitles | null): TaskWithProject => {
    const parent = withProjectTitle(item.parent_task, titles); // B2: o projeto da tarefa principal, com o nome da função
    const itemStatus = item.status || (item.completed ? 'done' : 'todo');
    return {
        id: `chk_${item.id}`,
        original_id: item.id,
        project_id: parent.project_id,
        office_id: parent.office_id,
        column_id: parent.column_id,
        content: item.content,
        priority: parent.priority,
        start_date: parent.start_date,
        due_date: parent.due_date,
        status: itemStatus,
        task_status: itemStatus,
        completed: item.completed,
        assignee_id: item.assignee_id,
        user_id: item.user_id,
        created_at: item.created_at,
        created_by: item.created_by ?? null, // Item 306: quem criou o item (apagar: a gestão ou o autor)
        estimated_hours: 0,
        order_index: 9999,
        is_checklist_item: true,
        parent_task_id: parent.id,
        project: parent.project,
        project_hidden: parent.project_hidden === true // B2
    } as TaskWithProject;
};

const HourDropdown: React.FC<{ value: number; onChange: (v: number) => void; }> = ({ value, onChange }) => {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    return (
        <div className="relative" ref={ref}>
            <button type="button" onClick={() => setOpen(!open)} className="px-2 py-1 bg-white border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:border-gray-300 transition-colors min-w-[52px] text-center">
                {String(value).padStart(2, '0')}:00
            </button>
            {open && (
                <div className="absolute top-full mt-1 left-0 bg-white border border-gray-200 rounded-xl shadow-xl z-50 overflow-y-auto" style={{ maxHeight: '180px', minWidth: '80px' }}>
                    {[...Array(24)].map((_, i) => (
                        <button key={i} type="button" onClick={() => { onChange(i); setOpen(false); }} className={`w-full text-left px-3 py-1.5 text-sm hover:bg-gray-50 transition-colors ${i === value ? 'font-bold text-primary-600 bg-primary-50' : 'text-gray-700'}`}>
                            {String(i).padStart(2, '0')}:00
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

const BusinessHoursSelector: React.FC<{ startHour: number; endHour: number; onChange: (start: number, end: number) => void; readOnly?: boolean; unavailable?: boolean; onRetry?: () => void; }> = ({ startHour, endHour, onChange, readOnly, unavailable, onRetry }) => {
    // Item 284 (acerto 3b): o horário do escritório não carregou — nada de 8–20 no seletor (mudar uma das horas gravava a
    // outra do padrão por cima); um toque tenta ler de novo
    if (unavailable) {
        return (
            <button
                type="button"
                onClick={onRetry}
                title="O horário do escritório não carregou — clique para tentar de novo"
                className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5 text-sm text-red-700 hover:bg-red-100"
            >
                <Clock size={14} className="text-red-500" />
                Horário não carregou · Tentar de novo
            </button>
        );
    }
    if (readOnly) {
        return (
            <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-3 py-1.5 text-sm text-gray-500">
                <Clock size={14} className="text-gray-400" />
                {String(startHour).padStart(2, '0')}:00 — {String(endHour).padStart(2, '0')}:00
            </div>
        );
    }
    return (
        <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-3 py-1.5 text-sm">
            <Clock size={14} className="text-gray-500" />
            <HourDropdown value={startHour} onChange={(v) => onChange(v, endHour)} />
            <span className="text-gray-400">—</span>
            <HourDropdown value={endHour} onChange={(v) => onChange(startHour, v)} />
        </div>
    );
};

// Investigação 7, Etapa 1 — dropdown de filtro do calendário (Prioridade/Status),
// mesmo padrão visual/interativo do HourDropdown acima (botão + lista absoluta,
// fecha ao clicar fora) — reaproveitado em vez de inventar um novo estilo.
const CalendarInlineFilter: React.FC<{
    icon: React.ReactNode;
    options: { id: string; label: string }[];
    value: string;
    onChange: (id: string) => void;
}> = ({ icon, options, value, onChange }) => {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const selected = options.find(o => o.id === value);

    return (
        <div className="relative" ref={ref}>
            <button type="button" onClick={() => setOpen(!open)} className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-3 py-1.5 text-sm hover:border-primary-300 transition-colors">
                {icon}
                <span className="text-gray-700 font-medium">{selected?.label}</span>
                <ChevronDown size={14} className="text-gray-400" />
            </button>
            {open && (
                <div className="absolute top-full mt-1 left-0 bg-white border border-gray-200 rounded-xl shadow-xl z-50 overflow-y-auto" style={{ maxHeight: '220px', minWidth: '140px' }}>
                    {options.map(opt => (
                        <button key={opt.id} type="button" onClick={() => { onChange(opt.id); setOpen(false); }} className={`w-full text-left px-3 py-1.5 text-sm hover:bg-gray-50 transition-colors whitespace-nowrap ${opt.id === value ? 'font-bold text-primary-600 bg-primary-50' : 'text-gray-700'}`}>
                            {opt.label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

// Colaborador de Tarefa: ids de collaborator_ids que estão entre as pessoas
// selecionadas (selectedAssignees) — mesmo critério reaproveitado pelo CustomEvent
// (grade do calendário) e pela sidebar "A Agendar", pra não duplicar a condição nos
// dois lugares. Antes, cada lugar também exigia `!selectedAssignees.includes(assigneeId)`
// (responsável NÃO selecionado) — escondia o ícone quando responsável e colaborador
// estavam selecionados ao mesmo tempo, mesmo o colaborador estando lá. Decisão do
// Pedro (28/09/2026): aparece sempre que houver pelo menos 1 colaborador
// selecionado, independente do responsável também estar. Com 1 pessoa só
// selecionada, resultado idêntico a antes — um colaborador selecionado nunca é, por
// construção, o próprio responsável da tarefa.
const getMatchingCollaboratorIds = (task: { collaborator_ids?: string[] }, selectedAssignees: string[]): string[] => {
    if (!(selectedAssignees?.length > 0) || !(task.collaborator_ids && task.collaborator_ids.length > 0)) return [];
    return task.collaborator_ids.filter((id: string) => selectedAssignees.includes(id));
};

// Ícone + bolinhas de cor dos colaboradores selecionados — reaproveitado pelo
// CustomEvent (grade, fundo colorido do evento) e pela sidebar "A Agendar" (fundo
// branco do card) — por isso ícone/tamanho são parametrizáveis, cor de cada bolinha
// vem do mesmo personColorCache já usado no seletor de pessoas. Limitado a 3
// bolinhas (+N acima disso) pra não estourar card estreito.
const CollaboratorBadge = ({
    ids, personColorCache, iconSize = 14, iconClassName = 'text-emerald-200', showDots
}: {
    ids: string[];
    personColorCache?: Map<string, PersonColor>;
    iconSize?: number;
    iconClassName?: string;
    showDots: boolean;
}) => {
    if (ids.length === 0) return null;
    // Bolinha de cor só quando 2+ PESSOAS estão selecionadas no filtro do calendário
    // (não pelo número de colaboradores da tarefa) — com 1 só, mostra apenas o ícone
    // (Correção Item 222, 29/09/2026).
    if (!showDots) {
        return <Users size={iconSize} className={`${iconClassName} flex-shrink-0`} />;
    }
    return (
        <span className="flex items-center gap-0.5 flex-shrink-0 pr-0.5" title="Colaborador(es) selecionado(s) nesta tarefa">
            <Users size={iconSize} className={`${iconClassName} flex-shrink-0`} />
            {ids.slice(0, 3).map((id) => {
                const dot = personColorCache?.get(id)?.base;
                return (
                    <span
                        key={id}
                        className="inline-block w-2 h-2 rounded-full border border-white/70 flex-shrink-0"
                        style={dot ? { backgroundColor: `rgb(${dot.r} ${dot.g} ${dot.b})` } : undefined}
                    />
                );
            })}
            {ids.length > 3 && <span className="text-[8px] font-bold leading-none flex-shrink-0">+{ids.length - 3}</span>}
        </span>
    );
};

const CustomEvent = ({ event, tasksWithComments, selectedAssignees, personColorCache }: any) => {
    if (event?.personal) return <PersonalCalendarEvent title={event.title} kind={event.personalKind} />;
    if (!event?.resource) return null;
    const isChecklist = event.resource.is_checklist_item;
    const hasDescription = !!event.resource.description;
    const hasComments = tasksWithComments?.has(event.id);
    const matchingCollaboratorIds = getMatchingCollaboratorIds(event.resource, selectedAssignees);
    const isCollaboratorView = matchingCollaboratorIds.length > 0;
    return (
        <div data-event-id={event.id} className="h-full flex flex-col justify-center px-1 leading-tight overflow-hidden">
            <div className="font-bold text-xs truncate flex items-center gap-1.5">
                {isChecklist ? <ListTodo size={12} className="text-white opacity-90" /> : null}
                {event.title}
            </div>
            <div className="text-[10px] opacity-90 flex items-center gap-1">
                <span className="min-w-0 flex items-center gap-1">
                    <FolderOpen size={8} className="flex-shrink-0" />
                    <span className="truncate">
                        {/* Bloco 37 (V1-12): projeto que não se lê (embed nulo) = "Projeto indisponível" */}
                        {isChecklist ? `(Checklist) ${projectNameOf(event.resource)}` : event.resource.project_id ? projectNameOf(event.resource) : (event.resource.column?.sector?.name || 'Geral')}
                    </span>
                </span>
                {(hasDescription || hasComments || isCollaboratorView) && (
                    <span className="ml-auto flex items-center gap-0.5 opacity-80 flex-shrink-0">
                        {hasDescription && <AlignLeft size={14} className="text-primary-200" />}
                        {hasComments && <MessageSquare size={14} className="text-amber-200" />}
                        {isCollaboratorView && <CollaboratorBadge ids={matchingCollaboratorIds} personColorCache={personColorCache} showDots={selectedAssignees.length >= 2} />}
                    </span>
                )}
            </div>
        </div>
    );
};

const GlobalCalendar: React.FC = () => {
    const role = useUserRole();
    // Item 278.2: as 4 cores das prioridades da cor do tema (a mesma regra dos selos)
    const { priorityPalette } = useTheme();

    const [tasks, setTasks] = useState<TaskWithProject[]>([]);
    // Item 274.13: avisos e confirmações pela janela do sistema (no lugar do alert/confirm do navegador)
    const { alert: systemAlert, confirm: systemConfirm, dialog: systemDialog } = useSystemDialog();
    const [teamMembers, setTeamMembers] = useState<ProfileRecord[]>([]);
    const [loading, setLoading] = useState(true);
    // Item 280 (C-1): no celular o Calendário é consulta — abre em Dia (Dia e Agenda na barra), sem arrastar, esticar nem
    // criar tocando no horário; a lista "A agendar" fica atrás de um botão. No computador nada muda.
    const isMobile = useIsMobile();
    // Item 304: voltando de um projeto aberto pela janela da tarefa (ou pelo voltar do navegador), o Calendário abre na
    // mesma visão e na mesma data
    const [view, setView] = useViewMemory('calendario:visao', () => (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 767px)').matches ? Views.DAY : Views.WEEK));
    const [unscheduledOpen, setUnscheduledOpen] = useState(false);
    useEffect(() => {
        // A-2b: no celular Mês e 3 dias existem; Semana não (vira Dia). No computador "3 dias" não existe (vira Semana).
        if (isMobile && (view === Views.WEEK || view === Views.WORK_WEEK)) setView(Views.DAY);
        if (!isMobile && view === 'threeDay') setView(Views.WEEK);
        if (!isMobile) { setUnscheduledOpen(false); setDayListDate(null); }
    }, [isMobile, view]);
    // A-2b: o dia cuja lista de tarefas está aberta (gaveta do Mês no celular)
    const [dayListDate, setDayListDate] = useState<Date | null>(null);
    const openDayList = useCallback((d: Date) => setDayListDate(d), []);


    // Item 274.20: "Ocultar fim de semana" (Semana e Mês), lembrado neste navegador. Semana escondida = vista
    // work_week (seg–sex) da biblioteca, mostrada como "Semana"; Mês escondido = CSS (.cal-hide-weekends no container)
    const [hideWeekends, setHideWeekends] = useState<boolean>(() => {
        try { return localStorage.getItem(HIDE_WEEKENDS_KEY) === 'true'; } catch { return false; }
    });
    const toggleHideWeekends = () => {
        setHideWeekends(prev => {
            const next = !prev;
            try { localStorage.setItem(HIDE_WEEKENDS_KEY, String(next)); } catch { /* sem localStorage */ }
            return next;
        });
    };
    // Correção (20/10/2026): ao estreitar a janela com o Calendário aberto, a largura passa para "celular" numa renderização
    // e o efeito acima só troca a vista na seguinte — nesse meio-tempo o calendário recebia a vista "Semana", que não existe
    // entre as vistas do celular, e quebrava (a página inteira sumia). A vista mostrada agora é sempre uma que existe na
    // largura atual (o efeito continua acertando o estado guardado).
    const safeView = isMobile
        ? (view === Views.WEEK || view === Views.WORK_WEEK ? Views.DAY : view)
        : (view === 'threeDay' ? Views.WEEK : view);
    const effectiveView = hideWeekends && safeView === Views.WEEK ? Views.WORK_WEEK : safeView;
    // A barra da biblioteca recebe só as props dela; o botão precisa do estado daqui — wrapper memoizado (muda só
    // quando a preferência muda), para não recriar o componente a cada render
    const toolbarComponent = useMemo(
        () => (props: any) => <CalendarToolbar {...props} hideWeekends={hideWeekends} onToggleWeekends={toggleHideWeekends} mobile={isMobile} />,
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [hideWeekends, isMobile]
    );
    const [date, setDate] = useViewMemory('calendario:data', () => new Date());
    const [businessHours, setBusinessHours] = useState({ start: 8, end: 20 });
    const [savingBusinessHours, setSavingBusinessHours] = useState(false);
    // Item 284 (acerto 3b): a leitura do horário do escritório falhou — o seletor não deixa mudar até ler de verdade
    const [businessHoursFailed, setBusinessHoursFailed] = useState(false);
    const [officeId, setOfficeId] = useState<string>('');
    const [themeColor, setThemeColor] = useState('#0891b2');

    const [currentUserId, setCurrentUserId] = useState<string>('');
    // Investigação 7, Etapa 2 — seleção múltipla (antes, uma pessoa só). Sempre com
    // pelo menos 1 id (garantido no toggle do checkbox e na resolução inicial).
    const [selectedAssignees, setSelectedAssignees] = useState<string[]>([]);
    // Marca se a preferência da conta já foi carregada — evita a gravação de volta
    // (efeito mais abaixo) rodar antes da resolução inicial em loadData terminar.
    const [assigneesResolved, setAssigneesResolved] = useState(false);
    const [showFilterDropdown, setShowFilterDropdown] = useState(false);
    // Investigação 7, Etapa 2 — fecha o seletor de pessoas ao clicar fora, mesmo
    // padrão já usado em HourDropdown/CalendarInlineFilter neste arquivo.
    const assigneeFilterRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const handler = (e: MouseEvent) => { if (assigneeFilterRef.current && !assigneeFilterRef.current.contains(e.target as Node)) setShowFilterDropdown(false); };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);
    // Investigação 7, Etapa 3 — cor de cada pessoa é configuração do ESCRITÓRIO
    // (office_member_colors), compartilhada entre todo mundo que abre o calendário.
    const [memberHues, setMemberHues] = useState<Record<string, number>>({});
    // Prévia ao vivo enquanto arrasta a barra de matiz — só reflete no calendário
    // localmente; grava (e vira memberHues de verdade) ao soltar/tecla/fechar.
    const [previewHue, setPreviewHue] = useState<{ personId: string; hue: number } | null>(null);
    // Item 272.8: a pré-visualização tracejada do arrasto (.rbc-addons-dnd-drag-preview) às vezes fica presa na linha de
    // "dia todo" da Semana depois de soltar (estado interno do react-big-calendar; só sumia trocando de visão). Fora de um
    // arrasto ela fica escondida por CSS (.rbc-drag-idle); o arrasto começa no onDragStart do calendário e termina ao
    // soltar (onEventDrop/onEventResize), ao soltar fora (mouseup/touchend) ou ao apertar Esc.
    // Item 272.14 (regressão): o onDragStart do calendário dispara já no mousedown — inclusive num clique simples — e
    // marcar isso em state re-renderizava a tela no meio do clique; como `components.event` é criado inline a cada
    // render, o elemento da tarefa era remontado antes do mouseup e o clique nunca chegava ao onSelectEvent. Agora a
    // classe é trocada direto no contêiner (ref), sem state e sem re-render; o React não mexe nela porque o className
    // do contêiner é fixo.
    const dragIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const dragListenersCleanupRef = useRef<(() => void) | null>(null);
    const setDragIdle = useCallback((idle: boolean) => {
        calendarContainerRef.current?.classList.toggle('rbc-drag-idle', idle);
    }, []);
    const endDragPreview = useCallback(() => {
        if (dragIdleTimerRef.current) clearTimeout(dragIdleTimerRef.current);
        dragIdleTimerRef.current = setTimeout(() => {
            setDragIdle(true);
            dragListenersCleanupRef.current?.();
            dragListenersCleanupRef.current = null;
        }, 80);
    }, [setDragIdle]);
    const beginDragPreview = useCallback(() => {
        setDragIdle(false);
        if (dragListenersCleanupRef.current) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') endDragPreview(); };
        window.addEventListener('mouseup', endDragPreview);
        window.addEventListener('touchend', endDragPreview);
        window.addEventListener('keydown', onKey);
        dragListenersCleanupRef.current = () => {
            window.removeEventListener('mouseup', endDragPreview);
            window.removeEventListener('touchend', endDragPreview);
            window.removeEventListener('keydown', onKey);
        };
    }, [setDragIdle, endDragPreview]);
    useEffect(() => () => {
        if (dragIdleTimerRef.current) clearTimeout(dragIdleTimerRef.current);
        dragListenersCleanupRef.current?.();
    }, []);
    // Qual pessoa tem o controle de cor aberto no seletor (null = nenhum).
    const [openColorPickerFor, setOpenColorPickerFor] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [priorityFilter, setPriorityFilter] = useState<string>('all');
    const [statusFilter, setStatusFilter] = useState<string>('all');
    // Investigação 7, Etapa 1 — filtros do CALENDÁRIO, separados dos da sidebar acima.
    // Sem persistência de propósito (decisão do Pedro) — voltam pra "Todas"/"Todos" ao
    // sair da página.
    const [calendarPriorityFilter, setCalendarPriorityFilter] = useState<string>('all');
    const [calendarStatusFilter, setCalendarStatusFilter] = useState<string>('all');
    // Item 189 — toggle separado pra Standby-com-projeto (Item 187 esconde por
    // padrão): fora do grupo normal de STATUS_OPTIONS de propósito, porque não
    // é "mais um status pra filtrar", é "mostrar de volta o que já foi
    // escondido" — desligado por padrão, não persiste entre sessões.
    const [showStandbyTasks, setShowStandbyTasks] = useState(false);
    // Interruptor "Estimativa" — por usuário, no banco (user_preferences), mesmo
    // padrão de selectedAssignees. Padrão true (comportamento de hoje) até a
    // preferência salva ser carregada em loadData; ver useEstimateOnDropRef abaixo
    // pro valor usado dentro de handleSelectSlot/handleDropFromOutside (useCallback
    // com deps vazias).
    const [useEstimateOnDrop, setUseEstimateOnDrop] = useState<boolean>(true);
    // Item 134: controle já existia (botão + lógica de sort em unscheduledTasks),
    // faltava só persistência — mesmo mecanismo (localStorage) já usado nos Itens
    // 1/142 desta sessão pro filtro de colaborador. Sem opção de "alfinete" aqui —
    // não foi pedido, e o padrão mais próximo deste arquivo pra preferência simples
    // sem validação (@tramo:calendarCardMode) já persiste
    // direto, sem controle de ligar/desligar a própria persistência.
    const [sortByPriority, setSortByPriority] = useState<boolean>(() => {
        return localStorage.getItem('tramo:calendar:sortByPriority') === 'true';
    });

    const [taskToEdit, setTaskToEdit] = useState<TaskWithProject | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [newTaskDefaults, setNewTaskDefaults] = useState<{ start: Date, end: Date, assignee_id?: string } | null>(null);
    const [draggedTask, setDraggedTask] = useState<TaskWithProject | null>(null);
    const draggedTaskRef = useRef<TaskWithProject | null>(null);
    useEffect(() => { draggedTaskRef.current = draggedTask; }, [draggedTask]);
    // Item 274.24: a sombra do arrasto vindo da lateral. A tarefa da lateral ainda não tem horário, e a biblioteca usa
    // o início e o fim do item só para medir o tamanho da sombra — sem eles a sombra saía com o horário quebrado
    // ("10:00AM –"). Vai com 30 min, o mesmo tamanho que ela já usava; o soltar continua lendo a tarefa de draggedTaskRef.
    const dragFromOutsidePreviewItem = useCallback(() => {
        const t = draggedTaskRef.current;
        if (!t) return null;
        const base = new Date(2000, 0, 1, 0, 0, 0);
        return { ...t, start: base, end: new Date(base.getTime() + 30 * 60 * 1000) };
    }, []);
    const [ghostTask, setGhostTask] = useState<TaskWithProject | null>(null);
    const ghostTaskRef = useRef<TaskWithProject | null>(null);
    useEffect(() => { ghostTaskRef.current = ghostTask; }, [ghostTask]);
    const selectedAssigneesRef = useRef<string[]>([]);
    useEffect(() => { selectedAssigneesRef.current = selectedAssignees; }, [selectedAssignees]);
    const useEstimateOnDropRef = useRef(true);
    useEffect(() => { useEstimateOnDropRef.current = useEstimateOnDrop; }, [useEstimateOnDrop]);
    const currentUserIdRef = useRef('');
    useEffect(() => { currentUserIdRef.current = currentUserId; }, [currentUserId]);
    // Item 199 — teamMembers/businessHours dentro de handleDropFromOutside (useCallback
    // com deps vazias, mesmo padrão dos refs acima) precisam do valor mais recente sem
    // recriar o callback.
    const teamMembersRef = useRef<ProfileRecord[]>([]);
    useEffect(() => { teamMembersRef.current = teamMembers; }, [teamMembers]);
    const businessHoursRef = useRef({ start: 8, end: 20 });
    useEffect(() => { businessHoursRef.current = businessHours; }, [businessHours]);
    // Item 224 (correção) — Map<task_id, timestamp> da última vez que cada tarefa em
    // revisão reentrou nesse status. Usado por evaluateStaleReview
    // (unscheduledTasks e archiveStaleScheduleIfNeeded) pra distinguir agendamento
    // realmente esquecido de um ajuste feito de propósito depois de reabrir (mesmo
    // com data no passado). Declarado ANTES do ref/effect abaixo, que depende dele.
    const [reviewEnteredAtMap, setReviewEnteredAtMap] = useState<Map<string, string>>(new Map());
    const reviewEnteredAtMapRef = useRef<Map<string, string>>(new Map());
    useEffect(() => { reviewEnteredAtMapRef.current = reviewEnteredAtMap; }, [reviewEnteredAtMap]);
    // Caso 4 do Item 199 — tarefa não cabe no dia, mas um bloco único ainda terminaria
    // no mesmo dia de calendário. Nada é gravado até o usuário responder.
    const [pendingSplitConfirm, setPendingSplitConfirm] = useState<{
        task: TaskWithProject;
        start: Date;
        singleBlockEnd: Date;
        splitBlocks: WorkDaySplitBlock[];
        hadNoAssignee: boolean;
        assigneeToSet: string;
    } | null>(null);
    // Investigação 7, Etapa 2 — pergunta "Para quem é esta tarefa?" ao criar avulsa
    // pelo calendário com 2+ pessoas selecionadas (ver handleSelectSlot).
    const [pendingSlotForAssignee, setPendingSlotForAssignee] = useState<{ start: Date; end: Date } | null>(null);
    const [allTimeBlocks, setAllTimeBlocks] = useState<{id: string; task_id: string; start_time: string; end_time: string; created_at: string; revision_number?: number | null}[]>([]);
    // Item 224 (correção, 2º ajuste) — allTimeBlocks dentro de handlers com deps
    // vazias (archiveStaleScheduleIfNeeded), mesmo padrão dos refs acima.
    const allTimeBlocksRef = useRef<{id: string; task_id: string; start_time: string; end_time: string; created_at: string; revision_number?: number | null}[]>([]);
    useEffect(() => { allTimeBlocksRef.current = allTimeBlocks; }, [allTimeBlocks]);
    const [initialBlockId, setInitialBlockId] = useState<string | null>(null);
    const [draggedCalendarEvent, setDraggedCalendarEvent] = useState<CalendarEvent | null>(null);
    const potentialDragRef = useRef<{ event: CalendarEvent; startX: number; startY: number } | null>(null);
    const sidebarRef = useRef<HTMLDivElement>(null);
    const calendarContainerRef = useRef<HTMLDivElement>(null);
    const eventsRef = useRef<CalendarEvent[]>([]);
    const [tasksWithComments, setTasksWithComments] = useState<Set<string>>(new Set());
    const [cardMode, setCardMode] = useState<'task' | 'project'>(() => {
        const saved = localStorage.getItem('@tramo:calendarCardMode');
        return (saved === 'project' ? 'project' : 'task');
    });

    const [isFirstLoad, setIsFirstLoad] = useState(true);
    // Item 278.1b — a carga em partes: o que muda pouco e o legado só na primeira vez; os filtros da última carga
    // servem para reler uma tarefa sozinha depois de gravar
    const { user: authUser } = useAuth();
    const officeIdRef = useRef('');
    // Item 284 (acerto 3b): "Horário não carregou · Tentar de novo" no seletor do horário
    const retryBusinessHours = useCallback(async () => {
        const office = officeIdRef.current;
        if (!office) return;
        const bh = await officeSettingsService.readBusinessHours(office);
        if (!bh.success) return;
        setBusinessHours({ start: bh.data.start_hour, end: bh.data.end_hour });
        setBusinessHoursFailed(false);
    }, []);
    const staticLoadedRef = useRef(false);
    const legacyLoadedRef = useRef(false);
    const legacyTasksRef = useRef<any[]>([]);
    const loadFiltersRef = useRef<CalendarLoadFilters>({ projectIdSet: new Set(), emObraProjectIds: new Set(), geralColumnIds: new Set(), titles: null });
    // Item 278.1 — cada gravação local muda a versão; uma carga que começou antes dela é descartada
    const loadSeqRef = useRef(0);
    const writeVersionRef = useRef(0);
    const pendingWritesRef = useRef(0);
    // os manipuladores (useCallback com dependências fixas) chamam sempre a versão atual
    const loadDataRef = useRef<(showLoading?: boolean) => Promise<void>>(async () => {});
    const refreshTaskRef = useRef<(taskId: string) => Promise<void>>(async () => {});
    // Item 278.1a — atualização automática (ao voltar para a aba ou para a janela e a cada 60 s). Espera enquanto há
    // janela aberta, pergunta pendente, arrasto (da lateral, de um item ou da cor de uma pessoa) ou gravação em andamento.
    const liveBusyRef = useRef(false);
    liveBusyRef.current = isModalOpen || !!ghostTask || !!pendingSplitConfirm || !!pendingSlotForAssignee
        || !!draggedTask || !!draggedCalendarEvent || !!previewHue;
    useLiveRefresh(['tasks', 'time_blocks', 'checklists', 'collaborators'], () => loadDataRef.current(false), {
        enabled: !!role && !isFirstLoad,
        isBusy: () => liveBusyRef.current || pendingWritesRef.current > 0
            || (!!calendarContainerRef.current && !calendarContainerRef.current.classList.contains('rbc-drag-idle')),
    });

    const canManageSchedule = ['owner', 'admin', 'manager'].includes(role || '');
    const canManageScheduleRef = useRef(false);
    useEffect(() => { canManageScheduleRef.current = canManageSchedule; }, [canManageSchedule]);
    // Q-D.14 (16/10/2026): todo papel interno cria tarefa clicando num horário vazio — o modal decide o resto
    // (member: só avulsa para si; team: avulsa para si, projeto e Escritório; manager+: como antes).
    // "Novo Agendamento" e a barra "A agendar" continuam só com canManageSchedule; arrastar e esticar: canMoveEvent.
    const canCreateFromSlot = ['owner', 'admin', 'manager', 'team', 'member'].includes(role || '');
    const canCreateFromSlotRef = useRef(false);
    useEffect(() => { canCreateFromSlotRef.current = canCreateFromSlot; }, [canCreateFromSlot]);
    // Quem arrasta, estica e desagenda (soltando na barra) cada tarefa no Calendário, inclusive os blocos dela:
    // manager+ move tudo, como antes; o team (Q-D.17, 16/10/2026) move qualquer tarefa em que é o responsável — de
    // projeto, de Escritório ou avulsa; o member (Q-D.15) só a avulsa que ele mesmo criou (sem projeto, sem setor,
    // responsável = ele). Tarefa de outra pessoa e item de checklist não se movem. A barra lateral ("A agendar")
    // continua só para manager+ (decisão do Pedro, 16/10/2026).
    const canMoveTask = useCallback((t: any): boolean => {
        if (canManageSchedule) return true;
        if (!t || t.is_checklist_item || !currentUserId || t.assignee_id !== currentUserId) return false;
        if (role === 'team') return true;
        return !t.project_id && !t.column_id && t.user_id === currentUserId;
    }, [canManageSchedule, currentUserId, role]);
    // O "Meu Kanban" (12/11/2026, à noite): o dono arrasta o próprio cartão (muda o dia e o horário, como nas tarefas) e
    // estica o cartão com horário (muda o horário); a prévia de uma repetição não se move (não é cartão)
    const canMoveEvent = useCallback((event: any): boolean => (event?.personal ? event.personalKind !== 'preview' : canMoveTask(event?.resource)), [canMoveTask]);
    const canResizeEvent = useCallback((event: any): boolean => (event?.personal ? event.personalKind !== 'preview' && !event.allDay : canMoveTask(event?.resource)), [canMoveTask]);
    const canMoveTaskRef = useRef(canMoveTask);
    useEffect(() => { canMoveTaskRef.current = canMoveTask; }, [canMoveTask]);
    const canSeeAllTasks = ['owner', 'admin', 'manager'].includes(role || '');

    // Investigação 7, Etapa 2 — toda troca da seleção persiste na conta (tabela
    // user_preferences), sem alfinete/opção de desligar. Só grava depois que
    // assigneesResolved vira true (evita sobrescrever a preferência real da conta
    // com o estado inicial vazio, antes de loadData resolver — reescrever o mesmo
    // valor de volta na resolução inicial é inofensivo, mesmo padrão já tolerado
    // pelo Item 142 original). Só pra quem tem canManageSchedule.
    // Item 283.4: grava só quando a seleção MUDA (ao abrir, regravava o mesmo valor que acabara de ler)
    const persistedAssigneesRef = useRef<string | null>(null);
    useEffect(() => {
        if (!assigneesResolved || !canManageSchedule || !officeId || selectedAssignees.length === 0) return;
        const json = JSON.stringify(selectedAssignees);
        if (json === persistedAssigneesRef.current) return;
        persistedAssigneesRef.current = json;
        userPreferencesService.updateCalendarPreferences(currentUserId, officeId, { selectedAssignees }).catch(err =>
            console.error('Erro ao salvar preferência de colaboradores selecionados:', err)
        );
    }, [selectedAssignees, canManageSchedule, assigneesResolved, officeId, currentUserId]);

    // Interruptor "Estimativa" — grava direto no clique (não via useEffect, porque
    // precisa reverter a tela em caso de falha, mesmo padrão do commitHue/Item 198).
    // O patch manda só { useEstimateOnDrop }; updateCalendarPreferences faz merge por
    // cima do documento salvo, então selectedAssignees nunca é apagado por esta chamada.
    const handleToggleUseEstimateOnDrop = async () => {
        if (!officeId) return;
        const previous = useEstimateOnDrop;
        const next = !previous;
        setUseEstimateOnDrop(next);
        const result = await userPreferencesService.updateCalendarPreferences(currentUserId, officeId, { useEstimateOnDrop: next });
        if (!result.success) {
            setUseEstimateOnDrop(previous);
            await systemAlert('Não foi possível salvar a preferência de Estimativa. Tente novamente.');
            console.error('Erro ao salvar preferência de Estimativa:', result.error);
        }
    };

    useEffect(() => {
        const saved = localStorage.getItem('@tramo:primaryColor') /* Item 271.11: chave renomeada (ThemeContext migra a antiga) */;
        if (saved) setThemeColor(saved.replace(/"/g, ''));
    }, [isModalOpen]);

    useEffect(() => { if (role) loadData(true); }, [role]);

    // Re-estica a janela de tarefas recorrentes (avulsas) que estejam perto de acabar
    // — mesmo padrão do generateLancamentosForMonth do financeiro, com 3 pontos de
    // entrada redundantes (aqui, TaskCenter.tsx e UserKanban.tsx), protegidos contra
    // corrida pelo índice único no banco (idx_unique_task_per_recurrence_date).
    useEffect(() => {
        taskRecurrenceService.retopActiveRecurrences()
            .then((result) => { if (result.success && result.generated) loadDataRef.current(false); })
            .catch((err) => console.error('Erro ao re-esticar recorrências de tarefas:', err));
    }, []);


    // Limpa estados de drag ao soltar o mouse em qualquer lugar
    useEffect(() => {
        const handleMouseUp = () => {
            potentialDragRef.current = null;
            setDraggedCalendarEvent(null);
        };
        document.addEventListener('mouseup', handleMouseUp);
        return () => document.removeEventListener('mouseup', handleMouseUp);
    }, []);

    const handleDragToSidebar = useCallback(async (event: CalendarEvent) => {
        if (event.personal) return;   // o cartão do Meu Kanban não vai para a barra das tarefas
        // Q-D.17: soltar na barra (desagendar) segue a mesma regra de quem pode mover a tarefa (canMoveTask) —
        // defesa extra: o gesto começa em qualquer evento clicado (onMouseDown do Calendário)
        if (!canMoveTaskRef.current(event.resource)) return;
        if (event.resource.is_checklist_item) {
            await systemAlert("Para alterar a data de um item de checklist, altere a Tarefa Principal.");
            return;
        }
        if (event.blockId) {
            // Item 224 (correção, 3º ajuste) — bloco de rodada ANTERIOR (revision_number
            // < revision_count atual) é registro de trabalho já feito — confirmação
            // extra antes de apagar, mesmo texto usado no "Apagar registro" do modal.
            const draggedBlock = allTimeBlocks.find(b => b.id === event.blockId);
            const currentRevisionCountForBlock = event.resource.revision_count ?? 0;
            if (draggedBlock && draggedBlock.revision_number != null && draggedBlock.revision_number < currentRevisionCountForBlock) {
                const label = String(draggedBlock.revision_number).padStart(2, '0');
                if (!await systemConfirm(`Este é o registro do trabalho da Revisão ${label}. Apagar mesmo assim?`)) return;
            }
            // Item 278.1b: some da tela na hora; depois relê só esta tarefa
            beginWriteRef.current();
            try {
                setAllTimeBlocks(prev => prev.filter(b => b.id !== event.blockId));
                await taskTimeBlockService.deleteBlock(event.blockId);
                const recalc = await recalculateTaskEstimate(event.resource.id);
                if (recalc.success && recalc.data !== undefined) {
                    setTasks(prev => prev.map(t => t.id === event.resource.id ? { ...t, programmed_hours: recalc.data } : t));
                } else if (!recalc.success) {
                    console.error('Erro ao recalcular estimativa:', recalc.error);
                }
                await refreshTaskRef.current(event.resource.id);
            } finally {
                endWriteRef.current();
            }
            return;
        }
        // Item 224 (correção) — Desagendar remove só os blocos da RODADA ATUAL
        // (revision_number === revision_count da tarefa) e os sem revision_number
        // (criados antes deste item, comportamento de sempre). Blocos de revisões
        // ANTERIORES (revision_number < revision_count) são histórico — mantidos.
        const currentRevisionCount = event.resource.revision_count ?? 0;
        const taskBlocks = allTimeBlocks.filter(b => b.task_id === event.resource.id);
        const blocksToRemove = taskBlocks.filter(b => b.revision_number == null || b.revision_number === currentRevisionCount);
        const blocksToKeep = taskBlocks.filter(b => b.revision_number != null && b.revision_number < currentRevisionCount);
        if (blocksToRemove.length > 0) {
            const msg = blocksToKeep.length > 0
                ? `Desagendar remove ${blocksToRemove.length} agendamento(s) desta rodada. Os registros de revisões anteriores serão mantidos. Confirmar?`
                : `Essa tarefa tem ${blocksToRemove.length} agendamento(s) adicional(is). Desagendar irá remover todos. Confirmar?`;
            if (!await systemConfirm(msg)) return;
        }
        beginWriteRef.current();
        try {
            await projectTaskService.updateTask(event.resource.id, { start_date: null, due_date: null } as any);
            if (blocksToRemove.length > 0) {
                await taskTimeBlockService.deleteBlocksByIds(blocksToRemove.map(b => b.id));
            }
            const recalc = await recalculateTaskEstimate(event.resource.id);
            if (recalc.success && recalc.data !== undefined) {
                setTasks(prev => prev.map(t => t.id === event.resource.id ? { ...t, programmed_hours: recalc.data } : t));
            } else if (!recalc.success) {
                console.error('Erro ao recalcular estimativa:', recalc.error);
            }
            await refreshTaskRef.current(event.resource.id); // Item 278.1b: só esta tarefa
        } finally {
            endWriteRef.current();
        }
    }, [allTimeBlocks]);


    // Item 278.1b — a carga do Calendário. Antes eram cerca de 15 idas ao banco, uma esperando a outra, a cada ação.
    // Agora: o que muda pouco (escritório, horário, cores, equipe, preferências) e as tarefas antigas sem escritório
    // (legado) só na primeira carga; as tarefas e o que depende delas em três rodadas de consultas juntas; e, depois
    // de uma gravação, só a tarefa gravada é relida (refreshTask), não o escritório inteiro.
    const loadData = async (showLoading = false) => {
        if (showLoading && isFirstLoad) setLoading(true);
        const seq = ++loadSeqRef.current;
        const versionAtStart = writeVersionRef.current;
        try {
            const userId = authUser?.id;
            if (!userId) return;
            setCurrentUserId(userId);

            if (!staticLoadedRef.current) {
                const office = authUser?.office_id || await calendarService.getOfficeIdOf(userId);
                officeIdRef.current = office || '';
                setOfficeId(office || '');
                const [bh, colorsResult, teamRes, prefsResult] = await Promise.all([
                    office ? officeSettingsService.readBusinessHours(office) : Promise.resolve(null),
                    // Investigação 7, Etapa 3 — cores de cada pessoa, por escritório.
                    office ? officeMemberColorsService.getMemberColors(office) : Promise.resolve(null),
                    teamService.getProfiles(),
                    office && canManageSchedule && !assigneesResolved
                        ? userPreferencesService.getCalendarPreferences(userId, office)
                        : Promise.resolve(null),
                ]);
                // Item 284 (acerto 3b): leitura que falhou → o calendário desenha 8–20, mas o seletor fica sem edição
                if (bh?.success) {
                    setBusinessHours({ start: bh.data.start_hour, end: bh.data.end_hour });
                    setBusinessHoursFailed(false);
                } else if (bh) {
                    setBusinessHoursFailed(true);
                }
                if (colorsResult?.success && colorsResult.data) setMemberHues(colorsResult.data);
                const teamList = teamRes.data || [];
                // Item 284 (acerto 3b): a equipe tem ao menos a própria pessoa — lista vazia = a leitura falhou; aí a seleção
                // salva não é filtrada por ela (sairia só a própria pessoa) nem o padrão é gravado por cima
                const teamLoaded = !!teamRes.success && teamList.length > 0;
                if (teamRes.data) setTeamMembers(teamRes.data);

                // Investigação 7, Etapa 2 — restaura a seleção salva na CONTA, só na primeira carga. Só pra quem tem
                // canManageSchedule — sem essa permissão, sempre o próprio usuário. Ids que não existem mais são
                // descartados sem erro (se sobrar 0 válidos, cai no fallback de migração abaixo).
                if (!assigneesResolved) {
                    let resolved: string[];
                    if (canManageSchedule && office) {
                        // Interruptor "Estimativa" — mesma chamada, sem 2ª ida ao banco. Padrão true se nunca foi salvo.
                        setUseEstimateOnDrop(prefsResult?.data?.useEstimateOnDrop !== false);
                        const savedList = prefsResult?.data?.selectedAssignees || [];
                        const validSaved = teamLoaded
                            ? savedList.filter((id: string) => id === userId || teamList.some((m: any) => m.id === id))
                            : savedList;
                        if (validSaved.length > 0) {
                            resolved = validSaved;
                        } else {
                            // Primeira vez (sem preferência salva na conta ainda) — migra da pessoa única salva no
                            // localStorage antigo (Item 142), se for um membro válido; senão, o próprio usuário.
                            const legacySaved = localStorage.getItem(CALENDAR_ASSIGNEE_STORAGE_KEY);
                            const legacyIsValid = !!legacySaved && legacySaved !== 'all' &&
                                (legacySaved === userId || teamList.some((m: any) => m.id === legacySaved));
                            resolved = legacyIsValid ? [legacySaved as string] : [userId];
                            // Item 284.1: se a LEITURA das preferências falhou, não é "primeira vez" — usa o padrão só
                            // nesta abertura e não grava por cima da seleção que a pessoa tem salva
                            if (prefsResult?.success && teamLoaded) {
                                localStorage.removeItem(CALENDAR_ASSIGNEE_STORAGE_KEY);
                                userPreferencesService.updateCalendarPreferences(userId, office, { selectedAssignees: resolved }).catch(err =>
                                    console.error('Erro ao migrar preferência de colaborador selecionado:', err)
                                );
                            }
                        }
                    } else {
                        resolved = [userId];
                    }
                    persistedAssigneesRef.current = JSON.stringify(resolved); // já está gravado (ou foi migrado acima)
                    setSelectedAssignees(resolved);
                    setAssigneesResolved(true);
                }
                staticLoadedRef.current = true;
            }

            const office = officeIdRef.current;
            const onlyMine = canSeeAllTasks ? null : userId;

            // 1ª rodada (juntas): projetos não arquivados, tarefas com data (todas as páginas), tarefas "A agendar" e
            // itens de checklist com responsável
            const [allProjectsData, tasksWithDate, tasksWithAssignee, checklistsData] = await Promise.all([
                office ? calendarService.getReadableProjects(office) : Promise.resolve([]),
                office ? calendarService.getDatedTasks(office) : Promise.resolve([]),
                office ? calendarService.getUndatedAssignedTasks(office) : Promise.resolve([]),
                calendarService.getAssignedChecklists(onlyMine).catch((err) => {
                    console.error('Erro ao carregar checklists:', err);
                    return [] as any[];
                }),
            ]);
            // B2 (11/11/2026): o que a pessoa lê (arquivados também) × o que entra (não arquivados); o que não está em
            // nenhum dos dois é projeto que ela não lê (a proposta, depois do Bloco 37) — o nome vem da função do banco
            const readableProjectIds = new Set(allProjectsData.map((p) => p.id));
            const projectsData = allProjectsData.filter((p) => !p.archived);
            const projectIds = projectsData.map((p) => p.id);
            const projectIdSet = new Set(projectIds);
            const emObraProjectIds = new Set(projectsData.filter((p) => p.status === 'Em Obra').map((p) => p.id));

            // Mescla e deduplica pelo ID (as tarefas antigas sem escritório entram depois da 2ª rodada)
            const allTasksMap = new Map<string, any>();
            [...tasksWithDate, ...tasksWithAssignee].forEach((t: any) => {
                if (!allTasksMap.has(t.id)) allTasksMap.set(t.id, t);
            });
            // B2: as tarefas — e as tarefas principais dos itens de checklist — cujo projeto não se lê: uma chamada por carga
            const unknownTaskIds = new Set<string>();
            allTasksMap.forEach((t: any) => { if (t.project_id && !readableProjectIds.has(t.project_id)) unknownTaskIds.add(t.id); });
            checklistsData.forEach((item: any) => {
                const pt = item?.parent_task;
                if (pt?.project_id && !readableProjectIds.has(pt.project_id)) unknownTaskIds.add(pt.id);
            });

            // 2ª rodada (juntas): as fases Geral dos projetos em acompanhamento, os nomes dos projetos que não se leem (B2)
            // e, só na primeira carga, as tarefas antigas sem escritório (hoje vêm vazias; guardadas e somadas às cargas
            // seguintes)
            const [geralColumnIds, titlesRes, legacyTasks] = await Promise.all([
                calendarService.getGeneralColumnIds([...emObraProjectIds]),
                unknownTaskIds.size > 0 ? taskProjectTitleService.getTitles(Array.from(unknownTaskIds)) : Promise.resolve(null),
                legacyLoadedRef.current || projectIds.length === 0
                    ? Promise.resolve(legacyTasksRef.current)
                    : calendarService.getLegacyTasks(projectIds, onlyMine),
            ]);
            legacyTasksRef.current = legacyTasks;
            legacyLoadedRef.current = true;
            const titles: TaskProjectTitles | null = titlesRes?.data ?? null;
            const filters: CalendarLoadFilters = { projectIdSet, emObraProjectIds, geralColumnIds, titles };

            legacyTasks.forEach((t: any) => {
                if (!allTasksMap.has(t.id)) allTasksMap.set(t.id, t);
            });
            const normalTasks = Array.from(allTasksMap.values())
                .filter((t: any) => passesCalendarFilters(t, filters))
                .map((t: any) => normalizeCalendarTask(t, titles));
            const checklistTasks = checklistsData
                .filter((item: any) => checklistPassesFilters(item, filters, office))
                .map((item: any) => checklistToCalendarTask(item, titles));

            // 3ª rodada (juntas): agendamentos adicionais (tarefas com data, ou com revisão — Item 225), a última
            // entrada em revisão (Item 224) e quais tarefas têm comentário (só as da tela)
            const calendarTaskIds = normalTasks
                .filter((t: any) => t.start_date || t.due_date || (t.revision_count && t.revision_count > 0))
                .map((t: any) => t.id);
            const reviewTaskIds = normalTasks.filter((t: any) => t.status === 'review').map((t: any) => t.id);
            const [blocks, reviewMap, commented] = await Promise.all([
                calendarService.getBlocksOfTasks(calendarTaskIds),
                calendarService.getReviewEnteredAt(reviewTaskIds),
                office ? calendarService.getTasksWithComments(office, normalTasks.map((t: any) => t.id)) : Promise.resolve(new Set<string>()),
            ]);

            // Item 278.1: uma carga mais nova já começou, ou houve uma gravação enquanto esta carga lia → descarta
            // (a gravação relê a tarefa dela; sem gravação pendente, carrega de novo para não perder nada)
            if (seq !== loadSeqRef.current) return;
            if (writeVersionRef.current !== versionAtStart) {
                if (pendingWritesRef.current === 0) void loadDataRef.current(false);
                return;
            }
            loadFiltersRef.current = filters;
            setTasks([...normalTasks, ...checklistTasks]);
            setAllTimeBlocks(blocks);
            setReviewEnteredAtMap(reviewMap);
            setTasksWithComments(commented);
        } catch (err) { console.error('❌ Calendário: erro ao carregar', err); } finally {
            setLoading(false);
            setIsFirstLoad(false);
        }
    };
    loadDataRef.current = loadData;

    // Item 278.1b — depois de gravar uma tarefa (ou um agendamento dela), relê só ela e os agendamentos dela, com os
    // mesmos filtros da última carga. Os itens de checklist da tarefa acompanham as datas e a prioridade dela.
    const refreshTask = async (taskId: string) => {
        try {
            const [row, blocks] = await Promise.all([
                calendarService.getCalendarTask(taskId),
                calendarService.getBlocksOfTasks([taskId]),
            ]);
            const shown = !!row && isCalendarListed(row) && passesCalendarFilters(row, loadFiltersRef.current);
            // B2: o nome do projeto que não se lê, pela função (os nomes da última carga)
            const titledRow = row ? withProjectTitle(row, loadFiltersRef.current.titles) : row;
            setTasks((prev) => {
                const withChecklists = titledRow
                    ? prev.map((t) => (t.is_checklist_item && t.parent_task_id === taskId
                        ? { ...t, project_id: titledRow.project_id, column_id: titledRow.column_id, priority: titledRow.priority, start_date: titledRow.start_date, due_date: titledRow.due_date, office_id: titledRow.office_id, project: titledRow.project, project_hidden: titledRow.project_hidden === true }
                        : t))
                    : prev;
                if (!shown) return withChecklists.filter((t) => t.id !== taskId);
                const next = normalizeCalendarTask(row, loadFiltersRef.current.titles);
                return withChecklists.some((t) => t.id === taskId)
                    ? withChecklists.map((t) => (t.id === taskId ? next : t))
                    : [...withChecklists, next];
            });
            setAllTimeBlocks((prev) => [...prev.filter((b) => b.task_id !== taskId), ...blocks]);
            if (row?.status === 'review') {
                const reviewMap = await calendarService.getReviewEnteredAt([taskId]);
                setReviewEnteredAtMap((prev) => {
                    const next = new Map(prev);
                    const value = reviewMap.get(taskId);
                    if (value) next.set(taskId, value); else next.delete(taskId);
                    return next;
                });
            }
        } catch (err) {
            console.error('❌ Calendário: não foi possível reler a tarefa — recarregando tudo', err);
            void loadDataRef.current(false);
        }
    };
    refreshTaskRef.current = refreshTask;

    // Item 278.1 — marca uma gravação em andamento: a atualização automática espera, e uma carga que começou antes
    // dela é descartada (para não desfazer na tela o que acabou de ser gravado)
    const beginWrite = () => { pendingWritesRef.current += 1; writeVersionRef.current += 1; };
    const endWrite = () => { pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1); };
    const beginWriteRef = useRef(beginWrite);
    beginWriteRef.current = beginWrite;
    const endWriteRef = useRef(endWrite);
    endWriteRef.current = endWrite;

    // Investigação 7, Etapa 1 — deixou de incluir priorityFilter/statusFilter (agora só
    // da sidebar, aplicados dentro de unscheduledTasks abaixo). Base comum reaproveitada
    // tanto pela sidebar quanto pelo calendário (via calendarFilteredTasks, mais abaixo).
    const filteredTasks = useMemo(() => {
        return tasks.filter(t => {
            // Tarefa com projeto em Standby com responsável (Item 187) tem home própria
            // no board do projeto — não deveria aparecer na agenda global por padrão.
            // Incondicional ao statusFilter normal — só o toggle showStandbyTasks (Item
            // 189) reverte essa exclusão, quando o usuário pede explicitamente pra ver.
            if (!showStandbyTasks && t.project_id && t.status === 'standby') return false;
            // Colaborador de Tarefa: mesmo peso de uma tarefa própria — vale tanto pra
            // "minha agenda" (selectedAssignees = [próprio usuário], default de quem
            // não tem canManageSchedule) quanto pra quando um manager está vendo a
            // agenda de uma ou mais pessoas via o seletor.
            const isSelectedAssignee = !!t.assignee_id && selectedAssignees.includes(t.assignee_id);
            const isSelectedCollaborator = !!t.collaborator_ids?.some((id: string) => selectedAssignees.includes(id));
            if (!isSelectedAssignee && !isSelectedCollaborator) return false;
            if (searchTerm && !t.content.toLowerCase().includes(searchTerm.toLowerCase()) && !t.project?.nome_project.toLowerCase().includes(searchTerm.toLowerCase())) return false;
            return true;
        });
    }, [tasks, selectedAssignees, searchTerm, showStandbyTasks]);

    // Investigação 7, Etapa 1 — filtro exclusivo do CALENDÁRIO (Prioridade/Status),
    // aplicado por cima de filteredTasks (que já resolveu Standby/colaborador/busca).
    // Status via matchesStatusFilter (achado 1) — cobre sinônimos legados sozinho.
    const calendarFilteredTasks = useMemo(() => {
        return filteredTasks.filter(t => {
            if (calendarPriorityFilter !== 'all' && t.priority !== calendarPriorityFilter) return false;
            if (!matchesStatusFilter(t, calendarStatusFilter)) return false;
            return true;
        });
    }, [filteredTasks, calendarPriorityFilter, calendarStatusFilter]);

    const events: CalendarEvent[] = useMemo(() => {
        const baseEvents = calendarFilteredTasks.filter(t => t.start_date || t.due_date).map(task => {
            const sStart = String(task.start_date || task.due_date);
            const sEnd = String(task.due_date || task.start_date);

            const isAllDayCalc = isAllDayTimestamp(sStart, sEnd);

            let start: Date;
            let end: Date;

            if (isAllDayCalc) {
                // react-big-calendar só opera em hora local — meia-noite UTC precisa virar
                // meia-noite LOCAL do dia certo (componentes extraídos via UTC do timestamp
                // original, mas o novo Date é construído sem sufixo de timezone, em hora local).
                const s = parseDateSafe(sStart);
                const e = parseDateSafe(sEnd);
                start = new Date(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate(), 0, 0, 0);
                end = new Date(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate(), 23, 59, 0);
            } else {
                start = parseDateSafe(sStart);
                end = parseDateSafe(sEnd);
            }

            if (isNaN(start.getTime()) || isNaN(end.getTime())) return null;
            if (start.getTime() === end.getTime()) end.setHours(end.getHours() + 1);

            return {
                id: task.id,
                title: task.content,
                start, end, resource: task,
                allDay: isAllDayCalc
            };
        }).filter(Boolean) as CalendarEvent[];

        // Investigação 7, Etapa 1 — taskMap/checklistItemsByParent passam a vir de
        // calendarFilteredTasks (não filteredTasks): um bloco secundário (Item 199) ou
        // item de checklist (Item 194) só vira evento se a tarefa-pai também passar no
        // filtro do calendário — mesmo critério pro evento principal e pros derivados.
        const taskMap = new Map(calendarFilteredTasks.map(t => [t.id, t]));
        const checklistItemsByParent = new Map<string, TaskWithProject[]>();
        calendarFilteredTasks.forEach(t => {
            if (t.is_checklist_item && t.parent_task_id) {
                const list = checklistItemsByParent.get(t.parent_task_id) || [];
                list.push(t);
                checklistItemsByParent.set(t.parent_task_id, list);
            }
        });

        const blockEvents = allTimeBlocks.flatMap(block => {
            const start = parseDateSafe(block.start_time);
            const end = parseDateSafe(block.end_time);
            if (isNaN(start.getTime()) || isNaN(end.getTime())) return [];

            const parentTask = taskMap.get(block.task_id);
            const result: CalendarEvent[] = [];
            if (parentTask) {
                result.push({ id: `block_${block.id}`, title: parentTask.content, start, end, resource: parentTask, allDay: false, blockId: block.id });
            }
            (checklistItemsByParent.get(block.task_id) || []).forEach(item => {
                result.push({ id: `block_${block.id}_chk_${item.original_id}`, title: item.content, start, end, resource: item, allDay: false, blockId: block.id });
            });
            return result;
        });

        return [...baseEvents, ...blockEvents];
    }, [calendarFilteredTasks, allTimeBlocks]);
    eventsRef.current = events;

    // O "Meu Kanban" (pedido do Pedro, 12/11/2026; Bloco 45 — no banco, só o dono lê): os cartões pessoais com data entram no
    // Calendário SÓ para o dono, e só quando a agenda mostrada inclui a própria pessoa — vendo a agenda de outra pessoa
    // (a gestão escolhe no seletor), nenhum cartão pessoal aparece. No banco, a regra "só o dono lê" garante o mesmo:
    // ninguém recebe os cartões dos outros. Um cartão que se repete mostra, além dele, as próximas datas da série por 12
    // meses (a prévia, esmaecida — não são cartões: nascem um de cada vez, quando a pessoa conclui o atual).
    // Ajustes de 12/11, à noite: o cartão com o MESMO visual das tarefas (a cor da tarefa de prioridade média da pessoa; o
    // concluído como a tarefa concluída), só com o cadeado antes do título; com horário (Bloco 47), no bloco da hora — sem
    // horário, na faixa do dia inteiro; o clique abre a janela do cartão ali mesmo; arrastar muda o dia e o horário.
    const personalBoard = usePersonalKanban(currentUserId || null);
    const personalEvents: CalendarEvent[] = useMemo(() => {
        if (!currentUserId || !selectedAssignees.includes(currentUserId)) return [];
        const evento = (id: string, card: PersonalCard, day: string, kind: PersonalCalendarKind): CalendarEvent => {
            const [y, m, d] = day.split('-').map(Number);
            const comHora = !!(card.start_time && card.end_time);
            const [sh, sm] = comHora ? String(card.start_time).split(':').map(Number) : [0, 0];
            const [eh, em] = comHora ? String(card.end_time).split(':').map(Number) : [23, 59];
            return {
                id,
                title: card.title,
                start: new Date(y, m - 1, d, sh, sm, 0),
                end: new Date(y, m - 1, d, eh, em, 0),
                allDay: !comHora,
                // o "resource" de uma tarefa de prioridade média da própria pessoa: o desenho (a cor, a borda) é o da tarefa
                resource: { id, content: card.title, completed: kind === 'done', priority: 'medium', status: kind === 'done' ? 'done' : 'todo', assignee_id: currentUserId } as unknown as TaskWithProject,
                personal: card,
                personalKind: kind,
            };
        };
        const cartoes = personalBoard.cards.filter(c => !!c.due_date)
            .map(card => evento(`pessoal_${card.id}`, card, String(card.due_date), card.done_at ? 'done' : 'card'));
        const hoje = localISODate();
        const umAno = new Date();
        umAno.setFullYear(umAno.getFullYear() + 1);
        const previas = personalBoard.series.filter(s => s.active).flatMap(serie => {
            const atual = currentCardOfSeries(personalBoard.cards, serie.id);
            if (!atual?.due_date || atual.done_at) return [];
            return previewRepeatDates(serie, atual.due_date, hoje, localISODate(umAno))
                .map(day => evento(`pessoal_prev_${serie.id}_${day}`, atual, day, 'preview'));
        });
        return [...cartoes, ...previas];
    }, [personalBoard, currentUserId, selectedAssignees]);
    // a janela do cartão pessoal aberta no Calendário (o id do cartão; na prévia, o cartão atual da série)
    const [personalCardOpen, setPersonalCardOpen] = useState<string | null>(null);
    const closePersonalCard = useCallback(() => setPersonalCardOpen(null), []);
    const calendarEvents = useMemo(() => (personalEvents.length ? [...events, ...personalEvents] : events), [events, personalEvents]);

    // Investigação 7, Etapa 2/3 — ordem estável pra cor automática (estável = índice
    // fixo por pessoa, não muda quando alguém entra/sai da equipe ou a seleção muda).
    const orderedMemberIds = useMemo(
        () => [...teamMembers].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()).map(m => m.id),
        [teamMembers]
    );
    // Investigação 7, Etapa 3 — cor do tema do escritório (S/L, já com os limites de
    // segurança) + matiz por pessoa (memberHues, ou automática).
    const themeRgb = useMemo(() => hexToRgb(themeColor) || { r: 8, g: 145, b: 178 }, [themeColor]);
    // Mescla a matiz salva com a prévia ao vivo (se houver) — personColorCache
    // recalcula a cada passo do arrasto, refletindo no calendário na hora.
    const effectiveHues = useMemo(() => {
        if (!previewHue) return memberHues;
        return { ...memberHues, [previewHue.personId]: previewHue.hue };
    }, [memberHues, previewHue]);
    const personColorCache = useMemo(() => {
        const map = new Map<string, PersonColor>();
        orderedMemberIds.forEach(id => map.set(id, getPersonColor(id, orderedMemberIds, themeRgb, effectiveHues)));
        return map;
    }, [orderedMemberIds, themeRgb, effectiveHues]);
    // Item 294 (B): o fundo do cartão do "A agendar" de cada pessoa (claro e escuro), com 2+ pessoas selecionadas
    const personCardTints = useMemo(() => {
        const map = new Map<string, PersonCardTint>();
        personColorCache.forEach((color, id) => map.set(id, personCardTint(color.base)));
        return map;
    }, [personColorCache]);
    // Item 278.2: as 4 cores das prioridades de cada pessoa, pela mesma regra do brilho
    const personPriorityCache = useMemo(() => {
        const map = new Map<string, PriorityPalette>();
        personColorCache.forEach((color, id) => map.set(id, buildPriorityPalette(color.base)));
        return map;
    }, [personColorCache]);
    // Gradiente da barra de matiz, na mesma S/L (já limitada) das cores reais — a
    // prévia visual da barra bate com a cor que sai de verdade.
    const hueGradientCss = useMemo(() => {
        const { s, l } = clampThemeSaturationLightness(themeRgb);
        const stops = [0, 60, 120, 180, 240, 300, 360].map(h => `hsl(${h}, ${s}%, ${l}%)`).join(', ');
        return `linear-gradient(to right, ${stops})`;
    }, [themeRgb]);
    // Aviso de matizes parecidas — só entre pessoas SELECIONADAS ao mesmo tempo.
    const closeHueConflictIds = useMemo(() => {
        const conflicts = new Set<string>();
        for (let i = 0; i < selectedAssignees.length; i++) {
            for (let j = i + 1; j < selectedAssignees.length; j++) {
                const hueA = resolvePersonHue(selectedAssignees[i], orderedMemberIds, effectiveHues);
                const hueB = resolvePersonHue(selectedAssignees[j], orderedMemberIds, effectiveHues);
                if (circularHueDiff(hueA, hueB) < 30) {
                    conflicts.add(selectedAssignees[i]);
                    conflicts.add(selectedAssignees[j]);
                }
            }
        }
        return conflicts;
    }, [selectedAssignees, orderedMemberIds, effectiveHues]);
    // Grava a matiz ao soltar/tecla — arrastar só atualiza a prévia local
    // (previewHue), sem chamada nenhuma ao banco a cada passo. Em caso de falha,
    // desfaz a mudança na tela e avisa (mesmo padrão do Item 198/BusinessHoursSelector).
    const commitHue = async (personId: string) => {
        if (!previewHue || previewHue.personId !== personId || !officeId) { setPreviewHue(null); return; }
        const hue = previewHue.hue;
        const previous = memberHues[personId];
        setMemberHues(prev => ({ ...prev, [personId]: hue }));
        setPreviewHue(null);
        const result = await officeMemberColorsService.setMemberColor(officeId, personId, hue);
        if (!result.success) {
            setMemberHues(prev => {
                const next = { ...prev };
                if (previous === undefined) delete next[personId]; else next[personId] = previous;
                return next;
            });
            await systemAlert('Não foi possível salvar a cor desta pessoa. Tente novamente.');
            console.error('Erro ao salvar cor da pessoa:', result.error);
        }
    };
    const resetHue = async (personId: string) => {
        if (!officeId) return;
        if (previewHue?.personId === personId) setPreviewHue(null);
        const previous = memberHues[personId];
        setMemberHues(prev => { const next = { ...prev }; delete next[personId]; return next; });
        const result = await officeMemberColorsService.resetMemberColor(officeId, personId);
        if (!result.success) {
            if (previous !== undefined) setMemberHues(prev => ({ ...prev, [personId]: previous }));
            await systemAlert('Não foi possível voltar à cor automática. Tente novamente.');
            console.error('Erro ao voltar cor automática:', result.error);
        }
    };
    // Fechar o menu com uma prévia pendente GRAVA em vez de descartar (evita perder
    // a cor se o usuário soltou fora da barra ou fechou o menu no meio do ajuste).
    useEffect(() => {
        if (!showFilterDropdown) {
            if (previewHue) commitHue(previewHue.personId);
            setOpenColorPickerFor(null);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [showFilterDropdown]);

    const eventStyleGetter = (event: CalendarEvent): { className?: string; style: React.CSSProperties } => {
        if (event?.personal) {
            // O "Meu Kanban" (12/11, à noite): o desenho da tarefa (o "resource" é o de uma tarefa média da pessoa); a prévia
            // de uma próxima repetição, esmaecida
            const base = eventStyleGetter({ ...event, personal: undefined });
            return event.personalKind === 'preview' ? { ...base, style: { ...base.style, opacity: 0.45 } } : base;
        }
        if (!event || !event.resource) return { style: { backgroundColor: '#ccc' } };
        const priority = event.resource.priority;
        const status = event.resource.status || 'standby';
        // Item 225 (nova direção, "fantasma") — bloco de rodada ANTERIOR de
        // revisão (registro de trabalho já feito) usa a MESMA aparência de
        // tarefa concluída, independente do status/prioridade reais da
        // tarefa-pai (que pode estar em qualquer status hoje).
        const draggedBlockForStyle = event.blockId ? allTimeBlocks.find(b => b.id === event.blockId) : undefined;
        const isArchivedBlock = !!draggedBlockForStyle && draggedBlockForStyle.revision_number != null &&
            draggedBlockForStyle.revision_number < (event.resource.revision_count ?? 0);
        const isCompleted = event.resource.completed || isArchivedBlock;
        const isChecklist = event.resource.is_checklist_item;

        // Item 132 (degrade por prioridade) + Investigação 7 Etapa 2 (paleta por
        // pessoa com 2+ selecionadas, no lugar do tema do escritório — só assim dá
        // pra distinguir de quem é cada card na mesma grade). Responsável tem
        // prioridade sobre colaborador quando os dois estão selecionados; item de
        // checklist usa sempre o dono do item (decisão do Pedro, Investigação 7).
        // Com 1 pessoa selecionada, nada muda (mesma cor do tema de sempre).
        // Tipo explícito no shade — sem ele, o ternário alargaria pra 'number'
        // genérico e indexar a paleta exigiria "as any" pra compilar; com o tipo
        // literal, o tsc garante que só uma chave que EXISTE de fato em palette pode
        // ser usada (se o formato de generateTailwindPalette mudar um dia, quebra a
        // build em vez de silenciosamente ficar sem cor).
        // Item 278.2: a prioridade vira uma das 4 cores da regra do brilho (sem prioridade = Média, como sempre aqui)
        const priorityKey: PriorityKey = priority === 'urgent' || priority === 'high' || priority === 'low' ? priority : 'medium';
        let backgroundColor: string;
        let textColor = 'white';
        if (selectedAssignees.length >= 2) {
            // assignee_id é string|undefined (ProjectTask) — resolvido com narrowing
            // explícito antes de qualquer .includes()/.get(), não com "|| ''"/cast.
            const assigneeId = event.resource.assignee_id;
            const personId = isChecklist
                ? assigneeId
                : (assigneeId && selectedAssignees.includes(assigneeId)
                    ? assigneeId
                    : event.resource.collaborator_ids?.find((id: string) => selectedAssignees.includes(id)) || assigneeId);
            const personPalette = personId ? personPriorityCache.get(personId) : undefined;
            if (personPalette) {
                // Item 278.2: a cor da pessoa pela mesma regra do brilho; na escada de sempre, o texto de sempre
                const tone = personPalette.tones[priorityKey];
                backgroundColor = `rgb(${tone.bg.r} ${tone.bg.g} ${tone.bg.b})`;
                textColor = personPalette.changed ? rgbCss(tone.fg) : getContrastTextColorFromRgb(tone.bg);
            } else {
                backgroundColor = priorityCssColor('medium');
                textColor = priorityCssTextColor('medium');
            }
        } else {
            backgroundColor = priorityCssColor(priorityKey);
            textColor = priorityCssTextColor(priorityKey);
        }
        if (isCompleted) { backgroundColor = '#9ca3af'; textColor = 'white'; }

        const borderLeftColor = getStatusBorderColor(status, isCompleted);

        // Conflito de prazo: Fim do Trabalho (due_date) depois do Prazo Final (deadline_date).
        // Só sinaliza visualmente — sem popup/confirmação aqui; resolver é manual, pelo modal.
        const dueDateVal = (event.resource as any).due_date;
        const deadlineDateVal = (event.resource as any).deadline_date;
        // Item 283.3: compara o DIA do fim com o dia do prazo — antes qualquer tarefa com hora que terminava no próprio dia do prazo ganhava o contorno
        const hasDeadlineConflict = !!(deadlineDateVal && dueDateVal && taskDayKey(dueDateVal) > storedDayISO(deadlineDateVal));

        return {
            style: {
                backgroundColor: backgroundColor,
                borderLeft: `5px solid ${borderLeftColor}`,
                outline: hasDeadlineConflict ? '2px solid #dc2626' : '2px solid white',
                outlineOffset: '-1px',
                borderRadius: '4px',
                color: textColor,
                fontSize: '0.8rem',
                opacity: isCompleted ? 0.7 : 1,
                fontStyle: isChecklist ? 'italic' : 'normal',
                borderTop: 'none',
                borderRight: 'none',
                borderBottom: 'none',
                display: 'block'
            }
        };
    };

    const unscheduledTasks = useMemo(() => {
        let list = filteredTasks.filter(t => {
            const hasNoDate = !t.start_date && !t.due_date && !t.completed;
            // Item 144, refinado no Item 224 (+ 2º ajuste): tarefa que voltou pra
            // 'review' com due_date mais antigo que a ÚLTIMA vez que reentrou nesse
            // status reaparece aqui também, SEM tocar em start_date/due_date —
            // preserva a posição/histórico dela no grid. Um due_date no passado
            // ajustado DEPOIS de reentrar em revisão não conta como stale, e uma
            // tarefa já arquivada nesta mesma rodada (hasArchivedBlockThisRound)
            // também não volta pra cá, mesmo se movida de novo para o passado —
            // no máximo 1 arquivamento por rodada.
            const enteredReviewAt = reviewEnteredAtMap.get(t.id);
            const isStaleReview = evaluateStaleReview(t, enteredReviewAt, hasArchivedBlockThisRound(t.id, enteredReviewAt, allTimeBlocks));
            if (!(hasNoDate || isStaleReview)) return false;
            // Investigação 7, Etapa 1 — priorityFilter/statusFilter (sidebar) migraram
            // pra dentro daqui: antes viviam em filteredTasks e afetavam o calendário
            // também (bug corrigido). Status via matchesStatusFilter (achado 1) — cobre
            // sinônimos legados sozinho, resultado idêntico ao de antes.
            if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
            if (!matchesStatusFilter(t, statusFilter)) return false;
            return true;
        });
        if (sortByPriority) {
            list = list.sort(comparePriorityDesc);
        }
        return list;
    }, [filteredTasks, sortByPriority, priorityFilter, statusFilter, reviewEnteredAtMap, allTimeBlocks]);

    // A-2b: no Mês do celular a tarefa vira uma barrinha na cor de sempre (sem borda, contorno nem texto)
    const mobileMonthBarStyle = (event: CalendarEvent) => ({
        className: 'tramo-month-bar',
        style: { backgroundColor: eventStyleGetter(event).style.backgroundColor, borderLeft: 'none', outline: 'none', padding: 0, height: 6, minHeight: 0, borderRadius: 3 },
    });

    // Item 283.1: abre a janela de nova tarefa num horário — a mesma regra para o clique/arraste do computador, o toque
    // no celular e o "+ Nova tarefa neste dia" da gaveta do Mês. Nada é gravado até o "Criar" da janela.
    const openNewTaskAt = useCallback((start: Date, end: Date) => {
        if (!canCreateFromSlotRef.current) return;
        // Investigação 7, Etapa 2 — com 2+ pessoas selecionadas, pergunta pra quem é a tarefa nova antes de abrir o
        // modal (lista só as selecionadas). Com 1 selecionada, abre direto.
        const currentSelected = selectedAssigneesRef.current;
        if (currentSelected.length >= 2) {
            setPendingSlotForAssignee({ start, end });
            return;
        }
        setNewTaskDefaults({ start, end, assignee_id: currentSelected[0] || currentUserIdRef.current });
        setTaskToEdit(null);
        setIsModalOpen(true);
    }, []);

    const handleSelectSlot = useCallback(async (slotInfo: any) => {
        if (!canCreateFromSlotRef.current) return;

        const currentGhostTask = ghostTaskRef.current;
        if (currentGhostTask && canManageScheduleRef.current) {
            const startTime = slotInfo.start.toISOString();
            const rawEnd = slotInfo.end as Date;
            const hasEstimate = useEstimateOnDropRef.current && typeof currentGhostTask.estimated_hours === 'number' && currentGhostTask.estimated_hours > 0;
            const fallbackMs = hasEstimate ? currentGhostTask.estimated_hours! * 3600000 : 3600000;
            const endTime = rawEnd <= slotInfo.start
                ? new Date(slotInfo.start.getTime() + fallbackMs).toISOString()
                : rawEnd.toISOString();

            // Item 278.1b: o agendamento aparece na hora e o banco confirma em seguida; se recusar, some com aviso
            const tempId = `tmp-${Date.now()}`;
            beginWriteRef.current();
            setGhostTask(null);
            setAllTimeBlocks(prev => [...prev, { id: tempId, task_id: currentGhostTask.id, start_time: startTime, end_time: endTime, created_at: new Date().toISOString(), revision_number: currentGhostTask.revision_count ?? null }]);
            try {
                const { data: created, error } = await taskTimeBlockService.insertBlockReturning({ task_id: currentGhostTask.id, start_time: startTime, end_time: endTime, revision_number: currentGhostTask.revision_count ?? null });
                if (error || !created) {
                    console.error('❌ Erro ao criar bloco:', error);
                    setAllTimeBlocks(prev => prev.filter(b => b.id !== tempId));
                    setGhostTask(currentGhostTask);
                    await systemAlert('Não foi possível criar o agendamento: o banco recusou. Nada foi gravado.');
                    return;
                }
                setAllTimeBlocks(prev => prev.map(b => b.id === tempId ? created : b));
                // Standby (decisão S1 do Pedro, 08/11/2026): o "Novo Agendamento" tira a tarefa do Standby, como o agendamento
                // pela janela e pelo "A agendar" (Q-D.11) — antes o agendamento a mais ficava numa tarefa que continuava em Standby
                const saiDoStandby = leaveStandbyOnSchedule(currentGhostTask);
                if (saiDoStandby.status) {
                    const st = await projectTaskService.updateTask(currentGhostTask.id, saiDoStandby);
                    if (!st.success) await systemAlert(`O agendamento foi criado, mas a tarefa continua em Standby: ${humanizeDbMessage(st.error) || 'o banco recusou.'}`);
                }
                const recalc = await recalculateTaskEstimate(currentGhostTask.id);
                if (recalc.success && recalc.data !== undefined) {
                    setTasks(prev => prev.map(t => t.id === currentGhostTask.id ? { ...t, programmed_hours: recalc.data } : t));
                } else if (!recalc.success) {
                    console.error('Erro ao recalcular estimativa:', recalc.error);
                }
                await refreshTaskRef.current(currentGhostTask.id);
            } finally {
                endWriteRef.current();
            }
            return;
        }

        openNewTaskAt(slotInfo.start, slotInfo.end);
    }, [openNewTaskAt]);

    // Item 283.1: no celular (Dia e 3 dias), um TOQUE num horário vazio abre a nova tarefa naquele horário (30 min,
    // como o clique no computador). Usa o clique que o próprio celular gera — ele só existe para o toque parado; rolar
    // ou arrastar a grade não gera clique. Por segurança, o toque que só PARA uma rolagem embalada também é ignorado.
    const lastGridMoveRef = useRef(0);
    const markGridMove = () => { lastGridMoveRef.current = Date.now(); };
    const isMobileTimeGrid = isMobile && (safeView === Views.DAY || safeView === 'threeDay');
    const handleMobileGridTap = (e: React.MouseEvent<HTMLDivElement>) => {
        if (!isMobileTimeGrid || !canCreateFromSlotRef.current) return;
        if (Date.now() - lastGridMoveRef.current < 350) return;
        const target = e.target as HTMLElement;
        if (target.closest('.rbc-event, .rbc-show-more, button, a, .rbc-time-header')) return;
        const column = target.closest('.rbc-day-slot');
        if (!column) return;
        const hit = Array.from(column.querySelectorAll<HTMLElement>('.rbc-time-slot[data-slot]')).find((slot) => {
            const r = slot.getBoundingClientRect();
            return e.clientY >= r.top && e.clientY < r.bottom;
        });
        if (!hit?.dataset.slot) return;
        const start = new Date(Number(hit.dataset.slot));
        openNewTaskAt(start, new Date(start.getTime() + 30 * 60000));
    };

    const handleSelectEvent = useCallback(async (event: any) => {
        // O "Meu Kanban" (12/11, à noite): o cartão pessoal abre a janela dele ali mesmo, no Calendário (na prévia de uma
        // repetição, o cartão atual da série)
        if (event?.personal) {
            setPersonalCardOpen(event.personal.id);
            return;
        }
        setNewTaskDefaults(null);
        if (event?.resource?.is_checklist_item && event.resource.parent_task_id) {
            const parentTask = await calendarService.getTaskRow(event.resource.parent_task_id);
            if (parentTask) {
                setTaskToEdit(parentTask);
                setInitialBlockId(event.blockId || null);
                setIsModalOpen(true);
            }
        } else if (event?.resource) {
            const freshTask = await calendarService.getTaskRow(event.resource.id);

            if (freshTask) {
                setTaskToEdit(freshTask);
                setInitialBlockId(event.blockId || null);
                setIsModalOpen(true);
            } else {
                // fallback pro comportamento antigo se a busca falhar por algum motivo
                setTaskToEdit(event.resource);
                setInitialBlockId(event.blockId || null);
                setIsModalOpen(true);
            }
        }
    }, []);

    // Clique num card de "A Agendar" na sidebar abre o modal — mesmo padrão de
    // handleSelectEvent (usado pelos eventos já agendados no calendário), incluindo
    // a resolução da tarefa-pai quando o card é um item de checklist.
    const handleUnscheduledTaskClick = useCallback(async (task: any) => {
        setNewTaskDefaults(null);
        if (task.is_checklist_item && task.parent_task_id) {
            const parentTask = await calendarService.getTaskRow(task.parent_task_id);
            if (parentTask) {
                setTaskToEdit(parentTask);
                setInitialBlockId(null);
                setIsModalOpen(true);
            }
            return;
        }
        setTaskToEdit(task);
        setInitialBlockId(null);
        setIsModalOpen(true);
    }, []);

    // O "Meu Kanban" (12/11, à noite): soltar ou esticar o cartão pessoal muda o dia e o horário, como nas tarefas. Na faixa
    // do dia inteiro (Semana/Dia), fica sem horário; no Mês, muda só o dia (o horário fica); na grade das horas, ganha o
    // horário do lugar onde caiu — saindo do dia inteiro, uma hora; o horário é de um dia só (no máximo até 23:59).
    const movePersonalCard = useCallback((args: any, resize: boolean) => {
        const { event, start, end, isAllDay } = args as { event: CalendarEvent; start: Date; end: Date; isAllDay?: boolean };
        const card = event.personal;
        if (!card || event.personalKind === 'preview' || !currentUserId) return;
        const dia = localISODate(start);
        let sched: { due_date: string; start_time: string | null; end_time: string | null };
        if (isAllDay) {
            sched = { due_date: dia, start_time: null, end_time: null };
        } else if (safeView === Views.MONTH && !resize) {
            sched = { due_date: dia, start_time: card.start_time, end_time: card.end_time };
        } else {
            const ini = hhmmDe(start);
            let fim = !resize && event.allDay ? '' : (localISODate(end) === dia ? hhmmDe(end) : '23:59');
            if (!fim || fim <= ini) {
                const [h, m] = ini.split(':').map(Number);
                const total = Math.min(h * 60 + m + 60, 23 * 60 + 59);
                fim = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
            }
            if (fim <= ini) return;   // começou às 23:59: não cabe um horário no mesmo dia
            sched = { due_date: dia, start_time: ini, end_time: fim };
        }
        if (sched.due_date === card.due_date && sched.start_time === card.start_time && sched.end_time === card.end_time) return;
        void personalStore.scheduleCard(currentUserId, card.id, sched);
    }, [currentUserId, safeView]);

    const handleEventDrop = useCallback(async (args: any) => {
        endDragPreview(); // Item 272.8 / 272.14
        if (!canMoveEvent(args.event)) return;
        if (args.event?.personal) { movePersonalCard(args, false); return; }
        const { event, start, end, isAllDay } = args;

        if (event.resource.is_checklist_item) {
            await systemAlert("Para alterar a data de um item de checklist, altere a Tarefa Principal.");
            return;
        }

        if (!event.id || event.id.startsWith('chk_')) return;

        // Bloco secundário: atualiza task_time_blocks, não project_tasks. Item 278.1b: muda na tela na hora e o banco
        // confirma; se recusar, volta para o lugar de antes, com aviso
        if (event.blockId) {
            const previousBlock = allTimeBlocksRef.current.find(b => b.id === event.blockId);
            beginWriteRef.current();
            setAllTimeBlocks(prev => prev.map(b =>
                b.id === event.blockId
                    ? { ...b, start_time: start.toISOString(), end_time: end.toISOString() }
                    : b
            ));
            try {
                const moved = await taskTimeBlockService.updateBlockTimesChecked(event.blockId, start.toISOString(), end.toISOString());
                if (!moved.success) {
                    console.error('Erro ao mover bloco:', moved.error);
                    if (previousBlock) setAllTimeBlocks(prev => prev.map(b => b.id === event.blockId ? previousBlock : b));
                    await systemAlert('Não foi possível mover o agendamento: o banco recusou. Ele voltou para o lugar de antes.');
                    return;
                }
                const recalc = await recalculateTaskEstimate(event.resource.id);
                if (recalc.success && recalc.data !== undefined) {
                    setTasks(prev => prev.map(t => t.id === event.resource.id ? { ...t, programmed_hours: recalc.data } : t));
                } else if (!recalc.success) {
                    console.error('Erro ao recalcular estimativa:', recalc.error);
                }
                await refreshTaskRef.current(event.resource.id);
            } finally {
                endWriteRef.current();
            }
            return;
        }

        const isDropOnDaySlot = isAllDay ||
            (start.getHours() === 0 && start.getMinutes() === 0 &&
                end.getHours() === 0 && end.getMinutes() === 0);

        let updates: any;
        if (isDropOnDaySlot) {
            // Nunca grava Fim antes do Início — clampa pro próprio Início.
            const safeEnd = end.getTime() < start.getTime() ? start : end;
            // Item 224 (correção) — arquiva o agendamento antigo ANTES de sobrescrever,
            // se a tarefa estiver "stale" em revisão. Falha aqui aborta o reagendamento
            // (nada foi gravado/otimisticamente alterado ainda), pra não perder histórico.
            if (!(await archiveStaleScheduleIfNeeded(event.resource, start, safeEnd))) return;
            // estimated_hours é 100% manual agora — não gravar aqui. recalculateTaskEstimate,
            // chamado logo abaixo, já recalcula e grava o valor automático em programmed_hours.
            updates = {
                start_date: toLocalDateString(start),
                due_date: toLocalDateString(safeEnd)
            };
        } else {
            // Item 271.1 (BUG-3): saindo do "dia todo" para um horário, a biblioteca entrega o fim com a duração
            // original (~24 h) e a tarefa atravessava o dia; o fim passa a ser início + estimativa (se o
            // interruptor estiver ligado) ou 1 h — a mesma regra do arrastar da barra lateral
            let timedEnd = end;
            if (event.allDay) {
                timedEnd = new Date(start);
                const estimate = event.resource?.estimated_hours;
                if (useEstimateOnDropRef.current && typeof estimate === 'number' && estimate > 0) {
                    timedEnd.setTime(timedEnd.getTime() + estimate * 3600000);
                } else {
                    timedEnd.setHours(timedEnd.getHours() + 1);
                }
            }
            if (!(await archiveStaleScheduleIfNeeded(event.resource, start, timedEnd))) return;
            updates = {
                start_date: start.toISOString(),
                due_date: timedEnd.toISOString()
            };
        }

        setTasks(prev => prev.map(t => t.id === event.id ? { ...t, ...updates } : t));

        beginWriteRef.current();
        try {
            const result = await projectTaskService.updateTask(event.id, updates);

            if (!result.success) {
                // Item 278.1b: volta para o lugar de antes (relendo do banco) e avisa
                console.error('Erro ao mover evento:', result.error);
                await refreshTaskRef.current(event.id);
                await systemAlert('Não foi possível mover a tarefa: o banco recusou. Ela voltou para o lugar de antes.');
                return;
            }

            setDate(start);
            const recalc = await recalculateTaskEstimate(event.id);
            if (recalc.success && recalc.data !== undefined) {
                setTasks(prev => prev.map(t => t.id === event.id ? { ...t, programmed_hours: recalc.data } : t));
            } else if (!recalc.success) {
                console.error('Erro ao recalcular estimativa:', recalc.error);
            }
            await refreshTaskRef.current(event.id);
        } finally {
            endWriteRef.current();
        }
    }, [canMoveEvent, movePersonalCard]);

    // Handler separado de handleEventDrop — precisa ser distinto porque, especificamente
    // em RESIZE de eventos allDay, o react-big-calendar entrega `end` na convenção EXCLUSIVA
    // (meia-noite do dia SEGUINTE ao último dia incluído), diferente de um simples drag/move
    // (que preserva o `end` inclusivo já construído na montagem do evento). Sem essa
    // distinção, esticar +1 dia grava due_date +2 dias.
    const handleEventResize = useCallback(async (args: any) => {
        endDragPreview(); // Item 272.8 / 272.14
        if (!canResizeEvent(args.event)) return;
        if (args.event?.personal) { movePersonalCard(args, true); return; }
        const { event, start, end, isAllDay } = args;

        if (event.resource.is_checklist_item) {
            await systemAlert("Para alterar a data de um item de checklist, altere a Tarefa Principal.");
            return;
        }

        if (!event.id || event.id.startsWith('chk_')) return;

        // Bloco secundário: atualiza task_time_blocks, não project_tasks. Item 278.1b: muda na tela na hora e o banco
        // confirma; se recusar, volta para o lugar de antes, com aviso
        if (event.blockId) {
            const previousBlock = allTimeBlocksRef.current.find(b => b.id === event.blockId);
            beginWriteRef.current();
            setAllTimeBlocks(prev => prev.map(b =>
                b.id === event.blockId
                    ? { ...b, start_time: start.toISOString(), end_time: end.toISOString() }
                    : b
            ));
            try {
                const moved = await taskTimeBlockService.updateBlockTimesChecked(event.blockId, start.toISOString(), end.toISOString());
                if (!moved.success) {
                    console.error('Erro ao redimensionar bloco:', moved.error);
                    if (previousBlock) setAllTimeBlocks(prev => prev.map(b => b.id === event.blockId ? previousBlock : b));
                    await systemAlert('Não foi possível redimensionar o agendamento: o banco recusou. Ele voltou para o lugar de antes.');
                    return;
                }
                const recalc = await recalculateTaskEstimate(event.resource.id);
                if (recalc.success && recalc.data !== undefined) {
                    setTasks(prev => prev.map(t => t.id === event.resource.id ? { ...t, programmed_hours: recalc.data } : t));
                } else if (!recalc.success) {
                    console.error('Erro ao recalcular estimativa:', recalc.error);
                }
                await refreshTaskRef.current(event.resource.id);
            } finally {
                endWriteRef.current();
            }
            return;
        }

        const isDropOnDaySlot = isAllDay ||
            (start.getHours() === 0 && start.getMinutes() === 0 &&
                end.getHours() === 0 && end.getMinutes() === 0);

        let updates: any;
        if (isDropOnDaySlot) {
            // Compensa a convenção de end exclusivo do resize allDay (ver comentário acima).
            const adjustedEnd = new Date(end.getTime() - 86400000);
            // Nunca grava Fim antes do Início — clampa pro próprio Início.
            const safeAdjustedEnd = adjustedEnd.getTime() < start.getTime() ? start : adjustedEnd;
            // estimated_hours é 100% manual agora — não gravar aqui. recalculateTaskEstimate,
            // chamado logo abaixo, já recalcula e grava o valor automático em programmed_hours.
            updates = {
                start_date: toLocalDateString(start),
                due_date: toLocalDateString(safeAdjustedEnd)
            };
        } else {
            updates = {
                start_date: start.toISOString(),
                due_date: end.toISOString()
            };
        }

        setTasks(prev => prev.map(t => t.id === event.id ? { ...t, ...updates } : t));

        beginWriteRef.current();
        try {
            const result = await projectTaskService.updateTask(event.id, updates);

            if (!result.success) {
                // Item 278.1b: volta para o tamanho de antes (relendo do banco) e avisa
                console.error('Erro ao redimensionar evento:', result.error);
                await refreshTaskRef.current(event.id);
                await systemAlert('Não foi possível esticar a tarefa: o banco recusou. Ela voltou para o tamanho de antes.');
                return;
            }

            setDate(start);
            const recalc = await recalculateTaskEstimate(event.id);
            if (recalc.success && recalc.data !== undefined) {
                setTasks(prev => prev.map(t => t.id === event.id ? { ...t, programmed_hours: recalc.data } : t));
            } else if (!recalc.success) {
                console.error('Erro ao recalcular estimativa:', recalc.error);
            }
            await refreshTaskRef.current(event.id);
        } finally {
            endWriteRef.current();
        }
    }, [canResizeEvent, movePersonalCard]);

    // Item 199 — grava start_date/due_date (agendamento principal) e atualiza o estado
    // local, sem recalcular/recarregar ainda (usado tanto pelo caminho de bloco único
    // quanto pelo dia 1 do caminho de divisão, que ainda precisa inserir os blocos
    // secundários antes de recalcular).
    const writeTaskSchedule = async (taskId: string, updates: any): Promise<boolean> => {
        setTasks(prev => prev.map(t => t.id === taskId ? { ...t, ...updates } : t));
        const result = await projectTaskService.updateTask(taskId, updates);
        if (!result.success) {
            // Item 278.1b: volta para onde estava (relendo do banco) e avisa
            console.error('Erro ao agendar tarefa:', result.error);
            await refreshTaskRef.current(taskId);
            await systemAlert('Não foi possível agendar a tarefa: o banco recusou. Nada foi gravado.');
            return false;
        }
        return true;
    };

    // Item 224 (correção + 2º ajuste) — tarefa com agendamento "stale"
    // (isStaleReview) tem o agendamento ATUAL arquivado como task_time_blocks
    // ANTES de ser sobrescrito, pra não perder o registro do trabalho já feito.
    // Horário idêntico ao antigo → não cria bloco (evita duplicata real sem
    // motivo). No MÁXIMO 1 arquivamento por rodada de revisão
    // (hasArchivedBlockThisRound, usando os blocos já carregados em
    // allTimeBlocksRef — sem consulta nova): um vai-e-volta pelo calendário
    // dentro da mesma rodada não arquiva de novo, só ajusta a data (achado do
    // Pedro — "PLANTA BAIXA" acumulando 3 blocos na mesma segunda). O bloco
    // arquivado grava revision_count - 1 (mínimo 0): o trigger do Item 13 já
    // incrementou o contador ao voltar pra 'review', então o trabalho
    // preservado pertence à rodada ANTERIOR, não à atual. Retorna false só em
    // falha real de gravação — nesse caso o chamador NÃO deve sobrescrever
    // start_date/due_date, pra não perder o histórico em silêncio (mesmo padrão
    // de reversão do Item 198: await systemAlert() com mensagem clara + console.error, sem
    // tocar em nenhum estado ainda).
    const archiveStaleScheduleIfNeeded = async (task: TaskWithProject, newStart: Date, newEnd: Date): Promise<boolean> => {
        if (!task.start_date || !task.due_date) return true;
        const enteredReviewAt = reviewEnteredAtMapRef.current.get(task.id);
        const alreadyArchivedThisRound = hasArchivedBlockThisRound(task.id, enteredReviewAt, allTimeBlocksRef.current);
        if (!evaluateStaleReview(task, enteredReviewAt, alreadyArchivedThisRound)) return true;

        const oldStart = parseDateSafe(task.start_date);
        const oldEnd = parseDateSafe(task.due_date);
        if (oldStart.getTime() === newStart.getTime() && oldEnd.getTime() === newEnd.getTime()) return true;

        const { data, error } = await taskTimeBlockService.insertBlockReturning({
            task_id: task.id,
            start_time: task.start_date,
            end_time: task.due_date,
            revision_number: Math.max((task.revision_count ?? 0) - 1, 0),
        });
        if (error) {
            console.error('Erro ao arquivar agendamento anterior (Item 224):', error);
            await systemAlert('Não foi possível preservar o agendamento anterior (trabalho já feito) — o reagendamento foi cancelado. Tente novamente.');
            return false;
        }
        // Item 224 (2º ajuste) — sem isso, o bloco arquivado só aparecia no grid
        // depois do próximo reload (achado do Pedro: "parece que o agendamento
        // antigo sumiu", quando na verdade já tinha sido gravado no banco).
        setAllTimeBlocks(prev => [...prev, data]);
        return true;
    };

    // Item 199 — cauda comum (recalcula programmed_hours e recarrega), depois que
    // start_date/due_date e, se houver, os blocos secundários já foram gravados.
    const finishScheduling = async (taskId: string, dropStart: Date) => {
        setDate(dropStart);
        const recalc = await recalculateTaskEstimate(taskId);
        if (recalc.success && recalc.data !== undefined) {
            setTasks(prev => prev.map(t => t.id === taskId ? { ...t, programmed_hours: recalc.data } : t));
        } else if (!recalc.success) {
            console.error('Erro ao recalcular estimativa:', recalc.error);
        }
        await refreshTaskRef.current(taskId); // Item 278.1b: só esta tarefa e os agendamentos dela
    };

    // Item 199 — Casos 2/3 e a opção "Manter neste dia" do Caso 4: um bloco único,
    // mesmo caminho que já existia antes deste item.
    const commitSingleBlockSchedule = async (taskId: string, start: Date, end: Date, hadNoAssignee: boolean, assigneeToSet: string, statusUpdates: Record<string, string> = {}) => {
        const updates: any = {
            start_date: start.toISOString(),
            due_date: end.toISOString(),
            ...(hadNoAssignee ? { assignee_id: assigneeToSet } : {}),
            ...statusUpdates
        };
        setDraggedTask(null);
        beginWriteRef.current();
        try {
            const ok = await writeTaskSchedule(taskId, updates);
            if (ok) await finishScheduling(taskId, start);
        } finally {
            endWriteRef.current();
        }
    };

    // Item 199 — Caso 5 (direto) e a opção "Continuar nos próximos dias úteis" do
    // Caso 4: dia 1 vira o agendamento principal, os demais viram task_time_blocks
    // (mesmo INSERT direto já usado no fluxo de "Novo Agendamento"/handleSelectSlot).
    const commitSplitSchedule = async (taskId: string, blocks: WorkDaySplitBlock[], hadNoAssignee: boolean, assigneeToSet: string, dropStart: Date, revisionCount?: number | null, statusUpdates: Record<string, string> = {}) => {
        const mainUpdates: any = {
            start_date: blocks[0].start.toISOString(),
            due_date: blocks[0].end.toISOString(),
            ...(hadNoAssignee ? { assignee_id: assigneeToSet } : {}),
            ...statusUpdates
        };
        setDraggedTask(null);
        beginWriteRef.current();
        try {
        const ok = await writeTaskSchedule(taskId, mainUpdates);
        if (!ok) return;

        if (blocks.length > 1) {
            // Limpa blocos órfãos que possam ter sobrado (Item 200 — "Retirar do
            // calendário" não apagava task_time_blocks) antes de criar os novos, pra
            // não empilhar agendamentos antigos com os novos.
            await taskTimeBlockService.deleteBlocksOfTask(taskId);
            for (let i = 1; i < blocks.length; i++) {
                const { error } = await taskTimeBlockService.insertBlock({
                    task_id: taskId,
                    start_time: blocks[i].start.toISOString(),
                    end_time: blocks[i].end.toISOString(),
                    revision_number: revisionCount ?? null,
                });
                if (error) {
                    console.error(`Erro ao criar bloco do dia ${i + 1}/${blocks.length}:`, error);
                    await systemAlert(`Tarefa agendada até o dia ${i}/${blocks.length}. Falha ao agendar os dias seguintes — adicione manualmente via "Novo Agendamento".`);
                    break;
                }
            }
        }
        await finishScheduling(taskId, dropStart);
        } finally {
            endWriteRef.current();
        }
    };

    const handleDropFromOutside = useCallback(async ({ start, isAllDay }: any) => {
        const task = draggedTaskRef.current;
        if (!task || !canMoveTaskRef.current(task)) return;
        if (task.is_checklist_item) return;

        const isDropOnDaySlot = isAllDay ||
            (start.getHours() === 0 && start.getMinutes() === 0);

        let updates: any;
        // Investigação 7, Etapa 2 — fallback pra quando a tarefa (arrastada da
        // sidebar) ainda não tinha responsável nenhum (hadNoAssignee abaixo). Com 2+
        // pessoas selecionadas, usa a primeira — mesmo critério conservador já usado
        // em handleSelectSlot pro caso de 1 pessoa (este caminho não tem como
        // perguntar "pra quem", diferente da criação nova via clique no calendário).
        const assigneeToSet = selectedAssigneesRef.current[0] || currentUserIdRef.current;
        // Bug pré-existente (16/07/2026, confirmado via git blame — não é desta sessão):
        // este handler sempre sobrescrevia assignee_id com a pessoa cuja agenda está
        // sendo vista, mesmo quando a tarefa JÁ TINHA um responsável definido. Antes da
        // visibilidade de Colaborador de Tarefa (desta sessão), isso era inofensivo na
        // prática — só era possível ver uma tarefa na sidebar "A Agendar" de alguém se
        // essa pessoa já FOSSE o assignee_id, então o overwrite era sempre um no-op
        // silencioso. A extensão de hoje passou a mostrar a tarefa também na agenda de
        // quem é só colaborador, o que tornou esse bug alcançável de verdade pela
        // primeira vez — daí a correção agora. Só assume o responsável quando a tarefa
        // ainda não tinha nenhum — preserva quem já era responsável, independente de a
        // agenda sendo vista ser de colaborador, de outra pessoa qualquer, ou "Todos".
        const hadNoAssignee = !task.assignee_id;

        if (isDropOnDaySlot) {
            // Item 224 (correção) — arquiva o agendamento antigo ANTES de sobrescrever,
            // se a tarefa estiver "stale" em revisão. Falha aqui aborta o reagendamento
            // (nada foi gravado/otimisticamente alterado ainda), pra não perder histórico.
            if (!(await archiveStaleScheduleIfNeeded(task, start, start))) {
                setDraggedTask(null);
                return;
            }
            updates = {
                start_date: toLocalDateString(start),
                due_date: toLocalDateString(start),
                ...(hadNoAssignee ? { assignee_id: assigneeToSet } : {}),
                ...leaveStandbyOnSchedule(task)
            };
        } else {
            const end = new Date(start);
            const hasEstimate = useEstimateOnDropRef.current && typeof task.estimated_hours === 'number' && task.estimated_hours > 0;
            if (hasEstimate) {
                end.setTime(end.getTime() + task.estimated_hours! * 3600000);
            } else {
                end.setHours(end.getHours() + 1);
            }

            // Item 199 (Investigação 4, Opção C) — Caso 2: sem responsável, ou
            // responsável sem work_capacity/dias_trabalho cadastrado, resolveWorkDaySplit
            // retorna null e cai direto no comportamento de hoje (bloco único, "end"
            // já calculado acima), sem nenhuma pergunta.
            const split = hasEstimate
                ? resolveWorkDaySplit(start, task.estimated_hours!, task.assignee_id || assigneeToSet, teamMembersRef.current, businessHoursRef.current)
                : null;

            if (split && !split.fitsInDay) {
                if (split.incomplete) {
                    // Ajuste do Pedro — não coube nem em 366 dias de calendário: não agenda
                    // pela metade, avisa e mantém a tarefa em "A Agendar".
                    await systemAlert('Estimativa grande demais para dividir automaticamente — agende manualmente.');
                    setDraggedTask(null);
                    return;
                }
                if (split.crossesMidnight) {
                    // Caso 5 — bloco único passaria da meia-noite: divide direto, sem pergunta.
                    await commitSplitSchedule(task.id, split.blocks, hadNoAssignee, assigneeToSet, start, task.revision_count, leaveStandbyOnSchedule(task));
                } else {
                    // Caso 4 — não cabe no dia, mas um bloco único ainda terminaria no
                    // mesmo dia de calendário: pergunta ao usuário. Nada é gravado ainda —
                    // só encerra a interação de arrastar (setDraggedTask), sem tocar em
                    // setTasks/updateTask, pra tarefa continuar em "A Agendar" até a resposta.
                    setDraggedTask(null);
                    setPendingSplitConfirm({ task, start, singleBlockEnd: split.singleBlockEnd, splitBlocks: split.blocks, hadNoAssignee, assigneeToSet });
                }
                return;
            }

            // Caso 3 (cabe no dia) — mesmo comportamento de hoje, um bloco só.
            if (!(await archiveStaleScheduleIfNeeded(task, start, end))) {
                setDraggedTask(null);
                return;
            }
            updates = {
                start_date: start.toISOString(),
                due_date: end.toISOString(),
                ...(hadNoAssignee ? { assignee_id: assigneeToSet } : {}),
                ...leaveStandbyOnSchedule(task)
            };
        }

        const taskId = task.id;
        setTasks(prev => prev.map(t => t.id === taskId ? { ...t, ...updates } : t));
        setDraggedTask(null);

        beginWriteRef.current();
        try {
            const result = await projectTaskService.updateTask(taskId, updates);

            if (!result.success) {
                // Item 278.1b: volta para a lista "A agendar" (relendo do banco) e avisa
                console.error('Erro ao agendar tarefa:', result.error);
                await refreshTaskRef.current(taskId);
                await systemAlert('Não foi possível agendar a tarefa: o banco recusou. Nada foi gravado.');
                return;
            }

            setDate(start);
            const recalc = await recalculateTaskEstimate(taskId);
            if (recalc.success && recalc.data !== undefined) {
                setTasks(prev => prev.map(t => t.id === taskId ? { ...t, programmed_hours: recalc.data } : t));
            } else if (!recalc.success) {
                console.error('Erro ao recalcular estimativa:', recalc.error);
            }
            await refreshTaskRef.current(taskId);
        } finally {
            endWriteRef.current();
        }
    }, []);

    if (loading) return <div className="flex items-center justify-center h-screen gap-2 text-gray-500"><Loader2 className="animate-spin mr-2" /> Carregando...</div>;

    return (<>{systemDialog}
        <div className="h-screen flex flex-col bg-gray-50">
            <div className="bg-white border-b border-gray-200 px-3 md:px-6 py-3 md:py-4 flex flex-wrap justify-between items-center gap-2 shadow-sm z-20">
                <div className="flex items-center gap-3 md:gap-4 min-w-0">
                    <h1 className="text-xl md:text-2xl font-bold text-gray-900 flex items-center gap-2"><CalendarIcon className="text-primary-600" /> Calendário</h1>
                    {/* Item 280 (C-1): no celular a lista "A agendar" abre numa gaveta */}
                    {canManageSchedule && isMobile && (
                        <button type="button" onClick={() => setUnscheduledOpen(true)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">
                            <Clock size={14} /> A agendar <span className="bg-gray-200 text-gray-600 text-[10px] font-bold px-1.5 py-0.5 rounded-full">{unscheduledTasks.length}</span>
                        </button>
                    )}
                    <div className="hidden md:block border-l border-gray-200 pl-4 ml-2">
                        <BusinessHoursSelector
                            startHour={businessHours.start}
                            endHour={businessHours.end}
                            readOnly={!canManageSchedule}
                            unavailable={businessHoursFailed}
                            onRetry={retryBusinessHours}
                            onChange={async (s, e) => {
                                if (!officeId || savingBusinessHours || businessHoursFailed) return;
                                const previous = businessHours;
                                const updated = { start: s, end: e };
                                setBusinessHours(updated);
                                setSavingBusinessHours(true);
                                const result = await officeSettingsService.updateBusinessHours(officeId, { start_hour: s, end_hour: e });
                                setSavingBusinessHours(false);
                                if (!result.success) {
                                    setBusinessHours(previous);
                                    await systemAlert('Não foi possível salvar o horário de funcionamento. Tente novamente.');
                                    console.error('Erro ao salvar horário de funcionamento:', result.error);
                                }
                            }}
                        />
                    </div>
                    {/* Investigação 7, Etapa 1 — filtros do CALENDÁRIO (Prioridade/Status),
                        separados dos da sidebar. Visíveis pra todos os roles (rule 4) — cada
                        um já filtra só o que a própria pessoa enxerga (member/team só veem a
                        própria agenda, ver canSeeAllTasks). */}
                    <div className="hidden md:flex items-center gap-2 border-l border-gray-200 pl-4 ml-2">
                        <CalendarInlineFilter
                            icon={<Filter size={14} className="text-primary-500" />}
                            options={PRIORITY_OPTIONS}
                            value={calendarPriorityFilter}
                            onChange={setCalendarPriorityFilter}
                        />
                        <CalendarInlineFilter
                            icon={<ListFilter size={14} className="text-primary-500" />}
                            options={CALENDAR_STATUS_OPTIONS}
                            value={calendarStatusFilter}
                            onChange={setCalendarStatusFilter}
                        />
                    </div>
                </div>
            </div>

            {ghostTask && (
                <div className="bg-primary-600 text-white px-6 py-3 flex items-center justify-between z-30 shadow-md">
                    <div className="flex items-center gap-3">
                        <CalendarIcon size={18} className="opacity-80" />
                        <span className="font-medium text-sm">
                            Agendando: <strong>{ghostTask.content}</strong> — clique em um slot para fixar
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setGhostTask(null)}
                        className="px-3 py-1 bg-white/20 hover:bg-white/30 rounded-lg text-sm font-semibold transition-colors"
                    >
                        Cancelar
                    </button>
                </div>
            )}

            {/* Item 199 (Investigação 4, Opção C) — Caso 4: tarefa não cabe no dia (jornada
                do responsável ou expediente do escritório), mas um bloco único ainda
                terminaria no mesmo dia de calendário. Nada foi gravado ainda. */}
            {pendingSplitConfirm && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
                        <div className="flex items-center gap-3 mb-5">
                            <div className="p-2 rounded-lg bg-amber-50">
                                <AlertTriangle size={22} className="text-amber-600" />
                            </div>
                            <h2 className="text-lg font-bold text-gray-900">Tarefa maior que o expediente</h2>
                        </div>
                        <p className="text-sm text-gray-600 mb-6">
                            Esta tarefa ultrapassa o expediente/jornada de{' '}
                            <strong>{teamMembers.find(m => m.id === pendingSplitConfirm.task.assignee_id)?.full_name || 'responsável'}</strong>{' '}
                            neste dia. Como deseja agendar?
                        </p>
                        <div className="flex flex-col gap-2">
                            <button
                                type="button"
                                onClick={async () => {
                                    const { task, start, singleBlockEnd, hadNoAssignee, assigneeToSet } = pendingSplitConfirm;
                                    setPendingSplitConfirm(null);
                                    await commitSingleBlockSchedule(task.id, start, singleBlockEnd, hadNoAssignee, assigneeToSet, leaveStandbyOnSchedule(task));
                                }}
                                className="w-full px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                            >
                                Manter neste dia
                            </button>
                            <button
                                type="button"
                                onClick={async () => {
                                    const { task, start, splitBlocks, hadNoAssignee, assigneeToSet } = pendingSplitConfirm;
                                    setPendingSplitConfirm(null);
                                    await commitSplitSchedule(task.id, splitBlocks, hadNoAssignee, assigneeToSet, start, task.revision_count, leaveStandbyOnSchedule(task));
                                }}
                                className="w-full px-4 py-2 text-sm font-medium bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
                            >
                                Continuar nos próximos dias úteis
                            </button>
                            <button
                                type="button"
                                onClick={() => setPendingSplitConfirm(null)}
                                className="w-full px-4 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-lg transition-colors"
                            >
                                Cancelar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Investigação 7, Etapa 2 — pergunta pra quem é a tarefa nova ao clicar
                num horário vazio com 2+ pessoas selecionadas. Mesmo padrão visual do
                modal de pendingSplitConfirm acima. */}
            {pendingSlotForAssignee && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6">
                        <h2 className="text-lg font-bold text-gray-900 mb-4">Para quem é esta tarefa?</h2>
                        <div className="flex flex-col gap-2">
                            {selectedAssignees.map(id => {
                                const member = teamMembers.find(m => m.id === id);
                                const label = id === currentUserId ? `${member?.full_name || 'Você'} (você)` : (member?.full_name || member?.email || 'Sem nome');
                                return (
                                    <button
                                        key={id}
                                        type="button"
                                        onClick={() => {
                                            const slot = pendingSlotForAssignee;
                                            setPendingSlotForAssignee(null);
                                            setNewTaskDefaults({ start: slot!.start, end: slot!.end, assignee_id: id });
                                            setTaskToEdit(null);
                                            setIsModalOpen(true);
                                        }}
                                        className="w-full px-4 py-2 text-sm font-medium text-left text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 hover:border-primary-300 transition-colors"
                                    >
                                        {label}
                                    </button>
                                );
                            })}
                            <button
                                type="button"
                                onClick={() => setPendingSlotForAssignee(null)}
                                className="w-full px-4 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-lg transition-colors mt-1"
                            >
                                Cancelar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <div className="flex-1 flex overflow-hidden">
                <div className={`flex-1 p-2 md:p-6 md:border-r border-gray-200 bg-gray-50 overflow-hidden relative z-0 ${!canManageSchedule ? 'w-full' : ''}`}>
                    <div
                        ref={calendarContainerRef}
                        className={`bg-white rounded-xl shadow-sm border border-gray-200 h-full p-2 rbc-drag-idle${hideWeekends ? ' cal-hide-weekends' : ''}${isMobileTimeGrid && canCreateFromSlot ? ' tramo-tap-create' : ''}`}
                        onClick={isMobileTimeGrid ? handleMobileGridTap : undefined}
                        onTouchMove={isMobileTimeGrid ? markGridMove : undefined}
                        onScrollCapture={isMobileTimeGrid ? markGridMove : undefined}
                        onMouseDown={(e) => {
                            const eventEl = (e.target as HTMLElement).closest('[data-event-id]') as HTMLElement | null;
                            const eventId = eventEl?.dataset?.eventId;
                            if (!eventId) return;
                            const ev = eventsRef.current.find(ce => ce.id === eventId);
                            if (ev && canMoveTaskRef.current(ev.resource)) potentialDragRef.current = { event: ev, startX: e.clientX, startY: e.clientY };
                        }}
                    >
                        <PageErrorBoundary message="Não foi possível abrir o calendário — recarregue." resetKey={`${isMobile}-${safeView}`}>
                        <MonthDayOpenContext.Provider value={openDayList}>
                        <DnDCalendar
                            localizer={localizer}
                            events={calendarEvents}
                            startAccessor="start"
                            endAccessor="end"
                            style={{ height: '100%' }}
                            view={effectiveView}
                            onView={(v: string) => setView(v === Views.WORK_WEEK ? Views.WEEK : v)}
                            views={isMobile ? MOBILE_VIEWS : DESKTOP_VIEWS}
                            date={date}
                            onNavigate={setDate}
                            onSelectEvent={isMobile && safeView === Views.MONTH ? (e: CalendarEvent) => openDayList(e.start) : handleSelectEvent}
                            onSelectSlot={isMobile ? (slot: { start: Date }) => { if (safeView === Views.MONTH) openDayList(slot.start); } : handleSelectSlot}
                            onEventDrop={handleEventDrop}
                            onEventResize={handleEventResize}
                            onDragStart={beginDragPreview}
                            draggableAccessor={isMobile ? neverMoveOnMobile : canMoveEvent}
                            resizableAccessor={isMobile ? neverMoveOnMobile : canResizeEvent}
                            onDropFromOutside={handleDropFromOutside}
                            dragFromOutsideItem={dragFromOutsidePreviewItem}
                            selectable={isMobile ? safeView === Views.MONTH : canCreateFromSlot}
                            {...(isMobile ? { doShowMoreDrillDown: false, onShowMore: (_evts: CalendarEvent[], d: Date) => openDayList(d) } : {})}
                            resizable={!isMobile && canCreateFromSlot}
                            step={30}
                            timeslots={2}
                            min={new Date(0, 0, 0, businessHours.start, 0, 0)}
                            max={new Date(0, 0, 0, businessHours.end + 1, 0, 0)}
                            culture="pt-BR"
                            components={{ toolbar: toolbarComponent, event: (props: any) => <CustomEvent {...props} tasksWithComments={tasksWithComments} selectedAssignees={selectedAssignees} personColorCache={personColorCache} />, ...(isMobile ? { month: MOBILE_MONTH_COMPONENTS } : {}) }}
                            eventPropGetter={isMobile && safeView === Views.MONTH ? mobileMonthBarStyle : eventStyleGetter}
                            slotPropGetter={isMobileTimeGrid ? mobileSlotProps : undefined}
                            messages={calendarMessages}
                            formats={isMobile ? mobileCalendarFormats : calendarFormats}
                        />
                        </MonthDayOpenContext.Provider>
                        </PageErrorBoundary>
                    </div>
                </div>

                {isMobile && dayListDate && (
                    <DayTasksSheet
                        date={dayListDate}
                        events={calendarEvents.filter(e => e.start <= endOfDay(dayListDate) && e.end >= startOfDay(dayListDate))}
                        colorFor={(e) => String(eventStyleGetter(e as CalendarEvent).style.backgroundColor)}
                        onClose={() => setDayListDate(null)}
                        onSelect={(e: DaySheetEvent) => { setDayListDate(null); void handleSelectEvent(e); }}
                        onCreate={canCreateFromSlot ? () => {
                            // Item 283.1: "+ Nova tarefa neste dia" — começa no início do expediente, com 1 h
                            const d = dayListDate;
                            setDayListDate(null);
                            const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), businessHours.start, 0, 0);
                            openNewTaskAt(start, new Date(start.getTime() + 3600000));
                        } : undefined}
                    />
                )}

                {canManageSchedule && (!isMobile || unscheduledOpen) && (<>
                    {isMobile && <div className="fixed inset-0 z-40 bg-black/40" onClick={() => setUnscheduledOpen(false)} aria-hidden="true" />}
                    <div
                        ref={sidebarRef}
                        className={isMobile
                            ? 'fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] bg-white rounded-t-2xl flex flex-col shadow-2xl pb-[env(safe-area-inset-bottom)]'
                            : 'w-80 bg-white border-l border-gray-200 flex flex-col h-full shadow-xl z-20'}
                        onMouseEnter={() => { if (!potentialDragRef.current) return; const { event } = potentialDragRef.current; potentialDragRef.current = null; setDraggedCalendarEvent(event); }}
                        onMouseUp={() => {
                            // Item 112: gatilho real do "desagendar por drag" cobre a sidebar INTEIRA
                            // (este container, não só a lista rolável interna dele) — soltar em qualquer
                            // ponto aqui dentro desagenda, mesmo com a lista "A Agendar" rolada e a caixa
                            // "Soltar aqui" fora da área visível. mouseup borbulha normalmente através de
                            // containers com overflow (overflow só afeta clipping/scroll visual, não a
                            // propagação do evento), então isso pega o solte não importa onde na sidebar
                            // ele aconteça. A caixa "Soltar aqui" (abaixo) não tem handler próprio — só
                            // indicador visual — pra não disparar o desagendamento duas vezes.
                            if (!draggedCalendarEvent) return;
                            const ev = draggedCalendarEvent;
                            setDraggedCalendarEvent(null);
                            handleDragToSidebar(ev);
                        }}
                    >
                        <div className="p-4 border-b border-gray-100 bg-gray-50 flex flex-col gap-4">
                            <div className="flex items-center justify-between">
                                <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wide flex items-center gap-2 whitespace-nowrap"><Clock size={16} className="text-gray-400" /> A Agendar</h3>
                                <span className="flex items-center gap-2 flex-shrink-0">
                                    <span className="bg-gray-200 text-gray-600 text-[10px] font-bold px-2 py-0.5 rounded-full">{unscheduledTasks.length}</span>
                                    {isMobile && <button type="button" onClick={() => setUnscheduledOpen(false)} aria-label="Fechar" className="p-1 rounded-full text-gray-500 hover:bg-gray-200"><X size={16} /></button>}
                                </span>
                            </div>
                            {/* Item 218 (ajuste visual) — os dois toggles numa 2ª linha, separados do
                                título: na mesma linha, com o sidebar mais estreito, "A AGENDAR" quebrava
                                em duas linhas e cortava o toggle "Estimativa"/contador. flex-wrap aqui
                                deixa cada toggle quebrar pra linha própria se precisar — o título nunca
                                quebra, porque não divide mais espaço com eles. */}
                            <div className="flex items-center flex-wrap gap-1.5 -mt-1">
                                {/* Item 189 (redesenho visual) — pill com rótulo + switch pra reverter,
                                    só enquanto ligado, o filtro do Item 187 (tarefa com projeto em
                                    Standby escondida por padrão). Nenhum switch reutilizável existia
                                    em outro lugar do app (busca por peer-checked/role=switch/translate-x
                                    não achou nada) — padrão Tailwind comum, construído aqui mesmo. */}
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={showStandbyTasks}
                                    onClick={() => setShowStandbyTasks(!showStandbyTasks)}
                                    title={showStandbyTasks ? 'Ocultar tarefas em Standby (com projeto)' : 'Mostrar tarefas em Standby (com projeto) — escondidas por padrão'}
                                    className={`flex items-center gap-1.5 pl-2 pr-1 py-1 rounded-full border transition-colors ${showStandbyTasks ? 'bg-emerald-50 border-emerald-300' : 'bg-white border-gray-200 hover:border-gray-300'}`}
                                >
                                    <span className={`text-[10px] font-bold uppercase tracking-wide ${showStandbyTasks ? 'text-emerald-700' : 'text-gray-500'}`}>Standby</span>
                                    <span className={`relative inline-flex h-4 w-7 flex-shrink-0 items-center rounded-full transition-colors ${showStandbyTasks ? 'bg-emerald-500' : 'bg-gray-300'}`}>
                                        <span className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform duration-200 ${showStandbyTasks ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
                                    </span>
                                </button>
                                {/* Interruptor "Estimativa" — ligado (padrão): agendar/soltar uma tarefa
                                    usa estimated_hours (com divisão por dias úteis e pergunta, Item 199).
                                    Desligado: entra sempre com 1h, sem divisão nem pergunta. Mesmo estilo
                                    visual do toggle Standby acima. */}
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={useEstimateOnDrop}
                                    onClick={handleToggleUseEstimateOnDrop}
                                    title={useEstimateOnDrop ? 'Usar a estimativa da tarefa ao agendar (pode dividir por dias úteis)' : 'Ignorar a estimativa ao agendar — entra sempre com 1 hora'}
                                    className={`flex items-center gap-1.5 pl-2 pr-1 py-1 rounded-full border transition-colors ${useEstimateOnDrop ? 'bg-emerald-50 border-emerald-300' : 'bg-white border-gray-200 hover:border-gray-300'}`}
                                >
                                    <span className={`text-[10px] font-bold uppercase tracking-wide ${useEstimateOnDrop ? 'text-emerald-700' : 'text-gray-500'}`}>Estimativa</span>
                                    <span className={`relative inline-flex h-4 w-7 flex-shrink-0 items-center rounded-full transition-colors ${useEstimateOnDrop ? 'bg-emerald-500' : 'bg-gray-300'}`}>
                                        <span className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform duration-200 ${useEstimateOnDrop ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
                                    </span>
                                </button>
                            </div>

                            <div className="flex items-center gap-2">
                                <div className="relative flex-1 min-w-0" ref={assigneeFilterRef}>
                                    <button onClick={() => setShowFilterDropdown(!showFilterDropdown)} className="w-full flex items-center justify-between px-3 py-2 bg-white border border-gray-200 rounded-lg hover:border-primary-300 text-sm font-medium text-gray-700 shadow-sm transition-colors">
                                        <div className="flex items-center gap-2 overflow-hidden">
                                            <Filter size={14} className="text-primary-500" />
                                            <span className="truncate">
                                                {selectedAssignees.length === 1
                                                    ? (teamMembers.find(m => m.id === selectedAssignees[0])?.full_name || 'Filtrar')
                                                    : `${selectedAssignees.length} pessoas`}
                                            </span>
                                        </div>
                                        <ChevronDown size={14} className="text-gray-400" />
                                    </button>
                                    {showFilterDropdown && (
                                        <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-gray-200 rounded-xl shadow-xl z-50 max-h-60 overflow-y-auto">
                                            {teamMembers.map(m => {
                                                const checked = selectedAssignees.includes(m.id);
                                                const dot = personColorCache.get(m.id)?.base;
                                                const dotColor = dot ? `rgb(${dot.r} ${dot.g} ${dot.b})` : undefined;
                                                const hasCustomHue = memberHues[m.id] !== undefined;
                                                const hasConflict = closeHueConflictIds.has(m.id);
                                                const sliderValue = previewHue?.personId === m.id ? previewHue.hue : resolvePersonHue(m.id, orderedMemberIds, memberHues);
                                                return (
                                                    <div key={m.id} className="border-b border-gray-100 last:border-0">
                                                        <div className="w-full flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-gray-50">
                                                            <input
                                                                type="checkbox"
                                                                checked={checked}
                                                                onChange={() => {
                                                                    setSelectedAssignees(prev => {
                                                                        // Nunca deixa a seleção vazia — desmarcar o último
                                                                        // marcado não faz nada.
                                                                        if (checked) return prev.length === 1 ? prev : prev.filter(id => id !== m.id);
                                                                        return [...prev, m.id];
                                                                    });
                                                                }}
                                                                className="w-4 h-4 text-primary-600 rounded border-gray-300 focus:ring-primary-500 cursor-pointer"
                                                            />
                                                            {/* Investigação 7, Etapa 3 — bolinha com a cor da pessoa (legenda).
                                                                Este dropdown já só existe pra canManageSchedule (gate do
                                                                sidebar inteiro), então clicar pra editar é sempre permitido
                                                                aqui — sem branch condicional redundante. */}
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.preventDefault(); e.stopPropagation();
                                                                    // Troca de pessoa (ou fecha a própria) com uma prévia
                                                                    // pendente — grava antes, mesmo motivo do fechamento do
                                                                    // menu inteiro (useEffect de showFilterDropdown).
                                                                    if (previewHue) commitHue(previewHue.personId);
                                                                    setOpenColorPickerFor(prev => prev === m.id ? null : m.id);
                                                                }}
                                                                title="Cor desta pessoa no calendário"
                                                                className="w-3.5 h-3.5 rounded-full border border-black/10 flex-shrink-0"
                                                                style={{ backgroundColor: dotColor }}
                                                            />
                                                            {/* Investigação 7 — clicar no NOME troca a seleção pra só esta
                                                                pessoa (substitui, fecha o menu); o checkbox continua sendo o
                                                                jeito de somar/remover sem fechar. Fechar o menu já aciona
                                                                sozinho o useEffect que grava uma prévia de cor pendente. */}
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setSelectedAssignees([m.id]);
                                                                    setShowFilterDropdown(false);
                                                                }}
                                                                className="truncate flex-1 text-left cursor-pointer"
                                                            >
                                                                {m.full_name || m.email}
                                                            </button>
                                                            {hasConflict && (
                                                                <span title="Matiz parecida com a de outra pessoa selecionada — pode ficar difícil de distinguir no calendário">
                                                                    <AlertTriangle size={11} className="text-amber-500 flex-shrink-0" />
                                                                </span>
                                                            )}
                                                        </div>
                                                        {openColorPickerFor === m.id && (
                                                            <div className="px-4 pb-2 -mt-0.5 flex items-center gap-2">
                                                                <input
                                                                    type="range"
                                                                    min={0}
                                                                    max={359}
                                                                    value={sliderValue}
                                                                    onChange={(e) => setPreviewHue({ personId: m.id, hue: Number(e.target.value) })}
                                                                    onPointerUp={() => commitHue(m.id)}
                                                                    onKeyUp={() => commitHue(m.id)}
                                                                    className="flex-1 h-2 rounded-full appearance-none cursor-pointer"
                                                                    style={{ background: hueGradientCss }}
                                                                />
                                                                {hasCustomHue && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => resetHue(m.id)}
                                                                        className="text-[10px] text-primary-600 hover:underline whitespace-nowrap flex-shrink-0"
                                                                    >
                                                                        Cor automática
                                                                    </button>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="flex gap-2">
                                <input type="text" placeholder="Buscar..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="flex-1 pl-3 pr-2 py-1.5 border border-gray-200 rounded-lg text-xs focus:ring-2 focus:ring-primary-500 outline-none" />
                                <button
                                    type="button"
                                    onClick={() => {
                                        const next = !sortByPriority;
                                        setSortByPriority(next);
                                        // Item 134: persiste a escolha — restaurada ao carregar a página
                                        // (useState inicializado do mesmo localStorage.getItem, acima).
                                        localStorage.setItem('tramo:calendar:sortByPriority', String(next));
                                    }}
                                    title={sortByPriority ? 'Ordenado por prioridade (ligado) — clique para desligar' : 'Ordenar "A Agendar" por prioridade (desligado) — clique para ligar'}
                                    className={`p-1.5 rounded-lg border transition-colors ${sortByPriority ? 'bg-primary-50 border-primary-200 text-primary-600' : 'bg-white border-gray-200 text-gray-400'}`}
                                >
                                    {sortByPriority ? <ListFilter size={16} /> : <ArrowUpDown size={16} />}
                                </button>
                            </div>

                            <div>
                                <h3 className="text-[10px] font-bold text-gray-400 uppercase mb-1.5 ml-1">Prioridade</h3>
                                <div className="flex gap-1 overflow-x-auto pb-1 scrollbar-hide">{PRIORITY_OPTIONS.map(opt => (<button key={opt.id} onClick={() => setPriorityFilter(opt.id)} className={`px-2 py-1 text-[10px] font-medium rounded border whitespace-nowrap transition-colors ${priorityFilter === opt.id ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}>{opt.label}</button>))}</div>
                            </div>
                            <div>
                                <h3 className="text-[10px] font-bold text-gray-400 uppercase mb-1.5 ml-1">Status</h3>
                                <div className="flex gap-1 overflow-x-auto pb-1 scrollbar-hide">{STATUS_OPTIONS.map(opt => (<button key={opt.id} onClick={() => setStatusFilter(opt.id)} className={`px-2 py-1 text-[10px] font-medium rounded border whitespace-nowrap transition-colors ${statusFilter === opt.id ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}>{opt.label}</button>))}</div>
                            </div>
                        </div>

                        <div className="px-4 pt-3 pb-1">
                            <div className="flex items-center bg-gray-100 rounded-lg p-0.5 text-xs font-bold">
                                <button
                                    type="button"
                                    onClick={() => { setCardMode('task'); localStorage.setItem('@tramo:calendarCardMode', 'task'); }}
                                    className={`flex-1 py-1.5 rounded-md transition-all ${cardMode === 'task' ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
                                >
                                    Tarefa
                                </button>
                                <button
                                    type="button"
                                    onClick={() => { setCardMode('project'); localStorage.setItem('@tramo:calendarCardMode', 'project'); }}
                                    className={`flex-1 py-1.5 rounded-md transition-all ${cardMode === 'project' ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
                                >
                                    Projeto
                                </button>
                            </div>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50/30">
                            {draggedCalendarEvent && (
                                // Item 112: indicador visual apenas — o gatilho real do desagendar
                                // agora é o onMouseUp da sidebar inteira (ver acima), não este elemento.
                                // Sem handler próprio aqui de propósito: se tivesse um onMouseUp igual,
                                // soltar exatamente em cima desta caixa disparava o desagendamento DUAS
                                // vezes (uma vez aqui, outra ao borbulhar pro container pai), incluindo
                                // um segundo await systemConfirm() indesejado quando há agendamentos extras.
                                // sticky top-0: mantém a caixa visível no topo da lista mesmo com a
                                // lista "A Agendar" rolada — funciona como indicador de "solte em
                                // qualquer lugar aqui dentro", não como o único ponto que funciona.
                                <div className="sticky top-0 z-10 w-full flex items-center justify-center gap-2 p-3 border-2 border-dashed border-primary-400 rounded-xl text-primary-700 font-semibold text-sm bg-primary-50">
                                    <X size={16} /> Soltar em qualquer lugar aqui para desagendar
                                </div>
                            )}
                            {unscheduledTasks.length > 0 ? unscheduledTasks.map(task => {
                                let opacity = 0.8;
                                if (task.priority === 'urgent') opacity = 1.0;
                                else if (task.priority === 'high') opacity = 0.9;
                                else if (task.priority === 'low') opacity = 0.7;

                                // Item 278.2: na escada de sempre, a cor do tema com transparência (como sempre); com a cor
                                // escura ou clara demais, as 4 cores da regra do brilho, com o texto e a borda delas
                                const sideKey: PriorityKey = task.priority === 'urgent' || task.priority === 'high' || task.priority === 'low' ? task.priority : 'medium';
                                const sideTone = priorityPalette.changed ? priorityPalette.tones[sideKey] : null;
                                const bgColor = sideTone ? rgbCss(sideTone.bg) : hexToRgba(themeColor, opacity);
                                const badgeTextColor = sideTone ? rgbCss(sideTone.fg) : '#ffffff';
                                const badgeBorderColor = sideTone ? rgbCss(sideTone.ring) : bgColor;
                                const isChecklist = task.is_checklist_item;

                                // Investigação 7, Etapa 2 — com 2+ pessoas selecionadas, o fundo do
                                // card vira um tom da cor do responsável, no lugar do branco padrão — sem
                                // iniciais/avatar (lição do Item 204: só cor, sem UI nova). Com 1
                                // selecionada, igual a hoje (bg-white). Item 294 (B): no claro, um tom um
                                // pouco mais forte (antes o 100 da escala); no escuro, um tom ESCURO da cor
                                // (antes o mesmo tom claro, com o texto claro por cima) — utils/personCardTint.ts.
                                const cardTint = (selectedAssignees.length >= 2 && task.assignee_id)
                                    ? personCardTints.get(task.assignee_id) ?? null
                                    : null;

                                return (
                                    <div
                                        key={task.id}
                                        draggable
                                        onDragStart={(e) => {
                                            // Item de checklist não pode ser agendado separado da tarefa-pai
                                            // (Item 110 — decisão de negócio definitiva). effectAllowed='none'
                                            // faz o navegador mostrar o cursor de "não permitido" durante todo
                                            // o drag, sem depender de nenhum handler de drop — pura sinalização
                                            // visual, não cria nenhum caminho novo de agendamento. Zera a ref
                                            // na hora (não só o state, que só sincroniza no próximo render) pra
                                            // garantir que nenhum drag anterior (de uma tarefa normal) abortado
                                            // sem soltar fique "preso" na ref e seja reagendado por engano se
                                            // o usuário soltar o item de checklist sobre o calendário.
                                            if (isChecklist) { draggedTaskRef.current = null; e.dataTransfer.effectAllowed = 'none'; return; }
                                            // Item 274.24: desde o 272.8 a sombra só aparecia em arrasto que começa DENTRO do calendário
                                            // (a classe .rbc-drag-idle esconde a sombra e só o onDragStart do calendário a tirava).
                                            // Agora o arrasto da lateral também liga a sombra, e o fim do arrasto (soltar ou cancelar)
                                            // desliga. Cursor de mover, sem o "+" de copiar.
                                            e.dataTransfer.effectAllowed = 'move';
                                            draggedTaskRef.current = task;
                                            setDraggedTask(task);
                                            beginDragPreview();
                                        }}
                                        onDragEnd={endDragPreview}
                                        onClick={() => handleUnscheduledTaskClick(task)}
                                        title={isChecklist ? 'Itens de checklist não podem ser agendados separadamente — a data é sempre a da tarefa principal. Clique para abrir a tarefa principal.' : undefined}
                                        className={`p-3 rounded-lg border border-gray-200 shadow-sm hover:shadow-md ${isChecklist ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'} group transition-all relative hover:border-primary-300 ${isChecklist ? 'opacity-90' : ''} ${cardTint ? 'person-card-tint' : 'bg-white'}`}
                                        style={{
                                            borderLeft: `4px solid ${getStatusBorderColor(task.status, task.completed)}`,
                                            ...(cardTint ? personCardTintVars(cardTint) : {})
                                        }}
                                    >
                                        <div className="flex justify-between items-start mb-1">
                                            {/* Renderizava task.priority cru ('urgent'/'high'/...) — só o CSS
                                                uppercase disfarçava, mas o texto real ficava em inglês. Reaproveita
                                                os mesmos labels PT-BR já usados nos chips de filtro (PRIORITY_OPTIONS),
                                                em vez de duplicar a tradução. */}
                                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase" style={{ backgroundColor: bgColor, borderColor: badgeBorderColor, color: badgeTextColor }}>{PRIORITY_OPTIONS.find(o => o.id === task.priority)?.label || task.priority}</span>
                                            <div className="flex items-center gap-1.5">
                                                {task.description && <span title="Tem descrição"><AlignLeft size={12} className="text-amber-400" style={{ width: 18, height: 18 }} /></span>}
                                                {tasksWithComments.has(task.id) && <span title="Tem comentário"><MessageSquare size={12} className="text-primary-400" style={{ width: 18, height: 18 }} /></span>}
                                                {/* Colaborador de Tarefa — mesma regra do CustomEvent da grade acima.
                                                    Bolinha de cor só com 2+ pessoas selecionadas (Item 222). */}
                                                <CollaboratorBadge
                                                    ids={getMatchingCollaboratorIds(task, selectedAssignees)}
                                                    personColorCache={personColorCache}
                                                    iconSize={12}
                                                    iconClassName="text-gray-400"
                                                    showDots={selectedAssignees.length >= 2}
                                                />
                                                {isChecklist ? <ListTodo size={14} className="text-gray-400" /> : <GripVertical size={14} className="text-gray-300" />}
                                            </div>
                                        </div>
                                        {cardMode === 'project' ? (
                                            <>
                                                <p className="text-sm font-semibold text-gray-800 truncate mb-1 flex items-center gap-1"><FolderOpen size={11} className="text-primary-500 flex-shrink-0" />{/* Item 311: a cor do setor */}{!task.project_id && <SectorDot color={task.column?.sector?.color} />}{task.project_id ? projectNameOf(task) : (task.column?.sector?.name || 'Sem projeto')}</p>
                                                <p className={`text-xs font-medium ${cardTint ? 'text-gray-600' : 'text-gray-500'} line-clamp-2 ${isChecklist ? 'italic' : ''}`}>{task.content}</p>
                                            </>
                                        ) : (
                                            <>
                                                <p className={`text-sm font-semibold text-gray-800 line-clamp-2 mb-1 ${isChecklist ? 'italic' : ''}`}>{task.content}</p>
                                                <p className={`text-xs font-medium ${cardTint ? 'text-gray-600' : 'text-gray-500'} truncate flex items-center gap-1`}><FolderOpen size={10} /> {!task.project_id && <SectorDot color={task.column?.sector?.color} />}{task.project_id ? projectNameOf(task) : (task.column?.sector?.name || 'Sem projeto')}</p>
                                            </>
                                        )}
                                    </div>
                                );
                            }) : <div className="text-center py-10 text-gray-400 text-sm flex flex-col items-center"><CircleDashed size={24} className="mb-2 opacity-30" /><p>Nenhuma tarefa.</p></div>}
                        </div>
                    </div>
                </>)}
            </div>

            {personalCardOpen && currentUserId && (
                <PersonalCardWindow userId={currentUserId} cardId={personalCardOpen} onClose={closePersonalCard} />
            )}

            <TaskDetailsModal
                isOpen={isModalOpen}
                onClose={() => { setIsModalOpen(false); setTaskToEdit(null); setNewTaskDefaults(null); setInitialBlockId(null); }}
                task={taskToEdit}
                initialBlockId={initialBlockId || undefined}
                initialDate={newTaskDefaults?.start}
                initialEndDate={newTaskDefaults?.end}
                initialAssigneeId={newTaskDefaults?.assignee_id}
                hideDelete={!!taskToEdit?.project_id}
                onUpdate={async (id, updates) => {
                    const result = await projectTaskService.updateTask(id, updates as any);
                    void refreshTaskRef.current(id); // Item 278.1b: só esta tarefa
                    return result; // Item 274.4: a janela avisa se o banco recusou
                }}
                onDelete={async (id) => {
                    // Item 274.4: só fecha e recarrega se apagou
                    const result = await projectTaskService.deleteTask(id);
                    if (result.success) {
                        setIsModalOpen(false);
                        void loadDataRef.current(false); // apagar pode mexer numa série de repetições: carga inteira
                    }
                    return result;
                }}
                onSave={(createdTask?: any) => {
                    // Ponto G (achado do Pedro) — loadData(false) recarrega o
                    // escritório inteiro (10+ idas sequenciais ao banco) e é a causa
                    // real da demora sentida ao criar uma tarefa — não o INSERT nem
                    // o recalculateTaskEstimate, que já rodaram dentro do modal antes
                    // de chegar aqui. A tarefa entra direto no estado local (cor,
                    // projeto/setor e filtros corretos — o modal já manda o objeto
                    // pronto) e aparece na hora; loadData(false) continua rodando por
                    // baixo pra sincronizar o resto. Quando terminar, o setTasks([...])
                    // dele SUBSTITUI o array inteiro (não anexa) — a versão otimista
                    // (mesmo id real do INSERT) vira a definitiva, sem duplicar.
                    // Item 278.1b: com a tarefa criada, relê só ela (a versão otimista vira a do banco, já com os
                    // filtros de acompanhamento); sem ela (repetições criadas), carga inteira
                    if (createdTask?.id) {
                        setTasks(prev => [...prev.filter(t => t.id !== createdTask.id), createdTask as TaskWithProject]);
                        void refreshTaskRef.current(createdTask.id);
                    } else {
                        void loadDataRef.current(false);
                    }
                    setIsModalOpen(false);
                }}
                onNewScheduleBlock={canManageSchedule && !isMobile ? (task) => {
                    setGhostTask(task as TaskWithProject);
                    setIsModalOpen(false);
                    setTaskToEdit(null);
                } : undefined}
                onBlockDeleted={async () => {
                    // Item 278.1b: só a tarefa da janela
                    if (taskToEdit?.id) await refreshTaskRef.current(taskToEdit.id);
                    else await loadDataRef.current(false);
                }}
            />
        </div>
    </>);
};

export default GlobalCalendar;