import React from 'react';

// Central de Ajuda — "Nesta página": os `##` do artigo (planta, seção 3.2). Fixo à direita no computador; no celular,
// dentro de uma gaveta.

interface Props {
  secoes: { text: string; id: string }[];
  onNavigate?: () => void;
}

const OnThisPage: React.FC<Props> = ({ secoes, onNavigate }) => {
  if (secoes.length === 0) return null;
  const go = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    onNavigate?.();
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      history.replaceState(null, '', `#${id}`);
    }
  };
  return (
    <nav aria-label="Nesta página" className="text-sm">
      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-400">Nesta página</p>
      <ul className="space-y-1 border-l border-gray-200">
        {secoes.map((s) => (
          <li key={s.id}>
            <a href={`#${s.id}`} onClick={(e) => go(e, s.id)} className="block -ml-px border-l-2 border-transparent pl-3 text-[13px] leading-snug text-gray-600 hover:border-primary-400 hover:text-primary-700">
              {s.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
};

export default OnThisPage;
