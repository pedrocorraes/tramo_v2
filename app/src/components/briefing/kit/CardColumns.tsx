import React, { useLayoutEffect, useRef, useState } from 'react';
import type { FieldCardSize } from './FieldCard.tsx';

/**
 * CardColumns — a grade dos cards de um setor sem buracos (rodada 2, item 3b).
 *
 * Duas colunas independentes: cada uma empilha o próximo card logo abaixo do anterior.
 * Os cards `sm`/`md` são distribuídos em sequência (1º na coluna 1, 2º na coluna 2, 3º na
 * coluna 1…); um card `lg` ocupa a linha inteira e reinicia as duas colunas abaixo dele.
 * A ordem dos filhos é a ordem dos cards — nada é reordenado por altura.
 *
 * Um filho que não renderiza nada (card oculto no modelo, card sem dados na leitura) não
 * ocupa vaga: depois de montar, o componente mede quais filhos ficaram vazios e distribui
 * só os visíveis (`useLayoutEffect`, antes da pintura). O invólucro vazio some (`empty:hidden`).
 *
 * Abaixo do breakpoint vira uma coluna só, na ordem original: as colunas passam a
 * `display: contents` e cada card carrega o seu `order`.
 *
 * Na impressão, `card-cols` / `card-col` / `card-col-full` recebem as regras de
 * `.print-wrapper` (index.css). Filhos sem `CardColumnsItem` contam como `sm`.
 */
export type CardColumnsBreakpoint = 'md' | 'lg' | 'xl';

const BP: Record<CardColumnsBreakpoint, { grid: string; col: string; full: string }> = {
  md: { grid: 'md:grid md:grid-cols-2 md:items-start', col: 'contents md:flex md:flex-col md:gap-4 md:min-w-0', full: 'md:col-span-2' },
  lg: { grid: 'lg:grid lg:grid-cols-2 lg:items-start', col: 'contents lg:flex lg:flex-col lg:gap-4 lg:min-w-0', full: 'lg:col-span-2' },
  xl: { grid: 'xl:grid xl:grid-cols-2 xl:items-start', col: 'contents xl:flex xl:flex-col xl:gap-4 xl:min-w-0', full: 'xl:col-span-2' },
};

export interface CardColumnsItemProps {
  /** `lg` ocupa a linha inteira; `sm`/`md` entram nas duas colunas. */
  size?: FieldCardSize;
  children?: React.ReactNode;
}

/** Marca o tamanho de um card (ou de um bloco de cards) dentro de `CardColumns`. */
export const CardColumnsItem: React.FC<CardColumnsItemProps> = ({ children }) => <>{children}</>;

export interface CardColumnsProps {
  children: React.ReactNode;
  /** A partir de qual largura há duas colunas (padrão `md`; os formulários usam `lg`). */
  breakpoint?: CardColumnsBreakpoint;
  className?: string;
}

export const CardColumns: React.FC<CardColumnsProps> = ({ children, breakpoint = 'md', className = '' }) => {
  const bp = BP[breakpoint];
  const rootRef = useRef<HTMLDivElement>(null);

  // Índices (na ordem dos filhos) dos invólucros que ficaram sem nada dentro — não ocupam vaga
  const [emptyKeys, setEmptyKeys] = useState('');
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const found = Array.from(root.querySelectorAll<HTMLElement>(':scope > .card-col > [data-card], :scope > [data-card]'))
      .filter((wrapper) => !wrapper.hasChildNodes())
      .map((wrapper) => wrapper.dataset.card)
      .join(',');
    if (found !== emptyKeys) setEmptyKeys(found);
  });
  const emptySet = new Set(emptyKeys ? emptyKeys.split(',') : []);

  const items = React.Children.toArray(children).filter(React.isValidElement) as React.ReactElement<any>[];
  const out: React.ReactNode[] = [];
  let cols: React.ReactNode[][] = [[], []];
  let segmentStart = -1; // `order` do primeiro card do trecho atual (posiciona as colunas na grade)
  let slot = 0; // próxima vaga: par = coluna 1, ímpar = coluna 2

  const flush = () => {
    if (segmentStart < 0) return;
    out.push(
      <div key={`c1-${segmentStart}`} className={`card-col ${bp.col}`} style={{ order: segmentStart }}>{cols[0]}</div>,
      <div key={`c2-${segmentStart}`} className={`card-col ${bp.col}`} style={{ order: segmentStart }}>{cols[1]}</div>,
    );
    cols = [[], []];
    segmentStart = -1;
    slot = 0;
  };

  items.forEach((el, order) => {
    const id = String(order);
    const isEmpty = emptySet.has(id);
    const size: FieldCardSize = el.type === CardColumnsItem ? el.props.size ?? 'sm' : 'sm';
    if (size === 'lg' && !isEmpty) {
      flush();
      out.push(
        <div key={el.key ?? order} data-card={id} className={`card-col-full min-w-0 empty:hidden ${bp.full}`} style={{ order }}>
          {el}
        </div>,
      );
      return;
    }
    if (segmentStart < 0) segmentStart = order;
    const col = isEmpty ? slot % 2 : slot++ % 2; // vazio fica onde está, sem consumir a vaga
    cols[col].push(
      <div key={el.key ?? order} data-card={id} className="min-w-0 empty:hidden" style={{ order }}>
        {el}
      </div>,
    );
  });
  flush();

  return (
    <div ref={rootRef} className={`card-cols flex flex-col gap-4 ${bp.grid} ${className}`.trim()}>
      {out}
    </div>
  );
};
