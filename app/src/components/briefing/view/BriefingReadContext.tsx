import React, { createContext, useContext } from 'react';
import { EMPTY_JA_POSSUI } from '../../../utils/briefingItems.ts';
import type { ItemLinkState } from '../../../utils/projectItemsView.ts';

/**
 * BriefingReadContext — Item 302 (Parte 3): o que a LEITURA e a IMPRESSÃO do briefing precisam saber além do dado do
 * setor — hoje o mapa `data.jaPossui` (o texto "(já possui)" ao lado do item). `renderBriefingSectionContent` envolve o
 * setor neste provider; os cards gerados do catálogo e as listas de itens personalizados leem pelo hook.
 */
export interface BriefingReadCtx {
  jaPossui: Record<string, boolean>;
  /** Item 302 (Parte 9): o que a chave tem no card "Eletros e mobiliário" — sem a função (impressão), nada é clicável */
  linkFor?: (chave: string) => ItemLinkState;
  /** abre a janela do item (o primeiro, quando a entrada está dividida em partes) */
  onOpenItem?: (itemIds: string[], chave: string) => void;
  /** item que o briefing manda mas ainda não nasceu ("vai ao sair da edição") */
  onPendingItem?: (chave: string) => void;
}

const Ctx = createContext<BriefingReadCtx>({ jaPossui: EMPTY_JA_POSSUI });

export const BriefingReadProvider: React.FC<{ value: Partial<BriefingReadCtx>; children: React.ReactNode }> = ({ value, children }) => (
  <Ctx.Provider
    value={{
      jaPossui: value.jaPossui && typeof value.jaPossui === 'object' ? value.jaPossui : EMPTY_JA_POSSUI,
      linkFor: value.linkFor,
      onOpenItem: value.onOpenItem,
      onPendingItem: value.onPendingItem,
    }}
  >
    {children}
  </Ctx.Provider>
);

/** o estado do item de uma chave, ou nulo quando a leitura não tem clique (impressão) */
export const linkStateFor = (ctx: BriefingReadCtx, chave: string): ItemLinkState => (ctx.linkFor && ctx.onOpenItem ? ctx.linkFor(chave) : null);

export const useBriefingRead = (): BriefingReadCtx => useContext(Ctx);

/** o sufixo da leitura/impressão para um item que o cliente já possui */
export const JA_POSSUI_TEXT = '(já possui)';
