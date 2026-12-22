// Item 283.12 — a mensagem certa para cada erro do login (e do cadastro, da senha e do convite), sempre em português.
// Decide pelo CÓDIGO do erro do Supabase (error.code / status / name), nunca pelo texto em inglês. Para senha errada
// e e-mail inexistente o Supabase devolve o mesmo erro (invalid_credentials) — a mensagem não revela se a conta existe.

export type AuthErrorContext = 'login' | 'signup' | 'reset' | 'update';

interface AuthErrorLike {
  code?: string;
  status?: number;
  name?: string;
  message?: string;
}

export const AUTH_MESSAGES = {
  invalidCredentials: 'E-mail ou senha incorretos.',
  emailNotConfirmed: 'Seu e-mail ainda não foi confirmado. Abra o link que enviamos (confira também o spam).',
  offline: 'Sem conexão com o servidor. Confira sua internet e tente de novo.',
  rateLimit: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
  server: 'O servidor não respondeu. Tente de novo em instantes.',
  alreadyRegistered: 'Este e-mail já está cadastrado.',
  weakPassword: 'A senha precisa ter pelo menos 6 caracteres.',
  invalidPassword: 'Informe uma senha válida.',
  samePassword: 'A nova senha precisa ser diferente da atual.',
  signupDatabase: 'Não foi possível criar a conta — avise o escritório.',
  sessionExpired: 'O link expirou. Solicite um novo link de recuperação.',
} as const;

const GENERIC: Record<AuthErrorContext, string> = {
  login: 'Não foi possível entrar. Tente de novo.',
  signup: 'Não foi possível criar a conta. Tente de novo.',
  reset: 'Não foi possível enviar o e-mail de recuperação. Tente de novo.',
  update: 'Não foi possível redefinir a senha. Tente de novo.',
};

const isOffline = (): boolean => typeof navigator !== 'undefined' && navigator.onLine === false;

/** Texto em português para um erro de autenticação (objeto de erro do Supabase, Error comum ou falha de rede) */
export const authErrorMessage = (error: unknown, context: AuthErrorContext): string => {
  const e = (error && typeof error === 'object' ? error : {}) as AuthErrorLike;
  const code = e.code || '';
  const msg = e.message || '';

  // Sem internet ou servidor fora: o auth-js devolve AuthRetryableFetchError (status 0 sem rede; 502/503/504)
  if (isOffline() || e.name === 'AuthRetryableFetchError' || e.status === 0 || /failed to fetch|load failed|networkerror/i.test(msg)) {
    return typeof e.status === 'number' && e.status >= 500 ? AUTH_MESSAGES.server : AUTH_MESSAGES.offline;
  }
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) return AUTH_MESSAGES.invalidCredentials;
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(msg)) return AUTH_MESSAGES.emailNotConfirmed;
  if (e.status === 429 || /rate limit/i.test(code) || /rate limit|too many requests/i.test(msg)) return AUTH_MESSAGES.rateLimit;
  if (code === 'user_already_exists' || code === 'email_exists' || /already registered/i.test(msg)) return AUTH_MESSAGES.alreadyRegistered;
  if (code === 'weak_password' || /password should be at least/i.test(msg)) return AUTH_MESSAGES.weakPassword;
  if (code === 'same_password' || /should be different from the old password/i.test(msg)) return AUTH_MESSAGES.samePassword;
  if (/signup requires a valid password/i.test(msg)) return AUTH_MESSAGES.invalidPassword;
  if (/database error/i.test(msg)) return AUTH_MESSAGES.signupDatabase;
  if (code === 'session_not_found' || code === 'session_expired' || /auth session missing/i.test(msg)) return AUTH_MESSAGES.sessionExpired;
  if (typeof e.status === 'number' && e.status >= 500) return AUTH_MESSAGES.server;
  return GENERIC[context];
};
