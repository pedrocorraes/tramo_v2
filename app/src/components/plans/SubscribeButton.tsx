import React, { useCallback, useState } from 'react';
import { CreditCard } from 'lucide-react';
import { openSubscriptionScreen } from '../../services/subscriptionApi.ts';
import OfficeDocumentModal from './OfficeDocumentModal.tsx';

// "Assinar / Gerenciar": so o Titular usa (a API recusa os demais). Pede o link de uso unico e abre a tela da assinatura.
// Escritorio sem CPF ou CNPJ valido: a API responde OFFICE-DOCUMENT e o documento e pedido aqui mesmo.

interface Props {
  /** o documento foi informado aqui: quem mostra o cadastro do escritorio atualiza o campo */
  onDocumentSaved?: (document: string) => void;
}

const SubscribeButton: React.FC<Props> = ({ onDocumentSaved }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [askDocument, setAskDocument] = useState(false);

  const open = async (document?: string) => {
    setBusy(true);
    setError(null);
    const failure = await openSubscriptionScreen(document);
    const badDocument = failure?.code === 'OFFICE-DOCUMENT';
    // gravado antes de falar com a cobranca: fica valendo mesmo se o link nao saiu
    if (document && !badDocument && !['INTERNAL', 'NETWORK'].includes(failure?.code ?? '')) onDocumentSaved?.(document);
    if (!failure) return; // a pagina esta mudando para a tela da assinatura
    setBusy(false);
    setAskDocument(badDocument);
    // na primeira vez a janela ja explica o que falta
    if (!badDocument || document) setError(failure.message);
  };

  const close = useCallback(() => { setAskDocument(false); setError(null); }, []);

  return (
    <div className="flex flex-col items-start gap-1">
      <button type="button" onClick={() => open()} disabled={busy} className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-60">
        <CreditCard size={14} /> {busy ? 'Abrindo…' : 'Assinar / Gerenciar'}
      </button>
      {error && !askDocument && <p role="alert" className="max-w-sm text-xs text-red-700">{error}</p>}
      {askDocument && <OfficeDocumentModal busy={busy} error={error} onConfirm={open} onClose={close} />}
    </div>
  );
};

export default SubscribeButton;
