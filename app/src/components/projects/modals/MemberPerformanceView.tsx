import React, { useEffect, useState, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Clock, TrendingUp, AlertCircle, ChevronDown, ChevronRight, ChevronLeft, FolderOpen, Briefcase, DollarSign, Target, BarChart2, Scale, Building2, ClipboardList } from 'lucide-react';
import { sessionService } from '../../../services/sessionService.ts';
import { ProfileRecord } from '../../../services/teamService';
import { workShiftService, WorkShift } from '../../../services/workShiftService.ts';
import { memberLogsService } from '../../../services/memberLogsService.ts';
import { HourlyRate, hourlyRateService } from '../../../services/hourlyRateService.ts';
import { PROJECT_UNAVAILABLE } from '../../../utils/projectLabel.ts';
import { useUserRole } from '../../../hooks/useUserRole.ts';
import { canConfigureRole } from '../../../utils/roleHierarchy.ts';
import { VALOR_HORA_NAO_CONFIGURADO } from '../../../utils/valorHora.ts';
import { avisoSemValorNaData, somarCustoRegistros, valorHoraNaData } from '../../../utils/valorHoraPeriodo.ts';
import { localISODate } from '../../../utils/dateOnly.ts';
import { formatHoursShort } from '../../../utils/estimateHours.ts';
import { balanceTone, capacityTone, completeDaysCutoff, computeWorkBalance, efficiencyTone, expectedMinutesBetween, formatSignedMinutes, monthWeekHours, WorkPlan } from '../../../utils/workShifts.ts';
import { useTheme } from '../../../contexts/ThemeContext.tsx';
import { useRoleLabels } from '../../../contexts/RoleLabelsContext.tsx';
import { useSocios } from '../../../contexts/SociosContext.tsx';
import { memberRoleLabel } from '../../../utils/roleLabels.ts';
import { usePlan } from '../../../contexts/PlanContext.tsx';
import UpgradeNotice from '../../plans/UpgradeNotice.tsx';
import WorkShiftHistory from './WorkShiftHistory.tsx';
import WorkShiftFormModal, { shiftToFormValues } from './WorkShiftFormModal.tsx';
import WorkShiftBreakModal from './WorkShiftBreakModal.tsx';
import { format, startOfMonth, endOfMonth, parseISO, differenceInMinutes, addMonths, isSameMonth, subDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import HoursReviewShortcut from '../../hours/HoursReviewShortcut.tsx';
import HoursByTypeSection from '../../hours/HoursByTypeSection.tsx';
import { classifyLog, HOURS_TYPE_COLORS, HoursType, TypedLog, isKeptSectorLog, keptTaskTitle } from '../../../utils/hoursByType.ts';
import { useHoursTypeColorVars } from '../../../hooks/useHoursTypeColorVars.ts';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import ChartTooltip from '../../ui/ChartTooltip.tsx';
import { useViewMemory } from '../../../hooks/useViewMemory.ts';
import SectorDot from '../../ui/SectorDot.tsx';

interface MemberPerformanceProps {
    isOpen: boolean;
    onClose: () => void;
    member: ProfileRecord | null;
    /** Item 287: abre neste mês (Equipe → Horas por tipo); sem ele, como sempre (o mês atual, ou o último visto) */
    initialMonth?: Date | null;
    /** V1-31 (Bloco 33): quem abriu é Sócio (Administrador com a chave do Titular) — corrige o ponto de outro Administrador e o próprio */
    callerHasKey?: boolean;
    /** Item 6 (Bloco 55): é o próprio ponto de quem abriu e ele tem "Pode corrigir o próprio ponto" ligado */
    selfPodeCorrigirPonto?: boolean;
}

interface TimeLogData {
    id: string;
    // Item 287 (ajuste B): projeto, coluna e setor da tarefa, para separar Projetos, Escritório (por setor) e Avulsas
    task: {
        id: string;
        content: string;
        project_id: string | null;
        column_id: string | null;
        project: { nome_project: string } | null;
        column: { sector_id: string | null; sector: { name: string | null; color?: string | null } | null } | null;
    } | null;
    // Item 309: o setor e o nome da tarefa de setor já excluída (task_id nulo) — as horas continuam do Escritório
    setor_id?: string | null;
    tarefa_nome?: string | null;
    setor?: { name: string | null; color?: string | null } | null;
    start_time: string;
    end_time: string | null;
    duration_minutes: number;
    description?: string;
    is_manual: boolean;
}

type ShiftFormState = { mode: 'add' } | { mode: 'edit'; shift: WorkShift };

// Bloco 34: "sem períodos" com a mesma identidade a cada render (o useMemo do custo não refaz à toa)
const NO_PERIODS: HourlyRate[] = [];

// Cor do VALOR dos indicadores de resultado (Aproveitamento, Capacidade, Saldo); título/ícone/rótulo ficam sempre no tema
const TONE_TEXT = {
    normal: 'text-gray-900',
    ok: 'text-emerald-600',
    weak: 'text-emerald-400',
    warn: 'text-amber-600',
    bad: 'text-red-600',
    none: 'text-gray-400'
} as const;

const MemberPerformanceView: React.FC<MemberPerformanceProps> = ({ isOpen, onClose, member, initialMonth, callerHasKey = false, selfPodeCorrigirPonto = false }) => {
    const c = String.fromCharCode;
    const currentUserRole = useUserRole();
    const { primaryColor } = useTheme(); // Item 274.19: cor das barras de tarefas
    const { label: roleLabelOf } = useRoleLabels(); // Item 274.21
    const { isSocio } = useSocios(); // Item 4: o Administrador com a chave aparece como Sócio

    const [logs, setLogs] = useState<TimeLogData[]>([]);
    const [shifts, setShifts] = useState<WorkShift[]>([]);
    const [authorNames, setAuthorNames] = useState<Record<string, string>>({});
    const [loading, setLoading] = useState(false);
    // Valor/hora por período (Bloco 34): os períodos da pessoa — o custo do mês vai registro a registro, pelo valor do
    // dia de cada um; sem a tabela no banco (ou sem período), o valor de hoje (member.valor_hora), como antes
    const [rateHistory, setRateHistory] = useState<{ status: 'loading' | 'ok' | 'error'; periodos: HourlyRate[] }>({ status: 'loading', periodos: [] });

    // Item 237 — ponto manual: formulário, exclusão e dias abertos no histórico
    const [shiftForm, setShiftForm] = useState<ShiftFormState | null>(null);
    const [shiftBusy, setShiftBusy] = useState(false);
    const [shiftFormError, setShiftFormError] = useState<string | null>(null);
    const [shiftListError, setShiftListError] = useState<string | null>(null);
    const [breakShift, setBreakShift] = useState<WorkShift | null>(null); // Item 274.18
    const [expandedDays, setExpandedDays] = useState<string[]>([]);

    // Item 304: a página voltou com o desempenho aberto (o voltar de um projeto aberto pela janela da tarefa) — o mês e a
    // aba vistos voltam também
    const [selectedMonth, setSelectedMonth, mesLembrado] = useViewMemory<Date>('desempenho:mes', () => startOfMonth(new Date()));
    const [expandedProjects, setExpandedProjects] = useState<string[]>([]);
    const [activeTab, setActiveTab, abaLembrada] = useViewMemory<'tasks' | 'summary' | 'shifts'>('desempenho:aba', 'tasks');
    // Revisão do 276: horas de ponto, horas em tarefas, saldo da jornada, atividades e o Histórico de Ponto são captura
    // (todos os planos); aproveitamento, capacidade, custo e o Resumo são análise de horas (Pro+)
    const { has: planHas } = usePlan();
    const analysisEnabled = planHas('time_cost_analysis');

    const [stats, setStats] = useState({
        taskTime: 0,
        shiftTime: 0,
        efficiency: 0
    });

    const [mounted, setMounted] = useState(false);

    const isCurrentMonth = isSameMonth(selectedMonth, new Date());

    // Item 287: aberto a partir de "Horas por tipo", mostra o mesmo mês. Enquanto o mês pedido não chega ao estado, a
    // leitura espera (senão a do mês anterior poderia chegar depois e aparecer sob o mês pedido).
    const initialMonthKey = initialMonth ? startOfMonth(initialMonth).getTime() : null;
    const selectedMonthRef = useRef(selectedMonth);
    selectedMonthRef.current = selectedMonth;
    const pendingMonthRef = useRef<number | null>(null);
    // Item 300 (R4-27): a gaveta fica montada — ao abrir de novo mostrava o último mês e a última aba vistos (de outra
    // pessoa, inclusive). Agora abre sempre no mês atual (ou no mês pedido) e na primeira aba.
    const wasOpenRef = useRef(false);
    const keepRestoredRef = useRef((mesLembrado || abaLembrada) && isOpen); // Item 304: aberta já na montagem, pelo voltar
    useEffect(() => {
        const opening = isOpen && !wasOpenRef.current;
        wasOpenRef.current = isOpen;
        if (!isOpen) return;
        if (opening && keepRestoredRef.current) { keepRestoredRef.current = false; return; }
        keepRestoredRef.current = false;
        if (opening) setActiveTab('tasks');
        if (!opening && initialMonthKey === null) return;
        const target = initialMonthKey ?? startOfMonth(new Date()).getTime();
        if (selectedMonthRef.current.getTime() === target) return;
        pendingMonthRef.current = target;
        setSelectedMonth(new Date(target));
    }, [isOpen, initialMonthKey]);

    useEffect(() => {
        setMounted(true);
        return () => setMounted(false);
    }, []);

    useEffect(() => {
        if (isOpen && member) {
            if (pendingMonthRef.current === null || selectedMonth.getTime() === pendingMonthRef.current) {
                pendingMonthRef.current = null;
                loadMemberData(member.id);
            }
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
            setShiftForm(null);
            setBreakShift(null);
            setShiftListError(null);
            setExpandedDays([]);
        }
        return () => { document.body.style.overflow = 'unset'; };
    }, [isOpen, member, selectedMonth]);

    // silent = recarrega sem trocar a tela por "Carregando..." (depois de adicionar/editar/apagar ponto)
    const loadMemberData = async (userId: string, silent = false) => {
        if (!silent) {
            setLoading(true);
            setRateHistory({ status: 'loading', periodos: NO_PERIODS }); // Bloco 34: outra pessoa ou outro mês — o custo espera o histórico
        }
        try {
            if (!(await sessionService.getUserId())) return;
            const officeId = await sessionService.getOfficeId();

            const startDate = startOfMonth(selectedMonth);
            const endDate = endOfMonth(selectedMonth);

            // Item 298 (D2, R5-33): a leitura das horas mora no service e vem em páginas de 1.000 (antes era direto, numa só)
            // Bloco 34: o histórico do valor/hora da pessoa vem junto; se ele falhar, o resto da tela segue e só o custo avisa
            const [logsResult, shiftsResult, ratesResult] = await Promise.all([
                memberLogsService.getMemberLogsBetween(userId, officeId ?? null, startDate, endDate),
                workShiftService.getMemberShifts(userId, officeId ?? null, startDate, endDate),
                hourlyRateService.listForProfiles([userId])
            ]);

            if (!logsResult.success) throw new Error(logsResult.error);
            if (!shiftsResult.success) throw new Error(shiftsResult.error);
            setRateHistory(ratesResult.success
                ? { status: 'ok', periodos: ratesResult.data.byProfile[userId] ?? [] }
                : { status: 'error', periodos: [] });

            const safeLogs = (logsResult.data || []) as any as TimeLogData[];
            const safeShifts = shiftsResult.data;

            // Nomes de quem lançou (ponto manual) e de quem editou
            const authorIds = safeShifts.flatMap(s => [s.is_manual ? s.created_by : null, s.updated_by]).filter((id): id is string => !!id);
            const names = await workShiftService.getAuthorNames(authorIds);

            setLogs(safeLogs);
            setShifts(safeShifts);
            setAuthorNames(names);
            calculateKPIs(safeLogs, safeShifts);

        } catch (error) {
            console.error('Erro ao carregar performance:', error);
        } finally {
            setLoading(false);
        }
    };

    const calculateKPIs = (taskLogs: TimeLogData[], workShifts: WorkShift[]) => {
        let totalTaskMinutes = 0;
        let totalShiftMinutes = 0;

        taskLogs.forEach(log => { totalTaskMinutes += (log.duration_minutes || 0); });

        workShifts.forEach(shift => {
            if (shift.ended_at) {
                totalShiftMinutes += differenceInMinutes(parseISO(shift.ended_at), parseISO(shift.started_at));
            } else {
                totalShiftMinutes += differenceInMinutes(new Date(), parseISO(shift.started_at));
            }
        });

        const efficiency = totalShiftMinutes > 0 ? Math.round((totalTaskMinutes / totalShiftMinutes) * 100) : 0;
        setStats({ taskTime: totalTaskMinutes, shiftTime: totalShiftMinutes, efficiency });
    };

    const formatDuration = (mins: number) => {
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        if (h === 0) return `${m}m`;
        return `${h}h${m > 0 ? ` ${m}m` : ''}`;
    };

    const formatCurrency = (value: number) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);

    // Item 287 (ajuste B): os grupos da aba Atividades pelos 3 tipos — cada projeto, "Escritório · setor" e "Avulsas"
    // (antes, tudo o que não era projeto caía em "Sem Projeto"); projetos primeiro, depois setores, depois avulsas
    const groupedLogs = useMemo(() => {
        const groups = new Map<string, { key: string; type: HoursType; name: string; color: string | null; totalMin: number; logs: TimeLogData[] }>();
        logs.forEach(log => {
            const type = classifyLog(log as unknown as TypedLog);
            // Item 309: o registro de uma tarefa de setor excluída fica no setor guardado nele
            const sector = log.task?.column?.sector_id
                ? { id: log.task.column.sector_id, name: log.task.column.sector?.name, color: log.task.column.sector?.color }
                : { id: log.setor_id, name: log.setor?.name, color: log.setor?.color };
            const key = type === 'project' ? `p:${log.task?.project_id}`
                : type === 'office' ? `s:${sector.id}`
                : 'avulsas';
            // Bloco 37 (V1-12): projeto que não se lê (embed nulo) = "Projeto indisponível"
            const name = type === 'project' ? (log.task?.project ? (log.task.project.nome_project || 'Projeto sem nome') : PROJECT_UNAVAILABLE)
                : type === 'office' ? `Escritório · ${sector.name || 'Setor sem nome'}`
                : 'Avulsas';
            // Item 311: a cor do setor no grupo do Escritório
            const color = type === 'office' ? (sector.color ?? null) : null;
            const g = groups.get(key) ?? { key, type, name, color, totalMin: 0, logs: [] };
            g.logs.push(log);
            g.totalMin += (log.duration_minutes || 0);
            groups.set(key, g);
        });
        const order: Record<HoursType, number> = { project: 0, office: 1, avulsa: 2 };
        return Array.from(groups.values()).sort((a, b) => order[a.type] - order[b.type] || b.totalMin - a.totalMin);
    }, [logs]);
    const typeColorVars = useHoursTypeColorVars();

    // Item 274.19 — jornada configurada na Equipe (carga semanal + dias de trabalho): a mesma para Capacidade e Saldo
    const plan: WorkPlan = { work_capacity: member?.work_capacity ?? null, dias_trabalho: member?.dias_trabalho ?? null };

    // Item 274.19 — todas as semanas do mês (4, 5 ou 6), com datas, ponto e tarefas lado a lado
    const weeks = useMemo(
        () => monthWeekHours(selectedMonth, shifts, logs, plan),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [selectedMonth, shifts, logs, member?.work_capacity, member?.dias_trabalho]
    );
    const weekChart = weeks.map(w => ({
        semana: w.label,
        ponto: Math.round((w.shiftMin / 60) * 10) / 10,
        tarefas: Math.round((w.taskMin / 60) * 10) / 10
    }));

    const valorHora = (member as any)?.valor_hora ?? null;
    // Capacidade do mês = carga semanal ÷ dias de trabalho por semana × dias de trabalho do mês inteiro (null = sem jornada)
    const monthCapacityMin = expectedMinutesBetween(plan, startOfMonth(selectedMonth), endOfMonth(selectedMonth));
    const capacidadeMensal = monthCapacityMin !== null ? monthCapacityMin / 60 : null;
    // Revisão do 274 (pedido do Pedro): a Capacidade utilizada conta até ontem, como o Saldo — horas em tarefas dos dias
    // completos ÷ capacidade desses dias; o mês inteiro aparece embaixo, em letra menor. Mês passado = o mês inteiro.
    const capacityCutoff = completeDaysCutoff(selectedMonth);
    const capacityUntilMin = capacityCutoff && monthCapacityMin !== null
        ? (expectedMinutesBetween(plan, startOfMonth(selectedMonth), subDays(capacityCutoff, 1)) ?? 0)
        : 0;
    const taskUntilHours = capacityCutoff
        ? logs.filter(l => parseISO(l.start_time) < capacityCutoff).reduce((sum, l) => sum + (l.duration_minutes || 0), 0) / 60
        : 0;
    const capacityUntilHours = capacityUntilMin / 60;
    const capacityPeriodLabel = isCurrentMonth ? 'até ontem' : 'no mês';
    const capacidadePercent = capacityUntilHours > 0 ? Math.min(Math.round((taskUntilHours / capacityUntilHours) * 100), 999) : 0;
    // Bloco 34: o custo do mês é a soma de cada registro pelo valor/hora da pessoa na data dele (sem período, o valor de
    // hoje); 0 ou vazio = "sem valor/hora" (antes: total de horas × o valor único, e 0 saía R$ 0,00)
    const periodos = rateHistory.status === 'ok' ? rateHistory.periodos : NO_PERIODS;
    const temPeriodo = periodos.length > 0;
    const custo = useMemo(() => somarCustoRegistros(logs, periodos, valorHora), [logs, periodos, valorHora]);
    const valorHoje = valorHoraNaData(periodos, valorHora, localISODate());
    // com registros: a soma (sem nenhum com valor, "não configurado"); sem registros: R$ 0,00 se há valor hoje
    const custoPeriodo: number | null = custo.comValor > 0 ? custo.custo : custo.semValor > 0 ? null : valorHoje !== null ? 0 : null;

    // Item 237 — Saldo da jornada (ponto − esperado, só dias completos) e cor do Aproveitamento
    const balance = computeWorkBalance(plan, shifts, selectedMonth);
    const balanceTooltip = [
        'Saldo da jornada = horas de ponto − horas esperadas.',
        'Esperadas = carga semanal ÷ dias de trabalho por semana × dias de trabalho do período. Só conta dias completos (no mês atual, até ontem). Não desconta feriados nem férias.',
        'Verde: zero ou positivo · Âmbar: negativo · Vermelho: faltam mais de 10% das horas esperadas e mais de 2h.',
        balance.status === 'ok'
            ? `Ponto: ${formatDuration(balance.workedMin)} · Esperado: ${formatDuration(balance.expectedMin)} (${balance.workDays} dias de trabalho)`
            : balance.status === 'no-plan'
                ? 'Defina a carga semanal e os dias de trabalho na Equipe (engrenagem).'
                : 'Ainda não há dias completos neste mês.'
    ].join('\n');

    // Item 298 (R5-33): o Aproveitamento usa a MESMA base da Capacidade e do Saldo — só os dias completos (no mês atual,
    // até ontem); antes contava o mês inteiro, inclusive o dia de hoje pela metade
    const shiftUntilMin = capacityCutoff
        ? shifts.filter(s => parseISO(s.started_at) < capacityCutoff).reduce((sum, s) => sum + differenceInMinutes(s.ended_at ? parseISO(s.ended_at) : new Date(), parseISO(s.started_at)), 0)
        : 0;
    const taskUntilMin = Math.round(taskUntilHours * 60);
    const efficiencyUntil = shiftUntilMin > 0 ? Math.round((taskUntilMin / shiftUntilMin) * 100) : 0;
    const efficiencyColor = efficiencyTone(efficiencyUntil, shiftUntilMin, taskUntilMin);
    const efficiencyTooltip = efficiencyColor === 'warn'
        ? 'Há mais horas em tarefas do que no ponto. Verifique se falta algum registro de ponto.'
        : `Aproveitamento = horas em tarefas ÷ horas de ponto, dos dias completos (${capacityPeriodLabel} — os mesmos dias da Capacidade e do Saldo).`;
    const capacityColor = capacityTone(capacidadePercent);
    const capacityTooltip = capacidadeMensal === null
        ? 'Defina a carga semanal e os dias de trabalho na Equipe (engrenagem).'
        : [
            'Capacidade utilizada = horas em tarefas dos dias completos ÷ capacidade desses dias (no mês atual, até ontem — os mesmos dias do Saldo).',
            'Capacidade = carga semanal ÷ dias de trabalho por semana × dias de trabalho.',
            capacityUntilHours > 0
                ? `${capacityPeriodLabel === 'até ontem' ? 'Até ontem' : 'No mês'}: ${Math.round(taskUntilHours * 10) / 10}h de ${formatHoursShort(capacityUntilHours)}.`
                : 'Ainda não há dia de trabalho completo neste mês.',
            `Capacidade do mês inteiro: ${formatHoursShort(capacidadeMensal)}.`,
            capacityColor === 'normal' ? '' : 'Acima da capacidade de trabalho no período.'
        ].filter(Boolean).join('\n');

    const toggleProject = (projName: string) => {
        setExpandedProjects(prev => prev.includes(projName) ? prev.filter(p => p !== projName) : [...prev, projName]);
    };

    // Item 237 — ponto manual: a tela só esconde os botões; o banco decide (RLS + trigger). Item 292 / V1-31 (Bloco 33):
    // quem corrige o ponto de quem segue a configuração (owner: todos, inclusive o próprio; admin: manager, team, member
    // e, com a chave do Titular, outro admin e o próprio; manager: team e member)
    // Item 6 (Bloco 55): também a própria pessoa com "Pode corrigir o próprio ponto" ligado (adicionar, editar e apagar)
    const canManageShifts = canConfigureRole(currentUserRole, member?.role, callerHasKey) || selfPodeCorrigirPonto;

    const toggleDay = (dayKey: string) => {
        setExpandedDays(prev => prev.includes(dayKey) ? prev.filter(k => k !== dayKey) : [...prev, dayKey]);
    };

    const openShiftForm = (state: ShiftFormState) => {
        setShiftFormError(null);
        setShiftListError(null);
        setShiftForm(state);
    };

    const handleSaveShift = async (startedAt: Date, endedAt: Date) => {
        if (!member || !shiftForm) return;
        if (!member.office_id) { setShiftFormError('Esta pessoa não está vinculada a um escritório.'); return; }
        setShiftBusy(true);
        setShiftFormError(null);
        const input = { startedAt, endedAt }; // Item 274.18: editar mantém o motivo que o período tinha
        const result = shiftForm.mode === 'add'
            ? await workShiftService.addManualShift(member.id, member.office_id, input)
            : await workShiftService.updateShift(shiftForm.shift.id, member.office_id, input);
        setShiftBusy(false);
        if (!result.success) { setShiftFormError(result.error); return; }
        setShiftForm(null);
        await loadMemberData(member.id, true);
    };

    // Item 274.18 — intervalo dentro de um período encerrado (vira dois períodos)
    const openBreakModal = (shift: WorkShift) => {
        setShiftFormError(null);
        setShiftListError(null);
        setBreakShift(shift);
    };

    const handleInsertBreak = async (breakStart: Date, breakEnd: Date) => {
        if (!member || !breakShift) return;
        if (!member.office_id) { setShiftFormError('Esta pessoa não está vinculada a um escritório.'); return; }
        setShiftBusy(true);
        setShiftFormError(null);
        const result = await workShiftService.insertBreak(breakShift, member.office_id, breakStart, breakEnd);
        setShiftBusy(false);
        // Revisão do 274: recusa → a janela mostra o motivo e o histórico é relido (mostra o que o banco tem de fato)
        if (!result.success) { setShiftFormError(result.error); await loadMemberData(member.id, true); return; }
        setBreakShift(null);
        await loadMemberData(member.id, true);
    };

    const handleDeleteShift = async (shift: WorkShift) => {
        if (!member?.office_id) return;
        setShiftBusy(true);
        setShiftListError(null);
        const result = await workShiftService.deleteShift(shift.id, member.office_id);
        setShiftBusy(false);
        if (!result.success) { setShiftListError(result.error); return; }
        await loadMemberData(member.id, true);
    };

    const monthLabel = format(selectedMonth, 'MMMM yyyy', { locale: ptBR });

    if (!mounted || !isOpen || !member) return null;

    return createPortal(
        <div className="fixed inset-0 z-[9999] flex justify-end" role="dialog" aria-modal="true">
            <div className="fixed inset-0 bg-gray-900/75 backdrop-blur-sm" onClick={onClose} />

            <div className="relative w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300">

                {/* HEADER */}
                <div className="p-6 border-b border-gray-100 bg-gray-50 shrink-0">
                    <div className="flex justify-between items-start mb-5">
                        <div className="flex items-center gap-4">
                            <div className="w-14 h-14 rounded-full bg-primary-600 text-white flex items-center justify-center text-xl font-bold shadow-md overflow-hidden">
                                {member.avatar_url
                                    ? <img src={member.avatar_url} className="w-full h-full object-cover" alt="" />
                                    : (member.full_name?.charAt(0).toUpperCase() || member.email.charAt(0).toUpperCase())}
                            </div>
                            <div>
                                <h2 className="text-lg font-bold text-gray-900">{member.full_name || 'Membro da Equipe'}</h2>
                                <p className="text-sm text-gray-500">{member.email}</p>
                                <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-gray-200 text-gray-600">{member.role === 'admin' && isSocio(member.id) ? memberRoleLabel(member.role, true) : roleLabelOf(member.role)}</span>
                                {/* Item 285: atalho para as horas a conferir desta pessoa (só aparece se houver) */}
                                <div className="mt-2"><HoursReviewShortcut personId={member.id} personName={member.full_name} /></div>
                            </div>
                        </div>
                        <button onClick={onClose} className="p-2 hover:bg-gray-200 rounded-full text-gray-400 transition-colors">
                            <X size={22} />
                        </button>
                    </div>

                    {/* NAVEGAÇÃO DE MÊS */}
                    <div className="flex items-center gap-3 w-fit bg-white border border-gray-200 rounded-lg px-2 py-1">
                        <button
                            onClick={() => setSelectedMonth(m => addMonths(m, -1))}
                            className="p-1 hover:bg-gray-100 rounded transition-colors text-gray-500"
                        >
                            <ChevronLeft size={18} />
                        </button>
                        <span className="text-sm font-bold text-gray-700 min-w-[120px] text-center capitalize">
                            {monthLabel}
                        </span>
                        <button
                            onClick={() => setSelectedMonth(m => addMonths(m, 1))}
                            disabled={isCurrentMonth}
                            className="p-1 hover:bg-gray-100 rounded transition-colors text-gray-500 disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                            <ChevronRight size={18} />
                        </button>
                    </div>
                </div>

                {/* BODY */}
                <div className="flex-1 overflow-y-auto p-6 bg-white">

                    {/* KPI CARDS — Item 274.19: títulos claros, todos do mês escolhido; capacidade e saldo pela mesma jornada */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
                        <div className="p-4 rounded-xl border bg-white border-primary-100 shadow-sm" title="Soma dos períodos de ponto do mês (um período em andamento conta até agora).">
                            <div className="flex items-center gap-2 mb-2 text-primary-600">
                                <Clock size={14} />
                                <span className="text-[10px] font-bold uppercase">Horas de ponto</span>
                            </div>
                            <p className="text-xl font-bold text-gray-900">{formatDuration(stats.shiftTime)}</p>
                        </div>

                        <div className="p-4 rounded-xl border bg-white border-primary-100 shadow-sm" title="Soma do cronômetro e dos lançamentos manuais nas tarefas, no mês.">
                            <div className="flex items-center gap-2 mb-2 text-primary-600">
                                <Briefcase size={14} />
                                <span className="text-[10px] font-bold uppercase">Horas em tarefas</span>
                            </div>
                            <p className="text-xl font-bold text-gray-900">{formatDuration(stats.taskTime)}</p>
                        </div>

                        {analysisEnabled && (<>
                        <div className="p-4 rounded-xl border bg-white border-primary-100 shadow-sm" title={efficiencyTooltip}>
                            <div className="flex items-center gap-2 mb-2 text-primary-600">
                                <TrendingUp size={14} />
                                <span className="text-[10px] font-bold uppercase">Aproveitamento</span>
                            </div>
                            <p className={`text-xl font-bold ${TONE_TEXT[efficiencyColor]}`}>
                                {shiftUntilMin === 0 ? '—' : `${efficiencyUntil}%`}
                            </p>
                            <p className="text-[11px] text-gray-400 mt-0.5">tarefas ÷ ponto {capacityPeriodLabel}</p>
                        </div>

                        <div className="p-4 rounded-xl border bg-white border-primary-100 shadow-sm" title={capacityTooltip}>
                            <div className="flex items-center gap-2 mb-2 text-primary-600">
                                <Target size={14} />
                                <span className="text-[10px] font-bold uppercase">Capacidade utilizada</span>
                            </div>
                            {capacidadeMensal === null ? (
                                <p className="text-sm text-gray-400">Jornada não configurada</p>
                            ) : (
                                <>
                                    {capacityUntilHours > 0 ? (
                                        <div className="flex items-end gap-2 flex-wrap">
                                            <p className={`text-xl font-bold ${TONE_TEXT[capacityColor]}`}>
                                                {capacidadePercent}%
                                            </p>
                                            {/* Item 298 (R5-33): "12h30", não "12.5h" */}
                                            <span className="text-xs text-gray-400 mb-0.5">{formatHoursShort(taskUntilHours)} de {formatHoursShort(capacityUntilHours)} {capacityPeriodLabel}</span>
                                        </div>
                                    ) : (
                                        <p className="text-xl font-bold text-gray-400">—</p>
                                    )}
                                    <div className="mt-2 w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                                        <div
                                            className="h-full rounded-full transition-all duration-500 bg-primary-500"
                                            style={{ width: `${Math.min(capacidadePercent, 100)}%` }}
                                        />
                                    </div>
                                    {/* Revisão do 274: o total do mês, em letra menor */}
                                    <p className="text-[11px] text-gray-400 mt-1">Capacidade do mês: {formatHoursShort(capacidadeMensal)}</p>
                                </>
                            )}
                        </div>
                        </>)}

                        <div className="p-4 rounded-xl border bg-white border-primary-100 shadow-sm" title={balanceTooltip}>
                            <div className="flex items-center gap-2 mb-2 text-primary-600">
                                <Scale size={14} />
                                <span className="text-[10px] font-bold uppercase">Saldo da jornada</span>
                            </div>
                            {balance.status === 'ok' ? (
                                <p className={`text-xl font-bold ${TONE_TEXT[balanceTone(balance.balanceMin, balance.expectedMin)]}`}>{formatSignedMinutes(balance.balanceMin)}</p>
                            ) : (
                                <p className="text-sm text-gray-400">{balance.status === 'no-plan' ? 'Jornada não configurada' : '—'}</p>
                            )}
                            <p className="text-[11px] text-gray-400 mt-0.5">ponto − esperado {capacityPeriodLabel}</p>
                        </div>

                        {analysisEnabled && (
                        <div className="p-4 rounded-xl border bg-white border-primary-100 shadow-sm" title="Horas em tarefas × valor/hora da pessoa na data de cada registro (sem período cadastrado, o valor de hoje).">
                            <div className="flex items-center gap-2 mb-2 text-primary-600">
                                <DollarSign size={14} />
                                <span className="text-[10px] font-bold uppercase">Custo do período</span>
                            </div>
                            <p className="text-xl font-bold text-gray-900">
                                {rateHistory.status === 'loading'
                                    ? <span className="text-gray-400 text-sm">…</span>
                                    : rateHistory.status === 'error'
                                        ? <span className="text-gray-400 text-sm">O histórico do valor/hora não carregou</span>
                                        : custoPeriodo !== null ? formatCurrency(custoPeriodo) : <span className="text-gray-400 text-sm" data-valor-hora-aviso>{VALOR_HORA_NAO_CONFIGURADO}</span>}
                            </p>
                            {/* Bloco 34: registros do mês que ficaram sem valor/hora na data (contam R$ 0,00) */}
                            {rateHistory.status === 'ok' && custoPeriodo !== null && custo.semValor > 0 && (
                                <p className="text-[11px] text-amber-700 mt-0.5" data-valor-hora-aviso>{avisoSemValorNaData(custo.semValor)}</p>
                            )}
                            {/* com período cadastrado: o valor de hoje, e o aviso de que o mês usa o valor de cada dia */}
                            {rateHistory.status === 'ok' && temPeriodo && (
                                <p className="text-[11px] text-gray-400 mt-0.5">
                                    Valor/hora hoje: {valorHoje !== null ? formatCurrency(valorHoje) : 'não configurado'} · o custo do mês usa o valor de cada dia
                                </p>
                            )}
                        </div>
                        )}
                    </div>

                    {/* Item 287: onde foi o tempo do mês — projetos, Escritório e avulsas (custo por tipo com a análise de horas) */}
                    <HoursByTypeSection
                        personId={member.id}
                        month={selectedMonth}
                        valorHora={valorHora}
                        periodos={rateHistory.status === 'ok' ? rateHistory.periodos : rateHistory.status === 'error' ? null : undefined}
                        showCost={analysisEnabled}
                    />

                    {/* ABAS */}
                    <div className="border-b border-gray-200 mb-5">
                        <nav className="-mb-px flex gap-5">
                            <button
                                onClick={() => setActiveTab('tasks')}
                                className={`py-3 px-1 border-b-2 font-medium text-sm transition-colors ${activeTab === 'tasks' ? 'border-primary-500 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                            >
                                Atividades ({logs.length})
                            </button>
                            {analysisEnabled ? (
                            <button
                                onClick={() => setActiveTab('summary')}
                                className={`py-3 px-1 border-b-2 font-medium text-sm transition-colors ${activeTab === 'summary' ? 'border-primary-500 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                            >
                                <span className="flex items-center gap-1.5"><BarChart2 size={14} /> Resumo</span>
                            </button>
                            ) : (
                                <UpgradeNotice feature="time_cost_analysis" variant="chip" label="Resumo" className="border-b-2 border-transparent" />
                            )}
                            <button
                                onClick={() => setActiveTab('shifts')}
                                className={`py-3 px-1 border-b-2 font-medium text-sm transition-colors ${activeTab === 'shifts' ? 'border-primary-500 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                            >
                                {'Hist' + c(243) + 'rico de Ponto'} ({shifts.length})
                            </button>
                        </nav>
                    </div>

                    {loading ? (
                        <div className="py-12 text-center text-gray-400">Carregando dados...</div>
                    ) : (
                        <>
                            {/* ABA: ATIVIDADES */}
                            {activeTab === 'tasks' && (
                                groupedLogs.length > 0 ? (
                                    <div className="space-y-4" style={typeColorVars}>
                                        {groupedLogs.map((group) => {
                                            const isExpanded = expandedProjects.includes(group.key);
                                            const GroupIcon = group.type === 'project' ? FolderOpen : group.type === 'office' ? Building2 : ClipboardList;
                                            return (
                                                <div key={group.key} className="border border-gray-200 rounded-xl overflow-hidden shadow-sm">
                                                    <button onClick={() => toggleProject(group.key)} className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 transition-colors">
                                                        <div className="flex items-center gap-3 min-w-0">
                                                            <div className="relative p-2 bg-white rounded-lg border border-gray-200 text-gray-500 shrink-0">
                                                                <GroupIcon size={16} />
                                                                <span className={`absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full border border-white ${HOURS_TYPE_COLORS[group.type]}`} />
                                                            </div>
                                                            <div className="text-left min-w-0">
                                                                <h3 className="font-bold text-gray-800 text-sm truncate flex items-center gap-1.5"><SectorDot color={group.color} /><span className="truncate">{group.name}</span></h3>
                                                                <p className="text-xs text-gray-500">{group.logs.length} atividades</p>
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-3">
                                                            <span className="text-sm font-bold text-gray-700 bg-white px-3 py-1 rounded-md border border-gray-200">{formatDuration(group.totalMin)}</span>
                                                            {isExpanded ? <ChevronDown size={16} className="text-gray-400" /> : <ChevronRight size={16} className="text-gray-400" />}
                                                        </div>
                                                    </button>
                                                    {isExpanded && (
                                                        <div className="border-t border-gray-200 divide-y divide-gray-100">
                                                            {group.logs.map(log => (
                                                                <div key={log.id} className="p-4 flex items-start gap-4 hover:bg-gray-50 transition-colors">
                                                                    <div className="w-10 text-center flex-shrink-0 pt-0.5">
                                                                        <p className="text-[9px] font-bold text-gray-400 uppercase">{format(parseISO(log.start_time), 'MMM', { locale: ptBR })}</p>
                                                                        <p className="text-base font-bold text-gray-800 leading-none">{format(parseISO(log.start_time), 'dd')}</p>
                                                                    </div>
                                                                    <div className="flex-1 min-w-0">
                                                                        <div className="flex justify-between items-start gap-2">
                                                                            <h4 className="text-sm font-medium text-gray-900">{log.task?.content || (isKeptSectorLog(log as unknown as TypedLog) ? keptTaskTitle(log.tarefa_nome) : 'Tarefa sem nome')}</h4>
                                                                            <span className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded ${log.end_time ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700 animate-pulse'}`}>
                                                                                {log.end_time ? formatDuration(log.duration_minutes) : 'RODANDO'}
                                                                            </span>
                                                                        </div>
                                                                        <div className="flex items-center gap-2 mt-0.5">
                                                                            {/* Item 310 (Parte 1): o manual não tem horário — o dia fica à esquerda e a duração à direita */}
                                                                            {!log.is_manual && (
                                                                                <p className="text-xs text-gray-400">
                                                                                    {format(parseISO(log.start_time), 'HH:mm')} – {log.end_time ? format(parseISO(log.end_time), 'HH:mm') : '...'}
                                                                                </p>
                                                                            )}
                                                                            {log.is_manual && <span className="text-[9px] bg-yellow-50 text-yellow-600 px-1 rounded border border-yellow-100">Manual</span>}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="text-center py-10 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                                        <AlertCircle size={28} className="mx-auto text-gray-300 mb-2" />
                                        <p className="text-gray-500 text-sm">{'Nenhuma atividade registrada neste per' + c(237) + 'odo.'}</p>
                                    </div>
                                )
                            )}

                            {/* ABA: RESUMO — Item 274.19: todas as semanas do mês, com datas; ponto e tarefas lado a lado */}
                            {activeTab === 'summary' && analysisEnabled && (
                                <div>
                                    <p className="text-xs text-gray-400 mb-4 uppercase font-bold tracking-wider">{'Horas por semana — ' + monthLabel}</p>
                                    {weeks.every(w => w.shiftMin === 0 && w.taskMin === 0) ? (
                                        <div className="text-center py-10 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                                            <BarChart2 size={28} className="mx-auto text-gray-300 mb-2" />
                                            <p className="text-gray-500 text-sm">Sem horas de ponto nem de tarefas neste mês.</p>
                                        </div>
                                    ) : (
                                        <div className="bg-white border border-gray-100 rounded-xl p-4 shadow-sm">
                                            <ResponsiveContainer width="100%" height={220}>
                                                <BarChart data={weekChart} margin={{ top: 5, right: 10, left: -10, bottom: 5 }}>
                                                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                                                    <XAxis dataKey="semana" tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
                                                    <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} unit="h" />
                                                    <Tooltip
                                                        formatter={(value, name) => [`${value}h`, String(name) === 'ponto' ? 'Horas de ponto' : 'Horas em tarefas']}
                                                        content={<ChartTooltip />}
                                                        cursor={{ fill: 'rgba(0,0,0,0.04)' }}
                                                    />
                                                    <Legend formatter={(value) => (String(value) === 'ponto' ? 'Horas de ponto' : 'Horas em tarefas')} wrapperStyle={{ fontSize: 12 }} />
                                                    <Bar dataKey="ponto" fill="#9ca3af" radius={[4, 4, 0, 0]} maxBarSize={28} />
                                                    <Bar dataKey="tarefas" fill={primaryColor} radius={[4, 4, 0, 0]} maxBarSize={28} />
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </div>
                                    )}

                                    <div className="mt-4 space-y-2">
                                        <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 px-4 text-[10px] font-bold uppercase text-gray-400">
                                            <span>Semana</span>
                                            <span className="w-16 text-right">Ponto</span>
                                            <span className="w-16 text-right">Tarefas</span>
                                        </div>
                                        {weeks.map(w => (
                                            <div
                                                key={w.key}
                                                className={`grid grid-cols-[1fr_auto_auto] gap-x-4 items-center px-4 py-2.5 rounded-lg border ${w.isCurrent ? 'bg-primary-50 border-primary-200' : 'bg-gray-50 border-gray-100'}`}
                                            >
                                                <span className="text-xs font-semibold text-gray-600 min-w-0">
                                                    {w.label}
                                                    {w.isCurrent && <span className="ml-2 text-[10px] font-bold uppercase text-primary-600">esta semana</span>}
                                                </span>
                                                <span className="w-16 text-right text-sm font-bold text-gray-800">{formatDuration(w.shiftMin)}</span>
                                                <span className="w-16 text-right text-sm font-bold text-gray-800">{formatDuration(w.taskMin)}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* ABA: PONTO */}
                            {activeTab === 'shifts' && selfPodeCorrigirPonto && (
                                <p className="mb-2 text-xs text-gray-500" data-ponto-proprio-aviso>Você pode corrigir o seu ponto em qualquer dia, inclusive hoje. As correções ficam registradas.</p>
                            )}
                            {activeTab === 'shifts' && (
                                <WorkShiftHistory
                                    shifts={shifts}
                                    authorNames={authorNames}
                                    canManage={canManageShifts}
                                    busy={shiftBusy}
                                    error={shiftListError}
                                    expandedDays={expandedDays}
                                    onToggleDay={toggleDay}
                                    onAdd={() => openShiftForm({ mode: 'add' })}
                                    onEdit={(shift) => openShiftForm({ mode: 'edit', shift })}
                                    onDelete={handleDeleteShift}
                                    onInsertBreak={openBreakModal}
                                />
                            )}
                        </>
                    )}
                </div>
            </div>

            {shiftForm && (
                <WorkShiftFormModal
                    mode={shiftForm.mode}
                    memberName={member.full_name || member.email}
                    initial={shiftToFormValues(shiftForm.mode === 'edit' ? shiftForm.shift : null)}
                    busy={shiftBusy}
                    error={shiftFormError}
                    onSave={handleSaveShift}
                    onClose={() => setShiftForm(null)}
                />
            )}

            {breakShift && (
                <WorkShiftBreakModal
                    memberName={member.full_name || member.email}
                    shift={breakShift}
                    busy={shiftBusy}
                    error={shiftFormError}
                    onSave={handleInsertBreak}
                    onClose={() => setBreakShift(null)}
                />
            )}
        </div>,
        document.body
    );
};

export default MemberPerformanceView;