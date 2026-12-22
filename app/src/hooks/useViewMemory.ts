import { useCallback, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { historyIdx } from '../utils/backNavigation.ts';

// Item 304 — a página volta como a pessoa deixou. Uma visão (o modo e a data do Calendário, os filtros da Central, a
// aba da Equipe…) é lembrada por entrada do histórico desta aba do navegador, só enquanto o Tramo está aberto: o F5, o
// endereço digitado e a aba nova esquecem. Ao VOLTAR para a mesma entrada — pelo voltar do cabeçalho (que usa o
// histórico, hooks/useBackNavigation.ts) ou pelo do navegador —, a página abre como estava; ao chegar pelo menu, por um
// link ou por endereço digitado, abre como sempre. Troca direta de `useState`.

const memoria = new Map<string, unknown>();
const chave = (pathname: string, nome: string) => `${historyIdx() ?? '-'}|${pathname}|${nome}`;

/** [valor, mudar, veio da memória] */
export function useViewMemory<T>(nome: string, inicial: T | (() => T)): [T, Dispatch<SetStateAction<T>>, boolean] {
  const { pathname } = useLocation();
  const voltou = useNavigationType() === 'POP';
  const k = chave(pathname, nome);

  const [estado, setEstado] = useState<{ k: string; v: T; lembrado: boolean }>(() => {
    if (voltou && memoria.has(k)) return { k, v: memoria.get(k) as T, lembrado: true };
    return { k, v: typeof inicial === 'function' ? (inicial as () => T)() : inicial, lembrado: false };
  });

  // a página ficou montada e a entrada do histórico mudou (Clientes: lista ↔ ficha): voltando para uma entrada lembrada,
  // a visão dela volta; indo para uma nova, a visão continua a que está
  let atual = estado;
  if (estado.k !== k) {
    atual = voltou && memoria.has(k) ? { k, v: memoria.get(k) as T, lembrado: true } : { ...estado, k };
    setEstado(atual);
  }

  const mudar = useCallback<Dispatch<SetStateAction<T>>>((next) => {
    setEstado((prev) => {
      const v = typeof next === 'function' ? (next as (p: T) => T)(prev.v) : next;
      memoria.set(prev.k, v);
      return { ...prev, v };
    });
  }, []);

  return [atual.v, mudar, atual.lembrado];
}
