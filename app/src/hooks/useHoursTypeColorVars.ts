import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { useTheme } from '../contexts/ThemeContext.tsx';
import { hoursTypeColorVars } from '../utils/hoursTypeColors.ts';

// Item 287 (ajuste A): as variáveis das cores dos tipos de hora (claro e escuro), calculadas da cor do escritório que
// vale agora (sem white_label no plano, a do Tramo). Vão no `style` do elemento de cima; as classes .ht-* leem delas.
export const useHoursTypeColorVars = (): CSSProperties => {
  const { primaryColor } = useTheme();
  return useMemo(() => hoursTypeColorVars(primaryColor) as CSSProperties, [primaryColor]);
};
