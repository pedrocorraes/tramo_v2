/** @type {import('tailwindcss').Config} */
// Cores como canais "r g b" em variáveis CSS (index.css): assim `bg-ink-900/60` e `text-tramo-400/80` funcionam,
// e um tema claro no futuro troca só as variáveis.
const c = (nome) => `rgb(var(--${nome}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // a prancheta à noite: do fundo da página até a linha forte
        ink: { 950: c('ink-950'), 900: c('ink-900'), 850: c('ink-850'), 800: c('ink-800'), 700: c('ink-700'), 600: c('ink-600') },
        // o papel: texto
        paper: { 50: c('paper-50'), 100: c('paper-100'), 300: c('paper-300'), 500: c('paper-500') },
        // o azul-petróleo da marca, clareado para fundo escuro
        tramo: { 300: c('tramo-300'), 400: c('tramo-400'), 500: c('tramo-500'), 600: c('tramo-600') },
        ok: c('ok'),
        warn: c('warn'),
        bad: c('bad'),
      },
      fontFamily: {
        sans: ['"Schibsted Grotesk Variable"', 'system-ui', 'sans-serif'],
        // a letra de carimbo de prancha: condensada, caixa-alta, só em rótulos
        label: ['"Barlow Condensed"', '"Arial Narrow"', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      keyframes: {
        'subir': { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } },
        'tracar': { from: { transform: 'scaleX(0)' }, to: { transform: 'scaleX(1)' } },
        'desenhar': { from: { strokeDashoffset: '1' }, to: { strokeDashoffset: '0' } },
        'pulsar': { '0%, 100%': { opacity: '0.45' }, '50%': { opacity: '0.8' } },
      },
      animation: {
        'subir': 'subir 420ms cubic-bezier(0.2, 0.7, 0.2, 1) both',
        'tracar': 'tracar 700ms cubic-bezier(0.2, 0.7, 0.2, 1) both',
        'desenhar': 'desenhar 1.4s cubic-bezier(0.2, 0.7, 0.2, 1) both',
        'pulsar': 'pulsar 1.6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
