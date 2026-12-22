import { api } from '../lib/apiClient.ts';
import { humanizeDbMessage } from '../utils/dbRoleMessage.ts';
import { CATEGORY_GONE_MESSAGE } from '../utils/financeCategories.ts';

/** Item 298 (ajuste 2): o item pronto embaixo de cada sócio (Equipe › Pessoa › Distribuição de lucros), Fora da DRE */
export const DISTRIBUICAO_LUCROS = 'Distribuição de lucros';

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

// ============================================================================
// INTERFACES
// ============================================================================

export interface Categoria {
  id: string;
  user_id: string;
  office_id?: string; // Novo campo
  name: string;
  tipo: 'receita' | 'despesa';
  icone: string;
  cor: string;
  ordem: number;
  created_at: string;
  parent_id?: string | null;
  profile_id?: string | null;
  system_key?: string | null;
  /** Item 1 (Bloco 56): Aportes dos sócios › [sócio] — a pessoa sócia (o nome vem do cadastro) */
  socio_profile_id?: string | null;
  exclude_from_project_health?: boolean;
  link_to_supplier?: boolean;
  /** Item 271.22 (#47-F): grupo da DRE (Item 260); nulo = herda a raiz / não classificada */
  dre_group?: string | null;
  /** Item 305 (Bloco 49): a Despesa (2º nível de uma categoria de despesa) que é um fornecedor do cadastro — o nome vem dele */
  supplier_id?: string | null;
  children?: Categoria[];
  subcategorias?: Categoria[];
  nivel?: number;
}

/** R3 (ajustes do Ralph, 09/11/2026): o que a criação das categorias padrão fez — ou por que não fez nada */
export interface SeedDefaultCategoriesResult {
  success: boolean;
  error?: string;
  /** ja_criadas = o escritório já tinha as padrão (outra aba ou o gatilho do Bloco 35) */
  skipped?: 'sem_permissao' | 'ja_criadas';
}

/** Item 298 (R5-26): o que uma exclusão levaria junto e o que usa a categoria ou uma descendente */
export interface CategoryDeleteImpact {
  descendentes: Categoria[];
  lancamentos: number;
  orcamentos: number;
  metas: number;
  projetos: number;
}

const categoryService = {
  async getCategories(): Promise<{ success: boolean; data?: Categoria[]; error?: string }> {
    // qualquer papel le; por ordem e nome, com todas as colunas
    const res = await api.get<Categoria[]>('/api/v1/finance/categories');
    return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error };
  },

  async getCategoriesByType(tipo: 'receita' | 'despesa'): Promise<{ success: boolean; data?: Categoria[]; error?: string }> {
    const res = await api.get<Categoria[]>('/api/v1/finance/categories', { tipo });
    return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error };
  },

  async getRootCategoriesByType(tipo: 'receita' | 'despesa'): Promise<{ success: boolean; data?: Categoria[]; error?: string }> {
    const res = await api.get<Categoria[]>('/api/v1/finance/categories', { tipo, root_only: true });
    return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error };
  },

  async getCategoryById(id: string): Promise<{ success: boolean; data?: Categoria; error?: string }> {
    const res = await api.get<Categoria>(`/api/v1/finance/categories/${id}`);
    if (res.success && res.data) return { success: true, data: res.data };
    return { success: false, error: res.status === 404 ? 'Categoria não encontrada' : res.error };
  },

  async createCategory(
    name: string,
    tipo: 'receita' | 'despesa',
    icone: string = 'Circle',
    cor: string = '#3B82F6',
    parent_id?: string | null,
    excludeFromProjectHealth: boolean = false,
    linkToSupplier: boolean = false,
    dreGroup?: string | null // Item 271.22 (#47-F)
  ): Promise<{ success: boolean; data?: Categoria; error?: string; alreadyExisted?: boolean }> {
    // 200 se ja existe no mesmo lugar (sem diferenca de caixa e espacos), 201 se criou; trava por chave: 10 pedidos iguais ao mesmo tempo dao UMA linha;
    // maximo de 3 niveis (CAT-DEPTH, com a mensagem da tela)
    const res = await api.post<Categoria & { already_existed?: boolean }>('/api/v1/finance/categories', {
      name,
      tipo,
      icone,
      cor,
      parent_id: parent_id || undefined,
      exclude_from_project_health: excludeFromProjectHealth,
      link_to_supplier: linkToSupplier,
      dre_group: dreGroup !== undefined ? (dreGroup || null) : undefined,
    });
    if (!res.success || !res.data) return { success: false, error: res.error };
    const { already_existed, ...category } = res.data;
    return { success: true, data: category as Categoria, alreadyExisted: already_existed || undefined };
  },

  // Item 272.18: a categoria existe NESTE escritório e é do tipo do lançamento? (antes de gravar receita/despesa —
  // o banco recusaria com 23503 um id que não está em transaction_categories)
  async checkLancamentoCategory(id: string | null | undefined, tipo: 'receita' | 'despesa'): Promise<{ ok: boolean; error?: string }> {
    if (!id) return { ok: false, error: 'Escolha a categoria.' };
    {
      // o servidor confere existencia NESTE escritorio e o tipo, com as mesmas mensagens
      const res = await api.get<{ ok: boolean; error?: string }>(`/api/v1/finance/categories/${id}/check`, { tipo });
      if (!res.success || !res.data) return { ok: false, error: CATEGORY_GONE_MESSAGE };
      return res.data.ok ? { ok: true } : { ok: false, error: res.data.error || CATEGORY_GONE_MESSAGE };
    }
  },

  async createSubcategory(
    name: string,
    parentId: string
  ): Promise<{ success: boolean; data?: Categoria; error?: string; alreadyExisted?: boolean }> {
    // tipo, icone e cor vem da mae no servidor; mae que nao existe neste escritorio = a mensagem de "categoria apagada"
    const res = await api.post<Categoria & { already_existed?: boolean }>('/api/v1/finance/categories', { name, parent_id: parentId });
    if (!res.success || !res.data) return { success: false, error: res.code === 'REF-CATEGORY' || res.status === 404 ? CATEGORY_GONE_MESSAGE : res.error };
    const { already_existed, ...category } = res.data;
    return { success: true, data: category as Categoria, alreadyExisted: already_existed || undefined };
  },

  // Investigação 5 (Item 203/204) — acha a subcategoria já vinculada a um membro da
  // Equipe por profile_id. Nunca cria (a criação é feita pelo gatilho de banco,
  // fn_auto_create_team_finance_category, no INSERT/UPDATE do profile).
  async getTeamCategoryByProfile(profileId: string, equipeRootId: string): Promise<{ success: boolean; data?: Categoria; error?: string }> {
    const all = await this.getCategories();
    if (!all.success) return { success: false, error: all.error };
    const found = (all.data || []).find((c) => c.parent_id === equipeRootId && c.profile_id === profileId);
    return found ? { success: true, data: found } : { success: false, error: 'Categoria do membro não encontrada.' };
  },

  async updateCategory(
    id: string,
    name: string,
    icone?: string,
    cor?: string,
    excludeFromProjectHealth?: boolean,
    linkToSupplier?: boolean,
    dreGroup?: string | null // Item 271.22 (#47-F): undefined = não mexe; '' ou null = limpa
  ): Promise<{ success: boolean; data?: Categoria; error?: string; copiesUpdated?: number; copiesError?: string }> {
    // renomear leva o nome novo aos lancamentos, projetos avulsos e itens de orcamento que o guardaram, na MESMA transacao (copies_updated);
    // nome que ja existe no mesmo lugar (mesmo sem acento) = CAT-DUP com a mensagem da tela
    const res = await api.patch<Categoria & { copies_updated?: number }>(`/api/v1/finance/categories/${id}`, {
      name: name.trim(),
      icone: icone || undefined,
      cor: cor || undefined,
      exclude_from_project_health: excludeFromProjectHealth,
      link_to_supplier: linkToSupplier,
      dre_group: dreGroup !== undefined ? (dreGroup || null) : undefined,
    });
    if (!res.success || !res.data) return { success: false, error: res.status === 404 ? CATEGORY_GONE_MESSAGE : res.error };
    const { copies_updated, ...category } = res.data;
    return { success: true, data: category as Categoria, copiesUpdated: copies_updated };
  },

  /**
   * Item 272.27: depois de renomear uma categoria, troca o nome antigo pelo novo onde ele foi copiado — nos
   * lançamentos e orçamentos da categoria e das subcategorias dela: o nome do lançamento (mantendo o "(Parcela X/Y)"),
   * o projeto avulso das receitas e a descrição do orçamento (que gera os próximos lançamentos). Só troca o que é
   * igual ao nome antigo (sem diferença de maiúsculas e espaços nas pontas); textos diferentes ficam como estão.
   */
  async renameNameCopies(_officeId: string, _categoryId: string, _oldName: string, _newName: string): Promise<{ updated: number; error?: string }> {
    // no modo API quem renomeia ja leva o nome novo para as copias, dentro da mesma transacao (updateCategory)
    return { updated: 0 };
  },

  async deleteCategory(id: string): Promise<{ success: boolean; error?: string }> {
    // em uso por lancamentos, orcamentos ou projetos, ou com subcategorias: 409 com a mensagem da tela; categoria protegida: o gatilho do banco recusa
    const res = await api.del(`/api/v1/finance/categories/${id}`);
    return res.success ? { success: true } : { success: false, error: res.error };
  },

  async seedDefaultCategories(): Promise<SeedDefaultCategoriesResult> {
    // uma vez so por escritorio, mesmo com varias telas abertas (seeded=false nas outras); a raiz Equipe entra na DRE (Item 298 D6)
    const res = await api.post<{ seeded?: boolean }>('/api/v1/finance/categories/seed-defaults');
    if (!res.success) return res.status === 403 ? { success: true, skipped: 'sem_permissao' } : { success: false, error: res.error };
    return res.data?.seeded ? { success: true } : { success: true, skipped: 'ja_criadas' };
  },

  /**
   * Item 305 (Bloco 49): a Despesa-fornecedor de uma categoria principal — a que já existe (ligada a ele), a Despesa de antes
   * com o mesmo nome (passa a ser ligada) ou uma nova. O nome vem do cadastro (o banco o põe). _supplierName: o servidor lê.
   */
  async ensureSupplierDespesa(rootId: string, supplierId: string, _supplierName: string): Promise<{ success: boolean; data?: Categoria; error?: string }> {
    const res = await api.post<Categoria>('/api/v1/finance/categories/supplier-despesa', { root_id: rootId, supplier_id: supplierId });
    if (!res.success || !res.data) {
      console.error('❌ ensureSupplierDespesa:', res.error);
      return { success: false, error: res.code === 'REF-CATEGORY' ? CATEGORY_GONE_MESSAGE : (res.error || 'Erro ao ligar a Despesa ao fornecedor') };
    }
    return { success: true, data: res.data };
  },

  /** Item 298 (R5-26): o que uma exclusão levaria junto — as subcategorias e o que usa a categoria ou uma descendente */
  async getDeleteImpact(id: string): Promise<{ success: boolean; error?: string; data?: CategoryDeleteImpact }> {
    const res = await api.get<CategoryDeleteImpact>(`/api/v1/finance/categories/${id}/delete-impact`);
    if (!res.success || !res.data) return { success: false, error: res.status === 404 ? 'Categoria não encontrada' : res.error };
    const d = res.data;
    return { success: true, data: { descendentes: d.descendentes || [], lancamentos: Number(d.lancamentos) || 0, orcamentos: Number(d.orcamentos) || 0, metas: Number(d.metas) || 0, projetos: Number(d.projetos) || 0 } };
  },

  /** Item 298 (R5-26): apaga as subcategorias de baixo para cima e depois a categoria, numa transação (recusa se em uso) */
  async deleteCategoryTree(id: string): Promise<{ success: boolean; error?: string; deleted?: number }> {
    const res = await api.del<{ deleted_count?: number }>(`/api/v1/finance/categories/${id}`, { tree: true });
    return res.success ? { success: true, deleted: res.data?.deleted_count ?? 0 } : { success: false, error: res.error };
  },

  /** Item 298 (P16): só a linha da DRE — permitido pelo gatilho mesmo na categoria de pessoa */
  async updateDreGroup(id: string, dreGroup: string | null): Promise<{ success: boolean; error?: string }> {
    const res = await api.patch(`/api/v1/finance/categories/${id}`, { dre_group: dreGroup || null });
    return res.success ? { success: true } : { success: false, error: res.error };
  },

  /**
   * Item 298 (R5-27): a estrutura das receitas de um projeto cadastrado é Tipo › Cliente › PROJETO — a mesma que o Novo Projeto
   * cria. Acha ou cria a subcategoria do cliente e, dentro dela, a do projeto (em maiúsculas), e devolve a do projeto.
   */
  async ensureProjectBranch(rootId: string, clientName: string, projectTitle: string): Promise<{ success: boolean; data?: Categoria; error?: string }> {
    const cliente = await this.createSubcategory(clientName.trim(), rootId);
    if (!cliente.success || !cliente.data) return { success: false, error: cliente.error || 'Não foi possível achar a subcategoria do cliente.' };
    const projeto = await this.createSubcategory(projectTitle.trim().toUpperCase(), cliente.data.id);
    if (!projeto.success || !projeto.data) return { success: false, error: projeto.error || 'Não foi possível achar a subcategoria do projeto.' };
    return { success: true, data: projeto.data };
  },

  /**
   * Item 1 (Bloco 56): Aportes dos sócios › [sócio] — acha a já ligada, adota a antiga de mesmo nome (se houver uma só) ou
   * cria, pela função do banco ensure_socio_aporte (o molde do ensureSupplierDespesa). O banco confere que a pessoa é sócia.
   * (O item "Distribuição de lucros" de cada sócio, antes criado aqui, agora o banco cria sozinho — Bloco 54.)
   */
  async ensureSocioAporte(rootId: string, profileId: string): Promise<{ success: boolean; data?: { id: string }; error?: string }> {
    const res = await api.post<Categoria>('/api/v1/finance/categories/socio-aporte', { root_id: rootId, profile_id: profileId });
    if (!res.success || !res.data) {
      console.error('❌ ensureSocioAporte:', res.error);
      return { success: false, error: humanizeDbMessage(res.error) || 'Não foi possível achar nem criar o aporte deste sócio.' };
    }
    return { success: true, data: { id: res.data.id } };
  },

  buildCategoryTree(categories: Categoria[]): Categoria[] {
    const categoryMap = new Map<string, Categoria>();
    const rootCategories: Categoria[] = [];

    categories.forEach(cat => {
      categoryMap.set(cat.id, { ...cat, children: [], subcategorias: [], nivel: 0 });
    });

    categories.forEach(cat => {
      const categoria = categoryMap.get(cat.id)!;

      if (!cat.parent_id) {
        rootCategories.push(categoria);
      } else {
        const parent = categoryMap.get(cat.parent_id);
        if (parent) {
          categoria.nivel = (parent.nivel || 0) + 1;
          parent.children!.push(categoria);
          parent.subcategorias!.push(categoria);
        }
      }
    });

    return rootCategories;
  },

  getLeafCategories(categories: Categoria[]): Categoria[] {
    const parentIds = new Set(categories.filter(c => c.parent_id).map(c => c.parent_id));
    return categories.filter(cat => !parentIds.has(cat.id));
  },

  getCategoryPath(categoryId: string, categories: Categoria[]): string {
    const categoryMap = new Map<string, Categoria>();
    categories.forEach(cat => categoryMap.set(cat.id, cat));

    const path: string[] = [];
    let current = categoryMap.get(categoryId);

    while (current) {
      path.unshift(current.name);
      current = current.parent_id ? categoryMap.get(current.parent_id) : undefined;
    }

    return path.join(' > ');
  },

  async cleanupDuplicateCategories(): Promise<{ success: boolean; cleaned?: number; error?: string }> {
    // nenhuma tela chama; a criacao no servidor nunca duplica (trava por chave), entao nao ha o que limpar
    return { success: true, cleaned: 0 };
  }
};

export { categoryService };