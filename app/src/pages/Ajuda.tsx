import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, ChevronRight, LayoutList, ListTree, X } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useUserRole } from '../hooks/useUserRole.ts';
import { useIsMobile } from '../hooks/useIsMobile.ts';
import {
  getHelpContent, getArticle, getModule, isForRole, trailFor, neighborsOf, relatedOf, HelpArticle,
} from '../services/helpContent.ts';
import HelpSearch from '../components/ajuda/HelpSearch.tsx';
import TrailList from '../components/ajuda/TrailList.tsx';
import HelpSidebar from '../components/ajuda/HelpSidebar.tsx';
import OnThisPage from '../components/ajuda/OnThisPage.tsx';
import ArticleView from '../components/ajuda/ArticleView.tsx';
import ArtigoUtilCard from '../components/ajuda/ArtigoUtilCard.tsx';
import { QuemPodeBox, PlanoBox } from '../components/ajuda/ArticleBoxes.tsx';

// Central de Ajuda (Fase 2) — /ajuda (início) e /ajuda/:id (artigo). Planta, seção 3.2; decisões do Pedro de
// 26/10/2026: a trilha se chama "Primeiros Passos"; a lateral esconde o que não vale para o papel (a busca mostra
// tudo); no celular a lateral e o "Nesta página" viram dois botões que abrem gavetas; modo escuro pelas classes de sempre.

const SO_MEU_PAPEL_KEY = '@tramo:ajudaSoMeuPapel';

const readSoMeuPapel = (): boolean => {
  try { return localStorage.getItem(SO_MEU_PAPEL_KEY) !== 'nao'; } catch { return true; }
};

const Ajuda: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const role = useUserRole();
  const isMobile = useIsMobile();
  const [soMeuPapel, setSoMeuPapel] = useState<boolean>(readSoMeuPapel);
  const [moduloAberto, setModuloAberto] = useState<string | null>(null);
  const [gaveta, setGaveta] = useState<'modulos' | 'secoes' | null>(null);

  const article = getArticle(id);
  const viaTrilha = searchParams.get('trilha') === '1';

  useEffect(() => {
    try { localStorage.setItem(SO_MEU_PAPEL_KEY, soMeuPapel ? 'sim' : 'nao'); } catch { /* sem localStorage */ }
  }, [soMeuPapel]);

  // o módulo do artigo aberto fica expandido na lateral
  useEffect(() => { if (article) setModuloAberto(article.meta.modulo); }, [article]);

  // ao abrir um artigo (ou um resultado da busca com #secao), rola até a seção ou até o topo
  useEffect(() => {
    setGaveta(null);
    const hash = window.location.hash.replace(/^#/, '');
    const el = hash ? document.getElementById(hash) : null;
    if (el) el.scrollIntoView({ block: 'start' });
    else document.querySelector('main')?.scrollTo({ top: 0 });
  }, [id]);

  if (id && !article) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <Link to="/ajuda" className="text-sm text-primary-600 hover:underline">← Central de Ajuda</Link>
        <h1 className="mt-4 text-2xl font-bold text-gray-900">Este artigo não existe</h1>
        <p className="mt-2 text-gray-500">O endereço pode ter mudado. Use a busca para achar o assunto.</p>
        <div className="mt-4"><HelpSearch size="grande" /></div>
      </div>
    );
  }

  if (!article) return <HelpHome role={role} />;
  return (
    <HelpArticlePage
      article={article}
      role={role}
      isMobile={isMobile}
      viaTrilha={viaTrilha}
      soMeuPapel={soMeuPapel}
      setSoMeuPapel={setSoMeuPapel}
      moduloAberto={moduloAberto}
      setModuloAberto={setModuloAberto}
      gaveta={gaveta}
      setGaveta={setGaveta}
      navigate={navigate}
    />
  );
};

// ---- início ----

const HelpHome: React.FC<{ role: string | null }> = ({ role }) => {
  const content = getHelpContent();
  const passos = trailFor(role);
  const modulos = content.modulos
    .filter((m) => m.id !== 'comece' && m.id !== 'conceitos' && m.id !== 'faq')
    .map((m) => ({ modulo: m, artigos: (content.porModulo.get(m.id) ?? []).filter((a) => isForRole(a.meta, role)) }))
    .filter((m) => m.artigos.length > 0);
  const extras = ['conceitos', 'faq']
    .map((mid) => ({ modulo: getModule(mid), artigos: (content.porModulo.get(mid) ?? []).filter((a) => isForRole(a.meta, role)) }))
    .filter((m) => m.modulo && m.artigos.length > 0);

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900 md:text-3xl">
          <BookOpen className="text-primary-600" size={28} /> Central de Ajuda
        </h1>
        <p className="mt-1 text-gray-500">Como usar o Tramo, tela por tela. Procure pelo nome do botão ou da tela, ou siga a trilha.</p>
      </div>
      <HelpSearch size="grande" autoFocus={false} />

      {passos.length > 0 && <TrailList nome={content.trilha.nome} descricao={content.trilha.descricao} passos={passos} />}

      {modulos.length > 0 && (
        <section aria-label="Módulos">
          <h2 className="mb-3 text-lg font-bold text-gray-900">Por módulo</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {modulos.map(({ modulo, artigos }) => (
              <ModuleCard key={modulo.id} nome={modulo.nome} descricao={modulo.descricao} artigos={artigos} />
            ))}
          </div>
        </section>
      )}

      {extras.map(({ modulo, artigos }) => (
        <section key={modulo!.id} aria-label={modulo!.nome}>
          <h2 className="mb-1 text-lg font-bold text-gray-900">{modulo!.nome}</h2>
          <p className="mb-3 text-sm text-gray-500">{modulo!.descricao}</p>
          <ul className="grid gap-1 sm:grid-cols-2">
            {artigos.map((a) => (
              <li key={a.meta.id}>
                <Link to={`/ajuda/${a.meta.id}`} className="block rounded-lg px-2 py-1.5 text-sm text-gray-700 hover:bg-white hover:text-primary-700">{a.meta.titulo}</Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};

const ModuleCard: React.FC<{ nome: string; descricao: string; artigos: HelpArticle[] }> = ({ nome, descricao, artigos }) => {
  const [todos, setTodos] = useState(false);
  const lista = todos ? artigos : artigos.slice(0, 3);
  return (
    <div className="flex flex-col rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <h3 className="font-bold text-gray-900">{nome}</h3>
      <p className="mb-2 text-xs text-gray-500">{descricao}</p>
      <ul className="space-y-0.5">
        {lista.map((a) => (
          <li key={a.meta.id}>
            <Link to={`/ajuda/${a.meta.id}`} className="flex items-start gap-1.5 rounded-md px-1 py-1 text-sm text-gray-700 hover:bg-gray-50 hover:text-primary-700">
              <ChevronRight size={14} className="mt-1 shrink-0 text-gray-300" />
              <span>{a.meta.titulo}</span>
            </Link>
          </li>
        ))}
      </ul>
      {artigos.length > 3 && (
        <button type="button" onClick={() => setTodos((v) => !v)} className="mt-2 self-start text-xs font-semibold text-primary-600 hover:underline">
          {todos ? 'Mostrar menos' : `Ver todos (${artigos.length})`}
        </button>
      )}
    </div>
  );
};

// ---- artigo ----

interface ArticlePageProps {
  article: HelpArticle;
  role: string | null;
  isMobile: boolean;
  viaTrilha: boolean;
  soMeuPapel: boolean;
  setSoMeuPapel: (v: boolean) => void;
  moduloAberto: string | null;
  setModuloAberto: (v: string | null) => void;
  gaveta: 'modulos' | 'secoes' | null;
  setGaveta: (v: 'modulos' | 'secoes' | null) => void;
  navigate: ReturnType<typeof useNavigate>;
}

const HelpArticlePage: React.FC<ArticlePageProps> = ({
  article, role, isMobile, viaTrilha, soMeuPapel, setSoMeuPapel, moduloAberto, setModuloAberto, gaveta, setGaveta,
}) => {
  const content = getHelpContent();
  const modulo = getModule(article.meta.modulo);
  const { anterior, proximo, passo, total } = neighborsOf(article.meta.id, role, viaTrilha);
  const relacionados = relatedOf(article.meta.id);
  const atualizado = article.meta.atualizado_em ? format(parseISO(article.meta.atualizado_em), "d 'de' MMMM 'de' yyyy", { locale: ptBR }) : null;
  const sufixo = viaTrilha ? '?trilha=1' : '';
  const foraDoPapel = !isForRole(article.meta, role);

  const sidebar = (
    <HelpSidebar
      role={role}
      moduloAberto={moduloAberto}
      artigoAtual={article.meta.id}
      soMeuPapel={soMeuPapel}
      onToggleSoMeuPapel={setSoMeuPapel}
      onAbrirModulo={setModuloAberto}
      onNavigate={() => setGaveta(null)}
    />
  );
  const secoes = <OnThisPage secoes={article.secoes} onNavigate={() => setGaveta(null)} />;

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6">
      <div className="lg:grid lg:grid-cols-[230px_minmax(0,1fr)_200px] lg:gap-8">
        {!isMobile && (
          <aside className="hidden lg:block">
            <div className="sticky top-4 max-h-[calc(100vh-7rem)] overflow-y-auto pr-2">{sidebar}</div>
          </aside>
        )}

        <article className="min-w-0">
          {/* caminho */}
          <nav aria-label="Caminho" className="mb-3 flex flex-wrap items-center gap-1 text-xs text-gray-500">
            <Link to="/ajuda" className="hover:text-primary-600">Ajuda</Link>
            <ChevronRight size={12} className="text-gray-300" />
            {viaTrilha && passo ? (
              <>
                <Link to="/ajuda" className="hover:text-primary-600">{content.trilha.nome}</Link>
                <ChevronRight size={12} className="text-gray-300" />
                <span>Passo {passo} de {total}</span>
              </>
            ) : (
              <span>{modulo?.nome ?? article.meta.modulo}</span>
            )}
            <ChevronRight size={12} className="text-gray-300" />
            <span className="text-gray-700">{article.meta.titulo}</span>
          </nav>

          {isMobile && (
            <div className="mb-3 flex gap-2">
              <button type="button" onClick={() => setGaveta('modulos')} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700">
                <ListTree size={14} /> Módulos
              </button>
              {article.secoes.length > 0 && (
                <button type="button" onClick={() => setGaveta('secoes')} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700">
                  <LayoutList size={14} /> Nesta página
                </button>
              )}
            </div>
          )}

          <h1 className="text-2xl font-bold leading-tight text-gray-900 md:text-3xl">{article.meta.titulo}</h1>
          <p className="mt-2 text-base text-gray-600">{article.meta.resumo}</p>

          <div className="mt-4 space-y-2">
            <QuemPodeBox meta={article.meta} />
            <PlanoBox meta={article.meta} />
            {foraDoPapel && (
              <p className="text-xs text-gray-500">Este artigo descreve uma parte do Tramo que o seu papel não usa. Ele continua aqui para você entender como o escritório trabalha.</p>
            )}
          </div>

          <ArticleView article={article} className="mt-6" />
          {/* Bloco 61: "Este artigo foi útil?" (some sem o bloco no banco) */}
          <ArtigoUtilCard key={article.meta.id} artigo={article.meta.id} versao={article.meta.atualizado_em} />

          {relacionados.length > 0 && (
            <section aria-label="Relacionados" className="mt-10 rounded-xl border border-gray-200 bg-white p-4">
              <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-gray-500">Relacionados</h2>
              <ul className="grid gap-1 sm:grid-cols-2">
                {relacionados.map((a) => (
                  <li key={a.meta.id}>
                    <Link to={`/ajuda/${a.meta.id}`} className="flex items-start gap-1.5 rounded-md px-1 py-1 text-sm text-gray-700 hover:bg-gray-50 hover:text-primary-700">
                      <ChevronRight size={14} className="mt-1 shrink-0 text-gray-300" />
                      <span>{a.meta.titulo}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* revisão de 27/10/2026: grid-cols-1 no celular — sem coluna definida, um título longo esticava a grade e a página
              rolava de lado (o "truncate" só corta com a largura limitada) */}
          <nav aria-label="Anterior e próximo" className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {anterior ? (
              <Link to={`/ajuda/${anterior.meta.id}${sufixo}`} className="flex min-w-0 items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm hover:border-primary-300">
                <ArrowLeft size={16} className="shrink-0 text-gray-400" />
                <span className="min-w-0"><span className="block text-[11px] uppercase tracking-wide text-gray-400">Anterior</span><span className="block truncate font-semibold text-gray-800">{anterior.meta.titulo}</span></span>
              </Link>
            ) : <span />}
            {proximo && (
              <Link to={`/ajuda/${proximo.meta.id}${sufixo}`} className="flex min-w-0 items-center justify-end gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-right text-sm hover:border-primary-300">
                <span className="min-w-0"><span className="block text-[11px] uppercase tracking-wide text-gray-400">Próximo</span><span className="block truncate font-semibold text-gray-800">{proximo.meta.titulo}</span></span>
                <ArrowRight size={16} className="shrink-0 text-gray-400" />
              </Link>
            )}
          </nav>

          {atualizado && <p className="mt-6 text-xs text-gray-400">Atualizado em {atualizado}.</p>}
        </article>

        {!isMobile && (
          <aside className="hidden lg:block">
            <div className="sticky top-4">{secoes}</div>
          </aside>
        )}
      </div>

      {isMobile && gaveta && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={gaveta === 'modulos' ? 'Módulos' : 'Nesta página'}>
          <div className="absolute inset-0 bg-black/40" onClick={() => setGaveta(null)} />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[85dvh] flex-col rounded-t-2xl bg-white shadow-2xl pb-[env(safe-area-inset-bottom)]">
            <div className="flex shrink-0 items-center justify-between border-b border-gray-100 px-4 py-3">
              <span className="text-sm font-bold text-gray-800">{gaveta === 'modulos' ? 'Módulos' : 'Nesta página'}</span>
              <button type="button" onClick={() => setGaveta(null)} aria-label="Fechar" className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100"><X size={18} /></button>
            </div>
            <div className="min-h-0 overflow-y-auto px-4 py-3">{gaveta === 'modulos' ? sidebar : secoes}</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Ajuda;
