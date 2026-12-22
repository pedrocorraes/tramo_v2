import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';

export interface Passo {
  titulo: string;
  /** Onde ir ao clicar: só os passos já feitos e que ainda se pode rever têm destino. */
  destino?: string;
}

/**
 * Os passos do cadastro de um plano: o que já foi, onde está e o que falta. O passo atual e os feitos aparecem em texto
 * (não só em cor), e o atual leva aria-current. Com `aoIr`, todos os outros passos viram botões (o cadastro já existe,
 * então dá para ir e voltar à vontade); sem ele, só os feitos com destino viram link.
 */
export function Passos({ passos, atual, aoIr }: { passos: Passo[]; atual: number; aoIr?: (n: number) => void }) {
  return (
    <nav aria-label="Passos do cadastro">
      <ol className="flex flex-wrap gap-x-6 gap-y-3">
        {passos.map((p, i) => {
          const n = i + 1;
          const feito = n < atual;
          const corpo = (
            <>
              <span
                aria-hidden
                className={`num flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[13px] ${
                  feito ? 'border-ok/50 bg-ok/10 text-ok' : n === atual ? 'border-tramo-400 bg-tramo-400 text-ink-950' : 'border-ink-600 text-paper-500'
                }`}
              >
                {feito ? <Check className="h-4 w-4" /> : n}
              </span>
              <span className={n === atual ? 'text-paper-50' : feito ? 'text-paper-300' : 'text-paper-500'}>{p.titulo}</span>
              {feito && <span className="sr-only"> (feito)</span>}
            </>
          );
          return (
            <li key={p.titulo} aria-current={n === atual ? 'step' : undefined}>
              {aoIr && n !== atual ? (
                <button type="button" onClick={() => aoIr(n)} className="flex items-center gap-2.5 text-[15px] transition-colors hover:text-paper-50">
                  {corpo}
                </button>
              ) : p.destino && feito ? (
                <Link to={p.destino} className="flex items-center gap-2.5 text-[15px] transition-colors hover:text-paper-50">
                  {corpo}
                </Link>
              ) : (
                <span className="flex items-center gap-2.5 text-[15px]">{corpo}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
