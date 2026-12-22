/**
 * Mensagem da conta bloqueada por excesso de tentativas (429 AUTH-004), com o horário de liberação no fuso do
 * aparelho de quem está usando. A API manda `data.tier` (1, 2 ou 3) e `data.locked_until` (instante em ISO UTC);
 * o texto do servidor (`error`) vem no fuso configurado na API e fica só como reserva.
 */

export interface LockoutData {
  tier?: number;
  locked_until?: string | null;
}

const TIER_PHRASE: Record<number, string> = {
  1: 'pela 1ª vez',
  2: 'pela 2ª vez nas últimas 24 horas',
  3: 'pela 3ª vez (ou mais) nas últimas 24 horas',
};

/** "às 14:35" quando a liberação é hoje (no fuso local) ou "em 03/11/2026 às 14:35" quando é outro dia. */
export function formatLockoutUntil(until: Date, now: Date = new Date()): string {
  const time = until.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const sameDay = until.toLocaleDateString('pt-BR') === now.toLocaleDateString('pt-BR');
  return sameDay ? `às ${time}` : `em ${until.toLocaleDateString('pt-BR')} às ${time}`;
}

/** A mensagem no fuso local, ou null se o `data` não serve (aí a tela usa o texto do servidor). */
export function lockoutMessage(data: unknown, now: Date = new Date()): string | null {
  const d = (data ?? {}) as LockoutData;
  if (!d.locked_until || !d.tier) return null;
  const until = new Date(d.locked_until);
  if (Number.isNaN(until.getTime())) return null;
  const phrase = TIER_PHRASE[Math.min(Math.max(Math.round(d.tier), 1), 3)];
  return `Por segurança, sua conta foi bloqueada ${phrase} por excesso de tentativas e será liberada ${formatLockoutUntil(until, now)}.`;
}
