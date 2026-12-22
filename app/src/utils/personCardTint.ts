import type React from 'react';
import { contrastRatio, type RGB } from './priorityColors.ts';

// Item 294 (B) — o fundo do cartão do "A agendar" (Calendário) com 2 ou mais pessoas selecionadas. Só a cor diferencia a
// pessoa (decisão do Pedro, 27/10/2026: nenhum ícone, bolinha ou faixa a mais — o cartão já tem os de comentário,
// colaborador e descrição).
// Claro: o branco com 20% da cor da pessoa (antes 10%, o tom 100 da escala), com o subtítulo do cartão um degrau mais
//   escuro (gray-600 no lugar do gray-500) para continuar legível.
// Escuro: o fundo do cartão (--surface) tingido com até 42% da cor da pessoa — um tom escuro dela —, com o texto claro de
//   sempre. As cores mais claras (verde, amarelo) entram com menos, para o texto continuar lendo.
// Nos dois: título com contraste de pelo menos 7:1 e subtítulo de pelo menos 4,5:1; se a cor não deixa, a parte dela
// diminui até deixar. As duas cores vão como variáveis CSS (canais "r g b"); o index.css escolhe pelo modo
// (.person-card-tint), sem o componente precisar saber se está no escuro.

const WHITE: RGB = { r: 255, g: 255, b: 255 };
const DARK_SURFACE: RGB = { r: 31, g: 41, b: 55 };   // --surface do escuro
const LIGHT_TITLE: RGB = { r: 31, g: 41, b: 55 };    // gray-800
const LIGHT_SUB: RGB = { r: 75, g: 85, b: 99 };      // gray-600
const DARK_TITLE: RGB = { r: 243, g: 244, b: 246 };  // --text-1
const DARK_SUB: RGB = { r: 209, g: 213, b: 219 };    // --text-2 (o gray-600 no escuro)

const LIGHT_PCT = 20;
const DARK_PCT = 42;
const MIN_TITLE = 7;
const MIN_SUB = 4.5;

const mix = (bg: RGB, color: RGB, pct: number): RGB => ({
  r: Math.round(bg.r + (color.r - bg.r) * (pct / 100)),
  g: Math.round(bg.g + (color.g - bg.g) * (pct / 100)),
  b: Math.round(bg.b + (color.b - bg.b) * (pct / 100)),
});

/** A maior parte da cor (até `maxPct`%) que ainda deixa o título e o subtítulo legíveis. */
const strongestTint = (bg: RGB, color: RGB, maxPct: number, title: RGB, sub: RGB): RGB => {
  for (let pct = maxPct; pct > 0; pct--) {
    const c = mix(bg, color, pct);
    if (contrastRatio(title, c) >= MIN_TITLE && contrastRatio(sub, c) >= MIN_SUB) return c;
  }
  return bg;
};

export interface PersonCardTint {
  light: RGB;
  dark: RGB;
}

/** Os dois fundos do cartão para a cor de uma pessoa (a `base` do utils/personColors.ts). */
export const personCardTint = (base: RGB): PersonCardTint => ({
  light: strongestTint(WHITE, base, LIGHT_PCT, LIGHT_TITLE, LIGHT_SUB),
  dark: strongestTint(DARK_SURFACE, base, DARK_PCT, DARK_TITLE, DARK_SUB),
});

/** As variáveis CSS do cartão (usar junto com a classe person-card-tint). */
export const personCardTintVars = (t: PersonCardTint): React.CSSProperties => ({
  ['--person-tint' as string]: `${t.light.r} ${t.light.g} ${t.light.b}`,
  ['--person-tint-dark' as string]: `${t.dark.r} ${t.dark.g} ${t.dark.b}`,
});
