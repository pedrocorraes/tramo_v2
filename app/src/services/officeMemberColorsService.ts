import { api } from '../lib/apiClient.ts';

export const officeMemberColorsService = {
    async getMemberColors(_officeId: string): Promise<{ success: boolean; data?: Record<string, number>; error?: string }> {
        const res = await api.get<Record<string, number>>('/api/v1/office/member-colors');
        return res.success ? { success: true, data: res.data || {} } : { success: false, error: res.error };
    },

    async setMemberColor(_officeId: string, profileId: string, hue: number): Promise<{ success: boolean; error?: string }> {
        const res = await api.put(`/api/v1/office/member-colors/${profileId}`, { hue: Math.round(hue) });
        return res.success ? { success: true } : { success: false, error: res.error };
    },

    async resetMemberColor(_officeId: string, profileId: string): Promise<{ success: boolean; error?: string }> {
        const res = await api.del(`/api/v1/office/member-colors/${profileId}`);
        return res.success ? { success: true } : { success: false, error: res.error };
    }
};
