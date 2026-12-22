import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { useIsDark } from './useIsDark.ts';

// Item 295.6 — a cor das linhas neutras dos gráficos ("Dinheiro em Caixa", "Meta"): quase preta no claro e cinza-claro
// no escuro (a preta quase sumia no fundo escuro). O papel é sempre claro: ao imprimir, a linha volta à escura antes de o
// navegador montar a página (flushSync no beforeprint).
export const CHART_INK_LIGHT = '#111827'; // gray-900
export const CHART_INK_DARK = '#E5E7EB';  // gray-200 — 12,9:1 sobre a superfície escura (#1f2937)

export const useChartInk = (): string => {
  const isDark = useIsDark();
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);
  return isDark && !printing ? CHART_INK_DARK : CHART_INK_LIGHT;
};
