import { api } from '../lib/apiClient.ts';
import { taskHoursService } from './taskHoursService.ts';
import { somarHoras, type PessoaMinutos } from '../utils/horasLancadas.ts';

/** Item 309 (v1): o que a exclusão do setor (ou da coluna) alcança — as tarefas e as horas lançadas nelas. */
export interface SectorDeleteImpact {
  taskCount: number;
  horas: { minutes: number; people: PessoaMinutos[]; hidden: boolean } | null;
}

/** As tarefas de uma lista (todas as do setor ou da coluna) e as horas lançadas nelas (a gestão lê todos os registros). */
const impactoDasTarefas = async (taskIds: string[]): Promise<SectorDeleteImpact> => {
  if (taskIds.length === 0) return { taskCount: 0, horas: null };
  const r = await taskHoursService.getTasksHours(taskIds);
  if (!r.success) throw new Error(r.error);
  return { taskCount: taskIds.length, horas: r.data.size ? somarHoras(Array.from(r.data.values())) : null };
};

// ============================================================================
// INTERFACES
// ============================================================================

export interface OfficeSector {
  id: string;
  office_id: string;
  name: string;
  color: string;
  order_index: number;
  created_by?: string | null;
  created_at: string;
}

// Reaproveita o mesmo shape de coluna já usado em ProjectProcessBoard.tsx,
// trocando project_id/template_id por sector_id.
export interface SectorColumn {
  id: string;
  sector_id: string;
  title: string;
  order_index: number;
}

export const sectorService = {
  /**
   * Lista os setores do escritório do usuário logado, ordenados por order_index.
   */
  async getSectors(): Promise<{ success: boolean; data?: OfficeSector[]; error?: string }> {
    const res = await api.get<OfficeSector[]>('/api/v1/office/sectors');
    return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error };
  },

  /** Quantas tarefas moram nas colunas do setor (a pagina do Escritorio mostra antes de excluir). */
  async getSectorTaskCount(sectorId: string): Promise<number> {
    const res = await api.get<{ task_count?: number }>(`/api/v1/office/sectors/${sectorId}`);
    if (!res.success) throw new Error(res.error || 'Erro ao contar as tarefas do setor');
    return res.data?.task_count ?? 0;
  },

  /** O setor a que uma coluna pertence, ou null se for coluna de projeto. */
  async findSectorIdOfColumn(columnId: string): Promise<string | null> {
    const sectors = await sectorService.getSectors();
    for (const s of sectors.data || []) {
      const cols = await sectorService.getSectorColumns(s.id);
      if ((cols.data || []).some((c: any) => c.id === columnId)) return s.id;
    }
    return null;
  },

  async getSectorById(sectorId: string): Promise<{ success: boolean; data?: OfficeSector; error?: string }> {
    const res = await api.get<OfficeSector>(`/api/v1/office/sectors/${sectorId}`);
    return res.success ? { success: true, data: res.data } : { success: false, error: res.error };
  },

  /**
   * Cria um setor novo — só nome e cor (metadado puro, sem mais campos).
   */
  async createSector(name: string, color: string): Promise<{ success: boolean; data?: OfficeSector; error?: string }> {
    // o proximo order_index e escolhido pelo servidor
    const res = await api.post<OfficeSector>('/api/v1/office/sectors', { name, color });
    return res.success ? { success: true, data: res.data } : { success: false, error: res.error };
  },

  /**
   * Item 274.17: nome e/ou cor de um setor já criado (cor: hex fixo ou atalho do tema "theme:N").
   * RLS que nega o UPDATE não dá erro: devolve 0 linhas.
   */
  async updateSector(sectorId: string, patch: { name?: string; color?: string | null }): Promise<{ success: boolean; data?: OfficeSector; error?: string }> {
    const res = await api.patch<OfficeSector>(`/api/v1/office/sectors/${sectorId}`, patch);
    return res.success ? { success: true, data: res.data } : { success: false, error: res.error };
  },

  /**
   * Colunas (etapas) de um setor — mesmo papel de project_columns filtrado
   * por project_id, só que por sector_id.
   */
  async getSectorColumns(sectorId: string): Promise<{ success: boolean; data?: SectorColumn[]; error?: string }> {
    const res = await api.get<SectorColumn[]>(`/api/v1/office/sectors/${sectorId}/columns`);
    return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error };
  },

  async createSectorColumn(sectorId: string, title: string, orderIndex?: number): Promise<{ success: boolean; data?: SectorColumn; error?: string }> {
    // Item 283.4c (v1): a coluna nova vai para o fim — a maior ordem do setor + 1
    let order = orderIndex;
    if (order === undefined) {
      const cols = await this.getSectorColumns(sectorId);
      if (!cols.success) return { success: false, error: cols.error };
      order = (cols.data || []).reduce((m, c) => Math.max(m, typeof c.order_index === 'number' ? c.order_index : -1), -1) + 1;
    }
    const res = await api.post<SectorColumn>(`/api/v1/office/sectors/${sectorId}/columns`, { title: title.trim(), order_index: order });
    return res.success ? { success: true, data: res.data } : { success: false, error: res.error };
  },

  /** Item 309: quantas tarefas o setor tem e as horas lançadas nelas (e as que já ficaram no setor). */
  async getDeleteImpact(sectorId: string): Promise<{ success: true; data: SectorDeleteImpact } | { success: false; error: string }> {
    try {
      const tasks = await api.get<{ id: string }[]>('/api/v1/tasks', { sector_id: sectorId });
      if (!tasks.success) throw new Error(tasks.error);
      const nasTarefas = await impactoDasTarefas((tasks.data || []).map((t) => t.id));
      const ficaram = await taskHoursService.getSectorKeptHours(sectorId);
      if (!ficaram.success) throw new Error(ficaram.error);
      const partes = [nasTarefas.horas, ficaram.data].filter((h): h is NonNullable<typeof h> => !!h);
      return { success: true, data: { taskCount: nasTarefas.taskCount, horas: partes.length ? somarHoras(partes) : null } };
    } catch (error: any) {
      console.error('❌ sectorService.getDeleteImpact:', error);
      return { success: false, error: error?.message || 'não foi possível conferir o setor' };
    }
  },

  /** Item 309 (decisão de 07/11/2026): quantas tarefas a coluna do setor tem e as horas lançadas nelas */
  async getColumnDeleteImpact(columnId: string): Promise<{ success: true; data: SectorDeleteImpact } | { success: false; error: string }> {
    try {
      const tasks = await api.get<{ id: string }[]>('/api/v1/tasks', { column_id: columnId });
      if (!tasks.success) throw new Error(tasks.error);
      return { success: true, data: await impactoDasTarefas((tasks.data || []).map((t) => t.id)) };
    } catch (error: any) {
      console.error('❌ sectorService.getColumnDeleteImpact:', error);
      return { success: false, error: error?.message || 'não foi possível conferir a coluna' };
    }
  },

  /** Renomeia a coluna do setor. */
  async updateSectorColumn(columnId: string, patch: { title: string }): Promise<{ success: boolean; data?: SectorColumn; error?: string }> {
    const title = patch.title.trim();
    if (!title) return { success: false, error: 'O nome da coluna não pode ficar vazio.' };
    const res = await api.patch<SectorColumn>(`/api/v1/office/sector-columns/${columnId}`, { title });
    if (res.success) return { success: true, data: res.data };
    return { success: false, error: res.status === 403 || res.status === 404 ? 'Sem permissão para alterar esta coluna.' : res.error };
  },

  /** Item 283.4c: grava a nova ordem das colunas do setor (tudo ou nada). */
  async reorderSectorColumns(columns: { id: string; order_index?: number | null }[]): Promise<{ success: boolean; error?: string }> {
    const items = columns.map((c, idx) => ({ id: c.id, order_index: idx, prev: c.order_index })).filter((c) => c.prev !== c.order_index).map(({ id, order_index }) => ({ id, order_index }));
    if (items.length === 0) return { success: true };
    const res = await api.post('/api/v1/office/sector-columns/reorder', { items });
    return res.success ? { success: true } : { success: false, error: res.status === 403 ? 'Sem permissão para mudar a ordem das colunas.' : res.error };
  },

  /** Item 283.4c: grava a nova ordem das abas (setores) — mesma regra das colunas. */
  async reorderSectors(sectors: { id: string; order_index?: number | null }[]): Promise<{ success: boolean; error?: string }> {
    const items = sectors.map((s, idx) => ({ id: s.id, order_index: idx, prev: s.order_index })).filter((s) => s.prev !== s.order_index).map(({ id, order_index }) => ({ id, order_index }));
    if (items.length === 0) return { success: true };
    const res = await api.post('/api/v1/office/sectors/reorder', { items });
    return res.success ? { success: true } : { success: false, error: res.status === 403 ? 'Sem permissão para mudar a ordem dos setores.' : res.error };
  },

  async deleteSectorColumn(columnId: string): Promise<{ success: boolean; error?: string }> {
    const res = await api.del(`/api/v1/office/sector-columns/${columnId}`);
    return res.success ? { success: true } : { success: false, error: res.error };
  },

  /**
   * Exclusão de setor — duas estratégias possíveis, escolhidas pelo usuário
   * no modal de confirmação:
   *
   * - 'keep_tasks': desvincula as tarefas das colunas do setor (project_id e
   *   column_id viram NULL — tarefa avulsa solta, mantém assignee_id e todo
   *   o resto), depois apaga as colunas e o setor.
   * - 'cascade': apaga checklists das tarefas, depois as tarefas, depois as
   *   colunas, depois o setor — nessa ordem, pra respeitar dependências.
   */
  async deleteSector(sectorId: string, mode: 'keep_tasks' | 'cascade'): Promise<{ success: boolean; error?: string }> {
    // uma transacao so (tarefas mantidas ou apagadas junto, colunas e setor)
    const res = await api.del(`/api/v1/office/sectors/${sectorId}`, { mode });
    return res.success ? { success: true } : { success: false, error: res.error };
  },
};
