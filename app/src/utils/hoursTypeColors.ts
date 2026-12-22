import { generateTailwindPalette, hexToRgb, hslToRgb, rgbToString } from './colors.ts';
import { contrastRatio } from './priorityColors.ts';

// Item 287 (ajuste A, 26/10/2026) — cores dos três tipos de hora, tiradas da cor do escritório (white-label):
//   Projetos   = a cor do escritório (o 500 da escala primary). Se ela some no fundo (quase branca no claro, muito
//                escura no escuro), um tom dela que apareça.
//   Escritório = um tom MAIS ESCURO da cor de Projetos (como o 800 da escala; se não se distinguir, 700 ou 900). Só
//                quando nenhum tom escuro se distingue — cor do escritório já muito escura, ou fundo escuro —, um tom
//                claro e saturado do mesmo matiz (para não virar um cinza parecido com o das Avulsas).
//   Avulsas    = cinza (gray-400).
// "Se distinguir" = contraste mínimo com a cor de Projetos, com o cinza e com o fundo (cartão e trilho da barra), no
// claro e no escuro. As cores vão como variáveis CSS (canais "r g b") num elemento de cima; o index.css troca para as
// do escuro com :root[data-theme="dark"] — sem depender de o componente saber o modo.

type RGB = { r: number; g: number; b: number };

const GRAY: RGB = { r: 156, g: 163, b: 175 };                                   // gray-400 (Avulsas)
const LIGHT_BGS: RGB[] = [{ r: 255, g: 255, b: 255 }, { r: 243, g: 244, b: 246 }]; // cartão branco e trilho gray-100
const DARK_BGS: RGB[] = [{ r: 31, g: 41, b: 55 }, { r: 41, g: 53, b: 72 }];         // --surface e --surface-2 do escuro
const FALLBACK = '#2C8EA9';

const MIN_VS_PROJECT = 1.7;
const MIN_VS_GRAY = 1.4;
const MIN_VS_BG = 1.35;

const BLACK: RGB = { r: 0, g: 0, b: 0 };
/** a mesma conta da escala do tema (utils/colors.ts): `blackPct` de preto sobre a cor (800 = 40%, 700 = 25%, 900 = 55%) */
const darken = (c: RGB, blackPct: number): RGB => ({
  r: Math.round(BLACK.r * blackPct + c.r * (1 - blackPct)),
  g: Math.round(BLACK.g * blackPct + c.g * (1 - blackPct)),
  b: Math.round(BLACK.b * blackPct + c.b * (1 - blackPct)),
});

const rgbToHsl = ({ r, g, b }: RGB): { h: number; s: number; l: number } => {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: l * 100 };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === rn ? (gn - bn) / d + (gn < bn ? 6 : 0) : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  h *= 60;
  return { h, s: s * 100, l: l * 100 };
};

/** tom do mesmo matiz, com saturação mínima de 55% (a cor não vira cinza) e a luminosidade pedida; cor neutra (preto,
 *  cinza) não tem matiz — usa um cinza-azulado (ardósia), para não sair um rosado */
const hueTone = (c: RGB, lightness: number): RGB => {
  const { h, s } = rgbToHsl(c);
  if (s < 8) return hslToRgb(215, 25, lightness);
  return hslToRgb(h, Math.max(s, 55), lightness);
};

const minContrast = (c: RGB, others: RGB[]) => Math.min(...others.map((o) => contrastRatio(c, o)));
const visible = (c: RGB, bgs: RGB[], min = MIN_VS_BG) => minContrast(c, bgs) >= min;

/** Projetos no escuro: a própria cor, se aparece bem no fundo; senão um tom mais claro do mesmo matiz */
const MIN_PROJECT_VS_DARK_BG = 1.6;
const projectOnDark = (base: RGB): RGB => {
  if (visible(base, DARK_BGS, MIN_PROJECT_VS_DARK_BG)) return base;
  for (const l of [55, 62, 70]) {
    const c = hueTone(base, l);
    if (visible(c, DARK_BGS, MIN_PROJECT_VS_DARK_BG)) return c;
  }
  return hueTone(base, 70);
};

/** Escritório: o primeiro tom (escuro primeiro) que se distingue de Projetos, do cinza e do fundo; senão, o melhor */
const officeTone = (project: RGB, bgs: RGB[]): RGB => {
  const candidates: RGB[] = [
    darken(project, 0.4), darken(project, 0.25), darken(project, 0.55),   // como 800, 700 e 900
    hueTone(project, 75), hueTone(project, 82), hueTone(project, 68),     // reserva: claro e saturado
  ];
  const ok = (c: RGB) => contrastRatio(c, project) >= MIN_VS_PROJECT && contrastRatio(c, GRAY) >= MIN_VS_GRAY && visible(c, bgs);
  const found = candidates.find(ok);
  if (found) return found;
  const score = (c: RGB) => Math.min(contrastRatio(c, project) / MIN_VS_PROJECT, contrastRatio(c, GRAY) / MIN_VS_GRAY, minContrast(c, bgs) / MIN_VS_BG);
  return [...candidates].sort((a, b) => score(b) - score(a))[0];
};

export interface HoursTypeColorSet {
  light: { project: RGB; office: RGB; avulsa: RGB };
  dark: { project: RGB; office: RGB; avulsa: RGB };
}

/** Projetos no claro: a própria cor; só uma cor quase branca (que some no cartão) escurece um pouco (600, 700, 800) */
const MIN_PROJECT_VS_LIGHT_BG = 1.2;
const projectOnLight = (base: RGB): RGB =>
  [base, darken(base, 0.1), darken(base, 0.25), darken(base, 0.4)].find((c) => visible(c, LIGHT_BGS, MIN_PROJECT_VS_LIGHT_BG))
  ?? darken(base, 0.4);

export const hoursTypeColors = (primaryHex: string | null | undefined): HoursTypeColorSet => {
  const base = hexToRgb(primaryHex || '') || hexToRgb(FALLBACK)!;
  const lightProject = projectOnLight((generateTailwindPalette(base) as unknown as Record<number, RGB>)[500]);
  const darkProject = projectOnDark(base);
  return {
    light: { project: lightProject, office: officeTone(lightProject, LIGHT_BGS), avulsa: GRAY },
    dark: { project: darkProject, office: officeTone(darkProject, DARK_BGS), avulsa: GRAY },
  };
};

/** As variáveis CSS para pôr no elemento de cima (as classes .ht-* do index.css leem daqui) */
export const hoursTypeColorVars = (primaryHex: string | null | undefined): Record<string, string> => {
  const c = hoursTypeColors(primaryHex);
  return {
    '--ht-project': rgbToString(c.light.project),
    '--ht-office': rgbToString(c.light.office),
    '--ht-avulsa': rgbToString(c.light.avulsa),
    '--ht-project-dark': rgbToString(c.dark.project),
    '--ht-office-dark': rgbToString(c.dark.office),
    '--ht-avulsa-dark': rgbToString(c.dark.avulsa),
  };
};
