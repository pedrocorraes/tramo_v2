import React, { useState } from 'react';
import { CreditCard } from 'lucide-react';
import { openSubscriptionScreen } from '../../services/subscriptionApi.ts';

// "Assinar / Gerenciar": so o Titular usa (a API recusa os demais). Pede o link de uso unico e abre a tela da assinatura.

const SubscribeButton: React.FC = () => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = async () => {
    setBusy(true);
    setError(null);
    const message = await openSubscriptionScreen();
    if (message) {
      setError(message);
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <button type="button" onClick={open} disabled={busy} className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-60">
        <CreditCard size={14} /> {busy ? 'Abrindo…' : 'Assinar / Gerenciar'}
      </button>
      {error && <p role="alert" className="max-w-sm text-xs text-red-700">{error}</p>}
    </div>
  );
};

export default SubscribeButton;
