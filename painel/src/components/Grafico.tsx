import { useState } from 'react';
import { numero } from '../lib/format';

/**
 * Colunas de um valor por dia (uma série só, uma cor só). Passar o mouse ou focar uma coluna mostra o dia e o valor na
 * linha de cima; os mesmos números estão na tabela, logo abaixo.
 */
export function ColunasPorDia({
  dias,
  valores,
  unidade,
  rotulo,
  folgas,
  nomeDe,
  formato,
  altura = 'h-24',
}: {
  dias: string[];
  valores: number[];
  unidade: [string, string];
  rotulo: string;
  folgas?: Map<string, string>;
  /** Como escrever cada coluna; sem isso, dia/mês. */
  nomeDe?: (d: string) => string;
  /** Como escrever o valor (dinheiro, por exemplo); sem isso, o número e a unidade. */
  formato?: (v: number) => string;
  altura?: string;
}) {
  const [sobre, setSobre] = useState<number | null>(null);
  const maior = Math.max(1, ...valores);
  const total = valores.reduce((s, v) => s + v, 0);
  const nomeDoDia = nomeDe ?? ((d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`);
  const comUnidade = formato ?? ((v: number) => `${numero(v)} ${v === 1 ? unidade[0] : unidade[1]}`);
  const texto = (i: number) =>
    `${nomeDoDia(dias[i])}${folgas?.has(dias[i]) ? ` (${folgas.get(dias[i])})` : ''}: ${comUnidade(valores[i])}`;
  return (
    <figure>
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="rotulo">{rotulo}</span>
        <span className="num text-sm text-paper-300" role="status">
          {sobre === null ? `${comUnidade(total)} no período` : texto(sobre)}
        </span>
      </figcaption>
      <div className={`mt-3 flex ${altura} items-end gap-[2px] border-b border-ink-600`} onMouseLeave={() => setSobre(null)}>
        {valores.map((v, i) => (
          <button
            key={dias[i]}
            type="button"
            aria-label={texto(i)}
            onMouseEnter={() => setSobre(i)}
            onFocus={() => setSobre(i)}
            onBlur={() => setSobre(null)}
            tabIndex={v ? 0 : -1}
            // o fundo marca fim de semana e feriado: uma queda ali é esperada
            className={`group flex h-full min-w-0 flex-1 items-end ${folgas?.has(dias[i]) ? 'bg-ink-700/60' : ''}`}
          >
            <span style={{ height: v ? `${Math.max(4, (v / maior) * 100)}%` : 0 }} className="mx-auto block w-full max-w-10 rounded-t-[4px] bg-tramo-500 group-hover:bg-tramo-300 group-focus-visible:bg-tramo-300" />
          </button>
        ))}
      </div>
      <p className="num mt-1 flex justify-between text-[12px] text-paper-500">
        <span>{dias.length ? nomeDoDia(dias[0]) : ''}</span>
        <span>{dias.length ? nomeDoDia(dias[dias.length - 1]) : ''}</span>
      </p>
    </figure>
  );
}

/** Uma barra deitada de proporção, com a cor dizendo o alerta só junto do texto ao lado. */
export function Barra({ fracao, tom = 'marca' }: { fracao: number; tom?: 'marca' | 'aviso' | 'ruim' }) {
  const cor = tom === 'ruim' ? 'bg-bad' : tom === 'aviso' ? 'bg-warn' : 'bg-tramo-500';
  return (
    <span aria-hidden className="block h-2 w-full overflow-hidden rounded-full bg-ink-700">
      <span style={{ width: `${Math.min(100, Math.max(fracao > 0 ? 2 : 0, fracao * 100))}%` }} className={`block h-full rounded-full ${cor}`} />
    </span>
  );
}
