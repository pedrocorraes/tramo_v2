import React from 'react';

// Item 294 (A) — a caixinha que aparece ao passar o mouse nos gráficos (recharts), no estilo da página de Métricas, para
// todos os gráficos. A padrão do recharts escrevia o texto em preto (ou num cinza fixo) e, no modo escuro, o fundo ficava
// escuro (index.css) com o texto preto por cima. Aqui o fundo, a borda e o texto são classes que o index.css troca no
// escuro; o nome e o valor de cada série vão sempre na cor normal do texto, com a cor da série num marcador (Item 296).
// Uso: <Tooltip content={<ChartTooltip />} formatter={…} labelFormatter={…} /> (o recharts repassa as duas funções).

type Formatted = React.ReactNode | [React.ReactNode, React.ReactNode];

interface ChartTooltipProps {
  active?: boolean;
  payload?: any[];
  label?: any;
  formatter?: (value: any, name: any, item: any, index: number, payload: any[]) => Formatted;
  labelFormatter?: (label: any, payload: any[]) => React.ReactNode;
}

// Item 296: a cor da série vai só no marcador (a bolinha antes do nome) — o texto fica sempre na cor normal do texto
// (escuro no claro, claro no escuro). Antes o texto ia na cor da série quando ela "se lia" no fundo: Baixa e Média saíam
// coloridas e Alta e Urgente em branco, na mesma caixinha.
const seriesColor = (p: any): string | undefined => {
  const c = p?.color || p?.fill || p?.payload?.fill || p?.payload?.color;
  return typeof c === 'string' && c && !c.startsWith('url(') ? c : undefined;
};

const ChartTooltip: React.FC<ChartTooltipProps> = ({ active, payload, label, formatter, labelFormatter }) => {
  if (!active || !payload || payload.length === 0) return null;
  const title = labelFormatter ? labelFormatter(label, payload) : label;
  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-md px-4 py-2.5">
      {title !== undefined && title !== null && title !== '' && (
        <p className="text-xs font-semibold text-gray-600 mb-1">{title}</p>
      )}
      {payload.map((p: any, i: number) => {
        const formatted = formatter ? formatter(p.value, p.name, p, i, payload) : p.value;
        const [value, name] = Array.isArray(formatted) ? formatted : [formatted, p.name];
        const color = seriesColor(p);
        return (
          <p key={i} className="flex items-center gap-2 text-sm font-bold text-gray-800">
            {color && <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />}
            <span>
              {name}: <span className="font-bold">{value}</span>
            </span>
          </p>
        );
      })}
    </div>
  );
};

export default ChartTooltip;
