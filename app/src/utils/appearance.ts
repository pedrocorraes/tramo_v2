// Item 280 (Fase 4) — modo claro / escuro / igual ao sistema. DESLIGADO por padrão: sem escolha, é o claro de sempre.
// A escolha é da pessoa (user_preferences.preferences.appearance.mode) e fica copiada no navegador (@tramo:appearance)
// para valer antes de o app montar (index.html) — sem piscar. O escuro é o atributo data-theme="dark" no <html>;
// os tokens e os remapeamentos estão no index.css.

export type AppearanceMode = 'light' | 'dark' | 'system';

/** Quem pode escolher o modo de cor — A CHAVE ÚNICA (A-6 / seletor no menu do perfil, 20/10/2026).
 *  LIBERADO para toda a equipe em 20/10/2026, depois do teste aprovado pelo Pedro. Para voltar a restringir: diminua a
 *  lista (ex.: `['owner']`) e/ou `APPEARANCE_DEV_ONLY = true` (só em desenvolvimento).
 *  O portal (cliente e construtor, papel `guest`), a impressão e as telas de entrada ficam sempre claros. Fora da lista
 *  vale sempre o claro. */
export const APPEARANCE_ROLES: readonly string[] = ['owner', 'admin', 'manager', 'team', 'member'];
export const APPEARANCE_DEV_ONLY = false;
export const canChooseAppearance = (role?: string | null): boolean =>
  (!APPEARANCE_DEV_ONLY || import.meta.env.DEV) && !!role && APPEARANCE_ROLES.includes(role);
export const APPEARANCE_KEY = '@tramo:appearance';
export const APPEARANCE_LABELS: Record<AppearanceMode, string> = { light: 'Claro', dark: 'Escuro', system: 'Igual ao sistema' };

const isMode = (v: unknown): v is AppearanceMode => v === 'light' || v === 'dark' || v === 'system';

export const readStoredAppearance = (): AppearanceMode => {
  try {
    const v = localStorage.getItem(APPEARANCE_KEY);
    return isMode(v) ? v : 'light';
  } catch {
    return 'light';
  }
};

export const writeStoredAppearance = (mode: AppearanceMode): void => {
  try {
    if (mode === 'light') localStorage.removeItem(APPEARANCE_KEY);
    else localStorage.setItem(APPEARANCE_KEY, mode);
  } catch { /* sem localStorage */ }
};

export const systemPrefersDark = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;

/** 'light' ou 'dark' que vale agora para o modo escolhido */
export const resolveAppearance = (mode: AppearanceMode): 'light' | 'dark' => (mode === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : mode);

/** Rotas que ficam SEMPRE claras: a impressão do briefing (papel), o portal do convidado (cliente e construtor não
 *  escolhem o modo) e as telas de entrada (login, cadastro, senha, convite — ninguém logado ainda). O mesmo teste está
 *  no script do index.html. */
const ALWAYS_LIGHT_PREFIXES = ['/print', '/guest', '/login', '/register', '/forgot-password', '/reset-password', '/invite'];
export const isAlwaysLightPath = (pathname: string): boolean => ALWAYS_LIGHT_PREFIXES.some((p) => pathname.startsWith(p));

/** Liga ou desliga o escuro no <html> (data-theme) e guarda o modo escolhido (data-appearance) */
export const applyAppearance = (mode: AppearanceMode, pathname: string = typeof location !== 'undefined' ? location.pathname : ''): void => {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const resolved = isAlwaysLightPath(pathname) ? 'light' : resolveAppearance(mode);
  if (resolved === 'dark') root.setAttribute('data-theme', 'dark');
  else root.removeAttribute('data-theme');
  root.setAttribute('data-appearance', mode);
};
