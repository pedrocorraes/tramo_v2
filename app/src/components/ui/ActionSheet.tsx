import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

// Item 283.4 — gaveta de ações que sobe de baixo (celular), no mesmo desenho da gaveta do dia do Calendário
// (DayTasksSheet): fundo escuro, título, lista de ações com ícone; tocar fora, no ✕ ou Esc fecha. Componente "burro".

export interface ActionSheetItem {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  disabled?: boolean;
  danger?: boolean;
}

interface ActionSheetProps {
  title: string;
  subtitle?: string;
  items: ActionSheetItem[];
  onClose: () => void;
}

const ActionSheet: React.FC<ActionSheetProps> = ({ title, subtitle, items, onClose }) => {
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="fixed inset-x-0 bottom-0 z-50 flex max-h-[75dvh] flex-col rounded-t-2xl bg-white shadow-2xl pb-[env(safe-area-inset-bottom)]"
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-gray-900">{title}</div>
            {subtitle && <div className="truncate text-xs text-gray-500">{subtitle}</div>}
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto py-1">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                disabled={item.disabled}
                onClick={() => { onClose(); item.onSelect(); }}
                className={`flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${item.danger ? 'text-red-600 hover:bg-red-50' : 'text-gray-800 hover:bg-gray-50'}`}
              >
                <Icon size={18} className="shrink-0" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
};

export default ActionSheet;
