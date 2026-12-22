import { api } from '../lib/apiClient.ts';
import { BriefingVisibility, DEFAULT_VISIBILITY } from '../types/briefingVisibility';

/**
 * Item 264 (#36): visibilidade do modelo completada com o padrão (tudo visível). Modelos antigos podem
 * não ter um setor ou um card na `visibility` (Q-FA3.2: ausente = visível) e os cards leem
 * `visibility.<setor>[campo]` direto — sem completar, um setor faltando quebraria a tela.
 */
export const withDefaultVisibility = (
  visibility?: Partial<Record<keyof BriefingVisibility, Record<string, boolean>>> | null,
): BriefingVisibility => {
  const merged: any = JSON.parse(JSON.stringify(DEFAULT_VISIBILITY));
  if (visibility) {
    (Object.keys(merged) as (keyof BriefingVisibility)[]).forEach((section) => {
      merged[section] = { ...merged[section], ...((visibility as any)[section] || {}) };
    });
  }
  return merged as BriefingVisibility;
};

// ============================================================================
// INTERFACES
// ============================================================================
//
// Corrigida em 13/08/2026 (ver tramo_db_changelog.md, Item 139) — a versão
// anterior desta interface (title/base_type/structure/parent_template_id)
// nunca foi validada contra o schema real de `briefing_templates` e estava
// errada: essas 4 colunas não existem. Colunas reais confirmadas via
// `information_schema.columns` pelo Pedro: id, name, description,
// visibility (jsonb), default_values (jsonb), is_default, is_system_template,
// office_id, user_id, created_at, updated_at. `visibility` reaproveita o
// MESMO tipo `BriefingVisibility` já usado hoje em `localStorage`
// (`types/briefingVisibility.ts`) — não é um formato novo/mais rico, é
// literalmente o mesmo formato local, só que persistido no banco.

export interface BriefingTemplate {
  id: string;
  name: string;
  description?: string;
  visibility: BriefingVisibility;
  default_values?: any;
  is_default?: boolean;
  user_id: string;
  office_id?: string;
  is_system_template: boolean;
  created_at: string;
  updated_at: string;
}

// ============================================================================
// SERVICE
// ============================================================================

export const templateService = {
  async getTemplates(): Promise<{ success: boolean; data?: BriefingTemplate[]; error?: string }> {
    // sistema primeiro, depois os do escritorio (mais novos primeiro), sem os que o escritorio ocultou
    const res = await api.get<BriefingTemplate[]>('/api/v1/briefing-templates');
    if (!res.success) return { success: false, error: res.error || 'Erro ao carregar templates' };
    return { success: true, data: (res.data || []).map((t: any) => ({ ...t, name: t.name || t.title || 'Sem Título' })) };
  },

  async getTemplateById(id: string): Promise<{ success: boolean; data?: BriefingTemplate; error?: string }> {
    // o modelo oculto ainda abre por id (briefing e proposta que o usam continuam abrindo)
    const res = await api.get<BriefingTemplate>(`/api/v1/briefing-templates/${id}`);
    if (!res.success || !res.data) return { success: false, error: res.status === 404 ? 'Template nao encontrado' : (res.error || 'Erro ao carregar template') };
    return { success: true, data: { ...res.data, name: res.data.name || (res.data as any).title || 'Sem Título' } };
  },

  async createTemplate(template: Partial<BriefingTemplate>): Promise<{ success: boolean; data?: BriefingTemplate; error?: string }> {
    // manager+; escritorio, autor e "nao e de sistema" vem do servidor (campos assim no corpo dao 400)
    const res = await api.post<BriefingTemplate>('/api/v1/briefing-templates', {
      name: template.name,
      description: template.description || '',
      visibility: template.visibility || DEFAULT_VISIBILITY,
      default_values: template.default_values ?? undefined,
      is_default: template.is_default ?? false,
    });
    return res.success ? { success: true, data: res.data } : { success: false, error: res.error || 'Erro ao criar template' };
  },

  async duplicateTemplate(templateId: string, newName: string): Promise<{ success: boolean; data?: BriefingTemplate; error?: string }> {
    // uma transacao no servidor: copia o modelo E as perguntas aprendidas dele (por isso learnedQuestionsService.copy NAO e chamado de novo)
    const res = await api.post<BriefingTemplate & { learned_copied?: number }>(`/api/v1/briefing-templates/${templateId}/duplicate`, { name: newName });
    if (!res.success || !res.data) return { success: false, error: res.status === 404 ? 'Template original nao encontrado' : (res.error || 'Erro ao duplicar template') };
    const { learned_copied: _copied, ...created } = res.data;
    return { success: true, data: created as BriefingTemplate };
  },

  async updateTemplate(id: string, updates: Partial<BriefingTemplate>): Promise<{ success: boolean; data?: BriefingTemplate; error?: string }> {
    // as mesmas recusas e mensagens de antes (sistema nao se edita); o servidor repete a regra
    const existing = await this.getTemplateById(id);
    if (!existing.success || !existing.data) return { success: false, error: 'Template nao encontrado' };
    if (existing.data.is_system_template) return { success: false, error: 'Templates do sistema nao podem ser editados' };
    const res = await api.patch<BriefingTemplate>(`/api/v1/briefing-templates/${id}`, {
      name: updates.name,
      description: updates.description,
      visibility: updates.visibility,
      default_values: updates.default_values,
      is_default: updates.is_default,
    });
    return res.success ? { success: true, data: res.data } : { success: false, error: res.error || 'Erro ao atualizar template' };
  },

  async deleteTemplate(id: string): Promise<{ success: boolean; error?: string }> {
    const existing = await this.getTemplateById(id);
    if (!existing.success || !existing.data) return { success: false, error: 'Template nao encontrado' };
    if (existing.data.is_system_template) return { success: false, error: 'Templates do sistema nao podem ser excluidos' };
    // as perguntas aprendidas do modelo saem pela cascata do banco
    const res = await api.del(`/api/v1/briefing-templates/${id}`);
    return res.success ? { success: true } : { success: false, error: res.error || 'Erro ao excluir template' };
  },

  // ============================================================================
  // Item 264 (#36): ocultar/restaurar modelo de sistema por escritório
  // (office_hidden_briefing_templates, Item 259 — INSERT/DELETE owner/admin/manager)
  // ============================================================================
  async hideTemplate(templateId: string): Promise<{ success: boolean; error?: string }> {
    // idempotente: clique duplo nao da erro nem duplica a linha
    const res = await api.put(`/api/v1/briefing-templates/${templateId}/hidden`);
    return res.success ? { success: true } : { success: false, error: res.error || 'Erro ao ocultar o modelo.' };
  },

  async unhideTemplate(templateId: string): Promise<{ success: boolean; error?: string }> {
    const res = await api.del(`/api/v1/briefing-templates/${templateId}/hidden`);
    return res.success ? { success: true } : { success: false, error: res.error || 'Erro ao restaurar o modelo.' };
  },

  async getHiddenTemplates(): Promise<{
    success: boolean;
    data?: { template_id: string; name: string; hidden_at: string }[];
    error?: string;
  }> {
    const res = await api.get<{ template_id: string; name: string; hidden_at: string }[]>('/api/v1/briefing-templates/hidden');
    if (!res.success) return { success: false, error: res.error || 'Erro ao carregar os modelos ocultos.' };
    return { success: true, data: (res.data || []).map((r) => ({ template_id: r.template_id, name: r.name || 'Modelo removido', hidden_at: r.hidden_at })) };
  },

  async ensureSystemTemplateExists(): Promise<{ success: boolean; data?: BriefingTemplate; error?: string }> {
    // o modelo de sistema chega com os dados (carga da migracao) e o banco proibe a criacao pela aplicacao
    return { success: true };
  },
};
