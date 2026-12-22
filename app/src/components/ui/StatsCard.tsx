import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface StatsCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  /** Item 295.4d: variação real em relação ao período anterior do mesmo tamanho — sem base para comparar, não passe */
  change?: {
    value: number;
    type: 'increase' | 'decrease' | 'same';
    /** com o quê se compara (ex.: "vs. 7 dias anteriores") */
    label?: string;
    /** os números da comparação, ao passar o mouse */
    title?: string;
  };
  color?: 'primary' | 'secondary' | 'accent';
  className?: string;
}

const StatsCard: React.FC<StatsCardProps> = ({ 
  title, 
  value, 
  icon: Icon, 
  change, 
  color = 'primary',
  className = ''
}) => {
  const colorClasses = {
    primary: 'bg-primary-500 text-white',
    secondary: 'bg-secondary-500 text-white',
    accent: 'bg-accent-500 text-white'
  };

  return (
    // Item 283.2: o rótulo e o ícone ficam no alto (ícone que não encolhe) e o número fica preso ao pé do cartão —
    // os cartões da mesma linha têm a mesma altura, então números e ícones se alinham mesmo quando um rótulo quebra
    // (antes o ícone era centralizado no texto e, no celular, espremido). Vale no celular e no computador.
    <div className={`bg-white rounded-lg shadow-sm border border-gray-300 p-4 md:p-6 hover:shadow-md transition-shadow flex flex-col ${className}`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 text-xs md:text-sm leading-tight font-medium text-gray-400 pt-0.5">{title}</h3>
        <div className={`w-8 h-8 md:w-12 md:h-12 shrink-0 rounded-lg ${colorClasses[color]} flex items-center justify-center`}>
          <Icon size={24} className="w-[18px] h-[18px] md:w-6 md:h-6" />
        </div>
      </div>
      <div className="mt-auto pt-1">
        <p className="text-2xl font-bold text-secondary-500">{value}</p>
        {change && (
          <p className="text-sm mt-1" title={change.title}>
            <span className={change.type === 'increase' ? 'text-green-600' : change.type === 'decrease' ? 'text-red-600' : 'text-gray-500'}>
              {change.type === 'increase' ? '+' : change.type === 'decrease' ? '−' : ''}{change.value}%
            </span>
            {change.label && <span className="ml-1 text-xs text-gray-400">{change.label}</span>}
          </p>
        )}
      </div>
    </div>
  );
};

export default StatsCard;