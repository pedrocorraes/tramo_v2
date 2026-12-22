import React from 'react';
import { Wind } from 'lucide-react';
import { FieldCard, Group, OptionChip, CustomItems, useBriefingField } from '../kit/index.ts';

const SISTEMAS = ['Ar condicionado split', 'Ar condicionado de janela', 'Ar condicionado central', 'Aquecimento central'];
const P = 'geral.climatizacao';

/** Lista de objetos (`geral.climatizacao: [{ id, nome, ativo }]`) como chips. */
const ClimatizacaoCard: React.FC = () => {
  const f = useBriefingField();
  const itens: any[] = f.read(P) || [];

  const toggle = (nome: string, checked: boolean) => {
    f.updateFormData(P, (prev: any[] = []) => {
      const exists = prev.find((i) => i.nome === nome);
      if (exists) return prev.map((i) => (i.nome === nome ? { ...i, ativo: checked } : i));
      return [...prev, { id: Date.now().toString() + Math.random(), nome, ativo: checked }];
    });
  };

  return (
    <FieldCard title="Climatização" icon={<Wind size={18} />} collapsible={false}>
      <Group>
        {SISTEMAS.map((s) => (
          <OptionChip
            key={s}
            label={s}
            checked={itens.some((i) => i.nome === s && i.ativo)}
            disabled={f.readOnly}
            onChange={(c) => toggle(s, c)}
          />
        ))}
        <CustomItems path="geral.climatizacaoCustom" />
      </Group>
    </FieldCard>
  );
};

export default React.memo(ClimatizacaoCard);
