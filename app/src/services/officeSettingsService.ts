import { api } from '../lib/apiClient.ts';

export interface OfficeBusinessHours {
    start_hour: number;
    end_hour: number;
}

const DEFAULT_BUSINESS_HOURS: OfficeBusinessHours = { start_hour: 8, end_hour: 20 };

export const officeSettingsService = {
    /** Como getBusinessHours, mas a leitura que falha é erro (a tela que grava a partir dele não cai no padrão). */
    async readBusinessHours(_officeId: string): Promise<{ success: true; data: OfficeBusinessHours } | { success: false; error: string }> {
        const res = await api.get<OfficeBusinessHours | null>('/api/v1/office/business-hours');
        if (!res.success) return { success: false, error: res.error || 'Não foi possível ler o expediente.' };
        return { success: true, data: res.data ? { start_hour: res.data.start_hour, end_hour: res.data.end_hour } : DEFAULT_BUSINESS_HOURS };
    },

    async getBusinessHours(_officeId: string): Promise<OfficeBusinessHours> {
        // o escritorio vem do token
        const res = await api.get<OfficeBusinessHours>('/api/v1/office/business-hours');
        return res.success && res.data ? { start_hour: res.data.start_hour, end_hour: res.data.end_hour } : DEFAULT_BUSINESS_HOURS;
    },

    async updateBusinessHours(_officeId: string, hours: OfficeBusinessHours): Promise<{ success: boolean; error?: string }> {
        const res = await api.put('/api/v1/office/business-hours', { start_hour: hours.start_hour, end_hour: hours.end_hour });
        return res.success ? { success: true } : { success: false, error: res.error };
    },
};
