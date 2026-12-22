/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Endereço da API do painel. Padrão: /admin-api/v1 (mesma origem; no dev, o proxy do Vite). */
  readonly VITE_ADMIN_API_URL?: string;
}
