import React, { useState } from "react";
import { useCustomItems } from "../hooks/useCustomItems";
import { BriefingVisibility } from "../types/briefingVisibility";
import { BuilderCardWrapper } from "../components/briefing/BuilderCardWrapper";
import { BriefingFieldProvider, CardColumns, CardColumnsItem, FieldCardSize } from "../components/briefing/kit/index.ts";

import EstiloArquitetonicoCard from "../components/briefing/fachada/EstiloArquitetonicoCard";
import CoresMateriaisCard from "../components/briefing/fachada/CoresMateriaisCard";
import EsquadriasCard from "../components/briefing/fachada/EsquadriasCard";
import PortaEntradaCard from "../components/briefing/fachada/PortaEntradaCard";
import ElementosFachadaCard from "../components/briefing/fachada/ElementosFachadaCard";
import IluminacaoFachadaCard from "../components/briefing/fachada/IluminacaoFachadaCard";
import AmbientesCustomizadosCard from "../components/briefing/AmbientesCustomizadosCard";
import UniversalAddCard from "../components/briefing/UniversalAddCard";

interface BriefingFachadaFormProps {
  formData: any;
  updateFormData: (path: string, value: any) => void;
  visibility: BriefingVisibility;
  isTemplateBuilder?: boolean;
  readOnly?: boolean;
  onToggleVisibility?: (section: keyof BriefingVisibility, field: string) => void;
}

const BriefingFachadaForm: React.FC<BriefingFachadaFormProps> = ({
  formData,
  updateFormData,
  visibility,
  isTemplateBuilder,
  readOnly,
  onToggleVisibility,
}) => {
  const customItemsHook = useCustomItems({ updateFormData });
  const [showAddElement, setShowAddElement] = useState(false);
  const [newElementName, setNewElementName] = useState("");

  if (!formData || !formData.fachada) {
    return <div>Carregando...</div>;
  }

  const fachada = formData.fachada ?? {};
  const generateId = () => Date.now().toString(36) + Math.random().toString(36).substr(2);

  const toggleHiddenItem = (path: string) => {
    const currentHidden = formData.hiddenItems || [];
    const isHidden = currentHidden.includes(path);
    updateFormData("hiddenItems", isHidden ? currentHidden.filter((p: string) => p !== path) : [...currentHidden, path]);
  };
  const isItemHidden = (path: string) => (formData.hiddenItems || []).includes(path);

  // --- ELEMENTOS PERSONALIZADOS (elementosExtras) ---
  const addElemento = () => {
    if (!newElementName.trim()) return;
    const current = fachada.elementosExtras || [];
    updateFormData("fachada.elementosExtras", [
      ...current,
      { id: generateId(), nome: newElementName.trim(), customItems: [], observacoes: "", ativo: true },
    ]);
    setNewElementName("");
    setShowAddElement(false);
  };
  const removeElemento = (id: string) => {
    const current = fachada.elementosExtras || [];
    updateFormData("fachada.elementosExtras", current.filter((el: any) => el.id !== id));
  };
  const updateElemento = (id: string, field: string, value: any) => {
    const current = fachada.elementosExtras || [];
    updateFormData("fachada.elementosExtras", current.map((el: any) => (el.id === id ? { ...el, [field]: value } : el)));
  };

  const wrap = (field: string, label: string, component: React.ReactNode, size: FieldCardSize = "sm") => (
    <CardColumnsItem size={size}>
      <BuilderCardWrapper
        isTemplateBuilder={isTemplateBuilder}
        isVisible={(visibility.fachada as any)[field]}
        label={label}
        onToggle={() => onToggleVisibility && onToggleVisibility("fachada", field)}
      >
        {component}
      </BuilderCardWrapper>
    </CardColumnsItem>
  );

  return (
    <BriefingFieldProvider
      value={{
        formData,
        updateFormData,
        isTemplateBuilder: !!isTemplateBuilder,
        readOnly: !!readOnly,
        isItemHidden,
        toggleHiddenItem,
        customItemsHook,
      }}
    >
      <CardColumns breakpoint="lg" className="pb-24">
        {wrap("estilo", "Estilo Arquitetônico", <EstiloArquitetonicoCard />, "md")}
        {wrap("coresMateriais", "Cores e Materiais", <CoresMateriaisCard />)}
        {wrap("esquadrias", "Esquadrias", <EsquadriasCard />, "md")}
        {wrap("portaEntrada", "Porta de Entrada", <PortaEntradaCard />)}
        {wrap("elementosFachada", "Elementos da Fachada", <ElementosFachadaCard />, "md")}
        {wrap("iluminacao", "Iluminação", <IluminacaoFachadaCard />)}

        {wrap(
          "elementosExtras",
          "Elementos Personalizados",
          <AmbientesCustomizadosCard
            ambientes={fachada.elementosExtras || []}
            updateCustomEnvironment={updateElemento}
            removeCustomEnvironment={removeElemento}
            sectionKey="fachada"
            itemLabel="Nome do elemento"
            placeholderText="Detalhes sobre este elemento…"
            addCard={
              <UniversalAddCard
                isShowing={showAddElement}
                inputValue={newElementName}
                onToggle={() => setShowAddElement(!showAddElement)}
                onChange={setNewElementName}
                onAdd={addElemento}
                onCancel={() => {
                  setShowAddElement(false);
                  setNewElementName("");
                }}
                buttonText="Adicionar elemento"
                inputLabel="Novo elemento personalizado"
                placeholder="Ex.: fonte, painel solar…"
                confirmButtonText="Criar elemento"
              />
            }
          />,
          "lg",
        )}
      </CardColumns>
    </BriefingFieldProvider>
  );
};

export default BriefingFachadaForm;
