import React from 'react';
import { Thermometer } from 'lucide-react';
import { FieldCard, Group, OptionChip, CustomItems, useBriefingField } from '../kit/index.ts';

const OPCOES = ['Solar', 'Elétrico', 'Boiler', 'Gás'];
const P = 'geral.sistemaAquecimento';

/** Lista de textos (`geral.sistemaAquecimento: string[]`) como chips. */
const AquecimentoCard: React.FC = () => {
  const f = useBriefingField();
  const selected: string[] = f.read(P) || [];
  return (
    <FieldCard title="Aquecimento de água" icon={<Thermometer size={18} />} collapsible={false}>
      <Group>
        {OPCOES.map((opt) => (
          <OptionChip
            key={opt}
            label={opt}
            checked={selected.includes(opt)}
            disabled={f.readOnly}
            onChange={(c) => f.updateFormData(P, c ? [...selected.filter((s) => s !== opt), opt] : selected.filter((s) => s !== opt))}
          />
        ))}
        <CustomItems path="geral.sistemaAquecimentoCustom" />
      </Group>
    </FieldCard>
  );
};

export default React.memo(AquecimentoCard);
