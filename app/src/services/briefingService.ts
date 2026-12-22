import { api } from "../lib/apiClient.ts";
import { humanizeDbMessage } from "../utils/dbRoleMessage.ts";
import type { BriefingVisibility } from "../types/briefingVisibility";

// ============================================================================
// INTERFACES
// ============================================================================

export interface SaveBriefingParams {
  formData: any;
  projectId: string;
  templateId: string | null;
  templateName: string;
  /** Item 264 (#36): snapshot da visibilidade do modelo no momento da criação (nulo = tudo visível). */
  visibility?: BriefingVisibility | null;
  /** Item 3 (12/2026): o título do briefing de origem, na cópia ("Copiar o briefing de outro projeto deste cliente") */
  title?: string | null;
}

export interface BriefingRecord {
  id: string;
  project_id: string;
  office_id: string; // Novo campo
  template_id: string;
  template_name: string;
  /** Item 264 (#36): snapshot da visibilidade do modelo (coluna do Item 259); nulo nos briefings antigos = tudo visível. */
  visibility?: BriefingVisibility | null;
  data: any;
  status: string;
  user_id: string;
  created_at: string;
  updated_at: string;
  title?: string | null;
  /** Item 3 (Bloco 57): o briefing de origem ("Continuação de…") e o nome do projeto dele no momento da cópia */
  continued_from?: string | null;
  continued_from_project_name?: string | null;
  /** só na lista do escritório (getBriefingsByUser): o nome e o cliente do projeto */
  project?: { nome_project?: string | null; client_id?: string | null } | null;
}

// Função auxiliar para validar UUID
const isValidUUID = (uuid: string | null | undefined) => {
  if (!uuid) return false;
  const regex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return regex.test(uuid);
};

// ============================================================================
// SERVICE
// ============================================================================

// Modo API: criar e salvar sao o mesmo POST, so muda o status. O escritorio e o autor vem do token (o corpo com eles e recusado).
const apiSaveBriefing = async (
  params: SaveBriefingParams,
  status: "em_andamento" | "finalizado",
  prefix: string,
): Promise<{ success: boolean; data?: BriefingRecord; error?: string; existingBriefingId?: string }> => {
  const { formData, projectId, templateId, templateName, visibility, title } = params;
  if (!projectId) return { success: false, error: "ID do projeto é obrigatório" };
  if (!formData) return { success: false, error: "Dados do briefing são obrigatórios" };
  const res = await api.post<BriefingRecord>("/api/v1/briefings", {
    project_id: projectId,
    template_id: isValidUUID(templateId) ? templateId : null,
    template_name: templateName,
    visibility: visibility ?? null,
    data: formData,
    status,
    ...(title ? { title } : {}), // Item 3 (12/2026): o título do original, na cópia
  });
  if (res.success) return { success: true, data: res.data };
  // V1-37 (Bloco 24): um briefing por projeto — o banco recusa o segundo; a tela oferece abrir o que já existe
  if (res.code === "briefing_existente") {
    const existing = await api.get<BriefingRecord[]>("/api/v1/briefings", { project_id: projectId });
    const id = existing.success ? existing.data?.[0]?.id : undefined;
    return { success: false, error: "Este projeto já tem um briefing.", existingBriefingId: id };
  }
  return { success: false, error: prefix + (res.error || "") };
};

export const briefingService = {
  /**
   * Item 302 (v1): muda os dados do briefing a partir dos que estão gravados agora — lê, aplica o patch e grava só se ninguém
   * gravou no meio (if_updated_at); se gravou, tenta mais uma vez.
   */
  async patchBriefingData(
    briefingId: string,
    patch: (data: Record<string, unknown>) => Record<string, unknown>,
  ): Promise<{ success: boolean; data?: Record<string, unknown>; error?: string }> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const row = await api.get<BriefingRecord & { updated_at?: string }>(`/api/v1/briefings/${briefingId}`);
      if (!row.success || !row.data) return { success: false, error: row.status === 404 ? "Briefing não encontrado." : row.error };
      const current = (row.data.data && typeof row.data.data === "object" ? row.data.data : {}) as Record<string, unknown>;
      const nextData = patch(current);
      const res = await api.patch(`/api/v1/briefings/${briefingId}`, { data: nextData, if_updated_at: row.data.updated_at ?? "" });
      if (res.success) return { success: true, data: nextData };
      if (res.status !== 404) return { success: false, error: res.error };
    }
    return { success: false, error: "O briefing foi alterado agora. Tente de novo." };
  },

  /** Item 302 (v1): muda o mapa itensProjeto do briefing (os eletros e mobiliário escolhidos no briefing). */
  async patchItensProjeto(
    briefingId: string,
    patch: (map: Record<string, unknown>) => Record<string, unknown>,
  ): Promise<{ success: boolean; map?: Record<string, unknown>; error?: string }> {
    let nextMap: Record<string, unknown> = {};
    const res = await this.patchBriefingData(briefingId, (current) => {
      const map = current.itensProjeto && typeof current.itensProjeto === "object" && !Array.isArray(current.itensProjeto) ? (current.itensProjeto as Record<string, unknown>) : {};
      nextMap = patch(map);
      return { ...current, itensProjeto: nextMap };
    });
    return res.success ? { success: true, map: nextMap } : { success: false, error: res.error };
  },

  /** Item 302 (v1): o mapa itensProjeto do briefing e quando ele foi gravado. */
  async getItensProjeto(briefingId: string): Promise<{ success: boolean; map?: Record<string, unknown>; updatedAt?: string | null; error?: string }> {
    const res = await api.get<BriefingRecord & { updated_at?: string | null }>(`/api/v1/briefings/${briefingId}`);
    if (!res.success || !res.data) return { success: false, error: res.status === 404 ? "Briefing não encontrado." : res.error };
    const raw = (res.data.data as Record<string, unknown> | null)?.itensProjeto;
    return {
      success: true,
      map: raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : undefined,
      updatedAt: res.data.updated_at ?? null,
    };
  },

  /** Item 302 (v1): o briefing do projeto (o mais novo), para a aba Eletros e mobiliário. */
  async getProjectBriefingForItems(projectId: string): Promise<{ success: boolean; data?: { id: string; data: any; visibility: unknown; template_id: string | null } | null; error?: string }> {
    const res = await api.get<(BriefingRecord & { template_id?: string | null; visibility?: unknown; created_at?: string })[]>("/api/v1/briefings", { project_id: projectId });
    if (!res.success) return { success: false, error: res.error };
    const row = [...(res.data || [])].sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")))[0];
    return { success: true, data: row ? { id: row.id, data: row.data, visibility: row.visibility ?? null, template_id: row.template_id ?? null } : null };
  },

  /** O projeto do briefing (null = sem projeto). */
  async getBriefingProjectId(briefingId: string): Promise<{ success: boolean; data?: string | null; error?: string }> {
    const res = await api.get<BriefingRecord & { project_id?: string | null }>(`/api/v1/briefings/${briefingId}`);
    if (!res.success) return { success: false, error: res.error };
    return { success: true, data: res.data?.project_id ?? null };
  },

  async createBriefing(
    params: SaveBriefingParams,
  ): Promise<{ success: boolean; data?: BriefingRecord; error?: string; existingBriefingId?: string }> {
    return apiSaveBriefing(params, "em_andamento", "Erro ao criar briefing: ");
  },

  async saveBriefing(
    params: SaveBriefingParams,
  ): Promise<{ success: boolean; data?: BriefingRecord; error?: string; existingBriefingId?: string }> {
    return apiSaveBriefing(params, "finalizado", "Erro ao salvar briefing: ");
  },

  async getBriefingsByUser(): Promise<{
    success: boolean;
    data?: BriefingRecord[];
    error?: string;
  }> {
    // a lista do escritorio ja vem com o nome e o cliente do projeto (project: { nome_project, client_id }; o cliente: Item 3)
    const res = await api.get<BriefingRecord[]>("/api/v1/briefings");
    return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error };
  },

  // Item 271.25 (sobra 5): dados da impressão (projeto, cliente e marca do escritório) — antes a tela lia direto
  async getPrintContext(briefingId: string): Promise<{
    success: boolean;
    data?: { briefing: BriefingRecord; project: any | null; client: any | null; office: { name?: string | null; logo_url?: string | null; primary_color?: string | null } | null };
    error?: string;
  }> {
    const res = await api.get<{ briefing: BriefingRecord; project: any | null; client: any | null; office: { name?: string | null; logo_url?: string | null; primary_color?: string | null } | null }>(`/api/v1/briefings/${briefingId}/print-context`);
    return res.success ? { success: true, data: res.data } : { success: false, error: res.status === 404 ? "Briefing não encontrado" : res.error };
  },

  /**
   * Item 3 (Bloco 57): copia o briefing de outro projeto do MESMO cliente pela função do banco continue_briefing (cópia
   * exata, sem data.itensProjeto, em andamento, com a ligação). `existing` = o projeto já tem briefing.
   */
  async continueBriefing(
    sourceBriefingId: string,
    targetProjectId: string,
  ): Promise<{ success: boolean; id?: string; error?: string; missing?: boolean; existing?: boolean }> {
    const res = await api.post<{ id: string }>("/api/v1/briefings/continue", { source_briefing_id: sourceBriefingId, target_project_id: targetProjectId });
    if (res.success && res.data?.id) return { success: true, id: res.data.id };
    if (res.success) return { success: false, error: "Não foi possível copiar o briefing." };
    const existing = res.status === 409 || res.code === "briefing_existente";
    return { success: false, existing, error: humanizeDbMessage(res.error) };
  },

  /**
   * Item 3 (Bloco 57): a ligação de um briefing — de onde veio (o projeto do briefing de origem, se quem lê o alcança; senão
   * só o nome guardado) e onde continua (os briefings copiados dele). Se a leitura falhar, nada (é só informação).
   */
  async getBriefingLinks(
    briefing: Pick<BriefingRecord, "id" | "continued_from" | "continued_from_project_name">,
  ): Promise<{ origem: { projectId: string | null; nome: string; status: string | null } | null; continuacoes: { projectId: string; nome: string; status: string | null }[] }> {
    type Links = { origem: { projectId: string | null; nome: string; status: string | null } | null; continuacoes: { projectId: string; nome: string; status: string | null }[] };
    const res = await api.get<Links>(`/api/v1/briefings/${briefing.id}/links`);
    if (res.success && res.data) return { origem: res.data.origem ?? null, continuacoes: res.data.continuacoes || [] };
    const origem = briefing.continued_from || briefing.continued_from_project_name
      ? { projectId: null, nome: briefing.continued_from_project_name || "outro projeto", status: null }
      : null;
    return { origem, continuacoes: [] };
  },

  async getBriefingById(
    briefingId: string,
  ): Promise<{ success: boolean; data?: BriefingRecord; error?: string }> {
    const res = await api.get<BriefingRecord>(`/api/v1/briefings/${briefingId}`);
    return res.success ? { success: true, data: res.data } : { success: false, error: res.error };
  },

  /**
   * Item 264 (#36): marca o briefing como "finalizado" (o BriefingForm.handleSave fazia o UPDATE direto —
   * regra 4 do CLAUDE.md). Sempre filtrado pelo escritório (regra 7).
   */
  async finalizeBriefing(
    briefingId: string,
  ): Promise<{ success: boolean; error?: string }> {
    const res = await api.post(`/api/v1/briefings/${briefingId}/finalize`);
    return res.success ? { success: true } : { success: false, error: res.error };
  },

  async updateBriefing(
    briefingId: string,
    formData: any,
  ): Promise<{ success: boolean; data?: BriefingRecord; error?: string }> {
    const res = await api.patch<BriefingRecord>(`/api/v1/briefings/${briefingId}`, { data: formData?.formData || formData });
    return res.success ? { success: true, data: res.data } : { success: false, error: "Erro ao atualizar briefing: " + (res.error || "") };
  },

  async deleteBriefing(
    briefingId: string,
  ): Promise<{ success: boolean; error?: string }> {
    const res = await api.del(`/api/v1/briefings/${briefingId}`);
    return res.success ? { success: true } : { success: false, error: res.error };
  },

  async getBriefingsByProject(
    projectId: string,
  ): Promise<{ success: boolean; data?: BriefingRecord[]; error?: string }> {
    const res = await api.get<BriefingRecord[]>("/api/v1/briefings", { project_id: projectId });
    return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error };
  },

  async duplicateBriefing(
    briefingId: string,
  ): Promise<{ success: boolean; data?: BriefingRecord; error?: string }> {
    const res = await api.post<BriefingRecord>(`/api/v1/briefings/${briefingId}/duplicate`);
    return res.success ? { success: true, data: res.data } : { success: false, error: res.error };
  },
};
