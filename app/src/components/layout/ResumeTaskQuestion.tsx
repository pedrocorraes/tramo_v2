import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface ResumeTaskQuestionProps {
  title: string;
  onAnswer: (yes: boolean) => void;
}

// Item 278.8 (b) — depois de "Retomar o dia": "Voltar para a tarefa X?". Sim = liga o cronômetro dela; Agora não (✕,
// Esc, clique fora) = o dia volta e a tarefa continua pausada no cabeçalho. Mesmo formato da escolha de status (popover).
const ResumeTaskQuestion: React.FC<ResumeTaskQuestionProps> = ({ title, onAnswer }) => {
  const yesRef = useRef<HTMLButtonElement>(null);
  const onAnswerRef = useRef(onAnswer);
  onAnswerRef.current = onAnswer;

  useEffect(() => {
    yesRef.current?.focus({ preventScroll: true });
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') onAnswerRef.current(false); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      {/* Item 280 (C-JANELAS): no telefone, janela centrada com o fundo escurecido; no computador, pendurada no cabeçalho */}
      <div className="fixed inset-0 z-40 bg-black/40 sm:bg-transparent" onClick={() => onAnswer(false)} />
      <div className="fixed inset-x-3 top-1/2 -translate-y-1/2 z-50 sm:absolute sm:inset-x-auto sm:top-full sm:mt-2 sm:left-1/2 sm:-translate-x-1/2 sm:translate-y-0">
        <div role="dialog" aria-label="Voltar para a tarefa" className="relative w-full sm:w-[min(92vw,24rem)] p-4 bg-white border border-gray-200 rounded-xl shadow-lg space-y-3">
          <button type="button" onClick={() => onAnswer(false)} title="Agora não" className="absolute top-2 right-2 p-1 text-gray-400 hover:text-gray-600 rounded">
            <X size={14} />
          </button>
          <p className="text-sm font-bold text-gray-800 pr-6">Dia retomado. Voltar para a tarefa "{title}"?</p>
          <div className="flex gap-2">
            <button ref={yesRef} type="button" onClick={() => onAnswer(true)} className="px-3 py-1.5 text-xs font-bold bg-primary-600 text-white rounded-lg hover:bg-primary-700 ring-2 ring-primary-200">
              Sim
            </button>
            <button type="button" onClick={() => onAnswer(false)} className="px-3 py-1.5 text-xs font-bold bg-white border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50">
              Agora não
            </button>
          </div>
        </div>
      </div>
    </>
  );
};

export default ResumeTaskQuestion;
