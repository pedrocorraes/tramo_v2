import { currentUser } from '../lib/currentUser.ts';

// Item 284.1 — leitura que FALHOU não é "não há nada". As leituras do estado do dia (tarefa pausada no cabeçalho, botão
// do dia, guarda do dia) e a do perfil no login devolviam vazio quando a internet caía ou o servidor não respondia: a
// tarefa sumia do cabeçalho, o botão do dia virava "Iniciar Dia" e, na renovação do login, a pessoa ia parar na tela de
// entrada com a sessão válida. Agora a falha vira este erro; quem mostra o estado mantém o último que tinha e tenta de
// novo, e quem grava não segue adiante às cegas.

export const CONNECTION_MESSAGE = 'Sem conexão com o servidor. Nada foi alterado — tente de novo.';

export class ReadFailedError extends Error {
  readonly what: string;

  constructor(what: string, cause?: unknown) {
    super(CONNECTION_MESSAGE);
    this.name = 'ReadFailedError';
    this.what = what;
    if (cause !== undefined) (this as { cause?: unknown }).cause = cause;
  }
}

export const isReadFailure = (err: unknown): err is ReadFailedError => err instanceof ReadFailedError;

/**
 * Quem está na sessão, para as LEITURAS do próprio estado. Na API a pessoa logada fica em memória (lib/currentUser,
 * escrita pelo AuthContext): não há ida ao servidor. null = sem sessão (saiu do sistema).
 */
export const readSessionUserId = async (): Promise<string | null> => currentUser.get()?.id ?? null;

/** Item 284.2 — ao salvar um texto (ata, tarefa, comentário) sem conexão: o texto continua na tela e no aparelho. */
export const TEXT_KEPT_MESSAGE = 'Sem conexão com o servidor. O texto foi mantido — tente salvar de novo.';

/** A falha foi de conexão (internet fora, servidor sem responder)? O apiClient devolve code 'NETWORK' (status 0). */
export const isNetworkError = (err: unknown): boolean => {
  if (isReadFailure(err)) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const e = err as { code?: unknown; status?: unknown; message?: unknown } | null;
  if (e && (e.code === 'NETWORK' || e.status === 0)) return true;
  const message = String(e?.message ?? err ?? '');
  return /sem conexão|failed to fetch|load failed|networkerror|network request failed|fetch failed|internet ?disconnected/i.test(message);
};
