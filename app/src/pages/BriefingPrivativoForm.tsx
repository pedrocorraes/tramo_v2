import React, { useState } from 'react';
import { PlusSquare } from 'lucide-react';
import { useCustomItems } from '../hooks/useCustomItems';
import { BriefingVisibility } from '../types/briefingVisibility';
import { BuilderCardWrapper } from '../components/briefing/BuilderCardWrapper';
import { BriefingFieldProvider, CardColumns, CardColumnsItem, FieldCardSize } from '../components/briefing/kit/index.ts';
import { EMPTY_JA_POSSUI, JA_POSSUI_KEY, toggleJaPossuiMap } from '../utils/briefingItems.ts';

import MezaninoCard from '../components/briefing/privativo/MezaninoCard';
import EstarIntimoCard from '../components/briefing/privativo/EstarIntimoCard';
import RoupeiroCard from '../components/briefing/privativo/RoupeiroCard';
import BanheiroMasterCard from '../components/briefing/privativo/BanheiroMasterCard';
import SuiteMasterCard from '../components/briefing/privativo/SuiteMasterCard';
import DormitoriosAdicionaisCard, { DORMITORIO_MODELO_PATH } from '../components/briefing/privativo/DormitoriosAdicionaisCard';
import KitBanheiroCard from '../components/briefing/privativo/KitBanheiroCard';
import { DORMITORIO_MODELO_ID, newDormitorioFromModel } from '../utils/briefingTemplateData.ts';
import AmbientesCustomizadosCard from '../components/briefing/AmbientesCustomizadosCard';
import UniversalAddCard from '../components/briefing/UniversalAddCard';

interface BriefingPrivativoFormProps {
  formData: any;
  updateFormData: (path: string, value: any) => void;
  visibility: BriefingVisibility;
  isTemplateBuilder?: boolean;
  readOnly?: boolean;
  onToggleVisibility?: (section: keyof BriefingVisibility, field: string) => void;
}

const BriefingPrivativoForm: React.FC<BriefingPrivativoFormProps> = ({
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

  if (!formData || !formData.privativo) {
    return <div>Carregando...</div>;
  }

  const generateId = () => Date.now().toString(36) + Math.random().toString(36).substr(2);

  const toggleHiddenItem = (path: string) => {
    const currentHidden = formData.hiddenItems || [];
    const isHidden = currentHidden.includes(path);
    updateFormData('hiddenItems', isHidden ? currentHidden.filter((p: string) => p !== path) : [...currentHidden, path]);
  };
  const isItemHidden = (path: string) => (formData.hiddenItems || []).includes(path);

  // --- DORMITÓRIOS ---
  const addDormitorio = () => {
    const newDormitorio = {
      id: generateId(),
      nomeDormitorio: 'Novo Dormitório',
      pavimento: '',
      cama: { ativo: false, tipo: '', outrasInformacoes: '' },
      varanda: { ativa: false, observacoes: '' },
      closet: { ativo: false, layoutPortas: '', ilhaCentral: false, sapateira: false, espelhoCorpoInteiro: false, penteadeira: false, customItems: [], observacoes: '' },
      banheiro: { ativo: false, cuba: { ativo: false, quantidade: 1 }, vaso: { ativo: false, quantidade: 1, cabineReservada: false }, chuveiro: { ativo: false, quantidade: 1 }, aguaQuente: { cuba: false, duchaHigienica: false }, bide: false, hidromassagem: false, banheiraImersao: false, customItems: [], observacoes: '' },
      tv: { ativo: false, tamanho: '' },
      movelApoioTv: false,
      guardaRoupa: false,
      escrivaninha: false,
      penteadeira: false,
      comoda: false,
      poltronaLeitura: false,
      poltronaAmamentacao: false,
      trocador: false,
      camaAuxiliar: false,
      sofa: false,
      recamier: false,
      chaise: false,
      banco: false,
      estanteBrinquedos: false,
      estanteLivros: false,
      arCondicionado: false,
      ventiladorTeto: false,
      customItems: [],
      observacoes: '',
    };
    // Item 300 (R4-33): o dormitório novo parte do dormitório-modelo do modelo
    updateFormData('privativo.dormitoriosAdicionais', [
      ...(formData.privativo.dormitoriosAdicionais || []),
      newDormitorioFromModel(newDormitorio, formData.privativo.dormitorioModelo),
    ]);
  };
  const removeDormitorio = (dormitorioId: string) => {
    updateFormData(
      'privativo.dormitoriosAdicionais',
      (formData.privativo.dormitoriosAdicionais || []).filter((d: any) => d.id !== dormitorioId),
    );
  };

  // --- AMBIENTES PERSONALIZADOS ---
  const addCustomEnvironment = () => {
    if (!newEnvironmentName.trim()) return;
    const current = formData.privativo?.ambientesCustomizados || [];
    updateFormData('privativo.ambientesCustomizados', [
      ...current,
      { id: generateId(), nome: newEnvironmentName.trim(), customItems: [], observacoes: '', ativo: false },
    ]);
    setNewEnvironmentName('');
    setShowAddEnvironment(false);
  };
  const removeCustomEnvironment = (environmentId: string) => {
    const current = formData.privativo?.ambientesCustomizados || [];
    updateFormData('privativo.ambientesCustomizados', current.filter((env: any) => env.id !== environmentId));
  };
  const updateCustomEnvironment = (environmentId: string, field: string, value: any) => {
    const current = formData.privativo?.ambientesCustomizados || [];
    updateFormData(
      'privativo.ambientesCustomizados',
      current.map((env: any) => (env.id === environmentId ? { ...env, [field]: value } : env)),
    );
  };

  const wrap = (field: string, label: string, component: React.ReactNode, size: FieldCardSize = 'sm') => (
    <CardColumnsItem size={size}>
      <BuilderCardWrapper
        isTemplateBuilder={isTemplateBuilder}
        isVisible={(visibility.privativo as any)[field]}
        label={label}
        onToggle={() => onToggleVisibility && onToggleVisibility('privativo', field)}
      >
        {component}
      </BuilderCardWrapper>
    </CardColumnsItem>
  );

  // No construtor, o dormitório-modelo (Item 300, R4-33: guardado em privativo.dormitorioModelo, não na lista; os
  // modelos antigos o tinham como 1º dormitório da lista, com o id "template-mock")
  const legacyModel = (formData.privativo.dormitoriosAdicionais || []).find((d: any) => d?.id === DORMITORIO_MODELO_ID);
  const dormitoriosData = isTemplateBuilder
    ? [{ ...(formData.privativo.dormitorioModelo || legacyModel || {}), id: DORMITORIO_MODELO_ID, nomeDormitorio: 'Dormitório Modelo', pavimento: '' }]
    : formData.privativo.dormitoriosAdicionais || [];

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
        {wrap('mezanino', 'Mezanino', <MezaninoCard />)}
        {wrap('estarIntimo', 'Estar Íntimo', <EstarIntimoCard />)}
        {wrap('rouparia', 'Rouparia', <RoupeiroCard />)}
        {wrap('banheiro', 'Banheiro Privativo', <BanheiroMasterCard />, 'md')}
        {/* Item 302 (Parte 5): o kit banheiro é do MODELO — só no construtor; o briefing recebe a cópia ao nascer */}
        {isTemplateBuilder && (
          <CardColumnsItem size="md">
            <KitBanheiroCard />
          </CardColumnsItem>
        )}
        {wrap('suitePrincipal', 'Suíte Principal', <SuiteMasterCard />, 'lg')}
        {wrap(
          'dormitoriosAdicionais',
          'Dormitórios Adicionais',
          <div className="space-y-4">
            <DormitoriosAdicionaisCard
              dormitorios={dormitoriosData}
              onRemoveDormitorio={removeDormitorio}
              modelPath={isTemplateBuilder ? DORMITORIO_MODELO_PATH : undefined}
            />
            {!isTemplateBuilder && !readOnly && (
              <button
                type="button"
                onClick={addDormitorio}
                className="group flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-gray-300 py-3 text-sm font-medium text-gray-500 transition-colors hover:border-primary-400 hover:bg-primary-50/40 hover:text-primary-700"
              >
                <PlusSquare size={18} /> Adicionar dormitório
              </button>
            )}
          </div>,
          'lg',
        )}
        {wrap(
          'ambientesCustomizados',
          'Ambientes Customizados',
          <AmbientesCustomizadosCard
            ambientes={formData.privativo.ambientesCustomizados || []}
            updateCustomEnvironment={updateCustomEnvironment}
            removeCustomEnvironment={removeCustomEnvironment}
            sectionKey="privativo"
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
                placeholder="Ex.: Sala de jogos, Ateliê…"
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

export default BriefingPrivativoForm;
