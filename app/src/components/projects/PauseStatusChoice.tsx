import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { keepStatusLabel } from '../../utils/timerStatusRules.ts';
import { formatTimerMinutes } from '../../utils/dayGuard.ts';

interface PauseStatusChoiceProps {
  title: string;                 // nome da tarefa
  minutes: number;               // duração do que acabou de ser pausado
  status?: string | null;        // status atual da tarefa (define o texto da opção pré-selecionada)
  variant?: 'inline' | 'popover';
  onKeep: () => void;            // "Continua ..." (padrão) — fechar também mantém
  onDone: () => void;
  onBlocked: () => void;
  /** Item 278.8 (f): o dia foi encerrado junto — muda o texto e mostra o "Desfazer encerramento" */
  dayEnded?: boolean;
  onUndoEndDay?: () => void;
}

// Item 234/C — escolha rápida e OPCIONAL de status depois de uma pausa MANUAL ("Pausar tarefa", no modal
// da tarefa ou no Header). Fechar (✕, Esc, clique fora) = manter o status. Pausas automáticas nunca mostram isto.
// Item 278.8 (f): também depois de "Encerrar o dia" com a tarefa rodando (o dia e a tarefa já fecharam no clique).
const PauseStatusChoice: React.FC<PauseStatusChoiceProps> = ({ title, minutes, status, variant = 'inline', onKeep, onDone, onBlocked, dayEnded = false, onUndoEndDay }) => {
  const keepRef = useRef<HTMLButtonElement>(null);
  const onKeepRef = useRef(onKeep);
  onKeepRef.current = onKeep;

  useEffect(() => {
    keepRef.current?.focus({ preventScroll: true }); // opção pré-selecionada: Enter mantém
    // Esc só no popover do Header; dentro do modal da tarefa o Esc continua sendo do próprio modal
    if (variant !== 'popover') return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') onKeepRef.current(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [variant]);

  const card = (
    <div
      role="dialog"
      aria-label="Status da tarefa depois da pausa"
      className={`relative p-4 border border-gray-200 rounded-xl space-y-3 ${variant === 'popover' ? 'w-full sm:w-[min(92vw,26rem)] bg-white shadow-lg' : 'mb-4 -mt-2 bg-gray-50'}`}
    >
      <button type="button" onClick={onKeep} title="Fechar (mantém o status)" className="absolute top-2 right-2 p-1 text-gray-400 hover:text-gray-600 rounded">
        <X size={14} />
      </button>
      <p className="text-sm font-bold text-gray-800 pr-6">
        {dayEnded
          ? <>Dia encerrado. Tarefa "{title}" pausada ({formatTimerMinutes(minutes)}).</>
          : <>Tarefa "{title}" pausada ({formatTimerMinutes(minutes)}). O dia continua contando.</>}
      </p>
      <p className="text-xs text-gray-500">E o status da tarefa?</p>
      <div className="flex flex-wrap gap-2">
        <button ref={keepRef} type="button" onClick={onKeep} className="px-3 py-1.5 text-xs font-bold bg-primary-600 text-white rounded-lg hover:bg-primary-700 ring-2 ring-primary-200">
          ✓ {keepStatusLabel(status)}
        </button>
        <button type="button" onClick={onDone} className="px-3 py-1.5 text-xs font-bold bg-white border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50">
          Concluída
        </button>
        <button type="button" onClick={onBlocked} className="px-3 py-1.5 text-xs font-bold bg-white border border-red-200 text-red-600 rounded-lg hover:bg-red-50">
          Travada
        </button>
      </div>
      {dayEnded && onUndoEndDay && (
        <button type="button" onClick={onUndoEndDay} className="text-xs font-medium text-gray-500 hover:text-gray-700 underline underline-offset-2">
          Desfazer encerramento
        </button>
      )}
    </div>
  );

  // Item 280 (C-JANELAS): no telefone o popover vira uma janela centrada com o fundo escurecido (nunca duas janelas
  // empilhadas sem fundo); no computador continua pendurado embaixo do cabeçalho
  if (variant === 'popover') {
    return (
      <>
        <div className="fixed inset-0 z-40 bg-black/40 sm:bg-transparent" onClick={onKeep} />
        <div className="fixed inset-x-3 top-1/2 -translate-y-1/2 z-50 sm:absolute sm:inset-x-auto sm:top-full sm:mt-2 sm:left-1/2 sm:-translate-x-1/2 sm:translate-y-0">{card}</div>
      </>
    );
  }
  return card;
};

export default PauseStatusChoice;
