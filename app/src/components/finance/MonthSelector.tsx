import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

// Item 283.9 — seletor de mês do celular (Receitas, Despesas e Lançamentos programados): "‹ Outubro de 2026 ›", com a
// lista dos 12 meses no meio. ‹ em janeiro vai para dezembro do ano anterior (e › em dezembro, para janeiro do seguinte).
// No computador continua a faixa JAN…DEZ de sempre. Componente "burro": recebe ano e mês e devolve a escolha.

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const TONE_RING: Record<'green' | 'red' | 'primary', string> = {
  green: 'focus:ring-green-500',
  red: 'focus:ring-red-500',
  primary: 'focus:ring-primary-500',
};

interface MonthSelectorProps {
  year: number;
  month: number; // 1–12
  onChange: (year: number, month: number) => void;
  tone?: 'green' | 'red' | 'primary';
  className?: string;
}

const MonthSelector: React.FC<MonthSelectorProps> = ({ year, month, onChange, tone = 'primary', className = '' }) => {
  const go = (delta: number) => {
    const index = year * 12 + (month - 1) + delta;
    onChange(Math.floor(index / 12), (index % 12) + 1);
  };
  const ring = TONE_RING[tone];
  return (
    <div className={`flex items-center gap-2 px-3 py-2 ${className}`}>
      <button
        type="button"
        onClick={() => go(-1)}
        aria-label="Mês anterior"
        className={`p-2 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 focus:outline-none focus:ring-2 ${ring}`}
      >
        <ChevronLeft size={18} />
      </button>
      <select
        value={month}
        onChange={(e) => onChange(year, Number(e.target.value))}
        aria-label="Mês"
        className={`flex-1 min-w-0 px-3 py-2 border border-gray-300 rounded-lg bg-white text-center text-sm font-semibold text-gray-900 focus:outline-none focus:ring-2 ${ring}`}
      >
        {MONTH_NAMES.map((name, i) => (
          <option key={name} value={i + 1}>{name} de {year}</option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => go(1)}
        aria-label="Próximo mês"
        className={`p-2 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 focus:outline-none focus:ring-2 ${ring}`}
      >
        <ChevronRight size={18} />
      </button>
    </div>
  );
};

export default MonthSelector;
