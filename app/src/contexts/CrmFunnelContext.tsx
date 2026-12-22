import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { crmFunnelService, DEFAULT_CRM_STAGES } from '../services/crmFunnelService';
import { isReadFailure } from '../services/readFailure.ts';
import { useAuth } from './AuthContext.tsx';

// Item 284 (acerto 3) — depois de uma leitura que falhou, tenta de novo nestes intervalos (e quando a internet volta)
const RETRY_DELAYS_MS = [5_000, 15_000, 30_000];

// ── Types ─────────────────────────────────────────────────────────────────────
interface CrmFunnelContextValue {
    /** Current ordered list of CRM stage labels — vazia enquanto as do escritório não foram lidas (ver `ready`) */
    stages: string[];
    /** Whether the stages are still being loaded from storage */
    loading: boolean;
    /** Item 284 (acerto 3): as etapas são as do escritório, lidas do banco. Enquanto false, nada grava o funil nem a etapa de uma proposta */
    ready: boolean;
    /** Item 284 (acerto 3): a leitura falhou e as etapas do escritório ainda não chegaram — mostrar o aviso com "Tentar de novo" */
    loadFailed: boolean;
    /** Persist a new stage list and update in-memory state */
    saveStages: (newStages: string[]) => Promise<{ success: boolean; error?: string }>;
    /** Reload stages from storage (useful after sign-in) */
    reload: () => void;
}

// ── Context ───────────────────────────────────────────────────────────────────
const CrmFunnelContext = createContext<CrmFunnelContextValue>({
    stages: [],
    loading: true,
    ready: false,
    loadFailed: false,
    saveStages: async () => ({ success: false }),
    reload: () => { },
});

// ── Provider ──────────────────────────────────────────────────────────────────
export const CrmFunnelProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { user, isLoading: authLoading } = useAuth();
    const userId = user?.id ?? null;
    const isGuest = !!user?.is_guest;
    // Item 284 (acerto 3): começa vazia — as etapas padrão só quando o escritório de fato não tem funil gravado
    const [stages, setStages] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [ready, setReady] = useState(false);
    const [loadFailed, setLoadFailed] = useState(false);
    // de quem são as etapas na tela (null = nenhuma lida do banco); descarta a resposta de uma leitura que começou antes de outra
    const loadedUserRef = useRef<string | null>(null);
    const seqRef = useRef(0);
    const retryTimerRef = useRef<number | null>(null);
    const retryCountRef = useRef(0);
    const loadRef = useRef<() => Promise<void>>(async () => {});

    const clearRetry = () => {
        if (retryTimerRef.current !== null) {
            window.clearTimeout(retryTimerRef.current);
            retryTimerRef.current = null;
        }
    };

    const load = useCallback(async () => {
        const seq = ++seqRef.current;
        clearRetry();
        // Regra 4 do CLAUDE.md: com a autenticação pendente não decide nada — mantém loading e espera
        // (assim a equipe não vê o funil padrão antes do real)
        if (authLoading) {
            setLoading(true);
            return;
        }
        // Item 263 (#37, F5): sem sessão ou convidado do portal não há funil — não consulta profiles
        // (o convidado não tem perfil; era a origem do 406 no console do portal)
        if (!userId || isGuest) {
            loadedUserRef.current = null;
            setStages(DEFAULT_CRM_STAGES);
            setReady(false);
            setLoadFailed(false);
            setLoading(false);
            return;
        }
        if (loadedUserRef.current !== userId) {
            setStages([]);
            setReady(false);
        }
        setLoading(true);
        try {
            const loaded = await crmFunnelService.loadStages();
            if (seq !== seqRef.current) return;
            retryCountRef.current = 0;
            loadedUserRef.current = userId;
            setStages(loaded);
            setReady(true);
            setLoadFailed(false);
        } catch (err) {
            if (seq !== seqRef.current) return;
            // Item 284 (acerto 3): nada de etapas padrão no lugar das do escritório (o editor gravaria as padrão por cima) —
            // fica com as que já tinha lido; sem elas, o editor do funil e a troca de etapa da proposta ficam travados
            if (isReadFailure(err)) console.warn('⚠️ CrmFunnelContext: leitura das etapas falhou —', err.what);
            else console.error('❌ CrmFunnelContext:', err);
            if (loadedUserRef.current === userId) return;
            setLoadFailed(true);
            if (retryCountRef.current < RETRY_DELAYS_MS.length) {
                const delay = RETRY_DELAYS_MS[retryCountRef.current];
                retryCountRef.current += 1;
                retryTimerRef.current = window.setTimeout(() => {
                    retryTimerRef.current = null;
                    // com a aba escondida não lê: o "Tentar de novo" e a volta da internet continuam valendo
                    if (document.visibilityState === 'visible') void loadRef.current();
                }, delay);
            }
        } finally {
            if (seq === seqRef.current) setLoading(false);
        }
    }, [authLoading, userId, isGuest]);
    loadRef.current = load;

    useEffect(() => {
        load();
    }, [load]);

    useEffect(() => () => clearRetry(), []);

    // a internet voltou depois de uma leitura que falhou → lê na hora
    useEffect(() => {
        if (!loadFailed) return;
        const onOnline = () => { void loadRef.current(); };
        window.addEventListener('online', onOnline);
        return () => window.removeEventListener('online', onOnline);
    }, [loadFailed]);

    // "Tentar de novo": lê agora e, se falhar, volta a tentar sozinho em 5 s, 15 s e 30 s
    const reload = useCallback(() => {
        retryCountRef.current = 0;
        void loadRef.current();
    }, []);

    const saveStages = useCallback(async (newStages: string[]) => {
        // Item 284 (acerto 3): sem as etapas do escritório lidas, não grava — seria gravar por cima sem ver o que há
        if (!userId || loadedUserRef.current !== userId) {
            return { success: false, error: 'As etapas do funil do escritório ainda não foram carregadas. Tente de novo.' };
        }
        const result = await crmFunnelService.saveStages(newStages);
        if (result.success) {
            setStages(newStages);
        }
        return result;
    }, [userId]);

    return (
        <CrmFunnelContext.Provider value={{ stages, loading, ready, loadFailed, saveStages, reload }}>
            {children}
        </CrmFunnelContext.Provider>
    );
};

// ── Hook ──────────────────────────────────────────────────────────────────────
export const useCrmFunnel = () => useContext(CrmFunnelContext);
