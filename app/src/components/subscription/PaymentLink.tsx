import React, { useState } from 'react';

// O endereco de pagamento como link de verdade: da para copiar, mandar a quem paga e, pelo menu do botao direito, abrir
// em janela anonima. Nenhum site consegue abrir uma janela anonima sozinho.

interface Props {
  /** null: ainda nao ha link (venceu ou a credencial mudou) */
  url: string | null;
  /** Mercado Pago em modo de teste */
  test: boolean;
  busy: boolean;
  /** o link desta cobranca tambem vai por e-mail (a primeira) */
  emailed: boolean;
  onGenerate: () => void;
}

const PaymentLink: React.FC<Props> = ({ url, test, busy, emailed, onGenerate }) => {
  const [copied, setCopied] = useState<'ok' | 'failed' | null>(null);

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied('ok');
    } catch {
      setCopied('failed');
    }
  };

  return (
    <div className="w-full space-y-1.5 border-t border-amber-200 pt-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-xs font-semibold text-amber-900">Link de pagamento</span>
        {url ? (
          <>
            <a href={url} target="_blank" rel="noopener noreferrer" title={url} className="min-w-0 flex-1 basis-56 truncate text-sm text-primary-700 underline underline-offset-2">
              {url}
            </a>
            <button type="button" onClick={copy} className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100">
              Copiar link
            </button>
          </>
        ) : (
          <button type="button" disabled={busy} onClick={onGenerate} className="text-sm font-medium text-primary-700 underline underline-offset-2 disabled:opacity-50">
            Gerar o link
          </button>
        )}
      </div>
      {emailed && url && <p className="text-xs text-amber-900">O link também chega ao e-mail do responsável pela assinatura em alguns minutos.</p>}
      {copied && (
        <p role="status" className="text-xs text-amber-900">
          {copied === 'ok' ? 'Link copiado.' : 'Não foi possível copiar. Clique no link com o botão direito e escolha copiar o endereço.'}
        </p>
      )}
      {test && url && (
        <p className="text-xs text-amber-900">
          <strong>Ambiente de teste:</strong> para pagar com o comprador de teste, clique no link com o botão direito e escolha abrir em janela anônima.
          Depois de pagar, volte aqui e clique em <strong>Atualizar a situação</strong>.
        </p>
      )}
    </div>
  );
};

export default PaymentLink;
