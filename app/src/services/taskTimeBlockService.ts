import { api } from '../lib/apiClient.ts';
import { asPostgrest } from '../lib/serviceResult.ts';

// Item 271.2 (#59): blocos adicionais de agendamento (task_time_blocks, Item 199) lidos em lote pelas telas que
// mostram o selo "Atrasado" (Dashboard, Central, Lista do projeto, Meus Projetos). Só leitura; as tarefas já
// chegam filtradas pelo escritório, e a RLS da tabela segue o projeto.

const BATCH_SIZE = 100;

export const taskTimeBlockService = {
  /** Item 288 — todos os blocos de agendamento das tarefas (mapa task_id → blocos), para a carga da equipe. Leitura que
   *  falha devolve success:false (a tela avisa; não calcula a carga sem os blocos). */
  async getBlocksByTask(taskIds: string[]): Promise<{ success: true; data: Map<string, { start_time: string; end_time: string; revision_number: number | null }[]> } | { success: false; error: string }> {
    const map = new Map<string, { start_time: string; end_time: string; revision_number: number | null }[]>();
    const ids = Array.from(new Set(taskIds.filter(Boolean)));
    for (let i = 0; i < ids.length; i += BATCH_SIZE) {
      const batch = ids.slice(i, i + BATCH_SIZE);
      const res = await api.post<{ task_id: string; start_time: string | null; end_time: string | null; revision_number: number | null }[]>('/api/v1/hours/blocks', { task_ids: batch });
      if (!res.success) return { success: false, error: res.error || 'Erro ao ler os agendamentos.' };
      for (const row of res.data || []) {
        if (!row.start_time || !row.end_time) continue;
        map.set(row.task_id, [...(map.get(row.task_id) ?? []), { start_time: row.start_time, end_time: row.end_time, revision_number: row.revision_number ?? null }]);
      }
    }
    return { success: true, data: map };
  },

  /** Fim do último bloco adicional de cada tarefa (mapa task_id → end_time). Tarefa sem bloco não entra. */
  async getLastBlockEnds(taskIds: string[]): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    const ids = Array.from(new Set(taskIds.filter(Boolean)));
    // o servidor ja devolve o mapa tarefa -> fim do ultimo bloco (tarefa sem bloco nao entra)
    for (let i = 0; i < ids.length; i += BATCH_SIZE) {
      const res = await api.get<Record<string, string>>('/api/v1/time-blocks/last-ends', { task_ids: ids.slice(i, i + BATCH_SIZE).join(',') });
      if (!res.success) {
        console.error('❌ [taskTimeBlockService] getLastBlockEnds:', res.error);
        continue;
      }
      Object.entries(res.data || {}).forEach(([taskId, end]) => map.set(taskId, end));
    }
    return map;
  },

  // Item 275.8 (H do 274.14): gravações que as telas faziam direto no banco — a MESMA chamada e a MESMA resposta
  // ({ data, error }) de antes; quem chama trata o resultado como já tratava (sem mudar comportamento).
  insertBlock(row: { task_id: string; start_time: string | null; end_time: string | null; revision_number: number | null }): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    return api.post(`/api/v1/tasks/${row.task_id}/time-blocks`, { start_time: row.start_time, end_time: row.end_time, revision_number: row.revision_number }).then(asPostgrest);
  },
  /** Os agendamentos adicionais da tarefa, do mais antigo ao mais novo (o carrossel do modal). */
  getTaskBlocks(taskId: string): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    return api.get(`/api/v1/tasks/${taskId}/time-blocks`).then(asPostgrest);
  },
  insertBlockReturning(row: { task_id: string; start_time: string | null; end_time: string | null; revision_number: number | null }): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    // a resposta da API ja e a linha (id, task_id, start_time, end_time, created_at, revision_number)
    return api.post(`/api/v1/tasks/${row.task_id}/time-blocks`, { start_time: row.start_time, end_time: row.end_time, revision_number: row.revision_number }).then(asPostgrest);
  },
  updateBlockTimes(blockId: string, startISO: string, endISO: string): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    return api.patch(`/api/v1/time-blocks/${blockId}`, { start_time: startISO, end_time: endISO }).then(asPostgrest);
  },
  /** Item 278.1b: move ou estica um agendamento e confere que o banco gravou (0 linhas = o banco não deixou). */
  async updateBlockTimesChecked(blockId: string, startISO: string, endISO: string): Promise<{ success: boolean; error?: string }> {
    // recusa explicita (403 de quem nao edita a tarefa, 400 de fim antes do inicio) no lugar das "0 linhas" silenciosas
    const res = await api.patch(`/api/v1/time-blocks/${blockId}`, { start_time: startISO, end_time: endISO });
    if (res.success) return { success: true };
    return { success: false, error: res.status === 403 || res.status === 404 ? 'o banco não deixou mover o agendamento' : res.error };
  },
  deleteBlock(blockId: string): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    return api.del(`/api/v1/time-blocks/${blockId}`).then(asPostgrest);
  },
  deleteBlocksByIds(blockIds: string[]): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    // em lotes de 100 ids (tamanho da URL); para na primeira recusa
    return (async () => {
      for (let i = 0; i < blockIds.length; i += BATCH_SIZE) {
        const out = asPostgrest(await api.del('/api/v1/time-blocks', { ids: blockIds.slice(i, i + BATCH_SIZE).join(',') }));
        if (out.error) return out;
      }
      return { data: null, error: null };
    })();
  },
  deleteBlocksOfTask(taskId: string): PromiseLike<{ data: any; error: { message: string; code?: string } | null }> {
    return api.del(`/api/v1/tasks/${taskId}/time-blocks`).then(asPostgrest);
  },

  /** Item 275.5: apaga agendamentos adicionais. Erro ou 0 linhas apagadas (o banco não deixou) = falha. */
  async deleteBlocks(blockIds: string[]): Promise<{ success: boolean; error?: string }> {
    const ids = Array.from(new Set(blockIds.filter(Boolean)));
    if (ids.length === 0) return { success: true };
    // lote em que nada foi apagado e 403 (o banco nao deixou); tudo ou nada por pedido
    for (let i = 0; i < ids.length; i += BATCH_SIZE) {
      const res = await api.del('/api/v1/time-blocks', { ids: ids.slice(i, i + BATCH_SIZE).join(',') });
      if (!res.success) return { success: false, error: res.status === 403 ? 'o banco não deixou apagar os agendamentos adicionais' : res.error };
    }
    return { success: true };
  },
};
