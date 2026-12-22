import React from 'react';
import { Palette } from 'lucide-react';
import { FieldCard, Group, Check, TextField, CustomItems, Notes, useBriefingField } from '../kit/index.ts';
import { labelFor as t } from '../../../utils/briefingLabels.ts';
import { hasBriefingValue } from '../../../utils/briefingCompat.ts';

const P = 'fachada.coresMateriais';
const MATERIAIS = ['madeira', 'pedraNatural', 'vidro', 'tijolinho', 'revestimentoCeramico', 'concretoAparente', 'cimentoQueimado', 'acm'];

/** Cores ficam na raiz da fachada (`fachada.corPrincipal`…); materiais em `fachada.coresMateriais.materiais.<chave>`. */
const anyCustom = (items: any) => Array.isArray(items) && items.some((i: any) => i && i.ativo !== false);

const CoresMateriaisCard: React.FC = () => {
  const f = useBriefingField();
  const v = f.read(P) || {};
  return (
  <FieldCard title="Cores e materiais" icon={<Palette size={18} />} collapsible={false}>
    <Group label="Paleta de cores" path={`${P}.cores`} layout="stack" filled={!!f.read('fachada.corPrincipal') || !!f.read('fachada.corDetalhes')}>
      <div className="flex flex-wrap gap-3">
        <TextField label="Cor principal" path="fachada.corPrincipal" hiddenPath={`${P}.cores`} placeholder="Ex.: branco, cinza…" widthClass="w-40" />
        <TextField label="Cor de detalhes" path="fachada.corDetalhes" hiddenPath={`${P}.cores`} placeholder="Ex.: preto, madeira…" widthClass="w-40" />
      </div>
    </Group>
    <Group label="Materiais principais" filled={hasBriefingValue(v.materiais) || anyCustom(v.customItems)}>
      {MATERIAIS.map((key) => (
        <Check key={key} label={t(key)} path={`${P}.materiais.${key}`} />
      ))}
      <CustomItems path={`${P}.customItems`} />
    </Group>
    <Notes path="fachada.observacoesMateriais" hiddenPath={`${P}.observacoes`} placeholder="Detalhes de acabamento, texturas, etc…" />
  </FieldCard>
  );
};

export default React.memo(CoresMateriaisCard);
