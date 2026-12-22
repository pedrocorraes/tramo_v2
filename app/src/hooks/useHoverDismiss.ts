import { useCallback, useEffect, useRef } from 'react';

// Item 296 (menu da foto) e Item 297 ("Opções do dia"): no computador (mouse), o menu fecha sozinho quando o mouse sai
// do botão e do menu e fica fora por ~400 ms; voltando antes, continua aberto. Esc fecha. No celular (toque) nada
// muda — fecha pelo toque fora, como antes. O clique fora continua na camada `fixed inset-0` de cada menu; com o menu
// aberto o botão fica acima dela (z-50), senão ela o cobre e o navegador entende que o mouse saiu do botão.
// Uso: espalhar `hoverHandlers` no botão (ou na cápsula que o contém) e no painel do menu.
export function useHoverDismiss(open: boolean, onClose: () => void, delayMs = 400) {
  const timerRef = useRef<number | null>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  const cancel = useCallback(() => {
    if (timerRef.current !== null) { window.clearTimeout(timerRef.current); timerRef.current = null; }
  }, []);

  const schedule = useCallback(() => {
    if (!open || !window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return;
    cancel();
    timerRef.current = window.setTimeout(() => { timerRef.current = null; closeRef.current(); }, delayMs);
  }, [open, cancel, delayMs]);

  useEffect(() => {
    if (!open) { cancel(); return; }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); cancel(); };
  }, [open, cancel]);

  return { onMouseEnter: cancel, onMouseLeave: schedule };
}
