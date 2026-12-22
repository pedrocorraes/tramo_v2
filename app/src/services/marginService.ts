import { api } from '../lib/apiClient.ts';

// ============================================================================
// INTERFACES
// ============================================================================

export type MarginMode = 'geral' | 'template' | 'categoria';

export interface MarginConfig {
  margin_mode: MarginMode;
  default_expected_margin: number | null;
}

export interface TemplateMargin {
  id: string;
  name: string;
  is_system: boolean;
  expected_margin: number | null;
}

export interface CategoryMargin {
  id: string;
  name: string;
  expected_margin: number | null;
}

// ============================================================================
// SERVICE
// ============================================================================

export const marginService = {
  async getMarginConfig(): Promise<{ success: boolean; data?: MarginConfig; error?: string }> {
    const res = await api.get<MarginConfig>('/api/v1/finance/margins/config');
    return res.success ? { success: true, data: { margin_mode: (res.data?.margin_mode as MarginMode) || 'geral', default_expected_margin: res.data?.default_expected_margin ?? null } } : { success: false, error: res.error };
  },

  async saveMarginConfig(mode: MarginMode, defaultMargin: number | null): Promise<{ success: boolean; error?: string }> {
    // fora do modo geral a margem padrao e descartada pelo servidor
    const res = await api.put('/api/v1/finance/margins/config', { margin_mode: mode, default_expected_margin: mode === 'geral' ? defaultMargin : null });
    return res.success ? { success: true } : { success: false, error: res.error };
  },

  async getTemplatesWithMargin(): Promise<{ success: boolean; data?: TemplateMargin[]; error?: string }> {
    const res = await api.get<TemplateMargin[]>('/api/v1/finance/margins/templates');
    return res.success ? { success: true, data: (res.data || []).map((t) => ({ id: t.id, name: t.name, is_system: t.is_system, expected_margin: t.expected_margin ?? null })) } : { success: false, error: res.error };
  },

  // Bloco 29: o modelo do Tramo (sistema) grava a margem do escritório para ele; o servidor decide pelo modelo (_isSystem não vai)
  async updateTemplateMargin(templateId: string, value: number | null, _isSystem = false): Promise<{ success: boolean; error?: string }> {
    const res = await api.put(`/api/v1/finance/margins/templates/${templateId}`, { expected_margin: value });
    if (res.success) return { success: true };
    return { success: false, error: res.code === 'MARGIN-TEMPLATE-LOCKED' ? 'Este modelo não pode ser alterado (modelo de sistema ou de outro escritório).' : res.error };
  },

  async getRevenueCategoriesWithMargin(): Promise<{ success: boolean; data?: CategoryMargin[]; error?: string }> {
    const res = await api.get<CategoryMargin[]>('/api/v1/finance/margins/categories');
    return res.success ? { success: true, data: (res.data || []).map((c) => ({ id: c.id, name: c.name, expected_margin: c.expected_margin ?? null })) } : { success: false, error: res.error };
  },

  async updateCategoryMargin(categoryId: string, value: number | null): Promise<{ success: boolean; error?: string }> {
    const res = await api.put(`/api/v1/finance/margins/categories/${categoryId}`, { expected_margin: value });
    return res.success ? { success: true } : { success: false, error: res.error };
  },

  /**
   * Aplica um novo expected_margin de categoria também aos projetos já
   * existentes dessa categoria (Item 184) — opt-in, chamado só quando o
   * usuário escolhe "aplicar a todos" no modal de confirmação. Sem isso,
   * a mudança de margem da categoria vale só para projetos criados dali
   * pra frente (comportamento padrão, via resolveExpectedMargin).
   */
  async applyCategoryMarginToExistingProjects(categoryId: string, value: number | null): Promise<{ success: boolean; count?: number; error?: string }> {
    const res = await api.post<{ count: number }>(`/api/v1/finance/margins/categories/${categoryId}/apply-to-projects`, { expected_margin: value });
    return res.success ? { success: true, count: res.data?.count ?? 0 } : { success: false, error: res.error };
  },

  async updateProjectExpectedMargin(projectId: string, value: number | null): Promise<{ success: boolean; error?: string }> {
    const res = await api.put(`/api/v1/finance/margins/projects/${projectId}`, { expected_margin: value });
    return res.success ? { success: true } : { success: false, error: res.error };
  }
};
