/**
 * projectItemsView.ts — Item 302 (Parte 7): o que o card "Eletros e mobiliário" mostra, montado a partir das linhas de
 * project_items e do briefing do projeto (um por projeto): cômodo, família, detalhe, "já possui", "do briefing" /
 * "fora do briefing", quantidade (soma das partes do item), divisão e o aviso "o briefing diz X, os itens somam Y".
 * Função pura — o card só desenha. Sem briefing (projeto sem briefing, convidado construtor que não lê briefing,
 * briefing antigo sem itensProjeto): tudo é "sem cômodo" e o card mostra a lista corrida de hoje.
 */
import { comodoOrder, describeChave, listBriefingItems, type BriefingItemRef, type DisplayFamily, type ItemOrigin } from './briefingItems.ts';
import { readItensProjeto, syncIsOn, type ItensProjetoMap } from './itensProjeto.ts';

export interface ProjectItemLite {
  id: string;
  name: string;
  dimensions: string | null;
  notes: string | null;
  link_url: string | null;
  image_url: string | null;
  created_at: string;
  created_by: string | null;
}

export interface BriefingForItems {
  id: string;
  data: any;
  visibility: unknown;
  /** o modelo (para o kit do "Trazer itens do briefing" — Parte 10) */
  template_id?: string | null;
}

export interface ItemView<T extends ProjectItemLite = ProjectItemLite> {
  item: T;
  /** chaves do briefing ligadas a este item (vazio = criado à mão) */
  chaves: string[];
  comodoKey: string | null;
  comodo: string | null;
  familia: DisplayFamily | null;
  origem: ItemOrigin | null;
  detalhe?: string;
  jaPossui: boolean;
  /** ligado ao briefing, mas nenhuma das chaves continua marcada */
  foraDoBriefing: boolean;
  /** quantidade mostrada: soma das partes deste item nas chaves ligadas (0 = criado à mão, sem quantidade) */
  qtd: number;
  /** faz parte de uma entrada dividida (2+ partes) */
  dividido: boolean;
  /** "o briefing diz X, os itens somam Y" */
  aviso?: string;
  /** a divisão da entrada: "4 un. (2 + 2)" */
  divisaoTexto?: string;
  /** item do kit com a quantidade definida à mão no lápis (a sincronia não acerta) */
  qtdManual: boolean;
  /** a quantidade que o briefing manda hoje (uma chave só; para o "Voltar ao automático") */
  qtdBriefing?: number;
}

export interface ItemGroup<T extends ProjectItemLite = ProjectItemLite> {
  key: string;
  comodo: string;
  items: ItemView<T>[];
  jaPossui: number;
}

export type FamilyFilter = 'todos' | DisplayFamily;

/** ajuste 5 (b): item apagado no card cuja chave continua marcada no briefing (a linha "Apagados aqui e ainda no briefing") */
export interface ApagadoView {
  chave: string;
  nome: string;
  comodoKey: string;
  comodo: string;
}

export interface ItemsViewModel<T extends ProjectItemLite = ProjectItemLite> {
  views: ItemView<T>[];
  /** apagados no card e ainda marcados no briefing, na ordem do briefing (vazio sem sincronia) */
  apagados: ApagadoView[];
  /** grupos por cômodo, na ordem do briefing (os cômodos removidos depois dos conhecidos) */
  groups: ItemGroup<T>[];
  /** criados à mão (ou sem briefing) */
  semComodo: ItemView<T>[];
  counts: Record<FamilyFilter, number>;
  /** há briefing com a sincronia ligada (os grupos e o filtro fazem sentido) */
  agrupado: boolean;
}

export const SEM_COMODO_KEY = '__sem_comodo__';

const emptyCounts = (): Record<FamilyFilter, number> => ({ todos: 0, eletro: 0, mobiliario: 0, loucas: 0 });

const divisaoTexto = (qtdBriefing: number, partes: number[]): string | undefined =>
  partes.length >= 2 ? `${qtdBriefing} un. (${partes.join(' + ')})` : undefined;

export const buildItemsView = <T extends ProjectItemLite>(items: T[], briefing: BriefingForItems | null): ItemsViewModel<T> => {
  const counts = emptyCounts();
  const data = briefing?.data;
  const map: ItensProjetoMap = data ? readItensProjeto(data) : {};
  const agrupado = !!data && !!data.itensProjeto && typeof data.itensProjeto === 'object';
  const refs: BriefingItemRef[] = agrupado ? listBriefingItems(data, briefing!.visibility) : [];
  const refByChave = new Map(refs.map((r) => [r.chave, r]));
  const existingIds = new Set(items.map((i) => i.id));

  // item → chaves (entradas que o apontam)
  const chavesByItem = new Map<string, string[]>();
  Object.entries(map).forEach(([chave, entry]) => {
    (entry?.itens || []).forEach((p) => {
      if (!p?.itemId) return;
      const list = chavesByItem.get(p.itemId) || [];
      list.push(chave);
      chavesByItem.set(p.itemId, list);
    });
  });

  const views: ItemView<T>[] = items.map((item) => {
    const chaves = chavesByItem.get(item.id) || [];
    if (chaves.length === 0) {
      counts.todos += 1;
      return { item, chaves, comodoKey: null, comodo: null, familia: null, origem: null, jaPossui: false, foraDoBriefing: false, qtd: 0, dividido: false, qtdManual: false };
    }
    const first = chaves[0];
    const ref = chaves.map((c) => refByChave.get(c)).find(Boolean);
    const info = describeChave(first, data);
    const wantedChaves = chaves.filter((c) => refByChave.has(c));
    let qtd = 0;
    let dividido = false;
    let aviso: string | undefined;
    let divisao: string | undefined;
    chaves.forEach((c) => {
      const entry = map[c];
      if (!entry) return;
      const parts = entry.itens.filter((p) => existingIds.has(p.itemId));
      qtd += parts.filter((p) => p.itemId === item.id).reduce((s, p) => s + (p.qtd || 0), 0);
      if (entry.itens.length >= 2) {
        dividido = true;
        const soma = parts.reduce((s, p) => s + (p.qtd || 0), 0);
        const briefingQtd = refByChave.get(c)?.qtd ?? entry.qtd;
        divisao = divisaoTexto(briefingQtd, parts.map((p) => p.qtd));
        if (soma !== briefingQtd && refByChave.has(c)) aviso = `o briefing diz ${briefingQtd}, os itens somam ${soma}`;
      }
    });
    const familia = ref?.familia ?? info.familia;
    const view: ItemView<T> = {
      item,
      chaves,
      comodoKey: ref?.comodoKey ?? info.comodoKey,
      comodo: ref?.comodo ?? info.comodo,
      familia,
      origem: ref?.origem ?? info.origem,
      detalhe: ref?.detalhe,
      jaPossui: chaves.some((c) => !!data?.jaPossui?.[c]),
      foraDoBriefing: wantedChaves.length === 0,
      qtd,
      dividido,
      aviso,
      divisaoTexto: divisao,
      qtdManual: !dividido && chaves.length === 1 && !!map[chaves[0]]?.qtdManual,
      qtdBriefing: chaves.length === 1 ? refByChave.get(chaves[0])?.qtd : undefined,
    };
    counts.todos += 1;
    if (familia) counts[familia] += 1;
    return view;
  });

  // grupos por cômodo, na ordem do briefing
  const order = agrupado ? comodoOrder(data) : [];
  const groupsMap = new Map<string, ItemGroup<T>>();
  const semComodo: ItemView<T>[] = [];
  views.forEach((v) => {
    if (!v.comodoKey) {
      semComodo.push(v);
      return;
    }
    const g = groupsMap.get(v.comodoKey) || { key: v.comodoKey, comodo: v.comodo || v.comodoKey, items: [], jaPossui: 0 };
    g.items.push(v);
    if (v.jaPossui) g.jaPossui += 1;
    groupsMap.set(v.comodoKey, g);
  });
  const rank = (key: string) => {
    const i = order.indexOf(key);
    return i < 0 ? order.length : i;
  };
  const groups = Array.from(groupsMap.values()).sort((a, b) => rank(a.key) - rank(b.key) || a.comodo.localeCompare(b.comodo, 'pt-BR'));
  // dentro do cômodo: a ordem do briefing (quem tem ref), depois os "fora do briefing" (pela data)
  const refOrder = new Map(refs.map((r) => [r.chave, r.ordem]));
  const viewRank = (v: ItemView<T>) => Math.min(...v.chaves.map((c) => refOrder.get(c) ?? Number.MAX_SAFE_INTEGER));
  groups.forEach((g) => g.items.sort((a, b) => viewRank(a) - viewRank(b) || a.item.created_at.localeCompare(b.item.created_at)));
  semComodo.sort((a, b) => a.item.created_at.localeCompare(b.item.created_at));

  // apagados no card e ainda no briefing: entrada com todas as partes sem item vivo, chave ainda marcada
  const apagados: ApagadoView[] = agrupado
    ? refs
        .filter((r) => {
          const entry = map[r.chave];
          return !!entry && Array.isArray(entry.itens) && !entry.itens.some((p) => p && existingIds.has(p.itemId));
        })
        .map((r) => ({ chave: r.chave, nome: r.nome, comodoKey: r.comodoKey, comodo: r.comodo }))
    : [];

  return { views, apagados, groups, semComodo, counts, agrupado };
};

/** aplica o filtro de família a uma lista de itens do card (os criados à mão só em "Todos" — resposta 5) */
export const filterViews = <T extends ProjectItemLite>(list: ItemView<T>[], filter: FamilyFilter): ItemView<T>[] =>
  filter === 'todos' ? list : list.filter((v) => v.familia === filter);

/** "Cozinha · 8 itens · 2 já possui" */
export const groupHeader = (g: ItemGroup, visibleCount: number): string => {
  const parts = [g.comodo, `${visibleCount} ${visibleCount === 1 ? 'item' : 'itens'}`];
  if (g.jaPossui > 0) parts.push(`${g.jaPossui} já possui`);
  return parts.join(' · ');
};

export const isFamilyFilter = (v: unknown): v is FamilyFilter => v === 'todos' || v === 'eletro' || v === 'mobiliario' || v === 'loucas';

/** a linha do briefing na pré-visualização: "Cozinha · do briefing · 2 un. · 55" · Já possui"; dividido (ajuste 8): "Cozinha · do briefing: 4 un. (3 + 1)" */
export const itemPreviewLine = (v: ItemView | undefined, agrupado: boolean, /** "quantidade definida à mão" — a equipe vê; o portal, não */ manualHint = true): string =>
  v && agrupado && v.chaves.length > 0
    ? [
        v.comodo,
        v.foraDoBriefing ? 'fora do briefing' : v.dividido && v.divisaoTexto ? `do briefing: ${v.divisaoTexto}` : 'do briefing',
        !v.dividido && v.qtd > 1 ? `${v.qtd} un.` : '',
        manualHint && v.qtdManual ? 'quantidade definida à mão' : '',
        v.detalhe,
        v.jaPossui ? 'Já possui' : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

/* ------------------------------------------------------------------ */
/* Item 302 (Parte 9): o clique na LEITURA do briefing                  */
/* ------------------------------------------------------------------ */

/** o que uma chave do briefing tem no card: itens vivos (abre a janela), "pendente" (vai ao sair da edição) ou nada */
export type ItemLinkState = { kind: 'item'; itemIds: string[] } | { kind: 'pendente' } | null;

/**
 * Monta `linkFor(chave)` para a leitura: entrada do mapa com item vivo → o item; chave que o briefing manda, com a
 * sincronia ligada, mas ainda sem item → "pendente"; o resto (briefing antigo, campo sem família, item apagado) → sem clique.
 */
export const buildItemLinker = (data: any, visibility: unknown, existingIds: Set<string>): ((chave: string) => ItemLinkState) => {
  if (!data) return () => null;
  const map = readItensProjeto(data);
  const on = syncIsOn(data);
  const wanted = new Set(on ? listBriefingItems(data, visibility).map((r) => r.chave) : []);
  return (chave: string) => {
    const entry = map[chave];
    const live = entry ? (entry.itens || []).filter((p) => p && existingIds.has(p.itemId)).map((p) => p.itemId) : [];
    if (live.length > 0) return { kind: 'item', itemIds: live };
    if (on && wanted.has(chave) && !entry) return { kind: 'pendente' };
    return null;
  };
};
