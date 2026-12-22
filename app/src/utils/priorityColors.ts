import { generateTailwindPalette, hexToRgb } from './colors.ts';

// Item 278.2 — as cores das 4 prioridades a partir da cor do tema (decisão do Pedro, 19/10/2026, opção B).
// Uma regra só, para qualquer cor (paleta, seletor livre ou HEX digitado):
// 1. Se a escada de sempre (Baixa = a cor com 30% de branco, Média = a cor, Alta = 25% de preto, Urgente = 55% de
//    preto — os tons 400/500/700/900 do tema) separa bem os 4 tons — cada degrau com pelo menos 0,075 de brilho e a
//    Urgente acima de 0,22 —, fica EXATAMENTE como sempre, inclusive o texto branco.
// 2. Se não separa, a posição da cor na escada depende do brilho dela: muito escura (< 0,33) → Urgente; escura
//    (< 0,50) → Alta; clara (até 0,80, se couber uma Baixa 0,08 mais clara) → Média; muito clara → Baixa. Os outros
//    tons são a mesma cor clareada com branco ou escurecida com preto, 0,11 de brilho por degrau. Nessas cores o texto
//    do selo é branco com contraste de pelo menos 3:1; senão, quase preto.
//    Nas pontas, os tons nunca encostam no preto ou no branco: na cor muito escura, Alta, Média e Baixa ficam com
//    pelo menos 0,30, 0,41 e 0,52 de brilho (senão, num quase preto, a Alta seria preta como a Urgente); na muito
//    clara, Média, Alta e Urgente ficam com no máximo 0,80, 0,69 e 0,58.
// 3. Tom quase branco (brilho a partir de 0,92) ganha uma borda fina, para não sumir no fundo branco.
// "Brilho" é o L do OKLab (0 = preto, 1 = branco), uma escala que segue o olho. A paleta primary-* não muda.

export type RGB = { r: number; g: number; b: number };
export type PriorityKey = 'low' | 'medium' | 'high' | 'urgent';
export type PriorityBand = 'media' | 'muito escura' | 'escura' | 'clara' | 'muito clara';

export const PRIORITY_KEYS: PriorityKey[] = ['low', 'medium', 'high', 'urgent'];
export const PRIORITY_LABELS: Record<PriorityKey, string> = { low: 'Baixa', medium: 'Média', high: 'Alta', urgent: 'Urgente' };

const MIN_STEP = 0.075;
const MIN_DARKEST = 0.22;
const MAX_LIGHTEST = 0.88;
const STEP = 0.11;
const LIGHT_LOW_STEP = 0.08;
const VERY_DARK_BELOW = 0.33;
const DARK_BELOW = 0.5;
const LIGHT_UP_TO = 0.8;
const RING_FROM = 0.92;
// pontas: o mínimo de brilho dos tons acima da cor muito escura e o máximo dos tons abaixo da cor muito clara
const VERY_DARK_FLOORS = { high: 0.3, medium: 0.41, low: 0.52 };
const VERY_LIGHT_CEILINGS = { medium: 0.8, high: 0.69, urgent: 0.58 };
const MIN_WHITE_TEXT_CONTRAST = 3;

const WHITE: RGB = { r: 255, g: 255, b: 255 };
const BLACK: RGB = { r: 0, g: 0, b: 0 };
const DARK_TEXT: RGB = { r: 17, g: 24, b: 39 };

export interface PriorityTone {
  /** fundo do selo e do bloco */
  bg: RGB;
  /** texto */
  fg: RGB;
  /** borda fina do selo (igual ao fundo, a não ser no tom quase branco) */
  ring: RGB;
  /** faixa lateral dos cartões (Quadro, Escritório) */
  edge: RGB;
}

export interface PriorityPalette {
  tones: Record<PriorityKey, PriorityTone>;
  /** a escada mudou em relação à de sempre (cor escura ou clara demais) */
  changed: boolean;
  band: PriorityBand;
  /** brilho da cor do tema (0 a 1) */
  lightness: number;
}

// Mistura igual à de utils/colors.ts: `weight`% de c1
const mix = (c1: RGB, c2: RGB, weight: number): RGB => {
  const w = weight / 100;
  const w2 = 1 - w;
  return {
    r: Math.round(c1.r * w + c2.r * w2),
    g: Math.round(c1.g * w + c2.g * w2),
    b: Math.round(c1.b * w + c2.b * w2),
  };
};

const toLinear = (c: number): number => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
};

/** Brilho que segue o olho: o L do OKLab, de 0 (preto) a 1 (branco). */
export const perceivedLightness = ({ r, g, b }: RGB): number => {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
};

const relativeLuminance = ({ r, g, b }: RGB): number => 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

/** Contraste entre duas cores (1 a 21), como nas regras de acessibilidade. */
export const contrastRatio = (a: RGB, b: RGB): number => {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

/** A mesma cor clareada com branco ou escurecida com preto até o brilho pedido. */
const toneAtLightness = (base: RGB, target: number): RGB => {
  const goal = Math.min(1, Math.max(0, target));
  const current = perceivedLightness(base);
  if (Math.abs(goal - current) < 1e-4) return base;
  const towards = goal > current ? WHITE : BLACK;
  let lo = 0;
  let hi = 100;
  for (let i = 0; i < 40; i += 1) {
    const mid = (lo + hi) / 2;
    const l = perceivedLightness(mix(towards, base, mid));
    if ((goal > current && l < goal) || (goal < current && l > goal)) lo = mid;
    else hi = mid;
  }
  return mix(towards, base, hi);
};

const ringFor = (bg: RGB): RGB => (perceivedLightness(bg) >= RING_FROM ? mix(BLACK, bg, 25) : bg);

/** As 4 cores das prioridades para uma cor de tema. */
export const buildPriorityPalette = (base: RGB): PriorityPalette => {
  const today = generateTailwindPalette(base);
  const todayBg: Record<PriorityKey, RGB> = { low: today[400], medium: today[500], high: today[700], urgent: today[900] };
  const L = perceivedLightness(base);
  const lt = PRIORITY_KEYS.map((k) => perceivedLightness(todayBg[k]));
  const todaySeparates = lt[0] - lt[1] >= MIN_STEP && lt[1] - lt[2] >= MIN_STEP && lt[2] - lt[3] >= MIN_STEP && lt[3] >= MIN_DARKEST;

  if (todaySeparates) {
    const tones = {} as Record<PriorityKey, PriorityTone>;
    PRIORITY_KEYS.forEach((k) => {
      const bg = todayBg[k];
      tones[k] = { bg, fg: WHITE, ring: ringFor(bg), edge: k === 'low' ? today[300] : bg };
    });
    return { tones, changed: false, band: 'media', lightness: L };
  }

  let band: PriorityBand;
  let bgs: Record<PriorityKey, RGB>;
  if (L < VERY_DARK_BELOW) {
    band = 'muito escura';
    bgs = {
      low: toneAtLightness(base, Math.max(L + 3 * STEP, VERY_DARK_FLOORS.low)),
      medium: toneAtLightness(base, Math.max(L + 2 * STEP, VERY_DARK_FLOORS.medium)),
      high: toneAtLightness(base, Math.max(L + STEP, VERY_DARK_FLOORS.high)),
      urgent: base,
    };
  } else if (L < DARK_BELOW) {
    band = 'escura';
    bgs = { low: toneAtLightness(base, L + 2 * STEP), medium: toneAtLightness(base, L + STEP), high: base, urgent: toneAtLightness(base, Math.max(MIN_DARKEST, L - STEP)) };
  } else if (L <= LIGHT_UP_TO && L + LIGHT_LOW_STEP <= MAX_LIGHTEST) {
    band = 'clara';
    bgs = { low: toneAtLightness(base, L + LIGHT_LOW_STEP), medium: base, high: today[700], urgent: today[900] };
  } else {
    band = 'muito clara';
    bgs = {
      low: base,
      medium: toneAtLightness(base, Math.min(L - STEP, VERY_LIGHT_CEILINGS.medium)),
      high: toneAtLightness(base, Math.min(L - 2 * STEP, VERY_LIGHT_CEILINGS.high)),
      urgent: toneAtLightness(base, Math.min(L - 3 * STEP, VERY_LIGHT_CEILINGS.urgent)),
    };
  }
  const tones = {} as Record<PriorityKey, PriorityTone>;
  PRIORITY_KEYS.forEach((k) => {
    const bg = bgs[k];
    const ring = ringFor(bg);
    tones[k] = { bg, fg: contrastRatio(bg, WHITE) >= MIN_WHITE_TEXT_CONTRAST ? WHITE : DARK_TEXT, ring, edge: ring };
  });
  return { tones, changed: true, band, lightness: L };
};

/** As 4 cores para uma cor em HEX (cor inválida → a do Tramo). */
export const buildPriorityPaletteFromHex = (hex: string): PriorityPalette =>
  buildPriorityPalette(hexToRgb(hex) || { r: 44, g: 142, b: 169 });

export const rgbChannels = ({ r, g, b }: RGB): string => `${r} ${g} ${b}`;
export const rgbCss = ({ r, g, b }: RGB): string => `rgb(${r}, ${g}, ${b})`;

/**
 * Item 278.8-b — a cor de uma barra "do tema" (sem significado de prioridade nem de status, ex.: "Tarefas por Responsável"
 * no Dashboard): a própria cor do tema; quase branca ganha um contorno fino para aparecer no cartão branco (a mesma regra
 * da borda fina dos selos, a partir de 0,92 de brilho).
 */
export const themeBarColors = (hex: string): { fill: string; stroke?: string } => {
  const base = hexToRgb(hex) || { r: 44, g: 142, b: 169 };
  const ring = ringFor(base);
  return { fill: rgbCss(base), stroke: ring === base ? undefined : rgbCss(ring) };
};

/** As variáveis CSS que o ThemeContext grava (`--color-priority-low`, `-low-fg`, `-low-ring`, `-low-edge`…). */
export const priorityCssVars = (palette: PriorityPalette): Record<string, string> => {
  const vars: Record<string, string> = {};
  PRIORITY_KEYS.forEach((k) => {
    const t = palette.tones[k];
    vars[`--color-priority-${k}`] = rgbChannels(t.bg);
    vars[`--color-priority-${k}-fg`] = rgbChannels(t.fg);
    vars[`--color-priority-${k}-ring`] = rgbChannels(t.ring);
    vars[`--color-priority-${k}-edge`] = rgbChannels(t.edge);
  });
  return vars;
};

/** Prioridade gravada → chave (aceita os nomes em português; sem prioridade = Baixa, como sempre nas telas). */
export const normalizePriority = (p?: string | null): PriorityKey => {
  switch ((p || '').toLowerCase()) {
    case 'urgent': case 'urgente': return 'urgent';
    case 'high': case 'alta': return 'high';
    case 'medium': case 'média': case 'media': return 'medium';
    default: return 'low';
  }
};

// Classes prontas (escritas por extenso para o Tailwind encontrar). Selo: fundo, texto e borda fina.
const BADGE: Record<PriorityKey, string> = {
  low: 'bg-priority-low text-priority-low-fg border-priority-low-ring',
  medium: 'bg-priority-medium text-priority-medium-fg border-priority-medium-ring',
  high: 'bg-priority-high text-priority-high-fg border-priority-high-ring',
  urgent: 'bg-priority-urgent text-priority-urgent-fg border-priority-urgent-ring',
};
const FILL: Record<PriorityKey, string> = {
  low: 'bg-priority-low text-priority-low-fg ring-1 ring-inset ring-priority-low-ring',
  medium: 'bg-priority-medium text-priority-medium-fg ring-1 ring-inset ring-priority-medium-ring',
  high: 'bg-priority-high text-priority-high-fg ring-1 ring-inset ring-priority-high-ring',
  urgent: 'bg-priority-urgent text-priority-urgent-fg ring-1 ring-inset ring-priority-urgent-ring',
};
const EDGE: Record<PriorityKey, string> = {
  low: 'border-l-priority-low-edge',
  medium: 'border-l-priority-medium-edge',
  high: 'border-l-priority-high-edge',
  urgent: 'border-l-priority-urgent-edge',
};

/** Selo que já tem a classe `border` no elemento: fundo, texto e a cor da borda. */
export const priorityBadgeClass = (p?: string | null): string => BADGE[normalizePriority(p)];
/** Selo sem borda própria: fundo, texto e uma borda fina por dentro (não muda o tamanho). */
export const priorityFillClass = (p?: string | null): string => FILL[normalizePriority(p)];
/** Faixa lateral dos cartões (o elemento já tem `border-l-*` de largura). */
export const priorityEdgeClass = (p?: string | null): string => EDGE[normalizePriority(p)];
/** Cor CSS de uma prioridade (gráficos e estilos inline). */
export const priorityCssColor = (p?: string | null): string => `rgb(var(--color-priority-${normalizePriority(p)}))`;
export const priorityCssTextColor = (p?: string | null): string => `rgb(var(--color-priority-${normalizePriority(p)}-fg))`;

/**
 * Item 278.2 — cores das séries dos gráficos (Métricas) a partir da cor do tema: como sempre, a cor clareando até 60%
 * de branco; nos temas claros que mudaram de escada, escurecendo até 55% de preto (clarear sumiria no fundo branco).
 */
export const themeChartPalette = (hex: string, count: number): string[] => {
  const base = hexToRgb(hex);
  if (!base || count === 0) return [];
  if (count === 1) return [hex];
  const palette = buildPriorityPalette(base);
  const darken = palette.changed && (palette.band === 'clara' || palette.band === 'muito clara');
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    const amount = (darken ? 0.55 : 0.6) * t;
    const target = darken ? 0 : 255;
    const r = Math.round(base.r + (target - base.r) * amount);
    const g = Math.round(base.g + (target - base.g) * amount);
    const b = Math.round(base.b + (target - base.b) * amount);
    return `rgb(${r},${g},${b})`;
  });
};
