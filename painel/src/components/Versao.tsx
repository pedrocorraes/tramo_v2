import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getServidor } from '../lib/api';
import { VERSOES } from '../lib/versoes';

/** "20261229-0010" vira "29/12/2026 00:10"; outro formato aparece como veio. */
function legivel(versao: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})$/.exec(versao);
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : versao;
}

/**
 * O número da versão (ano.mês.dia.sequencial, de lib/versoes) e quando as telas e a API foram montadas. São publicadas em separado: quando algo novo não aparece ou dá erro, estas duas linhas
 * dizem qual delas ficou para trás. As telas trazem a data gravada na montagem; a da API vem do servidor.
 */
export function Versao({ novidade, className = '' }: { novidade?: boolean; className?: string }) {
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
    <div className={`text-xs text-paper-500 ${className}`}>
      <p className="mb-1 flex items-center justify-between gap-2">
        <span className="num text-paper-300">
          <span className="sr-only">Versão </span>
          {VERSOES[0].id}
        </span>
        {/* na tela de entrada não há `novidade`: a lista só abre para quem entrou */}
        {novidade !== undefined && (
          <Link to="/versoes" className="inline-flex items-center gap-1.5 text-tramo-300 underline-offset-4 hover:underline">
            {novidade && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-tramo-400" />}
            O que mudou
            {novidade && <span className="sr-only"> (versão nova)</span>}
          </Link>
        )}
      </p>
      <dl aria-label="Quando as telas e a API foram montadas" className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        <dt>Telas</dt>
        <dd className="num">{legivel(__VERSAO_DAS_TELAS__) || 'local'}</dd>
        <dt>API</dt>
        <dd className="num">{api}</dd>
      </dl>
    </div>
  );
}
