import { api } from '../lib/apiClient.ts';
import { humanizeDbMessage } from '../utils/dbRoleMessage.ts';

// Bloco 60 (decisões do Pedro, 13/12/2026): a exclusão de um convite pendente. A janela lista o que é do convite (as tarefas e
// os itens de checklist de que ele é responsável, e as horas em nome dele: GET /team/members/:id/invite-links) e a exclusão é a
// função do banco excluir_convite (DELETE /team/members/:id?novo_responsavel=): passa tudo para outra pessoa — ou deixa sem
// responsável, se nenhuma tarefa estiver agendada — e apaga o convite numa transação só.

export interface ConviteTarefa {
  id: string;
  nome: string;
  projeto: string;
  /** 'dd/mm/aaaa' ou 'dd/mm/aaaa a dd/mm/aaaa' (vazio = sem datas) */
  datas: string;
  /** com datas ou com agendamento na revisão de hoje (a regra do Bloco 25: tarefa agendada precisa de responsável) */
  agendada: boolean;
  concluida: boolean;
}

export interface ConviteItem {
  id: string;
  nome: string;
  tarefa: string;
  projeto: string;
}

export interface ConviteVinculos {
  tarefas: ConviteTarefa[];
  itens: ConviteItem[];
  horas: number;
}

const diaBr = (valor: string | null | undefined): string => {
  if (!valor) return '';
  const [a, m, d] = String(valor).slice(0, 10).split('-');
  return a && m && d ? `${d}/${m}/${a}` : '';
};

const datasDe = (inicio: string | null, fim: string | null): string => {
  const a = diaBr(inicio), b = diaBr(fim);
  if (a && b) return a === b ? a : `${a} a ${b}`;
  return a || b;
};

/** A mensagem da exclusão em português: as da função (código convite_* / agenda_sem_responsavel) passam como vieram; a ligação
 *  que impede vira a frase geral; nunca a mensagem crua do banco. */
export const mensagemDaExclusao = (error: { code?: string; message?: string; hint?: string } | null): string => {
  if (!error) return 'Não foi possível excluir o convite.';
  const codigo = error.code || error.hint || '';
  if (/^(convite_|agenda_sem_responsavel)/.test(codigo)) return humanizeDbMessage(error.message);
  if (codigo === 'REFERENCE' || codigo === '23503' || /foreign key|violates/i.test(error.message || '')) {
    return 'Não foi possível excluir o convite: ainda há dados do sistema ligados a esta pessoa.';
  }
  if (/[a-z_]+\(|relation |column |syntax/i.test(error.message || '')) return 'Não foi possível excluir o convite.';
  return humanizeDbMessage(error.message) || 'Não foi possível excluir o convite.';
};

interface VinculosApi {
  tarefas: { id: string; nome: string; projeto: string; start_date: string | null; due_date: string | null; agendada: boolean; concluida: boolean }[];
  itens: ConviteItem[];
  horas: number;
}

export const conviteService = {
  /** O que é do convite: as tarefas e os itens de que ele é responsável, e quantos registros de horas há em nome dele. */
  async vinculos(conviteId: string): Promise<{ success: boolean; data?: ConviteVinculos; error?: string }> {
    const res = await api.get<VinculosApi>(`/api/v1/team/members/${conviteId}/invite-links`);
    if (!res.success || !res.data) {
      console.error('❌ conviteService.vinculos:', res.error);
      return { success: false, error: 'Não foi possível conferir as tarefas e os itens deste convite.' };
    }
    return {
      success: true,
      data: {
        tarefas: (res.data.tarefas || []).map((t) => ({
          id: t.id,
          nome: t.nome,
          projeto: t.projeto,
          datas: datasDe(t.start_date, t.due_date),
          agendada: t.agendada === true,
          concluida: t.concluida === true,
        })),
        itens: res.data.itens || [],
        horas: Number(res.data.horas) || 0,
      },
    };
  },

  /** Exclui o convite pela função do banco: tudo passa para `novoResponsavel` (ou fica sem responsável, com null). */
  async excluir(conviteId: string, novoResponsavel: string | null, _temVinculos: boolean): Promise<{ success: boolean; error?: string }> {
    const res = await api.del(`/api/v1/team/members/${conviteId}`, novoResponsavel ? { novo_responsavel: novoResponsavel } : undefined);
    if (res.success) return { success: true };
    console.error('❌ conviteService.excluir:', res.error);
    if (res.status === 404) return { success: false, error: 'Nada foi excluído: sem permissão para excluir este convite (ou ele já não existe).' };
    return { success: false, error: mensagemDaExclusao({ code: res.code, message: res.error }) };
  },
};
