import React from 'react';
import { briefingStatusLabel, isBriefingFinal } from '../../utils/briefingStatus.ts';

/** Item 300 (R4-31): o status do briefing (Rascunho/Finalizado) dentro da leitura e da edição. */
const BriefingStatusBadge: React.FC<{ status?: string | null }> = ({ status }) => (
  <span
    className={`inline-flex shrink-0 items-center rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
      isBriefingFinal(status)
        ? 'border-green-200 bg-green-100 text-green-700'
        : 'border-primary-200 bg-primary-100 text-primary-700'
    }`}
    title={isBriefingFinal(status) ? 'Marcado como finalizado no "Salvar final"' : 'Ainda não finalizado — o "Salvar final" marca como finalizado'}
  >
    {briefingStatusLabel(status)}
  </span>
);

export default BriefingStatusBadge;
