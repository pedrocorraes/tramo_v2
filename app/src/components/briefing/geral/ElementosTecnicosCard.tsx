import React from 'react';
import { Zap } from 'lucide-react';
import { FieldCard, Group, CustomItems } from '../kit/index.ts';

/** Elementos técnicos adicionais: só itens criados pelo usuário (`geral.elementosTecnicos`). */
const ElementosTecnicosCard: React.FC = () => (
  <FieldCard title="Elementos técnicos adicionais" icon={<Zap size={18} />} collapsible={false}>
    <Group label="Ex.: elevador, gerador, aquecimento central…">
      <CustomItems path="geral.elementosTecnicos" />
    </Group>
  </FieldCard>
);

export default React.memo(ElementosTecnicosCard);
