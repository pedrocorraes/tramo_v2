import { api } from '../lib/apiClient.ts';
import { taskHoursService } from './taskHoursService.ts';
import { somarHoras, type PessoaMinutos } from '../utils/horasLancadas.ts';

// Item 299 (D1 + D3) — excluir projeto (ou proposta perdida) com segurança.
//   • com horas lançadas em qualquer tarefa → não exclui (a janela oferece Arquivar / abrir o projeto para Recolher);
//     o banco também recusa (422 tem_horas, Bloco 12 do v1);
//   • sem horas → diz o que sai (contagens) e pede "excluir". Na API a exclusão é uma chamada só (DELETE /projects/{id}):
//     o banco guarda o nome do projeto em `projeto_avulso` nos lançamentos ligados (Bloco 4) e leva o resto em cascata, e
//     a API apaga as pastas do projeto no disco (os arquivos, as fotos dos eletros, do diário e das cotações).
// Só a gestão exclui (a regra do banco).

export interface ProjectDeleteImpact {
  tarefas: number;
  /** as horas lançadas nas tarefas do projeto (null = nenhuma) */
  horas: { minutes: number; people: PessoaMinutos[]; hidden: boolean } | null;
  arquivos: number;
  pastas: number;
  referencias: number;
  eletros: number;
  atas: number;
  briefings: number;
  etapasObra: number;
  notasObra: number;
  convidados: number;
  propostas: number;
  /** as cotações do projeto (saem junto, com os arquivos delas) */
  cotacoes: number;
  /** arquivos que saem do armazenamento: os da aba Arquivos, as fotos dos eletros e do diário, os das cotações */
  arquivosNoArmazenamento: number;
  lancamentos: number;
  previstos: number;
}

export interface ProjectDeleteResult {
  success: boolean;
  error?: string;
  /** recusado por ter horas (a tela mostra a janela das horas) */
  blockedByHours?: boolean;
  arquivosRemovidos?: number;
  arquivosFalharam?: number;
  lancamentosGuardados?: number;
}

type ImpactRow = Omit<ProjectDeleteImpact, 'horas'> & { task_ids: string[] };

/** as horas lançadas em todas as tarefas do projeto (a gestão lê todos os registros) */
const horasDoProjeto = async (taskIds: string[]): Promise<ProjectDeleteImpact['horas']> => {
  if (taskIds.length === 0) return null;
  const r = await taskHoursService.getTasksHours(taskIds);
  if (!r.success) throw new Error(r.error);
  if (r.data.size === 0) return null;
  return somarHoras(Array.from(r.data.values()));
};

export const projectDeletionService = {
  async getImpact(projectId: string): Promise<{ success: true; data: ProjectDeleteImpact } | { success: false; error: string }> {
    try {
      const res = await api.get<ImpactRow>(`/api/v1/project-deletion/${projectId}`);
      if (!res.success || !res.data) return { success: false, error: res.error || 'não foi possível conferir o projeto' };
      const { task_ids, ...counts } = res.data;
      const horas = await horasDoProjeto(task_ids || []);
      return { success: true, data: { ...counts, horas } };
    } catch (error: any) {
      console.error('❌ projectDeletionService.getImpact:', error);
      return { success: false, error: error?.message || 'não foi possível conferir o projeto' };
    }
  },

  async deleteProject(projectId: string, _projectName: string): Promise<ProjectDeleteResult> {
    // a contagem dos arquivos vem antes (depois da exclusão as linhas não existem mais)
    const impact = await api.get<ImpactRow>(`/api/v1/project-deletion/${projectId}`);
    const arquivos = impact.success && impact.data ? impact.data.arquivosNoArmazenamento : 0;
    const res = await api.del<{ deleted: boolean; lancamentos_guardados?: number }>(`/api/v1/projects/${projectId}`);
    if (!res.success) {
      if (res.code === 'tem_horas' || res.code === 'cronometro_ligado') {
        return { success: false, blockedByHours: true, error: res.error || 'O projeto tem horas lançadas e não pode ser excluído.' };
      }
      if (res.status === 404 || res.status === 403) return { success: false, error: 'O projeto não foi excluído (sem permissão ou ele já não existe).' };
      return { success: false, error: res.error || 'Erro ao excluir o projeto.' };
    }
    return { success: true, arquivosRemovidos: arquivos, arquivosFalharam: 0, lancamentosGuardados: res.data?.lancamentos_guardados ?? 0 };
  },
};
