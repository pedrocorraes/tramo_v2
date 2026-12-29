import { useEffect, useState } from 'react';
import { getServidor } from '../lib/api';

/** "20261229-0010" vira "29/12/2026 00:10"; outro formato aparece como veio. */
function legivel(versao: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})$/.exec(versao);
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : versao;
}

/**
 * A versão das telas e a da API. São publicadas em separado: quando algo novo não aparece ou dá erro, estas duas linhas
 * dizem qual delas ficou para trás. As telas trazem a data gravada na montagem; a da API vem do servidor.
 */
export function Versao({ className = '' }: { className?: string }) {
  const [api, setApi] = useState('…');

  useEffect(() => {
    const ctl = new AbortController();
    getServidor(ctl.signal)
      .then(({ versao }) => setApi(versao === null ? 'não informada' : legivel(versao) || 'local'))
      .catch(() => {
        if (!ctl.signal.aborted) setApi('sem resposta');
      });
    return () => ctl.abort();
  }, []);

  return (
    <dl aria-label="Versão do painel" className={`grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs text-paper-500 ${className}`}>
      <dt>Telas</dt>
      <dd className="num">{legivel(__VERSAO_DAS_TELAS__) || 'local'}</dd>
      <dt>API</dt>
      <dd className="num">{api}</dd>
    </dl>
  );
}
