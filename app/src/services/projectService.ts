import { api } from '../lib/apiClient.ts';
import { proposalTasksService } from './proposalTasksService.ts';
import { asPostgrest } from '../lib/serviceResult.ts';

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

// ============================================================================
// INTERFACES
// ============================================================================

export interface ProjectTemplate {
  id: string;
  name: string;
  description: string;
  created_at: string;
}

export interface SaveProjectParams {
  title?: string;
  nomeProject?: string;
  nome_project?: string;
  clienteId?: string;
  categoriaId?: string;
  tipoProject?: string;
  status?: string;
  stage?: string;            // Etapa CRM (linha do tempo) — independente do status de produção
  observacoesContratante?: string;
  teamMembers?: any[];
  pets?: any[];
  enderecoObra?: any;
  /** Item 271.16 (#58): data de início (AAAA-MM-DD da tela); vazio/nulo limpa */
  startDate?: string | null;
  progress?: number;
  budget?: number;
  templateId?: string;
  current_column_id?: string;
  template_id?: string;
  client_id?: string;
  category_id?: string;
}

// Modo API: a lista e o detalhe trazem `client` e `category`; a tela le tambem `cliente`, `categoria`, `cliente_id`, `categoria_id` e `nome_project`
const shapeApiProject = (p: any): any => ({
  ...p,
  title: p.title || p.nome_project,
  nome_project: p.title || p.nome_project,
  client_id: p.client_id || p.cliente_id,
  cliente_id: p.client_id || p.cliente_id,
  category_id: p.category_id || p.categoria_id,
  categoria_id: p.category_id || p.categoria_id,
  client: p.client ?? undefined,
  cliente: p.client ?? undefined,
  categoria: p.category ?? undefined,
});

// ============================================================================
// PROJECT SERVICE
// ============================================================================

export const projectService = {
  // Item 275.8 (H do 274.14): gravações que as telas faziam direto no banco — a MESMA chamada e a MESMA resposta
  // ({ data, error }) de antes; quem chama trata o resultado como já tratava (sem mudar comportamento).
  setArchivedRaw(projectId: string, _officeId: string | null, archived: boolean): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    return api.patch(`/api/v1/projects/${projectId}`, { archived }).then(asPostgrest);
  },

  // --- 1. CREATE PROJECT ---
  async createProject(params: SaveProjectParams): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
      const projectTitle = params.title || params.nomeProject;
      const clienteId = params.clienteId || params.client_id;
      const categoriaId = params.categoriaId || params.category_id;
      const templateId = params.templateId || params.template_id;

      const { observacoesContratante, budget = 0 } = params;
      // Item 266 (R1, D1): o projeto nasce com o status recebido (padrão 'Em Andamento'; a Proposta Rápida
      // manda 'Proposta') e com o progresso vazio (NULL) — quem calcula é o banco, pelas tarefas fora da Geral
      const status = params.status?.trim() || 'Em Andamento';

      if (!projectTitle?.trim()) return { success: false, error: 'Project name is required' };
      if (!clienteId) return { success: false, error: 'Client is required' };

      // UMA transacao no servidor: projeto, data de inicio (meia-noite no fuso do escritorio), margem esperada, fases/tarefas/checklists do modelo
      // (ou so a Geral) e, depois, as categorias financeiras categoria / cliente / PROJETO. Cliente, categoria ou modelo de outro escritorio sao recusados
      const res = await api.post<any>('/api/v1/projects', {
        title: projectTitle.trim(),
        client_id: clienteId,
        category_id: categoriaId || undefined,
        template_id: templateId || undefined,
        status,
        budget,
        observacoes_contratante: observacoesContratante || undefined,
        start_date: params.startDate || undefined,
      });
      if (res.success) return { success: true, data: res.data };
      if (res.status === 422 || res.status === 404) return { success: false, error: 'O cliente, a categoria ou o modelo escolhido não existe mais. Recarregue a lista e tente de novo.' };
      if (res.status === 403) return { success: false, error: res.error };
      return { success: false, error: 'Não foi possível criar o projeto: ' + res.error };
    } catch (error: any) {
      console.error('Unexpected error:', error);
      return { success: false, error: error.message };
    }
  },

  // --- NOVA FUNÇÃO: ADICIONAR TEMPLATE (USADA NA CRIAÇÃO E NO DETALHE) ---
  // Item 271.14 (#56): já existe projeto (não arquivado) com esse nome no escritório? Comparação sem caixa (ilike);
  // o índice único no banco fica como proposta registrada, não aplicada.
  async titleExists(title: string, excludeProjectId?: string): Promise<{ success: boolean; exists?: boolean; error?: string }> {
    if (!title.trim()) return { success: true, exists: false };
    const res = await api.get<{ exists: boolean }>('/api/v1/project-lookups/title-exists', { title: title.trim(), exclude_id: excludeProjectId || undefined });
    return res.success ? { success: true, exists: !!res.data?.exists } : { success: false, error: res.error };
  },

  async addTemplateToProject(projectId: string, templateId: string) {
    // fases, tarefas e checklists do modelo numa transacao so (a Geral existente vai para o fim); falhando, nada fica pela metade
    const res = await api.post(`/api/v1/projects/${projectId}/apply-template`, { template_id: templateId });
    return res.success ? { success: true } : { success: false, error: res.error };
  },

  // --- 2. LIST PROJECTS ---
  async getProjectsByUser({ includeLost = false }: { includeLost?: boolean } = {}): Promise<{ success: boolean; data?: any[]; error?: string }> {
    // team e member ja recebem so os projetos da equipe e nunca proposta aberta (nao filtrar de novo)
    const res = await api.get<any[]>('/api/v1/projects', includeLost ? { include_lost: true } : undefined);
    return res.success ? { success: true, data: (res.data || []).map(shapeApiProject) } : { success: false, error: res.error };
  },

  // --- 3. UPDATE PROJECT ---
  async updateProject(projectId: string, updates: Partial<SaveProjectParams>): Promise<{ success: boolean; data?: any; error?: string }> {
    const body: Record<string, unknown> = {};
    const title = updates.title ?? updates.nomeProject ?? updates.nome_project;
    if (title !== undefined) body.title = title; // o servidor espelha em title e nome_project
    const clientId = updates.clienteId ?? updates.client_id;
    if (clientId !== undefined) body.client_id = clientId;
    const categoryId = updates.categoriaId ?? updates.category_id;
    if (categoryId !== undefined) body.category_id = categoryId;
    const templateId = updates.templateId ?? updates.template_id;
    if (templateId !== undefined) body.template_id = templateId;
    if (updates.status !== undefined) body.status = updates.status;
    if (updates.stage !== undefined) body.stage = updates.stage;
    if (updates.observacoesContratante !== undefined) body.observacoes_contratante = updates.observacoesContratante;
    if (updates.progress !== undefined) body.progress = updates.progress;
    if (updates.budget !== undefined) body.budget = updates.budget;
    if (updates.tipoProject !== undefined) body.tipo_project = updates.tipoProject;
    if (updates.current_column_id !== undefined) body.current_column_id = updates.current_column_id;
    if (updates.teamMembers !== undefined) body.team_members = updates.teamMembers;
    if (updates.pets !== undefined) body.pets = updates.pets;
    if (updates.enderecoObra !== undefined) body.endereco_obra = updates.enderecoObra;
    // AAAA-MM-DD da tela; o servidor grava a meia-noite do fuso do escritorio. Vazio limpa
    if (updates.startDate !== undefined) body.start_date = updates.startDate || null;
    const res = await api.patch<any>(`/api/v1/projects/${projectId}`, body);
    return res.success ? { success: true, data: res.data } : { success: false, error: res.error };
  },

  // --- 4. GET BY ID ---
  async getProjectById(projectId: string, _guestMode?: boolean): Promise<{ success: boolean; data?: any; error?: string }> {
    // escritorio ou convidado ativo do portal (guestMode nao e mais necessario: quem decide e o banco); proposta aberta e 404 para team/member
    const res = await api.get<any>(`/api/v1/projects/${projectId}`);
    if (!res.success || !res.data) return { success: false, error: res.status === 404 ? 'Project not found' : res.error };
    const project = shapeApiProject(res.data);
    return {
      success: true,
      data: { ...project, cliente: project.client ? { ...project.client, nome: project.client.name } : null, client: project.client ?? null, categoria: project.category ?? null, templateName: res.data.template_name || '' },
    };
  },

  async deleteProject(id: string) {
    const res = await api.del(`/api/v1/projects/${id}`);
    return res.success ? { success: true } : { success: false, error: res.error };
  },

  // --- 5. MARK AS LOST (Proposta Perdida / Closed Lost) ---
  /**
   * Marca a proposta como perdida (o banco grava lost_at) e, Item 304 do v1, arquiva as tarefas abertas do Quadro Geral com
   * essa data (o Restaurar as traz de volta). Falha nas tarefas não desfaz a perda: vem em tasksError.
   */
  async markProjectAsLost(id: string): Promise<{ success: boolean; error?: string; archivedTasks?: number; tasksError?: string }> {
    const res = await api.patch<{ lost_at?: string | null }>(`/api/v1/projects/${id}`, { lost: true });
    if (!res.success) return { success: false, error: res.error };
    const lostAt = res.data?.lost_at ?? null;
    if (!lostAt) return { success: true, archivedTasks: 0, tasksError: 'a proposta ficou sem a data da recusa; as tarefas do Quadro Geral não foram arquivadas' };
    const archived = await proposalTasksService.archiveOpenGeneralTasks(id, lostAt);
    if (!archived.success) return { success: true, archivedTasks: 0, tasksError: archived.error };
    return { success: true, archivedTasks: archived.data.archived };
  },

  // --- 6. RESTORE FROM LOST (Restaurar Proposta) ---
  /** Restaura a proposta perdida e traz de volta as tarefas do Quadro Geral arquivadas com a data da perda (Item 304 do v1). */
  async restoreFromLost(id: string): Promise<{ success: boolean; error?: string; restoredTasks?: number; tasksError?: string }> {
    const before = await api.get<{ lost_at?: string | null }>(`/api/v1/projects/${id}`);
    if (!before.success) return { success: false, error: before.error };
    const lostAt = before.data?.lost_at ?? null;
    const res = await api.patch(`/api/v1/projects/${id}`, { lost: false });
    if (!res.success) return { success: false, error: res.error };
    if (!lostAt) return { success: true, restoredTasks: 0 };
    const restored = await proposalTasksService.restoreGeneralTasks(id, lostAt);
    if (!restored.success) return { success: true, restoredTasks: 0, tasksError: restored.error };
    return { success: true, restoredTasks: restored.data.restored };
  },

  async syncFinancialCategories(_officeId: string, _clienteId: string, _categoriaId: string, _projectTitle: string) {
    // no modo API o POST /projects ja cria categoria / cliente / PROJETO (melhor esforco, depois de gravar o projeto)
    return;
  },

  // --- CORREÇÃO FINAL DOS TEMPLATES ---
  async getProjectTemplates() {
    // modelos ativos que o escritorio nao escondeu
    const res = await api.get<any[]>('/api/v1/project-templates');
    return { success: res.success, data: res.data || [], error: res.success ? undefined : res.error };
  },

  // Item 265 (#54, Q-54.3): fases além de "Geral" e tarefas do projeto — com qualquer uma, o
  // "Fechar Contrato" não aplica o template (nunca duplica a estrutura). Conta também linhas antigas
  // sem office_id (o RLS já limita ao escritório pelo projeto): aqui contar a menos seria o erro perigoso.
  // Item 266 (R2): a Geral é reconhecida pela marcação is_general.
  async getStructureSummary(projectId: string): Promise<{ success: boolean; data?: { phases: number; tasks: number }; error?: string }> {
    const res = await api.get<{ phases: number; tasks: number }>(`/api/v1/projects/${projectId}/structure`);
    return res.success && res.data ? { success: true, data: res.data } : { success: false, error: res.error || 'Erro ao ler as fases do projeto.' };
  },

  // Item 265 (#54, Q-54.4): quantas fases o template cria — mostrado no resumo do "Fechar Contrato"
  // (colunas do template; sem filtro de office_id, como no addTemplateToProject: pode ser de sistema)
  async getTemplatePhaseCount(templateId: string): Promise<{ success: boolean; data?: number; error?: string }> {
    const res = await api.get<{ count: number }>(`/api/v1/project-templates/${templateId}/phase-count`);
    return res.success ? { success: true, data: res.data?.count ?? 0 } : { success: false, error: res.error || 'Erro ao ler as fases do template.' };
  },

  /** Projetos nao arquivados (id, nome, status, andamento), por nome — o Gantt global e o seletor de projeto da tarefa. */
  async getActiveProjectsLite(): Promise<{ success: boolean; data?: Array<{ id: string; nome_project: string; status: string | null; progress: number | null }>; error?: string }> {
    const res = await api.get<any[]>('/api/v1/projects', { include_lost: true });
    if (!res.success) return { success: false, error: res.error };
    const rows = (res.data || [])
      .filter((p: any) => !p.archived)
      .map((p: any) => ({ id: p.id, nome_project: p.nome_project || p.title, status: p.status ?? null, progress: p.progress ?? null }));
    rows.sort((a, b) => (a.nome_project || '').localeCompare(b.nome_project || '', 'pt-BR'));
    return { success: true, data: rows };
  },

  /** A lista de Meus Projetos: com cliente e modelo, mais novos primeiro. `serverFiltered`: o servidor ja aplicou a visibilidade de team/member (nao filtrar de novo). */
  async getProjectsForList(opts: { showArchived: boolean; showLost: boolean }): Promise<{ success: boolean; data?: { rows: any[]; serverFiltered: boolean }; error?: string }> {
    const { showArchived, showLost } = opts;
    const res = await api.get<any[]>('/api/v1/projects', { include_lost: true });
    if (!res.success) return { success: false, error: res.error };
    const rows = (res.data || [])
      .filter((p: any) => {
        const archived = p.archived === true;
        const lost = p.lost === true;
        if (showArchived) return archived && !lost;
        if (showLost) return lost && !archived;
        return !archived && !lost;
      })
      .map((p: any) => ({ ...shapeApiProject(p), cliente: p.client ? { name: p.client.name } : null, template: { name: p.template_name || '' } }))
      .sort((a: any, b: any) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));
    return { success: true, data: { rows, serverFiltered: true } };
  },

  /** Fases de varios projetos de uma vez (id, projeto, titulo, ordem, se e a Geral). */
  async getColumnsOfProjects(projectIds: string[]): Promise<{ success: boolean; data: any[]; error?: string }> {
    if (projectIds.length === 0) return { success: true, data: [] };
    const res = await api.getChunked<any>('/api/v1/project-columns', 'project_ids', projectIds, 200);
    return { success: res.success, data: res.data || [], error: res.success ? undefined : res.error };
  },

  /** O Pipeline: projetos nao arquivados (perdidos inclusos) com o nome do cliente e as tarefas (status, concluida, titulo da fase). */
  async getPipelineProjects(): Promise<{ success: boolean; data?: any[]; error?: string }> {
    const res = await api.get<any[]>('/api/v1/projects/pipeline');
    if (!res.success) return { success: false, error: res.error };
    return {
      success: true,
      data: (res.data || []).map((p: any) => ({
        id: p.id, title: p.title, client_id: p.client_id, template_id: p.template_id, status: p.status, stage: p.stage, lost: p.lost, created_at: p.created_at,
        client_name: p.client?.name ?? null,
        project_tasks: (p.tasks || []).map((t: any) => ({ status: t.status, completed: t.completed, project_columns: t.column_title ? { title: t.column_title } : null })),
      })),
    };
  },

  async getProjectColumns(projectId: string) {
    const res = await api.get<any[]>(`/api/v1/projects/${projectId}/columns`);
    return { success: res.success, data: res.data || [], error: res.success ? undefined : res.error };
  },

  // Item 270 (#65): criar fase é manager+ ou quem está na equipe do projeto (o banco confere)
  async createProjectColumn(projectId: string, title: string, orderIndex: number): Promise<{ success: boolean; error?: string }> {
    const res = await api.post(`/api/v1/projects/${projectId}/columns`, { title, order_index: orderIndex });
    if (res.success) return { success: true };
    if (res.status === 403) return { success: false, error: 'Sem permissão para criar fase neste projeto — só quem está na equipe do projeto e owner, admin e manager criam.' };
    return { success: false, error: res.error };
  },

  async deleteProjectColumn(columnId: string) {
    // fase com tarefa (e a Geral) o gatilho recusa com a mensagem pronta (422); sem permissao e 403
    const res = await api.del(`/api/v1/project-columns/${columnId}`);
    if (res.success) return { success: true };
    if (res.status === 403 || res.status === 404) return { success: false, error: 'Sem permissão para apagar esta fase — owner, admin e manager apagam qualquer fase vazia; quem está na equipe do projeto, só a fase vazia que criou.' };
    return { success: false, error: res.error };
  },
};