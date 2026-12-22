// Item 272.17: as páginas da impressão são folhas montadas pelo próprio sistema — cada folha tem cabeçalho, corpo e
// rodapé com "Página X de Y". O corpo é um contêiner de colunas (CSS multi-column) com a altura e a largura exatas do
// corpo da folha: o navegador quebra o conteúdo em colunas do tamanho da página, respeitando as mesmas regras de
// quebra da impressão (card que não se divide, título junto do conteúdo…). Cada coluna é uma página: a folha 1 mostra
// a coluna 1 e as demais folhas mostram cópias do mesmo conteúdo deslocadas até a coluna delas. Não depende das
// caixas de margem do @page nem da versão do navegador.

/** Quantas páginas (colunas) o conteúdo ocupou. */
export const measurePageCount = (flow: HTMLElement): number => {
  const width = flow.getBoundingClientRect().width;
  const gap = parseFloat(getComputedStyle(flow).columnGap) || 0;
  if (!width) return 1;
  const count = Math.round((flow.scrollWidth + gap) / (width + gap));
  return Math.min(Math.max(count, 1), 80);
};

/** Preenche as folhas 2…N com cópias do conteúdo, cada uma deslocada até a sua coluna. */
export const fillPageClones = (source: HTMLElement, hosts: Array<HTMLElement | null>, firstIndex = 1): void => {
  const width = source.getBoundingClientRect().width;
  const gap = parseFloat(getComputedStyle(source).columnGap) || 0;
  hosts.forEach((host, j) => {
    if (!host) return;
    const index = firstIndex + j;
    const clone = source.cloneNode(true) as HTMLElement;
    clone.style.marginLeft = `${-index * (width + gap)}px`;
    clone.setAttribute('aria-hidden', 'true');
    host.replaceChildren(clone);
  });
};

export const waitForImages = (root: ParentNode): Promise<void> =>
  Promise.all(
    Array.from(root.querySelectorAll('img')).map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.addEventListener('load', () => resolve(), { once: true });
            img.addEventListener('error', () => resolve(), { once: true });
          }),
    ),
  ).then(() => undefined);

export const nextFrames = (count = 2): Promise<void> =>
  new Promise((resolve) => {
    const step = (left: number) => (left <= 0 ? resolve() : requestAnimationFrame(() => step(left - 1)));
    step(count);
  });
