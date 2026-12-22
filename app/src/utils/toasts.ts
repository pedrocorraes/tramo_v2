// Item 302 (Parte 6): o aviso DISCRETO de qualquer lugar (ex.: "3 itens foram para Eletros e mobiliário" ao sair da
// edição do briefing) — some sozinho, não pede clique e sobrevive à troca de rota, porque o anfitrião único
// (components/ui/ToastHost.tsx) fica montado no App, como o SystemDialogHost. Para aviso que precisa de resposta, a
// janela do sistema (utils/systemDialogs.ts).
export type ToastKind = 'success' | 'info' | 'error';

export interface ToastMessage {
  id: number;
  kind: ToastKind;
  message: string;
  /** ms até sumir (padrão 5000; erro 9000 — 13/11/2026: tempo para ler) */
  duration: number;
}

type Listener = (toast: ToastMessage) => void;
let listener: Listener | null = null;
let seq = 0;

export const registerToastHost = (next: Listener | null): void => {
  listener = next;
};

export const showToast = (message: string, kind: ToastKind = 'success', duration?: number): void => {
  const text = (message || '').trim();
  if (!text) return;
  const toast: ToastMessage = { id: ++seq, kind, message: text, duration: duration ?? (kind === 'error' ? 9000 : 5000) };
  if (listener) listener(toast);
  else console.info(`ℹ️ [toast] ${text}`); // sem o anfitrião montado (não acontece no Tramo): fica no console
};
