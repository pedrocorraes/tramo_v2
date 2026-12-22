// Quem esta logado, lido de forma SINCRONA.
//
// O servidor tira a pessoa e o escritorio do token, entao os services nao precisam perguntar. Quando uma tela ainda precisa saber
// (por exemplo, "esta linha e minha?"), le daqui (ou pelo sessionService).
//
// Quem escreve e o AuthContext: depois de entrar (ou de recarregar a pagina) e quando o papel muda. Nao e estado de React de
// proposito: o AuthContext proibe chamadas assincronas de identidade dentro do proprio pipeline de autenticacao (risco de deadlock).

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  role: string;
  officeId: string | null;
  isGuest: boolean;
}

type Listener = (user: CurrentUser | null) => void;

let current: CurrentUser | null = null;
const listeners = new Set<Listener>();

export const currentUser = {
  /** A pessoa logada, ou null. */
  get(): CurrentUser | null {
    return current;
  },

  /** Como get(), mas lanca se ninguem esta logado (para services que so fazem sentido com sessao). */
  require(): CurrentUser {
    if (!current) throw new Error('Usuário não autenticado');
    return current;
  },

  set(user: CurrentUser | null): void {
    current = user;
    listeners.forEach((fn) => fn(current));
  },

  subscribe(fn: Listener): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
