/// <reference types="vite/client" />

/** Quando as telas foram montadas (AAAAMMDD-HHMM); vazio no `npm run dev`. Vem do vite.config.ts. */
declare const __VERSAO_DAS_TELAS__: string;

interface ImportMetaEnv {
  /** Endereço da API do painel. Padrão: /admin-api/v1 (mesma origem; no dev, o proxy do Vite). */
  readonly VITE_ADMIN_API_URL?: string;
}
