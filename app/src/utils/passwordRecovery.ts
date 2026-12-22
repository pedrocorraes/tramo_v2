// Item 289 (v1): no Supabase, o link de "Esqueci a senha" abria uma SESSÃO de recuperação, e esta marca prendia a pessoa
// em "Criar nova senha" até trocar a senha. No v2 o link leva um token de uso único à página /reset-password, fora da
// sessão (ResetPassword.tsx): não há sessão de recuperação nem erro vindo no endereço. As funções ficam para as telas
// copiadas do v1 compilarem sem mudança.

/** Erro do link de recuperação vindo no endereço (#error=…): no v2 o token inválido aparece na própria página. */
export const recoveryLinkError = (): string | null => null;

export const clearRecoveryLinkError = (): void => {};

export const isPasswordRecoveryPending = (): boolean => false;

export const markPasswordRecovery = (): void => {};

export const clearPasswordRecovery = (): void => {};
