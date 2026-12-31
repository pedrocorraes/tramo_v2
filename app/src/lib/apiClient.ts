/* eslint-disable @typescript-eslint/no-explicit-any -- o resultado da API e tipado pelo service que chama; `any` e o padrao deliberado */
// Cliente HTTP da API do Tramo (Delphi). E o unico caminho do front ate o servidor: dados, autenticacao e arquivos.
//
// O que ele resolve:
//  - envelope: a API responde { success, data } ou { success:false, error, code }; aqui vira { success, data, error, code, status }.
//    `data` e mantido tambem nas falhas (ex.: o fornecedor arquivado que ja tem aquele nome vem em DUP-SUPPLIER).
//  - sessao: o access token (15 min) e o refresh token (7 dias, ROTATIVO) ficam em memoria e no localStorage, para o F5 e para abas novas
//    (a impressao do briefing abre uma aba nova). A renovacao e UNICA: pedidos em paralelo que tomam 401 esperam a mesma renovacao, porque
//    cada refresh gasta o anterior. Entre abas, um lock (navigator.locks) e o evento `storage` impedem que duas abas gastem o mesmo refresh.
//  - eventos de sessao para quem precisa reagir a entrar e sair (SIGNED_IN, SIGNED_OUT, TOKEN_REFRESHED, USER_UPDATED).
//  - arquivo: corpo bruto + Content-Type + ?name=, sem multipart e SEM keepalive (o limite de 64 KB do keepalive nao se aplica).
//  - erro de rede vira { success:false, status:0, code:'NETWORK' }, nunca excecao: os services seguem devolvendo { success, error }.

import { API_URL } from './backend.ts';

export type AuthEvent = 'SIGNED_IN' | 'SIGNED_OUT' | 'TOKEN_REFRESHED' | 'USER_UPDATED';

export interface ApiResult<T = any> {
  success: boolean;
  status: number;
  data?: T;
  error?: string;
  code?: string;
  /** Id do pedido (cabecalho X-Request-Id): o "codigo do erro" que se procura no painel de auditoria (/auditoria/). */
  requestId?: string;
}

export interface ApiSession {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type?: string;
  user?: { id: string; email: string };
}

interface StoredSession {
  access_token: string;
  refresh_token: string;
  /** ms desde 1970 */
  expires_at: number;
}

interface RequestOptions {
  query?: Record<string, unknown>;
  body?: unknown;
  rawBody?: Blob | ArrayBuffer;
  contentType?: string;
  /** false = chamada publica (login, cadastro, confirmar e-mail, detalhes do convite): sem Bearer e sem renovar sessao. */
  auth?: boolean;
}

const STORE_KEY = 'tramo:session';
/** Renova antes de vencer: evita que o primeiro pedido depois de um tempo parado tome 401. */
const REFRESH_MARGIN_MS = 30_000;

// ---------------------------------------------------------------------------------------------------------------------
// Sessao
// ---------------------------------------------------------------------------------------------------------------------

function readStored(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    return parsed && parsed.refresh_token ? parsed : null;
  } catch {
    return null;
  }
}

function writeStored(session: StoredSession | null): void {
  try {
    if (session) localStorage.setItem(STORE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORE_KEY);
  } catch {
    /* navegador sem armazenamento: a sessao vale so nesta aba */
  }
}

let tokens: StoredSession | null = readStored();
let refreshing: Promise<boolean> | null = null;
const listeners = new Set<(event: AuthEvent) => void>();

function emit(event: AuthEvent): void {
  listeners.forEach((fn) => {
    try {
      fn(event);
    } catch (err) {
      console.error('[apiClient] erro num ouvinte de sessao:', err);
    }
  });
}

function toStored(session: ApiSession): StoredSession {
  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: Date.now() + (Number(session.expires_in) || 900) * 1000,
  };
}

function setTokens(session: ApiSession, event: AuthEvent): void {
  tokens = toStored(session);
  writeStored(tokens);
  emit(event);
}

function signOutLocal(): void {
  const had = tokens !== null;
  tokens = null;
  writeStored(null);
  if (had) emit('SIGNED_OUT');
}

/** O `sub` (id da pessoa) do JWT, so para comparar abas; a assinatura e conferida pelo servidor, nao aqui. */
function tokenSubject(token: string): string | null {
  try {
    const part = token.split('.')[1] || '';
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='));
    return (JSON.parse(json) as { sub?: string }).sub ?? null;
  } catch {
    return null;
  }
}

// Outra aba entrou, saiu ou renovou: esta acompanha.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (ev) => {
    if (ev.key !== STORE_KEY) return;
    const next = readStored();
    if (!next) {
      if (tokens) {
        tokens = null;
        emit('SIGNED_OUT');
      }
      return;
    }
    const hadTokens = tokens !== null;
    const previousUser = tokens ? tokenSubject(tokens.access_token) : null;
    tokens = next;
    // Entrou alguem (ou OUTRA conta, sem sair antes): esta aba recarrega a pessoa. Renovacao da mesma conta nao avisa.
    if (!hadTokens || tokenSubject(next.access_token) !== previousUser) emit('SIGNED_IN');
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Transporte
// ---------------------------------------------------------------------------------------------------------------------

function queryString(query?: Record<string, unknown>): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, Array.isArray(value) ? value.join(',') : String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

/** Id de cada pedido. Vai no cabecalho X-Request-Id; a API usa o mesmo no log e devolve em todo erro. */
function newRequestId(): string {
  const c = typeof crypto !== 'undefined' ? (crypto as Crypto & { randomUUID?: () => string }) : undefined;
  if (c?.randomUUID) return c.randomUUID();
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}-${Math.random().toString(16).slice(2, 10)}`;
}

/**
 * Falha do servidor ou da rede: a mensagem leva o "codigo" (8 primeiros caracteres do id do pedido), para quem relata
 * o problema informar e quem investiga achar o pedido no painel de auditoria. Os 4xx (regra, permissao, validacao) ficam
 * com a mensagem da API como esta.
 */
function withCode<T>(result: ApiResult<T>): ApiResult<T> {
  if (!result.success && result.requestId && (result.status === 0 || result.status >= 500 || result.code === 'BAD-RESPONSE')) {
    result.error = `${result.error || 'Erro no servidor.'} (código ${result.requestId.slice(0, 8)})`;
  }
  return result;
}

async function send<T>(method: string, path: string, options: RequestOptions, token?: string): Promise<ApiResult<T>> {
  const requestId = newRequestId();
  const headers: Record<string, string> = { Accept: 'application/json', 'X-Request-Id': requestId };
  let body: BodyInit | undefined;
  if (options.rawBody !== undefined) {
    headers['Content-Type'] = options.contentType || 'application/octet-stream';
    body = options.rawBody as BodyInit;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}${queryString(options.query)}`, { method, headers, body });
  } catch {
    return withCode({ success: false, status: 0, code: 'NETWORK', requestId, error: 'Sem conexão com o servidor. Verifique a internet e tente de novo.' });
  }

  const text = await response.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* corpo que nao e JSON */
  }
  // O id que a API usou (o dela vale mais: aceita o nosso quando o formato e valido).
  const usedId: string = (json && typeof json === 'object' && typeof json.request_id === 'string' && json.request_id)
    || response.headers.get('X-Request-Id') || requestId;
  if (json && typeof json === 'object' && 'success' in json) {
    return json.success
      ? { success: true, status: response.status, data: json.data as T, requestId: usedId }
      : withCode({ success: false, status: response.status, error: json.error, code: json.code, data: json.data as T, requestId: usedId });
  }
  return response.ok
    ? { success: true, status: response.status, data: json as T, requestId: usedId }
    : withCode({ success: false, status: response.status, code: 'BAD-RESPONSE', requestId: usedId, error: `Resposta inesperada do servidor (${response.status}).` });
}

async function doRefresh(): Promise<boolean> {
  const run = async (): Promise<boolean> => {
    // Outra aba pode ter renovado enquanto esperavamos o lock: adota o que ela guardou em vez de gastar o refresh de novo.
    const stored = readStored();
    if (stored && tokens && stored.refresh_token !== tokens.refresh_token) {
      tokens = stored;
      return true;
    }
    if (!tokens) return false;
    const res = await send<ApiSession>('POST', '/api/v1/auth/refresh', { body: { refresh_token: tokens.refresh_token } });
    if (res.success && res.data) {
      setTokens(res.data, 'TOKEN_REFRESHED');
      return true;
    }
    // Refresh recusado (vencido, ja usado, conta arquivada): a sessao morreu. Falha de rede nao derruba a sessao.
    if (res.status >= 400 && res.status < 500) signOutLocal();
    return false;
  };
  const locks = typeof navigator !== 'undefined' ? (navigator as any).locks : undefined;
  return locks?.request ? locks.request('tramo-auth-refresh', run) : run();
}

/** Renovacao UNICA: quem chega durante uma renovacao em andamento espera a mesma. */
function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = doRefresh().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

async function request<T>(method: string, path: string, options: RequestOptions = {}): Promise<ApiResult<T>> {
  const wantsAuth = options.auth !== false;
  if (wantsAuth && tokens && tokens.expires_at - Date.now() < REFRESH_MARGIN_MS) await refreshSession();
  const used = wantsAuth ? tokens?.access_token : undefined;
  let result = await send<T>(method, path, options, used);
  if (result.status === 401 && wantsAuth && used) {
    // Outro pedido pode ja ter renovado enquanto este voava: tenta com o token novo antes de gastar outro refresh.
    const renewed = tokens && tokens.access_token !== used ? true : await refreshSession();
    if (renewed && tokens) result = await send<T>(method, path, options, tokens.access_token);
    if (result.status === 401) signOutLocal();
  }
  return result;
}

// ---------------------------------------------------------------------------------------------------------------------
// API publica
// ---------------------------------------------------------------------------------------------------------------------

export const api = {
  request,
  get: <T = any>(path: string, query?: Record<string, unknown>) => request<T>('GET', path, { query }),
  post: <T = any>(path: string, body?: unknown, query?: Record<string, unknown>) => request<T>('POST', path, { body, query }),
  patch: <T = any>(path: string, body?: unknown, query?: Record<string, unknown>) => request<T>('PATCH', path, { body, query }),
  put: <T = any>(path: string, body?: unknown, query?: Record<string, unknown>) => request<T>('PUT', path, { body, query }),
  del: <T = any>(path: string, query?: Record<string, unknown>) => request<T>('DELETE', path, { query }),

  /** Chamada publica (sem Bearer): detalhes do convite, confirmar e-mail, esqueci a senha... */
  publicGet: <T = any>(path: string, query?: Record<string, unknown>) => request<T>('GET', path, { query, auth: false }),
  publicPost: <T = any>(path: string, body?: unknown) => request<T>('POST', path, { body, auth: false }),

  /** Envia um arquivo: corpo bruto com o tipo dele; o nome original vai em ?name=. */
  upload: <T = any>(path: string, file: Blob, query?: Record<string, unknown>, method: 'POST' | 'PUT' = 'POST') =>
    request<T>(method, path, { rawBody: file, contentType: file.type, query }),

  /** GET que leva uma lista de ids na URL: fatia em pedidos de `size` ids e junta as listas (ex.: ids=a,b,c ate 200 por pedido). */
  async getChunked<T = any>(path: string, key: string, ids: string[], size = 100, query?: Record<string, unknown>): Promise<ApiResult<T[]>> {
    const unique = Array.from(new Set(ids.filter(Boolean)));
    if (unique.length === 0) return { success: true, status: 200, data: [] };
    const merged: T[] = [];
    for (let i = 0; i < unique.length; i += size) {
      const res = await request<T[]>('GET', path, { query: { ...query, [key]: unique.slice(i, i + size) } });
      if (!res.success) return { success: false, status: res.status, error: res.error, code: res.code };
      merged.push(...(res.data || []));
    }
    return { success: true, status: 200, data: merged };
  },
};

export const apiAuth = {
  hasStoredSession: () => tokens !== null,
  getAccessToken: () => tokens?.access_token ?? null,

  onAuthStateChange(listener: (event: AuthEvent) => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  /** Entrar. Em caso de sucesso guarda a sessao e avisa SIGNED_IN. */
  async login(email: string, password: string): Promise<ApiResult<ApiSession>> {
    const res = await request<ApiSession>('POST', '/api/v1/auth/login', { body: { email, password }, auth: false });
    if (res.success && res.data) setTokens(res.data, 'SIGNED_IN');
    return res;
  },

  /** Cadastro. Com confirmacao de e-mail exigida a API responde session:null (a pessoa so entra depois de confirmar). */
  async register(name: string, email: string, password: string, consent?: { contact: boolean; news: boolean }, officeName?: string): Promise<ApiResult<{ user: { id: string; email: string }; session: ApiSession | null; email_confirmation_required: boolean }>> {
    const res = await request<{ user: { id: string; email: string }; session: ApiSession | null; email_confirmation_required: boolean }>(
      'POST', '/api/v1/auth/register', { body: { name, email, password, office_name: officeName?.trim() || undefined, contact_consent: consent?.contact, news_consent: consent?.news }, auth: false });
    if (res.success && res.data?.session) setTokens(res.data.session, 'SIGNED_IN');
    return res;
  },

  /** Aceitar o convite de equipe pelo link do e-mail: a conta nasce confirmada e a sessao ja vem (avisa SIGNED_IN). */
  async acceptTeamInvite(token: string, fullName: string, password: string): Promise<ApiResult<ApiSession>> {
    const res = await request<ApiSession>('POST', '/api/v1/auth/team-invitation/accept', {
      body: { token, full_name: fullName, password }, auth: false });
    if (res.success && res.data) setTokens(res.data, 'SIGNED_IN');
    return res;
  },

  /** Sair: avisa o servidor (que derruba a sessao; e idempotente) e limpa o que esta guardado. */
  async logout(): Promise<void> {
    if (tokens) await send('POST', '/api/v1/auth/logout', { body: { refresh_token: tokens.refresh_token } }, tokens.access_token);
    signOutLocal();
  },

  /** Ao abrir a pagina: ha sessao guardada que ainda serve (ou que se renova)? Nao avisa SIGNED_IN: quem chama carrega a pessoa. */
  async restore(): Promise<boolean> {
    if (!tokens) return false;
    if (tokens.expires_at - Date.now() > REFRESH_MARGIN_MS) return true;
    return refreshSession();
  },

  /** A API devolveu uma sessao nova (trocar a senha derruba as outras e entrega uma): guarda e avisa USER_UPDATED. */
  replaceSession(session: ApiSession): void {
    setTokens(session, 'USER_UPDATED');
  },
};
