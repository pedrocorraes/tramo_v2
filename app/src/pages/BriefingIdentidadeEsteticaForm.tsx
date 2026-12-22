import React, { useState } from 'react';
import { BriefingVisibility } from '../types/briefingVisibility';
import { BuilderCardWrapper } from '../components/briefing/BuilderCardWrapper';
import { BriefingFieldProvider, CardColumns, CardColumnsItem } from '../components/briefing/kit/index.ts';

import { ELEMENTOS_ESTETICOS, ElementoEsteticoCard } from '../components/briefing/identidadeEstetica/ElementosEsteticosCard';
import ElementosAdicionaisCard from '../components/briefing/identidadeEstetica/ElementosAdicionaisCard';
import ObservacoesEsteticaCard from '../components/briefing/identidadeEstetica/ObservacoesEsteticaCard';
import UniversalAddCard from '../components/briefing/UniversalAddCard';

interface BriefingIdentidadeEsteticaFormProps {
  formData: any;
  updateFormData: (path: string, value: any) => void;
  visibility: BriefingVisibility;
  isTemplateBuilder?: boolean;
  readOnly?: boolean;
  onToggleVisibility?: (section: keyof BriefingVisibility, field: string) => void;
}

const BriefingIdentidadeEsteticaForm: React.FC<BriefingIdentidadeEsteticaFormProps> = ({
  formData,
  updateFormData,
  visibility,
  isTemplateBuilder,
  readOnly,
  onToggleVisibility,
}) => {
  const [showAddElement, setShowAddElement] = useState(false);
  const [newElementName, setNewElementName] = useState('');

  if (!formData || !formData.identidadeEstetica) {
    return <div>Carregando...</div>;
  }

  const estetica = formData.identidadeEstetica;

  const toggleHiddenItem = (path: string) => {
    const currentHidden = formData.hiddenItems || [];
    const isHidden = currentHidden.includes(path);
    updateFormData('hiddenItems', isHidden ? currentHidden.filter((p: string) => p !== path) : [...currentHidden, path]);
  };
  const isItemHidden = (path: string) => (formData.hiddenItems || []).includes(path);

  const generateId = () => Date.now().toString(36) + Math.random().toString(36).substr(2);
  const addElemento = () => {
    if (!newElementName.trim()) return;
    const current = estetica.elementosExtras || [];
    updateFormData('identidadeEstetica.elementosExtras', [...current, { id: generateId(), nome: newElementName.trim(), observacoes: '', ativo: true }]);
    setNewElementName('');
    setShowAddElement(false);
  };
  const removeElemento = (id: string) => {
    const current = estetica.elementosExtras || [];
    updateFormData('identidadeEstetica.elementosExtras', current.filter((el: any) => el.id !== id));
  };
  const updateElemento = (id: string, field: string, value: any) => {
    const current = estetica.elementosExtras || [];
    updateFormData('identidadeEstetica.elementosExtras', current.map((el: any) => (el.id === id ? { ...el, [field]: value } : el)));
  };

  return (
    <BriefingFieldProvider
      value={{
        formData,
        updateFormData,
        isTemplateBuilder: !!isTemplateBuilder,
        readOnly: !!readOnly,
        isItemHidden,
        toggleHiddenItem,
      }}
    >
      <CardColumns breakpoint="lg" className="pb-24">
        {/* 1. Elementos fixos — um card por elemento, direto na grade */}
        {ELEMENTOS_ESTETICOS.map((el) => (
          <ElementoEsteticoCard key={el.id} id={el.id} placeholder={el.placeholder} />
        ))}

        {/* 2. Elementos adicionais */}
        <CardColumnsItem size="lg">
        <BuilderCardWrapper
          isTemplateBuilder={isTemplateBuilder}
          isVisible={(visibility.identidadeEstetica as any)['elementosAdicionais']}
          label="Elementos Adicionais"
          onToggle={() => onToggleVisibility && onToggleVisibility('identidadeEstetica', 'elementosAdicionais')}
        >
          <ElementosAdicionaisCard
            elementos={estetica.elementosExtras || []}
            onUpdateElemento={updateElemento}
            onRemoveElemento={removeElemento}
            addCard={
              <UniversalAddCard
                isShowing={showAddElement}
                inputValue={newElementName}
                onToggle={() => setShowAddElement(!showAddElement)}
                onChange={setNewElementName}
                onAdd={addElemento}
                onCancel={() => {
                  setShowAddElement(false);
                  setNewElementName('');
                }}
                buttonText="Adicionar elemento"
                inputLabel="Nome do elemento"
                placeholder="Ex.: papel de parede, painel ripado…"
                confirmButtonText="Criar elemento"
              />
            }
          />
        </BuilderCardWrapper>
        </CardColumnsItem>

        {/* 3. Observações gerais */}
        <CardColumnsItem size="md">
        <BuilderCardWrapper
          isTemplateBuilder={isTemplateBuilder}
          isVisible={(visibility.identidadeEstetica as any)['observacoes']}
          label="Observações Gerais"
          onToggle={() => onToggleVisibility && onToggleVisibility('identidadeEstetica', 'observacoes')}
        >
          <ObservacoesEsteticaCard />
        </BuilderCardWrapper>
        </CardColumnsItem>
      </CardColumns>
    </BriefingFieldProvider>
  );
};

export default BriefingIdentidadeEsteticaForm;
