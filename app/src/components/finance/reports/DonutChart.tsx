import React from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { useIsDark } from '../../../hooks/useIsDark.ts';

interface DonutChartProps {
  percentage: number;
  color: string;
  label: string;
  size?: number;
}

const DonutChart: React.FC<DonutChartProps> = ({
  percentage,
  color,
  label,
  size = 200
}) => {
  const percentualCapado = Math.min(Math.max(percentage, 0), 100);
  const data = [
    { name: 'Realizado', value: percentualCapado },
    { name: 'Restante', value: 100 - percentualCapado }
  ];

  // Item 299 (parte 10): o que falta para a meta em cinza — gray-200 no claro, gray-700 no escuro (o claro brilhava)
  const isDark = useIsDark();
  const COLORS = [color, isDark ? '#374151' : '#E5E7EB'];

  return (
    <div className="relative">
      <ResponsiveContainer width={size} height={size}>
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={size * 0.3}
            outerRadius={size * 0.4}
            startAngle={90}
            endAngle={-270}
            dataKey="value"
            strokeWidth={0}
          >
            {data.map((_entry, index) => (
              <Cell key={`cell-${index}`} fill={COLORS[index]} />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="text-center">
          <div className="text-3xl font-bold" style={{ color }}>
            {percentage.toFixed(0)}%
          </div>
          <div className="text-xs text-gray-600 mt-1">{label}</div>
        </div>
      </div>
    </div>
  );
};

export default DonutChart;
