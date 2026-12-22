import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { StoredDraft, readDraft, removeDraft, writeDraft } from '../utils/drafts.ts';

// Item 284.2 — rascunho no aparelho de um texto em edição (regras em utils/drafts.ts).
// - `key` nulo = nada a guardar (janela fechada, só leitura, sem permissão);
// - ao abrir (`key` passa a valer), se houver um rascunho diferente do que está salvo (`baseline`), ele é OFERECIDO
//   (`recovered`) — nunca aplicado sozinho: a tela mostra "Recuperamos…" com Usar e Descartar;
// - enquanto a pessoa escreve, grava depois de ~1 s parado; voltando ao que está salvo, apaga;
// - quando a página vai para o fundo (trocar de app, bloquear a tela) ou fecha, grava na hora;
// - `clear()` depois de salvar ou de "Sair sem salvar".

const toJson = (value: unknown): string => {
  try {
    return JSON.stringify(value ?? null);
  } catch {
    return String(Math.random());
  }
};

interface UseDraftOptions<T> {
  key: string | null;
  value: T;
  baseline: T;
  debounceMs?: number;
}

export interface UseDraftResult<T> {
  /** rascunho guardado, esperando a pessoa escolher Usar ou Descartar */
  recovered: StoredDraft<T> | null;
  /** "Usar": devolve o valor do rascunho (quem chama aplica nos campos) */
  acceptRecovered: () => T | null;
  /** "Descartar": apaga o rascunho guardado */
  discardRecovered: () => void;
  /** depois de salvar, ou de "Sair sem salvar": apaga o rascunho */
  clear: () => void;
  /** o texto na tela é diferente do que está salvo */
  isDirty: boolean;
}

export const useDraft = <T>({ key, value, baseline, debounceMs = 800 }: UseDraftOptions<T>): UseDraftResult<T> => {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [recovered, setRecovered] = useState<StoredDraft<T> | null>(null);

  const valueJson = toJson(value);
  const baselineJson = toJson(baseline);
  const baselineJsonRef = useRef(baselineJson);
  baselineJsonRef.current = baselineJson;

  const awaitingDecisionRef = useRef(false);
  const pendingRef = useRef<{ key: string; json: string; value: T } | null>(null);
  const timerRef = useRef<number | null>(null);

  const writePending = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const pending = pendingRef.current;
    pendingRef.current = null;
    if (!pending || !userId) return;
    if (pending.json === baselineJsonRef.current) removeDraft(pending.key);
    else writeDraft(pending.key, userId, pending.value);
  }, [userId]);

  // ao abrir: oferece o rascunho guardado, se for diferente do que está salvo
  useEffect(() => {
    setRecovered(null);
    awaitingDecisionRef.current = false;
    if (!key) return;
    const stored = readDraft<T>(key);
    if (!stored) return;
    if (toJson(stored.value) === baselineJsonRef.current) {
      removeDraft(key);
      return;
    }
    awaitingDecisionRef.current = true;
    setRecovered(stored);
  }, [key]);

  // enquanto escreve: guarda depois de ~1 s parado (com a escolha "Usar/Descartar" pendente, não mexe no guardado)
  useEffect(() => {
    if (!key || awaitingDecisionRef.current) return;
    if (pendingRef.current === null && valueJson === baselineJson && readDraft(key) === null) return;
    pendingRef.current = { key, json: valueJson, value };
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(writePending, debounceMs);
    // value entra pelo valueJson
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, valueJson, baselineJson, debounceMs, writePending]);

  // a página vai para o fundo (iPhone: outro app, tela bloqueada) ou fecha; a tela sai (voltar): grava o que faltava
  useEffect(() => {
    const flush = () => { if (pendingRef.current) writePending(); };
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [writePending]);

  const acceptRecovered = useCallback((): T | null => {
    const stored = recovered;
    awaitingDecisionRef.current = false;
    setRecovered(null);
    return stored ? stored.value : null;
  }, [recovered]);

  const discardRecovered = useCallback(() => {
    awaitingDecisionRef.current = false;
    setRecovered(null);
    if (key) removeDraft(key);
  }, [key]);

  const clear = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    pendingRef.current = null;
    awaitingDecisionRef.current = false;
    setRecovered(null);
    if (key) removeDraft(key);
  }, [key]);

  return { recovered, acceptRecovered, discardRecovered, clear, isDirty: valueJson !== baselineJson };
};
