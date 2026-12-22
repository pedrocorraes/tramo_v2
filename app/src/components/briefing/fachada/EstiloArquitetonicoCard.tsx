import React from 'react';
import { Building2 } from 'lucide-react';
import { FieldCard, Group, Check, Choice, CustomItems, Notes, useBriefingField } from '../kit/index.ts';
import { labelFor as t } from '../../../utils/briefingLabels.ts';

const P = 'fachada.estilo';
const ESTILOS = ['neoclassica', 'colonial', 'rustica', 'contemporanea', 'moderna', 'minimalista', 'industrial', 'escandinava'];

const anyCustom = (items: any) => Array.isArray(items) && items.some((i: any) => i && i.ativo !== false);

const EstiloArquitetonicoCard: React.FC = () => {
  const f = useBriefingField();
  const v = f.read(P) || {};
  return (
  <FieldCard title="Estilo arquitetônico" icon={<Building2 size={18} />} size="md" collapsible={false}>
    <Group label="Estilos principais" filled={ESTILOS.some((k) => v[k] === true) || anyCustom(v.customItems)}>
      {ESTILOS.map((key) => (
        <Check key={key} label={t(key)} path={`${P}.${key}`} />
      ))}
      <CustomItems path={`${P}.customItems`} />
    </Group>
    <div className="flex flex-wrap gap-6">
      <Choice label={t('volumetria')} path={`${P}.volumetria`} options={['Sutil', 'Equilibrada', 'Marcante']} />
      <Group label="Telhado" path={`${P}.telhado`} filled={v.telhadoColonial === true || v.telhadoEmbutido === true}>
        <Check label="Colonial (aparente)" path={`${P}.telhadoColonial`} hiddenPath={`${P}.telhado`} />
        <Check label="Embutido (platibanda)" path={`${P}.telhadoEmbutido`} hiddenPath={`${P}.telhado`} />
      </Group>
    </div>
    <Notes path={`${P}.observacoesEstilo`} hiddenPath={`${P}.observacoes`} placeholder="Observações sobre o estilo arquitetônico…" />
  </FieldCard>
  );
};

export default React.memo(EstiloArquitetonicoCard);
