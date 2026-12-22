import React from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ExternalLink } from 'lucide-react';
import { articleForLocation, getHelpContent, trailFor, getModule } from '../../services/helpContent.ts';
import { useUserRole } from '../../hooks/useUserRole.ts';
import HelpSearch from './HelpSearch.tsx';
import ArticleView from './ArticleView.tsx';
import ArtigoUtilCard from './ArtigoUtilCard.tsx';
import { QuemPodeBox, PlanoBox } from './ArticleBoxes.tsx';

// Central de Ajuda — o conteúdo da gaveta "Ajuda sobre esta tela" (menu da foto e "Mais"; antes o "?" do cabeçalho): o artigo da tela (pelo mapa `rotas` dos cabeçalhos), sem sair dela;
// "Abrir na Central de Ajuda"; e a busca. Tela sem artigo: a busca e o caminho para a Central (planta, seção 3.5).

interface Props {
  pathname: string;
  search: string;
  onClose: () => void;
}

const HelpDrawerContent: React.FC<Props> = ({ pathname, search, onClose }) => {
  const role = useUserRole();
  const article = articleForLocation(pathname, search);
  const { trilha } = getHelpContent();
  const passos = trailFor(role);
  const modulo = article ? getModule(article.meta.modulo) : null;

  return (
    <div className="space-y-4 p-4">
      <HelpSearch onNavigate={onClose} placeholder="Buscar na ajuda" />

      {article ? (
        <article>
          <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400">{modulo?.nome ?? 'Ajuda'}</p>
          <h2 className="mt-0.5 text-lg font-bold leading-snug text-gray-900">{article.meta.titulo}</h2>
          <p className="mt-1 text-sm text-gray-500">{article.meta.resumo}</p>
          <div className="mt-3 space-y-2">
            <QuemPodeBox meta={article.meta} compact />
            <PlanoBox meta={article.meta} compact />
          </div>
          <Link
            to={`/ajuda/${article.meta.id}`}
            onClick={onClose}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-primary-700"
          >
            <ExternalLink size={14} /> Abrir na Central de Ajuda
          </Link>
          <ArticleView article={article} onNavigate={onClose} className="ajuda-artigo--gaveta mt-4" />
          <ArtigoUtilCard key={article.meta.id} artigo={article.meta.id} versao={article.meta.atualizado_em} compact />
        </article>
      ) : (
        <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-4 text-sm text-gray-600">
          <p className="font-semibold text-gray-800">Esta tela ainda não tem um artigo.</p>
          <p className="mt-1">Procure acima pelo nome do botão ou da tela, ou abra a Central de Ajuda.</p>
          <Link to="/ajuda" onClick={onClose} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-primary-700">
            <BookOpen size={14} /> Abrir a Central de Ajuda
          </Link>
        </div>
      )}

      {passos.length > 0 && (
        <div className="border-t border-gray-100 pt-4">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-gray-400">{trilha.nome}</p>
          <ol className="space-y-1">
            {passos.map((a, i) => (
              <li key={a.meta.id}>
                <Link to={`/ajuda/${a.meta.id}?trilha=1`} onClick={onClose} className="flex items-start gap-2 rounded-lg px-1 py-1 text-sm text-gray-700 hover:bg-gray-50 hover:text-primary-700">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-100 text-[11px] font-bold text-primary-700">{i + 1}</span>
                  <span className="min-w-0">{a.meta.titulo}</span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
};

export default HelpDrawerContent;
