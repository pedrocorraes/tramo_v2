import React from 'react';
import { DoorOpen } from 'lucide-react';
import { FieldCard, Group, Check, Choice, TextField, Measure, CustomItems, Notes, useBriefingField } from '../kit/index.ts';
import { labelFor as t } from '../../../utils/briefingLabels.ts';
import { hasBriefingValue } from '../../../utils/briefingCompat.ts';

const P = 'fachada.portaEntrada';
const MATERIAIS = [{ key: 'madeira', label: 'Madeira maciça' }, 'aluminio', 'vidro', 'acm', 'acoCorten', 'ferro'];
const CONFIGURACOES = ['simples', 'dupla', 'pivotante', 'painelLateral', 'bandeiraSuperior'];

const anyCustom = (items: any) => Array.isArray(items) && items.some((i: any) => i && i.ativo !== false);

const PortaEntradaCard: React.FC = () => {
  const f = useBriefingField();
  const v = f.read(P) || {};
  return (
  <FieldCard title="Porta de entrada principal" icon={<DoorOpen size={18} />} collapsible={false}>
    <Group label="Material da porta" path={`${P}.blocoMateriais`} filled={hasBriefingValue(v.materiais) || anyCustom(v.customMaterials)}>
      {MATERIAIS.map((m) => {
        const key = typeof m === 'string' ? m : m.key;
        const label = typeof m === 'string' ? t(m) : m.label;
        return <Check key={key} label={label} path={`${P}.materiais.${key}`} />;
      })}
      <CustomItems path={`${P}.customMaterials`} />
    </Group>
    <Group label="Configuração e abertura" path={`${P}.blocoConfig`} filled={hasBriefingValue(v.configuracao) || anyCustom(v.customConfig)}>
      {CONFIGURACOES.map((key) => (
        <Check key={key} label={t(key)} path={`${P}.configuracao.${key}`} />
      ))}
      <CustomItems path={`${P}.customConfig`} />
    </Group>
    <Group label="Dimensões e acessórios" path={`${P}.blocoDetalhes`} filled={['portaAltura', 'portaLargura', 'portaFechadura', 'portaPuxador'].some((k) => !!f.read(`fachada.${k}`))}>
      <Measure label="Altura" path="fachada.portaAltura" hiddenPath={`${P}.blocoDetalhes`} unit="m" placeholder="2,40" compatUnit />
      <Measure label="Largura" path="fachada.portaLargura" hiddenPath={`${P}.blocoDetalhes`} unit="m" placeholder="1,20" compatUnit />
      <Choice
        label="Fechadura"
        path="fachada.portaFechadura"
        hiddenPath={`${P}.blocoDetalhes`}
        options={[
          { value: 'comum', label: 'Comum' },
          { value: 'eletronica', label: 'Eletrônica' },
        ]}
      />
      <TextField label="Puxador" path="fachada.portaPuxador" hiddenPath={`${P}.blocoDetalhes`} placeholder="Ex.: inox 1 m, cava…" widthClass="w-48" />
    </Group>
    <Notes path="fachada.observacoesPorta" hiddenPath={`${P}.observacoes`} placeholder="Outros detalhes sobre a porta de entrada…" />
  </FieldCard>
  );
};

export default React.memo(PortaEntradaCard);
