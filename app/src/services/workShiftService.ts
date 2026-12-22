import { api } from '../lib/apiClient.ts';
import { notifyDayStateChanged, showTimerNotice } from '../utils/dayStateEvents.ts';

// ============================================================================
// INTERFACE
// ============================================================================

// Item 234/F — como o turno foi fechado: pausa (intervalo) ou fim do dia
export type ShiftEndReason = 'pause' | 'end';

export interface WorkShift {
    id: string;
    user_id: string;
    office_id?: string; // Novo campo para relatórios gerenciais
    started_at: string;
    ended_at: string | null;
    ended_reason?: ShiftEndReason | null; // NULL = turno aberto OU legado/código antigo → tratar como 'end'
    // Item 237 — rastro do ponto manual (preenchido pelo banco, trigger guard_work_shifts; NULL/false = legado)
    created_by?: string | null; // quem lançou o registro (auth.users)
    updated_by?: string | null; // quem editou por último pela gestão (NULL = nunca editado)
    is_manual?: boolean;        // lançado à mão por gestão (não pelo "Iniciar Dia" da própria pessoa)
}

// Item 237 — horários de um período de ponto digitado à mão
export interface ShiftTimesInput {
    startedAt: Date;
    endedAt: Date;
    // Item 274.18: opcional — sem valor, "adicionar" grava fim de dia e "editar" mantém o motivo que o período tinha
    isPause?: boolean;
}

export type ShiftWriteResult = { success: true } | { success: false; error: string };

// Estado do dia: working (turno aberto) | paused (último turno de HOJE fechado como pausa) |
// ended (último turno de hoje fechado como fim) | none (nenhum turno hoje)
export type DayState = 'none' | 'working' | 'paused' | 'ended';

export interface DayStatus {
    state: DayState;
    shift: WorkShift | null;  // working: turno aberto · paused/ended: último turno de hoje · none: null
    workedBeforeMs: number;   // soma dos turnos JÁ fechados hoje (contador do dia = isso + turno aberto)
    // Item 278.8: fim do último turno de hoje fechado como FIM do dia (não pausa) — a tarefa do cabeçalho só vem de
    // cronômetros parados depois dele (encerrar o dia tira a tarefa do cabeçalho; o Desfazer a traz de volta)
    lastEndedAt: string | null;
}

// ============================================================================
// SERVICE
// ============================================================================

export const workShiftService = {
    // Busca se tem algum turno "aberto" (sem hora de fim)
    async getCurrentShift() {
        // o periodo aberto e o `shift` do estado "working" do dia
        const res = await api.get<{ state: DayState; shift: WorkShift | null }>('/api/v1/day');
        return res.success && res.data?.state === 'working' ? res.data.shift : null;
    },

    // Estado do dia (Item 234/F). Pausa que atravessa a noite = dia anterior encerrado no horário da pausa:
    // derivado aqui na leitura (só vale como "pausa" se for de HOJE) — nada é gravado, ninguém é perguntado.
    async getDayStatus(): Promise<DayStatus> {
        // none / working / paused / ended no FUSO DO ESCRITORIO (pausa que atravessa a noite = dia anterior encerrado), uma consulta
        const res = await api.get<{ state: DayState; shift: WorkShift | null; worked_before_ms: number; last_ended_at: string | null }>('/api/v1/day');
        if (!res.success || !res.data) return { state: 'none', shift: null, workedBeforeMs: 0, lastEndedAt: null };
        return { state: res.data.state, shift: res.data.shift, workedBeforeMs: res.data.worked_before_ms || 0, lastEndedAt: res.data.last_ended_at ?? null };
    },

    // Iniciar o dia (Entrada)
    async clockIn() {
        // idempotente: com um periodo aberto devolve o MESMO (duas abas); o indice unico do banco garante um so
        const res = await api.post<WorkShift>('/api/v1/work-shifts', {});
        if (!res.success) throw new Error(res.error);
        notifyDayStateChanged();
        return res.data as WorkShift;
    },

    // Fechar o turno (Saída). reason: 'end' = fim do dia (padrão) | 'pause' = intervalo (Item 234/F)
    // endedAt opcional: turno esquecido é fechado no horário que o usuário informar (DayGuard)
    async clockOut(shiftId: string, endedAt?: Date, reason: ShiftEndReason = 'end') {
        const res = await api.patch(`/api/v1/work-shifts/${shiftId}`, { ended_at: (endedAt ?? new Date()).toISOString(), ended_reason: reason });
        if (!res.success) throw new Error(res.error);
        notifyDayStateChanged();
        return;
    },

    // Pausar o dia (intervalo): fecha o turno atual como PAUSA
    async pauseDay(shiftId: string) {
        return this.clockOut(shiftId, undefined, 'pause');
    },

    // Retomar o dia: abre um novo turno (o cronômetro de tarefa NÃO volta sozinho)
    async resumeDay() {
        return this.clockIn();
    },

    // Encerrar o dia a partir da PAUSA: só troca o motivo do último turno de 'pause' para 'end' —
    // o horário do fim continua sendo o da pausa e nenhum turno novo é aberto
    async endPausedDay(shiftId: string) {
        const res = await api.patch(`/api/v1/work-shifts/${shiftId}`, { ended_reason: 'end' });
        if (!res.success) throw new Error(res.error);
        notifyDayStateChanged();
        return;
    },

    // ---- Desfazer "Encerrar o dia" (sem confirm nativo: a escolha no menu já é a confirmação) ----

    // Reabre o turno: ended_at e ended_reason = NULL (permitido por work_shifts_update para o próprio turno; a CHECK
    // chk_work_shifts_ended_reason aceita os dois nulos). Só conflita com uq_work_shifts_open_shift se a pessoa já tiver
    // OUTRO turno aberto (ex.: clicou "Iniciar Dia" depois de encerrar) → 23505, tratado com mensagem clara.
    async reopenShift(shiftId: string) {
        // so conflita se a pessoa ja tem OUTRO periodo aberto (409 SHIFT-OPEN)
        const res = await api.patch(`/api/v1/work-shifts/${shiftId}`, { ended_at: null, ended_reason: null });
        if (!res.success) throw new Error(res.code === 'SHIFT-OPEN' ? 'você já tem outro dia aberto.' : res.error);
        notifyDayStateChanged();
        return;
    },

    // Volta o último turno a "pausa" (desfaz o "Encerrar o dia" dado a partir da pausa)
    async restorePause(shiftId: string) {
        const res = await api.patch(`/api/v1/work-shifts/${shiftId}`, { ended_reason: 'pause' });
        if (!res.success) throw new Error(res.error);
        notifyDayStateChanged();
        return;
    },

    // ---- Item 237 — ponto manual (painel do colaborador). Quem pode é decidido pelo BANCO (hierarquia do Item 232:
    // RLS + trigger guard_work_shifts); a tela só esconde os botões. created_by/updated_by/is_manual: pelo banco. ----

    // Períodos de ponto de uma pessoa cujo INÍCIO cai no intervalo
    async getMemberShifts(userId: string, _officeId: string | null, from: Date, to: Date) {
        // a propria pessoa, ou manager+ de qualquer uma; cada periodo ja traz created_by_name/updated_by_name
        const res = await api.get<WorkShift[]>('/api/v1/work-shifts', { user_id: userId, from: from.toISOString(), to: to.toISOString() });
        if (!res.success) {
            console.error('❌ getMemberShifts:', res.error);
            return { success: false as const, error: res.error || 'Erro ao ler o ponto' };
        }
        return { success: true as const, data: (res.data || []) as WorkShift[] };
    },

    // Nomes de quem lançou/editou. created_by/updated_by → auth.users (não profiles): sem embed, consulta à parte
    async getAuthorNames(userIds: string[]): Promise<Record<string, string>> {
        const ids = Array.from(new Set(userIds.filter(Boolean)));
        if (ids.length === 0) return {};
        // inclui quem foi arquivado; ninguem de outro escritorio
        const res = await api.get<{ id: string; full_name: string | null }[]>('/api/v1/work-shifts/authors', { ids: ids.join(',') });
        if (!res.success) {
            console.error('❌ getAuthorNames:', res.error);
            return {};
        }
        return Object.fromEntries((res.data || []).map((p) => [p.id, p.full_name || 'Sem nome']));
    },

    async addManualShift(userId: string, _officeId: string, input: ShiftTimesInput): Promise<ShiftWriteResult> {
        // quem pode lancar ponto de quem e do banco (hierarquia, sobreposicao, futuro); created_by e is_manual vem do servidor
        const res = await api.post('/api/v1/work-shifts', { user_id: userId, started_at: input.startedAt.toISOString(), ended_at: input.endedAt.toISOString(), ended_reason: input.isPause ? 'pause' : 'end' });
        if (!res.success) {
            console.error('❌ addManualShift:', res.error);
            return { success: false, error: res.error || 'Erro ao lançar o ponto' };
        }
        notifyDayStateChanged();
        return { success: true };
    },

    async updateShift(shiftId: string, _officeId: string, input: ShiftTimesInput): Promise<ShiftWriteResult> {
        const body: Record<string, unknown> = { started_at: input.startedAt.toISOString(), ended_at: input.endedAt.toISOString() };
        if (input.isPause !== undefined) body.ended_reason = input.isPause ? 'pause' : 'end';
        const res = await api.patch(`/api/v1/work-shifts/${shiftId}`, body);
        if (!res.success) {
            console.error('❌ updateShift:', res.error);
            return { success: false, error: res.status === 403 ? 'Sem permissão para editar este registro.' : (res.error || 'Erro ao editar o ponto') };
        }
        notifyDayStateChanged();
        return { success: true };
    },

    async deleteShift(shiftId: string, _officeId: string): Promise<ShiftWriteResult> {
        const res = await api.del(`/api/v1/work-shifts/${shiftId}`);
        if (!res.success) {
            console.error('❌ deleteShift:', res.error);
            return { success: false, error: res.status === 403 || res.status === 404 ? 'Sem permissão para apagar este registro.' : (res.error || 'Erro ao apagar o ponto') };
        }
        notifyDayStateChanged();
        return { success: true };
    },

    // Item 274.18 — "Inserir intervalo" dentro de um período fechado: o período vira dois (entrada → início do intervalo,
    // motivo "pausa"; fim do intervalo → saída, com o motivo que o período tinha). O total do dia desconta o intervalo
    // sozinho (é a soma dos períodos). Quem pode é decidido pelo banco (trigger guard_work_shifts: sobreposição, futuro,
    // hierarquia); se o segundo passo falhar, o primeiro é desfeito para o período não ficar cortado.
    async insertBreak(shift: WorkShift, _officeId: string, breakStart: Date, breakEnd: Date): Promise<ShiftWriteResult> {
        if (!shift.ended_at) return { success: false, error: 'Só dá para inserir intervalo num período já encerrado.' };
        const start = new Date(shift.started_at);
        const end = new Date(shift.ended_at);
        if (!(breakStart > start) || !(breakEnd < end) || !(breakEnd > breakStart)) {
            return { success: false, error: 'O intervalo precisa ficar dentro do período.' };
        }

        // ATOMICO no servidor: encurta o periodo e abre o outro; um sem o outro nao existe (o desfazer manual do front some)
        const res = await api.post(`/api/v1/work-shifts/${shift.id}/break`, { break_start: breakStart.toISOString(), break_end: breakEnd.toISOString() });
        if (!res.success) {
            console.error('❌ insertBreak:', res.error);
            return { success: false, error: res.status === 403 ? 'Sem permissão para alterar este registro.' : (res.error || 'Erro ao inserir o intervalo') };
        }
        notifyDayStateChanged();
        return { success: true };
    },

    // Encerra o dia e mostra "Dia encerrado." com "Desfazer" por ~8 s — sem tarefa rodando. Item 278.8 (f): com a
    // tarefa rodando, quem encerra fecha o turno (clockOut) e o "Desfazer encerramento" fica na janela de pausa.
    async endDayWithUndo(shiftId: string) {
        await this.clockOut(shiftId, undefined, 'end');
        showTimerNotice('Dia encerrado.', {
            actionLabel: 'Desfazer',
            durationMs: 8000,
            onAction: async () => {
                try {
                    await this.reopenShift(shiftId);
                    showTimerNotice('Dia reaberto.');
                } catch (err: any) {
                    console.error('❌ Erro ao desfazer o encerramento do dia:', err);
                    showTimerNotice('Não foi possível desfazer: ' + (err?.message || 'tente novamente.'));
                }
            }
        });
    },

    // Mesmo aviso para "Encerrar o dia" dado a partir da PAUSA — Desfazer volta o dia para "em pausa"
    async endPausedDayWithUndo(shiftId: string) {
        await this.endPausedDay(shiftId);
        showTimerNotice('Dia encerrado.', {
            actionLabel: 'Desfazer',
            durationMs: 8000,
            onAction: async () => {
                try {
                    await this.restorePause(shiftId);
                    showTimerNotice('Dia em pausa de volta.');
                } catch (err: any) {
                    console.error('❌ Erro ao desfazer o encerramento do dia:', err);
                    showTimerNotice('Não foi possível desfazer: ' + (err?.message || 'tente novamente.'));
                }
            }
        });
    }
};