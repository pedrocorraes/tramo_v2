import React from 'react';
import { FileBarChart } from 'lucide-react';

interface EmptyStateProps {
  message?: string;
  description?: string;
}

const EmptyState: React.FC<EmptyStateProps> = ({
  message = 'Nenhum dado disponível',
  description = 'Não há informações para exibir no período selecionado.'
}) => {
  return (
    <div className="flex flex-col items-center justify-center py-12">
      <div className="bg-gray-100 w-16 h-16 rounded-full flex items-center justify-center mb-4">
        <FileBarChart className="text-gray-400" size={32} />
      </div>
      <h3 className="text-lg font-medium text-gray-900 mb-1">{message}</h3>
      <p className="text-sm text-gray-500 text-center max-w-sm">{description}</p>
    </div>
  );
};

export default EmptyState;
