import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { HelpArticle, printSources } from '../../services/helpContent.ts';
import { renderHelpMarkdown } from '../../utils/helpMarkdown.ts';

// Central de Ajuda — o corpo de um artigo. O HTML vem do marked (utils/helpMarkdown) e os cliques são tratados aqui:
// link para /ajuda/... navega dentro do Tramo (sem recarregar); clicar num print amplia; links de fora abrem em outra aba.

interface Props {
  article: HelpArticle;
  /** chamado antes de navegar por um link interno (a gaveta "Ajuda sobre esta tela" fecha) */
  onNavigate?: () => void;
  className?: string;
}

const ArticleView: React.FC<Props> = ({ article, onNavigate, className = '' }) => {
  const navigate = useNavigate();
  const [ampliado, setAmpliado] = useState<{ src: string; alt: string } | null>(null);
  const html = useMemo(() => renderHelpMarkdown(article.body, { printSources }), [article]);

  useEffect(() => {
    if (!ampliado) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setAmpliado(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ampliado]);

  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const img = target.closest('img[data-ampliar]') as HTMLImageElement | null;
    if (img) {
      e.preventDefault();
      setAmpliado({ src: img.getAttribute('data-ampliar') || img.src, alt: img.alt });
      return;
    }
    const a = target.closest('a') as HTMLAnchorElement | null;
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (href.startsWith('/')) {
      e.preventDefault();
      onNavigate?.();
      navigate(href);
    } else if (href.startsWith('#')) {
      e.preventDefault();
      document.getElementById(href.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <>
      <div className={`ajuda-artigo ${className}`} onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />
      {ampliado &&
        createPortal(
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4" onClick={() => setAmpliado(null)} role="dialog" aria-modal="true" aria-label="Print ampliado">
            <button type="button" onClick={() => setAmpliado(null)} aria-label="Fechar" className="absolute right-4 top-4 rounded-full bg-white/90 p-2 text-gray-700 shadow hover:bg-white">
              <X size={20} />
            </button>
            <img src={ampliado.src} alt={ampliado.alt} className="max-h-full max-w-full rounded-xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()} />
          </div>,
          document.body,
        )}
    </>
  );
};

export default ArticleView;
