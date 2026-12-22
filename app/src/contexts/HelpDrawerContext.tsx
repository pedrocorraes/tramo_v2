import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import HelpDrawer from '../components/ajuda/HelpDrawer.tsx';

// Central de Ajuda — revisão do Pedro (27/10/2026): o "?" saiu do cabeçalho (cabeçalho mais limpo). A ajuda da tela abre
// por "Ajuda sobre esta tela", no menu da foto (Header) e no "Mais" do celular (MobileNav); os dois chamam
// openScreenHelp(). O provider fica no Layout (telas internas) e desenha a gaveta.

interface HelpDrawerContextType {
  openScreenHelp: () => void;
}

const HelpDrawerContext = createContext<HelpDrawerContextType | null>(null);

export const HelpDrawerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [open, setOpen] = useState(false);
  const openScreenHelp = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);
  const value = useMemo(() => ({ openScreenHelp }), [openScreenHelp]);
  return (
    <HelpDrawerContext.Provider value={value}>
      {children}
      {open && <HelpDrawer onClose={close} />}
    </HelpDrawerContext.Provider>
  );
};

const FALLBACK: HelpDrawerContextType = { openScreenHelp: () => undefined };

/** Abre a gaveta com a ajuda da tela atual. Fora do Layout (sem provider), não faz nada. */
export const useHelpDrawer = (): HelpDrawerContextType => useContext(HelpDrawerContext) ?? FALLBACK;
