import { useState } from 'react';
import { Unplug } from 'lucide-react';
import { blingDesconectar, blingStatus } from '../lib/api';
import { dataHora } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { ConectarBling } from './ConectarBling';

/** A situação da conexão com o Bling, com o botão de conectar (ou desconectar). Fica no alto da lista de planos. */
export function BlingConexao({ aoMudar }: { aoMudar?: () => void }) {
  const { data: st, error, recarregar } = useAsync((s) => blingStatus(s), 'bling-status');
  const [saindo, setSaindo] = useState(false);

  const mudou = () => {
    recarregar();
    aoMudar?.();
  };
  if (error || !st) return null;
  if (st.lookup === 'sim') {
    return <p className="text-sm text-paper-500">Bling simulado: só valem SKUs que começam com SIM-.</p>;
  }
  if (!st.configured) {
    return <p className="text-sm text-warn">O servidor não tem o aplicativo do Bling configurado.</p>;
  }

  async function desconectar() {
    if (!window.confirm('Desconectar o Bling? A conferência de SKU para de funcionar até conectar de novo.')) return;
    setSaindo(true);
    try {
      await blingDesconectar();
      mudou();
    } finally {
      setSaindo(false);
    }
  }

  if (!st.connected) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-warn">Bling não conectado: os SKUs não podem ser conferidos.</span>
        <ConectarBling aoConectar={mudou} />
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-sm text-paper-300">
        <span className="text-ok">Bling conectado</span>
        {st.connected_by ? ` por ${st.connected_by}` : ''}. Se ficar 30 dias sem uso, é preciso conectar de novo.
        {st.refresh_expires_at ? ` Vale até ${dataHora(st.refresh_expires_at)}.` : ''}
      </span>
      <button type="button" onClick={desconectar} disabled={saindo} className="botao-discreto">
        <Unplug aria-hidden className="h-4 w-4" /> Desconectar
      </button>
    </div>
  );
}
