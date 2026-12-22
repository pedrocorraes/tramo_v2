import React from 'react';
import { MapPin } from 'lucide-react';
import { FieldCard, Group, Choice, Measure, Notes } from '../kit/index.ts';

const P = 'geral.terreno';

const TerrenoCard: React.FC = () => (
  <FieldCard title="Informações do terreno" icon={<MapPin size={18} />} size="md" collapsible={false}>
    <Choice label="Topografia do terreno" path={`${P}.topografia`} options={['Plano', 'Aclive', 'Declive', 'Irregular']} />
    <Group label="Dimensões do lote">
      <Measure label="Frente" path={`${P}.dimensoesFrente`} unit="m" placeholder="12" />
      <Measure label="Fundos" path={`${P}.dimensoesFundos`} unit="m" placeholder="12" />
      <Measure label="Lateral direita" path={`${P}.dimensoesLatDir`} unit="m" placeholder="30" />
      <Measure label="Lateral esquerda" path={`${P}.dimensoesLatEsq`} unit="m" placeholder="30" />
      <Measure label="Metragem total" path={`${P}.metragemLote`} unit="m²" placeholder="360" widthClass="w-24" />
    </Group>
    <Group label="Recuos obrigatórios">
      <Measure label="Frontal" path={`${P}.recuoFrontal`} unit="m" placeholder="5" />
      <Measure label="Fundos" path={`${P}.recuoFundos`} unit="m" placeholder="3" />
      <Measure label="Laterais" path={`${P}.recuoLaterais`} unit="m" placeholder="1,5" />
    </Group>
    <Choice label="Posição do sol (fachada principal)" path={`${P}.posicaoSol`} options={['Norte', 'Sul', 'Leste (Sol da Manhã)', 'Oeste (Sol da Tarde)']} />
    <Notes path={`${P}.obsTerreno`} label="Observações sobre o terreno" placeholder="Vegetação existente, vizinhos, etc…" />
  </FieldCard>
);

export default React.memo(TerrenoCard);
