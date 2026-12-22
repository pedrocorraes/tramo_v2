import React from 'react';
import { Palette, Trash2 } from 'lucide-react';
import { FieldCard, INPUT_CLASS, useBriefingField } from '../kit/index.ts';
import { systemDialogs } from '../../../utils/systemDialogs.ts';

interface ElementosAdicionaisCardProps {
  elementos: any[];
  onUpdateElemento: (id: string, field: string, value: any) => void;
  onRemoveElemento: (id: string) => void;
  addCard?: React.ReactNode;
}

/** Elementos estéticos criados pelo usuário: um card com texto livre por elemento. */
const ElementosAdicionaisCard: React.FC<ElementosAdicionaisCardProps> = ({ elementos, onUpdateElemento, onRemoveElemento, addCard }) => {
  const f = useBriefingField();
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
      {(elementos || []).map((elemento: any) => (
        <FieldCard
          key={elemento.id}
          title={elemento.nome}
          icon={<Palette size={18} />}
          collapsible={false}
          headerExtra={
            // Item 300 (R4-33): a lixeira também no construtor (como nos ambientes personalizados) — antes o elemento
            // criado no modelo não saía mais
            !f.readOnly ? (
              <button
                type="button"
                onClick={async () => {
                  const msg = f.isTemplateBuilder
                    ? `Remover "${elemento.nome}" do modelo?`
                    : `Excluir "${elemento.nome}"? O texto deste elemento será apagado.`;
                  if (await systemDialogs.confirm(msg, { danger: true, confirmLabel: f.isTemplateBuilder ? 'Remover' : 'Excluir' })) onRemoveElemento(elemento.id);
                }}
                className="rounded-md p-1 text-gray-400 hover:bg-red-50 hover:text-red-600"
                title={f.isTemplateBuilder ? 'Remover do modelo' : 'Remover elemento'}
                aria-label={`Remover ${elemento.nome}`}
              >
                <Trash2 size={15} />
              </button>
            ) : undefined
          }
        >
          <textarea
            value={elemento.observacoes || ''}
            onChange={(e) => onUpdateElemento(elemento.id, 'observacoes', e.target.value)}
            rows={3}
            className={`${INPUT_CLASS} w-full resize-y`}
            placeholder={`Descreva os detalhes para ${elemento.nome}…`}
            disabled={f.isTemplateBuilder || f.readOnly}
            aria-label={elemento.nome}
          />
        </FieldCard>
      ))}
      {addCard}
    </div>
  );
};

export default ElementosAdicionaisCard;
