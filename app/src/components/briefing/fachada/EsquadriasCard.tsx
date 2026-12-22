import React from 'react';
import { Square } from 'lucide-react';
import { FieldCard, Group, Check, TextField, Measure, CustomItems, Notes, useBriefingField } from '../kit/index.ts';
import { labelFor as t } from '../../../utils/briefingLabels.ts';
import { hasBriefingValue } from '../../../utils/briefingCompat.ts';

const P = 'fachada.esquadrias';
const MATERIAIS = ['madeira', 'aluminio', 'pvc', { key: 'vidro', label: 'Vidro temperado' }, 'ferro'];
const TIPOS = ['correr', 'abrir', 'pivotante', 'basculante', 'guilhotina', 'fixa', 'maximar', 'camarao'];

const anyCustom = (items: any) => Array.isArray(items) && items.some((i: any) => i && i.ativo !== false);

const EsquadriasCard: React.FC = () => {
  const f = useBriefingField();
  const v = f.read(P) || {};
  return (
  <FieldCard title="Esquadrias (janelas e aberturas)" icon={<Square size={18} />} size="md" collapsible={false}>
    <Group label="Materiais e acabamentos" path={`${P}.blocoMateriais`} filled={hasBriefingValue(v.material) || anyCustom(v.customMaterials) || !!f.read('fachada.esquadriasCor')}>
      {MATERIAIS.map((m) => {
        const key = typeof m === 'string' ? m : m.key;
        const label = typeof m === 'string' ? t(m) : m.label;
        return <Check key={key} label={label} path={`${P}.material.${key}`} />;
      })}
      <CustomItems path={`${P}.customMaterials`} />
      <TextField label="Cor predominante" path="fachada.esquadriasCor" hiddenPath={`${P}.cor`} placeholder="Ex.: preto fosco, branco, natural…" widthClass="w-56" className="basis-full" />
    </Group>
    <Group label="Tipos de abertura preferidos" path={`${P}.blocoTipos`} filled={hasBriefingValue(v.tipo) || anyCustom(v.customTypes)}>
      {TIPOS.map((key) => (
        <Check key={key} label={t(key)} path={`${P}.tipo.${key}`} />
      ))}
      <CustomItems path={`${P}.customTypes`} />
    </Group>
    <Group label="Alturas e peitoril" path={`${P}.blocoAlturas`} filled={['alturaPadraoJanela', 'alturaPeitorilJanela', 'alturaPeitorilBascula', 'peitorilBaixo', 'peitorilVidro'].some((k) => !!f.read(`fachada.${k}`))}>
      <Measure label="Altura padrão (topo)" path="fachada.alturaPadraoJanela" hiddenPath={`${P}.blocoAlturas`} unit="m" placeholder="2,10" compatUnit />
      <Measure label="Peitoril (janela)" path="fachada.alturaPeitorilJanela" hiddenPath={`${P}.blocoAlturas`} unit="m" placeholder="1,10" compatUnit />
      <Measure label="Peitoril (báscula)" path="fachada.alturaPeitorilBascula" hiddenPath={`${P}.blocoAlturas`} unit="m" placeholder="1,60" compatUnit />
      <Check label="Preferência por peitoril baixo" path="fachada.peitorilBaixo" hiddenPath={`${P}.blocoAlturas`} />
      <Check label={t('peitorilVidro')} path="fachada.peitorilVidro" hiddenPath={`${P}.blocoAlturas`} />
    </Group>
    <Notes path="fachada.observacoesEsquadrias" hiddenPath={`${P}.observacoes`} placeholder="Outros detalhes sobre as esquadrias…" />
  </FieldCard>
  );
};

export default React.memo(EsquadriasCard);
