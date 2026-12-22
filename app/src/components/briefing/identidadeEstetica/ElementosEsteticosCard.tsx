import React from 'react';
import { Palette } from 'lucide-react';
import { FieldCard, TextField, HideToggle, useBriefingField } from '../kit/index.ts';
import { labelFor as t } from '../../../utils/briefingLabels.ts';

/** Os 10 elementos estéticos fixos, um card por elemento (`ElementoEsteticoCard`). Dado em `identidadeEstetica.<id>`; oculto em `identidadeEstetica.elementos.<id>`. */
export const ELEMENTOS_ESTETICOS: { id: string; placeholder: string }[] = [
  { id: 'piso', placeholder: 'Tipo de piso desejado, materiais, cores, acabamentos…' },
  { id: 'rodape', placeholder: 'Rodapé desejado: altura, material, cor…' },
  { id: 'portasInternas', placeholder: 'Portas internas: estilo, cor, material, tipo de abertura…' },
  { id: 'gesso', placeholder: 'Gesso: molduras, sancas, rebaixos, iluminação embutida…' },
  { id: 'iluminacao', placeholder: 'Iluminação: tipo de luminárias, temperatura de cor, efeitos…' },
  { id: 'cortinas', placeholder: 'Cortinas: tecido, cor, sistema de abertura, blackout…' },
  { id: 'coresParedes', placeholder: 'Cores das paredes: paleta, acabamentos…' },
  { id: 'pedras', placeholder: 'Pedras: tipo, cor, acabamento, locais de aplicação…' },
  { id: 'acabamentosRalos', placeholder: 'Acabamentos dos ralos: tipo, cor, material…' },
  { id: 'marcenaria', placeholder: 'Marcenaria: estilo, cor, material, detalhes de acabamento…' },
];

interface ElementoEsteticoCardProps {
  id: string;
  placeholder: string;
}

/** Um elemento estético (card com a descrição). Cada um é um item da grade do setor (CardColumns). */
export const ElementoEsteticoCard: React.FC<ElementoEsteticoCardProps> = React.memo(function ElementoEsteticoCard({ id, placeholder }) {
  const f = useBriefingField();
  const hiddenPath = `identidadeEstetica.elementos.${id}`;
  if (f.shouldHide(hiddenPath)) return null;
  return (
    <FieldCard
      title={t(id)}
      icon={<Palette size={18} />}
      collapsible={false}
      headerExtra={<HideToggle path={hiddenPath} size={15} />}
      className={f.isHidden(hiddenPath) ? 'border-dashed opacity-60' : ''}
    >
      <TextField label="Descrição" path={`identidadeEstetica.${id}`} hiddenPath={hiddenPath} multiline rows={3} placeholder={placeholder} />
    </FieldCard>
  );
});
