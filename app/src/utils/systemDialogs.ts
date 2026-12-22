import type { SystemChoiceOptions, SystemDialogOptions, SystemPromptOptions } from '../hooks/useSystemDialog.tsx';

// Item 296: a janela do sistema chamada de qualquer lugar (componente, hook ou serviço), sem renderizar {dialog} em cada
// tela — o anfitrião único (components/ui/SystemDialogHost.tsx, montado no App) registra aqui as funções do
// useSystemDialog. É o substituto do alert/confirm/prompt do navegador:
//   void systemDialogs.alert('Não foi possível…');
//   if (!(await systemDialogs.confirm('Excluir?', { danger: true }))) return;
//   const nome = await systemDialogs.prompt('Nome da nova pasta:'); // null = cancelou

interface SystemDialogApi {
  alert: (message: string, options?: SystemDialogOptions) => Promise<void>;
  confirm: (message: string, options?: SystemDialogOptions) => Promise<boolean>;
  prompt: (message: string, options?: SystemPromptOptions) => Promise<string | null>;
  /** Item 299: escolher entre ações; null = Fechar/Esc */
  choose: (message: string, options: SystemChoiceOptions) => Promise<string | null>;
}

let api: SystemDialogApi | null = null;

export const registerSystemDialogs = (next: SystemDialogApi | null): void => {
  api = next;
};

export const systemDialogs: SystemDialogApi = {
  // sem o anfitrião montado (não acontece no Tramo): aviso ignorado, confirmação negada, texto cancelado
  alert: (message, options) => (api ? api.alert(message, options) : Promise.resolve()),
  confirm: (message, options) => (api ? api.confirm(message, options) : Promise.resolve(false)),
  prompt: (message, options) => (api ? api.prompt(message, options) : Promise.resolve(null)),
  choose: (message, options) => (api ? api.choose(message, options) : Promise.resolve(null)),
};

/**
 * Item 299 (D7): exclusão de algo com conteúdo — a janela vermelha pede para digitar "excluir" (o mesmo padrão das
 * categorias do Item 298). true = digitou certo; texto errado avisa "Nada foi excluído…"; Cancelar = false.
 */
export const confirmByTyping = async (message: string, options: SystemDialogOptions = {}): Promise<boolean> => {
  const digitado = await systemDialogs.prompt(`${message}\n\nDigite "excluir" para confirmar.`, {
    title: options.title,
    confirmLabel: options.confirmLabel || 'Excluir',
    cancelLabel: options.cancelLabel,
    danger: true,
    placeholder: 'excluir',
  });
  if (digitado === null) return false;
  if (digitado.trim().toLowerCase() !== 'excluir') {
    await systemDialogs.alert('Nada foi excluído — era preciso digitar "excluir".');
    return false;
  }
  return true;
};
