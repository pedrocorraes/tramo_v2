// src/utils/colors.ts

// 1. Converte Hexadecimal para RGB
// (Item 278.2: a paleta dos gráficos, chartPalette, passou para utils/priorityColors.ts — themeChartPalette)
export const hexToRgb = (hex: string) => {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result
        ? {
            r: parseInt(result[1], 16),
            g: parseInt(result[2], 16),
            b: parseInt(result[3], 16),
        }
        : null; // Retorna null se falhar
};

// 2. Mistura duas cores (base para criar tons claros/escuros)
const mix = (color1: { r: number; g: number; b: number }, color2: { r: number; g: number; b: number }, weight: number) => {
    const w = weight / 100;
    const w2 = 1 - w;
    return {
        r: Math.round(color1.r * w + color2.r * w2),
        g: Math.round(color1.g * w + color2.g * w2),
        b: Math.round(color1.b * w + color2.b * w2),
    };
};

// 3. Gera a cor Secondary (Baseada na lógica original do Settings)
export const generateSecondaryBase = (color: { r: number; g: number; b: number }) => {
    const gray = { r: 50, g: 55, b: 60 };
    return {
        r: Math.round(color.r * 0.3 + gray.r * 0.7),
        g: Math.round(color.g * 0.3 + gray.g * 0.7),
        b: Math.round(color.b * 0.3 + gray.b * 0.7),
    };
};

// 4. Gera a cor Accent (Baseada na lógica original do Settings)
export const generateAccentBase = (color: { r: number; g: number; b: number }) => {
    return {
        r: Math.min(255, Math.round(color.r * 0.6 + 80)),
        g: Math.min(255, Math.round(color.g * 0.6 + 80)),
        b: Math.min(255, Math.round(color.b * 0.6 + 100)),
    };
};

// 5. Gera a paleta completa (50-950) para uma cor RGB base
export const generateTailwindPalette = (rgb: { r: number; g: number; b: number }) => {
    const white = { r: 255, g: 255, b: 255 };
    const black = { r: 0, g: 0, b: 0 };

    return {
        50: mix(white, rgb, 95),
        100: mix(white, rgb, 90),
        200: mix(white, rgb, 75),
        300: mix(white, rgb, 60),
        400: mix(white, rgb, 30),
        500: rgb, // A cor base fica no 500
        600: mix(black, rgb, 10),
        700: mix(black, rgb, 25),
        800: mix(black, rgb, 40),
        900: mix(black, rgb, 55),
        950: mix(black, rgb, 70),
    };
};

// 6. Formata para string CSS (Ex: "255 0 0")
export const rgbToString = (color: { r: number; g: number; b: number } | undefined) => {
    if (!color) return '0 0 0';
    return `${color.r} ${color.g} ${color.b}`;
};

// 7. Converte HSL (h: 0-360, s/l: 0-100) para RGB — usado pra gerar a cor automática
// de cada pessoa no Calendário (Investigação 7, Etapa 2).
export const hslToRgb = (h: number, s: number, l: number): { r: number; g: number; b: number } => {
    const sN = s / 100, lN = l / 100;
    const c = (1 - Math.abs(2 * lN - 1)) * sN;
    const hp = (((h % 360) + 360) % 360) / 60;
    const x = c * (1 - Math.abs(hp % 2 - 1));
    let r1 = 0, g1 = 0, b1 = 0;
    if (hp < 1) [r1, g1, b1] = [c, x, 0];
    else if (hp < 2) [r1, g1, b1] = [x, c, 0];
    else if (hp < 3) [r1, g1, b1] = [0, c, x];
    else if (hp < 4) [r1, g1, b1] = [0, x, c];
    else if (hp < 5) [r1, g1, b1] = [x, 0, c];
    else [r1, g1, b1] = [c, 0, x];
    const m = lN - c / 2;
    return {
        r: Math.round((r1 + m) * 255),
        g: Math.round((g1 + m) * 255),
        b: Math.round((b1 + m) * 255),
    };
};

// 8. Cor de contraste (branco/preto) sobre um fundo RGB direto — mesma fórmula
// (ITU-R BT.601) já usada em Escritorio.tsx (getContrastTextColor), só que a partir
// de RGB já resolvido (evita formatar/re-parsear hex à toa).
export const getContrastTextColorFromRgb = (rgb: { r: number; g: number; b: number }): string => {
    const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
    return luminance > 0.6 ? '#111827' : '#ffffff';
};

// 9. Converte RGB para HSL — inverso de hslToRgb, usado pra extrair S/L da cor do
// tema do escritório (Investigação 7, Etapa 3: a matiz é da pessoa, S/L vêm do tema).
export const rgbToHsl = (rgb: { r: number; g: number; b: number }): { h: number; s: number; l: number } => {
    const r = rgb.r / 255, g = rgb.g / 255, b = rgb.b / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) return { h: 0, s: 0, l: l * 100 };
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h: number;
    switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        default: h = (r - g) / d + 4;
    }
    return { h: h * 60, s: s * 100, l: l * 100 };
};