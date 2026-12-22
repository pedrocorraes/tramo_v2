import React from 'react';
import { Pin, Trash2 } from 'lucide-react';
import type { LearnedQuestion } from '../../services/learnedQuestionsService.ts';

interface LearnedQuestionsPanelProps {
  questions: LearnedQuestion[];
  loading?: boolean;
  /** ids marcados para "Fixar no modelo" — saem da lista aprendida depois que o modelo é salvo. */
  pendingFixIds?: Set<string>;
  /** Ausente = sem "Apagar" (rascunho do "Personalizar": a lista é a do modelo de origem). */
  onDelete?: (question: LearnedQuestion) => void;
  /** Ausente = sem "Fixar" (o modelo de sistema não se edita). */
  onFix?: (question: LearnedQuestion) => void;
}

/**
 * Item 264 (#36): perguntas aprendidas de um modelo de briefing. Só exibição — quem usa (Briefings.tsx)
 * decide o que "Apagar" e "Fixar no modelo" fazem e quem pode ver (owner/admin/manager).
 */
const LearnedQuestionsPanel: React.FC<LearnedQuestionsPanelProps> = ({
  questions,
  loading,
  pendingFixIds,
  onDelete,
  onFix,
}) => {
  if (loading) {
    return <p className="py-4 text-center text-sm text-gray-400">Carregando perguntas aprendidas…</p>;
  }

  if (questions.length === 0) {
    return (
      <p className="py-4 text-center text-sm italic text-gray-400">
        Nenhuma pergunta aprendida neste modelo ainda.
      </p>
    );
  }

  return (
    <ul className="space-y-2">
      {questions.map((q) => {
        const pending = !!pendingFixIds?.has(q.id);
        return (
          <li
            key={q.id}
            className="flex items-start justify-between gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-800">{q.pergunta}</p>
              <p className="text-xs text-gray-400">
                {pending
                  ? 'Será fixada no modelo ao salvar'
                  : `Usada em ${q.uses_count} briefing${q.uses_count === 1 ? '' : 's'}`}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {onFix && (
                <button
                  type="button"
                  onClick={() => onFix(q)}
                  disabled={pending}
                  title="Passar para as perguntas do modelo (vale depois de Salvar Modelo)"
                  className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-primary-600 transition-colors hover:bg-primary-50 disabled:opacity-40"
                >
                  <Pin size={14} /> Fixar no modelo
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(q)}
                  title="Apagar da lista aprendida (deixa de ser sugerida)"
                  className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-gray-500 transition-colors hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 size={14} /> Apagar
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
};

export default LearnedQuestionsPanel;
