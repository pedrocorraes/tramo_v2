import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  titulo: string;
  children: ReactNode;
  /** Enquanto algo está sendo enviado, o diálogo não fecha (nem por Esc, nem clicando fora). */
  ocupado?: boolean;
  /** Janela mais larga, para conteúdo com menu lateral. */
  largo?: boolean;
}

/**
 * Janela de confirmação. Usa o <dialog> do navegador: o foco fica preso dentro, Esc fecha e o resto da página fica
 * inerte, sem nenhum código nosso para isso. O conteúdo só existe enquanto está aberto, então cada abertura começa limpa.
 */
export function Dialogo({ aberto, aoFechar, titulo, children, ocupado = false, largo = false }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) d.showModal();
    if (!aberto && d.open) d.close();
  }, [aberto]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        if (ocupado) e.preventDefault();
      }}
      onClose={() => {
        if (aberto) aoFechar();
      }}
      onMouseDown={(e) => {
        // clique no fundo escuro: o alvo é o próprio <dialog>, nunca o conteúdo
        if (e.target === ref.current && !ocupado) aoFechar();
      }}
      className={`m-auto max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] ${largo ? 'max-w-[860px]' : 'max-w-[600px]'} overflow-y-auto rounded-2xl border border-ink-600 bg-ink-850 p-0 text-paper-100 shadow-2xl backdrop:bg-ink-950/80 open:animate-subir`}
    >
      {aberto && (
        <div className="p-6 sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <h2 id={idTitulo} className="text-xl leading-snug">
              {titulo}
            </h2>
            <button
              type="button"
              onClick={aoFechar}
              disabled={ocupado}
              aria-label="Fechar"
              className="-mr-2 -mt-1 rounded-lg p-2 text-paper-500 transition-colors hover:bg-ink-800 hover:text-paper-50 disabled:opacity-40"
            >
              <X aria-hidden className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}
