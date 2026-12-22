import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// Item 295 (ajuste 3) — menu suspenso que abre POR CIMA de tudo. Um menu `absolute` dentro de uma caixa com rolagem
// (`overflow-x-auto`, como a grade da fase na Lista do projeto e as tabelas do Financeiro) é cortado por ela: no CSS,
// rolagem num eixo obriga o outro eixo a cortar também. Aqui o menu vai para o fim do <body> (portal), com posição fixa
// calculada pelo elemento que o abriu (`anchor`): abaixo dele, ou acima se embaixo não couber, e sempre dentro da tela.
// Acompanha a rolagem e o tamanho da janela; some (sem fechar) enquanto o elemento que o abriu estiver fora da tela.
// Os cliques dentro dele continuam passando pelos componentes de origem (o React propaga pelo portal).
// Item 296: o menu nasce no lugar certo — é medido invisível e fora da tela, e só aparece já posicionado; a camada não tem
// transição (uma classe `duration-*` sozinha anima "all", e o menu "voava" do canto da tela até o lugar dele).

export type FloatingAlign = 'start' | 'center' | 'end' | 'stretch';

interface FloatingLayerProps {
  /** o elemento que abriu o menu (botão ou campo) */
  anchor: HTMLElement | null;
  /** alinhamento na horizontal: pela esquerda, pelo centro, pela direita, ou com a largura do elemento (`stretch`) */
  align?: FloatingAlign;
  /** distância do elemento, em px */
  gap?: number;
  className?: string;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
  onMouseDown?: React.MouseEventHandler<HTMLDivElement>;
  /** R8 (ajustes do Ralph, 09/11/2026): onde o menu é montado — padrão o <body>. Uma janela que vive dentro de uma
   *  camada com z-index alto (a da tarefa aberta no desempenho, z-[9999]) passa o próprio elemento: o menu fica na mesma
   *  camada e nunca atrás dela. O elemento precisa cobrir a tela (fixed inset-0) para a posição fixa bater com a tela. */
  container?: HTMLElement | null;
  /** Correção de 10/11/2026 (teste do Pedro): o espaço é medido até o limite VISÍVEL deste elemento (a área que rola de
   *  uma janela), e não até a borda da tela — o menu nunca cobre o rodapé nem o cabeçalho da janela; se não couber embaixo,
   *  abre para cima; e some enquanto o elemento que o abriu estiver rolado para fora dessa área. Sem `bounds`, a tela.
   *  C1 (10/11/2026): o `bounds` pode estar dentro de outra área que rola (a área das abas da janela da tarefa) — conta só a
   *  parte visível dele; e o elemento que abriu some também quando uma lista que rola, entre ele e o `bounds`, o recorta. */
  bounds?: HTMLElement | null;
  /** 13/11/2026 (as listas das tabelas do Financeiro): com `align="stretch"`, a lista começa na largura do elemento mas nunca
   *  fica mais estreita que isto (px) e cresce até o texto caber, até `maxWidth` (padrão 440) — sempre dentro da tela. O
   *  texto que ainda não couber quebra a linha. Sem esta opção, a largura é a do elemento, como antes. */
  minWidth?: number;
  maxWidth?: number;
  children: React.ReactNode;
}

const MARGIN = 8;

type Box = { top: number; bottom: number; left: number; right: number };
const intersect = (a: Box, r: DOMRect): Box => ({
  top: Math.max(a.top, r.top), bottom: Math.min(a.bottom, r.bottom), left: Math.max(a.left, r.left), right: Math.min(a.right, r.right),
});
// C1 (10/11/2026): corta a caixa pelos ancestrais que recortam o conteúdo (overflow diferente de visible), de `from` até
// `upTo` (inclusive) — a parte VISÍVEL de uma lista que rola dentro de outra área que rola. Só é usado quando há `bounds`:
// sem `bounds`, o menu continua medindo pela tela, como antes (Item 295).
const clipByAncestors = (box: Box, from: HTMLElement | null, upTo: HTMLElement | null): Box => {
  let el = from;
  while (el && el !== document.body && el !== document.documentElement) {
    const cs = getComputedStyle(el);
    if (cs.overflowY !== 'visible' || cs.overflowX !== 'visible') box = intersect(box, el.getBoundingClientRect());
    // um elemento com posição fixa (o fundo de uma janela) não é recortado pelos ancestrais dele (a área da página que rola,
    // ao lado do menu lateral) — a subida para aqui
    if (el === upTo || cs.position === 'fixed') break;
    el = el.parentElement;
  }
  return box;
};

const FloatingLayer: React.FC<FloatingLayerProps> = ({ anchor, align = 'start', gap = 4, className = '', onClick, onMouseDown, container, bounds, minWidth, maxWidth, children }) => {
  const layerRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width?: number; minW?: number; maxW?: number; hidden: boolean } | null>(null);

  const place = useCallback(() => {
    const el = layerRef.current;
    if (!anchor || !el || !anchor.isConnected) return;
    const a = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // a caixa onde o menu pode ficar: a tela, cortada pelo limite visível de `bounds` (quando há)
    const b = bounds?.isConnected ? bounds : null;
    let box: Box = { top: 0, bottom: vh, left: 0, right: vw };
    if (b) {
      box = intersect(box, b.getBoundingClientRect());
      // C1: `bounds` dentro de outra área que rola (a área das abas da janela da tarefa, dentro do corpo que rola) — só a
      // parte visível dele vale; para o `bounds` que é a própria área que rola da janela nada muda (os ancestrais a contêm)
      box = clipByAncestors(box, b.parentElement, null);
    }
    // a lista larga (minWidth): a largura vem do conteúdo, entre a do elemento (ou o mínimo) e o teto, dentro da tela
    const larga = align === 'stretch' && !!minWidth;
    const maxW = larga ? Math.min(maxWidth ?? 440, vw - 2 * MARGIN) : undefined;
    const minW = larga ? Math.min(Math.max(a.width, minWidth!), maxW!) : undefined;
    const width = align === 'stretch' && !larga ? a.width : undefined;
    const w = width ?? el.offsetWidth;
    const h = el.offsetHeight;
    // abaixo; se não couber e couber mais em cima, acima
    let top = a.bottom + gap;
    if (top + h > box.bottom - MARGIN && a.top - gap - h >= box.top + MARGIN) top = a.top - gap - h;
    top = Math.max(box.top + MARGIN, Math.min(top, box.bottom - MARGIN - h));
    let left = align === 'end' ? a.right - w : align === 'center' ? a.left + a.width / 2 - w / 2 : a.left;
    left = Math.max(box.left + MARGIN, Math.min(left, box.right - MARGIN - w));
    // o elemento que abriu saiu da caixa (rolou para fora): o menu some até ele voltar. C1: com `bounds`, a caixa que conta
    // aqui é cortada também pelas listas que rolam ENTRE o elemento e o `bounds` (o item do checklist que rolou para fora da
    // lista some, mesmo com a área das abas inteira à vista)
    const clip = b ? clipByAncestors(box, anchor.parentElement, b) : box;
    const hidden = a.bottom < clip.top || a.top > clip.bottom || a.right < clip.left || a.left > clip.right;
    setPos((prev) => (prev && prev.top === top && prev.left === left && prev.width === width && prev.minW === minW && prev.maxW === maxW && prev.hidden === hidden ? prev : { top, left, width, minW, maxW, hidden }));
  }, [anchor, align, gap, bounds, minWidth, maxWidth]);

  useLayoutEffect(() => {
    place();
    const onMove = () => place();
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    // o conteúdo do menu pode mudar de tamanho (a busca filtra a lista)
    const ro = typeof ResizeObserver !== 'undefined' && layerRef.current ? new ResizeObserver(onMove) : null;
    if (ro && layerRef.current) ro.observe(layerRef.current);
    return () => {
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
      ro?.disconnect();
    };
  }, [place]);

  if (!anchor || typeof document === 'undefined') return null;
  return createPortal(
    <div
      ref={layerRef}
      // a classe `fixed` além do style: as regras das janelas no telefone (index.css, Item 280) só deixam de lado os filhos
      // diretos do fundo que são .fixed ou .absolute — sem ela, o menu montado no fundo da janela viraria tela inteira
      className={`fixed ${className}`}
      onClick={onClick}
      onMouseDown={onMouseDown}
      style={{
        position: 'fixed',
        // antes da primeira medida fica fora da tela e invisível; depois, direto no lugar (sem animar a posição)
        top: pos?.top ?? -10000,
        left: pos?.left ?? -10000,
        width: pos?.width,
        minWidth: pos?.minW,
        maxWidth: pos?.maxW,
        zIndex: 200,
        visibility: pos && !pos.hidden ? 'visible' : 'hidden',
        transition: 'none',
      }}
    >
      {children}
    </div>,
    container ?? document.body,
  );
};

export default FloatingLayer;
