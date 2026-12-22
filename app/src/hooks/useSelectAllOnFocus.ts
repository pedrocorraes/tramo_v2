import { useCallback, useRef } from 'react';
import type React from 'react';

// Item 304 — campo de dinheiro: ao entrar (clique ou Tab), o conteúdo inteiro fica selecionado e o que se digita
// substitui. Antes o cursor ia para o ponto do clique: com "0,00" no campo, digitar 42000 virava "0,004200".
// No clique, o navegador desfaz a seleção ao soltar o botão do mouse — o primeiro "soltar" depois de entrar é ignorado.
export function useSelectAllOnFocus() {
  const ignorarSoltar = useRef(false);

  const onFocus = useCallback((e: React.FocusEvent<HTMLInputElement>) => {
    e.currentTarget.select();
    ignorarSoltar.current = true;
  }, []);

  const onMouseUp = useCallback((e: React.MouseEvent<HTMLInputElement>) => {
    if (!ignorarSoltar.current) return;
    ignorarSoltar.current = false;
    e.preventDefault();
  }, []);

  // depois de entrar pelo Tab, a primeira tecla ou a saída do campo desarmam (um clique depois põe o cursor no lugar)
  const desarmar = useCallback(() => { ignorarSoltar.current = false; }, []);

  return { onFocus, onMouseUp, onKeyDown: desarmar, onBlur: desarmar };
}
