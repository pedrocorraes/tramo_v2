import { api } from '../lib/apiClient.ts';

// ============================================================================
// INTERFACES
// ============================================================================

export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly';
export type RecurrenceEndType = 'never' | 'until_date' | 'after_count';

export interface RecurrenceTaskPreview {
  id: string;
  content: string;
  due_date: string | null;
}

export interface TaskRecurrence {
  id: string;
  source_task_id: string;
  office_id: string;
  frequency: RecurrenceFrequency;
  end_type: RecurrenceEndType;
  end_date: string | null;
  end_count: number | null;
  occurrences_generated: number;
  active: boolean;
  created_by: string | null;
  created_at: string;
}

// ============================================================================
// SERVICE
// ============================================================================

export const taskRecurrenceService = {
  /**
   * Cria a recorrência a partir de uma tarefa avulsa existente, marca a tarefa
   * original com recurrence_id e gera o primeiro lote de ocorrências futuras.
   */
  async createRecurrence(
    sourceTaskId: string,
    frequency: RecurrenceFrequency,
    endType: RecurrenceEndType,
    endDate?: string | null,
    endCount?: number | null,
    // Item 275.9: data da primeira repetição quando a tarefa ainda não tem data — a própria tarefa a recebe
    firstSchedule?: { start_date: string; due_date: string } | null
  ): Promise<{ success: boolean; data?: TaskRecurrence; error?: string }> {
    // UMA transacao: dar a data a tarefa (se nao tinha; sai do Standby), solta-la de uma serie antiga, criar a serie, liga-la e gerar as primeiras
    // ocorrencias — se qualquer passo falha, nada fica pela metade (o front de hoje desfaz na mao)
    const res = await api.post<TaskRecurrence & { generated?: number }>('/api/v1/task-recurrences', {
      source_task_id: sourceTaskId,
      frequency,
      end_type: endType,
      end_date: endType === 'until_date' ? endDate || undefined : undefined,
      end_count: endType === 'after_count' ? endCount || undefined : undefined,
      first_schedule: firstSchedule || undefined,
    });
    if (res.success && res.data) {
      const { generated: _generated, ...recurrence } = res.data;
      return { success: true, data: recurrence as TaskRecurrence };
    }
    console.error('Erro ao criar recorrência:', res.error);
    if (res.code === 'REC-FIRST-DATE') return { success: false, error: 'Escolha a data da primeira repetição.' };
    if (res.code === 'REC-PROJECT') return { success: false, error: 'Só tarefas avulsas (sem projeto) podem repetir' };
    return { success: false, error: res.error };
  },

  /**
   * Lê só o `active` da recorrência — usado pelo botão "Repetir" do
   * TaskDetailsModal, que não pode se basear só em `!!task.recurrence_id`: uma
   * tarefa-irmã de uma recorrência já INATIVA (ex.: ocorrência passada, nunca
   * tocada por resolveForwardUnschedule porque ele só age pra frente) continua
   * com `recurrence_id` preenchido para sempre, mesmo a série estando morta.
   * `recurrence_id` sozinho não diz se a série ainda está viva — só `active` diz.
   */
  /**
   * Item 274.28: a frequência de cada série (para o selo "Repete toda semana" nas listas). Lê em lotes de 100 ids.
   */
  async getFrequencies(ids: string[]): Promise<{ success: boolean; data?: Record<string, RecurrenceFrequency>; error?: string }> {
    const unique = Array.from(new Set(ids.filter(Boolean)));
    if (unique.length === 0) return { success: true, data: {} };
    const out: Record<string, RecurrenceFrequency> = {};
    for (let i = 0; i < unique.length; i += 100) {
      const res = await api.get<Record<string, RecurrenceFrequency>>('/api/v1/task-recurrences/frequencies', { ids: unique.slice(i, i + 100).join(',') });
      if (!res.success) {
        console.error('❌ getFrequencies:', res.error);
        return { success: false, error: res.error || 'Erro ao ler as séries' };
      }
      Object.assign(out, res.data || {});
    }
    return { success: true, data: out };
  },

  async isRecurrenceActive(
    recurrenceId: string
  ): Promise<{ success: boolean; active?: boolean; error?: string }> {
    // serie que nao existe mais = inativa (nao bloqueia o "Repetir")
    const res = await api.get<{ active: boolean } | null>(`/api/v1/task-recurrences/${recurrenceId}/status`);
    if (!res.success) {
      console.error('Erro ao verificar se a recorrência está ativa:', res.error);
      return { success: false, error: res.error };
    }
    return { success: true, active: res.data?.active ?? false };
  },

  /**
   * Gera até `periodsAhead` novas ocorrências a partir da última já gerada
   * (ou da tarefa original, se ainda nenhuma foi gerada), copiando content,
   * description, priority, assignee_id e o checklist (itens desmarcados,
   * mesmo assignee_id de cada item). NÃO copia task_time_blocks,
   * revision_count, blocked_reason, completed/completed_at nem deadline_date.
   * Preserva a duração (start_date → due_date) da linha-âncora em cada ocorrência
   * nova — devido a due_date ser o único usado como referência de data, ANTES
   * dessa correção toda ocorrência gerada nascia com start_date = due_date
   * (duração zero, perdendo o bloco de tempo original). Correção só afeta
   * geração de ocorrências NOVAS — nada retroativo nas já existentes.
   */
  async generateTasksAhead(
    _recurrenceId: string,
    _periodsAhead: number
  ): Promise<{ success: boolean; generated?: number; error?: string }> {
    // no modo API a geracao e interna do servidor (ao criar a serie e no retop, com trava; duas telas abertas ao mesmo tempo estendem UMA vez so)
    return { success: true, generated: 0 };
  },

  /**
   * Re-estica a janela de todas as recorrências ativas do escritório que estejam
   * perto de ficar sem ocorrências geradas — mesmo padrão do
   * generateLancamentosForMonth do financeiro. Pensado para ser chamado no mount
   * de GlobalCalendar.tsx, TaskCenter.tsx e UserKanban.tsx (3 pontos de entrada
   * redundantes, protegidos contra corrida pelo índice único no banco).
   */
  async retopActiveRecurrences(): Promise<{ success: boolean; generated?: number; error?: string }> {
    // abaixo de manager so as series cuja primeira tarefa e da propria pessoa; cada serie num savepoint (uma que falha nao derruba as outras)
    const res = await api.post<{ generated: number; failed?: number }>('/api/v1/task-recurrences/retop');
    if (!res.success) {
      console.error('Erro ao re-esticar recorrências de tarefas:', res.error);
      return { success: false, error: res.error };
    }
    return { success: true, generated: res.data?.generated ?? 0 };
  },

  /**
   * Compara `taskId` com TODAS as tarefas do `recurrence_id` (agendadas ou não —
   * devido a desagendamentos anteriores, due_date pode já estar nulo em ocorrências
   * mais antigas) por created_at. generateTasksAhead sempre insere em ordem
   * cronológica crescente, então created_at é um proxy confiável da ordem original
   * da série mesmo depois do due_date sumir. Usado tanto no preview (antes de
   * confirmar) quanto dentro de resolveForwardUnschedule (na hora de agir).
   */
  async isFirstOccurrence(
    taskId: string,
    recurrenceId: string
  ): Promise<{ success: boolean; isFirst?: boolean; error?: string }> {
    // a mais antiga ENTRE AS AINDA ABERTAS (o prazo desempata as geradas no mesmo lote)
    const res = await api.get<{ is_first: boolean }>(`/api/v1/task-recurrences/${recurrenceId}/is-first`, { task_id: taskId });
    if (!res.success) {
      console.error('Erro ao verificar se é a primeira ocorrência da série:', res.error);
      return { success: false, error: res.error };
    }
    return { success: true, isFirst: !!res.data?.is_first };
  },

  /**
   * "Esta e as futuras" para Desagendar. Regra (mudou — antes só limpava data do
   * lote inteiro, deixando todas as ocorrências futuras soltas e visíveis na
   * sidebar "A Agendar" do Calendário, uma por uma):
   *
   * - Se a tarefa clicada for a "âncora efetiva" da série — a mais antiga (por
   *   created_at) ENTRE AS AINDA ABERTAS (completed=false) do recurrence_id, não
   *   entre todas desde a origem: numa série rodando há meses com ocorrências
   *   antigas já concluídas, a origem histórica não é prática como referência —
   *   o usuário nunca conseguiria o comportamento de "sobrevive desagendada"
   *   clicando na ocorrência da semana atual (isFirstOccurrence, ver acima).
   *   generateTasksAhead sempre insere em ordem cronológica crescente, então
   *   created_at é um proxy confiável da ordem original mesmo depois do due_date
   *   sumir (ocorrências desagendadas antes, ainda abertas, continuam elegíveis):
   *   só a clicada é desagendada de verdade (mantém-se viva, continua aparecendo
   *   na sidebar como sempre) — o resto do lote deve ser EXCLUÍDO.
   * - Se não for a âncora efetiva (clicou no meio da série): o lote inteiro,
   *   incluindo a própria tarefa clicada, deve ser EXCLUÍDO — nada fica
   *   desagendado/visível.
   *
   * Em ambos os casos marca a recorrência como active=false (para de gerar
   * futuras) — mesma decisão de antes.
   *
   * Só resolve a parte "desagendar" (local a esta tabela). A exclusão de verdade
   * fica por conta do chamador, via projectTaskService.deleteTask (ponto único de
   * exclusão — preserva promoteSourceTaskIfNeeded, cascata de checklist/blocos e
   * log de atividades) sobre os IDs de `idsToDelete`. Não é feita aqui dentro para
   * evitar import circular (projectTaskService já importa este arquivo).
   */
  async resolveForwardUnschedule(
    taskId: string,
    recurrenceId: string
  ): Promise<{ success: boolean; idsToDelete?: string[]; keptIds?: string[]; error?: string }> {
    // tudo no servidor numa transacao: do meio da serie ela e as futuras saem; na primeira aberta ela sobrevive sem data, sem agendamentos adicionais
    // e fora da serie, e as futuras saem. A serie para de gerar. Nada sobra para o chamador apagar (idsToDelete vazio).
    // Item 299 (v1): as ocorrências com hora lançada ficam como estão (keptIds)
    const res = await api.post<{ kept_ids?: string[] }>(`/api/v1/task-recurrences/${recurrenceId}/unschedule-forward`, { task_id: taskId });
    if (!res.success) {
      console.error('Erro ao resolver desagendamento de "esta e as futuras":', res.error);
      return { success: false, error: res.error };
    }
    return { success: true, idsToDelete: [], keptIds: res.data?.kept_ids || [] };
  },

  /**
   * "Esta e as futuras" para Excluir: apaga esta tarefa e todas as outras da
   * mesma recorrência com due_date >= due_date desta tarefa. Marca a recorrência
   * como active=false. Não apaga ocorrências anteriores a esta na série.
   */
  async deleteForward(taskId: string, recurrenceId: string, { incluirComHoras = false }: { incluirComHoras?: boolean } = {}): Promise<{ success: boolean; keptIds?: string[]; error?: string }> {
    // TUDO OU NADA: a RLS esconde em silencio o que a pessoa nao pode apagar e a API confere a contagem (403 e nada muda); a passagem da serie e do banco.
    // Item 299 (v1): as ocorrências com hora lançada ficam (keptIds); incluirComHoras (tarefa de setor) leva todas — as horas ficam no setor
    const res = await api.del<{ kept_ids?: string[] }>(`/api/v1/task-recurrences/${recurrenceId}/tasks`, { scope: 'forward', task_id: taskId, include_with_hours: incluirComHoras || undefined });
    if (!res.success) {
      console.error('Erro ao excluir esta e as futuras ocorrências:', res.error);
      return { success: false, error: res.error };
    }
    return { success: true, keptIds: res.data?.kept_ids || [] };
  },

  /**
   * "Série inteira" para Excluir: apaga TODAS as tarefas da recorrência (passadas
   * e futuras, incluindo a original). task_recurrences.source_task_id tem
   * ON DELETE CASCADE — a regra é removida automaticamente junto com a tarefa
   * original, sem precisar de delete explícito nela.
   */
  async deleteEntireSeries(recurrenceId: string, { incluirComHoras = false }: { incluirComHoras?: boolean } = {}): Promise<{ success: boolean; keptIds?: string[]; error?: string }> {
    const res = await api.del<{ kept_ids?: string[] }>(`/api/v1/task-recurrences/${recurrenceId}/tasks`, { scope: 'series', include_with_hours: incluirComHoras || undefined });
    if (!res.success) {
      console.error('Erro ao excluir série inteira de tarefas recorrentes:', res.error);
      return { success: false, error: res.error };
    }
    return { success: true, keptIds: res.data?.kept_ids || [] };
  },

  /**
   * Prévia de "esta e as futuras" para exibir na confirmação antes do delete real —
   * mesma seleção de IDs de _getForwardTaskIds, só que trazendo content/due_date
   * para mostrar ao usuário o que exatamente será apagado.
   */
  async getForwardPreview(
    taskId: string,
    recurrenceId: string
  ): Promise<{ success: boolean; data?: RecurrenceTaskPreview[]; error?: string }> {
    const res = await api.get<RecurrenceTaskPreview[]>(`/api/v1/task-recurrences/${recurrenceId}/preview`, { scope: 'forward', task_id: taskId });
    if (!res.success) {
      console.error('Erro ao buscar prévia de "esta e as futuras":', res.error);
      return { success: false, error: res.error };
    }
    return { success: true, data: res.data || [] };
  },

  /**
   * Prévia de "série inteira" para exibir na confirmação antes do delete real —
   * mesma query (sem filtro de data) usada dentro de deleteEntireSeries.
   */
  async getSeriesPreview(
    recurrenceId: string
  ): Promise<{ success: boolean; data?: RecurrenceTaskPreview[]; error?: string }> {
    const res = await api.get<RecurrenceTaskPreview[]>(`/api/v1/task-recurrences/${recurrenceId}/preview`, { scope: 'series' });
    if (!res.success) {
      console.error('Erro ao buscar prévia da série inteira:', res.error);
      return { success: false, error: res.error };
    }
    return { success: true, data: res.data || [] };
  },

  /**
   * Chamado antes de excluir QUALQUER tarefa (ponto único: projectTaskService.deleteTask).
   * Se a tarefa for a source_task_id de uma recorrência ainda viva, promove outra
   * ocorrência (a próxima futura mais próxima por due_date; se não houver nenhuma
   * futura, a mais recente do passado) a nova source_task_id ANTES da exclusão —
   * evita que o ON DELETE CASCADE em task_recurrences.source_task_id apague a regra
   * enquanto ainda existem outras ocorrências vivas na série.
   * Se não houver mais nenhuma outra tarefa com esse recurrence_id, não faz nada:
   * era a última da série, o CASCADE apagando a regra junto é o comportamento certo.
   *
   * Busca TODAS as linhas com esse source_task_id (nunca .single()/.maybeSingle()
   * na query principal) — o esperado é no máximo 1, mas o schema não tem UNIQUE
   * garantindo isso (bug real encontrado: uma tarefa-âncora liberada de uma
   * recorrência antiga inativa pode virar source_task_id de uma recorrência nova
   * via "Repetir", convivendo no banco com a linha antiga que nunca foi limpa —
   * ver tramo_db_changelog.md, índice único parcial pendente pra prevenir isso na
   * origem). Se encontrar 2+, promove cada uma individualmente em vez de quebrar
   * com PGRST116 — nunca lança exceção que travaria a exclusão da tarefa por causa
   * de um dado inconsistente encontrado aqui.
   */
  async promoteSourceTaskIfNeeded(taskId: string): Promise<{ success: boolean; error?: string }> {
    // Item 275.0: a mesma passagem usada por todo caminho que tira tarefas de uma série (ver handOffSeriesSources)
    return this.handOffSeriesSources([taskId]);
  },

  /**
   * Item 275.0 — passa a "primeira tarefa" (task_recurrences.source_task_id) de cada série cuja primeira está em
   * `leavingIds` (vai ser apagada ou sair da série) para outra repetição LIGADA à série que fica: a de mesma data ou
   * depois da que sai (a mais próxima); se não houver, a última anterior. Uma tarefa pode ser a primeira de mais de
   * uma série (ex.: série encerrada e outra criada nela depois) — todas são passadas.
   *
   * Por que: a série é apagada pelo banco junto com a primeira tarefa (CASCADE) e as repetições ficam soltas
   * (recurrence_id vira nulo) — foi o que aconteceu com as 13 "teste" (REC-7). Sem nenhuma repetição que fique, a
   * série vai embora junto, sem soltar ninguém. Se a passagem falhar, devolve erro: quem chamou NÃO apaga nem muda nada.
   * `keepSeriesId`: a série nova que a tarefa está começando (createRecurrence) — essa não é passada.
   */
  async handOffSeriesSources(_leavingIds: string[], _keepSeriesId: string | null = null): Promise<{ success: boolean; error?: string }> {
    // no modo API quem passa a serie para a proxima repeticao e o gatilho do banco (fn_task_recurrence_handoff), ao apagar e ao soltar a tarefa;
    // sem como passar o banco recusa (422) e nada e apagado
    return { success: true };
  }
};
