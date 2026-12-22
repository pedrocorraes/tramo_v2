import React, { useState } from "react";
import { useCustomItems } from "../hooks/useCustomItems";
import { BriefingVisibility } from "../types/briefingVisibility";
import { BuilderCardWrapper } from "../components/briefing/BuilderCardWrapper";
import { BriefingFieldProvider, CardColumns, CardColumnsItem, FieldCardSize } from "../components/briefing/kit/index.ts";
import { EMPTY_JA_POSSUI, JA_POSSUI_KEY, toggleJaPossuiMap } from "../utils/briefingItems.ts";

import GaragemCard from "../components/briefing/servico/GaragemCard";
import DepositoCard from "../components/briefing/servico/DepositoCard";
import LavanderiaCard from "../components/briefing/servico/LavanderiaCard";
import CozinhaCard from "../components/briefing/servico/CozinhaCard";
import DespensaCard from "../components/briefing/servico/DespensaCard";
import PatioServicoCard from "../components/briefing/servico/PatioServicoCard";
import DependenciaServicoCard from "../components/briefing/servico/DependenciaServicoCard";
import AmbientesCustomizadosCard from "../components/briefing/AmbientesCustomizadosCard";
import UniversalAddCard from "../components/briefing/UniversalAddCard";

interface BriefingServicoFormProps {
  formData: any;
  updateFormData: (path: string, value: any) => void;
  visibility: BriefingVisibility;
  isTemplateBuilder?: boolean;
  readOnly?: boolean;
  onToggleVisibility?: (section: keyof BriefingVisibility, field: string) => void;
}

const BriefingServicoForm: React.FC<BriefingServicoFormProps> = ({
  formData,
  updateFormData,
  visibility,
  isTemplateBuilder,
  readOnly,
  onToggleVisibility,
}) => {
  const customItemsHook = useCustomItems({ updateFormData });
  const [showAddEnvironment, setShowAddEnvironment] = useState(false);
  const [newEnvironmentName, setNewEnvironmentName] = useState("");

  const generateId = () => "custom_" + Date.now() + "_" + Math.random().toString(36).substr(2, 9);

  // --- OCULTAR ITENS (construtor de modelo) ---
  const toggleHiddenItem = (path: string) => {
    const currentHidden = formData.hiddenItems || [];
    const isHidden = currentHidden.includes(path);
    updateFormData(
      "hiddenItems",
      isHidden ? currentHidden.filter((p: string) => p !== path) : [...currentHidden, path],
    );
  };
  const isItemHidden = (path: string) => (formData.hiddenItems || []).includes(path);

  // --- AMBIENTES PERSONALIZADOS ---
  const addCustomEnvironment = () => {
    if (!newEnvironmentName.trim()) return;
    const newEnvironment = {
      id: generateId(),
      nome: newEnvironmentName.trim(),
      itens: [],
      observacoes: "",
      customItems: [],
      ativo: false,
    };
    const current = formData.servico?.ambientesCustomizados || [];
    updateFormData("servico.ambientesCustomizados", [...current, newEnvironment]);
    setNewEnvironmentName("");
    setShowAddEnvironment(false);
  };
  const removeCustomEnvironment = (id: string) => {
    const current = formData.servico?.ambientesCustomizados || [];
    updateFormData("servico.ambientesCustomizados", current.filter((env: any) => env.id !== id));
  };
  const updateCustomEnvironment = (id: string, field: string, value: any) => {
    const current = formData.servico?.ambientesCustomizados || [];
    updateFormData(
      "servico.ambientesCustomizados",
      current.map((env: any) => (env.id === id ? { ...env, [field]: value } : env)),
    );
  };

  const wrap = (field: string, label: string, component: React.ReactNode, size: FieldCardSize = "sm") => (
    <CardColumnsItem size={size}>
      <BuilderCardWrapper
        isTemplateBuilder={isTemplateBuilder}
        isVisible={(visibility.servico as any)[field]}
        label={label}
        onToggle={() => onToggleVisibility && onToggleVisibility("servico", field)}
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
        // Item 302 (Parte 3): o "já possui" vive na raiz do briefing (data.jaPossui) — dono: o formulário
        jaPossui: formData.jaPossui || EMPTY_JA_POSSUI,
        toggleJaPossui: (chave: string) => updateFormData(JA_POSSUI_KEY, toggleJaPossuiMap(formData.jaPossui, chave)),
      }}
    >
      <CardColumns breakpoint="lg" className="pb-24">
        {wrap("garagem", "Garagem", <GaragemCard />)}
        {wrap("deposito", "Depósito", <DepositoCard />)}
        {wrap("lavanderia", "Lavanderia", <LavanderiaCard />, "md")}
        {wrap("cozinha", "Cozinha", <CozinhaCard />, "lg")}
        {wrap("despensa", "Despensa", <DespensaCard />)}
        {wrap("patioServico", "Pátio de Serviço", <PatioServicoCard />)}
        {wrap("dependenciaServico", "Dependência de Serviço", <DependenciaServicoCard />)}
        {wrap(
          "ambientesCustomizados",
          "Ambientes Customizados",
          <AmbientesCustomizadosCard
            ambientes={formData?.servico?.ambientesCustomizados || []}
            updateCustomEnvironment={updateCustomEnvironment}
            removeCustomEnvironment={removeCustomEnvironment}
            sectionKey="servico"
            itemLabel="Nome do ambiente"
            placeholderText="Detalhes sobre este ambiente…"
            addCard={
              <UniversalAddCard
                isShowing={showAddEnvironment}
                inputValue={newEnvironmentName}
                onToggle={() => setShowAddEnvironment(!showAddEnvironment)}
                onChange={setNewEnvironmentName}
                onAdd={addCustomEnvironment}
                onCancel={() => {
                  setShowAddEnvironment(false);
                  setNewEnvironmentName("");
                }}
                buttonText="Adicionar ambiente"
                inputLabel="Novo ambiente personalizado"
                placeholder="Ex.: Ateliê, Oficina…"
                confirmButtonText="Criar ambiente"
              />
            }
          />,
          "lg",
        )}
      </CardColumns>
    </BriefingFieldProvider>
  );
};

export default BriefingServicoForm;
