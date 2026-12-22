import React from 'react';
import { Info } from 'lucide-react';
import { FieldCard, Notes } from '../kit/index.ts';

const ObservacoesEsteticaCard: React.FC = () => (
  <FieldCard title="Observações gerais" icon={<Info size={18} />} collapsible={false}>
    <Notes
      path="identidadeEstetica.observacoes"
      rows={4}
      placeholder="Alguma outra preferência estética, referência ou detalhe que não foi mencionado anteriormente?"
    />
  </FieldCard>
);

export default React.memo(ObservacoesEsteticaCard);
