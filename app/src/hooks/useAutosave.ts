import { useState, useEffect, useRef, useCallback } from 'react';

export type AutosaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface UseAutosaveOptions {
  debounceMs?: number;
}

interface UseAutosaveReturn {
  status: AutosaveStatus;
  lastSavedAt: Date | null;
  trigger: (data: any) => void;
  /** Grava agora o que está pendente (espera a gravação em andamento). Lança erro se não conseguir gravar. */
  flush: () => Promise<void>;
  reset: () => void;
  /** O que já está gravado (ex.: o que acabou de vir do banco) — abrir a tela não grava nada */
  setBaseline: (data: any) => void;
  /** Há mudança ainda não gravada */
  hasPending: () => boolean;
}

/**
 * Hook de autosave com debounce: grava SÓ quando o conteúdo mudou em relação ao que já está gravado.
 *
 * Item 283.4 (23/10/2026) — abrir a edição do briefing gravava o briefing duas vezes sem mudança nenhuma:
 * - não havia "linha de base": o primeiro trigger (com os dados que acabaram de vir do banco) contava como mudança;
 * - o flush chamado na troca de status regravava o mesmo pendente enquanto a primeira gravação ainda estava a caminho.
 * Agora: comparação pelo conteúdo (JSON) com o último gravado; setBaseline ao carregar; uma gravação por vez (o flush
 * espera a que está a caminho e só grava se ainda houver diferença); mudar e desfazer antes do debounce não grava.
 * A gravação termina mesmo se a tela for fechada (só os estados da tela deixam de ser atualizados).
 * Uma tentativa por gravação, sem retry automático (2026-01-27); com erro, o pendente fica para a próxima tentativa.
 */
export const useAutosave = (
  saveFn: (data: any) => Promise<void>,
  options: UseAutosaveOptions = {}
): UseAutosaveReturn => {
  const {
    debounceMs = 1500,
  } = options;

  const [status, setStatus] = useState<AutosaveStatus>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  // --- REFS PARA EVITAR STALE CLOSURES ---
  const saveFnRef = useRef(saveFn);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSavingRef = useRef<boolean>(false);
  const lastSavedJsonRef = useRef<string | null>(null);
  const pendingDataRef = useRef<any>(null);
  const mountedRef = useRef<boolean>(true);

  // Atualiza a referência da função de save sempre que ela mudar
  useEffect(() => {
    saveFnRef.current = saveFn;
  }, [saveFn]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, []);

  const clearTimer = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  };

  const toJson = (data: any): string => {
    try {
      return JSON.stringify(data ?? null);
    } catch {
      return String(Math.random()); // não serializável: trata como mudança
    }
  };

  /** Executa o save — uma tentativa. Devolve se gravou. */
  const executeSave = useCallback(async (data: any): Promise<boolean> => {
    isSavingRef.current = true;
    if (mountedRef.current) setStatus('saving');
    try {
      await saveFnRef.current(data);
      lastSavedJsonRef.current = toJson(data);
      if (pendingDataRef.current === data) pendingDataRef.current = null;
      if (mountedRef.current) {
        setStatus('saved');
        setLastSavedAt(new Date());
      }
      return true;
    } catch (error) {
      console.error('❌ Erro no autosave:', error);
      // SEM RETRY AUTOMÁTICO — o pendente continua para o próximo trigger/flush
      if (mountedRef.current) setStatus('error');
      return false;
    } finally {
      isSavingRef.current = false;
    }
  }, []);

  /** Trigger: agenda um save com debounce, só se o conteúdo for diferente do gravado */
  const trigger = useCallback(
    (data: any) => {
      clearTimer();
      if (toJson(data) === lastSavedJsonRef.current) {
        pendingDataRef.current = null; // igual ao gravado (inclui "mudou e voltou")
        return;
      }
      pendingDataRef.current = data;
      const tick = () => {
        if (isSavingRef.current) {
          debounceTimerRef.current = setTimeout(tick, 500); // espera a gravação em andamento
          return;
        }
        debounceTimerRef.current = null;
        const pending = pendingDataRef.current;
        if (pending && toJson(pending) !== lastSavedJsonRef.current) void executeSave(pending);
      };
      debounceTimerRef.current = setTimeout(tick, debounceMs);
    },
    [debounceMs, executeSave]
  );

  /** Flush: grava imediatamente o pendente (ao sair, ou no "Salvar") — nunca regrava o que já está a caminho */
  const flush = useCallback(async (): Promise<void> => {
    clearTimer();
    while (isSavingRef.current) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const pending = pendingDataRef.current;
    if (pending && toJson(pending) !== lastSavedJsonRef.current) {
      const ok = await executeSave(pending);
      if (!ok) throw new Error('Não foi possível salvar.');
    }
  }, [executeSave]);

  /** Reset: limpa o estado do autosave */
  const reset = useCallback(() => {
    clearTimer();
    pendingDataRef.current = null;
    lastSavedJsonRef.current = null;
    setStatus('idle');
    setLastSavedAt(null);
  }, []);

  const setBaseline = useCallback((data: any) => {
    clearTimer();
    pendingDataRef.current = null;
    lastSavedJsonRef.current = toJson(data);
  }, []);

  const hasPending = useCallback(
    () => !!pendingDataRef.current && toJson(pendingDataRef.current) !== lastSavedJsonRef.current,
    []
  );

  return {
    status,
    lastSavedAt,
    trigger,
    flush,
    reset,
    setBaseline,
    hasPending,
  };
};
