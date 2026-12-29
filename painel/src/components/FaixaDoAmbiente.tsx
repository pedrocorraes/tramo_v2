import { useEffect, useState } from 'react';
import { getAmbienteDoServidor, type AmbienteDoServidor } from '../lib/api';

const FAIXA: Record<AmbienteDoServidor, { nome: string; explica: string; cor: string }> = {
  hml: { nome: 'Homologação', explica: 'ambiente de testes', cor: 'bg-warn' },
  prd: { nome: 'Produção', explica: 'clientes de verdade', cor: 'bg-bad' },
  dev: { nome: 'Desenvolvimento', explica: 'este computador', cor: 'bg-paper-300' },
};

/**
 * A faixa fixa no topo que diz em qual servidor se está: os painéis de homologação e de produção são iguais.
 * Quem responde é o servidor (AMBIENTE do .env), nunca o endereço nem o build. A altura vai para --faixa, que as telas
 * de altura cheia e os blocos presos no topo descontam.
 */
export function FaixaDoAmbiente() {
  const [ambiente, setAmbiente] = useState<AmbienteDoServidor | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    let espera: number | undefined;
    const perguntar = () => {
      getAmbienteDoServidor(ctl.signal)
        .then(setAmbiente)
        .catch(() => {
          // servidor fora do ar: insiste, para a faixa não ficar faltando depois que ele volta
          if (!ctl.signal.aborted) espera = window.setTimeout(perguntar, 10000);
        });
    };
    perguntar();
    return () => {
      ctl.abort();
      window.clearTimeout(espera);
    };
  }, []);

  useEffect(() => {
    if (!ambiente) return;
    const raiz = document.documentElement;
    raiz.style.setProperty('--faixa', '32px');
    return () => {
      raiz.style.removeProperty('--faixa');
    };
  }, [ambiente]);

  if (!ambiente) return null;
  const f = FAIXA[ambiente];
  return (
    <div role="note" aria-label="Ambiente deste painel" className={`sticky top-0 z-40 flex h-8 items-center justify-center gap-2.5 px-4 text-ink-950 ${f.cor}`}>
      <strong className="font-label text-[16px] font-semibold uppercase leading-none tracking-[0.14em]">{f.nome}</strong>
      <span className="text-[13px] leading-none">{f.explica}</span>
    </div>
  );
}
