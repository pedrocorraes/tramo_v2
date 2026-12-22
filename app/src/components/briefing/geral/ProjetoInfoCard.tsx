import React from 'react';
import { ClipboardList } from 'lucide-react';
import { FieldCard, Group, Check, Measure, TextField, useBriefingField } from '../kit/index.ts';
import { formatPreDimEstimate } from '../../../utils/areaTotal.ts';

const P = 'geral.projetoInfo';

const ProjetoInfoCard: React.FC = () => {
  const f = useBriefingField();
  const value = f.read(P);
  const preDimEstimate = formatPreDimEstimate(value); // Item 272.20
  return (
    <FieldCard title="Informações gerais do projeto" icon={<ClipboardList size={18} />} collapsible={false}>
      <Group>
        <Measure label="Pavimentos" path={`${P}.qtdPavimentos`} placeholder="2" widthClass="w-16" />
        <Measure label="Metragem estimada" path={`${P}.metragemCasa`} unit="m²" placeholder="180" widthClass="w-24" />
        <Measure label="Pé-direito" path={`${P}.alturaPeDireito`} unit="m" placeholder="2,70" />
      </Group>
      {/* Item 272.20: a referência fixa que veio da proposta (a Metragem estimada acima continua editável) */}
      {preDimEstimate && !f.isTemplateBuilder ? (
        <p className="text-xs text-gray-400 -mt-1">Estimativa do pré-dimensionamento: {preDimEstimate}</p>
      ) : null}
      <TextField label="Estilo arquitetônico desejado" path={`${P}.estiloArquitetonico`} placeholder="Ex.: moderno, contemporâneo, clássico…" />
      <Group>
        <Check label="Pé-direito duplo" path={`${P}.peDireitoDuplo`} />
        {(value?.peDireitoDuplo || f.isTemplateBuilder) && (
          <TextField label="Em qual ambiente?" path={`${P}.ambientePeDireitoDuplo`} placeholder="Ex.: sala de estar, hall…" widthClass="w-56" />
        )}
      </Group>
    </FieldCard>
  );
};

export default React.memo(ProjetoInfoCard);
