import React from 'react';
import type { NewSubcategoryStep, SubcategoryElsewhere } from '../../utils/financeCategories.ts';

// Item 272.26: janela do sistema antes de um lançamento criar uma subcategoria nova (Despesa, Item ou o projeto avulso
// das receitas). Com um nome parecido no mesmo lugar, oferece usar o que já existe.
// Item 278.3-c: o texto rola dentro da janela e os botões ("Voltar e corrigir" e "Criar e salvar") ficam sempre à vista —
// antes, com muitos nomes parecidos, a janela passava da altura da tela e o rodapé com os botões ficava fora de alcance.

interface NewSubcategoryConfirmModalProps {
  steps: NewSubcategoryStep[];
  onCreate: () => void;
  onUseExisting: (step: NewSubcategoryStep) => void;
  /** Item 272.33: usar o parecido que já existe em outra categoria */
  onUseElsewhere: (step: NewSubcategoryStep, target: SubcategoryElsewhere) => void;
  onBack: () => void;
}

const stepText = (step: NewSubcategoryStep): string => {
  if (step.kind === 'item') return `Será criado o item novo '${step.name}' em ${step.path}.`;
  if (step.kind === 'despesa') return `Será criada a despesa nova '${step.name}' em ${step.path}.`;
  return `Será criada a subcategoria nova '${step.name}' em ${step.path}.`;
};

const NewSubcategoryConfirmModal: React.FC<NewSubcategoryConfirmModalProps> = ({ steps, onCreate, onUseExisting, onUseElsewhere, onBack }) => (
  <div
    className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-50 p-4"
    role="dialog"
    aria-modal="true"
    onKeyDown={(e) => {
      if (e.key === 'Escape') onBack();
    }}
  >
    <div className="flex w-full max-w-md max-h-[calc(100vh-2rem)] flex-col rounded-lg bg-white shadow-xl">
      <div className="min-h-0 space-y-3 overflow-y-auto p-5">
        {steps.map((step) => (
          <div key={`${step.kind}-${step.name}`} className="space-y-2">
            <p className="text-sm text-gray-800">{stepText(step)}</p>
            {step.similar && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
                <span className="text-sm text-amber-800">Já existe '{step.similar}'. Usar esse?</span>
                <button
                  type="button"
                  onClick={() => onUseExisting(step)}
                  className="rounded-md bg-amber-600 px-3 py-1 text-xs font-medium text-white hover:bg-amber-700"
                >
                  Usar '{step.similar}'
                </button>
              </div>
            )}
            {/* Item 272.33: o parecido em outras categorias do escritório (um ou mais, para escolher) */}
            {step.elsewhere && step.elsewhere.length > 0 && (
              <div className="space-y-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2">
                {step.elsewhere.map((target) => (
                  <div key={`${target.rootId}-${target.path}-${target.name}`} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm text-sky-900">
                      Já existe '{target.name}' em {target.path}.
                      {/* Item 298 (ajuste 4): em outra linha da DRE, a diferença fica escrita — e o botão principal é criar aqui */}
                      {step.dreLabel && target.dreLabel !== step.dreLabel && (
                        <span className="block text-xs text-sky-800 mt-0.5">
                          '{target.name}' em {target.path} entra na DRE como {target.dreLabel}; aqui em {step.path} fica {step.dreLabel}.
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUseElsewhere(step, target)}
                      className="rounded-md bg-sky-600 px-3 py-1 text-xs font-medium text-white hover:bg-sky-700"
                    >
                      Usar o existente
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        <p className="text-sm font-medium text-gray-900">Confirmar?</p>
      </div>
      <div className="flex shrink-0 justify-end gap-2 border-t border-gray-200 px-5 py-3">
        <button
          type="button"
          onClick={onBack}
          autoFocus
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
        >
          Voltar e corrigir
        </button>
        <button
          type="button"
          onClick={onCreate}
          className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700"
        >
          {/* Item 272.33: com parecido em outra categoria, a escolha é criar aqui mesmo */}
          {steps.some((s) => s.elsewhere && s.elsewhere.length > 0) ? 'Criar nesta categoria' : 'Criar e salvar'}
        </button>
      </div>
    </div>
  </div>
);

export default NewSubcategoryConfirmModal;
