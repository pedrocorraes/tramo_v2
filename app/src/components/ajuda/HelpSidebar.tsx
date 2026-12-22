import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { getHelpContent, isForRole, HelpModule } from '../../services/helpContent.ts';

// Central de Ajuda — a lateral: os módulos e os artigos do módulo aberto (planta, seção 3.2). A chave "Só o que vale
// para mim" (decisão 4, ligada por padrão) esconde os artigos que não valem para o papel de quem lê; a busca mostra tudo.

interface Props {
  role: string | null;
  moduloAberto: string | null;
  artigoAtual: string | null;
  soMeuPapel: boolean;
  onToggleSoMeuPapel: (v: boolean) => void;
  onAbrirModulo: (id: string | null) => void;
  /** chamado ao escolher um artigo (a gaveta do celular fecha) */
  onNavigate?: () => void;
}

const HelpSidebar: React.FC<Props> = ({ role, moduloAberto, artigoAtual, soMeuPapel, onToggleSoMeuPapel, onAbrirModulo, onNavigate }) => {
  const content = getHelpContent();
  const modulosComArtigos: { modulo: HelpModule; artigos: ReturnType<typeof visibleArticles> }[] = content.modulos
    .map((modulo) => ({ modulo, artigos: visibleArticles(modulo.id, role, soMeuPapel) }))
    .filter((m) => m.artigos.length > 0);

  return (
    <nav aria-label="Módulos da ajuda" className="text-sm">
      <Link to="/ajuda" onClick={onNavigate} className="mb-3 block text-xs font-bold uppercase tracking-wide text-gray-400 hover:text-primary-600">
        Central de Ajuda
      </Link>
      <label className="mb-3 flex cursor-pointer items-center gap-2 text-xs text-gray-500">
        <input
          type="checkbox"
          checked={soMeuPapel}
          onChange={(e) => onToggleSoMeuPapel(e.target.checked)}
          className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
        />
        Só o que vale para mim
      </label>
      <ul className="space-y-0.5">
        {modulosComArtigos.map(({ modulo, artigos }) => {
          const aberto = moduloAberto === modulo.id;
          return (
            <li key={modulo.id}>
              <button
                type="button"
                onClick={() => onAbrirModulo(aberto ? null : modulo.id)}
                aria-expanded={aberto}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left font-medium ${aberto ? 'text-primary-700' : 'text-gray-700 hover:bg-gray-50'}`}
              >
                <span className="truncate">{modulo.nome}</span>
                {aberto ? <ChevronDown size={14} className="shrink-0 text-gray-400" /> : <ChevronRight size={14} className="shrink-0 text-gray-400" />}
              </button>
              {aberto && (
                <ul className="mb-1 ml-2 border-l border-gray-200 pl-2">
                  {artigos.map((a) => {
                    const atual = a.meta.id === artigoAtual;
                    return (
                      <li key={a.meta.id}>
                        <Link
                          to={`/ajuda/${a.meta.id}`}
                          onClick={onNavigate}
                          aria-current={atual ? 'page' : undefined}
                          className={`block rounded-md px-2 py-1 text-[13px] leading-snug ${atual ? 'bg-primary-50 font-semibold text-primary-700' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'}`}
                        >
                          {a.meta.titulo}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

/** Os artigos do módulo, escondendo os que não valem para o papel quando a chave está ligada */
export const visibleArticles = (moduloId: string, role: string | null, soMeuPapel: boolean) =>
  (getHelpContent().porModulo.get(moduloId) ?? []).filter((a) => !soMeuPapel || isForRole(a.meta, role));

export default HelpSidebar;
