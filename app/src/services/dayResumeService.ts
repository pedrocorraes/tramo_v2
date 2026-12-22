import { api } from '../lib/apiClient.ts';
import { timeLogService, TimerNeedsReviewError, TimerNotAllowedError } from './timeLogService.ts';
import { projectTaskService } from './projectTaskService.ts';
import { decidePlayStatus, normalizeStatus } from '../utils/timerStatusRules.ts';
import { notifyDayStateChanged, showTimerNotice } from '../utils/dayStateEvents.ts';

// Item 278.8 — resultado do "Continuar" da tarefa do cabeçalho
export type ContinueResult = 'started' | 'running-elsewhere' | 'unavailable' | 'refused' | 'error';

// ============================================================================
// Item 278.8 — a tarefa do cabeçalho. Substitui a oferta do Item 239 ("Dia retomado. Continuar em X?", aviso de 10 s
// deduzido pelo registro de horas que terminou junto com a pausa): agora a tarefa pausada fica no cabeçalho e, ao
// retomar o dia, o cabeçalho pergunta "Voltar para a tarefa X?" (useHeaderTimerActions).
// ============================================================================

export const dayResumeService = {
    // Item 278.8 (a) — "Continuar" da tarefa do cabeçalho: confere na hora (a tarefa pode ter mudado), não troca de
    // tarefa se já houver cronômetro ligado (outra janela ou aparelho) e liga o cronômetro com as regras do play
    // (um por pessoa; Revisão continua Revisão). Quem pode dar play quem decide é o banco (responsável, equipe, manager+).
    async continueHeaderTask(taskId: string): Promise<ContinueResult> {
        try {
            let task: any = null;
            const res = await api.get<any>(`/api/v1/tasks/${taskId}`);
            task = res.success ? res.data : null;
            const status = normalizeStatus((task as any)?.task_status || (task as any)?.status);
            const decision = decidePlayStatus(status);
            if (!task || (task as any).archived_at || (status !== 'in_progress' && status !== 'review') || decision.action !== 'start') {
                showTimerNotice('Não é mais possível continuar essa tarefa.');
                notifyDayStateChanged();
                return 'unavailable';
            }

            const open = await timeLogService.getMyOpenTimers();
            if (open.length > 0) {
                notifyDayStateChanged();
                if (open[0].task_id !== taskId) showTimerNotice(`Já há um cronômetro ligado em "${open[0].task_title}" (outra janela ou aparelho).`);
                return 'running-elsewhere';
            }

            await timeLogService.startTimer(taskId);
            if (decision.nextStatus) {
                const res = await projectTaskService.updateTask(taskId, { status: decision.nextStatus, task_status: decision.nextStatus });
                if (!res.success) console.error('❌ Cronômetro ligado, mas o status não mudou para "Em andamento":', (res as any).error);
            }
            return 'started';
        } catch (err: any) {
            if (err instanceof TimerNeedsReviewError) return 'error'; // outro cronômetro está "longo": o DayGuard abriu o ajuste
            if (err instanceof TimerNotAllowedError) {
                showTimerNotice(err.message);
                return 'refused';
            }
            console.error('❌ Erro ao continuar a tarefa:', err);
            showTimerNotice('Não foi possível continuar a tarefa: ' + (err?.message || 'tente novamente.'));
            return 'error';
        }
    },
};
