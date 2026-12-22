// Central de Ajuda (Fase 2) — a "camada de serviço" da ajuda (planta, seções 3.1 a 3.5). Sem banco: os artigos vivem
// em docs/ajuda/artigos/**/*.md (lidos pelo Vite como texto), o índice dos módulos e da trilha em docs/ajuda/modulos.json
// e os prints em docs/ajuda/prints/<artigo>/<nn>-<nome>--<largura>.webp (lidos como endereço). Tudo entra só no pedaço de
// código da ajuda, que carrega quando alguém a abre — as outras telas não ficam mais pesadas.

import { parseHelpFile, headingsOf, HelpFrontmatter } from '../utils/helpFrontmatter.ts';
import { HelpSearchIndex, plainText } from '../utils/helpSearch.ts';

export interface HelpModule {
  id: string;
  nome: string;
  descricao: string;
}

export interface HelpTrail {
  nome: string;
  descricao: string;
  passos: string[];
}

export interface HelpArticle {
  meta: HelpFrontmatter;
  body: string;
  secoes: { text: string; id: string }[];
  /** o arquivo de origem (para mensagens) */
  arquivo: string;
}

export interface HelpContent {
  modulos: HelpModule[];
  trilha: HelpTrail;
  artigos: Map<string, HelpArticle>;
  /** os artigos de cada módulo, na ordem (`ordem`, depois título) */
  porModulo: Map<string, HelpArticle[]>;
  busca: HelpSearchIndex;
}

/** Sócio, Administrador e Gerente — "a gestão" (planta, seção 0) */
export const MANAGEMENT_ROLES = ['owner', 'admin', 'manager'];
const ROLE_ORDER = ['owner', 'admin', 'manager', 'team', 'member', 'guest'];

const rawArticles = import.meta.glob('/docs/ajuda/artigos/**/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const rawModulos = import.meta.glob('/docs/ajuda/modulos.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const printFiles = import.meta.glob('/docs/ajuda/prints/**/*.webp', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

let cache: HelpContent | null = null;

const byOrder = (a: HelpArticle, b: HelpArticle) =>
  a.meta.ordem - b.meta.ordem || a.meta.titulo.localeCompare(b.meta.titulo, 'pt-BR');

/** Lê tudo uma vez (os arquivos já vêm no pacote; aqui só se monta o índice) */
export const getHelpContent = (): HelpContent => {
  if (cache) return cache;
  const modulosJson = JSON.parse(Object.values(rawModulos)[0] ?? '{"modulos":[],"trilha":{"nome":"","descricao":"","passos":[]}}') as {
    modulos: HelpModule[];
    trilha: HelpTrail;
  };
  const artigos = new Map<string, HelpArticle>();
  for (const [file, raw] of Object.entries(rawArticles)) {
    const { meta, body } = parseHelpFile(raw);
    if (!meta.id) continue;
    artigos.set(meta.id, { meta, body, secoes: headingsOf(body), arquivo: file });
  }
  const porModulo = new Map<string, HelpArticle[]>();
  for (const a of artigos.values()) {
    const list = porModulo.get(a.meta.modulo) ?? [];
    list.push(a);
    porModulo.set(a.meta.modulo, list);
  }
  porModulo.forEach((list) => list.sort(byOrder));
  const busca = new HelpSearchIndex(
    Array.from(artigos.values()).map((a) => ({
      id: a.meta.id,
      titulo: a.meta.titulo,
      resumo: a.meta.resumo,
      palavras_chave: a.meta.palavras_chave,
      secoes: a.secoes,
      texto: a.body,
    })),
  );
  cache = { modulos: modulosJson.modulos, trilha: modulosJson.trilha, artigos, porModulo, busca };
  return cache;
};

export const getArticle = (id: string | undefined): HelpArticle | null => (id ? getHelpContent().artigos.get(id) ?? null : null);

export const getModule = (id: string): HelpModule | null => getHelpContent().modulos.find((m) => m.id === id) ?? null;

/** O artigo vale para este papel? (sem papel conhecido, vale tudo) */
export const isForRole = (meta: HelpFrontmatter, role: string | null | undefined): boolean =>
  !role || meta.papeis.length === 0 || meta.papeis.includes(role);

/** Só a gestão (Sócio, Administrador e Gerente) — a busca marca "para a gestão" (decisão 4) */
export const isManagementOnly = (meta: HelpFrontmatter): boolean =>
  meta.papeis.length > 0 && meta.papeis.every((r) => MANAGEMENT_ROLES.includes(r));

/** Os papéis do artigo na ordem da hierarquia (a caixa "Quem pode") */
export const rolesInOrder = (papeis: string[]): string[] =>
  [...papeis].sort((a, b) => ROLE_ORDER.indexOf(a) - ROLE_ORDER.indexOf(b));

/** A trilha para este papel: os passos que valem para ele (Coordenador e Colaborador veem só os seus) */
export const trailFor = (role: string | null | undefined): HelpArticle[] => {
  const { trilha, artigos } = getHelpContent();
  return trilha.passos
    .map((id) => artigos.get(id))
    .filter((a): a is HelpArticle => !!a && isForRole(a.meta, role));
};

/** Anterior e próximo dentro do módulo, ou na trilha quando o artigo foi aberto por ela */
export const neighborsOf = (
  id: string,
  role: string | null | undefined,
  viaTrilha: boolean,
): { anterior: HelpArticle | null; proximo: HelpArticle | null; passo: number | null; total: number | null } => {
  const content = getHelpContent();
  const article = content.artigos.get(id);
  if (!article) return { anterior: null, proximo: null, passo: null, total: null };
  const list = viaTrilha ? trailFor(role) : (content.porModulo.get(article.meta.modulo) ?? []);
  const i = list.findIndex((a) => a.meta.id === id);
  if (i < 0) return { anterior: null, proximo: null, passo: null, total: null };
  return {
    anterior: i > 0 ? list[i - 1] : null,
    proximo: i < list.length - 1 ? list[i + 1] : null,
    passo: viaTrilha ? i + 1 : null,
    total: viaTrilha ? list.length : null,
  };
};

/** Relacionados: os do cabeçalho que existem, completados pelo mesmo módulo até 5 */
export const relatedOf = (id: string): HelpArticle[] => {
  const content = getHelpContent();
  const article = content.artigos.get(id);
  if (!article) return [];
  const out: HelpArticle[] = [];
  for (const rid of article.meta.relacionados) {
    const a = content.artigos.get(rid);
    if (a && a.meta.id !== id && !out.includes(a)) out.push(a);
  }
  for (const a of content.porModulo.get(article.meta.modulo) ?? []) {
    if (out.length >= 5) break;
    if (a.meta.id !== id && !out.includes(a)) out.push(a);
  }
  return out.slice(0, 5);
};

// ---- "Ajuda sobre esta tela": o mapa tela → artigo sai do cabeçalho (`rotas`); vence o padrão mais específico ----

interface RoutePattern {
  article: HelpArticle;
  regex: RegExp;
  tab: string | null;
  /** Item 300 (R4-19): a vista dentro da aba (`?view=gantt`, `?view=history`, `?view=hours` na página do projeto) */
  view: string | null;
  /** maior = mais específico: segmentos fixos valem 2, parâmetros 1, a aba e a vista valem 10 cada */
  peso: number;
}

let routeCache: RoutePattern[] | null = null;

const compileRoute = (article: HelpArticle, rota: string): RoutePattern | null => {
  const [pathPart, query] = rota.split('?');
  const path = pathPart.trim();
  if (!path.startsWith('/')) return null;
  const params = query ? new URLSearchParams(query) : null;
  const tab = params ? params.get('tab') : null;
  const view = params ? params.get('view') : null;
  let peso = (tab ? 10 : 0) + (view ? 10 : 0);
  const segments = path.split('/').filter(Boolean);
  const re = segments
    .map((s) => {
      if (s.startsWith(':')) { peso += 1; return '[^/]+'; }
      peso += 2;
      return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');
  return { article, regex: new RegExp(`^/${re}/?$`), tab, view, peso };
};

const routePatterns = (): RoutePattern[] => {
  if (routeCache) return routeCache;
  const out: RoutePattern[] = [];
  for (const a of getHelpContent().artigos.values()) {
    for (const rota of a.meta.rotas) {
      const p = compileRoute(a, rota);
      if (p) out.push(p);
    }
  }
  routeCache = out;
  return out;
};

/** O artigo da tela em que a pessoa está (ou null, quando a tela ainda não tem artigo) */
export const articleForLocation = (pathname: string, search: string): HelpArticle | null => {
  const params = new URLSearchParams(search);
  const tab = params.get('tab');
  // Item 300 (R4-19): a página do projeto guarda a vista em `?view=` (gantt, history, hours); a aba Processos é a padrão
  const view = params.get('view');
  let best: RoutePattern | null = null;
  for (const p of routePatterns()) {
    if (!p.regex.test(pathname)) continue;
    if (p.tab && p.tab !== tab) continue;
    if (p.view && p.view !== view) continue;
    if (!best || p.peso > best.peso) best = p;
  }
  return best ? best.article : null;
};

// ---- prints ----

export interface PrintSources {
  d1280: string | null;
  d390: string | null;
}

/** `print:<artigo>/<nn>-<nome>` → os dois endereços (1280 e 390); null quando o print ainda não existe */
export const printSources = (ref: string): PrintSources | null => {
  const m = ref.replace(/^print:/, '').match(/^([a-z0-9-]+)\/([a-z0-9-]+)$/);
  if (!m) return null;
  const base = `/docs/ajuda/prints/${m[1]}/${m[2]}`;
  const d1280 = printFiles[`${base}--1280.webp`] ?? null;
  const d390 = printFiles[`${base}--390.webp`] ?? null;
  if (!d1280 && !d390) return null;
  return { d1280, d390 };
};

/** O texto sem formatação de um artigo */
export const articlePlainText = (article: HelpArticle): string => plainText(article.body);
