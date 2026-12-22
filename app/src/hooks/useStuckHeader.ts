import { RefObject, useEffect, useState } from 'react';

// R2 (ajustes do Ralph, 09/11/2026) — um cabeçalho `sticky top-0` dentro da área de rolagem (o <main> do Layout).
// Diz quando ele está GRUDADO no topo (a página rolou e ele ficou), para ganhar a sombra discreta, e reserva a altura
// dele no `scroll-padding-top` da área de rolagem — assim um campo que o navegador rola para a vista (Tab, Shift+Tab,
// foco) para embaixo do cabeçalho, e não escondido atrás dele. Sem rolagem, nada muda; ao desmontar, devolve o que
// estava. A área de rolagem é o ancestral mais próximo com overflow-y auto/scroll; sem nenhum, a própria janela.

const findScrollParent = (el: HTMLElement): HTMLElement | null => {
  let node = el.parentElement;
  while (node) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === 'auto' || overflowY === 'scroll') return node;
    node = node.parentElement;
  }
  return null;
};

export function useStuckHeader(ref: RefObject<HTMLElement>): boolean {
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const scroller = findScrollParent(el);
    const target: EventTarget = scroller ?? window;
    const paddingTarget = scroller ?? document.documentElement;
    const previousPadding = paddingTarget.style.scrollPaddingTop;

    const update = () => {
      const stickyTop = parseFloat(getComputedStyle(el).top) || 0;
      const scrollerTop = scroller ? scroller.getBoundingClientRect().top + scroller.clientTop : 0;
      const scrolled = scroller ? scroller.scrollTop : window.scrollY;
      // grudado = a área já rolou e o topo do cabeçalho está encostado no topo dela (meio pixel de folga)
      setStuck(scrolled > 0 && el.getBoundingClientRect().top <= scrollerTop + stickyTop + 0.5);
    };
    const reserve = () => { paddingTarget.style.scrollPaddingTop = `${el.offsetHeight}px`; };

    update();
    reserve();
    target.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { reserve(); update(); }) : null;
    ro?.observe(el);
    return () => {
      target.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      ro?.disconnect();
      paddingTarget.style.scrollPaddingTop = previousPadding;
    };
  }, [ref]);

  return stuck;
}
