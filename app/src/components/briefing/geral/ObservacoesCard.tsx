import React from 'react';
import { MessageSquare } from 'lucide-react';
import { FieldCard, Notes } from '../kit/index.ts';

const ObservacoesCard: React.FC = () => (
  <FieldCard title="Observações gerais" icon={<MessageSquare size={18} />} collapsible={false}>
    <Notes
      path="geral.observacoes"
      rows={4}
      placeholder="Observações gerais, restrições ou desejos específicos que não se encaixaram nas outras categorias…"
    />
  </FieldCard>
);

export default React.memo(ObservacoesCard);
