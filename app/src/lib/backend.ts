// Para onde o front fala: so a API do Tramo (Delphi + Postgres). Nao ha mais outro backend nem chave para trocar.

/** Tamanho minimo da senha (a API exige 8). */
export const PASSWORD_MIN = 8;

/** Endereco da API, sem barra no fim. Em desenvolvimento a API sobe em 127.0.0.1:9100 (o CORS dela ja libera a porta 5173). */
export const API_URL: string = String(import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:9100').replace(/\/+$/, '');
