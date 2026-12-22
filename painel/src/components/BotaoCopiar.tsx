import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

/** Copia pelo jeito antigo (selecionar e copiar), para quando o navegador nega a área de transferência (página sem https, permissão). */
function copiarPeloJeitoAntigo(texto: string): boolean {
  const area = document.createElement('textarea');
  area.value = texto;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}

/** Copia um texto para a área de transferência e mostra "Copiado" (ou "Não copiou") por um instante. */
export function BotaoCopiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [estado, setEstado] = useState<'parado' | 'copiado' | 'falhou'>('parado');
  const mostrar = (e: 'copiado' | 'falhou') => {
    setEstado(e);
    window.setTimeout(() => setEstado('parado'), 1500);
  };
  return (
    <button
      type="button"
      onClick={() => {
        const pelaApi = navigator.clipboard ? navigator.clipboard.writeText(texto) : Promise.reject(new Error('sem área de transferência'));
        pelaApi.then(
          () => mostrar('copiado'),
          () => mostrar(copiarPeloJeitoAntigo(texto) ? 'copiado' : 'falhou'),
        );
      }}
      aria-label={`Copiar ${rotulo}`}
      className="inline-flex items-center gap-1.5 text-sm text-paper-500 hover:text-paper-50"
    >
      {estado === 'copiado' ? <Check aria-hidden className="h-3.5 w-3.5 text-ok" /> : <Copy aria-hidden className="h-3.5 w-3.5" />}{' '}
      {estado === 'copiado' ? 'Copiado' : estado === 'falhou' ? 'Não copiou: selecione e copie' : 'Copiar'}
    </button>
  );
}
