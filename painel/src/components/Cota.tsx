interface CotaProps {
  /** Comprimento da linha, de 0 a 100 (% da largura disponível). */
  pct: number;
  /** O que está escrito acima da linha: "10 usuários". */
  rotulo: string;
  /** Sem limite: a linha vai até o fim e termina em seta. */
  aberta?: boolean;
  /** Atraso (ms) do traçado, para as linhas de uma lista aparecerem em sequência. */
  atraso?: number;
}

/**
 * A cota: a linha de medida do desenho de arquitetura, com linhas de chamada nas pontas e o traço inclinado que marca o
 * começo e o fim. Aqui ela mede os limites dos planos numa escala comum, então o comprimento de cada linha é
 * proporcional ao valor. É o único elemento "de desenho" do painel.
 */
export function Cota({ pct, rotulo, aberta = false, atraso = 0 }: CotaProps) {
  const largura = aberta ? 100 : pct <= 0 ? 0 : Math.max(pct, 2.5);
  return (
    <div className="relative h-12 w-full" role="img" aria-label={rotulo}>
      <div className="absolute bottom-3 left-0" style={{ width: `${largura}%` }}>
        <span className="num absolute -top-7 left-0 whitespace-nowrap text-[13px] font-medium text-paper-100">{rotulo}</span>
        {/* linhas de chamada */}
        <i className="absolute -top-3 left-0 h-6 w-px bg-ink-600" />
        {!aberta && <i className="absolute -top-3 right-0 h-6 w-px bg-ink-600" />}
        {/* a linha de medida (se desenha da esquerda para a direita) */}
        <i
          className="block h-px origin-left animate-tracar bg-tramo-400"
          style={{ animationDelay: `${atraso}ms`, opacity: largura === 0 ? 0 : 1 }}
        />
        {/* traço inclinado do começo e do fim */}
        <i className="absolute left-0 top-0 h-3 w-px -translate-x-1/2 -translate-y-1/2 rotate-45 bg-tramo-300" />
        {aberta ? (
          <i className="absolute right-0 top-0 h-0 w-0 -translate-y-1/2 border-y-[4px] border-l-[8px] border-y-transparent border-l-tramo-400" />
        ) : (
          <i className="absolute right-0 top-0 h-3 w-px -translate-y-1/2 translate-x-1/2 rotate-45 bg-tramo-300" />
        )}
      </div>
    </div>
  );
}
