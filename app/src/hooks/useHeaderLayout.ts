import { RefObject, useLayoutEffect, useRef, useState } from 'react';

// Item 297 — o arranjo do topo da página do projeto sai só das larguras (das linhas, dos botões, das abas e da largura
// mínima do nome e do cliente), nunca do tamanho do nome: na mesma tela, todos os projetos ficam iguais. Os grupos não
// encolhem (texto sem quebra), então a largura deles não depende do arranjo e a conta não oscila. Mede de novo quando a
// janela ou um dos grupos muda de largura (papel, modo de edição, cadeado do plano, estado do projeto).
// O topo em duas linhas (pedido do Pedro, 12/11/2026, à noite — o cabeçalho invertido):
//   linha 1 → o nome (com pelo menos `titleRem`) e, à direita, as ações (+ Convidado, + Equipe, Acompanhamento, Financeiro, Editar)
//   linha 2 → "Cliente: …" e o selo do tipo (com pelo menos `clientRem`) e, à direita, as abas
// Sem espaço, as ações ficam só com o ícone, aos poucos (a dica ao passar o mouse diz o nome):
//   acoes 0 → todas com o nome;  1 → "+ Convidado" e "+ Equipe" só com o ícone;  2 → também as outras
// e as abas, só com o ícone quando não cabem ao lado do cliente (abasCompactas). Se nem assim couber, a linha quebra (as
// ações descem para baixo do nome; as abas, para baixo do cliente). Abaixo de sm o celular já mostra só ícones.
export type HeaderAcoes = 0 | 1 | 2;
export interface HeaderLayout {
  acoes: HeaderAcoes;
  abasCompactas: boolean;
}

interface HeaderLayoutOptions {
  /** largura mínima do nome ao lado das ações */
  titleRem?: number;
  /** largura mínima do cliente e do selo ao lado das abas */
  clientRem?: number;
  /** o espaço entre o nome e as ações, e entre o cliente e as abas (gap-x-4) */
  gapPx?: number;
}

/** O que os nomes de um grupo ocupam (o nome e o espaço até o ícone, gap-2); 0 quando estão escondidos. */
const labelsWidth = (root: HTMLElement | null, selector: string): number =>
  Array.from(root?.querySelectorAll<HTMLElement>(selector) ?? [])
    .reduce((soma, el) => soma + (el.offsetWidth > 0 ? el.offsetWidth + 8 : 0), 0);

// os grupos de nomes que se escondem: + Convidado e + Equipe; as outras ações; as abas
const GRUPOS = ['[data-header-label="1"]', '[data-header-label="2"]', '[data-tab-label]'] as const;

export function useHeaderLayout(
  linesRef: RefObject<HTMLElement>,
  actionsRef: RefObject<HTMLElement>,
  tabsRef: RefObject<HTMLElement>,
  { titleRem = 16, clientRem = 14, gapPx = 16 }: HeaderLayoutOptions = {},
): HeaderLayout {
  const [layout, setLayout] = useState<HeaderLayout>({ acoes: 0, abasCompactas: false });
  // a largura de cada grupo de nomes, medida com eles à mostra — para saber, já compacto, se com eles voltaria a caber
  const cheios = useRef<number[]>([0, 0, 0]);

  useLayoutEffect(() => {
    const linhas = linesRef.current;
    if (!linhas) return;
    const measure = () => {
      const width = linhas.clientWidth;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const visiveis = GRUPOS.map((sel, i) => labelsWidth(i < 2 ? actionsRef.current : tabsRef.current, sel));
      visiveis.forEach((v, i) => { if (v > 0) cheios.current[i] = v; });
      const escondido = (i: number) => (visiveis[i] > 0 ? 0 : cheios.current[i]);
      const actionsFull = (actionsRef.current?.offsetWidth ?? 0) + escondido(0) + escondido(1);
      const tabsFull = (tabsRef.current?.offsetWidth ?? 0) + escondido(2);
      const acoesEm = (nivel: HeaderAcoes) => actionsFull - (nivel >= 1 ? cheios.current[0] : 0) - (nivel >= 2 ? cheios.current[1] : 0);
      const cabe = (acoes: number) => width >= titleRem * rem + (acoes > 0 ? gapPx + acoes : 0);
      const acoes = ([0, 1, 2] as HeaderAcoes[]).find((n) => cabe(acoesEm(n))) ?? 2;
      const abasCompactas = width < clientRem * rem + gapPx + tabsFull;
      setLayout((prev) => (prev.acoes === acoes && prev.abasCompactas === abasCompactas ? prev : { acoes, abasCompactas }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(linhas);
    if (actionsRef.current) ro.observe(actionsRef.current);
    if (tabsRef.current) ro.observe(tabsRef.current);
    return () => ro.disconnect();
  }, [linesRef, actionsRef, tabsRef, titleRem, clientRem, gapPx]);

  return layout;
}
