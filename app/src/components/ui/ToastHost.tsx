import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { registerToastHost, type ToastMessage } from '../../utils/toasts.ts';

// Item 302 (Parte 6): o anfitrião único dos avisos discretos (utils/toasts.ts) — montado uma vez no App, ao lado do
// SystemDialogHost. Pílulas no rodapé, centradas, somem sozinhas; o X fecha antes. As cores pelas classes aviso-* do
// index.css (13/11/2026: fundo sólido no claro e no escuro, como o aviso do canto de cima — components/ui/Notification.tsx).
// Abaixo da janela do sistema (z-[10050]) para nunca cobrir uma pergunta.
const ToastHost: React.FC = () => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    registerToastHost((toast) => {
      setToasts((prev) => [...prev.slice(-2), toast]);
      window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== toast.id)), toast.duration);
    });
    return () => registerToastHost(null);
  }, []);

  if (toasts.length === 0) return null;

  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[10040] flex flex-col items-center gap-2 px-4 sm:bottom-6" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          data-toast={t.kind}
          className={`aviso pointer-events-auto flex max-w-xl items-start gap-2 rounded-full border px-4 py-2 text-sm font-medium shadow-xl ${
            t.kind === 'error' ? 'aviso-erro' : t.kind === 'info' ? 'aviso-info' : 'aviso-sucesso'
          }`}
        >
          {t.kind === 'error' ? <AlertCircle size={16} className="aviso-icone mt-0.5 shrink-0" /> : t.kind === 'info' ? <Info size={16} className="aviso-icone mt-0.5 shrink-0" /> : <CheckCircle2 size={16} className="aviso-icone mt-0.5 shrink-0" />}
          <span className="min-w-0">{t.message}</span>
          <button type="button" onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))} className="ml-1 shrink-0 rounded-full p-0.5 opacity-60 hover:opacity-100" aria-label="Fechar aviso">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>,
    document.body,
  );
};

export default ToastHost;
