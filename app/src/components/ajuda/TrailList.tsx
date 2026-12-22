import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { HelpArticle } from '../../services/helpContent.ts';

// Central de Ajuda — a trilha "Primeiros Passos": uma lista numerada que aponta para os artigos (planta, seção 1.1).
// Os passos já vêm filtrados pelo papel de quem lê (trailFor). Abrir por aqui leva `?trilha=1`: o artigo mostra
// "Passo N de M" e o anterior/próximo seguem a trilha.

interface Props {
  nome: string;
  descricao: string;
  passos: HelpArticle[];
  /** o passo atual (dentro de um artigo da trilha) */
  atualId?: string;
  compact?: boolean;
}

const TrailList: React.FC<Props> = ({ nome, descricao, passos, atualId, compact }) => (
  <section aria-label={nome} className={compact ? '' : 'rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6'}>
    {!compact && (
      <div className="mb-4">
        <h2 className="text-lg font-bold text-gray-900">{nome}</h2>
        <p className="text-sm text-gray-500">{descricao}</p>
      </div>
    )}
    <ol className="space-y-1">
      {passos.map((a, i) => {
        const atual = a.meta.id === atualId;
        return (
          <li key={a.meta.id}>
            <Link
              to={`/ajuda/${a.meta.id}?trilha=1`}
              aria-current={atual ? 'page' : undefined}
              className={`group flex items-start gap-3 rounded-xl px-2 py-2 transition-colors ${atual ? 'bg-primary-50' : 'hover:bg-gray-50'}`}
            >
              <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${atual ? 'bg-primary-600 text-white' : 'bg-primary-100 text-primary-700'}`}>
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-sm font-semibold ${atual ? 'text-primary-700' : 'text-gray-900 group-hover:text-primary-700'}`}>{a.meta.titulo}</span>
                {!compact && <span className="block text-xs text-gray-500">{a.meta.resumo}</span>}
              </span>
              <ChevronRight size={16} className="mt-1 shrink-0 text-gray-300 group-hover:text-primary-500" />
            </Link>
          </li>
        );
      })}
    </ol>
  </section>
);

export default TrailList;
