import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, X, Truck } from 'lucide-react';
import FloatingLayer from '../ui/FloatingLayer.tsx';
import type { Categoria } from '../../services/categoryService';

// Item 298 (ajuste 7): o seletor de categoria da linha rápida (Receitas e Despesas) com o mesmo visual e uso dos outros
// campos — texto com sugestões (as categorias principais), Enter escolhe a igual ao texto (ou a primeira), "×" limpa.
// O id só muda quando uma categoria da lista é escolhida; texto que não bate com nenhuma some ao sair do campo.
interface QuickCategoryPickerProps {
  categorias: Categoria[];
  value: string | undefined;
  onChange: (categoriaId: string | undefined) => void;
  tone: 'green' | 'red';
  /** o campo faltou no último Enter (fica vermelho) */
  missing?: boolean;
  missingClass?: string;
}

const QuickCategoryPicker: React.FC<QuickCategoryPickerProps> = ({ categorias, value, onChange, tone, missing, missingClass }) => {
  const roots = categorias.filter(c => !c.parent_id);
  const selected = value ? roots.find(c => c.id === value) : undefined;
  const [text, setText] = useState(selected?.name || '');
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  // enquanto a pessoa digita, o id é limpo — e o texto não pode ser apagado por isso
  const typingRef = useRef(false);

  // o texto acompanha a escolha feita de fora (categoria do projeto, do fornecedor, "Limpar campos")
  useEffect(() => {
    if (typingRef.current) { typingRef.current = false; return; }
    setText(selected?.name || '');
  }, [selected?.id, selected?.name]);

  const filtered = text.trim() && !selected
    ? roots.filter(c => c.name.toLowerCase().includes(text.trim().toLowerCase()))
    : roots;

  const pick = (c: Categoria) => {
    setText(c.name);
    onChange(c.id);
    setOpen(false);
  };

  const ring = tone === 'green' ? 'focus:ring-green-500' : 'focus:ring-red-500';
  const hover = tone === 'green' ? 'hover:bg-green-50' : 'hover:bg-red-50';

  return (
    <div className="relative w-full">
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            if (value) { typingRef.current = true; onChange(undefined); }
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !open || filtered.length === 0) return;
            e.preventDefault();
            const t = text.trim().toLowerCase();
            pick(filtered.find(c => c.name.toLowerCase() === t) || filtered[0]);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            setTimeout(() => {
              setOpen(false);
              if (value) return;
              const exact = roots.find(c => c.name.trim().toLowerCase() === text.trim().toLowerCase());
              if (exact) pick(exact);
              else setText('');
            }, 300);
          }}
          className={`w-full px-2 py-1 text-sm focus:outline-none focus:ring-1 ${ring} uppercase pr-6 ${missing && missingClass ? missingClass : ''}`}
        />
        <ChevronDown size={14} className="absolute right-1 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
        {text && (
          <button
            type="button"
            onClick={() => { setText(''); onChange(undefined); }}
            className="absolute right-5 p-0.5 text-gray-400 hover:text-gray-600 rounded"
            title="Limpar categoria"
          >
            <X size={12} />
          </button>
        )}
      </div>
      {open && filtered.length > 0 && (
        <FloatingLayer anchor={inputRef.current} align="stretch" minWidth={240} className="bg-white border border-gray-300 rounded-lg shadow-lg max-h-56 overflow-y-auto">
          {filtered.map((c) => (
            <button
              key={c.id}
              type="button"
              onMouseDown={(e) => { e.preventDefault(); pick(c); }}
              className={`w-full px-3 py-2 text-left ${hover} text-sm uppercase flex items-start gap-2 whitespace-normal break-words`}
              title={c.link_to_supplier ? 'Vinculada a fornecedor: cada lançamento escolhe um fornecedor do cadastro' : undefined}
            >
              <span>{c.name}</span>
              {/* Item 305 (o fornecedor único): a categoria vinculada a fornecedor */}
              {c.link_to_supplier && <Truck size={13} className="mt-0.5 flex-shrink-0 text-gray-400" aria-label="vinculada a fornecedor" />}
            </button>
          ))}
        </FloatingLayer>
      )}
    </div>
  );
};

export default QuickCategoryPicker;
