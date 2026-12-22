// Item 271.11 (BUG-15): cache da marca do escritório — as variáveis de cor já calculadas (--color-*), a logo e o
// nome. O script inline do index.html lê este cache ANTES de o React montar e aplica as variáveis, para a tela não
// piscar com a cor/logo padrão do Tramo. É só cache: a fonte continua sendo o banco (offices), que sobrescreve.
export const BRAND_CACHE_KEY = '@tramo:brand';

export interface BrandCache {
  vars: Record<string, string>;
  logo?: string | null;
  name?: string | null;
  savedAt: number;
}

export const readBrandCache = (): BrandCache | null => {
  try {
    const raw = localStorage.getItem(BRAND_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && parsed.vars && typeof parsed.vars === 'object' ? (parsed as BrandCache) : null;
  } catch {
    return null;
  }
};

export const writeBrandCache = (patch: Partial<BrandCache>): void => {
  try {
    const current = readBrandCache() || { vars: {}, savedAt: 0 };
    localStorage.setItem(BRAND_CACHE_KEY, JSON.stringify({ ...current, ...patch, savedAt: Date.now() }));
  } catch {
    /* sem localStorage (modo privado, cota) — segue sem cache */
  }
};

export const clearBrandCache = (): void => {
  try {
    localStorage.removeItem(BRAND_CACHE_KEY);
  } catch {
    /* idem */
  }
};
