import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Info } from 'lucide-react';

// Item 274.1: janela do sistema para avisos e confirmações (no lugar do alert/confirm do navegador — regra 3 do lote).
// Item 296: e para pedir um texto (no lugar do prompt do navegador): o campo já com foco, Enter confirma, Esc cancela.
// Item 299: e para escolher entre ações ('choice': ex. "Concluir a tarefa" / "Ver as horas" / "Fechar") — cada botão
// devolve o seu valor; Fechar/Esc devolvem nada.
// Claro e escuro pelas classes que o index.css troca; no celular ocupa a largura com margem (p-4) e o campo tem 16 px.

/** Item 299: um botão da janela de escolha */
export interface SystemChoice {
  value: string;
  label: string;
  /** 'primary' = o botão cheio da cor do escritório; 'danger' = vermelho; sem nada = contorno */
  tone?: 'primary' | 'danger';
}

export interface SystemDialogProps {
  kind: 'alert' | 'confirm' | 'prompt' | 'choice';
  message: string;
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** confirmação de algo que apaga ou não tem volta: botão vermelho */
  danger?: boolean;
  /** prompt: o texto que já vem no campo e a dica dentro dele */
  defaultValue?: string;
  placeholder?: string;
  /** choice: os botões de ação (além de "Fechar") */
  choices?: SystemChoice[];
  onConfirm: (value?: string) => void;
  onCancel: () => void;
}

const SystemDialog: React.FC<SystemDialogProps> = ({ kind, message, title, confirmLabel, cancelLabel, danger, defaultValue, placeholder, choices, onConfirm, onCancel }) => {
  const confirmRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(defaultValue ?? '');
  const isPrompt = kind === 'prompt';
  const canConfirm = !isPrompt || value.trim().length > 0;
  useEffect(() => {
    if (isPrompt) {
      inputRef.current?.focus();
      inputRef.current?.select();
    } else if (kind === 'choice') {
      cancelRef.current?.focus(); // Item 299: na escolha, o foco fica no "Fechar" (Enter não dispara uma ação sem querer)
    } else {
      confirmRef.current?.focus();
    }
  }, [isPrompt, kind]);
  const submit = () => {
    if (!canConfirm) return;
    onConfirm(isPrompt ? value.trim() : undefined);
  };
  const Icon = kind !== 'alert' && danger ? AlertTriangle : Info;
  return (
    <div
      className="fixed inset-0 z-[10050] flex items-center justify-center bg-black bg-opacity-50 p-4"
      role="dialog"
      aria-modal="true"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onCancel();
        }
      }}
    >
      <div className="w-full max-w-md rounded-lg bg-white shadow-xl">
        <div className="flex gap-3 p-5">
          <Icon size={20} className={`mt-0.5 flex-shrink-0 ${danger ? 'text-red-500' : 'text-primary-600'}`} />
          <div className="min-w-0 flex-1 space-y-1">
            {title && <p className="text-sm font-semibold text-gray-900">{title}</p>}
            {isPrompt ? (
              <label className="block space-y-2">
                <span className="block whitespace-pre-line text-sm text-gray-800">{message}</span>
                <input
                  ref={inputRef}
                  type="text"
                  value={value}
                  placeholder={placeholder}
                  onChange={(e) => setValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      submit();
                    }
                  }}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 outline-none focus:border-transparent focus:ring-2 focus:ring-primary-500"
                />
              </label>
            ) : (
              <p className="whitespace-pre-line text-sm text-gray-800">{message}</p>
            )}
          </div>
        </div>
        {kind === 'choice' ? (
          <div className="flex flex-wrap justify-end gap-2 border-t border-gray-200 px-5 py-3">
            <button
              ref={cancelRef}
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              {cancelLabel || 'Fechar'}
            </button>
            {(choices || []).map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => onConfirm(c.value)}
                className={c.tone === 'danger'
                  ? 'rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700'
                  : c.tone === 'primary'
                    ? 'rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700'
                    : 'rounded-lg border border-primary-300 px-4 py-2 text-sm font-medium text-primary-700 hover:bg-primary-50'}
              >
                {c.label}
              </button>
            ))}
          </div>
        ) : (
        <div className="flex justify-end gap-2 border-t border-gray-200 px-5 py-3">
          {kind !== 'alert' && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              {cancelLabel || 'Cancelar'}
            </button>
          )}
          <button
            ref={confirmRef}
            type="button"
            onClick={submit}
            disabled={!canConfirm}
            className={`rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50 ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-primary-600 hover:bg-primary-700'}`}
          >
            {confirmLabel || (kind === 'alert' ? 'OK' : 'Confirmar')}
          </button>
        </div>
        )}
      </div>
    </div>
  );
};

export default SystemDialog;
