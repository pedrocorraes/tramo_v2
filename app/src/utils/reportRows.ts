// 13/11/2026 (pedido do Pedro) — as linhas das tabelas dos Relatórios do Financeiro, iguais em todas: cada nível com a sua cor
// sólida no claro e no escuro (as classes rel-* do index.css), a aberta e a do mouse um tom acima. A 1ª coluna fixa leva
// "sticky left-0 bg-inherit": herda a cor da linha (acompanha o destaque e não deixa ver o que passa por baixo ao rolar).

export type NivelRelatorio = 'par' | 'impar' | 'item' | 'sub' | 'projeto' | 'despesa' | 'resultado' | 'margem' | 'aviso';

/** A classe da linha: o nível; `clicavel` (abre e fecha — o destaque ao passar o mouse); `aberta` (a linha aberta). */
export const linhaRelatorio = (nivel: NivelRelatorio, opcoes: { clicavel?: boolean; aberta?: boolean } = {}): string =>
  `rel-linha rel-${nivel}${opcoes.clicavel ? ' rel-clicavel cursor-pointer' : ''}${opcoes.aberta ? ' rel-aberta' : ''}`;

/** As linhas de cima, alternadas (a branca e a cinza-clara). */
export const zebraRelatorio = (index: number): NivelRelatorio => (index % 2 === 0 ? 'par' : 'impar');
