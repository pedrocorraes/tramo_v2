import React, { useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

// Item 274.11: faixa única para "a carga falhou" (A15/A16 da varredura) — no lugar da tela vazia sem aviso.
//   {loadError && <LoadErrorBanner what={loadError} onRetry={loadData} />}
// `what` = o que não carregou, em português ("os projetos", "a equipe"…); vazio = genérico.

interface LoadErrorBannerProps {
  what?: string | null;
  onRetry: () => void | Promise<void>;
  /** Item 298 (R5-19): o verbo — "carregar" (padrão) ou, para a geração dos lançamentos automáticos, "gerar" */
  action?: string;
}

const LoadErrorBanner: React.FC<LoadErrorBannerProps> = ({ what, onRetry, action = 'carregar' }) => {
  const [retrying, setRetrying] = useState(false);
  const retry = async () => {
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
    >
      <span className="flex items-center gap-2">
        <AlertTriangle size={16} className="flex-shrink-0 text-red-500" />
        <span>Não foi possível {action}{what ? ` ${what}` : ''} — tentar de novo</span>
      </span>
      <button
        type="button"
        onClick={retry}
        disabled={retrying}
        className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-60"
      >
        <RefreshCw size={14} className={retrying ? 'animate-spin' : ''} />
        {retrying ? 'Carregando…' : 'Tentar de novo'}
      </button>
    </div>
  );
};

export default LoadErrorBanner;
