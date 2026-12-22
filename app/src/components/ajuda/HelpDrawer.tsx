import React, { Suspense, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { CircleQuestionMark, X } from 'lucide-react';

// Central de Ajuda — a gaveta da ajuda da tela (planta, seção 3.5): à direita (420 px; no celular, a tela toda), com o
// artigo da tela em que a pessoa está (pelo mapa `rotas` dos artigos), a busca e "Abrir na Central de Ajuda".
// Revisão do Pedro (27/10/2026): o "?" saiu do cabeçalho; a gaveta abre por "Ajuda sobre esta tela", no menu da foto e,
// no celular, no "Mais" (contexts/HelpDrawerContext.tsx). Componente "burro": quem abre e fecha é o contexto.
// O conteúdo (que traz os artigos e o marked) só carrega quando a gaveta abre — o resto do sistema continua leve.

const HelpDrawerContent = React.lazy(() => import('./HelpDrawerContent.tsx'));

interface HelpDrawerProps {
  onClose: () => void;
}

const HelpDrawer: React.FC<HelpDrawerProps> = ({ onClose }) => {
  const location = useLocation();

  // fecha com Esc; e fecha ao trocar de tela por um link da própria gaveta (o conteúdo chama onClose)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Ajuda sobre esta tela">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="absolute inset-y-0 right-0 flex w-full flex-col bg-white shadow-2xl sm:w-[420px]">
        <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-4 py-3">
          <span className="flex items-center gap-2 text-sm font-bold text-gray-800">
            <CircleQuestionMark size={18} className="text-primary-600" /> Ajuda sobre esta tela
          </span>
          <button type="button" onClick={onClose} aria-label="Fechar a ajuda" className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <Suspense fallback={<p className="p-4 text-sm text-gray-400">Carregando a ajuda…</p>}>
            <HelpDrawerContent pathname={location.pathname} search={location.search} onClose={onClose} />
          </Suspense>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default HelpDrawer;
