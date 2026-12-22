// A conferência de um SKU no Bling enquanto a pessoa digita. O servidor é quem decide (ele consulta de novo ao gravar);
// aqui só se mostra, na hora, se o SKU existe, se é serviço e se alguém já usa.

import { useEffect, useRef, useState } from 'react';
import { ApiError, checkSku, type VinculoBling } from './api';
import { erroDoSku } from './rascunho';

export type EstadoSku =
  | { tipo: 'vazio' }
  | { tipo: 'invalido'; texto: string }
  | { tipo: 'consultando' }
  /** É o SKU que o plano já tem gravado: já foi conferido, não consulta de novo. */
  | { tipo: 'salvo'; nome: string }
  | { tipo: 'ok'; nome: string; lista: string }
  | { tipo: 'nao-existe' }
  | { tipo: 'nao-servico'; nome: string }
  | { tipo: 'inativo'; nome: string }
  /** O Bling ainda não foi conectado (ou a conexão venceu): precisa conectar antes de conferir. */
  | { tipo: 'nao-conectado'; texto: string }
  | { tipo: 'ocupado'; por: string; ciclo: 'monthly' | 'annual' }
  | { tipo: 'indisponivel'; texto: string };

/** Pode gravar? Vazio (tirar o SKU), o que já está salvo e o que o Bling confirmou. */
export const skuPodeGravar = (e: EstadoSku): boolean => e.tipo === 'vazio' || e.tipo === 'salvo' || e.tipo === 'ok';

const ESPERA_MS = 450;

/**
 * @param valor o que está digitado
 * @param plano o código do plano que consulta (o SKU dele mesmo não conta como ocupado); vazio no cadastro novo
 * @param salvo o vínculo que o plano já tem neste ciclo
 */
export function useSku(valor: string, plano: string | undefined, salvo: VinculoBling | null): [EstadoSku, () => void] {
  const sku = valor.trim();
  const [resultado, setResultado] = useState<{ sku: string; estado: EstadoSku } | null>(null);
  const [rodada, setRodada] = useState(0);
  const salvoSku = salvo?.sku;
  const salvoNome = salvo?.name ?? '';
  const ultimaRodada = useRef(rodada);

  const formato = sku === '' ? null : erroDoSku(sku);
  const igualAoSalvo = sku !== '' && salvoSku !== undefined && salvoSku === sku;
  const precisaConsultar = sku !== '' && !formato && !igualAoSalvo;

  useEffect(() => {
    if (!precisaConsultar) return;
    const refazer = ultimaRodada.current !== rodada;
    ultimaRodada.current = rodada;
    const ctl = new AbortController();
    const espera = window.setTimeout(
      () => {
        checkSku(sku, plano, ctl.signal)
          .then((r) => {
            if (ctl.signal.aborted) return;
            let estado: EstadoSku;
            if (!r.found) estado = { tipo: 'nao-existe' };
            else if (r.kind !== 'S') estado = { tipo: 'nao-servico', nome: r.name };
            else if (r.inactive) estado = { tipo: 'inativo', nome: r.name };
            else if (r.taken_by) estado = { tipo: 'ocupado', por: r.taken_by.plan, ciclo: r.taken_by.cycle };
            else estado = { tipo: 'ok', nome: r.name, lista: r.service_list };
            setResultado({ sku, estado });
          })
          .catch((e: unknown) => {
            if (ctl.signal.aborted) return;
            const texto = e instanceof ApiError ? e.message : 'Não consegui consultar o Bling agora.';
            if (e instanceof ApiError && e.code === 'BLING-NOT-CONNECTED') setResultado({ sku, estado: { tipo: 'nao-conectado', texto } });
            else setResultado({ sku, estado: { tipo: 'indisponivel', texto } });
          });
      },
      refazer ? 0 : ESPERA_MS,
    );
    return () => {
      window.clearTimeout(espera);
      ctl.abort();
    };
  }, [sku, plano, precisaConsultar, rodada]);

  let estado: EstadoSku;
  if (sku === '') estado = { tipo: 'vazio' };
  else if (formato) estado = { tipo: 'invalido', texto: formato };
  else if (igualAoSalvo) estado = { tipo: 'salvo', nome: salvoNome };
  else if (resultado && resultado.sku === sku) estado = resultado.estado;
  else estado = { tipo: 'consultando' };

  return [estado, () => {
    setResultado(null);
    setRodada((r) => r + 1);
  }];
}
