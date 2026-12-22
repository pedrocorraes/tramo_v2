// Item 272.18: a categoria de um lançamento tem de ser uma categoria financeira (transaction_categories) do escritório e
// do tipo do lançamento. Os ids que chegam por preenchimento automático (categoria do projeto, última categoria do
// fornecedor) são conferidos contra a lista carregada; o seletor das telas mostra só as categorias principais, então
// uma subcategoria vira a principal dela (raiz). Id que não está na lista não é usado.
import type { Categoria } from '../services/categoryService';
import { dreGroupLabel, resolveDreGroup } from './dreGroups.ts';

export const CATEGORY_GONE_MESSAGE =
  'A categoria escolhida não existe mais neste escritório (foi apagada ou trocada). Escolha a categoria de novo e salve.';

export const findCategoryIn = (id: string | null | undefined, categorias: Categoria[]): Categoria | undefined =>
  id ? categorias.find((c) => c.id === id) : undefined;

/** A categoria principal (raiz) do id, ou null se o id não está na lista. */
export const rootCategoryIdIn = (id: string | null | undefined, categorias: Categoria[]): string | null => {
  let current = findCategoryIn(id, categorias);
  const seen = new Set<string>();
  while (current?.parent_id && !seen.has(current.id)) {
    seen.add(current.id);
    const parent = findCategoryIn(current.parent_id, categorias);
    if (!parent) break;
    current = parent;
  }
  return current ? current.id : null;
};

// Item 272.24: depois de salvo, a classificação do lançamento (categoria, despesa, item, projeto, cliente/fornecedor) não
// se edita — só valor, datas, pago/recebido, observação, anexos e, nas receitas, o nome do lançamento.
export const CLASSIFICATION_LOCKED_HINT =
  'Para mudar categoria, projeto ou itens, exclua e lance de novo. Para corrigir um nome, renomeie em Categorias.';

export const STORED_CATEGORY_GONE_HINT =
  'A categoria guardada deste lançamento não existe mais. Para corrigir, exclua e lance de novo.';

/** Cadeia da categoria de um lançamento, da principal para baixo: [principal, nível 2, nível 3] (nomes). */
export const categoryChainOf = (
  id: string | null | undefined,
  categorias: Categoria[],
): { found: boolean; root: string; second: string; third: string } => {
  const path: Categoria[] = [];
  const seen = new Set<string>();
  let current = findCategoryIn(id, categorias);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    path.unshift(current);
    current = findCategoryIn(current.parent_id, categorias);
  }
  return {
    found: path.length > 0,
    root: path[0]?.name || '',
    second: path[1]?.name || '',
    third: path[2]?.name || '',
  };
};

// Item 272.26: antes de um lançamento criar uma subcategoria nova (Despesa, Item ou o projeto avulso das receitas), o
// sistema pergunta — e oferece o nome parecido que já existe no mesmo lugar.
const stripAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Nome para comparar: sem diferença de maiúsculas, acentos e espaços (nas pontas e repetidos). */
export const categoryNameKey = (name: string): string =>
  stripAccents(name || '').toLowerCase().trim().replace(/\s+/g, ' ');

/**
 * Nome "parecido": como o categoryNameKey e, além disso, sem pontuação (Item 272.29 — "caf';e" × "Café") e sem o
 * plural simples (o "s" no fim de cada palavra).
 */
export const categoryNameSimilarKey = (name: string): string =>
  categoryNameKey(name)
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w))
    .join(' ');

/** O filho com o mesmo nome — a mesma regra do createSubcategory, que reaproveita em vez de criar. */
export const findChildByExactName = (categorias: Categoria[], parentId: string, name: string): Categoria | undefined => {
  const n = name.trim().toLowerCase();
  return categorias.find((c) => c.parent_id === parentId && c.name.trim().toLowerCase() === n);
};

/** Um filho com nome parecido (maiúsculas, acentos, espaços nas pontas, pontuação e plural simples). */
export const findSimilarChild = (categorias: Categoria[], parentId: string, name: string): Categoria | undefined => {
  const key = categoryNameSimilarKey(name);
  if (!key) return undefined; // só pontuação: não compara com nada
  return categorias.find((c) => c.parent_id === parentId && categoryNameSimilarKey(c.name) === key);
};

/** Item 272.33: um nome parecido que já existe em OUTRA categoria do escritório (Despesa ou Item). */
export interface SubcategoryElsewhere {
  /** a categoria principal onde ele está */
  rootId: string;
  /** a Despesa: o próprio parecido (quando ele é uma Despesa) ou a Despesa-mãe (quando é um Item) */
  despesa: string;
  /** só quando o parecido é um Item */
  item?: string;
  /** onde ele está, ex.: "Operacionais e Administrativos" ou "Operacionais e Administrativos → Supermercado" */
  path: string;
  /** o nome como está gravado */
  name: string;
  /** Item 298 (ajuste 4): a linha da DRE em que o parecido entra ("Custos diretos (dos projetos)") */
  dreLabel: string;
}

export interface NewSubcategoryStep {
  kind: 'despesa' | 'item' | 'subcategoria';
  name: string;
  /** onde vai ser criada, ex.: "Operacionais e Administrativos → Supermercado" */
  path: string;
  /** o nome parecido que já existe no mesmo lugar */
  similar?: string;
  /** Item 272.33: nomes parecidos nas outras categorias do escritório */
  elsewhere?: SubcategoryElsewhere[];
  /** Item 298 (ajuste 4): a linha da DRE em que o novo vai entrar aqui (a da categoria escolhida) */
  dreLabel?: string;
}

/** Item 298 (ajuste 4): a linha da DRE efetiva de uma categoria, pelo nome ("Despesas operacionais"). */
const dreLabelOf = (id: string | null | undefined, categorias: Categoria[]): string => dreGroupLabel(resolveDreGroup(id, categorias));

/** Item 272.33: Despesas (nível 2) com nome parecido nas outras categorias principais (mesmos critérios do parecido). */
const findSimilarDespesasElsewhere = (categorias: Categoria[], exceptRootId: string, name: string): SubcategoryElsewhere[] => {
  const key = categoryNameSimilarKey(name);
  if (!key) return [];
  const roots = new Map(categorias.filter((c) => !c.parent_id).map((c) => [c.id, c]));
  return categorias
    .filter((c) => c.parent_id && c.parent_id !== exceptRootId && roots.has(c.parent_id) && categoryNameSimilarKey(c.name) === key)
    .map((c) => ({ rootId: c.parent_id as string, despesa: c.name, path: roots.get(c.parent_id as string)!.name, name: c.name, dreLabel: dreLabelOf(c.id, categorias) }));
};

/** Item 272.33: Itens (nível 3) com nome parecido em outras Despesas do escritório (mesmos critérios do parecido). */
const findSimilarItemsElsewhere = (categorias: Categoria[], exceptDespesaId: string | null, name: string): SubcategoryElsewhere[] => {
  const key = categoryNameSimilarKey(name);
  if (!key) return [];
  const byId = new Map(categorias.map((c) => [c.id, c]));
  const out: SubcategoryElsewhere[] = [];
  for (const c of categorias) {
    if (!c.parent_id || c.parent_id === exceptDespesaId || categoryNameSimilarKey(c.name) !== key) continue;
    const despesa = byId.get(c.parent_id);
    const root = despesa?.parent_id ? byId.get(despesa.parent_id) : undefined;
    if (!despesa || !root || root.parent_id) continue; // só Item de verdade: principal → Despesa → Item
    out.push({ rootId: root.id, despesa: despesa.name, item: c.name, path: `${root.name} → ${despesa.name}`, name: c.name, dreLabel: dreLabelOf(c.id, categorias) });
  }
  return out;
};

/** O que salvar uma despesa vai criar na categoria escolhida (Despesa e Item); vazio = nada novo. */
export const planDespesaSubcategories = (
  categorias: Categoria[],
  rootId: string,
  despesa: string,
  item: string,
): NewSubcategoryStep[] => {
  const root = findCategoryIn(rootId, categorias);
  const d = despesa.trim();
  const i = item.trim();
  if (!root || !d) return [];
  const steps: NewSubcategoryStep[] = [];
  const existingDespesa = findChildByExactName(categorias, root.id, d);
  // Item 272.33: a Despesa nova aqui pode já existir, parecida, em outra categoria do escritório
  const despesaElsewhere = existingDespesa ? [] : findSimilarDespesasElsewhere(categorias, root.id, d);
  const rootDreLabel = dreLabelOf(root.id, categorias); // Item 298 (ajuste 4)
  if (!existingDespesa) {
    steps.push({
      kind: 'despesa',
      name: d,
      path: root.name,
      similar: findSimilarChild(categorias, root.id, d)?.name,
      elsewhere: despesaElsewhere,
      dreLabel: rootDreLabel,
    });
  }
  if (i) {
    if (existingDespesa) {
      if (!findChildByExactName(categorias, existingDespesa.id, i)) {
        steps.push({
          kind: 'item',
          name: i,
          path: `${root.name} → ${existingDespesa.name}`,
          similar: findSimilarChild(categorias, existingDespesa.id, i)?.name,
          elsewhere: findSimilarItemsElsewhere(categorias, existingDespesa.id, i), // Item 272.33
          dreLabel: dreLabelOf(existingDespesa.id, categorias),
        });
      }
    } else {
      // Item 272.33: o Item parecido em outras Despesas — sem repetir as Despesas já oferecidas acima
      const offered = new Set(despesaElsewhere.map((e) => `${e.rootId}|${categoryNameSimilarKey(e.despesa)}`));
      steps.push({
        kind: 'item',
        name: i,
        path: `${root.name} → ${d}`,
        elsewhere: findSimilarItemsElsewhere(categorias, null, i)
          .filter((e) => !offered.has(`${e.rootId}|${categoryNameSimilarKey(e.despesa)}`)),
        dreLabel: rootDreLabel,
      });
    }
  }
  return steps;
};

/** O que gravar uma subcategoria com este nome vai criar (ex.: o projeto avulso das receitas); vazio = já existe. */
export const planSubcategory = (categorias: Categoria[], parentId: string, name: string): NewSubcategoryStep[] => {
  const parent = findCategoryIn(parentId, categorias);
  const n = name.trim();
  if (!parent || !n || findChildByExactName(categorias, parent.id, n)) return [];
  return [{ kind: 'subcategoria', name: n, path: parent.name, similar: findSimilarChild(categorias, parent.id, n)?.name }];
};

// Item 1 (decisões do Pedro, 08 e 09/12/2026; Bloco 56): a raiz de receita "Aportes dos sócios" é reconhecida pela MARCA
// system_key = 'aportes_socios' (o banco marca onde ela existe e cria onde não existe — antes, provisório, pelo nome). Embaixo
// dela fica só Aportes › [sócio] (socio_profile_id). O aporte do sócio não é receita de projeto: com esta categoria a linha
// vai sem projeto (Receitas e as programações) — e o banco recusa aporte com projeto.
export const APORTE_SEM_PROJETO_HINT = 'O aporte do sócio não é receita de projeto';
export const APORTES_SOCIOS_KEY = 'aportes_socios';

/** A raiz "Aportes dos sócios" (pela marca) entre as categorias, ou undefined (antes do Bloco 56). */
export const aportesRootIn = (categorias: Categoria[]): Categoria | undefined =>
  categorias.find((c) => !c.parent_id && c.tipo === 'receita' && c.system_key === APORTES_SOCIOS_KEY);

/** A categoria é a raiz "Aportes dos sócios" ou fica embaixo dela. */
export const isAporteSociosCategory = (categoria: Categoria | string | null | undefined, categorias: Categoria[]): boolean => {
  const id = typeof categoria === 'string' ? categoria : categoria?.id;
  const root = findCategoryIn(rootCategoryIdIn(id, categorias), categorias);
  return !!root && !root.parent_id && root.system_key === APORTES_SOCIOS_KEY;
};

/** O sócio de Aportes › [sócio] (socio_profile_id da categoria), ou null. */
export const socioDaCategoria = (categoriaId: string | null | undefined, categorias: Categoria[]): string | null =>
  findCategoryIn(categoriaId, categorias)?.socio_profile_id ?? null;
