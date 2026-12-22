import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { useBriefingField } from './BriefingFieldContext.tsx';
import { Group } from './fields.tsx';
import { MINI_CLASS } from './fields.tsx';
import { JaPossuiToggle } from './JaPossuiToggle.tsx';

/**
 * SofaList — lista de sofás por tamanho (`…sofa.itens: [{ id, tamanho }]`),
 * como etiquetas com "×" e um campo curto para acrescentar.
 */
export const SofaList: React.FC<{ path: string; label?: React.ReactNode; hiddenPath?: string; className?: string; /** Item 302: a marca "já possui" em cada sofá (campo com família) */ marcaJaPossui?: boolean }> = ({
  path,
  label = 'Sofás',
  hiddenPath,
  className,
  marcaJaPossui,
}) => {
  const f = useBriefingField();
  const [novo, setNovo] = useState('');
  const groupPath = hiddenPath || path.replace(/\.itens$/, '');
  const itens: any[] = f.read(path) || [];

  const add = () => {
    const tamanho = novo.trim();
    if (!tamanho) return;
    f.updateFormData(path, [
      ...itens,
      { id: `sofa_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, tamanho },
    ]);
    setNovo('');
  };

  return (
    <Group label={label} path={groupPath} className={className}>
      {itens.map((sofa) => (
        <span
          key={sofa.id}
          className="inline-flex items-center gap-1 rounded-full border border-primary-500 bg-primary-50 py-1 pl-2.5 pr-1 text-sm text-primary-800"
        >
          Sofá {sofa.tamanho}
          {marcaJaPossui && <JaPossuiToggle path={`${path}#${sofa.id}`} />}
          {!f.readOnly && (
            <button
              type="button"
              onClick={() => f.updateFormData(path, itens.filter((s) => s.id !== sofa.id))}
              className="rounded-full p-0.5 text-primary-400 hover:bg-red-50 hover:text-red-500"
              title="Remover sofá"
              aria-label={`Remover sofá ${sofa.tamanho}`}
            >
              <X size={12} />
            </button>
          )}
        </span>
      ))}
      {!f.readOnly && (
        <span className="inline-flex items-center gap-1">
          <input
            type="text"
            value={novo}
            onChange={(e) => setNovo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
            placeholder="Tamanho (ex.: 3 lugares, em L)"
            aria-label="Tamanho do sofá"
            className={`${MINI_CLASS} w-48`}
          />
          <button
            type="button"
            onClick={add}
            disabled={!novo.trim()}
            className="inline-flex items-center gap-1 rounded-full border border-dashed border-gray-300 px-2 py-0.5 text-xs text-gray-500 hover:border-primary-400 hover:text-primary-700 disabled:opacity-50"
          >
            <Plus size={12} /> Sofá
          </button>
        </span>
      )}
    </Group>
  );
};

export default SofaList;
