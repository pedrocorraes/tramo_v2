import React from 'react';

// Item 272.32: janela do sistema ao sair de uma tela com alterações não salvas
// Item 284.2: também ao fechar a ata, a tarefa (descrição/comentário) e o cadastro de cliente com texto não salvo —
// mensagem própria (`message`) e "Salvar" opcional (sem `onSave`, só Continuar editando / Sair sem salvar)

interface UnsavedChangesModalProps {
  saving?: boolean;
  message?: string;
  onSave?: () => void;
  onDiscard: () => void;
  onStay: () => void;
}

const UnsavedChangesModal: React.FC<UnsavedChangesModalProps> = ({
  saving = false, message = 'Você tem alterações não salvas. Salvar antes de sair?', onSave, onDiscard, onStay,
}) => (
  <div
    className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-50 p-4"
    role="dialog"
    aria-modal="true"
    onKeyDown={(e) => {
      if (e.key === 'Escape') onStay();
    }}
  >
    <div className="w-full max-w-md rounded-lg bg-white shadow-xl">
      <div className="p-5">
        <p className="text-sm text-gray-800">{message}</p>
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-gray-200 px-5 py-3">
        <button
          type="button"
          onClick={onStay}
          autoFocus
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
        >
          Continuar editando
        </button>
        <button
          type="button"
          onClick={onDiscard}
          disabled={saving}
          className="rounded-lg border border-red-200 px-4 py-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
        >
          Sair sem salvar
        </button>
        {onSave && (
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50"
          >
            {saving ? 'Salvando...' : 'Salvar e sair'}
          </button>
        )}
      </div>
    </div>
  </div>
);

export default UnsavedChangesModal;
