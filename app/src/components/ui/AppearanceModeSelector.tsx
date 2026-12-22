import React from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext.tsx';
import { AppearanceMode, APPEARANCE_LABELS } from '../../utils/appearance.ts';

const OPTIONS: { mode: AppearanceMode; icon: React.ReactNode; hint: string; short: string }[] = [
  { mode: 'light', icon: <Sun size={16} />, hint: 'O padrão', short: 'Claro' },
  { mode: 'dark', icon: <Moon size={16} />, hint: 'Fundo escuro', short: 'Escuro' },
  { mode: 'system', icon: <Monitor size={16} />, hint: 'Segue o aparelho', short: 'Sistema' },
];

// Item 280 (Fase 4) — Claro (padrão) / Escuro / Igual ao sistema. É uma preferência da pessoa (vale em todos os
// aparelhos dela), não do escritório; a cor do escritório e as cores das prioridades continuam as mesmas.
// variant="menu" (20/10/2026): a versão compacta do menu do perfil — uma linha com os três botões, a atual marcada.
const AppearanceModeSelector: React.FC<{ className?: string; variant?: 'cards' | 'menu' }> = ({ className = '', variant = 'cards' }) => {
  const { appearanceMode, setAppearanceMode } = useTheme();
  if (variant === 'menu') {
    return (
      <div role="radiogroup" aria-label="Modo de cor" className={`grid grid-cols-3 gap-1 rounded-lg bg-gray-100 p-1 ${className}`}>
        {OPTIONS.map((o) => {
          const active = appearanceMode === o.mode;
          return (
            <button
              key={o.mode}
              type="button"
              role="radio"
              aria-checked={active}
              title={`${APPEARANCE_LABELS[o.mode]} · ${o.hint}`}
              onClick={() => setAppearanceMode(o.mode)}
              className={`flex flex-col items-center gap-0.5 rounded-md px-1 py-1.5 text-[11px] font-medium transition-colors ${active ? 'bg-white text-primary-700 shadow-sm ring-1 ring-primary-200' : 'text-gray-600 hover:bg-white/60 hover:text-gray-900'}`}
            >
              {o.icon}
              <span>{o.short}</span>
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <div className={className}>
      <div role="radiogroup" aria-label="Modo de cor" className="inline-flex flex-wrap gap-2">
        {OPTIONS.map((o) => {
          const active = appearanceMode === o.mode;
          return (
            <button
              key={o.mode}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setAppearanceMode(o.mode)}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium transition-colors ${active ? 'border-primary-500 bg-primary-50 text-primary-700 ring-1 ring-primary-200' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}
            >
              {o.icon}
              <span>{APPEARANCE_LABELS[o.mode]}</span>
              <span className="text-xs font-normal text-gray-400 hidden sm:inline">· {o.hint}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default AppearanceModeSelector;
