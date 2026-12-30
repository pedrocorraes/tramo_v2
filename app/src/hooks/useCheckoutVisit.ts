// Quanto tempo o Titular ficou na tela da assinatura e se chegou a escolher algo (docs/METRICAS.md). Vai para o painel da
// Tramo, pela mesma sessao da tela. So conta o tempo com a aba a vista.

import { useCallback, useEffect, useRef } from 'react';
import { gestao } from '../services/subscriptionApi.ts';

/** Em que segundos avisar o servidor; o que passar entre eles vai quando a pessoa sai ou troca de aba. */
const MARKS = [6, 11, 16, 31, 61, 121, 301, 601];

/** Devolve a funcao que marca "escolheu algo". */
export function useCheckoutVisit(token: string | undefined): () => void {
  const visit = useRef({ opened: false, chose: false, ms: 0, since: 0 });
  const seconds = () => Math.floor((visit.current.ms + (visit.current.since ? Date.now() - visit.current.since : 0)) / 1000);

  const send = useCallback((open = false) => {
    if (token) void gestao(token).visit(seconds(), visit.current.chose, open);
  }, [token]);

  useEffect(() => {
    if (!token) return;
    const v = visit.current;
    const start = () => { if (!v.since && document.visibilityState === 'visible') v.since = Date.now(); };
    const stop = () => {
      if (v.since) v.ms += Date.now() - v.since;
      v.since = 0;
      send();
    };
    const change = () => (document.visibilityState === 'visible' ? start() : stop());

    start();
    if (!v.opened) {
      v.opened = true;
      send(true);
    }
    let next = MARKS.findIndex((m) => m > seconds());
    const tick = window.setInterval(() => {
      if (next < 0 || next >= MARKS.length || seconds() < MARKS[next]) return;
      next += 1;
      send();
    }, 1000);
    document.addEventListener('visibilitychange', change);
    window.addEventListener('pagehide', stop);
    return () => {
      window.clearInterval(tick);
      document.removeEventListener('visibilitychange', change);
      window.removeEventListener('pagehide', stop);
      stop();
    };
  }, [token, send]);

  return useCallback(() => {
    if (visit.current.chose) return;
    visit.current.chose = true;
    send();
  }, [send]);
}
