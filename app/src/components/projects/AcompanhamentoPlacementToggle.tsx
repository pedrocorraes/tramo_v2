import React from 'react';
import { AcompanhamentoPlacement } from '../../utils/acompanhamentoPlacement.ts';

// Item 266 (R6, D7): "Projetos em acompanhamento: no fim | junto do template" — o mesmo botão em Projetos e no
// Pipeline; quem usa guarda a escolha (readAcompanhamentoPlacement / saveAcompanhamentoPlacement).
const OPTIONS: { id: AcompanhamentoPlacement; label: string }[] = [
  { id: 'fim', label: 'no fim' },
  { id: 'template', label: 'junto do template' },
];

interface AcompanhamentoPlacementToggleProps {
  value: AcompanhamentoPlacement;
  onChange: (value: AcompanhamentoPlacement) => void;
}

const AcompanhamentoPlacementToggle: React.FC<AcompanhamentoPlacementToggleProps> = ({ value, onChange }) => (
  <div className="flex items-center gap-2 text-sm text-gray-500">
    <span className="hidden xl:inline whitespace-nowrap">Projetos em acompanhamento:</span>
    <div className="flex bg-gray-100 p-1 rounded-lg" role="group" aria-label="Onde aparecem os projetos em acompanhamento">
      {OPTIONS.map(option => (
        <button
          key={option.id}
          type="button"
          onClick={() => onChange(option.id)}
          title={option.id === 'fim' ? 'Projetos em acompanhamento num grupo próprio, no fim da lista' : 'Projetos em acompanhamento no grupo do template de cada um'}
          className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${value === option.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  </div>
);

export default AcompanhamentoPlacementToggle;
