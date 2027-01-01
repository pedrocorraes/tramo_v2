/// <reference types="vite/client" />

/** Quando as telas foram montadas (AAAAMMDD-HHMM); vazio no `npm run dev`. Vem do vite.config.ts. */
declare const __VERSAO_DAS_TELAS__: string;

interface ImportMetaEnv {
  /** Endereço da API do painel. Padrão: /admin-api/v1 (mesma origem; no dev, o proxy do Vite). */
  readonly VITE_ADMIN_API_URL?: string;
  /** Endereço do medidor de desempenho. Padrão: o da API do painel com /medidor/v1 no lugar de /admin-api/v1. */
  readonly VITE_MEDIDOR_URL?: string;
}
