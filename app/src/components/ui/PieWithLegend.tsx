import React, { useMemo } from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import ChartTooltip from './ChartTooltip.tsx';

// Item 298 (D8): a pizza ÚNICA do sistema (Receita/Despesas por Categoria e as duas das Métricas). Antes cada fatia
// ganhava um rótulo e eles se empilhavam nas fatias pequenas. Regras: rótulo só nas fatias com 3 % ou mais; as menores
// viram uma fatia "Outras"; a legenda e a caixinha mostram o valor e o percentual.

export interface PieSlice {
  name: string;
  value: number;
  cor?: string;
}

interface PieWithLegendProps {
  data: PieSlice[];
  /** as cores por fatia, na ordem (as "Outras" ganham cinza) */
  colors?: string[];
  /** como mostrar o valor na legenda e na caixinha */
  formatValue?: (value: number) => string;
  /** altura da pizza (px) */
  height?: number;
  /** raio externo (px) */
  outerRadius?: number;
  innerRadius?: number;
  /** quantas fatias no máximo antes de juntar em "Outras" (além do limite de 3 %) */
  maxSlices?: number;
  /** rótulo nas fatias (padrão sim — só nas de 3 % ou mais) */
  labels?: boolean;
  /** legenda ao lado (padrão) ou embaixo */
  legendPosition?: 'side' | 'bottom';
  /** quantos itens da legenda (padrão todos) */
  legendLimit?: number;
  className?: string;
}

const OUTRAS = 'Outras';
const OUTRAS_COLOR = '#9CA3AF';
const MIN_PERCENT = 3;

const PieWithLegend: React.FC<PieWithLegendProps> = ({
  data,
  colors,
  formatValue = (v) => v.toLocaleString('pt-BR'),
  height = 240,
  outerRadius = 90,
  innerRadius = 0,
  maxSlices = 12,
  labels = true,
  legendPosition = 'side',
  legendLimit,
  className = '',
}) => {
  const total = useMemo(() => data.reduce((s, d) => s + (Number(d.value) || 0), 0), [data]);

  const slices = useMemo(() => {
    const ordenado = [...data].filter(d => Number(d.value) > 0).sort((a, b) => Number(b.value) - Number(a.value));
    const grandes: (PieSlice & { percent: number; cor: string })[] = [];
    let outras = 0;
    ordenado.forEach((d, i) => {
      const percent = total > 0 ? (Number(d.value) / total) * 100 : 0;
      const cor = d.cor || (colors ? colors[i % colors.length] : OUTRAS_COLOR);
      if (percent < MIN_PERCENT || grandes.length >= maxSlices) outras += Number(d.value);
      else grandes.push({ ...d, value: Number(d.value), percent, cor });
    });
    if (outras > 0) grandes.push({ name: OUTRAS, value: outras, percent: total > 0 ? (outras / total) * 100 : 0, cor: OUTRAS_COLOR });
    return grandes;
  }, [data, colors, total, maxSlices]);

  if (slices.length === 0) return null;

  const legenda = legendLimit ? slices.slice(0, legendLimit) : slices;
  const isSide = legendPosition === 'side';

  return (
    <div className={`flex ${isSide ? 'flex-col sm:flex-row sm:items-center' : 'flex-col'} gap-4 ${className}`}>
      <div className={isSide ? 'w-full sm:w-auto sm:flex-shrink-0' : 'w-full'} style={{ height }}>
        <ResponsiveContainer width={isSide ? Math.max(outerRadius * 2 + 40, 200) : '100%'} height={height}>
          <PieChart>
            <Pie
              data={slices as any}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={innerRadius}
              outerRadius={outerRadius}
              paddingAngle={innerRadius > 0 ? 3 : 0}
              label={labels ? ((p: any) => (p.percent >= MIN_PERCENT ? `${Math.round(p.percent)}%` : '')) : false}
              labelLine={false}
            >
              {slices.map((s, i) => <Cell key={i} fill={s.cor} />)}
            </Pie>
            <Tooltip content={<ChartTooltip />} formatter={(value: any) => formatValue(Number(value))} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className={`flex flex-col gap-1.5 min-w-0 ${isSide ? 'flex-1' : 'w-full'}`}>
        {legenda.map((s, i) => (
          <li key={i} className="flex items-center gap-2 text-xs">
            <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: s.cor }} />
            <span className="text-gray-600 truncate flex-1" title={s.name}>{s.name}</span>
            <span className="text-gray-900 font-medium tabular-nums whitespace-nowrap">{formatValue(s.value)}</span>
            <span className="text-gray-400 tabular-nums w-11 text-right">{s.percent.toFixed(1)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default PieWithLegend;
