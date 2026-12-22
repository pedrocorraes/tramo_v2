import { api } from '../lib/apiClient.ts';

// ============================================================================
// Item 264 (#36): perguntas do questionário aprendidas por escritório E por modelo
// (tabela office_learned_questions, Itens 259/264). Gravar e copiar passam pelas
// funções INVOKER record_learned_questions / copy_learned_questions — as policies
// olq_* decidem quem pode (owner/admin/manager/team gravam; owner/admin/manager apagam).
// ============================================================================

export interface LearnedQuestion {
  id: string;
  template_id: string;
  pergunta: string;
  uses_count: number;
  last_used_at: string;
}

/** Mesma normalização da coluna gerada pergunta_norm (lower(btrim(pergunta))). */
export const normalizeQuestion = (text: string | null | undefined): string =>
  (text || '').trim().toLowerCase();

export const learnedQuestionsService = {
  /** Perguntas aprendidas do escritório num modelo, das mais usadas para as menos usadas. */
  async list(templateId: string): Promise<{ success: boolean; data?: LearnedQuestion[]; error?: string }> {
    const res = await api.get<LearnedQuestion[]>('/api/v1/learned-questions', { template_id: templateId });
    return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error || 'Erro ao carregar perguntas aprendidas.' };
  },

  /** Registra perguntas usadas num briefing do modelo (nova → insere; existente → uses_count + 1). */
  async record(
    templateId: string,
    perguntas: string[],
    briefingId?: string | null,
  ): Promise<{ success: boolean; count?: number; error?: string }> {
    if (!templateId || perguntas.length === 0) return { success: true, count: 0 };
    const res = await api.post<{ count: number }>('/api/v1/learned-questions/record', { template_id: templateId, perguntas, briefing_id: briefingId ?? undefined });
    return res.success ? { success: true, count: res.data?.count ?? 0 } : { success: false, error: res.error || 'Erro ao registrar perguntas aprendidas.' };
  },

  /** Copia as perguntas aprendidas do escritório de um modelo (inclusive de sistema) para um modelo do escritório. */
  async copy(sourceTemplateId: string, targetTemplateId: string): Promise<{ success: boolean; count?: number; error?: string }> {
    const res = await api.post<{ count: number }>('/api/v1/learned-questions/copy', { source_template_id: sourceTemplateId, target_template_id: targetTemplateId });
    return res.success ? { success: true, count: res.data?.count ?? 0 } : { success: false, error: res.error || 'Erro ao copiar perguntas aprendidas.' };
  },

  /** Apaga uma pergunta aprendida (a policy olq_delete_mgr exige owner/admin/manager). */
  async remove(id: string): Promise<{ success: boolean; error?: string }> {
    const res = await api.del(`/api/v1/learned-questions/${id}`);
    if (res.success) return { success: true };
    return { success: false, error: res.status === 403 || res.status === 404 ? 'Sem permissão para apagar esta pergunta.' : (res.error || 'Erro ao apagar a pergunta aprendida.') };
  },
};
