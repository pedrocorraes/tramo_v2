import React from 'react';
import { Cpu, AlertCircle } from 'lucide-react';
import { FieldCard, Group, Check, Choice, SelectField, CustomItems, Notes, useBriefingField } from '../kit/index.ts';
import { labelFor as t } from '../../../utils/briefingLabels.ts';
import { hasBriefingValue } from '../../../utils/briefingCompat.ts';

const P = 'geral.automacao';

const NIVEIS = [
  { value: 'nenhuma', label: 'Nenhuma (instalação tradicional)' },
  { value: 'basica', label: 'Básica (dispositivos Wi-Fi / assistente de voz)' },
  { value: 'intermediaria', label: 'Intermediária (interruptores inteligentes / sistema sem fio)' },
  { value: 'completa', label: 'Completa / profissional (automação centralizada cabeada)' },
];
const ECOSSISTEMAS = [
  { value: 'homekit', label: 'Apple HomeKit' },
  { value: 'alexa', label: 'Amazon Alexa' },
  { value: 'google', label: 'Google Home' },
  { value: 'indefinido', label: 'Não definido' },
];
const ITENS: { key: string; label: string; items: string[] }[] = [
  { key: 'iluminacao', label: 'Iluminação', items: ['onOffSimples', 'dimerizacao', 'cenasIluminacao', 'sensoresPresenca'] },
  { key: 'controleSolar', label: 'Controle solar', items: ['cortinasMotorizadas', 'persianasMotorizadas', 'toldosExternos'] },
  { key: 'climatizacao', label: 'Climatização', items: ['arCondicionadoIntegrado', 'pisoAquecido', 'toalheiroTermico'] },
  { key: 'audioVideo', label: 'Áudio e vídeo', items: ['homeTheaterIntegrado', 'somAmbiente', 'liftTvProjetor'] },
  { key: 'seguranca', label: 'Segurança', items: ['fechaduraDigital', 'videoPorteiro', 'cftv', 'sensoresAbertura'] },
  { key: 'areaExterna', label: 'Área externa', items: ['irrigacaoAutomatizada', 'piscina', 'aspiracaoCentral'] },
];

const AutomacaoCard: React.FC = () => {
  const f = useBriefingField();
  const automacao = f.read(P) || {};
  return (
    <FieldCard
      title="Tecnologia e automação"
      icon={<Cpu size={18} />}
      size="md"
      active={!!automacao.ativo}
      onToggleActive={(c) => f.updateFormData(`${P}.ativo`, c)}
      value={automacao}
    >
      <SelectField label="Nível de automação" path={`${P}.nivelAutomacao`} options={NIVEIS} widthClass="w-full sm:w-96" />
      {automacao.nivelAutomacao === 'completa' && (
        <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
          <AlertCircle size={16} className="shrink-0 text-amber-600" />
          <span>
            <strong>Requisitos:</strong> quadro de automação dedicado e espaço para rack técnico.
          </span>
        </div>
      )}

      {ITENS.map((grupo) => (
        <Group key={grupo.key} label={grupo.label} path={`${P}.itensAutomacao.${grupo.key}`} filled={hasBriefingValue(automacao.itensAutomacao?.[grupo.key])}>
          {grupo.items.map((key) => (
            <Check key={key} label={t(key)} path={`${P}.itensAutomacao.${grupo.key}.${key}`} />
          ))}
        </Group>
      ))}

      <Group label="Outros itens" filled={(automacao.customItems || []).some((i: any) => i && i.ativo !== false)}>
        <CustomItems path={`${P}.customItems`} />
      </Group>

      <Group label="Formas de controle" path={`${P}.formasControle`} filled={hasBriefingValue(automacao.formasControle)}>
        {['aplicativoCelular', 'comandoVoz', 'interruptoresKeypads', 'tabletsParede'].map((key) => (
          <Check key={key} label={t(key)} path={`${P}.formasControle.${key}`} />
        ))}
      </Group>
      <Group label="Infraestrutura" path={`${P}.infraestrutura`} filled={hasBriefingValue(automacao.infraestrutura)}>
        <Check label={t('pontosRedeTetoAP')} path={`${P}.infraestrutura.redeConectividade.pontosRedeTetoAP`} />
        <Check label={t('redeCabeadaEstruturada')} path={`${P}.infraestrutura.redeConectividade.redeCabeadaEstruturada`} />
        <Check label={t('rackDedicadoVentilado')} path={`${P}.infraestrutura.rackCentral.rackDedicadoVentilado`} />
      </Group>

      <Choice label="Ecossistema preferido" path={`${P}.ecossistema`} options={ECOSSISTEMAS} />
      <Notes path={`${P}.observacoesTecnicas`} label="Observações técnicas" placeholder="Equipamentos existentes, preferências específicas, assistentes de voz atuais…" />
    </FieldCard>
  );
};

export default React.memo(AutomacaoCard);
