/**
 * brandTheme.ts
 *
 * Injects an office's brand color into the CSS custom properties that
 * Tailwind actually reads at runtime.
 *
 * ── HOW TAILWIND IS WIRED ───────────────────────────────────────────────────
 * tailwind.config.js defines every primary-* color as:
 *   'rgb(var(--color-primary-500) / <alpha-value>)'
 *
 * So the variable MUST be named  `--color-primary-N`
 * and MUST contain space-separated RGB channels (no rgb() wrapper, no #):
 *   e.g.  "--color-primary-500" = "44 142 169"
 *
 * Setting --primary-500 (without "color-") or #2C8EA9 (hex) has ZERO effect.
 * ────────────────────────────────────────────────────────────────────────────
 *
 * Algorithm: linearly interpolates from near-white (50) to the base (500),
 * then from the base to near-black (900), mirroring the hand-crafted defaults.
 */

type RGB = { r: number; g: number; b: number };

function hexToRgb(hex: string): RGB | null {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return null;
    return {
        r: parseInt(clean.slice(0, 2), 16),
        g: parseInt(clean.slice(2, 4), 16),
        b: parseInt(clean.slice(4, 6), 16),
    };
}

function lerp(a: number, b: number, t: number): number {
    return Math.min(255, Math.max(0, Math.round(a + (b - a) * t)));
}

function interpolateRgb(from: RGB, to: RGB, t: number): RGB {
    return { r: lerp(from.r, to.r, t), g: lerp(from.g, to.g, t), b: lerp(from.b, to.b, t) };
}

/** Formats an RGB object as the space-separated channel string Tailwind expects. */
function toChannels({ r, g, b }: RGB): string {
    return `${r} ${g} ${b}`;
}

/**
 * Derives a 10-stop primary palette from a single hex brand color and
 * injects it into :root using the `--color-primary-*` variable names
 * that tailwind.config.js reads.
 *
 * Must be called AFTER the office data is fetched.
 * Call resetOfficeBrandColor() on unmount to restore defaults.
 */
export function applyOfficeBrandColor(primaryHex: string): Record<string, string> | null {
    const base = hexToRgb(primaryHex);
    if (!base) {
        console.warn('[brandTheme] Invalid hex color:', primaryHex);
        return null;
    }

    const white: RGB = { r: 255, g: 255, b: 255 };
    const black: RGB = { r: 10, g: 10, b: 10 };

    const stops: Array<[number, RGB]> = [
        [50, interpolateRgb(white, base, 0.05)],
        [100, interpolateRgb(white, base, 0.12)],
        [200, interpolateRgb(white, base, 0.25)],
        [300, interpolateRgb(white, base, 0.42)],
        [400, interpolateRgb(white, base, 0.65)],
        [500, base],
        [600, interpolateRgb(base, black, 0.12)],
        [700, interpolateRgb(base, black, 0.26)],
        [800, interpolateRgb(base, black, 0.40)],
        [900, interpolateRgb(base, black, 0.54)],
        [950, interpolateRgb(base, black, 0.68)],
    ];

    const root = document.documentElement;
    // Item 271.11 (BUG-15): devolve as variáveis aplicadas, para o cache lido pelo index.html antes do React
    const vars: Record<string, string> = {};
    for (const [stop, rgb] of stops) {
        // Variable name must match tailwind.config.js: --color-primary-N
        const name = `--color-primary-${stop}`;
        const channels = toChannels(rgb);
        root.style.setProperty(name, channels);
        vars[name] = channels;
    }

    return vars;
}

/** Removes all injected --color-primary-* overrides, restoring Tailwind defaults. */
export function resetOfficeBrandColor(): void {
    const root = document.documentElement;
    [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].forEach(stop => {
        root.style.removeProperty(`--color-primary-${stop}`);
    });
}
