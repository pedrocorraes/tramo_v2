import { api } from '../lib/apiClient.ts';
import { notifyDayStateChanged, notifyTimerStarted, showTimerNotice, requestLongTimerReview } from '../utils/dayStateEvents.ts';
import { isLongTimer, formatTimerMinutes } from '../utils/dayGuard.ts';
import { workShiftService } from './workShiftService.ts';

// ============================================================================
// INTERFACES
// ============================================================================

export interface TimeLog {
    id: string;
    task_id: string;
    user_id: string;
    office_id?: string; // Novo campo
    start_time: string;
    end_time: string | null;
    duration_minutes: number;
    description?: string;
    is_manual: boolean;
    // Item 228 — autoria: created_by/updated_by preenchidos pelo banco (triggers).
    // NULL em created_by = legado (lançado pela própria pessoa das horas).
    revision_number?: number;
    created_by?: string | null;
    updated_by?: string | null;
    updated_at?: string | null;
    created_by_name?: string | null;
    updated_by_name?: string | null;
    user?: { full_name: string; email: string };
}

export interface OpenTimer {
    id: string;
    task_id: string;
    start_time: string;
    task_title: string;
    task_status?: string | null;   // Item 234: Header/escolha de status ao pausar
    project_id?: string | null;
    project_name?: string | null;  // null = tarefa do Escritório (sem projeto)
}

// Item 278.8 (a) — a tarefa pausada que fica no cabeçalho enquanto o dia está ligado
export interface HeaderPausedTask {
    logId: string;            // o registro de cronômetro mais recente (o ✕ guarda este id)
    taskId: string;
    title: string;
    status: string | null;
    projectId: string | null;
    projectName: string | null; // null = tarefa do Escritório (sem projeto)
    minutesToday: number;     // cronometrado hoje por esta pessoa nesta tarefa
}

// Item 270 (Q-270.8): o banco só deixa o play de manager+, do responsável e de quem está na equipe — erro próprio para
// quem chama saber que foi recusa (o texto é o mesmo de antes)
export class TimerNotAllowedError extends Error {
    constructor() {
        super('Só o responsável ou quem está na equipe do projeto liga o cronômetro.');
        this.name = 'TimerNotAllowedError';
    }
}

// Item 234/A — o OUTRO cronômetro aberto está "longo" (mais de 8h ou virou a madrugada): o Play é cancelado e
// o DayGuard abre o modal de ajuste (nunca pausar às cegas gravando 8h+ sem conferir). Quem chama só ignora.
export class TimerNeedsReviewError extends Error {
    constructor() {
        super('TIMER_NEEDS_REVIEW');
        this.name = 'TimerNeedsReviewError';
    }
}

export interface ManualTimeParams {
    taskId: string;
    hours: number;
    minutes: number;
    description?: string;
    date: string; // yyyy-MM-dd
    userId?: string; // pessoa das horas (owner/admin/manager podem lançar para outra)
    revisionNumber?: number; // só enviar quando diferente da revisão atual
}

export interface UpdateTimeLogParams {
    currentStart: string; // start_time atual (preserva o horário se a data não mudar)
    date: string; // yyyy-MM-dd
    hours: number;
    minutes: number;
    description?: string;
    revisionNumber?: number; // só owner/admin/manager (o banco valida)
}

// ============================================================================
// SERVICE
// ============================================================================

export const timeLogService = {
    // Busca todos os logs de uma tarefa
    // Item 270 (Q-270.9): a tarefa tem hora lançada por QUALQUER pessoa? Pergunta à função do banco (Bloco C,
    // task_has_time_logs, roda como dona): a lista do getTaskLogs não traz o cronômetro aberto de outra pessoa para
    // team e member (Item 234). null = não deu para saber (a tela trata como "não sei" e esconde o Excluir).
    async taskHasTimeLogs(taskId: string): Promise<boolean | null> {
        // has_logs vem de uma funcao do banco que ve hora de QUALQUER pessoa (a lista nao traz o cronometro aberto dos outros)
        const res = await api.get<{ has_logs: boolean }>('/api/v1/time-logs/summary', { task_id: taskId });
        if (!res.success) {
            console.error('❌ timeLogService.taskHasTimeLogs:', res.error);
            return null;
        }
        return res.data?.has_logs === true;
    },

    // Item 270 (aviso de horas): total de minutos lançados na tarefa — os fechados pela duração e o cronômetro aberto
    // pelo tempo até agora. Para owner/admin/manager a leitura traz todos (Item 234); null = não deu para somar.
    async getTaskTotalMinutes(taskId: string): Promise<number | null> {
        // os fechados pela duracao e o cronometro aberto ate agora (o que a policy deixa ver)
        const res = await api.get<{ total_minutes: number }>('/api/v1/time-logs/summary', { task_id: taskId });
        if (!res.success) {
            console.error('❌ timeLogService.getTaskTotalMinutes:', res.error);
            return null;
        }
        return res.data?.total_minutes ?? 0;
    },

    /** Horas lancadas por uma pessoa num intervalo (pelo inicio), com a tarefa e o projeto — o desempenho do membro. */
    async getMemberLogs(userId: string, from: Date, to: Date, _officeId: string | null): Promise<{ success: boolean; data?: any[]; error?: string }> {
        const res = await api.get<any[]>('/api/v1/time-logs', { user_id: userId, from: from.toISOString(), to: to.toISOString(), with: 'task' });
        if (!res.success) return { success: false, error: res.error };
        return { success: true, data: [...(res.data || [])].sort((a: any, b: any) => (a.start_time < b.start_time ? 1 : a.start_time > b.start_time ? -1 : 0)) };
    },

    async getTaskLogs(taskId: string) {
        // com a pessoa (user) e o nome de quem lancou/editou numa consulta so
        const res = await api.get<TimeLog[]>('/api/v1/time-logs', { task_id: taskId });
        if (!res.success) throw new Error(res.error);
        return (res.data || []) as TimeLog[];
    },

    // Cronômetros abertos do usuário em QUALQUER tarefa (DayGuard). Título por consulta
    // separada — não depende de FK entre task_time_logs e project_tasks.
    async getMyOpenTimers(): Promise<OpenTimer[]> {
        const res = await api.get<OpenTimer[]>('/api/v1/time-logs/open');
        return res.success ? (res.data || []) : [];
    },

    // Item 278.8 (a) — a tarefa do cabeçalho: a última que a pessoa cronometrou neste dia (registro de cronômetro parado
    // desde `sinceIso` — o início do dia, ou o último "Encerrar o dia" de hoje), se ainda estiver Em andamento ou Em
    // revisão e não arquivada, e se a pessoa não a tirou do cabeçalho (✕). Só leitura, sem coluna nova.
    async getMyHeaderPausedTask(sinceIso: string, dismissedLogId?: string | null): Promise<HeaderPausedTask | null> {
        const res = await api.get<{ log_id: string; task_id: string; title: string; status: string | null; project_id: string | null; project_name: string | null; minutes_today: number } | null>(
            '/api/v1/time-logs/header-task', { since: sinceIso, dismissed: dismissedLogId || undefined });
        if (!res.success || !res.data) return null;
        const d = res.data;
        return { logId: d.log_id, taskId: d.task_id, title: d.title || 'tarefa', status: d.status ?? null, projectId: d.project_id ?? null, projectName: d.project_name ?? null, minutesToday: d.minutes_today || 0 };
    },

    // Verifica se o usuário já tem um timer rodando nesta tarefa
    async getActiveTimer(taskId: string) {
        const res = await api.get<TimeLog | null>('/api/v1/time-logs/active', { task_id: taskId });
        if (!res.success) throw new Error(res.error);
        return res.data as TimeLog;
    },

    // Inicia o Timer. Item 234/A — UM cronômetro por pessoa: antes de abrir este, pausa o que estiver aberto em
    // OUTRA tarefa (sem pergunta de status, com aviso discreto). isRetry: uso interno do tratamento do 23505.
    async startTimer(taskId: string, _isRetry = false): Promise<TimeLog> {
        // UMA transacao no servidor: acha o que ja esta ligado, pausa os outros (e avisa quais), abre este e liga o dia. Idempotente para a mesma tarefa;
        // o servidor NAO muda o status da tarefa (a tela faz). O aviso e o "Desfazer" continuam aqui, guiados por stopped[] e day.action
        const res = await api.post<{
            log: TimeLog;
            stopped: { task_id: string; task_title: string; minutes: number }[];
            day: { action: 'none' | 'started' | 'resumed' | 'new_period' | 'failed'; shift?: { id: string; started_at: string }; error?: string };
        }>('/api/v1/time-logs/start', { task_id: taskId });
        if (!res.success || !res.data) {
            if (res.code === 'TIMER-NEEDS-REVIEW') {
                // o outro cronometro esta "longo": nada e pausado as cegas, o DayGuard abre o ajuste e o Play e cancelado
                const open = await this.getMyOpenTimers();
                const longOne = open.find((t) => t.task_id !== taskId && isLongTimer(t.start_time));
                if (longOne) requestLongTimerReview(longOne);
                throw new TimerNeedsReviewError();
            }
            if (res.code === 'TIMER-NOT-ALLOWED') throw new TimerNotAllowedError();
            throw new Error(res.error || 'Erro ao ligar o cronômetro');
        }
        const { log, stopped, day } = res.data;
        for (const s of stopped || []) {
            showTimerNotice(`Tarefa "${s.task_title}" pausada (${formatTimerMinutes(s.minutes)}). O dia continua contando.`);
        }
        notifyTimerStarted(); // fecha o aviso "Continuar tarefa" (Item 239), se ele ainda estiver na tela
        if (day.action === 'resumed') {
            showTimerNotice('Dia retomado.');
        } else if ((day.action === 'started' || day.action === 'new_period') && day.shift) {
            const shift = day.shift;
            const hhmm = new Date(shift.started_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
            showTimerNotice(day.action === 'started' ? `Dia iniciado às ${hhmm}, junto com a tarefa.` : `Novo período do dia às ${hhmm}, junto com a tarefa.`, {
                actionLabel: 'Desfazer',
                durationMs: 8000,
                // Desfazer fecha o periodo de ponto aberto pelo play; o cronometro da tarefa continua rodando
                onAction: async () => {
                    try {
                        await workShiftService.clockOut(shift.id);
                        showTimerNotice('Ponto desfeito. O cronômetro da tarefa continua rodando.');
                    } catch (undoErr: any) {
                        console.error('❌ Erro ao desfazer o início do dia:', undoErr);
                        showTimerNotice('Não foi possível desfazer: ' + (undoErr?.message || 'tente novamente.'));
                    }
                }
            });
        } else if (day.action === 'failed') {
            // a parte do dia falhou, o cronometro ficou (savepoint)
            console.error('⚠️ Não foi possível ligar o dia ao ligar o cronômetro:', day.error);
            showTimerNotice('Não foi possível iniciar o dia: clique em Iniciar Dia. O cronômetro da tarefa continua rodando.');
        }
        notifyDayStateChanged();
        return log;
    },

    // Para o Timer. adjustedMinutes (opcional): duração ajustada pelo usuário no aviso de timer longo
    async stopTimer(logId: string, adjustedMinutes?: number) {
        // duracao minima de 1 minuto; com ajuste o fim vira inicio + ajuste; parar o que ja parou devolve o registro (duas abas, dois cliques)
        const res = await api.post<TimeLog>(`/api/v1/time-logs/${logId}/stop`, adjustedMinutes && adjustedMinutes > 0 ? { adjusted_minutes: adjustedMinutes } : undefined);
        if (!res.success) throw new Error(res.error);
        notifyDayStateChanged();
        return res.data as TimeLog;
    },

    // Lançamento Manual (Item 228): pessoa/data/horas+minutos/revisão. created_by e
    // revision_number (quando não enviado) são preenchidos pelo trigger do banco.
    async logManualTime(params: ManualTimeParams) {
        // meio-dia da data no FUSO DO ESCRITORIO (no front era o do navegador), ate 24 h; lancar para outra pessoa e decisao do banco (403)
        const res = await api.post<TimeLog>('/api/v1/time-logs', {
            task_id: params.taskId,
            date: params.date,
            hours: params.hours,
            minutes: params.minutes,
            description: params.description || undefined,
            user_id: params.userId || undefined,
            revision_number: params.revisionNumber,
        });
        if (!res.success) throw Object.assign(new Error(res.error), { code: res.code }); // Bloco 60: o code (horas_convite_pendente) vai junto
        return res.data as TimeLog;
    },

    // Edição de lançamento (Item 228): próprio, ou qualquer um para owner/admin/manager (RLS + trigger)
    async updateLog(logId: string, params: UpdateTimeLogParams) {
        // o horario de inicio e mantido se o dia (no fuso do escritorio) nao muda; currentStart nao precisa ir
        const res = await api.patch<TimeLog>(`/api/v1/time-logs/${logId}`, {
            date: params.date,
            hours: params.hours,
            minutes: params.minutes,
            description: params.description || null,
            revision_number: params.revisionNumber,
        });
        if (!res.success) throw Object.assign(new Error(res.error), { code: res.code });
        return res.data as TimeLog;
    },

    async deleteLog(logId: string) {
        const res = await api.del(`/api/v1/time-logs/${logId}`);
        if (!res.success) throw new Error(res.error);
        notifyDayStateChanged();
        return;
    }
};