import { api } from '../lib/apiClient.ts';

// Modo API: o servidor tira a pessoa e o escritorio do token (userId/officeId nao viajam) e MESCLA a secao numa instrucao so
// (sem o "ler, mesclar e gravar" do front, que perdia o que outra aba gravou entre a leitura e a gravacao).
const prefGet = async <T>(section: string): Promise<{ success: boolean; data?: T; error?: string }> => {
    const res = await api.get<T>(`/api/v1/me/preferences/${section}`);
    return res.success ? { success: true, data: (res.data || {}) as T } : { success: false, error: res.error };
};
const prefPatch = async (section: string, patch: object): Promise<{ success: boolean; error?: string }> => {
    const res = await api.patch(`/api/v1/me/preferences/${section}`, patch);
    return res.success ? { success: true } : { success: false, error: res.error };
};

// Investigação 7, Etapa 3 — cor por pessoa NÃO fica aqui: virou configuração do
// ESCRITÓRIO (office_member_colors), compartilhada com todo mundo, não preferência
// pessoal (decisão do Pedro). O campo "personColors" reservado desde o Item 206
// nunca chegou a ser lido/gravado por nenhum código — removido sem impacto.
export interface CalendarPreferences {
    selectedAssignees?: string[];
    // Interruptor "Estimativa" — ligado (padrão, sem preferência salva) usa
    // estimated_hours ao soltar/agendar tarefa (divisão por dias úteis + pergunta,
    // Item 199); desligado, entra sempre com 1h, sem divisão nem pergunta.
    useEstimateOnDrop?: boolean;
}

export interface DailyPreferences {
    // Data local (yyyy-MM-dd) em que o "Bom dia" do DayGuard já foi resolvido
    lastGreetingDate?: string;
    // Item 278.8: registro de cronômetro cuja tarefa a pessoa tirou do cabeçalho (✕) — vale em todos os aparelhos;
    // cronometrar de novo cria outro registro, e a tarefa volta a aparecer
    headerTaskDismissedLogId?: string;
}

// Item 280 (Fase 4): modo de cor da pessoa (claro é o padrão, sem registro)
export interface AppearancePreferences {
    mode?: 'light' | 'dark' | 'system';
}

/** A conferência de horas (Dashboard): os alertas que a pessoa já dispensou. */
export interface HoursReviewPreferences {
    dismissed?: string[];
}

export const userPreferencesService = {
    // A conferência de horas (v1, 13/11/2026): o que a pessoa dispensou fica na seção hoursReview
    async getHoursReviewPreferences(_userId: string, _officeId: string): Promise<{ success: boolean; data?: HoursReviewPreferences; error?: string }> {
        const res = await prefGet<HoursReviewPreferences>('hoursReview');
        return res.success ? { success: true, data: res.data || {} } : res;
    },

    async updateHoursReviewPreferences(_userId: string, _officeId: string, patch: Partial<HoursReviewPreferences>): Promise<{ success: boolean; error?: string }> {
        return prefPatch('hoursReview', patch);
    },

    // Item 280 (Fase 4) — modo de cor
    async getAppearancePreferences(_userId: string, _officeId: string): Promise<{ success: boolean; data?: AppearancePreferences; error?: string }> {
        return prefGet<AppearancePreferences>('appearance');
    },

    async updateAppearancePreferences(_userId: string, _officeId: string, patch: Partial<AppearancePreferences>): Promise<{ success: boolean; error?: string }> {
        return prefPatch('appearance', patch);
    },

    async getDailyPreferences(_userId: string, _officeId: string): Promise<{ success: boolean; data?: DailyPreferences; error?: string }> {
        return prefGet<DailyPreferences>('daily');
    },

    async updateDailyPreferences(_userId: string, _officeId: string, patch: Partial<DailyPreferences>): Promise<{ success: boolean; error?: string }> {
        return prefPatch('daily', patch);
    },

    async getCalendarPreferences(_userId: string, _officeId: string): Promise<{ success: boolean; data?: CalendarPreferences; error?: string }> {
        return prefGet<CalendarPreferences>('calendar');
    },

    async updateCalendarPreferences(_userId: string, _officeId: string, patch: Partial<CalendarPreferences>): Promise<{ success: boolean; error?: string }> {
        return prefPatch('calendar', patch);
    }
};
