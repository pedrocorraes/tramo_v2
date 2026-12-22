// Item 304 — o voltar do cabeçalho respeita de onde a pessoa veio.
//
// Quem abre uma página de DENTRO do Tramo (um link, um botão, a janela da tarefa, o sino) leva no `state` da navegação
// o endereço de onde saiu (`returnTo`), a posição dele no histórico desta aba (`returnIdx`) e a marca desta carga do
// Tramo (`returnBoot`). O voltar do cabeçalho da página aberta volta para lá (hooks/useBackNavigation.ts). Sem a marca
// desta carga — página aberta pelo menu, por endereço digitado, numa aba nova ou depois de um F5 (o navegador guarda o
// `state` no F5; a marca muda) —, o voltar vai para o destino de sempre (a lista).

/** muda a cada carga do Tramo no navegador (F5, endereço digitado, aba nova) */
const BOOT = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export interface BackOrigin {
  returnTo: string;
  returnIdx: number | null;
  returnBoot: string;
}

/** a posição da entrada atual no histórico desta aba (o React Router grava `idx` em cada entrada) */
export const historyIdx = (): number | null => {
  const s = window.history.state as { idx?: unknown } | null;
  return s && typeof s.idx === 'number' ? s.idx : null;
};

/** a origem para levar no `state` de quem abre outra página daqui */
export const backOrigin = (location: { pathname: string; search: string; hash: string }): BackOrigin => ({
  returnTo: `${location.pathname}${location.search}${location.hash}`,
  returnIdx: historyIdx(),
  returnBoot: BOOT,
});

/** a origem guardada na entrada atual — só a desta carga do Tramo */
export const readBackOrigin = (state: unknown): BackOrigin | null => {
  const s = state as Partial<BackOrigin> | null | undefined;
  if (!s || typeof s.returnTo !== 'string' || s.returnBoot !== BOOT) return null;
  return { returnTo: s.returnTo, returnIdx: typeof s.returnIdx === 'number' ? s.returnIdx : null, returnBoot: s.returnBoot };
};
