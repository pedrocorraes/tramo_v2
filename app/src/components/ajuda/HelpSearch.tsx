import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { getHelpContent, getModule, isManagementOnly } from '../../services/helpContent.ts';
import { HelpSearchHit } from '../../utils/helpSearch.ts';

// Central de Ajuda — a busca (planta, seção 3.3): resultados enquanto digita, com o trecho e o módulo; a seta leva ao
// artigo e à seção. Mostra tudo, marcando "para a gestão" nos artigos de Sócio, Administrador e Gerente (decisão 4).

interface Props {
  autoFocus?: boolean;
  /** chamado antes de navegar (a gaveta "Ajuda sobre esta tela" fecha) */
  onNavigate?: () => void;
  size?: 'grande' | 'normal';
  placeholder?: string;
}

const HelpSearch: React.FC<Props> = ({ autoFocus, onNavigate, size = 'normal', placeholder = 'Buscar na ajuda (ex.: cronômetro, template, convite)' }) => {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const content = getHelpContent();
  const hits: HelpSearchHit[] = useMemo(() => (q.trim().length >= 2 ? content.busca.search(q) : []), [q, content]);

  useEffect(() => { setActive(0); }, [q]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const go = (hit: HelpSearchHit) => {
    setOpen(false);
    onNavigate?.();
    navigate(`/ajuda/${hit.id}${hit.secaoId ? `#${hit.secaoId}` : ''}`);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') { setQ(''); setOpen(false); return; }
    if (hits.length === 0) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    if (e.key === 'Enter') { e.preventDefault(); go(hits[active] ?? hits[0]); }
  };

  const big = size === 'grande';
  return (
    <div ref={boxRef} className="relative">
      <Search size={big ? 20 : 16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
      <input
        type="search"
        value={q}
        autoFocus={autoFocus}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        aria-label="Buscar na ajuda"
        className={`w-full rounded-xl border border-gray-200 bg-white pl-10 pr-9 text-gray-900 placeholder-gray-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 ${big ? 'py-3 text-base' : 'py-2 text-sm'}`}
      />
      {q && (
        <button type="button" onClick={() => { setQ(''); setOpen(false); }} aria-label="Limpar a busca" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:text-gray-600">
          <X size={16} />
        </button>
      )}
      {open && q.trim().length >= 2 && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-[60vh] overflow-y-auto rounded-xl border border-gray-100 bg-white p-1 shadow-xl">
          {hits.length === 0 ? (
            <p className="px-3 py-3 text-sm text-gray-500">Não achou? Tente outra palavra — por exemplo, o nome do botão ou da tela.</p>
          ) : (
            <ul role="listbox" aria-label="Resultados">
              {hits.map((hit, i) => {
                const a = content.artigos.get(hit.id);
                if (!a) return null;
                const mod = getModule(a.meta.modulo);
                return (
                  <li key={hit.id} role="option" aria-selected={i === active}>
                    <button
                      type="button"
                      onMouseEnter={() => setActive(i)}
                      onClick={() => go(hit)}
                      className={`block w-full rounded-lg px-3 py-2 text-left ${i === active ? 'bg-primary-50' : 'hover:bg-gray-50'}`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-gray-900">{a.meta.titulo}</span>
                        {isManagementOnly(a.meta) && <span className="shrink-0 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gray-500">para a gestão</span>}
                      </span>
                      <span className="block truncate text-xs text-gray-500">{mod?.nome ?? a.meta.modulo} · {hit.trecho}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

export default HelpSearch;
