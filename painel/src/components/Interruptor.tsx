import type { ReactNode } from 'react';

interface Props {
  marcado: boolean;
  aoMudar: (valor: boolean) => void;
  /** O texto principal ao lado. */
  children: ReactNode;
  /** Uma linha de apoio, em cinza, abaixo do texto. */
  apoio?: ReactNode;
  desligado?: boolean;
  id?: string;
}

/**
 * Liga/desliga. É um <input type="checkbox" role="switch"> de verdade (teclado, leitor de tela e rótulo clicável de
 * graça); o trilho e a bolinha são só desenho. O estado nunca depende só da cor: a bolinha também troca de lado.
 */
export function Interruptor({ marcado, aoMudar, children, apoio, desligado = false, id }: Props) {
  return (
    <label className={`flex items-start gap-3 ${desligado ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
      <input
        id={id}
        type="checkbox"
        role="switch"
        className="peer sr-only"
        checked={marcado}
        disabled={desligado}
        onChange={(e) => aoMudar(e.target.checked)}
      />
      <span
        aria-hidden
        className="relative mt-0.5 h-[22px] w-10 shrink-0 rounded-full border border-ink-600 bg-ink-900 transition-colors after:absolute after:left-[3px] after:top-[3px] after:h-4 after:w-4 after:rounded-full after:bg-paper-500 after:transition-transform peer-checked:border-tramo-400 peer-checked:bg-tramo-400/25 peer-checked:after:translate-x-[18px] peer-checked:after:bg-tramo-400 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-tramo-400"
      />
      <span className="min-w-0 flex-1">
        <span className={marcado ? 'text-paper-100' : 'text-paper-300'}>{children}</span>
        {apoio && <span className="mt-0.5 block text-sm text-paper-500">{apoio}</span>}
      </span>
    </label>
  );
}
