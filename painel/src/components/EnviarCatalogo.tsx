import { useState } from 'react';
import { Send } from 'lucide-react';
import { ApiError, syncCatalog, type SyncResult } from '../lib/api';

const RESULTADO: Record<SyncResult['status'], { texto: string; tom: string }> = {
  delivered: { texto: 'Entregue: o Tramo já tem o catálogo de agora.', tom: 'text-ok' },
  pending: { texto: 'Na fila: o Tramo ainda não confirmou o recebimento. O envio se repete sozinho.', tom: 'text-warn' },
  failed: { texto: 'O Tramo recusou o envio. Se repetir, mande o código do pedido a quem cuida do servidor.', tom: 'text-bad' },
};

/**
 * Reenvia ao Tramo o catálogo de planos de agora. Publicar um plano já coloca o envio na fila; este botão serve para
 * entregar na hora ou repetir um envio que não chegou (a API chama de "sync").
 */
export function EnviarCatalogo() {
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<{ texto: string; tom: string } | null>(null);

  async function enviar() {
    setEnviando(true);
    setResultado(null);
    try {
      const r = await syncCatalog();
      setResultado(RESULTADO[r.status] ?? { texto: `Situação do envio: ${r.status}.`, tom: 'text-paper-300' });
    } catch (e) {
      const base = e instanceof Error ? e.message : 'Não consegui enviar.';
      setResultado({ texto: e instanceof ApiError && e.requestId ? `${base} (código ${e.requestId})` : base, tom: 'text-bad' });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <button type="button" onClick={enviar} disabled={enviando} className="botao-discreto">
        <Send aria-hidden className="h-4 w-4" />
        {enviando ? 'Enviando…' : 'Reenviar catálogo ao Tramo'}
      </button>
      <p role="status" className={`max-w-xs text-sm sm:text-right ${resultado?.tom ?? ''}`}>
        {resultado?.texto}
      </p>
    </div>
  );
}
