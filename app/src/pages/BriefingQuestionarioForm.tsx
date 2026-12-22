import React, { useState } from 'react';
import { Plus, Pencil, Trash2, Check, X, FileQuestion } from 'lucide-react';
import { BriefingVisibility } from '../types/briefingVisibility';
import { BuilderCardWrapper } from '../components/briefing/BuilderCardWrapper';
import { BriefingFieldProvider, CardColumns, CardColumnsItem, FieldCard, INPUT_CLASS } from '../components/briefing/kit/index.ts';
import { systemDialogs } from '../utils/systemDialogs.ts';

interface Pergunta {
  id: string;
  pergunta: string;
  resposta: string;
}

interface BriefingQuestionarioFormProps {
  formData: any;
  updateFormData: (path: string, value: any) => void;
  visibility?: BriefingVisibility;
  isTemplateBuilder?: boolean;
  readOnly?: boolean;
  onToggleVisibility?: (section: keyof BriefingVisibility, field: string) => void;
  /** Item 264 (#36): perguntas aprendidas deste modelo (texto normalizado) — a lixeira oferece "não sugerir mais". */
  learnedNorms?: Set<string>;
  /** Item 264: owner/admin/manager podem tirar a pergunta da lista aprendida do modelo. */
  canForgetLearned?: boolean;
  /** Item 264: apaga da lista aprendida; devolve true se deu certo (aí a pergunta também sai do briefing). */
  onForgetLearned?: (pergunta: string) => Promise<boolean>;
}

const BriefingQuestionarioForm: React.FC<BriefingQuestionarioFormProps> = ({
  formData,
  updateFormData,
  visibility,
  isTemplateBuilder,
  readOnly,
  onToggleVisibility,
  learnedNorms,
  canForgetLearned,
  onForgetLearned,
}) => {
  const [isAddingQuestion, setIsAddingQuestion] = useState(false);
  const [newQuestionText, setNewQuestionText] = useState('');
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [editingQuestionText, setEditingQuestionText] = useState('');
  // Item 264 (#36): pergunta aprendida com a escolha "só deste briefing" / "não sugerir mais" aberta
  const [forgetChoiceId, setForgetChoiceId] = useState<string | null>(null);

  if (!formData || !formData.questionario) {
    return <div>Carregando...</div>;
  }

  const perguntas: Pergunta[] = formData.questionario.perguntas ?? [];

  const generateId = () => {
    return `q_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  };

  const handleAddQuestion = () => {
    if (!newQuestionText.trim()) return;

    const newPergunta: Pergunta = {
      id: generateId(),
      pergunta: newQuestionText.trim(),
      resposta: ''
    };

    updateFormData('questionario.perguntas', [...perguntas, newPergunta]);
    setNewQuestionText('');
    setIsAddingQuestion(false);
  };

  const isLearned = (p: Pergunta) => !!learnedNorms?.has((p.pergunta || '').trim().toLowerCase());

  const removeFromBriefing = (questionId: string) => {
    updateFormData('questionario.perguntas', (prev: Pergunta[] = []) => prev.filter(p => p.id !== questionId));
    setForgetChoiceId(null);
  };

  const handleDeleteQuestion = async (questionId: string) => {
    const alvo = perguntas.find(p => p.id === questionId);
    // Item 264 (#36): pergunta aprendida + owner/admin/manager → escolha em vez da confirmação simples
    if (alvo && canForgetLearned && onForgetLearned && isLearned(alvo)) {
      setForgetChoiceId(questionId);
      return;
    }
    if (!(await systemDialogs.confirm(`Excluir a pergunta "${alvo?.pergunta || ''}"? A resposta será apagada.`, { danger: true, confirmLabel: 'Excluir' }))) return;
    removeFromBriefing(questionId);
  };

  const handleForgetLearned = async (pergunta: Pergunta) => {
    if (!onForgetLearned) return;
    const ok = await onForgetLearned(pergunta.pergunta);
    if (ok) removeFromBriefing(pergunta.id);
  };

  const handleUpdateAnswer = (questionId: string, newAnswer: string) => {
    const updatedPerguntas = perguntas.map(p =>
      p.id === questionId ? { ...p, resposta: newAnswer } : p
    );
    updateFormData('questionario.perguntas', updatedPerguntas);
  };

  const handleStartEditQuestion = (question: Pergunta) => {
    setEditingQuestionId(question.id);
    setEditingQuestionText(question.pergunta);
  };

  const handleSaveEditQuestion = () => {
    if (!editingQuestionText.trim() || !editingQuestionId) return;

    const updatedPerguntas = perguntas.map(p =>
      p.id === editingQuestionId ? { ...p, pergunta: editingQuestionText.trim() } : p
    );
    updateFormData('questionario.perguntas', updatedPerguntas);
    setEditingQuestionId(null);
    setEditingQuestionText('');
  };

  const handleCancelEditQuestion = () => {
    setEditingQuestionId(null);
    setEditingQuestionText('');
  };

  const handleCancelAddQuestion = () => {
    setIsAddingQuestion(false);
    setNewQuestionText('');
  };

  const formContent = (
    <FieldCard
      title="Perguntas personalizadas"
      icon={<FileQuestion size={18} />}
      size="lg"
      collapsible={false}
      headerExtra={
        !isAddingQuestion && !readOnly ? (
          <button
            type="button"
            onClick={() => setIsAddingQuestion(true)}
            className="flex items-center gap-1 rounded-md bg-primary-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-primary-700"
          >
            <Plus size={14} />
            Adicionar pergunta
          </button>
        ) : undefined
      }
    >
      <p className="text-xs text-gray-500">Perguntas específicas que não foram cobertas nas outras seções.</p>

      {isAddingQuestion && (
        <div className="rounded-md border border-gray-200 bg-gray-50 p-3">
          <label className="mb-1 block text-xs font-medium text-gray-500">Nova pergunta</label>
          <input
            type="text"
            value={newQuestionText}
            onChange={(e) => setNewQuestionText(e.target.value)}
            placeholder="Digite a pergunta..."
            className={`${INPUT_CLASS} w-full`}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAddQuestion();
              if (e.key === 'Escape') handleCancelAddQuestion();
            }}
          />
          <div className="flex justify-end gap-2 mt-3">
            <button
              onClick={handleCancelAddQuestion}
              className="rounded-md px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-200"
            >
              Cancelar
            </button>
            <button
              onClick={handleAddQuestion}
              disabled={!newQuestionText.trim()}
              className="rounded-md bg-primary-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Adicionar
            </button>
          </div>
        </div>
      )}

      {perguntas.length === 0 && !isAddingQuestion ? (
        <div className="rounded-lg border-2 border-dashed border-gray-200 bg-gray-50 py-8 text-center">
          <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <FileQuestion className="w-6 h-6 text-gray-400" />
          </div>
          <h4 className="text-gray-900 font-medium mb-1">Nenhuma pergunta adicionada</h4>
          <p className="text-gray-500 text-sm">
            Use este espaço para questionamentos livres ou específicos.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {perguntas.map((pergunta, index) => (
            <div
              key={pergunta.id}
              className="rounded-md border border-gray-200 bg-white p-3"
            >
              <div className="flex items-start justify-between mb-3">
                {editingQuestionId === pergunta.id ? (
                  <div className="flex-1 mr-4 animate-fadeIn">
                    <input
                      type="text"
                      value={editingQuestionText}
                      onChange={(e) => setEditingQuestionText(e.target.value)}
                      className={`${INPUT_CLASS} w-full`}
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveEditQuestion();
                        if (e.key === 'Escape') handleCancelEditQuestion();
                      }}
                    />
                    <div className="flex gap-2 mt-2">
                      <button
                        onClick={handleSaveEditQuestion}
                        className="p-1.5 text-primary-600 hover:bg-primary-50 rounded transition-colors"
                        title="Salvar"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        onClick={handleCancelEditQuestion}
                        className="p-1.5 text-gray-500 hover:bg-gray-100 rounded transition-colors"
                        title="Cancelar"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-3">
                      <span className="flex items-center justify-center w-6 h-6 bg-gray-100 text-gray-600 rounded-full text-xs font-bold">
                        {index + 1}
                      </span>
                      <h4 className="text-sm font-medium text-gray-900">{pergunta.pergunta}</h4>
                    </div>
                    {!readOnly && <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleStartEditQuestion(pergunta)}
                        className="p-2 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                        title="Editar pergunta"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteQuestion(pergunta.id)}
                        className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Excluir pergunta"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>}
                  </>
                )}
              </div>

              {forgetChoiceId === pergunta.id && (
                <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-gray-700">
                  <p className="mb-2">Esta pergunta é sugerida pelo modelo (aprendida dos briefings do escritório). O que fazer?</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => removeFromBriefing(pergunta.id)}
                      className="rounded-md border border-gray-300 bg-white px-3 py-1.5 font-medium text-gray-700 hover:bg-gray-50"
                    >
                      Remover só deste briefing
                    </button>
                    <button
                      type="button"
                      onClick={() => handleForgetLearned(pergunta)}
                      className="rounded-md bg-red-600 px-3 py-1.5 font-medium text-white hover:bg-red-700"
                    >
                      Não sugerir mais neste modelo
                    </button>
                    <button
                      type="button"
                      onClick={() => setForgetChoiceId(null)}
                      className="rounded-md px-3 py-1.5 font-medium text-gray-600 hover:bg-gray-200"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}

              <div>
                <textarea
                  value={pergunta.resposta}
                  onChange={(e) => handleUpdateAnswer(pergunta.id, e.target.value)}
                  placeholder="Digite a resposta..."
                  rows={2}
                  className={`${INPUT_CLASS} w-full resize-y`}
                  disabled={readOnly}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </FieldCard>
  );

  return (
    <BriefingFieldProvider value={{ formData, updateFormData, isTemplateBuilder: !!isTemplateBuilder, readOnly: !!readOnly }}>
      <CardColumns breakpoint="lg" className="pb-24">
        <CardColumnsItem size="lg">
          <BuilderCardWrapper
            isTemplateBuilder={isTemplateBuilder}
            isVisible={visibility?.questionario?.perguntas ?? true}
            label="Perguntas Personalizadas"
            onToggle={() => onToggleVisibility && onToggleVisibility('questionario', 'perguntas')}
          >
            {formContent}
          </BuilderCardWrapper>
        </CardColumnsItem>
      </CardColumns>
    </BriefingFieldProvider>
  );
};

export default BriefingQuestionarioForm;