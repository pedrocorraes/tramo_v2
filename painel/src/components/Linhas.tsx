import { useId, type KeyboardEvent, type PointerEvent } from 'react';
import type { Historico } from '../lib/medidor';

export interface LinhaDoGrafico {
  /** O nome da série no medidor. */
  serie: string;
  nome: string;
  /** A segunda linha do mesmo gráfico: outra cor e tracejada, para quem não distingue as cores. */
  segunda?: boolean;
}

const COR = { a: '#1f93bd', b: '#b57be0' };
const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const comSegundos = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const diaHora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** O próximo número redondo acima do maior valor, para a linha não encostar no alto. */
function teto(maior: number, minimo: number): number {
  const v = Math.max(maior * 1.08, minimo);
  const casa = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((n) => n * casa).find((n) => n >= v)!;
}

/** A linha, cortada onde não houve leitura: um buraco no gráfico é tempo sem medir, não zero. */
function caminho(valores: (number | null)[], alto: number): string {
  let d = '';
  valores.forEach((v, i) => {
    if (v === null) return;
    const y = (100 - (Math.min(v, alto) / alto) * 100).toFixed(2);
    const solto = valores[i - 1] == null;
    d += `${solto ? 'M' : 'L'}${i} ${y}`;
    if (solto && valores[i + 1] == null) d += `h0.01`;
  });
  return d;
}

/**
 * Um assunto ao longo do tempo, com uma ou duas linhas da mesma unidade. Passar o mouse (ou as setas do teclado) mostra a
 * hora, a média e o pico daquele ponto. `sobre` vem de fora para todos os gráficos da tela marcarem o mesmo instante.
 */
export function Linhas({ titulo, agora, historico, linhas, formato, maximo, minimo = 1, sobre, aoPassar, nota }: {
  titulo: string;
  agora: string;
  historico: Historico;
  linhas: LinhaDoGrafico[];
  formato: (n: number) => string;
  /** Escala fixa (100 para %); sem isto, a escala acompanha o maior valor. */
  maximo?: number;
  /** A menor escala: evita que uma variação mínima pareça uma montanha. */
  minimo?: number;
  sobre: number | null;
  aoPassar: (i: number | null) => void;
  nota?: string;
}) {
  const id = useId();
  const series = linhas.map((l) => ({ ...l, cor: l.segunda ? COR.b : COR.a, dados: historico.series[l.serie] ?? { media: [], maior: [] } }));
  const n = series[0].dados.media.length;
  const medias = series.flatMap((s) => s.dados.media).filter((v): v is number => v !== null);
  const alto = maximo ?? teto(Math.max(0, ...medias), minimo);
  const vazio = medias.length === 0;
  const quando = (i: number) => new Date((historico.inicio + i * historico.passo) * 1000);
  const longo = historico.passo * n > 86400;
  const ponto = sobre !== null && sobre < n ? sobre : null;
  const nomeDoPonto = (i: number) => (historico.passo < 60 ? comSegundos : longo ? diaHora : hora).format(quando(i));

  const mover = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    aoPassar(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))));
  };
  const teclado = (e: KeyboardEvent<HTMLDivElement>) => {
    const passo = { ArrowLeft: -1, ArrowRight: 1, PageUp: -Math.round(n / 12), PageDown: Math.round(n / 12) }[e.key];
    if (!passo) return;
    e.preventDefault();
    aoPassar(Math.max(0, Math.min(n - 1, (ponto ?? n - 1) + passo)));
  };

  return (
    <figure className="cartao min-w-0 px-4 py-2.5">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span id={id} className="rotulo min-w-0 truncate">{titulo}</span>
        <span className="num whitespace-nowrap text-sm text-paper-50">{agora}</span>
      </figcaption>
      <p className="mt-1 flex h-5 items-center gap-3 overflow-hidden whitespace-nowrap text-[12px] text-paper-500" aria-live="off">
        {ponto !== null ? (
          <span className="num truncate text-paper-300">
            {nomeDoPonto(ponto)}
            {series.map((s) => {
              const m = s.dados.media[ponto];
              const x = s.dados.maior[ponto];
              return (
                <span key={s.serie}>
                  {' · '}
                  {series.length > 1 && `${s.nome} `}
                  {m === null ? 'sem leitura' : formato(m)}
                  {m !== null && x !== null && historico.passo > 10 && formato(x) !== formato(m) && ` (pico ${formato(x)})`}
                </span>
              );
            })}
          </span>
        ) : series.length > 1 ? (
          series.map((s) => (
            <span key={s.serie} className="flex items-center gap-1.5">
              <span aria-hidden className={`w-4 border-t-2 ${s.segunda ? 'border-dashed' : ''}`} style={{ borderColor: s.cor }} />
              {s.nome}
            </span>
          ))
        ) : (
          <span className="truncate">{nota}</span>
        )}
      </p>
      <div
        role="img"
        aria-labelledby={id}
        aria-description={vazio ? 'Sem leituras neste período.' : `Entre ${formato(Math.min(...medias))} e ${formato(Math.max(...medias))}. Use as setas para ver cada ponto.`}
        tabIndex={vazio ? -1 : 0}
        onPointerMove={vazio ? undefined : mover}
        onPointerLeave={() => aoPassar(null)}
        onKeyDown={vazio ? undefined : teclado}
        onBlur={() => aoPassar(null)}
        className="h-[70px]"
      >
        {/* o valor do alto da escala fica fora do desenho: dentro, a linha passaria por cima dele */}
        <p className="num pointer-events-none h-[14px] text-[11px] leading-[14px] text-paper-500">{formato(alto)}</p>
        <div className="relative h-14 border-b border-t border-b-ink-600 border-t-ink-700">
          {vazio ? (
            <p className="flex h-full items-center justify-center text-sm text-paper-500">Ainda sem leituras neste período.</p>
          ) : (
            <svg viewBox={`0 0 ${Math.max(1, n - 1)} 100`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
              {[...series].reverse().map((s) => (
                <path key={s.serie} d={caminho(s.dados.media, alto)} fill="none" stroke={s.cor} strokeWidth={2} strokeDasharray={s.segunda ? '5 5' : undefined} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              ))}
            </svg>
          )}
          {ponto !== null && !vazio && (
            <span aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-paper-500" style={{ left: `${(ponto / (n - 1)) * 100}%` }}>
              {series.map((s) => {
                const m = s.dados.media[ponto];
                return m === null ? null : (
                  <span key={s.serie} className="absolute -left-[4px] h-[9px] w-[9px] -translate-y-1/2 rounded-full ring-2 ring-ink-850" style={{ background: s.cor, top: `${100 - (Math.min(m, alto) / alto) * 100}%` }} />
                );
              })}
            </span>
          )}
        </div>
      </div>
      <p className="num mt-1 flex justify-between text-[11px] text-paper-500">
        <span>{n ? (longo ? diaHora : hora).format(quando(0)) : ''}</span>
        <span>agora</span>
      </p>
    </figure>
  );
}
