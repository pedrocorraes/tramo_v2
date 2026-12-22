import React from 'react';
import { History } from 'lucide-react';
import { format, isToday } from 'date-fns';

// Item 284.2 — aviso de rascunho recuperado (ata, descrição e comentário de tarefa, nota do diário de obra, cadastro de
// cliente): "Recuperamos o texto que você estava escrevendo às 14:32." com Usar e Descartar. Componente "burro".

interface DraftRecoveredBannerProps {
  savedAt: number;
  /** o que foi recuperado, ex.: "o texto que você estava escrevendo" */
  what?: string;
  onUse: () => void;
  onDiscard: () => void;
  className?: string;
}

const DraftRecoveredBanner: React.FC<DraftRecoveredBannerProps> = ({
  savedAt, what = 'o texto que você estava escrevendo', onUse, onDiscard, className = '',
}) => {
  const when = new Date(savedAt);
  const quando = isToday(when) ? `às ${format(when, 'HH:mm')}` : `em ${format(when, 'dd/MM')} às ${format(when, 'HH:mm')}`;
  return (
    <div role="status" className={`flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 ${className}`}>
      <p className="flex items-start gap-2 text-sm text-amber-900">
        <History size={16} className="mt-0.5 shrink-0 text-amber-700" />
        {/* Item 300 (R4-8): concordância — "a nota … salva", "o comentário … salvo" */}
        <span>Recuperamos {what} {quando}, que não tinha sido {/^as?\s/i.test(what) ? 'salva' : 'salvo'}.</span>
      </p>
      <div className="flex shrink-0 gap-2 self-end sm:self-auto">
        <button type="button" onClick={onDiscard} className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100">
          Descartar
        </button>
        <button type="button" onClick={onUse} className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700">
          Usar
        </button>
      </div>
    </div>
  );
};

export default DraftRecoveredBanner;
