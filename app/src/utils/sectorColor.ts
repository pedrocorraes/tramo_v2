// Item 274.17: cor das abas do Escritório. `office_sectors.color` é texto livre: guarda um hex fixo ("#3B82F6") ou
// um atalho do tema ("theme:1" a "theme:4") — os mesmos 4 tons que a Prioridade das tarefas usa (Urgente, Alta,
// Média e Baixa; Item 278.2: pela regra do brilho). O atalho é resolvido na tela com a cor do tema do momento: quando o tema muda,
// as abas mudam junto, inclusive as já criadas. Cor fixa continua fixa. Nenhuma mudança no banco.
import type { PriorityKey } from './priorityColors.ts';

// Item 278.2: os 4 atalhos são as 4 cores das prioridades (regra do brilho, utils/priorityColors.ts) — na escada de
// sempre, os mesmos tons 900/700/500/400 de antes; com a cor do tema escura ou clara demais, 4 tons distinguíveis.
export const THEME_COLOR_PRIORITY: Record<string, PriorityKey> = {
  'theme:1': 'urgent',
  'theme:2': 'high',
  'theme:3': 'medium',
  'theme:4': 'low',
};

export const THEME_COLOR_REFS = Object.keys(THEME_COLOR_PRIORITY);

export const THEME_COLOR_LABELS: Record<string, string> = {
  'theme:1': 'Cor do tema 1 (a mais escura)',
  'theme:2': 'Cor do tema 2',
  'theme:3': 'Cor do tema 3',
  'theme:4': 'Cor do tema 4 (a mais clara)',
};

export const isThemeColorRef = (color?: string | null): boolean => !!color && color in THEME_COLOR_PRIORITY;

// As variáveis do tema guardam "r g b" (rgbToString); a tela precisa do hex para contraste e transparência
const channelsToHex = (channels: string): string | null => {
  const parts = channels.trim().split(/\s+/).map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  return '#' + parts.map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('');
};

export const themePriorityHex = (key: PriorityKey): string | null => {
  if (typeof document === 'undefined') return null;
  const value = getComputedStyle(document.documentElement).getPropertyValue(`--color-priority-${key}`);
  return value ? channelsToHex(value) : null;
};

/** Hex da cor do setor para a tela (atalho do tema resolvido agora; hex fixo como está; vazio = sem cor). */
export const resolveSectorColor = (color?: string | null): string | null => {
  if (!color) return null;
  if (isThemeColorRef(color)) return themePriorityHex(THEME_COLOR_PRIORITY[color]);
  return color;
};
