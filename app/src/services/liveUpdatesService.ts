// Item 278.1a — a atualização automática das telas, num serviço só (fácil de trocar quando o servidor mudar).
// As telas dizem o que acompanham (tarefas, agendamentos…) e o que recarregar (gancho useLiveRefresh); de onde vem o
// aviso fica aqui. Hoje o transporte é a RESERVA: avisa ao voltar para a aba ou para a janela e a cada 60 s, só com a
// aba visível. Quando houver tempo real (o canal do servidor — requisito R-TR-1 em
// tramo_investigacoes_2026-10-19.md), troca-se só o transporte; as telas não mudam.

// Item 278.8: o cabeçalho acompanha também os cronômetros (time_logs) e o ponto (work_shifts)
export type LiveTopic = 'tasks' | 'time_blocks' | 'checklists' | 'collaborators' | 'columns' | 'time_logs' | 'work_shifts';
export type LiveReason = 'focus' | 'interval' | 'change';

export interface LiveSubscriber {
  topics: LiveTopic[];
  notify: (reason: LiveReason) => void;
}

interface LiveTransport {
  name: string;
  /** começa a avisar; devolve a função que para */
  start(emit: (topics: LiveTopic[] | 'all', reason: LiveReason) => void): () => void;
}

/** De quanto em quanto tempo a reserva relê (só com a aba visível). */
export const LIVE_FALLBACK_INTERVAL_MS = 60_000;

const fallbackTransport: LiveTransport = {
  name: 'reserva (ao voltar para a aba e a cada 60 s)',
  start(emit) {
    const onVisible = () => {
      if (document.visibilityState === 'visible') emit('all', 'focus');
    };
    const onFocus = () => emit('all', 'focus');
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') emit('all', 'interval');
    }, LIVE_FALLBACK_INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
    };
  },
};

const subscribers = new Set<LiveSubscriber>();
let transport: LiveTransport = fallbackTransport;
let stopTransport: (() => void) | null = null;

const emit = (topics: LiveTopic[] | 'all', reason: LiveReason) => {
  subscribers.forEach((sub) => {
    if (topics === 'all' || sub.topics.some((t) => topics.includes(t))) sub.notify(reason);
  });
};

export const liveUpdatesService = {
  /** Começa a acompanhar; devolve a função que para. O transporte liga com o primeiro inscrito e desliga com o último. */
  subscribe(sub: LiveSubscriber): () => void {
    subscribers.add(sub);
    if (!stopTransport) stopTransport = transport.start(emit);
    return () => {
      subscribers.delete(sub);
      if (subscribers.size === 0 && stopTransport) {
        stopTransport();
        stopTransport = null;
      }
    };
  },

  /** Avisa as telas abertas nesta aba de uma mudança feita aqui (ex.: uma tela grava, outra aberta junto relê). */
  notifyLocalChange(topics: LiveTopic[]): void {
    emit(topics, 'change');
  },

  /** Nome do transporte em uso (para o console e os testes). */
  transportName(): string {
    return transport.name;
  },
};
