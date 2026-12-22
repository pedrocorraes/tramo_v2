import { api } from '../lib/apiClient.ts';
import { humanizeDbMessage } from '../utils/dbRoleMessage.ts';
import { ordenarPeriodos, type DrePeriodo, type DrePeriodos } from '../utils/dreGroups.ts';

// Bloco 58 (decisões do Pedro, 11/12/2026): os períodos da linha da DRE da pessoa (transaction_category_dre_periods). Só o
// banco grava (a troca de Sócio anota "a partir de hoje"); a tela lê, junto com as categorias, para a DRE usar a linha que
// valia na data de caixa de cada lançamento e Categorias mostrar o "(desde …)" e o histórico.
// GET /api/v1/finance/categories/dre-periods, em páginas de 1.000; vale_a_partir_de vem como texto ('-infinity' = desde sempre).

const PAGINA = 1000;

interface LinhaPeriodo { category_id: string; vale_a_partir_de: string; dre_group: string | null; motivo: string | null }

export interface DrePeriodosLidos {
  periodos: DrePeriodos;
  /** false = a leitura falhou */
  available: boolean;
}

export const drePeriodService = {
  /** No v2 a tabela sempre existe (migration 014). */
  knownAvailable: (): boolean | null => true,

  /** Os períodos do escritório, por categoria e em ordem. */
  async listar(): Promise<{ success: boolean; data: DrePeriodosLidos; error?: string }> {
    const vazio: DrePeriodosLidos = { periodos: new Map(), available: false };
    const linhas: LinhaPeriodo[] = [];
    for (let offset = 0; ; offset += PAGINA) {
      const res = await api.get<LinhaPeriodo[]>('/api/v1/finance/categories/dre-periods', { offset, limit: PAGINA });
      if (!res.success) {
        console.error('❌ drePeriodService.listar:', res.error);
        return { success: false, data: vazio, error: humanizeDbMessage(res.error) || 'Erro ao ler o histórico da linha da DRE.' };
      }
      const pagina = res.data || [];
      linhas.push(...pagina);
      if (pagina.length < PAGINA) break;
    }
    const porCategoria = new Map<string, DrePeriodo[]>();
    for (const l of linhas) {
      const lista = porCategoria.get(l.category_id) || [];
      lista.push({ desde: String(l.vale_a_partir_de), dre_group: l.dre_group, motivo: l.motivo });
      porCategoria.set(l.category_id, lista);
    }
    const periodos: DrePeriodos = new Map();
    porCategoria.forEach((lista, id) => periodos.set(id, ordenarPeriodos(lista)));
    return { success: true, data: { periodos, available: true } };
  },

  /** A tabela existe (para o texto do aviso da troca de Sócio): no v2, sempre. */
  async disponivel(): Promise<boolean> {
    return true;
  },
};
