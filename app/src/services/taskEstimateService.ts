import { api } from '../lib/apiClient.ts';
import { ProfileRecord } from './teamService';

export interface WorkDaySplitBlock {
    start: Date;
    end: Date;
}

export interface WorkDaySplitResult {
    // Caso 3 (Investigação 4 / Item 199): a estimativa termina antes do limite do dia
    // (jornada diária do responsável OU fim do expediente do escritório, o que vier
    // primeiro) — chamador mantém o comportamento de hoje (um bloco só), sem pergunta.
    fitsInDay: boolean;
    // Fim que um bloco único teria, sem nenhuma divisão — mesmo cálculo "de hoje"
    // (soma de horas corridas a partir do drop). Usado tanto pra decidir fitsInDay
    // quanto como o resultado real da opção "Manter neste dia" do Item 199.
    singleBlockEnd: Date;
    // true quando esse bloco único cairia em outro dia de calendário (depois da meia-
    // noite) — Caso 5 (divide direto). false quando o bloco único ainda caberia no
    // mesmo dia, só passando do expediente/jornada — Caso 4 (pergunta ao usuário).
    crossesMidnight: boolean;
    // Divisão por dia útil (regra 6) — só usada quando fitsInDay é false. Sempre
    // calculada (mesmo no Caso 4), pra não duplicar o cálculo quando o usuário
    // escolhe "Continuar nos próximos dias úteis".
    blocks: WorkDaySplitBlock[];
    // true quando a estimativa não coube nem em 366 dias de calendário (limite de
    // segurança do loop) — chamador NÃO deve agendar pela metade: blocks vem vazio de
    // propósito, e a tarefa deve continuar em "A Agendar" com um aviso claro.
    incomplete: boolean;
}

// Decide os Casos 2/3/4/5 do Item 199 (Investigação 4, Opção C) e calcula a divisão
// por dia útil do Caso 6 — um único ponto de cálculo, sem duplicar em
// GlobalCalendar.tsx. Retorna null no Caso 2 (sem responsável, ou responsável sem
// work_capacity/dias_trabalho) — sinal pro chamador manter 100% o comportamento
// de hoje, sem nenhuma pergunta.
export function resolveWorkDaySplit(
    dropStart: Date,
    estimatedHours: number,
    assigneeId: string | null,
    teamMembers: ProfileRecord[],
    businessHours: { start: number; end: number }
): WorkDaySplitResult | null {
    if (!assigneeId) return null;
    const member = teamMembers.find(m => m.id === assigneeId);
    if (!member || !member.work_capacity || !member.dias_trabalho || member.dias_trabalho.length === 0) return null;

    const dailyCapacity = member.work_capacity / member.dias_trabalho.length;
    const workDays = new Set(member.dias_trabalho);

    // Comportamento "de hoje" — soma de horas corridas a partir do drop, sem parar.
    const singleBlockEnd = new Date(dropStart.getTime() + estimatedHours * 3600000);

    const sameCalendarDay = (a: Date, b: Date) =>
        a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    const crossesMidnight = !sameCalendarDay(dropStart, singleBlockEnd);

    // "Limite do dia" (drop): o que vier primeiro entre completar a jornada diária ou
    // chegar ao fim do horário do escritório.
    const dropHour = dropStart.getHours() + dropStart.getMinutes() / 60;
    const dayLimitHour = Math.min(dropHour + dailyCapacity, businessHours.end);
    const dayLimit = new Date(dropStart);
    dayLimit.setHours(Math.floor(dayLimitHour), Math.round((dayLimitHour % 1) * 60), 0, 0);

    const EPS_MS = 1000; // 1s de tolerância contra erro de ponto flutuante
    const fitsInDay = singleBlockEnd.getTime() <= dayLimit.getTime() + EPS_MS;

    const blocks: WorkDaySplitBlock[] = [];
    let incomplete = false;
    if (!fitsInDay) {
        const dropDateOnly = new Date(dropStart.getFullYear(), dropStart.getMonth(), dropStart.getDate());
        let cursorDate = new Date(dropDateOnly);
        let remaining = estimatedHours;
        let safety = 0;

        // Limite em DIAS DE CALENDÁRIO, não dias úteis — precisa ser folgado o
        // suficiente pra cobrir uma estimativa grande mesmo com poucos dias de
        // trabalho por semana, sem cortar silenciosamente. 366 cobre até 1 ano corrido.
        const MAX_CALENDAR_DAYS = 366;
        while (remaining > 0.01 && safety++ < MAX_CALENDAR_DAYS) {
            // A exceção "este dia sempre pode receber bloco, mesmo fora de dias_trabalho"
            // vale só pro dia exato em que a tarefa foi solta — qualquer outro dia
            // (inclusive um dia seguinte que herdou o overflow do drop) segue
            // dias_trabalho normalmente.
            const isDropDayItself = sameCalendarDay(cursorDate, dropDateOnly);
            if (!isDropDayItself && !workDays.has(cursorDate.getDay())) {
                cursorDate = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), cursorDate.getDate() + 1);
                continue;
            }

            const dayStartHour = isDropDayItself ? dropHour : businessHours.start;
            const dayHardLimitHour = Math.min(dayStartHour + dailyCapacity, businessHours.end);
            const availableHours = dayHardLimitHour - dayStartHour;

            if (availableHours > 0.01) {
                const hoursToday = Math.min(remaining, availableHours);
                const blockStart = new Date(cursorDate);
                blockStart.setHours(Math.floor(dayStartHour), Math.round((dayStartHour % 1) * 60), 0, 0);
                const blockEnd = new Date(blockStart.getTime() + hoursToday * 3600000);
                blocks.push({ start: blockStart, end: blockEnd });
                remaining -= hoursToday;
            }

            cursorDate = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), cursorDate.getDate() + 1);
        }

        if (remaining > 0.01) {
            // Não coube nem em 366 dias de calendário — não agenda pela metade.
            incomplete = true;
            blocks.length = 0;
        }
    }

    return { fitsInDay, singleBlockEnd, crossesMidnight, blocks, incomplete };
}


// ── Item 288 (v1): a carga da equipe — só cálculo, sem API ─────────────────────────────────────────────────────

// Normaliza timestamps do Supabase antes de parsear (mesmo padrão de parseDateSafe já
// usado em TaskDetailsModal.tsx/GlobalCalendar.tsx) — devido ao formato
// '2026-04-15 12:00:00+00' documentado no CLAUDE.md.
const parseDateSafe = (raw: string): Date => {
    const normalized = raw.replace(' ', 'T').replace(/\+00$/, '+00:00');
    return new Date(normalized);
};

// Distingue tarefa "Dia Todo" (start/due gravados à meia-noite UTC) — mesma lógica
// duplicada em TaskDetailsModal.tsx/GlobalCalendar.tsx (os três arquivos não
// compartilham módulo de utilidades).
const isAllDayTimestamp = (startRaw: string, dueRaw: string): boolean => {
    const start = parseDateSafe(startRaw);
    const due = parseDateSafe(dueRaw);
    return start.getUTCHours() === 0 && start.getUTCMinutes() === 0 && due.getUTCHours() === 0 && due.getUTCMinutes() === 0;
};


// Mesmo critério de "dia de calendário" já usado dentro de resolveWorkDaySplit
// (sameCalendarDay local daquela função) — cópia em nível de módulo pra ser
// reaproveitada pelas checagens novas abaixo (evento principal multi-dia, bloco
// multi-dia, e dentro de calculateMultiDayTimedEstimate). Em hora LOCAL, não UTC —
// diferente de isAllDayTimestamp/toUTCDateString, que tratam período "Dia Todo"
// gravado à meia-noite UTC de propósito.
const sameCalendarDay = (a: Date, b: Date): boolean =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

// Estimativa automática pro período Dia Todo — mesma lógica e mesma assinatura
// duplicada em TaskDetailsModal.tsx/GlobalCalendar.tsx.
const calculateAllDayEstimate = (
    assigneeId: string | null,
    dateStartStr: string,
    dateEndStr: string,
    teamMembers: ProfileRecord[]
): number | null => {
    if (!assigneeId || !dateStartStr || !dateEndStr) return null;

    const member = teamMembers.find((m) => m.id === assigneeId);
    if (!member || !member.work_capacity || !member.dias_trabalho || member.dias_trabalho.length === 0) return null;

    const dailyHours = member.work_capacity / member.dias_trabalho.length;
    const workDays = new Set(member.dias_trabalho);

    const [sy, sm, sd] = dateStartStr.split('-').map(Number);
    const [ey, em, ed] = dateEndStr.split('-').map(Number);
    const startMs = Date.UTC(sy, sm - 1, sd);
    const endMs = Date.UTC(ey, em - 1, ed);
    if (isNaN(startMs) || isNaN(endMs) || startMs > endMs) return null;

    let total = 0;
    const DAY_MS = 86400000;
    for (let cursor = startMs; cursor <= endMs; cursor += DAY_MS) {
        if (workDays.has(new Date(cursor).getUTCDay())) total += dailyHours;
    }

    return Math.round(total * 100) / 100;
};

// Fallback (sem responsável, ou responsável sem work_capacity/dias_trabalho):
// recorta só pelo horário do escritório, em TODOS os dias corridos (sem pular fim
// de semana, sem cap de jornada) — elimina madrugada sem inventar dia de trabalho
// que ninguém cadastrou.
const calculateMultiDayTimedEstimate = (
    assigneeId: string | null,
    start: Date,
    end: Date,
    teamMembers: ProfileRecord[],
    businessHours: { start_hour: number; end_hour: number }
): number => {
    const member = assigneeId ? teamMembers.find((m) => m.id === assigneeId) : undefined;
    const hasWorkData = !!member && !!member.work_capacity && !!member.dias_trabalho && member.dias_trabalho.length > 0;
    const dailyCapacity = hasWorkData ? member!.work_capacity! / member!.dias_trabalho!.length : null;
    const workDays = hasWorkData ? new Set(member!.dias_trabalho) : null;

    let total = 0;
    let cursorDate = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const endDateOnly = new Date(end.getFullYear(), end.getMonth(), end.getDate());
    let safety = 0;
    const MAX_CALENDAR_DAYS = 366; // mesmo limite de segurança de resolveWorkDaySplit

    while (cursorDate.getTime() <= endDateOnly.getTime() && safety++ < MAX_CALENDAR_DAYS) {
        const isWorkDay = !workDays || workDays.has(cursorDate.getDay());
        if (isWorkDay) {
            const isFirstDay = sameCalendarDay(cursorDate, start);
            const isLastDay = sameCalendarDay(cursorDate, end);
            const dayWindowStartHour = isFirstDay ? (start.getHours() + start.getMinutes() / 60) : businessHours.start_hour;
            const dayWindowEndHour = isLastDay ? (end.getHours() + end.getMinutes() / 60) : businessHours.end_hour;

            const overlapStart = Math.max(dayWindowStartHour, businessHours.start_hour);
            const overlapEnd = Math.min(dayWindowEndHour, businessHours.end_hour);
            const overlapHours = Math.max(0, overlapEnd - overlapStart);

            total += dailyCapacity !== null ? Math.min(overlapHours, dailyCapacity) : overlapHours;
        }
        cursorDate = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), cursorDate.getDate() + 1);
    }

    return Math.round(total * 100) / 100;
};

// Duração de um período COM HORÁRIO (agendamento principal OU um task_time_block) —
// ponto único reaproveitado pelos dois, evita duplicar a checagem "1 dia só" x
// Item 288 — carga da equipe: o agendamento (principal ou bloco) como intervalo de tempo e as horas dele que caem
// dentro de um período, pela MESMA medida do "Tempo programado" (dias de trabalho e jornada do responsável; horário do
// escritório quando atravessa dias; "Dia Todo" pelos dias inteiros). Só cálculo, sem banco.

/** O intervalo ocupado pelo agendamento: com horário, o próprio; "Dia Todo" (meia-noite UTC), do começo do primeiro
 *  dia ao fim do último (no fuso do aparelho, como o Calendário mostra). */
export function scheduleSpan(startRaw: string, endRaw: string): { start: Date; end: Date; allDay: boolean } {
    if (isAllDayTimestamp(startRaw, endRaw)) {
        const s = parseDateSafe(startRaw);
        const e = parseDateSafe(endRaw);
        return {
            start: new Date(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate()),
            end: new Date(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate() + 1),
            allDay: true,
        };
    }
    return { start: parseDateSafe(startRaw), end: parseDateSafe(endRaw), allDay: false };
}

const localDateString = (d: Date): string => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Horas do agendamento [startRaw, endRaw] que caem dentro de [from, to): o "Tempo programado" recortado no período.
 *  Um agendamento que atravessa dias continua medido pela regra de vários dias mesmo quando o recorte cai num dia só. */
export function scheduledHoursInRange(
    startRaw: string,
    endRaw: string,
    assigneeId: string | null,
    teamMembers: ProfileRecord[],
    businessHours: { start_hour: number; end_hour: number },
    from: Date,
    to: Date
): number {
    const span = scheduleSpan(startRaw, endRaw);
    if (isNaN(span.start.getTime()) || isNaN(span.end.getTime())) return 0;
    if (span.allDay) {
        const firstDay = localDateString(new Date(Math.max(span.start.getTime(), from.getTime())));
        const lastDay = localDateString(new Date(Math.min(span.end.getTime(), to.getTime()) - 1));
        if (firstDay > lastDay) return 0;
        return calculateAllDayEstimate(assigneeId, firstDay, lastDay, teamMembers) ?? 0;
    }
    const s = new Date(Math.max(span.start.getTime(), from.getTime()));
    const e = new Date(Math.min(span.end.getTime(), to.getTime()));
    if (e.getTime() <= s.getTime()) return 0;
    if (sameCalendarDay(span.start, span.end)) return Math.round(((e.getTime() - s.getTime()) / 3600000) * 100) / 100;
    return calculateMultiDayTimedEstimate(assigneeId, s, e, teamMembers, businessHours);
}
// Ponto único de recálculo de estimated_hours — soma a duração do agendamento
// PRINCIPAL (start_date/due_date de project_tasks) com a de todos os task_time_blocks
// da tarefa, e grava o total. Chamado depois de qualquer escrita que altere agendamento
// principal ou blocos secundários (ver pontos de chamada em TaskDetailsModal.tsx e
// GlobalCalendar.tsx).
export async function recalculateTaskEstimate(taskId: string): Promise<{ success: boolean; data?: number; error?: string }> {
    // o calculo (Dia Todo, mesmo dia, varios dias com o horario do escritorio e a jornada) e a gravacao rodam no servidor, num UPDATE so;
    // resolveWorkDaySplit (a divisao do arraste no calendario) continua aqui, e pura
    const res = await api.post<{ id: string; programmed_hours: number }>(`/api/v1/task-estimates/${taskId}`);
    if (!res.success || !res.data) return { success: false, error: res.error || 'Tarefa não encontrada' };
    return { success: true, data: res.data.programmed_hours };
}