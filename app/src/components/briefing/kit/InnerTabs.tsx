import React, { useState } from 'react';

export interface InnerTab {
  key: string;
  label: React.ReactNode;
  content: React.ReactNode;
  /** Sub-grupo com algo preenchido: aba "ligada" como um chip marcado (rodada 2, item 4). */
  filled?: boolean;
}

/**
 * InnerTabs — sub-abas dentro de um card grande (Cozinha, Gourmet, Suíte),
 * para o card expandido não passar de ~2 telas (FA-3.5).
 */
export const InnerTabs: React.FC<{ tabs: InnerTab[]; className?: string }> = ({ tabs, className }) => {
  const [active, setActive] = useState(tabs[0]?.key);
  const current = tabs.find((t) => t.key === active) || tabs[0];
  if (!current) return null;

  return (
    <div className={className}>
      <div className="mb-3 flex flex-wrap gap-1 border-b border-gray-100 pb-2" role="tablist">
        {tabs.map((t) => {
          const isActive = t.key === current.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActive(t.key)}
              data-filled={t.filled ? 'true' : undefined}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                t.filled
                  ? isActive
                    ? 'border-primary-500 bg-primary-100 text-primary-800'
                    : 'border-primary-500 bg-primary-50 text-primary-800 hover:bg-primary-100'
                  : isActive
                    ? 'border-gray-300 bg-gray-100 text-gray-800'
                    : 'border-transparent text-gray-500 hover:bg-gray-50 hover:text-gray-800'
              }`}
            >
              {t.filled && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary-500" aria-hidden />}
              {t.label}
            </button>
          );
        })}
      </div>
      <div className="space-y-4">{current.content}</div>
    </div>
  );
};

export default InnerTabs;
