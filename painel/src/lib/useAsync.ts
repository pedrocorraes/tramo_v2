import { useCallback, useEffect, useRef, useState } from 'react';

interface Estado<T> {
  data: T | null;
  error: Error | null;
  loading: boolean;
}

/**
 * Carrega algo ao entrar na tela e de novo quando `chave` muda (ou quando se chama `recarregar`).
 * O pedido anterior é cancelado se a tela sai ou a chave muda, então uma resposta atrasada nunca sobrescreve a nova.
 */
export function useAsync<T>(carregar: (signal: AbortSignal) => Promise<T>, chave: string) {
  const [estado, setEstado] = useState<Estado<T>>({ data: null, error: null, loading: true });
  const [rodada, setRodada] = useState(0);
  const fnRef = useRef(carregar);
  fnRef.current = carregar;

  useEffect(() => {
    const ctl = new AbortController();
    setEstado((s) => ({ data: s.data, error: null, loading: true }));
    fnRef
      .current(ctl.signal)
      .then((data) => {
        if (!ctl.signal.aborted) setEstado({ data, error: null, loading: false });
      })
      .catch((e: unknown) => {
        if (ctl.signal.aborted) return;
        setEstado({ data: null, error: e instanceof Error ? e : new Error(String(e)), loading: false });
      });
    return () => ctl.abort();
  }, [chave, rodada]);

  const recarregar = useCallback(() => setRodada((r) => r + 1), []);
  return { ...estado, recarregar };
}
