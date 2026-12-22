import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface SectorTab {
  id: string;
  title: string;
  icon: LucideIcon;
  description?: string;
  /** Resumo opcional por setor (ex.: "5/9 cards"); aparece como texto pequeno. */
  badge?: string;
}

export interface SectorTabsProps {
  sections: SectorTab[];
  current: number;
  onChange: (index: number) => void;
  /** Conteúdo à direita da barra (status de autosave, botão salvar…). */
  trailing?: React.ReactNode;
  className?: string;
}

/** Espaço entre a faixa das abas e o conteúdo à direita (gap-2). */
const TRAILING_GAP = 8;

/** Largura natural das abas — não depende da largura da faixa, porque as abas não encolhem. */
const naturalTabsWidth = (nav: HTMLElement): number => {
  const first = nav.firstElementChild as HTMLElement | null;
  const last = nav.lastElementChild as HTMLElement | null;
  return first && last ? last.offsetLeft + last.offsetWidth - first.offsetLeft : 0;
};

/**
 * SectorTabs — abas horizontais compactas dos 7 setores (Q-FA3.3), usadas
 * no preenchimento, no construtor de modelo e na leitura. Abaixo de `md`
 * (768px) vira um stepper: setor atual + Anterior/Próximo.
 *
 * Item 264 (R6): as abas ficam numa faixa própria, com rolagem horizontal e setas quando não cabem
 * (a aba atual sempre é trazida para a vista). O conteúdo à direita (`trailing`) só divide a linha
 * com as abas quando tudo cabe; senão sobe para uma linha acima. Nada fica por cima de uma aba.
 */
export const SectorTabs: React.FC<SectorTabsProps> = ({ sections, current, onChange, trailing, className }) => {
  const currentSection = sections[current];
  const Icon = currentSection?.icon;
  const hasTrailing = !!trailing;

  const rootRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const trailingRef = useRef<HTMLDivElement>(null);
  const [stacked, setStacked] = useState(false);
  const [overflow, setOverflow] = useState({ left: false, right: false });

  const updateOverflow = useCallback(() => {
    const nav = navRef.current;
    if (!nav) return;
    const left = nav.scrollLeft > 1;
    const right = nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 1;
    setOverflow((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  const tabsKey = sections.map((s) => `${s.id}:${s.title}:${s.badge ?? ''}`).join('|');

  useLayoutEffect(() => {
    const root = rootRef.current;
    const nav = navRef.current;
    if (!root || !nav) return;
    const measure = () => {
      const navVisible = nav.offsetParent !== null; // abaixo de md a faixa some (stepper)
      const trailingWidth = trailingRef.current?.offsetWidth ?? 0;
      setStacked(
        navVisible && hasTrailing && trailingWidth > 0 &&
          naturalTabsWidth(nav) + TRAILING_GAP + trailingWidth > root.clientWidth,
      );
      updateOverflow();
    };
    measure();
    // medição no próximo quadro: evita o aviso "ResizeObserver loop" quando a troca de layout redimensiona a faixa
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    observer.observe(root);
    observer.observe(nav);
    Array.from(nav.children).forEach((tab) => observer.observe(tab));
    if (trailingRef.current) observer.observe(trailingRef.current);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [hasTrailing, tabsKey, updateOverflow]);

  // a aba atual sempre visível dentro da faixa
  useEffect(() => {
    const nav = navRef.current;
    const tab = nav?.children[current] as HTMLElement | undefined;
    if (!nav || !tab || nav.scrollWidth <= nav.clientWidth) return;
    const start = tab.offsetLeft;
    const end = start + tab.offsetWidth;
    if (start < nav.scrollLeft) nav.scrollTo({ left: start, behavior: 'smooth' });
    else if (end > nav.scrollLeft + nav.clientWidth) nav.scrollTo({ left: end - nav.clientWidth, behavior: 'smooth' });
  }, [current, stacked]);

  const scrollTabs = (direction: -1 | 1) => {
    const nav = navRef.current;
    if (nav) nav.scrollBy({ left: direction * Math.max(120, nav.clientWidth * 0.6), behavior: 'smooth' });
  };

  return (
    <div ref={rootRef} className={`flex flex-wrap items-center gap-2 ${className || ''}`}>
      {/* Stepper (celular) */}
      <div className="flex min-w-0 flex-1 items-center gap-1 md:hidden">
        <button
          type="button"
          onClick={() => onChange(Math.max(0, current - 1))}
          disabled={current === 0}
          className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30"
          aria-label="Setor anterior"
        >
          <ChevronLeft size={18} />
        </button>
        <div className="flex min-w-0 flex-1 items-center justify-center gap-2 text-sm font-semibold text-gray-800">
          {Icon && <Icon size={16} className="shrink-0 text-primary-500" />}
          <span className="truncate">{currentSection?.title}</span>
          <span className="shrink-0 text-xs font-normal text-gray-400">
            {current + 1}/{sections.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onChange(Math.min(sections.length - 1, current + 1))}
          disabled={current === sections.length - 1}
          className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30"
          aria-label="Próximo setor"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      {/* Abas (tablet e desktop) — faixa própria; setas só quando há aba fora da vista */}
      <div className={`hidden min-w-0 items-center gap-1 md:flex ${stacked ? 'order-2 basis-full' : 'flex-1'}`}>
        {overflow.left && (
          <button
            type="button"
            onClick={() => scrollTabs(-1)}
            className="shrink-0 rounded-md p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
            aria-label="Ver setores anteriores"
          >
            <ChevronLeft size={16} />
          </button>
        )}
        <nav
          ref={navRef}
          onScroll={updateOverflow}
          className="relative flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label="Setores do briefing"
        >
          {sections.map((section, index) => {
            const SectionIcon = section.icon;
            const isActive = index === current;
            return (
              <button
                key={section.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                title={section.description}
                onClick={() => onChange(index)}
                className={`flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  isActive ? 'bg-primary-50 text-primary-700' : 'text-gray-500 hover:bg-gray-100 hover:text-gray-800'
                }`}
              >
                <SectionIcon size={16} className={isActive ? 'text-primary-500' : 'text-gray-400'} />
                <span>{section.title}</span>
                {section.badge && <span className="text-[11px] font-normal text-gray-400">{section.badge}</span>}
              </button>
            );
          })}
        </nav>
        {overflow.right && (
          <button
            type="button"
            onClick={() => scrollTabs(1)}
            className="shrink-0 rounded-md p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
            aria-label="Ver próximos setores"
          >
            <ChevronRight size={16} />
          </button>
        )}
      </div>

      {trailing && (
        <div ref={trailingRef} className={`flex shrink-0 items-center gap-2 ${stacked ? 'order-1 ml-auto' : ''}`}>
          {trailing}
        </div>
      )}
    </div>
  );
};

export default SectorTabs;
