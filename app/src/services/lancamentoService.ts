import { api } from '../lib/apiClient.ts';
import { notAfterToday } from '../utils/paymentDate.ts';
import { Anexo } from './anexoService';

export interface Lancamento {
  id: string;
  user_id: string;
  office_id: string; // Novo campo
  descricao: string;
  valor: number;
  tipo: 'receita' | 'despesa';
  data_transacao: string;
  categoria_id: string;
  cliente_id?: string | null;
  cliente_avulso?: string | null;
  fornecedor_id?: string | null;
  projeto_id?: string | null;
  projeto_avulso?: string | null;
  pago: boolean;
  /** Item 271.20 (#42-F): data real do pagamento (Item 262); nula = não pago ou não sabemos quando */
  data_pagamento?: string | null;
  orcamento_origem_id?: string | null;
  observacao?: string | null;
  created_at: string;
  anexos?: Anexo[];
  /** Item 305, Bloco 48 (13/11/2026): entra na saúde do projeto (o recebido e o % do contrato; o portal do cliente) */
  entra_saude_projeto?: boolean;
  categoria?: {
    id?: string;
    parent_id?: string | null;
    dre_group?: string | null;
    supplier_id?: string | null;
    name: string;
    cor: string;
    icone: string;
  };
  cliente?: {
    id: string;
    name: string;
    nome_completo?: string;
    email?: string;
  } | null;
  fornecedor?: {
    id: string;
    name: string;
  } | null;
  projeto?: {
    id: string;
    title: string;
    nome_project?: string;
    cliente_id?: string;
    cliente?: {
      id: string;
      name: string;
    } | null;
  } | null;
}

export interface CreateLancamentoParams {
  descricao: string;
  valor: number;
  tipo: 'receita' | 'despesa';
  data_transacao: string;
  categoria_id: string;
  cliente_id?: string | null;
  cliente_avulso?: string | null;
  fornecedor_id?: string | null;
  projeto_id?: string | null;
  projeto_avulso?: string | null;
  pago?: boolean;
  /** Item 272.30: data do pagamento de um lançamento que já nasce pago; nulo = o banco decide (Item 262) */
  data_pagamento?: string | null;
  orcamento_origem_id?: string | null;
  observacao?: string | null;
  /** Item 305, Bloco 48: a caixinha "Entra na saúde do projeto?" (ausente = o padrão do banco, marcada) */
  entra_saude_projeto?: boolean;
}

export interface UpdateLancamentoParams {
  descricao?: string;
  valor?: number;
  tipo?: 'receita' | 'despesa';
  data_transacao?: string;
  categoria_id?: string;
  cliente_id?: string | null;
  cliente_avulso?: string | null;
  fornecedor_id?: string | null;
  projeto_id?: string | null;
  projeto_avulso?: string | null;
  pago?: boolean;
  /** Item 271.20 (#42-F): só faz sentido com pago = true; nulo/ausente deixa o gatilho decidir (hoje) */
  data_pagamento?: string | null;
  orcamento_origem_id?: string | null;
  observacao?: string | null;
  entra_saude_projeto?: boolean;
}

/** Item 305 (f): uma linha da ficha do fornecedor — por projeto, o pago e o a pagar (despesas) e o recebido e o a receber (comissões) */
export interface ResumoFornecedorProjeto {
  projetoId: string | null;
  projetoNome: string;
  pago: number;
  aPagar: number;
  recebido: number;
  aReceber: number;
}

// Item 272.24: depois de salvo, a classificação do lançamento (categoria, despesa, item, projeto, cliente/fornecedor)
// não se edita. Toda edição de um lançamento salvo passa por aqui e só leva estes campos. Item 305, Bloco 48: a caixinha
// "Entra na saúde do projeto?" não é classificação — se edita depois de salvo.
export type LancamentoEditableFields = Pick<
  UpdateLancamentoParams,
  'descricao' | 'valor' | 'data_transacao' | 'pago' | 'data_pagamento' | 'observacao' | 'entra_saude_projeto'
>;
const EDITABLE_LANCAMENTO_KEYS = ['descricao', 'valor', 'data_transacao', 'pago', 'data_pagamento', 'observacao', 'entra_saude_projeto'] as const;
export const editableLancamentoFields = (updates: LancamentoEditableFields): LancamentoEditableFields => {
  const out: LancamentoEditableFields = {};
  for (const key of EDITABLE_LANCAMENTO_KEYS) {
    if (updates[key] !== undefined) (out as Record<string, unknown>)[key] = updates[key];
  }
  // Item 272.30 (ajuste): a data do pagamento nunca fica no futuro
  if (out.data_pagamento) out.data_pagamento = notAfterToday(out.data_pagamento);
  return out;
};

// Modo API: a recusa do servidor com a mensagem da tela (403 = sem permissao; os REF-* ja trazem o texto de categoria/cliente/fornecedor/projeto)
const apiLancamentoError = (res: { status: number; error?: string }, fallback: string): string =>
  res.status === 403 ? 'Você não tem permissão para salvar este lançamento.' : (res.error || fallback);

const lancamentoService = {
  /**
   * Item 298 (D1/D2): os lançamentos DO PERÍODO (ano, ou ano e mês) por qualquer das duas datas — o vencimento no período
   * OU pago com a data do pagamento no período (period=both). Quem lê aplica a regra dele com `utils/dataDeCaixa.ts`.
   * owner/admin; sem o corte de 1000 linhas; categoria, cliente, fornecedor e projeto embutidos.
   */
  async getLancamentos(ano?: number, mes?: number, status?: 'pago' | 'pendente'): Promise<{ success: boolean; data?: Lancamento[]; error?: string }> {
    const res = await api.get<any[]>('/api/v1/finance/transactions', {
      ano: ano || undefined, mes: ano && mes ? mes : undefined, status: status || undefined, period: ano ? 'both' : undefined,
    });
    if (!res.success) {
      console.error('Error fetching lancamentos:', res.error);
      return { success: false, error: res.error };
    }
    return { success: true, data: transformLancamentos(res.data || []) };
  },

  // Item 271.7 (BUG-14): soma dos lançamentos PAGOS anteriores a uma data (para o "Caixa inicial" do Fluxo de
  // Caixa partir do saldo inicial + o que já passou pelo caixa), com a mesma regra do Dashboard Financeiro:
  // respeita a data de início da configuração e só conta lançamento com categoria. Pagina em lotes de 1000.
  async getSaldoPagoAntesDe(dataLimite: string, dataInicio?: string | null): Promise<{ success: boolean; data?: { receitas: number; despesas: number }; error?: string }> {
    // os pagos com categoria antes da data (e desde o inicio), somados no servidor
    const res = await api.get<{ receitas: number; despesas: number }>('/api/v1/finance/transactions/balance-before', { date: dataLimite, start: dataInicio || undefined });
    if (!res.success) {
      console.error('❌ Error fetching saldo anterior:', res.error);
      return { success: false, error: res.error };
    }
    return { success: true, data: { receitas: res.data?.receitas ?? 0, despesas: res.data?.despesas ?? 0 } };
  },

  /**
   * Item 298 (D1): soma dos lançamentos PAGOS com a DATA DE CAIXA (pagamento; sem ela, o vencimento) entre a data de início
   * do controle (se houver) e `ate`, inclusive. Só conta lançamento com categoria.
   */
  async getSaldoPagoPorCaixa(ate: string, dataInicio?: string | null): Promise<{ success: boolean; data?: { receitas: number; despesas: number }; error?: string }> {
    const totals = { receitas: 0, despesas: 0 };
    if (dataInicio && dataInicio > ate) return { success: true, data: totals };
    const res = await api.get<any[]>('/api/v1/finance/transactions', { status: 'pago', cash_to: ate, cash_from: dataInicio || undefined });
    if (!res.success) {
      console.error('❌ Error fetching saldo pago por caixa:', res.error);
      return { success: false, error: res.error };
    }
    for (const l of res.data || []) {
      if (!l.categoria_id) continue;
      const v = Number(l.valor) || 0;
      if (l.tipo === 'receita') totals.receitas += v; else if (l.tipo === 'despesa') totals.despesas += v;
    }
    return { success: true, data: totals };
  },

  /** Os anos que a página de Relatórios oferece (do início do Financeiro ou do primeiro lançamento até o último ou o ano que vem) */
  async getAnosDosRelatorios(): Promise<{ success: boolean; data?: { de: number; ate: number }; error?: string }> {
    const res = await api.get<{ de: number; ate: number }>('/api/v1/finance-reports/years');
    if (!res.success || !res.data) {
      console.error('❌ Erro ao ler os anos dos relatórios:', res.error);
      return { success: false, error: 'Não foi possível ler o período do Financeiro.' };
    }
    return { success: true, data: { de: Number(res.data.de), ate: Number(res.data.ate) } };
  },

  /** Item 305: os fornecedores já usados nos lançamentos, por categoria (consulta na página de Categorias) */
  async getFornecedoresUsadosPorCategoria(): Promise<{ success: boolean; data?: { categoria_id: string; fornecedor_id: string; nome: string; lancamentos: number; projetos: string[] }[]; error?: string }> {
    const res = await api.get<any[]>('/api/v1/finance/transactions');
    if (!res.success) {
      console.error('❌ Erro ao ler os fornecedores usados por categoria:', res.error);
      return { success: false, error: 'Não foi possível ler os fornecedores usados.' };
    }
    const porChave = new Map<string, { categoria_id: string; fornecedor_id: string; nome: string; lancamentos: number; projetos: string[] }>();
    for (const l of res.data || []) {
      if (!l.categoria_id || !l.fornecedor_id) continue;
      const chave = `${l.categoria_id}|${l.fornecedor_id}`;
      const atual = porChave.get(chave) || { categoria_id: l.categoria_id, fornecedor_id: l.fornecedor_id, nome: l.fornecedor?.name || 'fornecedor excluído', lancamentos: 0, projetos: [] as string[] };
      atual.lancamentos += 1;
      const projeto = (l.projeto?.nome_project || l.projeto?.title || l.projeto_avulso || '').trim();
      if (projeto && !atual.projetos.includes(projeto)) atual.projetos.push(projeto);
      porChave.set(chave, atual);
    }
    return { success: true, data: [...porChave.values()] };
  },

  /** Item 305 (f): a ficha do fornecedor — por projeto, o pago/a pagar (despesas) e o recebido/a receber (comissões) */
  async getResumoDoFornecedor(fornecedorId: string): Promise<{ success: boolean; data?: ResumoFornecedorProjeto[]; error?: string }> {
    const res = await api.get<any[]>('/api/v1/finance/transactions', { fornecedor_id: fornecedorId });
    if (!res.success) {
      console.error('❌ Erro ao ler o resumo do fornecedor:', res.error);
      return { success: false, error: 'Não foi possível ler os lançamentos do fornecedor.' };
    }
    const porProjeto = new Map<string, ResumoFornecedorProjeto>();
    for (const l of res.data || []) {
      const nome = (l.projeto?.nome_project || l.projeto?.title || l.projeto_avulso || '').trim();
      const chave = l.projeto_id || (nome ? `avulso:${nome.toLowerCase()}` : 'sem-projeto');
      const r = porProjeto.get(chave) || { projetoId: l.projeto_id || null, projetoNome: nome || 'Sem projeto', pago: 0, aPagar: 0, recebido: 0, aReceber: 0 };
      const v = Number(l.valor) || 0;
      if (l.tipo === 'despesa') { if (l.pago) r.pago += v; else r.aPagar += v; }
      else { if (l.pago) r.recebido += v; else r.aReceber += v; }
      porProjeto.set(chave, r);
    }
    const lista = [...porProjeto.values()].sort((a, b) => (a.projetoId ? 0 : 1) - (b.projetoId ? 0 : 1) || a.projetoNome.localeCompare(b.projetoNome, 'pt-BR'));
    return { success: true, data: lista };
  },

  /**
   * Item 298 (ajuste 9): há um lançamento da mesma programação depois deste? Sem um posterior, este é o ÚLTIMO mês
   * gerado — a janela oferece "Encerrar a programação neste mês". `ativa`: a programação ainda gera.
   */
  async hasLaterInSeries(orcamentoOrigemId: string, dataTransacao: string): Promise<{ success: boolean; hasLater?: boolean; ativa?: boolean; error?: string }> {
    const [later, prog] = await Promise.all([
      api.get<any[]>('/api/v1/finance/transactions', { orcamento_id: orcamentoOrigemId, after: dataTransacao }),
      api.get<{ ativo?: boolean }>(`/api/v1/finance/budgets/${orcamentoOrigemId}`),
    ]);
    if (!later.success) return { success: false, error: later.error };
    if (!prog.success && prog.status !== 404) return { success: false, error: prog.error };
    return { success: true, hasLater: (later.data || []).length > 0, ativa: !!prog.data?.ativo };
  },

  // Investigação 8, Etapa 4 ("Todo o Projeto") — busca TODAS as receitas de
  // TODOS os anos. Filtra tipo='receita' na própria query (não depois, em JS) pra
  // reduzir o volume trafegado, e pagina em lotes de 1000 (CLAUDE.md §7 — o
  // limite de linhas por consulta corta em silêncio acima disso) até não sobrar mais nada.
  // ⚠️ Achado: getLancamentos() acima (usado por FinanceContext/useReportData,
  // sempre com ano) tem o MESMO risco — nenhuma paginação ali, mesmo passando
  // ano — registrado no roadmap, não corrigido nesta função.
  async getAllReceitas(): Promise<{ success: boolean; data?: Lancamento[]; error?: string }> {
    const res = await api.get<any[]>('/api/v1/finance/transactions', { tipo: 'receita' });
    if (!res.success) {
      console.error('Error fetching all receitas:', res.error);
      return { success: false, error: res.error };
    }
    return { success: true, data: transformLancamentos(res.data || []) };
  },

  async getLancamentosByTipo(tipo: 'receita' | 'despesa', ano?: number, mes?: number): Promise<{ success: boolean; data?: Lancamento[]; error?: string }> {
    try {
      const result = await this.getLancamentos(ano, mes);
      if (!result.success || !result.data) {
        return result;
      }

      const filteredData = result.data.filter(l => l.tipo === tipo);
      return { success: true, data: filteredData };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  },

  async getLancamentoById(id: string): Promise<{ success: boolean; data?: Lancamento; error?: string }> {
    const res = await api.get<any>(`/api/v1/finance/transactions/${id}`);
    if (!res.success || !res.data) return { success: false, error: res.status === 404 ? 'Lançamento não encontrado' : res.error };
    return { success: true, data: transformLancamento(res.data) };
  },

  async createLancamento(params: CreateLancamentoParams): Promise<{ success: boolean; data?: Lancamento; error?: string }> {
    // escritorio e autor vem do token; categoria, cliente, fornecedor, projeto e programacao tem de ser do escritorio e a categoria do TIPO do lancamento;
    // a data do pagamento nunca fica no futuro (fuso do escritorio) e so existe se esta pago
    const res = await api.post<any>('/api/v1/finance/transactions', {
      descricao: params.descricao,
      valor: params.valor,
      tipo: params.tipo,
      data_transacao: params.data_transacao,
      categoria_id: params.categoria_id,
      cliente_id: params.cliente_id || undefined,
      cliente_avulso: params.cliente_avulso || undefined,
      fornecedor_id: params.fornecedor_id || undefined,
      projeto_id: params.projeto_id || undefined,
      projeto_avulso: params.projeto_avulso || undefined,
      pago: params.pago ?? false,
      data_pagamento: params.pago && params.data_pagamento ? notAfterToday(params.data_pagamento) : undefined,
      orcamento_origem_id: params.orcamento_origem_id || undefined,
      observacao: params.observacao || undefined,
      // Item 305, Bloco 48: só vai quando a tela decide; ausente = o padrão do banco (marcada)
      entra_saude_projeto: params.entra_saude_projeto,
    });
    if (!res.success || !res.data) {
      console.error('Error creating lancamento:', res.error);
      return { success: false, error: apiLancamentoError(res, 'Erro ao salvar o lançamento.') };
    }
    return { success: true, data: transformLancamento(res.data) };
  },

  async updateLancamento(id: string, params: UpdateLancamentoParams): Promise<{ success: boolean; data?: Lancamento; error?: string }> {
    const res = await api.patch<any>(`/api/v1/finance/transactions/${id}`, params);
    if (!res.success || !res.data) {
      console.error('Error updating lancamento:', res.error);
      return { success: false, error: apiLancamentoError(res, 'Erro ao atualizar o lançamento.') };
    }
    const { updated_count: _updated, ...row } = res.data;
    return { success: true, data: transformLancamento(row) };
  },

  async deleteLancamento(id: string): Promise<{ success: boolean; error?: string }> {
    const res = await api.del(`/api/v1/finance/transactions/${id}`);
    return res.success ? { success: true } : { success: false, error: res.error };
  },

  async deleteLancamentoWithMode(
    id: string,
    mode: 'current' | 'future' | 'all',
    orcamentoOrigemId?: string | null
  ): Promise<{ success: boolean; error?: string; deletedCount?: number; currentKeptPaid?: boolean }> {
    // "so este" ou lancamento fora de uma programacao: apaga um; "este e os proximos"/"todos": so os NAO pagos (o atual, se ja pago, fica —
    // currentKeptPaid), e a programacao e desativada — numa transacao. Os anexos dos que saem saem junto (arquivo e linha)
    const single = mode === 'current' || !orcamentoOrigemId;
    const res = await api.del<{ deleted_count?: number; current_kept_paid?: boolean }>(`/api/v1/finance/transactions/${id}`, single ? undefined : { mode });
    if (!res.success) {
      console.error('Error deleting lancamento with mode:', res.error);
      return { success: false, error: res.error };
    }
    return { success: true, deletedCount: res.data?.deleted_count ?? (single ? 1 : 0), currentKeptPaid: !!res.data?.current_kept_paid };
  },

  async updateLancamentoWithMode(
    id: string,
    mode: 'current' | 'future' | 'all',
    params: UpdateLancamentoParams,
    orcamentoOrigemId?: string | null,
    updateOnlyDay?: boolean,
    descricaoRename?: { nomeAntigo: string; nomeNovo: string },
    /** Item 298 (ajuste 8): "Incluir também os meses já pagos" — valor, descrição e observação mudam também nos já pagos (nunca pago nem data do pagamento) */
    includePaid: boolean = false
  ): Promise<{ success: boolean; error?: string; updatedCount?: number }> {
    // em future/all a serie muda NUMA transacao (Item 298): o proprio recebe tudo menos a data; os outros, so os nao pagos (ou todos com includePaid),
    // sem pago/data do pagamento, e a descricao vai pela troca de nome (preserva "(Parcela X/Y)"); update_only_day muda so o DIA (ajustado ao fim de
    // cada mes); descricao_rename renomeia as descricoes automaticas e o item da programacao; trocar o fornecedor leva a programacao junto
    const single = mode === 'current' || !orcamentoOrigemId;
    const body: Record<string, unknown> = { ...params };
    if (!single) {
      if (updateOnlyDay) body.update_only_day = true;
      if (descricaoRename) body.descricao_rename = { nome_antigo: descricaoRename.nomeAntigo, nome_novo: descricaoRename.nomeNovo };
      if (includePaid) body.include_paid = true;
    }
    const res = await api.patch<{ updated_count?: number }>(`/api/v1/finance/transactions/${id}`, body, single ? undefined : { mode });
    if (!res.success) {
      console.error('Error updating lancamento with mode:', res.error);
      return { success: false, error: single ? apiLancamentoError(res, 'Erro ao atualizar o lançamento.') : res.error };
    }
    return { success: true, updatedCount: res.data?.updated_count ?? (single ? 1 : 0) };
  },

  async togglePago(id: string): Promise<{ success: boolean; data?: Lancamento; error?: string }> {
    // inverte numa instrucao so (10 cliques ao mesmo tempo nao se perdem)
    const res = await api.post<any>(`/api/v1/finance/transactions/${id}/toggle-paid`);
    if (!res.success || !res.data) {
      console.error('Error toggling pago status:', res.error);
      return { success: false, error: res.status === 404 ? 'Lançamento não encontrado' : res.error };
    }
    return { success: true, data: transformLancamento(res.data) };
  }
};

function transformLancamento(lancamento: any): Lancamento {
  if (!lancamento) return lancamento;

  const nomeProjetoReal = lancamento.projeto?.title || lancamento.projeto?.nome_project;
  const tituloFinal = nomeProjetoReal || lancamento.projeto_avulso || '';

  return {
    ...lancamento,
    projeto_avulso: lancamento.projeto_avulso,
    cliente: lancamento.cliente ? {
      id: lancamento.cliente.id,
      name: lancamento.cliente.name || '',
      nome_completo: lancamento.cliente.name || '',
      email: lancamento.cliente.email
    } : null,

    projeto: lancamento.projeto ? {
      id: lancamento.projeto.id,
      title: tituloFinal,
      nome_project: tituloFinal,
      cliente_id: lancamento.projeto.cliente_id,
      cliente: lancamento.projeto.cliente
    } : (lancamento.projeto_avulso ? {
      id: 'avulso',
      title: lancamento.projeto_avulso,
      nome_project: lancamento.projeto_avulso,
      cliente_id: lancamento.cliente_id
    } : null)
  };
}

function transformLancamentos(lancamentos: any[]): Lancamento[] {
  return lancamentos.map(transformLancamento);
}

// Investigação 8, ajuste — renomeia a descrição só se ela foi gerada
// automaticamente a partir do nome antigo (igual, ou "Nome (Parcela X/Y)"),
// preservando o sufixo de parcela. Retorna null se a descrição foi
// customizada pelo usuário (não deve ser tocada).
export const baseDescricao = (descricao: string | null | undefined): string =>
  (descricao || '').replace(/\s*\(Parcela \d+\/\d+\)\s*$/, '').trim();

export function renameDescricaoAutomatica(descricao: string, nomeAntigo: string, nomeNovo: string): string | null {
  const trimmed = (descricao || '').trim();
  if (trimmed === nomeAntigo) return nomeNovo;
  const match = trimmed.match(/^(.*?)(\s*\(Parcela \d+\/\d+\))$/);
  if (match && match[1].trim() === nomeAntigo) return `${nomeNovo}${match[2]}`;
  return null;
}

export { lancamentoService };