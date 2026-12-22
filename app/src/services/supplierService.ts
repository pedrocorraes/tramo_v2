import { api } from '../lib/apiClient.ts';
import { quoteSectorService } from './quoteSectorService.ts';
import { limparTipos } from '../utils/cotacoesTipos.ts';
import { SUPPLIERS_MENU_PATH } from '../utils/clientsMenuLabel.ts';

export interface Supplier {
  id: string;
  office_id: string;
  name: string;
  archived: boolean;
  /** Item 305, Bloco 43: os tipos do fornecedor — setores da lista das Cotações, pelo id; o banco junta os nomes em tipo_produto */
  quote_sector_ids?: string[] | null;
  tipo_produto?: string | null;
  [key: string]: any;
}

/**
 * Bloco 43 (decisões 2 e 6 do Pedro, 12/11/2026): os tipos do fornecedor são setores da lista das Cotações, guardados pelo id.
 * A tela manda os nomes; aqui viram os ids da lista (um nome que não está nela vira um setor novo) e o banco preenche
 * tipo_produto com os nomes juntos. `tipos` undefined = não mexer nos tipos.
 */
const colunasDosTipos = async (tipos: string[] | undefined): Promise<{ ok: true; colunas: Record<string, unknown> } | { ok: false; error: string }> => {
  if (tipos === undefined) return { ok: true, colunas: {} };
  const ids = await quoteSectorService.idsDosNomes(limparTipos(tipos));
  if (ids.success && ids.data) return { ok: true, colunas: { quote_sector_ids: ids.data } };
  return { ok: false, error: ids.error || 'Não foi possível gravar os tipos.' };
};

const DUP_MSG = 'Já existe um fornecedor com esse nome.';
const IN_USE_MSG = 'Este fornecedor não pode ser excluído pois está sendo usado por lançamentos. Arquive-o em vez de excluir.';

export const supplierService = {
  async getSuppliers(includeArchived = false): Promise<{ success: boolean; data?: Supplier[]; error?: string }> {
    const res = await api.get<Supplier[]>('/api/v1/suppliers', includeArchived ? { include_archived: true } : undefined);
    return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error };
  },

  // Última categoria usada por cada fornecedor — consulta leve, uma vez ao carregar
  // a página (não por keystroke). Base pra prioridade 1 da sugestão de categoria.
  async getLastCategoryPerSupplier(): Promise<{ success: boolean; data?: Record<string, string>; error?: string }> {
    // owner/admin (le lancamentos); a lista ja vem ordenada pelo mais recente no servidor
    const res = await api.get<Record<string, string>>('/api/v1/suppliers/last-categories');
    return res.success ? { success: true, data: res.data || {} } : { success: false, error: res.error };
  },

  // "Encontrar ou criar" por nome normalizado — mesmo padrão de dedupe de
  // categoryService.createCategory. Reaproveita e DESARQUIVA se já existir
  // arquivado com o mesmo nome (decisão do Pedro, 27/09/2026) — a unicidade não
  // tem filtro parcial, então um nome arquivado precisa ser reaproveitado, nunca
  // recriado.
  async findOrCreateSupplier(name: string): Promise<{ success: boolean; data?: Supplier; error?: string; alreadyExisted?: boolean; reactivated?: boolean }> {
    if (!name.trim()) return { success: false, error: 'Nome do fornecedor não pode ser vazio' };
    // uma chamada so, com trava por nome: 8 telas ao mesmo tempo criam UM fornecedor
    const res = await api.post<Supplier & { already_existed?: boolean; reactivated?: boolean }>('/api/v1/suppliers/find-or-create', { name });
    // Item 298 (R5-29): o fornecedor arquivado não volta sozinho pelo lançamento
    if (!res.success && res.code === 'SUP-ARCHIVED') {
      const nome = (res.data as { name?: string } | undefined)?.name || name.trim();
      return { success: false, error: `"${nome}" está arquivado. Desarquive em ${SUPPLIERS_MENU_PATH} para usá-lo de novo.` };
    }
    if (!res.success) return { success: false, error: res.error || 'Erro ao criar fornecedor' };
    const { already_existed, reactivated, ...supplier } = res.data as Supplier & { already_existed?: boolean; reactivated?: boolean };
    return { success: true, data: supplier as Supplier, alreadyExisted: already_existed || undefined, reactivated: reactivated || undefined };
  },

  // Criação MANUAL (tela Fornecedores) — diferente de findOrCreateSupplier: nunca
  // reaproveita em silêncio, devolve erro claro em caso de nome duplicado, e sinaliza
  // separadamente quando o duplicado está arquivado (a UI oferece desarquivar).
  async createSupplier(data: {
    name: string;
    cnpj?: string;
    contato_nome?: string;
    contato_telefone?: string;
    contato_email?: string;
    tipo_produto?: string;
    observacoes?: string;
    /** Bloco 43: os tipos (os nomes dos setores; múltipla escolha); com eles, tipo_produto é ignorado (o banco o preenche) */
    tipos?: string[];
  }): Promise<{ success: boolean; data?: Supplier; error?: string; duplicateArchived?: Supplier }> {
    if (!data.name.trim()) return { success: false, error: 'Nome é obrigatório' };
    const { tipos, ...linha } = data;
    if (tipos !== undefined) delete linha.tipo_produto;
    const colunas = await colunasDosTipos(tipos);
    if (!colunas.ok) return { success: false, error: colunas.error };
    const res = await api.post<Supplier>('/api/v1/suppliers', { ...linha, ...colunas.colunas });
    if (res.success) return { success: true, data: res.data };
    if (res.code === 'DUP-SUPPLIER') {
      // o servidor manda o arquivado junto para a tela oferecer desarquivar
      const dup = (res.data as { duplicate_archived?: Supplier } | undefined)?.duplicate_archived;
      return { success: false, error: DUP_MSG, duplicateArchived: dup && dup.archived ? dup : undefined };
    }
    return { success: false, error: res.error || 'Erro ao criar fornecedor' };
  },

  async updateSupplier(id: string, updates: {
    name?: string;
    cnpj?: string;
    contato_nome?: string;
    contato_telefone?: string;
    contato_email?: string;
    tipo_produto?: string;
    observacoes?: string;
    /** Bloco 43: os tipos (os nomes dos setores; múltipla escolha); com eles, tipo_produto é ignorado (o banco o preenche) */
    tipos?: string[];
  }): Promise<{ success: boolean; data?: Supplier; error?: string }> {
    const { tipos, ...resto } = updates;
    if (tipos !== undefined) delete resto.tipo_produto;
    const colunas = await colunasDosTipos(tipos);
    if (!colunas.ok) return { success: false, error: colunas.error };
    const res = await api.patch<Supplier>(`/api/v1/suppliers/${id}`, { ...resto, ...colunas.colunas });
    if (res.success) return { success: true, data: res.data };
    return { success: false, error: res.code === 'DUP-SUPPLIER' ? DUP_MSG : res.error };
  },

  async setSupplierArchived(id: string, archived: boolean): Promise<{ success: boolean; data?: Supplier; error?: string }> {
    const res = await api.put<Supplier>(`/api/v1/suppliers/${id}/archived`, { archived });
    return res.success ? { success: true, data: res.data } : { success: false, error: res.error };
  },

  /**
   * Item 303: o fornecedor está em uso? (lançamentos, lançamentos previstos ou cotações). A tela confere ANTES de perguntar,
   * para fazer uma pergunta só: "Excluir?" ou "Arquivar?". Leitura que falhou = erro, nunca "não está em uso".
   */
  async getSupplierUse(id: string): Promise<{ success: boolean; inUse?: boolean; message?: string; error?: string }> {
    const res = await api.get<{ in_use?: boolean; message?: string }>(`/api/v1/suppliers/${id}/use`);
    if (!res.success) return { success: false, error: res.error };
    return { success: true, inUse: !!res.data?.in_use, message: res.data?.message };
  },

  async deleteSupplier(id: string): Promise<{ success: boolean; error?: string; inUse?: boolean }> {
    // o banco recusa o fornecedor em uso (Bloco 2, dica fornecedor_em_uso) mesmo quando quem pede não lê o Financeiro
    const res = await api.del(`/api/v1/suppliers/${id}`);
    if (res.success) return { success: true };
    if (res.code === 'SUP-IN-USE') return { success: false, error: IN_USE_MSG, inUse: true };
    if (res.code === 'fornecedor_em_uso') return { success: false, error: res.error, inUse: true };
    return { success: false, error: res.error };
  }
};
