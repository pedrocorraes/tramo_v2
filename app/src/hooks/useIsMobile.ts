import { useEffect, useState } from 'react';

// Item 280 (C-0) — o detector de celular ÚNICO do sistema. "Celular" = abaixo de md (768 px), a mesma régua das classes
// `md:` do Tailwind, para a tela e o CSS concordarem. Usar este hook em todo lugar que precisar decidir por largura;
// nunca ler innerWidth à mão. Segue a janela em tempo real (girar o aparelho, redimensionar).
export const MOBILE_MAX_WIDTH = 767;
const MOBILE_QUERY = `(max-width: ${MOBILE_MAX_WIDTH}px)`;
// Telefone estreito (abaixo de sm): as janelas ocupam a tela toda (C-JANELAS)
const PHONE_QUERY = '(max-width: 639px)';

export const useMediaQuery = (query: string): boolean => {
  const [matches, setMatches] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : false
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(query);
    const onChange = (e: MediaQueryListEvent) => setMatches(e.matches);
    setMatches(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
};

/** true abaixo de 768 px (a barra inferior no lugar da lateral; Calendário em Dia/Agenda; cabeçalho do projeto estreito) */
export const useIsMobile = (): boolean => useMediaQuery(MOBILE_QUERY);

/** true abaixo de 640 px (as janelas ocupam a tela quase toda) */
export const useIsPhone = (): boolean => useMediaQuery(PHONE_QUERY);
