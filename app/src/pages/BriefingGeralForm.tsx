import React, { useState } from "react";
import { useCustomItems } from "../hooks/useCustomItems";
import { BriefingVisibility } from "../types/briefingVisibility";
import { BuilderCardWrapper } from "../components/briefing/BuilderCardWrapper";
import { BriefingFieldProvider, CardColumns, CardColumnsItem, FieldCardSize } from "../components/briefing/kit/index.ts";

import TerrenoCard from "../components/briefing/geral/TerrenoCard";
import ProjetoInfoCard from "../components/briefing/geral/ProjetoInfoCard";
import NiveisCard from "../components/briefing/geral/NiveisCard";
import InstalacoesCard from "../components/briefing/geral/InstalacoesCard.tsx";
import AquecimentoCard from "../components/briefing/geral/AquecimentoCard";
import ClimatizacaoCard from "../components/briefing/geral/ClimatizacaoCard";
import ElementosTecnicosCard from "../components/briefing/geral/ElementosTecnicosCard";
import AutomacaoCard from "../components/briefing/geral/AutomacaoCard";
import ObservacoesCard from "../components/briefing/geral/ObservacoesCard";
import AmbientesCustomizadosCard from "../components/briefing/AmbientesCustomizadosCard";
import UniversalAddCard from "../components/briefing/UniversalAddCard";

interface BriefingGeralFormProps {
  formData: any;
  updateFormData: (path: string, value: any) => void;
  visibility: BriefingVisibility;
  isTemplateBuilder?: boolean;
  readOnly?: boolean;
  onToggleVisibility?: (section: keyof BriefingVisibility, field: string) => void;
}

const BriefingGeralForm: React.FC<BriefingGeralFormProps> = ({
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

  if (!formData || !formData.geral) {
    return <div>Carregando...</div>;
  }

  const geral = formData.geral ?? {};
  const generateId = () => Date.now().toString(36) + Math.random().toString(36).substr(2);

  const toggleHiddenItem = (path: string) => {
    const currentHidden = formData.hiddenItems || [];
    const isHidden = currentHidden.includes(path);
    updateFormData("hiddenItems", isHidden ? currentHidden.filter((p: string) => p !== path) : [...currentHidden, path]);
  };
  const isItemHidden = (path: string) => (formData.hiddenItems || []).includes(path);

  // --- NECESSIDADES ESPECÍFICAS (elementosExtras) ---
  const addElemento = () => {
    if (!newElementName.trim()) return;
    const current = geral.elementosExtras || [];
    updateFormData("geral.elementosExtras", [
      ...current,
      { id: generateId(), nome: newElementName.trim(), customItems: [], observacoes: "", ativo: true },
    ]);
    setNewElementName("");
    setShowAddElement(false);
  };
  const removeElemento = (id: string) => {
    const current = geral.elementosExtras || [];
    updateFormData("geral.elementosExtras", current.filter((el: any) => el.id !== id));
  };
  const updateElemento = (id: string, field: string, value: any) => {
    const current = geral.elementosExtras || [];
    updateFormData("geral.elementosExtras", current.map((el: any) => (el.id === id ? { ...el, [field]: value } : el)));
  };

  const wrap = (field: string, label: string, component: React.ReactNode, size: FieldCardSize = "sm") => (
    <CardColumnsItem size={size}>
      <BuilderCardWrapper
        isTemplateBuilder={isTemplateBuilder}
        isVisible={(visibility.geral as any)[field]}
        label={label}
        onToggle={() => onToggleVisibility && onToggleVisibility("geral", field)}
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
        {wrap("terreno", "Dados do Terreno", <TerrenoCard />, "md")}
        {wrap("projetoInfo", "Informações do Projeto", <ProjetoInfoCard />)}
        {wrap("niveis", "Níveis da Construção", <NiveisCard />)}
        {/* BUG-2.5: entre Níveis e Aquecimento */}
        {wrap("instalacoes", "Instalações e Infraestrutura", <InstalacoesCard />, "md")}
        {wrap("aquecimento", "Sistema de Aquecimento", <AquecimentoCard />)}
        {wrap("climatizacao", "Climatização", <ClimatizacaoCard />)}
        {wrap("automacao", "Automação Residencial", <AutomacaoCard />, "md")}
        {wrap("elementosTecnicos", "Elementos Técnicos", <ElementosTecnicosCard />)}
        {wrap("observacoes", "Observações Gerais", <ObservacoesCard />)}

        {wrap(
          "elementosExtras",
          "Necessidades Específicas",
          <AmbientesCustomizadosCard
            ambientes={geral.elementosExtras || []}
            updateCustomEnvironment={updateElemento}
            removeCustomEnvironment={removeElemento}
            sectionKey="geral"
            itemLabel="Nome da necessidade"
            placeholderText="Detalhes sobre esta necessidade…"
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
                buttonText="Adicionar necessidade"
                inputLabel="Nova necessidade específica"
                placeholder="Ex.: Elevador, Acessibilidade, Segurança…"
                confirmButtonText="Criar"
              />
            }
          />,
          "lg",
        )}
      </CardColumns>
    </BriefingFieldProvider>
  );
};

export default BriefingGeralForm;
