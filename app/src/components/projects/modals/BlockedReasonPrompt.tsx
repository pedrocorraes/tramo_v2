import React, { useState } from "react";
import { AlertCircle } from "lucide-react";

interface BlockedReasonPromptProps {
  /** motivo já gravado (edição) */
  initialReason?: string;
  /** título da tarefa, mostrado embaixo do cabeçalho quando a janela abre fora do modal */
  taskTitle?: string;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

// Item 272.7 (decisão do Pedro, 18/10/2026 — substitui a de 17/10 do 271.12): o motivo é pedido SEMPRE que alguém muda
// uma tarefa para Travado, de qualquer tela — esta é a janela única (a mesma do modal da tarefa). Cancelar = nada muda;
// Travar = status + motivo no mesmo UPDATE (o gatilho do histórico lê blocked_reason na troca).
const BlockedReasonPrompt: React.FC<BlockedReasonPromptProps> = ({ initialReason = "", taskTitle, onCancel, onConfirm }) => {
  const [reason, setReason] = useState(initialReason);
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" onClick={onCancel}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 text-gray-800 font-bold">
          <AlertCircle size={18} className="text-red-500" /> Travar esta tarefa
        </div>
        {taskTitle && <p className="text-sm text-gray-500 -mt-2 truncate">{taskTitle}</p>}
        <label htmlFor="blocked-prompt-reason" className="block text-xs font-bold text-gray-400 uppercase">Motivo do travamento (opcional)</label>
        <textarea
          id="blocked-prompt-reason" rows={3} autoFocus
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Por que essa tarefa está travada?"
          className="w-full p-3 rounded-xl border text-sm outline-none resize-none bg-red-50 border-red-200 text-red-800 placeholder-red-300 focus:border-red-400"
        />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-lg">Cancelar</button>
          <button type="button" onClick={() => onConfirm(reason.trim())} className="px-4 py-2 text-sm font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg">Travar</button>
        </div>
      </div>
    </div>
  );
};

export default BlockedReasonPrompt;
