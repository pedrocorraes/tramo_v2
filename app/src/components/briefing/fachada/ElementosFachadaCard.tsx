import React from 'react';
import { Layers } from 'lucide-react';
import { FieldCard, Group, Check, CustomItems, Notes, useBriefingField } from '../kit/index.ts';
import { labelFor as t } from '../../../utils/briefingLabels.ts';
import { hasBriefingValue } from '../../../utils/briefingCompat.ts';

const P = 'fachada.elementosFachada';
const ESTRUTURAS = ['brises', 'pergola', 'cobogo', 'ripado', 'beiral', 'marquise'];
const PAISAGISMO = ['jardimFrontal', 'jardimVertical', 'floreira', 'arvore'];
const GUARDA_CORPO = ['vidro', 'aluminio', 'ferroTrabalhado', 'cabosAco'];

const anyCustom = (items: any) => Array.isArray(items) && items.some((i: any) => i && i.ativo !== false);

const ElementosFachadaCard: React.FC = () => {
  const f = useBriefingField();
  const v = f.read(P) || {};
  return (
  <FieldCard title="Elementos da fachada" icon={<Layers size={18} />} size="md" collapsible={false}>
    <Group label="Estruturas e detalhes" path={`${P}.blocoEstruturas`} filled={hasBriefingValue(v.estruturas) || anyCustom(v.customEstruturas)}>
      {ESTRUTURAS.map((key) => (
        <Check key={key} label={t(key)} path={`${P}.estruturas.${key}`} />
      ))}
      <CustomItems path={`${P}.customEstruturas`} />
    </Group>
    <Group label="Integração com paisagismo" path={`${P}.blocoPaisagismo`} filled={hasBriefingValue(v.paisagismo) || anyCustom(v.customPaisagismo)}>
      {PAISAGISMO.map((key) => (
        <Check key={key} label={t(key)} path={`${P}.paisagismo.${key}`} />
      ))}
      <CustomItems path={`${P}.customPaisagismo`} />
    </Group>
    <Group label="Guarda-corpo (se houver sacada)" path={`${P}.blocoGuardaCorpo`} filled={hasBriefingValue(v.guardaCorpo) || anyCustom(v.customGuardaCorpo)}>
      {GUARDA_CORPO.map((key) => (
        <Check key={key} label={t(key)} path={`${P}.guardaCorpo.${key}`} />
      ))}
      <CustomItems path={`${P}.customGuardaCorpo`} />
    </Group>
    <Notes path="fachada.observacoesElementos" hiddenPath={`${P}.observacoes`} placeholder="Outros elementos ou detalhes específicos da fachada…" />
  </FieldCard>
  );
};

export default React.memo(ElementosFachadaCard);
