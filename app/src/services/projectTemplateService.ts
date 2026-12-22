import { api } from "../lib/apiClient.ts";
import { asPostgrest } from "../lib/serviceResult.ts";

export interface ProjectTemplate {
  id: string;
  name: string;
  description: string;
  is_system: boolean;
  created_at: string;
  user_id?: string;
}

export interface TemplateColumn {
  id: string;
  template_id: string;
  title: string;
  order_index: number;
}

export interface TemplateTask {
  id: string;
  template_column_id: string;
  content: string;
  order_index: number;
}

export interface TemplateTaskChecklist {
  id: string;
  template_task_id: string;
  content: string;
  order_index: number;
}

// Modo API: nome, descricao, ordem e titulo das fases (as existentes pelo id; as novas sem id) gravam JUNTOS no PUT /structure, numa transacao.
// O editor chama upsertColumnsRaw (as que ja existem) e depois insertColumnsRaw (as novas) com o order_index visual de cada uma: aqui as duas
// chamadas montam a lista final na ordem da tela.
interface ApiStructure {
  template: { id: string; name: string; description: string | null };
  columns: { id: string; title: string; order_index: number }[];
}

const apiPutColumns = async (templateId: string, build: (current: ApiStructure['columns']) => { id?: string; title: string }[]) => {
  const cur = await api.get<ApiStructure>(`/api/v1/project-templates/${templateId}/structure`);
  if (!cur.success || !cur.data) return asPostgrest(cur);
  const current = [...cur.data.columns].sort((a, b) => a.order_index - b.order_index);
  const columns = build(current);
  const res = await api.put(`/api/v1/project-templates/${templateId}/structure`, {
    name: cur.data.template.name,
    description: cur.data.template.description ?? '',
    columns,
  });
  return asPostgrest(res);
};

export const projectTemplateService = {
  // Item 275.8 (H do 274.14): gravações que as telas faziam direto no banco — a MESMA chamada e a MESMA resposta
  // ({ data, error }) de antes; quem chama trata o resultado como já tratava (sem mudar comportamento).
  deleteColumnRaw(columnId: string): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    // a fase leva as tarefas dela junto (a tela ja avisa)
    return api.del(`/api/v1/project-template-columns/${columnId}`).then(asPostgrest);
  },
  insertColumnRaw(row: Record<string, unknown>): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    // entra no fim da lista (o order_index vem do servidor; "Geral" e reservada: 422 VAL-RESERVED)
    return api.post(`/api/v1/project-templates/${row.template_id}/columns`, { title: row.title }).then(asPostgrest);
  },
  upsertColumnsRaw(rows: Record<string, unknown>[]): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    // as fases que ja existem: titulo e ordem (pela ordem visual das linhas). Nao apaga fase que ficou de fora
    const templateId = String(rows[0]?.template_id || '');
    if (!templateId) return Promise.resolve({ data: null, error: null });
    const ordered = [...rows].sort((a, b) => Number(a.order_index) - Number(b.order_index));
    return apiPutColumns(templateId, (current) => {
      const wanted = new Set(ordered.map((r) => String(r.id)));
      // as que a tela nao mandou (nao mudaram) ficam depois, na ordem em que estavam
      return [...ordered.map((r) => ({ id: String(r.id), title: String(r.title) })), ...current.filter((c) => !wanted.has(c.id)).map((c) => ({ id: c.id, title: c.title }))];
    });
  },
  insertColumnsRaw(rows: Record<string, unknown>[]): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    // as fases novas entram na POSICAO visual que tem na tela (order_index), entre as que ja existem
    const templateId = String(rows[0]?.template_id || '');
    if (!templateId) return Promise.resolve({ data: null, error: null });
    const fresh = [...rows].sort((a, b) => Number(a.order_index) - Number(b.order_index));
    return apiPutColumns(templateId, (current) => {
      const total = current.length + fresh.length;
      const byPos = new Map(fresh.map((r) => [Number(r.order_index), String(r.title)]));
      const out: { id?: string; title: string }[] = [];
      const queue = [...current];
      const leftovers = fresh.filter((r) => !(Number(r.order_index) >= 0 && Number(r.order_index) < total));
      for (let pos = 0; pos < total; pos++) {
        if (byPos.has(pos)) out.push({ title: byPos.get(pos) as string });
        else {
          const next = queue.shift();
          if (next) out.push({ id: next.id, title: next.title });
        }
      }
      queue.forEach((c) => out.push({ id: c.id, title: c.title }));
      leftovers.forEach((r) => out.push({ title: String(r.title) }));
      return out;
    });
  },
  deleteTemplateTaskRaw(taskId: string): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    return api.del(`/api/v1/project-template-tasks/${taskId}`).then(asPostgrest);
  },
  updateTemplateTaskRaw(taskId: string, fields: Record<string, unknown>): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    // content, description, estimated_hours, order_index e template_column_id (mover so para fase do MESMO modelo)
    return api.patch(`/api/v1/project-template-tasks/${taskId}`, fields).then(asPostgrest);
  },
  insertTemplateTaskRaw(row: Record<string, unknown>): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    // entra no fim da fase (o order_index e do servidor)
    return api.post(`/api/v1/project-template-columns/${row.template_column_id}/tasks`, {
      content: row.content,
      description: row.description ?? undefined,
      estimated_hours: row.estimated_hours ?? undefined,
    }).then(asPostgrest);
  },
  deleteTemplateTaskChecklistRaw(templateTaskId: string): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    return api.put(`/api/v1/project-template-tasks/${templateTaskId}/checklist`, { items: [] }).then(asPostgrest);
  },
  insertTemplateTaskChecklistRaw(rows: Record<string, unknown>[]): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    // o servidor SUBSTITUI os itens (a ordem e a da lista)
    const taskId = String(rows[0]?.template_task_id || '');
    if (!taskId) return Promise.resolve({ data: null, error: null });
    const items = [...rows].sort((a, b) => Number(a.order_index) - Number(b.order_index)).map((r) => String(r.content));
    return api.put(`/api/v1/project-template-tasks/${taskId}/checklist`, { items }).then(asPostgrest);
  },
  /** Editor de modelos: o modelo, as fases e as tarefas (cada uma com `project_template_task_checklists: [{ count }]`, o formato que a tela le). `tasksOnly` pula o modelo (recarregar so as tarefas). */
  /** As fases de um modelo (id, titulo, ordem), por ordem — a matriz do Pipeline. */
  async getTemplateColumns(templateId: string): Promise<Array<{ id: string; title: string; order_index: number }>> {
    const res = await projectTemplateService.getEditorData(templateId);
    return res.success && res.data ? res.data.columns : [];
  },
  async getEditorData(templateId: string, _opts: { tasksOnly?: boolean } = {}): Promise<{ success: boolean; data?: { template: any; columns: any[]; tasks: any[] }; error?: string }> {
    const res = await api.get<any>(`/api/v1/project-templates/${templateId}/structure`);
    if (!res.success || !res.data) return { success: false, error: res.error };
    const cols: any[] = res.data.columns || [];
    const tasks = cols.flatMap((c: any) => (c.tasks || []).map((k: any) => ({ ...k, template_column_id: k.template_column_id ?? c.id, project_template_task_checklists: [{ count: Number(k.checklist_count || 0) }] })));
    return { success: true, data: { template: res.data.template ?? null, columns: cols.map(({ id, title, order_index }: any) => ({ id, title, order_index })), tasks } };
  },
  /** Proximo `order_index` de fase do modelo. No modo API o servidor poe a fase nova no fim da lista (devolve 0, o valor nao e enviado). */
  async getNextColumnOrder(_templateId: string): Promise<number> {
    return 0;
  },
  /** Proximo `order_index` de tarefa na fase do modelo. No modo API o servidor poe a tarefa nova no fim da fase (devolve 0, o valor nao e enviado). */
  async getNextTemplateTaskOrder(_templateColumnId: string): Promise<number> {
    return 0;
  },
  /** A lista de Modelos: todos, com os titulos das fases de cada um (`real_columns`). */
  async getTemplatesWithColumns(): Promise<Array<ProjectTemplate & { real_columns: string[] }>> {
    const templates = await projectTemplateService.getTemplates();
    return templates.map((t: any) => ({ ...t, real_columns: t.real_columns || [] }));
  },
  createTemplateRaw(row: Record<string, unknown>): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    // sempre do escritorio e nunca de sistema (user_id, office_id e is_system no corpo dariam 400)
    return api.post('/api/v1/project-templates', { name: row.name, description: row.description ?? undefined }).then(asPostgrest);
  },

  /**
   * Get all templates
   */
  // Item 271 rev (271.6): nomes de modelos por id — inclui modelos de sistema OCULTOS pelo escritório (getTemplates
  // os esconde), para o gráfico "por modelo" de Métricas não mostrar "Sem template" num projeto com modelo oculto
  async getTemplateNamesByIds(ids: string[]): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    const clean = Array.from(new Set(ids.filter(Boolean)));
    if (clean.length === 0) return map;
    // inclui modelo OCULTO e deixa de fora o que o escritorio nao ve
    for (let i = 0; i < clean.length; i += 100) {
      const res = await api.get<Record<string, string>>('/api/v1/project-templates/names', { ids: clean.slice(i, i + 100).join(',') });
      if (!res.success) {
        console.error("❌ [projectTemplateService] getTemplateNamesByIds:", res.error);
        return map;
      }
      Object.entries(res.data || {}).forEach(([id, name]) => map.set(id, name));
    }
    return map;
  },

  async getTemplates(): Promise<ProjectTemplate[]> {
    // tela de Modelos: todos, sistema primeiro, sem os que o escritorio ocultou
    const res = await api.get<ProjectTemplate[]>('/api/v1/project-templates', { manage: 1 });
    if (!res.success) throw new Error(res.error);
    return res.data || [];
  },

  /**
   * Oculta um template de sistema para o escritório do usuário atual
   * (office_hidden_templates) — reversível via unhideTemplate.
   */
  async hideTemplate(
    templateId: string,
  ): Promise<{ success: boolean; error?: string }> {
    const res = await api.put(`/api/v1/project-templates/${templateId}/hidden`);
    return res.success ? { success: true } : { success: false, error: res.error };
  },

  /**
   * Restaura (deixa de ocultar) um template de sistema para o escritório
   * do usuário atual.
   */
  async unhideTemplate(
    templateId: string,
  ): Promise<{ success: boolean; error?: string }> {
    const res = await api.del(`/api/v1/project-templates/${templateId}/hidden`);
    return res.success ? { success: true } : { success: false, error: res.error };
  },

  /**
   * Lista os templates ocultos pelo escritório do usuário atual, com nome
   * e data de ocultação — usado na tela "Modelos ocultos".
   */
  async getHiddenTemplates(): Promise<{
    success: boolean;
    data?: { template_id: string; name: string; hidden_at: string }[];
    error?: string;
  }> {
    const res = await api.get<{ template_id: string; name: string | null; hidden_at: string }[]>('/api/v1/project-templates/hidden');
    if (!res.success) return { success: false, error: res.error };
    return { success: true, data: (res.data || []).map((r) => ({ template_id: r.template_id, name: r.name || 'Template removido', hidden_at: r.hidden_at })) };
  },

  /**
   * Get template by ID
   */
  async getTemplateById(id: string): Promise<ProjectTemplate | null> {
    const res = await api.get<ProjectTemplate>(`/api/v1/project-templates/${id}`);
    if (!res.success) throw new Error(res.error);
    return res.data ?? null;
  },

  /**
   * Delete template
   */
  // Item 274.10: nome e descrição do modelo pelo serviço (antes a tela gravava direto, sem ler o erro — A11/G8 da
  // varredura); filtrado pelo escritório; 0 linhas = o banco não deixou (modelo de sistema ou de outro escritório)
  async updateTemplateInfo(id: string, info: { name: string; description: string }): Promise<{ success: boolean; error?: string }> {
    const res = await api.patch(`/api/v1/project-templates/${id}`, { name: info.name.trim(), description: info.description.trim() });
    if (res.success) return { success: true };
    return { success: false, error: res.status === 403 || res.status === 404 ? "Este modelo não pode ser alterado (modelo de sistema ou de outro escritório)." : (res.error || "Erro ao salvar o modelo") };
  },

  // Item 274.8: devolve o resultado (antes lançava erro e a tela ignorava); filtrado pelo escritório (regra 7);
  // 0 linhas = o banco não deixou (modelo de sistema ou de outro escritório)
  async deleteTemplate(id: string): Promise<{ success: boolean; error?: string }> {
    const res = await api.del(`/api/v1/project-templates/${id}`);
    if (res.success) return { success: true };
    if (res.code === 'TEMPLATE-IN-USE') return { success: false, error: "Este modelo está em uso por projetos e não pode ser excluído." };
    if (res.status === 403 || res.status === 404) return { success: false, error: "Este modelo não pode ser excluído (modelo de sistema ou de outro escritório)." };
    return { success: false, error: res.error || "Erro ao excluir o modelo" };
  },

  /**
   * Get checklist items for a template task
   */
  async getTaskChecklist(
    taskId: string,
  ): Promise<{
    success: boolean;
    data?: TemplateTaskChecklist[];
    error?: string;
  }> {
    const res = await api.get<TemplateTaskChecklist[]>(`/api/v1/project-template-tasks/${taskId}/checklist`);
    return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error };
  },

  /**
   * Sync checklist items for a task (delete all and recreate)
   */
  async syncTaskChecklist(
    taskId: string,
    items: { content: string; order_index: number }[],
  ): Promise<{ success: boolean; error?: string }> {
    // os itens sao SUBSTITUIDOS numa transacao so (a ordem e a da lista)
    const sorted = [...items].sort((a, b) => a.order_index - b.order_index).map((i) => i.content);
    const res = await api.put(`/api/v1/project-template-tasks/${taskId}/checklist`, { items: sorted });
    return res.success ? { success: true } : { success: false, error: res.error };
  },

  /**
   * Duplicate a template with all its columns, tasks, and checklists
   * Aceita newName para nomear a cópia corretamente
   */
  async duplicateTemplate(
    originalId: string,
    newName: string,
  ): Promise<{ success: boolean; data?: ProjectTemplate; error?: string }> {
    // o modelo INTEIRO numa transacao (fases, tarefas e checklists, agora com a descricao e as horas estimadas das tarefas); pode copiar modelo de sistema
    const res = await api.post<ProjectTemplate>(`/api/v1/project-templates/${originalId}/duplicate`, { name: newName });
    if (!res.success) {
      console.error("Error duplicating template:", res.error);
      return { success: false, error: res.error };
    }
    return { success: true, data: res.data };
  },
};
