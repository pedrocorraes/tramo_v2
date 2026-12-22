import { useCallback, useRef } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { NavigateOptions, SetURLSearchParams, To } from 'react-router-dom';
import { backOrigin, historyIdx, readBackOrigin } from '../utils/backNavigation.ts';

// Item 304 — o voltar do cabeçalho respeita de onde a pessoa veio (a regra está em utils/backNavigation.ts).

/** abre outra página levando a origem: o voltar do cabeçalho de lá volta para cá */
export function useOpenFromHere() {
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback(
    (to: To, options?: NavigateOptions) => {
      const extra = options?.state && typeof options.state === 'object' ? (options.state as object) : {};
      navigate(to, { ...options, state: { ...extra, ...backOrigin(location) } });
    },
    [navigate, location],
  );
}

/** o `state` de um <Link> que abre outra página levando a origem */
export function useBackOriginState() {
  return backOrigin(useLocation());
}

/** o voltar do cabeçalho: para a origem, se a página foi aberta de dentro do Tramo; senão, para `fallback` */
export function useHeaderBack(fallback: To) {
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback(() => {
    const origem = readBackOrigin(location.state);
    if (!origem) {
      navigate(fallback);
      return;
    }
    // a entrada anterior do histórico é a própria origem: volta por ela — a origem abre como estava (a visão lembrada,
    // hooks/useViewMemory.ts) e com o que ela mesma trazia (a proposta aberta pelo Pipeline continua voltando para lá)
    const idx = historyIdx();
    if (origem.returnIdx !== null && idx === origem.returnIdx + 1) navigate(-1);
    else navigate(origem.returnTo);
  }, [navigate, location.state, fallback]);
}

/** a aba ou o filtro no endereço mudam sem perder de onde a página foi aberta (o `setSearchParams` puro apaga o state) */
export function useSearchParamsKeepingOrigin(): [URLSearchParams, SetURLSearchParams] {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const stateRef = useRef(location.state);
  stateRef.current = location.state;
  const set = useCallback<SetURLSearchParams>(
    (next, options) => setSearchParams(next, { ...options, state: options?.state ?? stateRef.current }),
    [setSearchParams],
  );
  return [searchParams, set];
}
