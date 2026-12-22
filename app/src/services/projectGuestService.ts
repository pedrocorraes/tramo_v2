import { api } from "../lib/apiClient.ts";

// ============================================================================
// INTERFACES
// ============================================================================

export interface ProjectGuest {
  id: string;
  office_id: string;
  project_id: string;
  email: string;
  name: string;
  access_level: "client" | "builder";
  status: "pending" | "active" | "revoked";
  invite_token?: string;
  user_id?: string | null;
  invited_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface GuestProjectSummary {
  id: string;
  project_id: string;
  office_id: string;
  access_level: "client" | "builder";
  project_name: string;
  office_name: string;
  office_logo_url: string | null;
  primary_color: string | null;
}

export interface InviteDetails {
  // A API nao devolve ids de convite, projeto nem escritorio a quem nao esta logado
  id?: string;
  project_id?: string;
  project_name: string;
  office_id?: string;
  office_name?: string;
  guest_name: string;
  guest_email: string;
  access_level: "client" | "builder";
  status: string;
  /** Item 256: prazo do convite (nulo = sem prazo) e se já venceu — a página mostra "expirado" sem chamar claim_invite. */
  expires_at?: string | null;
  is_expired?: boolean;
}

/** Item 263 (#37, F4): atas e briefings da aba Documentos do portal (só o cliente lê — RLS do Item 257). */
export interface GuestMeeting {
  id: string;
  title: string;
  date: string;
  content: string;
}

export interface GuestBriefing {
  id: string;
  template_name: string;
  created_at: string;
  /** Item 3 (Bloco 57): o nome do projeto de origem, no briefing copiado ("Continuação do briefing de [nome]"); vem na lista
   *  dos documentos (GET /guest/projects/:id/documents) — o convidado não lê o outro projeto */
  continued_from_project_name?: string | null;
}

/** Item 300 (R4-32): o briefing inteiro para a leitura no portal (o olho do briefing) */
export interface GuestBriefingFull extends GuestBriefing {
  updated_at: string | null;
  status: string | null;
  data: any;
  visibility: unknown;
}

/** Item 263 (#37): autor de nota do diário de obra — convidado (client/builder) ou equipe (team). */
export type ProjectAuthorKind = "client" | "builder" | "team";

export interface ProjectAuthor {
  user_id: string;
  name: string;
  kind: ProjectAuthorKind;
}

export type CreateGuestParams = {
  project_id: string;
  office_id: string;
  email: string;
  name: string;
  access_level: "client" | "builder";
};

// Item 276.5 (E8, regra 4): os limites por projeto vêm do catálogo de planos, passados pela tela
// (usePlan().limit('max_guests_client' / 'max_guests_builder')) — o serviço não consulta o plano e não tem constante.
export interface GuestLimits {
  client: number;
  builder: number;
}

const limitMessage = (level: "client" | "builder", limit: number): string =>
  level === "client"
    ? `Este projeto já atingiu o limite de ${limit} ${limit === 1 ? "convidado" : "convidados"} do tipo Cliente.`
    : `Este projeto já atingiu o limite de ${limit} ${limit === 1 ? "convidado" : "convidados"} do tipo Construtor.`;

// ============================================================================
// SERVICE
// ============================================================================

export const projectGuestService = {
  /**
   * List all guests for a project (all statuses).
   * The RLS "Team members can manage project guests" policy scopes this to the
   * caller's office automatically.
   */
  async listByProject(
    projectId: string,
  ): Promise<{ success: boolean; data?: ProjectGuest[]; error?: string }> {
    // owner/admin/manager; todos os status, com o invite_token (o link e /invite/{token}); o mais novo primeiro
    const res = await api.get<ProjectGuest[]>("/api/v1/project-guests", { project_id: projectId });
    return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error || "Erro ao listar convidados." };
  },

  /**
   * Invite a new guest to a project.
   *
   * Business rules enforced before insert:
   *   - at most `limits.client` guests with access_level='client' (status != 'revoked')
   *   - at most `limits.builder` guests with access_level='builder' (status != 'revoked')
   *
   * Error handling:
   *   - VIP limit exceeded → friendly message
   *   - Unique constraint (23505) → email already invited
   */
  async invite(params: CreateGuestParams, limits: GuestLimits): Promise<{
    success: boolean;
    data?: ProjectGuest;
    invite_token?: string;
    error?: string;
  }> {
    // limite por tipo, e-mail em minusculas, escritorio e quem convidou: tudo no servidor (contagem com trava, sem corrida);
    // office_id nao vai no corpo (400). O texto do limite continua o da tela (vem do plano passado em `limits`)
    const res = await api.post<ProjectGuest>("/api/v1/project-guests", {
      project_id: params.project_id,
      email: params.email.trim().toLowerCase(),
      name: params.name.trim(),
      access_level: params.access_level,
    });
    if (res.success && res.data) return { success: true, data: res.data, invite_token: res.data.invite_token };
    if (res.code === "GUEST-LIMIT") return { success: false, error: limitMessage(params.access_level, limits[params.access_level]) };
    if (res.code === "GUEST-DUPLICATE") {
      return {
        success: false,
        error:
          "Este e-mail já tem um convite neste projeto (pendente, ativo ou revogado). Se foi revogado, use \"Reativar\" na lista.",
      };
    }
    return { success: false, error: res.error || "Erro ao convidar." };
  },

  /**
   * Item 271.9 (BUG-27): reativa um convidado revogado — volta a 'active' (quem já tem conta) ou a 'pending'
   * (o link antigo volta a valer por mais 14 dias — Item 256). Respeita o limite por tipo, como o convite.
   */
  async reactivateGuest(guestId: string, _limits: GuestLimits): Promise<{ success: boolean; error?: string }> {
    // volta a active (quem ja aceitou) ou a pending com mais 14 dias; o limite e conferido pelo gatilho (GUEST-LIMIT, mensagem do banco)
    const res = await api.post(`/api/v1/project-guests/${guestId}/reactivate`);
    if (res.success) return { success: true };
    if (res.status === 404) return { success: false, error: "Convite não encontrado." };
    return { success: false, error: res.error || "Erro ao reativar." };
  },

  /**
   * Revoke a guest invite (set status = 'revoked').
   * The team's RLS policy (office_id match) guards this write.
   */
  async revokeGuest(
    guestId: string,
  ): Promise<{ success: boolean; error?: string }> {
    // tira o acesso na hora
    const res = await api.post(`/api/v1/project-guests/${guestId}/revoke`);
    if (res.success) return { success: true };
    if (res.status === 404) return { success: false, error: "Convite não encontrado." };
    return { success: false, error: res.error || "Erro ao revogar acesso." };
  },

  /**
   * Build the shareable magic-link URL from an invite token.
   * This runs entirely client-side — no DB call needed.
   */
  getMagicLink(inviteToken: string): string {
    return `${window.location.origin}/invite/${inviteToken}`;
  },

  /**
   * Call the SECURITY DEFINER RPC `get_invite_details`.
   * Safe for unauthenticated (anon) callers — token is the only credential.
   * Returns null if the token is invalid / already claimed.
   */
  async getInviteDetails(
    token: string,
  ): Promise<{ success: boolean; data?: InviteDetails; error?: string }> {
    // publica: o token do link e a credencial. 404/410 trazem a mensagem clara (INVITE-NOT-FOUND, INVITE-REVOKED)
    const res = await api.publicGet<InviteDetails>(`/api/v1/invites/${encodeURIComponent(token)}`);
    if (!res.success || !res.data) return { success: false, error: res.error || "Convite inválido ou já utilizado." };
    return { success: true, data: res.data };
  },

  /**
   * Call the SECURITY DEFINER RPC `claim_invite`.
   * Must be called while authenticated. Returns true if the claim succeeded.
   */
  async claimInvite(
    token: string,
  ): Promise<{ success: boolean; claimed: boolean; error?: string }> {
    // cada recusa traz codigo e mensagem (INVITE-EXPIRED, INVITE-EMAIL-MISMATCH, INVITE-EMAIL-UNVERIFIED...): a tela mostra o texto como veio
    const res = await api.post<{ claimed?: boolean }>(`/api/v1/invites/${encodeURIComponent(token)}/claim`);
    if (!res.success) return { success: false, claimed: false, error: res.error || "Erro ao aceitar convite." };
    return { success: true, claimed: !!res.data?.claimed };
  },

  /**
   * Find the active guest record for a given user ID.
   * IMPORTANT: userId must be passed explicitly by the caller (e.g. AuthContext).
   * This method MUST NOT look up the session (getUser/getSession-style calls) internally
   * — doing so inside the auth initialization pipeline causes a silent Promise deadlock.
   */
  async getMyActiveGuestRecord(
    _userId: string,
  ): Promise<{ success: boolean; data?: ProjectGuest | null; error?: string }> {
    // a pessoa vem do token (userId nao e usado); o acesso ativo mais recente, sem o link do convite, ou null
    const res = await api.get<ProjectGuest | null>("/api/v1/guest/me");
    return res.success ? { success: true, data: res.data ?? null } : { success: false, error: res.error || "Erro." };
  },

  async listMyActiveGuestProjects(
    _userId: string,
  ): Promise<{
    success: boolean;
    data?: GuestProjectSummary[];
    error?: string;
  }> {
    // projeto, escritorio, logo e cor de cada acesso ativo numa consulta so
    const res = await api.get<GuestProjectSummary[]>("/api/v1/guest/projects");
    return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error || "Erro ao listar projetos." };
  },

  async getMyActiveGuestProject(
    _userId: string,
    projectId: string,
  ): Promise<{
    success: boolean;
    data?: GuestProjectSummary | null;
    error?: string;
  }> {
    // 200 com null quando a pessoa nao e convidada daquele projeto (o front espera null, nao erro)
    const res = await api.get<GuestProjectSummary | null>(`/api/v1/guest/projects/${projectId}`);
    return res.success ? { success: true, data: res.data ?? null } : { success: false, error: res.error || "Erro ao validar acesso ao projeto." };
  },

  /**
   * Item 263 (#37): nome e tipo dos autores das notas do diário de obra de um projeto
   * (convidados ativos e equipe com nota), pela função definer `project_guest_authors`.
   * O banco só responde a membro do escritório dono ou a convidado ativo do projeto; nunca devolve e-mail.
   */
  async getProjectAuthors(
    projectId: string,
  ): Promise<{ success: boolean; data?: ProjectAuthor[]; error?: string }> {
    // equipe e convidado ativo; nunca devolve e-mail
    const res = await api.get<ProjectAuthor[]>("/api/v1/construction/authors", { project_id: projectId });
    return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error || "Erro ao carregar autores do projeto." };
  },

  /**
   * Item 263 (#37, F4): atas e briefings do projeto para a aba Documentos do portal — mesmas consultas que o
   * GuestProjectView fazia direto (regra 4 do CLAUDE.md). As duas listas são independentes: se uma falhar,
   * a outra ainda volta (comportamento de antes).
   */
  async getGuestDocuments(projectId: string): Promise<{
    success: boolean;
    meetings: GuestMeeting[];
    briefings: GuestBriefing[];
    error?: string;
  }> {
    // so o cliente le (a RLS); o construtor e quem nao e convidado recebem listas vazias
    const res = await api.get<{ meetings: GuestMeeting[]; briefings: GuestBriefing[] }>(`/api/v1/guest/projects/${projectId}/documents`);
    if (!res.success) {
      console.error("projectGuestService.getGuestDocuments:", res.error);
      return { success: false, meetings: [], briefings: [], error: res.error || "Erro ao carregar documentos." };
    }
    return { success: true, meetings: res.data?.meetings || [], briefings: res.data?.briefings || [] };
  },

  /** Item 300 (R4-32): um briefing do projeto para a leitura do cliente no portal (RLS: convidado `client` ativo) */
  async getGuestBriefing(
    projectId: string,
    briefingId: string,
  ): Promise<{ success: true; data: GuestBriefingFull } | { success: false; error: string }> {
    const res = await api.get<GuestBriefingFull>(`/api/v1/guest/projects/${projectId}/briefings/${briefingId}`);
    if (!res.success || !res.data) {
      if (res.status === 404) return { success: false, error: "Briefing não encontrado." };
      console.error("projectGuestService.getGuestBriefing:", res.error);
      return { success: false, error: res.error || "Não foi possível abrir o briefing." };
    }
    return { success: true, data: res.data };
  },
};
