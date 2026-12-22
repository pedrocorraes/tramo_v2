import React from 'react';
import { Lightbulb } from 'lucide-react';
import { FieldCard, Group, Check, Choice, CustomItems, Notes, useBriefingField } from '../kit/index.ts';
import { labelFor as t } from '../../../utils/briefingLabels.ts';
import { hasBriefingValue } from '../../../utils/briefingCompat.ts';

const P = 'fachada.iluminacao';
const TIPOS = ['arandelas', 'balizadores', 'spotsSolo', 'fitaLed', 'projetores', 'pendentes'];

const anyCustom = (items: any) => Array.isArray(items) && items.some((i: any) => i && i.ativo !== false);

const IluminacaoFachadaCard: React.FC = () => {
  const f = useBriefingField();
  const v = f.read(P) || {};
  return (
  <FieldCard title="Iluminação da fachada" icon={<Lightbulb size={18} />} collapsible={false}>
    <Group label="Tipos de luminárias" path={`${P}.blocoTipos`} filled={hasBriefingValue(v.tipos) || anyCustom(v.customTipos)}>
      {TIPOS.map((key) => (
        <Check key={key} label={t(key)} path={`${P}.tipos.${key}`} />
      ))}
      <CustomItems path={`${P}.customTipos`} />
    </Group>
    <Choice label="Temperatura de cor preferida" path={`${P}.temperatura`} hiddenPath={`${P}.blocoTemperatura`} options={['Quente (3000K)', 'Neutra (4000K)', 'Fria (6000K)']} />
    <Notes path="fachada.observacoesIluminacao" hiddenPath={`${P}.observacoes`} placeholder="Cenas desejadas, automação, etc…" />
  </FieldCard>
  );
};

export default React.memo(IluminacaoFachadaCard);
