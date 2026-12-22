import React, { useState } from 'react';
import { useCustomItems } from '../hooks/useCustomItems';
import { BriefingVisibility } from '../types/briefingVisibility';
import { BuilderCardWrapper } from '../components/briefing/BuilderCardWrapper';
import { BriefingFieldProvider, CardColumns, CardColumnsItem, FieldCardSize } from '../components/briefing/kit/index.ts';
import { EMPTY_JA_POSSUI, JA_POSSUI_KEY, toggleJaPossuiMap } from '../utils/briefingItems.ts';

import HallEntradaCard from '../components/briefing/social/HallEntradaCard';
import SalaEstarCard from '../components/briefing/social/SalaEstarCard';
import SalaJantarCard from '../components/briefing/social/SalaJantarCard';
import HomeTheaterCard from '../components/briefing/social/HomeTheaterCard';
import EscritorioCard from '../components/briefing/social/EscritorioCard';
import BanheiroSocialCard from '../components/briefing/social/BanheiroSocialCard';
import EscadaCard from '../components/briefing/social/EscadaCard';
import AreaGourmetCard from '../components/briefing/social/AreaGourmetCard';
import AreaLazerCard from '../components/briefing/social/AreaLazerCard';
import AmbientesCustomizadosCard from '../components/briefing/AmbientesCustomizadosCard';
import UniversalAddCard from '../components/briefing/UniversalAddCard';

interface BriefingSocialFormProps {
  formData: any;
  updateFormData: (path: string, value: any) => void;
  visibility: BriefingVisibility;
  isTemplateBuilder?: boolean;
  readOnly?: boolean;
  onToggleVisibility?: (section: keyof BriefingVisibility, field: string) => void;
}

const BriefingSocialForm: React.FC<BriefingSocialFormProps> = ({
  formData,
  updateFormData,
  visibility,
  isTemplateBuilder,
  readOnly,
  onToggleVisibility,
}) => {
  const customItemsHook = useCustomItems({ updateFormData });
  const [showAddEnvironment, setShowAddEnvironment] = useState(false);
  const [newEnvironmentName, setNewEnvironmentName] = useState('');

  if (!formData || !formData.social) {
    return <div>Carregando...</div>;
  }

  const generateId = () => `custom_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  const toggleHiddenItem = (path: string) => {
    const currentHidden = formData.hiddenItems || [];
    const isHidden = currentHidden.includes(path);
    updateFormData('hiddenItems', isHidden ? currentHidden.filter((p: string) => p !== path) : [...currentHidden, path]);
  };
  const isItemHidden = (path: string) => (formData.hiddenItems || []).includes(path);

  const addCustomEnvironment = () => {
    if (!newEnvironmentName.trim()) return;
    const current = formData.social.ambientesCustomizados || [];
    updateFormData('social.ambientesCustomizados', [
      ...current,
      { id: generateId(), nome: newEnvironmentName, itens: [], observacoes: '', customItems: [], ativo: false },
    ]);
    setNewEnvironmentName('');
    setShowAddEnvironment(false);
  };
  const removeCustomEnvironment = (environmentId: string) => {
    const current = formData.social.ambientesCustomizados || [];
    updateFormData('social.ambientesCustomizados', current.filter((env: any) => env.id !== environmentId));
  };
  const updateCustomEnvironment = (environmentId: string, field: string, value: any) => {
    const current = formData.social.ambientesCustomizados || [];
    updateFormData(
      'social.ambientesCustomizados',
      current.map((env: any) => (env.id === environmentId ? { ...env, [field]: value } : env)),
    );
  };

  const wrap = (field: string, label: string, component: React.ReactNode, size: FieldCardSize = 'sm') => (
    <CardColumnsItem size={size}>
      <BuilderCardWrapper
        isTemplateBuilder={isTemplateBuilder}
        isVisible={(visibility.social as any)[field]}
        label={label}
        onToggle={() => onToggleVisibility && onToggleVisibility('social', field)}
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
        {wrap('hallEntrada', 'Hall de Entrada', <HallEntradaCard />)}
        {wrap('salaEstar', 'Sala de Estar', <SalaEstarCard />)}
        {wrap('salaJantar', 'Sala de Jantar', <SalaJantarCard />)}
        {wrap('homeTheater', 'Home Theater', <HomeTheaterCard />)}
        {wrap('escritorio', 'Escritório', <EscritorioCard />)}
        {wrap('banheiroSocial', 'Banheiro Social', <BanheiroSocialCard />, 'md')}
        {wrap('escada', 'Escada', <EscadaCard />, 'md')}
        {wrap('gourmet', 'Área Gourmet', <AreaGourmetCard />, 'lg')}
        {wrap('areaLazer', 'Área de Lazer', <AreaLazerCard />, 'md')}
        {wrap(
          'ambientesCustomizados',
          'Ambientes Customizados',
          <AmbientesCustomizadosCard
            ambientes={formData.social.ambientesCustomizados || []}
            updateCustomEnvironment={updateCustomEnvironment}
            removeCustomEnvironment={removeCustomEnvironment}
            sectionKey="social"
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
                  setNewEnvironmentName('');
                }}
                buttonText="Adicionar ambiente"
                inputLabel="Novo ambiente personalizado"
                placeholder="Ex.: Ateliê, Sala de música…"
                confirmButtonText="Criar ambiente"
              />
            }
          />,
          'lg',
        )}
      </CardColumns>
    </BriefingFieldProvider>
  );
};

export default BriefingSocialForm;
