import { api } from '../lib/apiClient.ts';

export const templateOrderService = {
    async getTemplateOrder(_officeId: string): Promise<Record<string, number>> {
        const res = await api.get<Record<string, number>>('/api/v1/template-order');
        return res.success && res.data ? res.data : {};
    },

    async saveTemplateOrder(_officeId: string, orders: { templateId: string; displayOrder: number }[]): Promise<{ success: boolean; error?: string }> {
        // todos de uma vez, tudo ou nada (modelo que nao existe recusa a lista inteira)
        const res = await api.put('/api/v1/template-order', { orders: orders.map((o) => ({ template_id: o.templateId, display_order: o.displayOrder })) });
        return res.success ? { success: true } : { success: false, error: res.error };
    },
};