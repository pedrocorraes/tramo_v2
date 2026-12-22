import React from 'react';
import { Home } from 'lucide-react';
import { FieldCard, Group, Measure } from '../kit/index.ts';

const P = 'geral.niveis';

const NiveisCard: React.FC = () => (
  <FieldCard title="Níveis em relação à rua" icon={<Home size={18} />} collapsible={false}>
    <Group>
      <Measure label="Casa" path={`${P}.nivelCasa`} unit="m" placeholder="+0,15" compatUnit />
      <Measure label="Garagem" path={`${P}.nivelGaragem`} unit="m" placeholder="0,00" compatUnit />
      <Measure label="Área gourmet" path={`${P}.nivelAreaGourmet`} unit="m" placeholder="+0,15" compatUnit />
      <Measure label="Deck" path={`${P}.nivelDeck`} unit="m" placeholder="+0,30" compatUnit />
      <Measure label="Jardim" path={`${P}.nivelJardim`} unit="m" placeholder="-0,10" compatUnit />
    </Group>
  </FieldCard>
);

export default React.memo(NiveisCard);
