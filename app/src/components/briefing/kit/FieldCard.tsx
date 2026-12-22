import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useBriefingField } from './BriefingFieldContext.tsx';
import { summarizeBriefingValue } from '../../../utils/briefingCompat.ts';

export type FieldCardSize = 'sm' | 'md' | 'lg';

export interface FieldCardProps {
  title: React.ReactNode;
  icon?: React.ReactNode;
  /** `lg` ocupa a linha inteira da grade do setor (CardColumns); `sm`/`md` entram nas duas colunas. Todo card nasce expandido (rodada 3, item 2); `defaultCollapsed` força o colapso inicial. */
  size?: FieldCardSize;
  /** Com `onToggleActive`, o cabeçalho ganha a caixa "ativo" e o corpo só aparece quando ativo (ou no construtor). */
  active?: boolean;
  onToggleActive?: (checked: boolean) => void;
  /** Texto curto mostrado quando colapsado. Sem ele, é calculado de `value`. */
  summary?: React.ReactNode;
  value?: any;
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  /** Conteúdo extra à direita do cabeçalho (ex.: lixeira de um ambiente personalizado). */
  headerExtra?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  /** Título editável (ambientes personalizados no construtor). */
  titleInput?: React.ReactNode;
}

/**
 * FieldCard — a casca única dos cards do briefing v2 (FA-3.4): cabeçalho
 * `text-base font-semibold` + ícone 18, corpo `space-y-4`, toggle "ativo" no
 * cabeçalho, colapso com resumo ("7 selecionados · 2 obs.").
 */
export const FieldCard: React.FC<FieldCardProps> = ({
  title,
  icon,
  size = 'sm',
  active,
  onToggleActive,
  summary,
  value,
  collapsible = true,
  defaultCollapsed,
  headerExtra,
  children,
  className,
  bodyClassName,
  titleInput,
}) => {
  const { isTemplateBuilder, readOnly } = useBriefingField();
  const [collapsed, setCollapsed] = useState<boolean>(defaultCollapsed ?? false);

  const hasToggle = typeof onToggleActive === 'function';
  const showBody = !hasToggle || !!active || isTemplateBuilder;
  const canCollapse = collapsible && showBody;
  const isCollapsed = canCollapse && collapsed;
  const summaryText = summary ?? (value !== undefined ? summarizeBriefingValue(value) : null);

  return (
    <section
      className={`flex flex-col rounded-lg border border-gray-200 bg-white p-4 shadow-sm ${className || ''}`}
      data-size={size}
    >
      <header className="flex items-start gap-2">
        {icon && <span className="mt-0.5 shrink-0 text-gray-500">{icon}</span>}
        <div className="min-w-0 flex-1">
          {titleInput ? (
            titleInput
          ) : canCollapse ? (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="flex w-full items-center gap-1 text-left text-base font-semibold text-gray-800"
              aria-expanded={!isCollapsed}
            >
              <span className="truncate">{title}</span>
            </button>
          ) : (
            <h3 className="text-base font-semibold text-gray-800">{title}</h3>
          )}
          {isCollapsed && summaryText && (
            <p className="mt-0.5 truncate text-xs text-gray-500">{summaryText}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {headerExtra}
          {hasToggle && (
            <input
              type="checkbox"
              checked={!!active}
              onChange={(e) => onToggleActive!(e.target.checked)}
              disabled={readOnly}
              className="h-5 w-5 cursor-pointer rounded border-gray-300"
              title={active ? 'Incluído no projeto' : 'Marque para incluir no projeto'}
            />
          )}
          {canCollapse && (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="rounded-md p-1 text-gray-400 hover:bg-gray-50 hover:text-gray-700"
              title={isCollapsed ? 'Expandir' : 'Recolher'}
              aria-label={isCollapsed ? 'Expandir' : 'Recolher'}
            >
              {isCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
            </button>
          )}
        </div>
      </header>

      {showBody && !isCollapsed && (
        <div className={`mt-3 space-y-4 ${bodyClassName || ''}`}>{children}</div>
      )}
    </section>
  );
};

export default FieldCard;
