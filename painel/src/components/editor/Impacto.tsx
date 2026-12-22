import { TriangleAlert } from 'lucide-react';
import type { AvisoDoImpacto, Efeito, Impact } from '../../lib/api';

const GRUPOS: { efeito: Efeito; titulo: string; ponto: string }[] = [
  { efeito: 'immediately', titulo: 'Vale já para quem assina', ponto: 'bg-ok' },
  { efeito: 'next_renewal', titulo: 'Vale na próxima renovação', ponto: 'bg-tramo-400' },
  { efeito: 'renewal_after_notice', titulo: 'Vale na renovação, depois do aviso', ponto: 'bg-warn' },
  { efeito: 'new_sales_only', titulo: 'Vale só para quem contratar a partir de agora', ponto: 'bg-paper-500' },
];

/** Os avisos que não impedem a publicação: mostrar e deixar seguir. */
export function Avisos({ avisos }: { avisos: AvisoDoImpacto[] }) {
  if (avisos.length === 0) return null;
  return (
    <ul className="space-y-2">
      {avisos.map((a, i) => (
        <li key={`${a.code}-${i}`} className="flex items-start gap-2.5 rounded-lg border border-warn/35 bg-warn/10 px-4 py-3 text-[14px] text-warn">
          <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{a.message}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Cada mudança do rascunho em relação à versão publicada, agrupada por QUANDO vale para quem já assina. O texto de cada
 * item é o que a API escreve (já em português): aparece sem mexer.
 */
export function ListaDeMudancas({ impacto }: { impacto: Impact }) {
  if (impacto.first_publication) {
    return (
      <p className="cartao px-6 py-5 text-paper-300">
        É a primeira publicação deste {impacto.plan.kind === 'pack' ? 'pacote' : 'plano'}: não há quem já assine, então tudo vale só
        para quem contratar a partir da publicação.
      </p>
    );
  }
  if (impacto.changes.length === 0) {
    return <p className="cartao px-6 py-5 text-paper-300">O rascunho é igual à versão publicada. Mude alguma coisa acima para poder publicar.</p>;
  }
  return (
    <div className="cartao divide-y divide-ink-700">
      {GRUPOS.filter((g) => impacto.changes.some((c) => c.effect === g.efeito)).map((g) => (
        <section key={g.efeito} className="px-6 py-5">
          <h3 className="flex items-center gap-2.5 text-[15px]">
            <span aria-hidden className={`h-2 w-2 rounded-full ${g.ponto}`} />
            {g.titulo}
            <span className="num text-sm font-normal text-paper-500">{impacto.summary[g.efeito]}</span>
          </h3>
          <ul className="mt-3 space-y-2">
            {impacto.changes
              .filter((c) => c.effect === g.efeito)
              .map((c) => (
                <li key={`${c.type}-${c.key}`} className="text-paper-100">
                  {c.message}
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
