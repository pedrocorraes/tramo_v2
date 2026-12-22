/* eslint-disable @typescript-eslint/no-explicit-any -- o resultado da API e tipado pelo service que chama; `any` e o padrao deliberado */
// Pontes entre a resposta da API (`ApiResult`) e os tres formatos que os services do front usam hoje:
//   1. { success, data, error }                      -> toServiceResult
//   2. devolve o valor e LANCA excecao na falha        -> unwrap / unwrapOr
//   3. { data, error: { message, code } } do PostgREST -> asPostgrest (calço dos metodos `*Raw`, ate as telas deixarem de chama-los)
//
// Sem conversor generico camelCase/snake_case: colunas JSONB (briefings.data, visibility, preferences, payload...) tem chaves camelCase
// que nao podem ser tocadas. Cada service que precisa de outra forma escreve o mapa de campos dele, explicito.

import type { ApiResult } from './apiClient.ts';

export interface ServiceResult<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
}

/** Mensagens proprias do service, por `code` da API ('DUP-CPF') ou por status HTTP (403). O codigo vale mais que o status. */
export type ErrorMap = Record<string | number, string>;

function messageFor(res: ApiResult, errors?: ErrorMap, fallback?: string): string {
  if (res.code && errors && errors[res.code] !== undefined) return errors[res.code];
  if (errors && errors[res.status] !== undefined) return errors[res.status];
  return res.error || fallback || 'Erro inesperado. Tente de novo.';
}

export function toServiceResult<T>(res: ApiResult<T>, errors?: ErrorMap, fallback?: string): ServiceResult<T> {
  if (res.success) return { success: true, data: res.data };
  return { success: false, error: messageFor(res, errors, fallback), code: res.code, data: res.data };
}

/** O valor, ou lanca Error(mensagem) — para os services que ja lancam excecao. */
export function unwrap<T>(res: ApiResult<T>, errors?: ErrorMap, fallback?: string): T {
  if (!res.success) throw new Error(messageFor(res, errors, fallback));
  return res.data as T;
}

/** O valor, ou `fallback` na falha (para leituras que a tela tolera vazias). */
export function unwrapOr<T>(res: ApiResult<T>, fallback: T): T {
  return res.success && res.data !== undefined ? (res.data as T) : fallback;
}

/** O codigo do Postgres que o service antigo testava, deduzido do que a API respondeu. */
function postgresCodeFor(res: ApiResult): string | undefined {
  if (res.status === 409) return '23505';
  if (res.status === 403) return '42501';
  if (res.status === 404) return 'PGRST116';
  if (res.status === 422) return '23514';
  return undefined;
}

/** { data, error } no formato do PostgREST, para os metodos `*Raw` que as telas ainda chamam. */
export function asPostgrest<T>(res: ApiResult<T>): { data: T | null; error: { message: string; code?: string } | null } {
  if (res.success) return { data: (res.data ?? null) as T | null, error: null };
  return { data: null, error: { message: res.error || 'Erro inesperado', code: postgresCodeFor(res) } };
}
