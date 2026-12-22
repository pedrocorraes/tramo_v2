import React from 'react';
import { Plug } from 'lucide-react';
import { FieldCard, Group, Check, CustomItems, Notes, useBriefingField } from '../kit/index.ts';
import { hasBriefingValue } from '../../../utils/briefingCompat.ts';
import { INSTALACOES_GROUPS } from '../../../utils/briefingLabels.ts';

/**
 * Card "Instalações e Infraestrutura" (BUG-2.5) — setor Geral, entre Níveis
 * e Aquecimento de água. Dado em `geral.instalacoes.<grupo>.<chave>` (booleanos).
 * "Automação residencial" continua no card próprio (Q-FA3.5); aquecimento solar
 * fica no card de aquecimento de água. Catálogo de grupos em utils/briefingLabels.
 */
const P = 'geral.instalacoes';

const InstalacoesCard: React.FC = () => {
  const f = useBriefingField();
  return (
  <FieldCard title="Instalações e infraestrutura" icon={<Plug size={18} />} size="md" collapsible={false}>
    {INSTALACOES_GROUPS.map((group) => (
      <Group key={group.key} label={group.label} path={`${P}.${group.key}`} filled={hasBriefingValue(f.read(`${P}.${group.key}`))}>
        {group.items.map((item) => (
          <Check key={item.key} label={item.label} path={`${P}.${group.key}.${item.key}`} />
        ))}
      </Group>
    ))}
    <Group label="Outros" filled={(f.read(`${P}.customItems`) || []).some((i: any) => i && i.ativo !== false)}>
      <CustomItems path={`${P}.customItems`} />
    </Group>
    <Notes path={`${P}.observacoes`} placeholder="Detalhes sobre as instalações (ex.: poço existente, gerador a diesel, painéis no telhado dos fundos)…" />
  </FieldCard>
  );
};

export default React.memo(InstalacoesCard);
