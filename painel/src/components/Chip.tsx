import type { ReactNode } from 'react';

type Tom = 'ok' | 'aviso' | 'marca' | 'mudo';

const TONS: Record<Tom, { caixa: string; ponto: string }> = {
  ok: { caixa: 'border-ok/35 text-ok', ponto: 'bg-ok' },
  aviso: { caixa: 'border-warn/40 text-warn', ponto: 'bg-warn' },
  marca: { caixa: 'border-tramo-400/40 text-tramo-300', ponto: 'bg-tramo-400' },
  mudo: { caixa: 'border-ink-600 text-paper-300', ponto: 'bg-paper-500' },
};

/** Selo de situação: um ponto de cor e o texto em letra de carimbo. A cor nunca é a única pista: o texto diz o mesmo. */
export function Chip({ tom = 'mudo', children }: { tom?: Tom; children: ReactNode }) {
  const t = TONS[tom];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border bg-ink-950/40 px-2 py-1 font-label text-[13px] font-semibold uppercase leading-none tracking-[0.1em] ${t.caixa}`}
    >
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${t.ponto}`} />
      {children}
    </span>
  );
}
