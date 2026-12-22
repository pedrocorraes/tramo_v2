import { generateTailwindPalette, hslToRgb, rgbToHsl } from './colors';

const GOLDEN_ANGLE = 137.508;

// Investigação 7, Etapa 3 — limites de segurança pra S/L herdados do tema do
// escritório: sem eles, um tema quase cinza (S baixo) deixaria todas as pessoas
// parecidas, e um tema muito escuro/claro (L extremo) deixaria as cores ilegíveis
// ou indistinguíveis entre si, independente da matiz escolhida.
const MIN_SATURATION = 45;
const MAX_SATURATION = 85;
const MIN_LIGHTNESS = 35;
const MAX_LIGHTNESS = 55;

// Hash simples e determinístico (djb2) — fallback só se a pessoa não estiver em
// orderedMemberIds (ex.: saiu do escritório entre uma carga e outra); mantém a cor
// estável por id mesmo fora da ordem normal, em vez de colidir com o índice 0.
const hashStringToInt = (str: string): number => {
    let hash = 5381;
    for (let i = 0; i < str.length; i++) hash = ((hash << 5) + hash + str.charCodeAt(i)) >>> 0;
    return hash;
};

export interface PersonColor {
    base: { r: number; g: number; b: number };
    palette: ReturnType<typeof generateTailwindPalette>;
}

// S/L da cor do tema do escritório, dentro dos limites de segurança acima — a MATIZ
// de cada pessoa é livre, mas a "vivacidade"/"claridade" da cor sempre acompanha o
// tema do escritório (decisão do Pedro, Investigação 7 Etapa 3).
export const clampThemeSaturationLightness = (themeRgb: { r: number; g: number; b: number }): { s: number; l: number } => {
    const { s, l } = rgbToHsl(themeRgb);
    return {
        s: Math.min(MAX_SATURATION, Math.max(MIN_SATURATION, s)),
        l: Math.min(MAX_LIGHTNESS, Math.max(MIN_LIGHTNESS, l)),
    };
};

// Matiz automática pelo ângulo dourado (~137.508°), a partir da posição FIXA da
// pessoa em orderedMemberIds (ordenado por created_at) — nunca do total de pessoas
// selecionadas nem da ordem de seleção, pra cor de alguém nunca mudar quando outra
// pessoa entra na equipe ou a seleção do calendário muda.
export const resolveAutoHue = (personId: string, orderedMemberIds: string[]): number => {
    const index = orderedMemberIds.indexOf(personId);
    return ((index >= 0 ? index : hashStringToInt(personId)) * GOLDEN_ANGLE) % 360;
};

// Matiz efetiva da pessoa: a escolhida manualmente (customHues — office_member_colors,
// Etapa 3) se existir, senão a automática.
export const resolvePersonHue = (personId: string, orderedMemberIds: string[], customHues?: Record<string, number>): number => {
    return customHues?.[personId] ?? resolveAutoHue(personId, orderedMemberIds);
};

/**
 * Investigação 7, Etapas 2 e 3 — cor de cada pessoa no Calendário. `themeRgb` (cor
 * do tema do escritório) fornece S/L (com os limites de segurança acima); a MATIZ
 * vem de `customHues[personId]` quando existir (cor escolhida manualmente, salva em
 * office_member_colors — configuração do escritório, não preferência pessoal),
 * senão da distribuição automática por ângulo dourado.
 */
export const getPersonColor = (
    personId: string,
    orderedMemberIds: string[],
    themeRgb: { r: number; g: number; b: number },
    customHues?: Record<string, number>
): PersonColor => {
    const hue = resolvePersonHue(personId, orderedMemberIds, customHues);
    const { s, l } = clampThemeSaturationLightness(themeRgb);
    const base = hslToRgb(hue, s, l);
    return { base, palette: generateTailwindPalette(base) };
};

// Diferença angular entre 2 matizes, sempre o caminho mais curto no círculo (0-360°)
// — usado pro aviso de cores parecidas entre pessoas selecionadas.
export const circularHueDiff = (a: number, b: number): number => {
    const diff = Math.abs(a - b) % 360;
    return diff > 180 ? 360 - diff : diff;
};
