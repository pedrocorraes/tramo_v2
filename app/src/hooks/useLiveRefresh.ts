import { useEffect, useRef } from 'react';
import { liveUpdatesService, LiveTopic } from '../services/liveUpdatesService.ts';

// Item 278.1a — a tela recarrega sozinha quando o serviço avisa (hoje: ao voltar para a aba ou para a janela e a
// cada 60 s, só com a aba visível). Regras:
// - junta os avisos que chegam em 2 s numa recarga só;
// - espera enquanto a tela estiver ocupada (janela aberta, arrasto, edição, gravação em andamento — `isBusy`) e
//   tenta de novo a cada 3 s, sem perder o aviso;
// - nunca roda duas recargas ao mesmo tempo; um aviso no meio de uma recarga vira mais uma depois dela.

const DEBOUNCE_MS = 2_000;
const BUSY_RETRY_MS = 3_000;

interface UseLiveRefreshOptions {
  /** desligado enquanto a tela ainda não carregou pela primeira vez (ou sem permissão) */
  enabled?: boolean;
  /** true enquanto a tela não pode ser recarregada (janela aberta, arrasto, edição, gravação) */
  isBusy?: () => boolean;
}

export const useLiveRefresh = (
  topics: LiveTopic[],
  onRefresh: () => void | Promise<void>,
  options: UseLiveRefreshOptions = {}
): void => {
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;
  const busyRef = useRef(options.isBusy);
  busyRef.current = options.isBusy;
  const enabled = options.enabled !== false;
  const topicsKey = [...topics].sort().join(',');

  useEffect(() => {
    if (!enabled) return;
    let timer: number | null = null;
    let running = false;
    let pending = false;
    let alive = true;

    const schedule = (delay: number) => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(run, delay);
    };

    const run = async () => {
      timer = null;
      if (!alive) return;
      if (document.visibilityState !== 'visible') {
        pending = true; // a volta para a aba avisa de novo
        return;
      }
      if (busyRef.current?.()) {
        schedule(BUSY_RETRY_MS);
        return;
      }
      if (running) {
        pending = true;
        return;
      }
      running = true;
      pending = false;
      try {
        await refreshRef.current();
      } catch (err) {
        console.error('❌ Atualização automática:', err);
      } finally {
        running = false;
        if (pending && alive) schedule(DEBOUNCE_MS);
      }
    };

    const unsubscribe = liveUpdatesService.subscribe({
      topics: topicsKey.split(',') as LiveTopic[],
      notify: () => schedule(DEBOUNCE_MS),
    });
    return () => {
      alive = false;
      unsubscribe();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [topicsKey, enabled]);
};
