import React, { useState, useEffect, useMemo } from 'react';
import { taskOverviewService } from '../../services/taskOverviewService.ts';
import { marginService } from '../../services/marginService';
import { Protect } from '../auth/Protect';
import {
  Clock,
  TrendingUp,
  DollarSign,
  AlertCircle,
  HelpCircle,
  User,
  CheckCircle,
  BarChart3,
  History,
  Calendar,
  ChevronRight,
  ChevronDown,
  TrendingDown,
  Edit2
} from 'lucide-react';
import { useRoleLabels } from '../../contexts/RoleLabelsContext.tsx';
import { useSocios } from '../../contexts/SociosContext.tsx';
import { memberRoleLabel } from '../../utils/roleLabels.ts';
import { HourlyRate, hourlyRateService } from '../../services/hourlyRateService.ts';
import { avisoSemValorNaData, diaDoRegistro, valorHoraNaData } from '../../utils/valorHoraPeriodo.ts';
import { valorHoraNaoConfigurado } from '../../utils/valorHora.ts';

interface ProjectTimeDashboardProps {
  projectId: string;
  projectBudget?: number | null;
  projectExpectedMargin?: number | null;
  onMarginUpdated?: (newValue: number | null) => void;
}

// Etiqueta do ciclo de revisão: 0 (ou ausente) = Original, >=1 = Revisão 0X
const revisionLabel = (n: number | null | undefined) =>
  !n ? 'Original' : `Revisão ${String(n).padStart(2, '0')}`;

const NO_STAGE_ID = '__no_stage__';

const formatBRL = (val: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);

const joinNames = (names: string[]) =>
  names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;

// Item 229 — custo em R$; vermelho + tooltip quando alguma hora (ou o responsável, no
// estimado) é de pessoa sem valor/hora (null ou 0 conta como zero, mesma regra do card).
const CostText: React.FC<{ value: number; missing: string[]; estimated?: boolean; className?: string }> = ({ value, missing, estimated = false, className = '' }) => {
  const incomplete = missing.length > 0;
  const tip = !incomplete
    ? undefined
    : estimated
      ? `Custo estimado incompleto: ${joinNames(missing)} sem valor/hora cadastrado`
      : `Custo incompleto: horas de ${joinNames(missing)} sem valor/hora cadastrado`;
  return (
    <span className={`${incomplete ? 'text-red-500 font-semibold cursor-help' : ''} ${className}`} title={tip}>
      {formatBRL(value)}
    </span>
  );
};


export const ProjectTimeDashboard: React.FC<ProjectTimeDashboardProps> = ({
  projectId,
  projectBudget,
  projectExpectedMargin,
  onMarginUpdated
}) => {
  // Item 295.4a: embaixo do nome, o nome do papel em vigor no escritório (antes saía o valor gravado: "member", "admin")
  const { label: roleLabelOf } = useRoleLabels();
  const { isSocio } = useSocios(); // Item 4: o Administrador com a chave aparece como Sócio
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tasks, setTasks] = useState<any[]>([]);
  const [columns, setColumns] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [profiles, setProfiles] = useState<any[]>([]);
  // Valor/hora por período (Bloco 34): os períodos de cada pessoa do escritório — cada registro de horas custa pelo
  // valor/hora de quem lançou NA DATA do registro (utils/valorHoraPeriodo.ts); sem a tabela no banco ou sem período,
  // profiles.valor_hora (o de hoje), como antes. O Custo Estimado continua com o valor de hoje (é previsão).
  const [rates, setRates] = useState<Record<string, HourlyRate[]>>({});

  // Item 227 — dropdowns. Etapas: null = ainda não mexeu (usa o padrão: só as
  // que estouraram a estimativa abertas). Demais grupos começam fechados.
  const [openStages, setOpenStages] = useState<Set<string> | null>(null);
  const [openTasks, setOpenTasks] = useState<Set<string>>(new Set());
  const [openLogStages, setOpenLogStages] = useState<Set<string>>(new Set());
  const [openLogTasks, setOpenLogTasks] = useState<Set<string>>(new Set());

  const toggleInSet = (
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string
  ) => {
    setter(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  // Meta de Margem Esperada (Item 19)
  const [expectedMargin, setExpectedMargin] = useState<number | null>(projectExpectedMargin ?? null);
  const [isEditingMargin, setIsEditingMargin] = useState(false);
  const [marginInput, setMarginInput] = useState('');
  const [savingMargin, setSavingMargin] = useState(false);

  useEffect(() => {
    setExpectedMargin(projectExpectedMargin ?? null);
  }, [projectExpectedMargin]);

  const handleStartEditMargin = () => {
    setMarginInput(expectedMargin != null ? String(expectedMargin) : '');
    setIsEditingMargin(true);
  };

  const handleSaveMargin = async () => {
    const trimmed = marginInput.trim();
    const value = trimmed === '' ? null : parseFloat(trimmed.replace(',', '.'));
    if (trimmed !== '' && isNaN(value as number)) return;

    setSavingMargin(true);
    try {
      const result = await marginService.updateProjectExpectedMargin(projectId, value);
      if (result.success) {
        setExpectedMargin(value);
        onMarginUpdated?.(value);
        setIsEditingMargin(false);
      }
    } finally {
      setSavingMargin(false);
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        setError(null);

        // Tarefas do projeto (com colaboradores), fases, perfis do escritório (inclusive arquivados) e todas as horas lançadas
        const res = await taskOverviewService.getProjectTimeData(projectId);
        if (!res.success || !res.data) throw new Error(res.error || 'Erro ao carregar dados de controle de horas.');
        setTasks(res.data.tasks);
        setColumns(res.data.columns);
        setProfiles(res.data.profiles);
        setLogs(res.data.logs);
        // Bloco 34: o histórico do valor/hora das pessoas (uma leitura; sem a tabela, ninguém tem período)
        const ratesRes = await hourlyRateService.listForProfiles(res.data.profiles.map((p: any) => p.id));
        if (!ratesRes.success) throw new Error(ratesRes.error || 'Erro ao ler o histórico do valor/hora.');
        setRates(ratesRes.data.byProfile);
      } catch (err: any) {
        console.error('Erro ao carregar dados do timesheet:', err);
        setError(err.message || 'Erro ao carregar dados de controle de horas.');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [projectId]);

  // Formatação de horas: ex: 2.5h -> "2h 30m"
  const formatHours = (hours: number) => {
    const totalMinutes = Math.round(hours * 60);
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    if (h === 0) return `${m}m`;
    return `${h}h ${m > 0 ? `${m}m` : ''}`;
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
  };

  // 1. Estatísticas Gerais (KPIs)
  const stats = useMemo(() => {
    const totalMinutes = logs.reduce((acc, log) => acc + (log.duration_minutes || 0), 0);
    const workedHours = totalMinutes / 60;
    const estimatedHours = tasks.reduce((acc, task) => acc + (task.estimated_hours || 0), 0);
    const variance = workedHours - estimatedHours;

    const profileMap = new Map(profiles.map(p => [p.id, p]));

    // Bloco 34: Custo Operacional registro a registro, cada um pelo valor/hora de quem lançou na data do registro;
    // registro sem valor/hora na data conta R$ 0,00 e é contado no aviso (antes: o valor de hoje para todos)
    let operationalCost = 0;
    let missingLogsCount = 0;
    logs.forEach(log => {
      const minutes = log.duration_minutes || 0;
      if (minutes <= 0) return;
      const rate = valorHoraNaData(rates[log.user_id], (profileMap.get(log.user_id) as any)?.valor_hora, diaDoRegistro(log.start_time));
      if (rate === null) { missingLogsCount += 1; return; }
      operationalCost += (minutes / 60) * rate;
    });

    const budget = projectBudget ?? 0;
    const isBudgetValid = budget > 0;
    const profit = budget - operationalCost;
    const margin = isBudgetValid ? (profit / budget) * 100 : 0;

    return {
      workedHours,
      estimatedHours,
      variance,
      operationalCost,
      missingLogsCount,
      profit,
      margin,
      isBudgetValid,
      totalLogsCount: logs.length
    };
  }, [logs, tasks, profiles, rates, projectBudget]);

  // Item 187 — Custo Operacional Estimado: horas estimadas × valor_hora do
  // responsável, para tarefas com os dois definidos — inclui tarefas em
  // Standby (não filtra por status), diferente do Custo Operacional real
  // (baseado em task_time_logs, que só existe depois de horas trabalhadas de
  // verdade). Sem espelhamento pra colaboradores, consistente com a remoção
  // do collaboratorMirrorCost (Item 186) — só o responsável principal conta.
  const { estimatedOperationalCost, estimatedMissingRateCount } = useMemo(() => {
    const profileMap = new Map(profiles.map(p => [p.id, p]));
    const missing = new Set<string>();
    const total = tasks.reduce((acc, task) => {
      if (!task.estimated_hours || !task.assignee_id) return acc;
      const profile = profileMap.get(task.assignee_id);
      const hourlyRate = (profile as any)?.valor_hora ?? 0;
      if (!hourlyRate) missing.add(task.assignee_id);
      return acc + (task.estimated_hours * hourlyRate);
    }, 0);
    return { estimatedOperationalCost: total, estimatedMissingRateCount: missing.size };
  }, [tasks, profiles]);

  // 2. Detalhamento por Colaborador
  const memberStats = useMemo(() => {
    const map = new Map<string, {
      id: string;
      name: string;
      email: string;
      role: string;
      avatarUrl: string | null;
      workedMinutes: number;
      operationalCost: number;
      workCapacity: number;
      valorHora: number | null;
      /** Bloco 34: registros da pessoa sem valor/hora na data (contam R$ 0,00) */
      semValor: number;
    }>();

    // Inicializa com perfis do escritório
    profiles.forEach(p => {
      map.set(p.id, {
        id: p.id,
        name: p.full_name || p.email.split('@')[0],
        email: p.email,
        role: p.role || '',
        avatarUrl: p.avatar_url,
        workedMinutes: 0,
        operationalCost: 0,
        workCapacity: p.work_capacity ?? 40,
        valorHora: (p as any).valor_hora ?? null,
        semValor: 0
      });
    });

    // Acumula os logs de tempo — Bloco 34: cada registro pelo valor/hora da pessoa na data dele
    logs.forEach(log => {
      let m = map.get(log.user_id);
      if (!m) {
        m = {
          id: log.user_id,
          name: 'Usuário Removido',
          email: '',
          role: '',
          avatarUrl: null,
          workedMinutes: 0,
          operationalCost: 0,
          workCapacity: 40,
          valorHora: null,
          semValor: 0
        };
        map.set(log.user_id, m);
      }

      const minutes = log.duration_minutes || 0;
      m.workedMinutes += minutes;
      if (minutes <= 0) return;

      const hourlyRate = valorHoraNaData(rates[log.user_id], m.valorHora, diaDoRegistro(log.start_time));
      if (hourlyRate === null) { m.semValor += 1; return; }
      m.operationalCost += (minutes / 60) * hourlyRate;
    });

    // Filtra membros da equipe vinculados que tenham trabalhado ou que estejam atribuídos a tarefas deste projeto
    const assignedUserIds = new Set(tasks.map(t => t.assignee_id).filter(Boolean));

    return Array.from(map.values())
      .filter(m => m.workedMinutes > 0 || assignedUserIds.has(m.id))
      .sort((a, b) => b.workedMinutes - a.workedMinutes);
  }, [logs, profiles, tasks, rates]);

  // Total de minutos trabalhados no projeto para cálculo de porcentagem de contribuição
  const totalWorkedMinutes = useMemo(() => {
    return logs.reduce((acc, log) => acc + (log.duration_minutes || 0), 0);
  }, [logs]);

  // 3. Detalhamento por Tarefa
  const taskStats = useMemo(() => {
    const profileMap = new Map(profiles.map(p => [p.id, p]));
    const columnMap = new Map(columns.map(c => [c.id, c.order_index ?? 0]));
    // Valor/hora de HOJE de uma pessoa (null ou 0 = zero) — só para o Custo Estimado (Bloco 34: é previsão, fica com o de hoje)
    const rateOf = (userId: string) => Number((profileMap.get(userId) as any)?.valor_hora) || 0;
    // Bloco 34: o valor/hora de quem lançou NA DATA do registro (null = sem valor/hora nesse dia)
    const rateAt = (userId: string, startTime: string) => valorHoraNaData(rates[userId], (profileMap.get(userId) as any)?.valor_hora, diaDoRegistro(startTime));
    // nome para o tooltip de custo incompleto
    const nameOf = (userId: string) => {
      const pr: any = profileMap.get(userId);
      return pr ? (pr.full_name || pr.email.split('@')[0]) : 'Usuário removido';
    };

    return tasks.map(task => {
      const taskLogs = logs.filter(log => log.task_id === task.id);
      const workedMinutes = taskLogs.reduce((acc, log) => acc + (log.duration_minutes || 0), 0);
      const workedHours = workedMinutes / 60;
      const estimatedHours = task.estimated_hours || 0;
      const variance = workedHours - estimatedHours;

      const assignee = task.assignee || profileMap.get(task.assignee_id);
      const columnOrderIndex = columnMap.get(task.column_id) ?? 0;
      const stageId = columnMap.has(task.column_id) ? task.column_id : NO_STAGE_ID;

      // Detalhamento por ciclo: revision_number 0 (ou ausente) = Original, >=1 = Revisão 0X
      // Item 229 — custo real = cada log × valor_hora de QUEM LANÇOU (user_id); Bloco 34: o valor/hora NA DATA do log
      const cycleAgg = new Map<number, { minutes: number; cost: number; missing: Set<string> }>();
      const taskMissing = new Set<string>();
      let cost = 0;
      taskLogs.forEach(log => {
        const cycle = log.revision_number ?? 0;
        const minutes = log.duration_minutes || 0;
        const rate = rateAt(log.user_id, log.start_time);
        const logCost = rate === null ? 0 : (minutes / 60) * rate;
        const agg = cycleAgg.get(cycle) || { minutes: 0, cost: 0, missing: new Set<string>() };
        agg.minutes += minutes;
        agg.cost += logCost;
        if (minutes > 0 && rate === null) {
          agg.missing.add(nameOf(log.user_id));
          taskMissing.add(nameOf(log.user_id));
        }
        cycleAgg.set(cycle, agg);
        cost += logCost;
      });
      const cycles = Array.from(cycleAgg.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([revisionNumber, agg]) => ({
          revisionNumber,
          label: revisionNumber === 0 ? 'Original' : `Revisão ${String(revisionNumber).padStart(2, '0')}`,
          hours: agg.minutes / 60,
          cost: agg.cost,
          missing: Array.from(agg.missing)
        }));

      // Custo estimado (Item 187): horas estimadas × valor/hora do responsável; sem responsável não entra
      let estimatedCost = 0;
      const estimatedMissing: string[] = [];
      if (estimatedHours > 0 && task.assignee_id) {
        const rate = rateOf(task.assignee_id);
        estimatedCost = estimatedHours * rate;
        if (!rate) estimatedMissing.push(nameOf(task.assignee_id));
      }

      return {
        id: task.id,
        content: task.content,
        status: task.status || task.task_status || 'todo',
        assigneeName: assignee ? (assignee.full_name || assignee.email.split('@')[0]) : 'Não atribuído',
        estimatedHours,
        workedHours,
        variance,
        cost,
        missing: Array.from(taskMissing),
        estimatedCost,
        estimatedMissing,
        orderIndex: task.order_index,
        columnOrderIndex,
        stageId,
        cycles
      };
    }).sort((a, b) => {
      if (a.columnOrderIndex !== b.columnOrderIndex) {
        return a.columnOrderIndex - b.columnOrderIndex;
      }
      return (a.orderIndex ?? 0) - (b.orderIndex ?? 0);
    });
  }, [tasks, logs, profiles, columns, rates]);

  // 4. Tarefas agrupadas por etapa (ordem do projeto; "Sem etapa" por último) — Item 227
  const stageStats = useMemo(() => {
    const titleMap = new Map(columns.map(c => [c.id, c.title || 'Etapa sem nome']));
    const groups = new Map<string, { id: string; title: string; orderIndex: number; tasks: typeof taskStats; workedHours: number; estimatedHours: number; cost: number; missing: Set<string>; estimatedCost: number; estimatedMissing: Set<string> }>();

    taskStats.forEach(task => {
      let g = groups.get(task.stageId);
      if (!g) {
        g = {
          id: task.stageId,
          title: task.stageId === NO_STAGE_ID ? 'Sem etapa' : (titleMap.get(task.stageId) as string),
          orderIndex: task.stageId === NO_STAGE_ID ? Number.MAX_SAFE_INTEGER : task.columnOrderIndex,
          tasks: [],
          workedHours: 0,
          estimatedHours: 0,
          cost: 0,
          missing: new Set<string>(),
          estimatedCost: 0,
          estimatedMissing: new Set<string>()
        };
        groups.set(task.stageId, g);
      }
      g.tasks.push(task);
      g.workedHours += task.workedHours;
      g.estimatedHours += task.estimatedHours;
      g.cost += task.cost;
      g.estimatedCost += task.estimatedCost;
      task.missing.forEach(n => g!.missing.add(n));
      task.estimatedMissing.forEach(n => g!.estimatedMissing.add(n));
    });

    return Array.from(groups.values())
      .map(g => ({ ...g, missing: Array.from(g.missing), estimatedMissing: Array.from(g.estimatedMissing) }))
      .sort((a, b) => a.orderIndex - b.orderIndex);
  }, [taskStats, columns]);

  // Etapas abertas: padrão = as que estouraram a estimativa
  const effectiveOpenStages = useMemo(() => {
    if (openStages) return openStages;
    return new Set(
      stageStats.filter(g => g.estimatedHours > 0 && g.workedHours > g.estimatedHours).map(g => g.id)
    );
  }, [openStages, stageStats]);

  const toggleStage = (id: string) => {
    setOpenStages(() => {
      const next = new Set(effectiveOpenStages);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  // 5. Histórico de lançamentos: etapa → tarefa → lançamentos (mais recente primeiro) — Item 227
  const historyGroups = useMemo(() => {
    const profileMap = new Map(profiles.map(p => [p.id, p]));
    const profileNameOf = (id: string) => {
      const pr = profileMap.get(id);
      return pr ? (pr.full_name || pr.email.split('@')[0]) : 'Usuário removido';
    };
    const logsByTask = new Map<string, any[]>();
    logs.forEach(log => {
      const list = logsByTask.get(log.task_id) || [];
      list.push(log);
      logsByTask.set(log.task_id, list);
    });

    return stageStats
      .map(stage => {
        const taskGroups = stage.tasks
          .filter(t => logsByTask.has(t.id))
          .map(t => {
            const entries = (logsByTask.get(t.id) || [])
              .slice()
              .sort((a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime())
              .map(log => {
                const profile = profileMap.get(log.user_id);
                return {
                  id: log.id,
                  userName: profile ? (profile.full_name || profile.email.split('@')[0]) : 'Desconhecido',
                  durationMinutes: log.duration_minutes || 0,
                  startTime: log.start_time,
                  description: log.description,
                  isManual: log.is_manual,
                  revisionNumber: log.revision_number ?? 0,
                  // Item 228 — só aparece quando quem lançou é outra pessoa / quando houve edição
                  createdByName: log.created_by && log.created_by !== log.user_id
                    ? (profileNameOf(log.created_by)) : null,
                  updatedByName: log.updated_by ? profileNameOf(log.updated_by) : null
                };
              });
            return {
              id: t.id,
              content: t.content,
              totalMinutes: entries.reduce((acc, e) => acc + e.durationMinutes, 0),
              entries
            };
          });
        return {
          id: stage.id,
          title: stage.title,
          totalMinutes: taskGroups.reduce((acc, t) => acc + t.totalMinutes, 0),
          entriesCount: taskGroups.reduce((acc, t) => acc + t.entries.length, 0),
          tasks: taskGroups
        };
      })
      .filter(g => g.tasks.length > 0);
  }, [logs, profiles, stageStats]);

  // Cores de status de tarefas
  const getStatusStyle = (status: string) => {
    switch (status) {
      case 'done':
      case 'completed':
        return { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', label: 'Concluído' };
      case 'doing':
      case 'in_progress':
        return { bg: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-200', label: 'Em Andamento' };
      case 'stuck':
        return { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200', label: 'Impedido' };
      case 'review':
        return { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', label: 'Em Revisão' }; // Item 271 rev: cor de status (Revisão = azul), não do tema
      default:
        return { bg: 'bg-gray-50', text: 'text-gray-600', border: 'border-gray-200', label: 'Pendente' };
    }
  };

  if (loading) {
    return (
      <div className="p-8 space-y-6 w-full max-w-6xl mx-auto animate-pulse">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-32 bg-gray-100 rounded-xl border border-gray-200"></div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-96 bg-gray-100 rounded-xl border border-gray-200"></div>
          <div className="h-96 bg-gray-100 rounded-xl border border-gray-200"></div>
        </div>
        <div className="h-64 bg-gray-100 rounded-xl border border-gray-200"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 text-center max-w-xl mx-auto">
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex flex-col items-center gap-3">
          <AlertCircle className="text-red-600" size={40} />
          <p className="text-sm font-semibold text-red-800">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-8 w-full max-w-6xl mx-auto text-gray-800 animate-in fade-in duration-200">

      {/* SEÇÃO 1: CARDS DE MÉTRICAS (KPIs) — compactos (Item 188 do changelog),
          estado revertido pro logo-após-correção-do-sticky. Ajuste fino e
          Opção 3 (linha única) descontinuados a pedido do Pedro, sem
          necessidade de retomar por agora. Rola junto com o resto da página,
          normal — sem sticky. */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">

          {/* Card 1: Horas Trabalhadas */}
          <div className="bg-white border border-gray-100 rounded-lg px-2.5 py-2 flex flex-col justify-center">
            <div className="flex items-center gap-1 mb-0.5">
              <Clock size={11} className="text-primary-600 shrink-0" />
              <span className="text-[9px] font-bold uppercase tracking-wide text-gray-400 truncate">Tempo Trabalhado</span>
            </div>
            <h4 className="text-base font-extrabold text-gray-900 leading-none">
              {formatHours(stats.workedHours)}
            </h4>
            <p className="text-[9px] text-gray-400 mt-0.5 truncate">{stats.totalLogsCount} registros</p>
          </div>

          {/* Card 2: Desvio e Estimativa */}
          <div className={`bg-white border rounded-lg px-2.5 py-2 flex flex-col justify-center ${
            stats.variance <= 0 ? 'border-emerald-100' : 'border-amber-100'
          }`}>
            <div className="flex items-center gap-1 mb-0.5">
              {stats.variance <= 0 ? <CheckCircle size={11} className="text-emerald-600 shrink-0" /> : <AlertCircle size={11} className="text-amber-600 shrink-0" />}
              <span className="text-[9px] font-bold uppercase tracking-wide text-gray-400 truncate">Estimativa Total</span>
            </div>
            <h4 className="text-base font-extrabold text-gray-900 leading-none">
              {stats.estimatedHours > 0 ? `${stats.estimatedHours}h` : 'N/D'}
            </h4>
            {stats.estimatedHours > 0 ? (
              <p className={`text-[9px] font-semibold mt-0.5 truncate ${stats.variance <= 0 ? 'text-emerald-600' : 'text-amber-600'}`}>
                {stats.variance <= 0
                  ? `-${formatHours(Math.abs(stats.variance))} abaixo`
                  : `+${formatHours(stats.variance)} acima`}
              </p>
            ) : (
              <p className="text-[9px] text-gray-400 mt-0.5">Sem estimativa</p>
            )}
          </div>

          {/* Card 3: Custo Operacional */}
          <div className="bg-white border border-gray-100 rounded-lg px-2.5 py-2 flex flex-col justify-center">
            <div className="flex items-center gap-1 mb-0.5">
              <DollarSign size={11} className="text-emerald-600 shrink-0" />
              <span className="text-[9px] font-bold uppercase tracking-wide text-gray-400 truncate">Custo Operacional</span>
              <div className="relative group flex items-center shrink-0">
                <HelpCircle size={10} className="text-gray-300 cursor-help hover:text-gray-500 transition-colors" />
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-56 bg-gray-900 text-white text-[10px] rounded-lg p-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-opacity duration-200 shadow-xl z-50 text-center font-normal leading-normal">
                  Horas lançadas no projeto × o valor/hora de cada pessoa na data de cada registro (o histórico fica em Equipe → engrenagem da pessoa). Registro sem valor/hora na data conta como R$ 0,00.
                  <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-900"></div>
                </div>
              </div>
            </div>
            <h4 className="text-base font-extrabold text-gray-900 leading-none">
              {formatCurrency(stats.operationalCost)}
            </h4>
            <p className="text-[9px] text-gray-400 mt-0.5 truncate">Horas lançadas × valor/hora na data</p>
            {stats.missingLogsCount > 0 && (
              <p className="text-[9px] text-red-500 font-semibold mt-0.5" data-valor-hora-aviso>
                {avisoSemValorNaData(stats.missingLogsCount)}
              </p>
            )}
          </div>

          {/* Card 3b: Custo Operacional Estimado (Item 187) */}
          <div className="bg-white border border-primary-100 rounded-lg px-2.5 py-2 flex flex-col justify-center">
            <div className="flex items-center gap-1 mb-0.5">
              <DollarSign size={11} className="text-primary-600 shrink-0" />
              <span className="text-[9px] font-bold uppercase tracking-wide text-gray-400 truncate">Custo Estimado</span>
              <div className="relative group flex items-center shrink-0">
                <HelpCircle size={10} className="text-gray-300 cursor-help hover:text-gray-500 transition-colors" />
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-56 bg-gray-900 text-white text-[10px] rounded-lg p-2 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-opacity duration-200 shadow-xl z-50 text-center font-normal leading-normal">
                  Horas estimadas × valor/hora do responsável (inclusive tarefas em Standby) — projeção, não substitui o Custo Operacional real.
                  <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-900"></div>
                </div>
              </div>
            </div>
            <h4 className="text-base font-extrabold text-gray-900 leading-none">
              {formatCurrency(estimatedOperationalCost)}
            </h4>
            <p className="text-[9px] text-gray-400 mt-0.5 truncate">Inclui Standby</p>
            {estimatedMissingRateCount > 0 && (
              <p className="text-[9px] text-red-500 font-semibold mt-0.5">
                {estimatedMissingRateCount} pessoa(s) sem valor/hora cadastrado
              </p>
            )}
          </div>

          {/* Card 4: Margem Operacional */}
          <div className="bg-white border border-gray-100 rounded-lg px-2.5 py-2 flex flex-col justify-center">
            <div className="flex items-center justify-between gap-1 mb-0.5">
              <div className="flex items-center gap-1 min-w-0">
                {!stats.isBudgetValid ? <TrendingUp size={11} className="text-gray-400 opacity-40 shrink-0" /> : stats.profit >= 0 ? <TrendingUp size={11} className="text-emerald-600 shrink-0" /> : <TrendingDown size={11} className="text-red-600 shrink-0" />}
                <span className="text-[9px] font-bold uppercase tracking-wide text-gray-400 truncate">Margem</span>
              </div>
              <Protect minRole="manager">
                <button
                  onClick={handleStartEditMargin}
                  className="text-gray-300 hover:text-primary-600 transition-colors shrink-0"
                  title="Editar meta de margem"
                >
                  <Edit2 size={10} />
                </button>
              </Protect>
            </div>

            {stats.isBudgetValid ? (
              <>
                <h4 className={`text-base font-extrabold leading-none ${stats.profit >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                  {stats.margin.toFixed(1)}%
                </h4>
                <p className="text-[9px] text-gray-400 mt-0.5 truncate">Saldo: {formatCurrency(stats.profit)}</p>
              </>
            ) : (
              <>
                <h4 className="text-sm font-bold text-gray-400 leading-none">Não Definido</h4>
                <p className="text-[9px] text-gray-400 mt-0.5 truncate">Sem orçamento</p>
              </>
            )}

            {isEditingMargin ? (
              <div className="flex items-center gap-1 mt-1">
                <input
                  type="number"
                  step="0.01"
                  autoFocus
                  value={marginInput}
                  onChange={(e) => setMarginInput(e.target.value)}
                  placeholder="Meta %"
                  className="w-14 px-1 py-0.5 border border-gray-300 rounded text-[10px] focus:outline-none focus:ring-1 focus:ring-primary-500"
                  disabled={savingMargin}
                />
                <button
                  onClick={handleSaveMargin}
                  disabled={savingMargin}
                  className="text-[9px] px-1.5 py-0.5 bg-primary-600 text-white rounded hover:bg-primary-700 disabled:opacity-50"
                >
                  OK
                </button>
                <button
                  onClick={() => setIsEditingMargin(false)}
                  disabled={savingMargin}
                  className="text-[9px] px-1 text-gray-500 hover:bg-gray-100 rounded"
                >
                  ✕
                </button>
              </div>
            ) : (
              <p className="text-[9px] text-gray-400 mt-0.5 truncate">
                Meta: {expectedMargin != null ? `${expectedMargin.toFixed(1)}%${stats.isBudgetValid ? (stats.margin >= expectedMargin ? ' ✓' : ' ✗') : ''}` : 'não definida'}
              </p>
            )}
          </div>

      </div>

      {/* SEÇÃO 2: TABELAS DE DETALHAMENTO (GRID DE DUAS COLUNAS) */}
      {/* Item 229 — em telas grandes: colaboradores ~40% / atividades ~60% (empilhados no mobile) */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

        {/* Coluna A: Desempenho do Colaborador */}
        <div className="lg:col-span-2 min-w-0 bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden flex flex-col">
          <div className="p-5 border-b border-gray-100 bg-gray-50/50 flex items-center gap-3">
            <div className="p-2 bg-primary-50 rounded-lg text-primary-600"><User size={18} /></div>
            <div>
              <h3 className="font-bold text-gray-800 text-sm">Desempenho por Colaborador</h3>
              <p className="text-xs text-gray-500">Horas acumuladas e participação no esforço da equipe</p>
            </div>
          </div>
          
          <div className="divide-y divide-gray-100 overflow-y-auto max-h-[420px] flex-1">
            {memberStats.length > 0 ? (
              memberStats.map(member => {
                const contributionPercent = totalWorkedMinutes > 0 
                  ? (member.workedMinutes / totalWorkedMinutes) * 100 
                  : 0;

                return (
                  <div key={member.id} className="p-4 hover:bg-gray-50/50 transition-colors space-y-3">
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-3">
                        {member.avatarUrl ? (
                          <img
                            src={member.avatarUrl}
                            alt={member.name}
                            className="w-10 h-10 rounded-full object-cover shadow-sm border border-gray-100"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-primary-500 to-primary-700 text-white flex items-center justify-center text-sm font-bold shadow-sm">
                            {member.name.substring(0, 1).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <h4 className="text-sm font-bold text-gray-800 leading-snug">{member.name}</h4>
                          {member.role && <p className="text-xs text-gray-500 font-medium">{member.role === 'admin' && isSocio(member.id) ? memberRoleLabel(member.role, true) : roleLabelOf(member.role)}</p>}
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="block text-sm font-extrabold text-gray-900">{formatHours(member.workedMinutes / 60)}</span>
                        {/* Bloco 34: vermelho quando algum registro ficou sem valor/hora na data (ou, sem horas, sem valor hoje) */}
                        {member.semValor === 0 && (member.workedMinutes > 0 || !valorHoraNaoConfigurado(member.valorHora)) ? (
                          <span className="text-xs text-gray-400 font-medium">{formatCurrency(member.operationalCost)}</span>
                        ) : (
                          <span
                            className="text-xs text-red-500 font-semibold cursor-help"
                            title={member.semValor > 0
                              ? `${avisoSemValorNaData(member.semValor)} de ${member.name} — contam R$ 0,00. Configure em Equipe (engrenagem da pessoa).`
                              : `Valor/hora de ${member.name} não configurado. Configure em Equipe.`}
                          >
                            {formatCurrency(member.operationalCost)}
                          </span>
                        )}
                      </div>
                    </div>
                    {/* Barra de Progresso de Participação */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] text-gray-400 font-bold uppercase tracking-wider">
                        <span>Esforço Relativo</span>
                        <span>{contributionPercent.toFixed(1)}%</span>
                      </div>
                      <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                        <div 
                          className="bg-primary-600 h-full rounded-full transition-all duration-500" 
                          style={{ width: `${contributionPercent}%` }}
                        ></div>
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-8 text-center text-gray-400">
                Não há membros vinculados ou horas lançadas.
              </div>
            )}
          </div>
        </div>

        {/* Coluna B: Controle por Tarefa */}
        <div className="lg:col-span-3 min-w-0 bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden flex flex-col">
          <div className="p-5 border-b border-gray-100 bg-gray-50/50 flex items-center gap-3">
            <div className="p-2 bg-primary-50 rounded-lg text-primary-600"><BarChart3 size={18} /></div>
            <div>
              <h3 className="font-bold text-gray-800 text-sm">Tempo e Custo por Atividade</h3>
              <p className="text-xs text-gray-500">Estimativas acordadas vs tempo e custo reais, por etapa</p>
            </div>
          </div>

          <div className="divide-y divide-gray-100 overflow-y-auto max-h-[420px] flex-1">
            {stageStats.length > 0 ? (
              stageStats.map(stage => {
                const isOpen = effectiveOpenStages.has(stage.id);
                const stageVariance = stage.workedHours - stage.estimatedHours;

                return (
                  <div key={stage.id}>
                    <button
                      type="button"
                      onClick={() => toggleStage(stage.id)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 bg-gray-50/60 hover:bg-gray-100/60 transition-colors text-left"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isOpen ? <ChevronDown size={14} className="text-gray-400 shrink-0" /> : <ChevronRight size={14} className="text-gray-400 shrink-0" />}
                        <span className="text-xs font-extrabold uppercase tracking-wide text-gray-700 truncate">{stage.title}</span>
                        <span className="text-[10px] text-gray-400 font-semibold shrink-0">{stage.tasks.length} tarefa(s)</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                          <span className="block text-xs font-extrabold text-gray-900">{formatHours(stage.workedHours)}</span>
                          <CostText value={stage.cost} missing={stage.missing} className="block text-[10px] font-semibold text-gray-600" />
                          <span className="block text-[10px] text-gray-400 font-medium">
                            Est: {stage.estimatedHours > 0 ? formatHours(stage.estimatedHours) : 'N/D'}
                            {stage.estimatedHours > 0 && <> · <CostText value={stage.estimatedCost} missing={stage.estimatedMissing} estimated /></>}
                          </span>
                        </div>
                        {stage.estimatedHours > 0 && (
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            stageVariance <= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                          }`}>
                            {stageVariance <= 0 ? 'OK' : `+${formatHours(stageVariance)}`}
                          </span>
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="divide-y divide-gray-100">
                        {stage.tasks.map(task => {
                          const status = getStatusStyle(task.status);
                          const isTaskOpen = openTasks.has(task.id);

                          return (
                            <div key={task.id} className="hover:bg-gray-50/50 transition-colors">
                              <button
                                type="button"
                                onClick={() => toggleInSet(setOpenTasks, task.id)}
                                className="w-full p-4 pl-8 flex justify-between items-center gap-4 text-left"
                              >
                                <div className="min-w-0 flex-1 flex items-start gap-2">
                                  {isTaskOpen ? <ChevronDown size={12} className="text-gray-400 shrink-0 mt-1" /> : <ChevronRight size={12} className="text-gray-400 shrink-0 mt-1" />}
                                  <div className="min-w-0">
                                    <h4 className="text-sm font-bold text-gray-800 truncate mb-1" title={task.content}>
                                      {task.content}
                                    </h4>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-[10px] text-gray-500 font-semibold flex items-center gap-1">
                                        <User size={12} className="text-gray-400" /> {task.assigneeName}
                                      </span>
                                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${status.bg} ${status.text} ${status.border}`}>
                                        {status.label}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <div className="text-right flex-shrink-0 flex items-center gap-3">
                                  <div>
                                    <span className="block text-sm font-extrabold text-gray-900">
                                      {formatHours(task.workedHours)}
                                    </span>
                                    <CostText value={task.cost} missing={task.missing} className="block text-[11px] font-semibold text-gray-600" />
                                    <span className="text-[10px] text-gray-400 font-medium block">
                                      Est: {task.estimatedHours > 0 ? `${task.estimatedHours}h` : 'N/D'}
                                      {task.estimatedHours > 0 && task.assigneeName !== 'Não atribuído' && <> · <CostText value={task.estimatedCost} missing={task.estimatedMissing} estimated /></>}
                                    </span>
                                  </div>

                                  {task.estimatedHours > 0 && (
                                    <div className="w-16">
                                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                        task.variance <= 0
                                          ? 'bg-emerald-50 text-emerald-700'
                                          : 'bg-red-50 text-red-700'
                                      }`}>
                                        {task.variance <= 0 ? 'OK' : `+${task.variance.toFixed(1)}h`}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </button>

                              {/* Horas por ciclo (Original + Revisões) */}
                              {isTaskOpen && (
                                <div className="px-4 pb-3 pl-14 flex flex-wrap gap-1.5">
                                  {task.cycles.length > 0 ? task.cycles.map(cycle => (
                                    <span
                                      key={cycle.revisionNumber}
                                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                                        cycle.revisionNumber === 0
                                          ? 'bg-gray-50 text-gray-600 border-gray-200'
                                          : 'bg-blue-50 text-blue-700 border-blue-200' /* Item 271 rev: selo de revisão = cor de status */
                                      }`}
                                    >
                                      {cycle.label}: {formatHours(cycle.hours)} · <CostText value={cycle.cost} missing={cycle.missing} />
                                    </span>
                                  )) : (
                                    <span className="text-[10px] text-gray-400 italic">Sem horas lançadas.</span>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="p-8 text-center text-gray-400">
                Nenhuma tarefa encontrada neste projeto.
              </div>
            )}
          </div>
        </div>

      </div>

      {/* SEÇÃO 3: HISTÓRICO DE LANÇAMENTOS RECENTES */}
      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-5 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary-50 rounded-lg text-primary-600"><History size={18} /></div>
            <div>
              <h3 className="font-bold text-gray-800 text-sm">Histórico de Lançamentos</h3>
              <p className="text-xs text-gray-500">Todos os registros de horas, por etapa e tarefa</p>
            </div>
          </div>
        </div>

        <div className="divide-y divide-gray-100">
          {historyGroups.length > 0 ? (
            historyGroups.map(stage => {
              const isStageOpen = openLogStages.has(stage.id);

              return (
                <div key={stage.id}>
                  <button
                    type="button"
                    onClick={() => toggleInSet(setOpenLogStages, stage.id)}
                    className="w-full px-5 py-3 flex items-center justify-between gap-3 bg-gray-50/60 hover:bg-gray-100/60 transition-colors text-left"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isStageOpen ? <ChevronDown size={14} className="text-gray-400 shrink-0" /> : <ChevronRight size={14} className="text-gray-400 shrink-0" />}
                      <span className="text-xs font-extrabold uppercase tracking-wide text-gray-700 truncate">{stage.title}</span>
                      <span className="text-[10px] text-gray-400 font-semibold shrink-0">{stage.entriesCount} lançamento(s)</span>
                    </div>
                    <span className="text-xs font-extrabold text-gray-900 shrink-0">{formatHours(stage.totalMinutes / 60)}</span>
                  </button>

                  {isStageOpen && (
                    <div className="divide-y divide-gray-100">
                      {stage.tasks.map(task => {
                        const isTaskOpen = openLogTasks.has(task.id);

                        return (
                          <div key={task.id}>
                            <button
                              type="button"
                              onClick={() => toggleInSet(setOpenLogTasks, task.id)}
                              className="w-full px-5 py-3 pl-9 flex items-center justify-between gap-3 hover:bg-gray-50/50 transition-colors text-left"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {isTaskOpen ? <ChevronDown size={12} className="text-gray-400 shrink-0" /> : <ChevronRight size={12} className="text-gray-400 shrink-0" />}
                                <span className="text-sm font-bold text-primary-600 truncate" title={task.content}>{task.content}</span>
                                <span className="text-[10px] text-gray-400 font-semibold shrink-0">{task.entries.length} lançamento(s)</span>
                              </div>
                              <span className="text-xs font-extrabold text-gray-900 shrink-0">{formatHours(task.totalMinutes / 60)}</span>
                            </button>

                            {isTaskOpen && (
                              <div className="divide-y divide-gray-50">
                                {task.entries.map(log => {
                                  const startDate = new Date(log.startTime);

                                  return (
                                    <div key={log.id} className="p-4 pl-12 hover:bg-gray-50/50 transition-colors flex items-start gap-4">
                                      {/* Badge de Data */}
                                      <div className="flex flex-col items-center justify-center w-12 h-12 bg-gray-50 border border-gray-100 rounded-xl text-center shrink-0">
                                        <span className="text-[9px] font-extrabold uppercase tracking-wider text-gray-400">
                                          {startDate.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}
                                        </span>
                                        <span className="text-base font-extrabold text-gray-700 leading-none">
                                          {startDate.getDate()}
                                        </span>
                                      </div>

                                      {/* Informações do Log */}
                                      <div className="min-w-0 flex-1 space-y-1">
                                        <div className="flex justify-between items-start gap-2">
                                          <h4 className="text-sm font-bold text-gray-800 leading-snug">
                                            {log.userName}
                                          </h4>

                                          <div className="text-right shrink-0 flex items-center gap-2">
                                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                                              log.revisionNumber === 0
                                                ? 'bg-gray-50 text-gray-600 border-gray-200'
                                                : 'bg-blue-50 text-blue-700 border-blue-200' /* Item 271 rev: selo de revisão = cor de status */
                                            }`}>
                                              {revisionLabel(log.revisionNumber)}
                                            </span>
                                            {log.isManual && (
                                              <span className="text-[9px] bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">
                                                Manual
                                              </span>
                                            )}
                                            <span className="text-xs font-extrabold text-gray-900 bg-gray-100 px-2 py-1 rounded-md">
                                              {formatHours(log.durationMinutes / 60)}
                                            </span>
                                          </div>
                                        </div>

                                        {/* Descrição */}
                                        {log.description ? (
                                          <p className="text-xs text-gray-500 italic bg-gray-50 p-2 rounded-lg border border-gray-100 font-medium">
                                            "{log.description}"
                                          </p>
                                        ) : (
                                          <p className="text-xs text-gray-400 italic">Sem descrição de atividades.</p>
                                        )}

                                        {/* Horário — Item 310 (Parte 1): o lançamento manual não tem horário (o início gravado é 12:00,
                                            inventado): sem o "Registrado em", só quem lançou e quem editou, quando houver */}
                                        {(!log.isManual || log.createdByName || log.updatedByName) && (
                                          <p className="text-[10px] text-gray-400 font-semibold flex items-center gap-1">
                                            <Calendar size={12} />
                                            {!log.isManual && <span>Registrado em {startDate.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>}
                                            {log.createdByName && <span>{log.isManual ? 'lançado' : ' · lançado'} por {log.createdByName}</span>}
                                            {log.updatedByName && <span>{log.isManual && !log.createdByName ? 'editado' : ' · editado'} por {log.updatedByName}</span>}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <div className="p-12 text-center text-gray-400 flex flex-col items-center justify-center gap-3">
              <Clock size={36} className="text-gray-300 animate-pulse" />
              <p className="text-sm font-medium">Nenhum lançamento de horas registrado para as tarefas deste projeto.</p>
            </div>
          )}
        </div>
      </div>

    </div>
  );
};

export default ProjectTimeDashboard;