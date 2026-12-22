import { api } from '../lib/apiClient.ts';
import { situacaoProgramacao } from '../utils/programacaoSituacao.ts';

export interface LancamentoPrevisto {
  id: string;
  item: string;
  valor_previsto: number;
  mes: number;
  ano: number;
  categoria_id: string;
  cliente_id?: string | null;
  projeto_id?: string | null;
  tipo: 'receita' | 'despesa';
  recorrente: boolean;
  parcelas?: number | null;
  parcela_atual: number;
  dia_vencimento: number;
  data_inicio: string;
  observacao?: string | null;
  ativo: boolean;
  user_id: string;
  office_id: string;
  /** Item 305, Bloco 48: a caixinha "Entra na saúde do projeto?" dos lançamentos que a programação gera */
  entra_saude_projeto?: boolean;
}

export interface CreateLancamentoPrevistoParams {
  item: string;
  valor_previsto: number;
  categoria_id: string;
  cliente_id?: string | null;
  fornecedor_id?: string | null;
  projeto_id?: string | null;
  tipo: 'receita' | 'despesa';
  recorrente: boolean;
  parcelas?: number | null;
  dia_vencimento: number;
  data_inicio: string;
  observacao?: string | null;
  /** Item 305, Bloco 48: só a desmarcada é gravada (o padrão do banco é marcada) */
  entra_saude_projeto?: boolean;
}

export interface UpdateLancamentoPrevistoParams {
  item?: string;
  valor_previsto?: number;
  categoria_id?: string;
  cliente_id?: string | null;
  fornecedor_id?: string | null;
  projeto_id?: string | null;
  recorrente?: boolean;
  parcelas?: number | null;
  dia_vencimento?: number;
  data_inicio?: string;
  observacao?: string | null;
  ativo?: boolean;
  entra_saude_projeto?: boolean;
}

/** Item 299 (D5): uma programação na lista "Programações" do Orçamento, com os lançamentos dela */
export interface ProgramacaoResumo extends LancamentoPrevisto {
  pagos: number;
  pendentes: number;
}

export interface ExcluirProgramacaoResult {
  success: boolean;
  error?: string;
  /** com lançamento pago a programação não sai: fica encerrada (resposta 9) */
  resultado?: 'encerrada' | 'excluida';
  pendentesApagados?: number;
  pagosMantidos?: number;
}

const lancamentoPrevistoService = {
  async getLancamentosPrevistosAtivos(tipo?: 'receita' | 'despesa'): Promise<{ success: boolean; data?: LancamentoPrevisto[]; error?: string }> {
    const res = await api.get<LancamentoPrevisto[]>('/api/v1/finance/budgets/active', { tipo: tipo || undefined });
    return res.success ? { success: true, data: res.data || [] } : { success: false, error: res.error };
  },

  /**
   * Item 299 (D5): todas as programações do tipo — ativas e encerradas — com quantos lançamentos pagos e pendentes cada uma
   * tem. Em andamento primeiro, depois concluídas e encerradas.
   */
  async getProgramacoes(tipo: 'receita' | 'despesa'): Promise<{ success: boolean; data?: ProgramacaoResumo[]; error?: string }> {
    const res = await api.get<ProgramacaoResumo[]>('/api/v1/finance/budgets/overview', { tipo });
    if (!res.success) {
      console.error('❌ getProgramacoes:', res.error);
      return { success: false, error: res.error };
    }
    const ordem = { em_andamento: 0, concluida: 1, encerrada: 2 };
    const lista = (res.data || [])
      .map((p) => ({ ...p, pagos: Number(p.pagos) || 0, pendentes: Number(p.pendentes) || 0 }))
      .sort((a, b) => {
        const d = ordem[situacaoProgramacao(a)] - ordem[situacaoProgramacao(b)];
        return d !== 0 ? d : (a.item || '').localeCompare(b.item || '', 'pt-BR');
      });
    return { success: true, data: lista };
  },

  /**
   * Item 299 (D5, resposta 9) — "Excluir programação", numa transação no servidor: ela para de gerar e os lançamentos
   * PENDENTES dela saem (com os anexos); com lançamento pago/recebido ela fica encerrada; sem nenhum pago, sai de vez.
   */
  async excluirProgramacao(id: string): Promise<ExcluirProgramacaoResult> {
    const res = await api.del<{ resultado?: 'encerrada' | 'excluida'; pendentes_apagados?: number; pagos_mantidos?: number }>(
      `/api/v1/finance/budgets/${id}`, { delete_generated: true });
    if (!res.success) {
      console.error('❌ excluirProgramacao:', res.error);
      return { success: false, error: res.status === 403 ? 'Nada foi alterado: você não tem permissão.' : res.error };
    }
    return {
      success: true,
      resultado: res.data?.resultado || 'excluida',
      pendentesApagados: res.data?.pendentes_apagados ?? 0,
      pagosMantidos: res.data?.pagos_mantidos ?? 0,
    };
  },

  async getOrcamentoById(id: string): Promise<{ success: boolean; data?: LancamentoPrevisto; error?: string }> {
    const res = await api.get<LancamentoPrevisto>(`/api/v1/finance/budgets/${id}`);
    return res.success ? { success: true, data: res.data } : { success: false, error: res.error };
  },

  // generationError (Item 298 R5-19 do v1) nunca vem: a API cria a programação e gera os lançamentos numa transação só
  async createLancamentoPrevisto(params: CreateLancamentoPrevistoParams): Promise<{ success: boolean; data?: LancamentoPrevisto; error?: string; generationError?: string }> {
    if (params.recorrente && params.parcelas) return { success: false, error: 'Item não pode ser recorrente e parcelado ao mesmo tempo' };
    // UMA transacao: cria a programacao E gera os lancamentos (unica = so o mes do inicio; parcelada = todas as parcelas; recorrente = 12 meses).
    // Se um lancamento nao entra, a programacao tambem nao (o front de hoje deixava a programacao sozinha)
    const res = await api.post<LancamentoPrevisto & { generated?: number }>('/api/v1/finance/budgets', {
      item: params.item,
      valor_previsto: params.valor_previsto,
      categoria_id: params.categoria_id,
      cliente_id: params.cliente_id || undefined,
      fornecedor_id: params.fornecedor_id || undefined,
      projeto_id: params.projeto_id || undefined,
      tipo: params.tipo,
      recorrente: params.recorrente,
      parcelas: params.parcelas || undefined,
      dia_vencimento: params.dia_vencimento,
      data_inicio: params.data_inicio,
      observacao: params.observacao || undefined,
      // Item 305, Bloco 48: só a desmarcada vai (o padrão do banco é marcada)
      entra_saude_projeto: params.entra_saude_projeto === false ? false : undefined,
    });
    if (!res.success || !res.data) {
      console.error('Error creating lançamento previsto:', res.error);
      return { success: false, error: res.error };
    }
    const { generated: _generated, ...orcamento } = res.data;
    return { success: true, data: orcamento as LancamentoPrevisto };
  },

  async updateLancamentoPrevisto(id: string, params: UpdateLancamentoPrevistoParams): Promise<{ success: boolean; data?: LancamentoPrevisto; error?: string }> {
    if (params.recorrente && params.parcelas) return { success: false, error: 'Item não pode ser recorrente e parcelado ao mesmo tempo' };
    // edita a programacao (nao mexe nos lancamentos ja gerados)
    const res = await api.patch<LancamentoPrevisto>(`/api/v1/finance/budgets/${id}`, params);
    return res.success ? { success: true, data: res.data } : { success: false, error: res.error };
  },

  async updateFutureLancamentos(orcamentoId: string, params: UpdateLancamentoPrevistoParams): Promise<{ success: boolean; updatedCount?: number; error?: string }> {
    // item, valor, categoria, cliente, projeto e observacao nos lancamentos NAO PAGOS de hoje em diante
    const body: Record<string, unknown> = {};
    if (params.item !== undefined) body.item = params.item;
    if (params.valor_previsto !== undefined) body.valor_previsto = params.valor_previsto;
    if (params.categoria_id !== undefined) body.categoria_id = params.categoria_id;
    if (params.cliente_id !== undefined) body.cliente_id = params.cliente_id;
    if (params.projeto_id !== undefined) body.projeto_id = params.projeto_id;
    if (params.observacao !== undefined) body.observacao = params.observacao;
    if (Object.keys(body).length === 0) return { success: true, updatedCount: 0 };
    const res = await api.patch<{ updated_count: number }>(`/api/v1/finance/budgets/${orcamentoId}/future-transactions`, body);
    if (!res.success) {
      return { success: false, error: res.status === 409 ? 'Conflito ao atualizar lançamentos: já existe um lançamento com as mesmas características.' : res.error };
    }
    return { success: true, updatedCount: res.data?.updated_count ?? 0 };
  },

  /** Item 299: prefira excluirProgramacao (o mesmo DELETE, com o resultado da tela nova) */
  async deleteLancamentoPrevisto(id: string, deleteGeneratedLancamentos: boolean = false): Promise<{ success: boolean; paidKeptCount?: number; error?: string }> {
    // com delete_generated os NAO pagos saem; os pagos (e, sem a opcao, todos) ficam soltos — o banco zera a origem
    const res = await api.del<{ paid_kept_count: number }>(`/api/v1/finance/budgets/${id}`, deleteGeneratedLancamentos ? { delete_generated: true } : undefined);
    if (!res.success) {
      console.error('Error deleting lançamento previsto:', res.error);
      return { success: false, error: res.error };
    }
    return { success: true, paidKeptCount: res.data?.paid_kept_count ?? 0 };
  },

  async generateAllInstallments(_orcamentoId: string, _totalParcelas: number, _dataInicio: string, _diaVencimento: number): Promise<{ success: boolean; generated?: number; error?: string }> {
    // no modo API as parcelas nascem junto com a programacao (createLancamentoPrevisto), na mesma transacao
    return { success: true, generated: 0 };
  },

  async generateRecurrentLancamentosAhead(_orcamentoId: string, _dataInicio: string, _diaVencimento: number, _mesesAFrente: number = 12): Promise<{ success: boolean; generated?: number; error?: string }> {
    // idem: os 12 meses nascem com a programacao; para estender a janela use generateLancamentosForMonth (abrir o mes)
    return { success: true, generated: 0 };
  },

  // Item 275.3 (A18 do 274.14): devolve também os itens que NÃO puderam ser gerados (failedItems) — antes a falha de um
  // lançamento previsto era ignorada em silêncio e a tela não dizia nada
  async generateLancamentosForMonth(ano: number, mes: number, tipo?: 'receita' | 'despesa'): Promise<{ success: boolean; failedItems?: string[]; generated?: number; error?: string }> {
    // "abrir o mes": completa o que falta de cada programacao ativa, sem duplicar mesmo com varias telas abertas (trava por programacao);
    // uma programacao que falha NAO derruba as outras (failed_items)
    const res = await api.post<{ generated: number; failed_items?: string[] }>('/api/v1/finance/budgets/generate-month', { ano, mes, tipo: tipo || undefined });
    if (!res.success) {
      console.error('Error generating lançamentos for month:', res.error);
      return { success: false, error: res.error };
    }
    return { success: true, generated: res.data?.generated ?? 0, failedItems: res.data?.failed_items || [] };
  },

  async generateLancamentosForOrcamento(_orcamentoId: string, _mes: number, _ano: number): Promise<{ success: boolean; generated?: number; error?: string }> {
    // o lancamento do mes de inicio nasce com a programacao (pagamento unico)
    return { success: true, generated: 0 };
  },

  async createOrGetSubcategory(rootCategoryId: string, subcategoryName: string, tipo: 'receita' | 'despesa'): Promise<{ success: boolean; categoryId?: string; error?: string }> {
    // reaproveita a que ja existe no mesmo lugar (200) ou cria (201), com trava por chave
    const res = await api.post<{ id: string }>('/api/v1/finance/categories', { name: subcategoryName, tipo, parent_id: rootCategoryId });
    return res.success && res.data ? { success: true, categoryId: res.data.id } : { success: false, error: res.error };
  },

  async deleteLancamentosFuturos(orcamentoId: string, apartirDe?: string): Promise<{ success: boolean; deletedCount?: number; error?: string }> {
    const res = await api.del<{ deleted_count: number }>(`/api/v1/finance/budgets/${orcamentoId}/future-transactions`, { from: apartirDe || undefined });
    return res.success ? { success: true, deletedCount: res.data?.deleted_count ?? 0 } : { success: false, error: res.error };
  },

  async updateDiaVencimentoRecorrente(
    orcamentoId: string,
    novoDia: number,
    mode: 'current' | 'future'
  ): Promise<{ success: boolean; regeneratedCount?: number; error?: string }> {
    // current: so o dia da programacao; future: apaga os nao pagos de hoje em diante e gera 12 meses no dia novo (o dia 31 vale ate o fim de cada mes)
    const res = await api.post<{ regenerated_count: number }>(`/api/v1/finance/budgets/${orcamentoId}/due-day`, { dia: novoDia, mode });
    return res.success ? { success: true, regeneratedCount: res.data?.regenerated_count ?? 0 } : { success: false, error: res.error };
  },

  extractInstallmentNumber(descricao: string): { current: number; total: number } | null {
    const match = descricao.match(/\(Parcela (\d+)\/(\d+)\)/);
    if (match) {
      return {
        current: parseInt(match[1]),
        total: parseInt(match[2])
      };
    }
    return null;
  },

  calculateMonthOffset(dataOriginal: string, novaData: string): number {
    const [anoOrig, mesOrig] = dataOriginal.split('-').map(Number);
    const [anoNovo, mesNovo] = novaData.split('-').map(Number);
    return (anoNovo - anoOrig) * 12 + (mesNovo - mesOrig);
  },

  async shiftInstallmentsDates(
    _orcamentoId: string,
    _lancamentoAtualId: string | null,
    _monthOffset: number,
    _novoDiaVencimento: number,
    _mode: 'future' | 'all',
    _incluirPagas: boolean = false
  ): Promise<{ success: boolean; updatedCount?: number; paidCount?: number; unpaidCount?: number; error?: string }> {
    // no modo API quem empurra as parcelas e a chamada unica de updateDataInicioParcelado (installments/change-date), que ja recebe a data nova
    return { success: false, error: 'Use updateDataInicioParcelado para mudar a data das parcelas.' };
  },

  async updateCurrentAndFutureInstallments(
    orcamentoId: string,
    lancamentoAtualId: string | null,
    novoDiaVencimento: number,
    mode: 'current' | 'future' | 'all' = 'future'
  ): Promise<{ success: boolean; updatedCount?: number; error?: string }> {
    if (novoDiaVencimento < 1 || novoDiaVencimento > 31) return { success: false, error: 'Dia inválido. Escolha um valor entre 1 e 31' };
    const res = await api.post<{ updated_count: number }>(`/api/v1/finance/budgets/${orcamentoId}/installments/change-date`, { dia: novoDiaVencimento, mode, lancamento_id: lancamentoAtualId || undefined });
    return res.success ? { success: true, updatedCount: res.data?.updated_count ?? 0 } : { success: false, error: res.error };
  },

  async updateDataInicioParcelado(
    orcamentoId: string,
    lancamentoAtualId: string | null,
    novoDiaVencimento: number,
    mode: 'current' | 'future' | 'all' = 'future',
    novaDataCompleta?: string,
    incluirPagas: boolean = false
  ): Promise<{ success: boolean; updatedCount?: number; paidCount?: number; unpaidCount?: number; error?: string; monthChanged?: boolean }> {
    // so o dia, ou o dia E a data: se a data nova cai em OUTRO mes, as parcelas andam o mesmo numero de meses (so as abertas, ou tambem as pagas com incluir_pagas)
    const res = await api.post<{ updated_count: number; paid_count?: number; unpaid_count?: number; month_changed?: boolean }>(`/api/v1/finance/budgets/${orcamentoId}/installments/change-date`, {
      dia: novoDiaVencimento,
      mode,
      lancamento_id: lancamentoAtualId || undefined,
      nova_data: novaDataCompleta || undefined,
      incluir_pagas: incluirPagas || undefined,
    });
    if (!res.success) return { success: false, error: res.error };
    return { success: true, updatedCount: res.data?.updated_count ?? 0, paidCount: res.data?.paid_count, unpaidCount: res.data?.unpaid_count, monthChanged: res.data?.month_changed };
  },

  async getInstallmentCounts(orcamentoId: string): Promise<{ success: boolean; paidCount?: number; unpaidCount?: number; error?: string }> {
    const res = await api.get<{ paid_count: number; unpaid_count: number }>(`/api/v1/finance/budgets/${orcamentoId}/installment-counts`);
    return res.success ? { success: true, paidCount: res.data?.paid_count ?? 0, unpaidCount: res.data?.unpaid_count ?? 0 } : { success: false, error: res.error };
  },

  async updateDataInicioRecorrente(
    orcamentoId: string,
    novaDataInicio: string,
    marcarComoPago: boolean = false,
    // Item 298 (R5-15): "Excluir lançamentos existentes no período" da janela Estender — só os NÃO pagos saem (com os anexos)
    deleteExistingInGap: boolean = false
  ): Promise<{ success: boolean; createdCount?: number; gapMonths?: string[]; deletedCount?: number; error?: string }> {
    // estende o inicio para tras: cria os meses que faltam (pula os que ja existem) e devolve os meses criados ("Ago/2051"); tudo numa transacao
    const res = await api.post<{ created_count: number; gap_months: string[]; deleted_count?: number }>(`/api/v1/finance/budgets/${orcamentoId}/extend-backward`, {
      nova_data_inicio: novaDataInicio, marcar_como_pago: marcarComoPago || undefined, delete_existing_in_gap: deleteExistingInGap || undefined,
    });
    return res.success
      ? { success: true, createdCount: res.data?.created_count ?? 0, gapMonths: res.data?.gap_months || [], deletedCount: res.data?.deleted_count ?? 0 }
      : { success: false, error: res.error };
  },

  calculateGapMonths(novaDataInicio: string, antigaDataInicio: string): string[] {
    const [novoAno, novoMes] = novaDataInicio.split('-').map(Number);
    const [antigoAno, antigoMes] = antigaDataInicio.split('-').map(Number);

    const novaDataNum = novoAno * 12 + novoMes;
    const antigaDataNum = antigoAno * 12 + antigoMes;

    if (novaDataNum >= antigaDataNum) {
      return [];
    }

    const gapMonths: string[] = [];
    const monthNames = ['', 'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

    let mesAtual = novoMes;
    let anoAtual = novoAno;

    while (anoAtual * 12 + mesAtual < antigaDataNum) {
      gapMonths.push(`${monthNames[mesAtual]}/${anoAtual}`);

      mesAtual++;
      if (mesAtual > 12) {
        mesAtual = 1;
        anoAtual++;
      }
    }

    return gapMonths;
  },

  async getEarliestLancamentoDate(orcamentoId: string): Promise<{ success: boolean; data?: string; error?: string }> {
    const res = await api.get<string | null>(`/api/v1/finance/budgets/${orcamentoId}/earliest-date`);
    return res.success ? { success: true, data: res.data || undefined } : { success: false, error: res.error };
  },

  async getLancamentosInPeriod(
    orcamentoId: string,
    startDate: string,
    endDate: string
  ): Promise<{ success: boolean; total?: number; paid?: number; unpaid?: number; error?: string }> {
    // fim EXCLUSIVO, como no front
    const res = await api.get<{ total: number; paid: number; unpaid: number }>(`/api/v1/finance/budgets/${orcamentoId}/transactions-count`, { start: startDate, end: endDate });
    return res.success ? { success: true, total: res.data?.total ?? 0, paid: res.data?.paid ?? 0, unpaid: res.data?.unpaid ?? 0 } : { success: false, error: res.error };
  },

  async hasPaidLancamentos(orcamentoId: string): Promise<{ success: boolean; hasPaid?: boolean; paidCount?: number; error?: string }> {
    const res = await api.get<{ has_paid: boolean; paid_count: number }>(`/api/v1/finance/budgets/${orcamentoId}/paid-count`);
    return res.success ? { success: true, hasPaid: !!res.data?.has_paid, paidCount: res.data?.paid_count ?? 0 } : { success: false, error: res.error };
  },

  // ── BUG-17 (10/10/2026, Item 243) ──────────────────────────────────────────
  // Os três métodos abaixo eram chamados por EditLancamentoModalWithScope.tsx
  // (edição de data de um lançamento gerado por orçamento RECORRENTE), mas não
  // existiam neste service: qualquer uma das três janelas de série caía em
  // "... is not a function". Semântica combinada com as janelas
  // ExtendRecurringBackwardModal, ShortenRecurringModal e ChangeDueDayModal.

  /**
   * Quantos lançamentos desta série já existem nos meses do "buraco" entre a
   * nova data de início (anterior) e a antiga. A janela "estender para trás"
   * usa o número para avisar que alguns meses já têm lançamento.
   * O período vai do 1º dia do mês novo até o 1º dia do mês de início antigo,
   * EXCLUSIVE (getLancamentosInPeriod usa `.lt(fim)`): o mês antigo não entra.
   */
  async getExistingLancamentosInGap(
    orcamentoId: string,
    novaDataInicio: string,
    antigaDataInicio: string
  ): Promise<{ success: boolean; count?: number; error?: string }> {
    const inicio = `${novaDataInicio.substring(0, 7)}-01`;
    const fim = `${antigaDataInicio.substring(0, 7)}-01`;
    const result = await this.getLancamentosInPeriod(orcamentoId, inicio, fim);
    return { success: result.success, count: result.total ?? 0, error: result.error };
  },

  /**
   * Muda o dia de vencimento dos lançamentos de uma série recorrente.
   *   'current_only'       → só o lançamento editado
   *   'current_and_future' → o editado e todos com data igual ou posterior
   *   'all'                → a série inteira
   * includePaid = false ignora os já pagos/recebidos (exceto em 'current_only',
   * que é uma escolha explícita sobre um único lançamento). Nos dois últimos
   * escopos grava o novo dia em orcamentos.dia_vencimento, que vale para os
   * meses que ainda serão gerados.
   */
  async updateDueDayWithScope(
    orcamentoId: string,
    lancamentoId: string,
    novoDia: number,
    scope: 'current_only' | 'current_and_future' | 'all',
    includePaid: boolean = false
  ): Promise<{ success: boolean; updatedCount?: number; error?: string }> {
    if (novoDia < 1 || novoDia > 31) return { success: false, error: 'Dia inválido. Escolha um valor entre 1 e 31' };
    // current_only, current_and_future ou all (com ou sem os pagos); o dia 31 vale ate o fim de cada mes
    const res = await api.post<{ updated_count: number }>(`/api/v1/finance/budgets/${orcamentoId}/due-day-scope`, { lancamento_id: lancamentoId, dia: novoDia, scope, include_paid: includePaid });
    return res.success ? { success: true, updatedCount: res.data?.updated_count ?? 0 } : { success: false, error: res.error };
  },

  /**
   * Adianta a data de início de uma série recorrente (novo início DEPOIS do
   * atual) e decide o que fazer com os lançamentos dos meses que ficam para trás:
   *   'keep_all'      → ficam como estão
   *   'delete_unpaid' → apaga só os não pagos/recebidos anteriores ao novo início
   * Lançamentos já pagos/recebidos nunca são apagados por aqui (decisão do
   * Pedro, 10/10/2026 — a opção "apagar todos" foi removida da janela).
   */
  async shortenRecurring(
    orcamentoId: string,
    novaDataInicio: string,
    deleteMode: 'keep_all' | 'delete_unpaid',
    // Item 298 (R5-14): o lançamento que está sendo editado (vai para o novo início) nunca é apagado por aqui
    keepLancamentoId?: string | null
  ): Promise<{ success: boolean; deletedCount?: number; error?: string }> {
    // encurtar: keep_all so muda o inicio; delete_unpaid apaga tambem os NAO pagos anteriores (os pagos nunca saem), com os anexos
    const res = await api.post<{ deleted_count: number }>(`/api/v1/finance/budgets/${orcamentoId}/shorten`, {
      nova_data_inicio: novaDataInicio, delete_mode: deleteMode, keep_lancamento_id: keepLancamentoId || undefined,
    });
    return res.success ? { success: true, deletedCount: res.data?.deleted_count ?? 0 } : { success: false, error: res.error };
  }
};

export { lancamentoPrevistoService };