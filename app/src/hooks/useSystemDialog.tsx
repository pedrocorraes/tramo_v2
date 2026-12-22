import { useCallback, useRef, useState } from 'react';
import SystemDialog, { type SystemChoice } from '../components/ui/SystemDialog.tsx';

// Item 274.1: avisos e confirmações pela janela do sistema (no lugar do alert/confirm do navegador).
// Item 296: e o pedido de um texto (no lugar do prompt do navegador).
//   const { alert, confirm, prompt, dialog } = useSystemDialog();
//   await alert('Não foi possível…');                          → Promise<void>
//   if (await confirm('Excluir?', { danger: true }))          → Promise<boolean>
//   const nome = await prompt('Nome da nova pasta:')          → Promise<string | null> (null = cancelou)
// Item 299: e a escolha entre ações:
//   const acao = await choose('…', { choices: [{ value: 'concluir', label: 'Concluir a tarefa', tone: 'primary' }] })
//                                                              → Promise<string | null> (null = Fechar/Esc)
// Renderizar {dialog} uma vez na tela.

export interface SystemDialogOptions {
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

export interface SystemPromptOptions extends SystemDialogOptions {
  defaultValue?: string;
  placeholder?: string;
}

/** Item 299: a janela de escolha — os botões de ação (o "Fechar" vem sempre) */
export interface SystemChoiceOptions extends SystemDialogOptions {
  choices: SystemChoice[];
}

interface Pending extends SystemPromptOptions {
  kind: 'alert' | 'confirm' | 'prompt' | 'choice';
  message: string;
  choices?: SystemChoice[];
}

interface Answer {
  ok: boolean;
  value?: string;
}

export const useSystemDialog = () => {
  const [pending, setPending] = useState<Pending | null>(null);
  const resolverRef = useRef<((answer: Answer) => void) | null>(null);

  const open = useCallback((p: Pending) => {
    return new Promise<Answer>((resolve) => {
      // uma janela de cada vez: a anterior é fechada como "cancelada"
      resolverRef.current?.({ ok: false });
      resolverRef.current = resolve;
      setPending(p);
    });
  }, []);

  const finish = useCallback((answer: Answer) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setPending(null);
    resolve?.(answer);
  }, []);

  const alert = useCallback(
    async (message: string, options: SystemDialogOptions = {}) => {
      await open({ kind: 'alert', message, ...options });
    },
    [open],
  );

  const confirm = useCallback(
    async (message: string, options: SystemDialogOptions = {}) => (await open({ kind: 'confirm', message, ...options })).ok,
    [open],
  );

  const prompt = useCallback(
    async (message: string, options: SystemPromptOptions = {}) => {
      const answer = await open({ kind: 'prompt', message, ...options });
      return answer.ok ? answer.value ?? '' : null;
    },
    [open],
  );

  const choose = useCallback(
    async (message: string, options: SystemChoiceOptions) => {
      const answer = await open({ kind: 'choice', message, ...options });
      return answer.ok ? answer.value ?? null : null;
    },
    [open],
  );

  const dialog = pending ? (
    <SystemDialog
      kind={pending.kind}
      message={pending.message}
      title={pending.title}
      confirmLabel={pending.confirmLabel}
      cancelLabel={pending.cancelLabel}
      danger={pending.danger}
      defaultValue={pending.defaultValue}
      placeholder={pending.placeholder}
      choices={pending.choices}
      onConfirm={(value) => finish({ ok: true, value })}
      onCancel={() => finish({ ok: false })}
    />
  ) : null;

  return { alert, confirm, prompt, choose, dialog };
};
