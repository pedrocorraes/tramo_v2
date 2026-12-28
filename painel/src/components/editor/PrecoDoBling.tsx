// O preço cadastrado no Bling para o SKU do ciclo, ao lado do campo de preço do plano.

import { useEffect, useRef, useState } from 'react';
import { checkSku } from '../../lib/api';
import { lerReais, paraCampo, reais } from '../../lib/format';

export interface VindoDoBling {
  /** O SKU já gravado no ciclo; sem ele não há o que consultar. */
  sku?: string;
  plano: string;
  /** No cadastro, o campo vazio já recebe o preço do Bling. */
  preencher?: boolean;
}

export function PrecoDoBling({ sku, plano, preencher, valor, aoUsar }: VindoDoBling & { valor: string; aoUsar: (v: string) => void }) {
  const [preco, setPreco] = useState<{ sku: string; centavos: number } | null>(null);
  const atual = useRef({ valor, aoUsar });
  atual.current = { valor, aoUsar };

  useEffect(() => {
    if (!sku) return;
    const ctl = new AbortController();
    checkSku(sku, plano, ctl.signal)
      .then((r) => {
        if (ctl.signal.aborted || !r.found || !(r.price_cents > 0)) return;
        setPreco({ sku, centavos: r.price_cents });
        if (preencher && atual.current.valor.trim() === '') atual.current.aoUsar(paraCampo(r.price_cents));
      })
      // sem resposta do Bling o preço continua sendo digitado à mão
      .catch(() => undefined);
    return () => ctl.abort();
  }, [sku, plano, preencher]);

  if (!preco || preco.sku !== sku) return null;
  const igual = lerReais(valor) === preco.centavos;
  return (
    <p className="mt-2 text-sm text-paper-300">
      No Bling: <span className="num">{reais(preco.centavos)}</span>
      {igual ? (
        ' (igual)'
      ) : (
        <button type="button" onClick={() => aoUsar(paraCampo(preco.centavos))} className="ml-3 underline underline-offset-4">
          Usar este preço
        </button>
      )}
    </p>
  );
}
