// Item 278.3-b — "um Enter grava todas as linhas novas" (Receitas e Despesas): as perguntas de nome novo de várias
// linhas, feitas antes de gravar qualquer uma. Regras:
// - uma pergunta por nome novo: o mesmo nome em outra linha não pergunta de novo e recebe a mesma resposta (inclusive o
//   "Usar o existente", que troca o nome — ou a categoria — nas linhas seguintes);
// - "Voltar e corrigir" tira do lote as linhas que têm aquele nome, sem perguntar de novo;
// - nada é criado aqui: os nomes decididos entram numa cópia da lista só para as perguntas seguintes.
import type { Categoria } from '../services/categoryService';
import { findChildByExactName, planDespesaSubcategories, planSubcategory, type NewSubcategoryStep } from './financeCategories.ts';

/** A pergunta de uma linha: o resultado, ou null ("Voltar e corrigir", nesta linha ou numa anterior com o mesmo nome). */
export type DespesaNamesConfirm = (
  categorias: Categoria[],
  rootId: string,
  despesa: string,
  item: string,
) => Promise<{ rootId: string; despesa: string; item: string } | null>;
export type SubcategoryNameConfirm = (categorias: Categoria[], parentId: string, name: string) => Promise<string | null>;

const upperTrim = (s: string) => s.trim().toUpperCase();
const stepKey = (step: NewSubcategoryStep) => `${step.kind}|${step.path}|${upperTrim(step.name)}`;
const pendingCategory = (id: string, name: string, parentId: string) => ({ id, name, parent_id: parentId } as unknown as Categoria);

/** Despesa e Item: `confirmOne` é a pergunta de sempre (uma linha). */
export const createDespesaBatchConfirm = (categorias: Categoria[], confirmOne: DespesaNamesConfirm): DespesaNamesConfirm => {
  const known: Categoria[] = [...categorias];
  const despesaAlias = new Map<string, { rootId: string; despesa: string }>();
  const itemAlias = new Map<string, string>();
  const rejected = new Set<string>();
  let seq = 0;
  return async (_categorias, rootId, despesa, item) => {
    // Item 305 (Bloco 49): a tela pode mandar a Despesa-fornecedor que ainda vai nascer (a ligada ao cadastro) — ela conta
    // como existente, e a pergunta fica só para o item novo
    for (const c of _categorias) if (!known.some((k) => k.id === c.id)) known.push(c);
    let r = rootId;
    let d = despesa.trim();
    let i = item.trim();
    const aliasD = despesaAlias.get(`${r}|${upperTrim(d)}`);
    if (aliasD) { r = aliasD.rootId; d = aliasD.despesa; }
    const aliasI = i ? itemAlias.get(`${r}|${upperTrim(d)}|${upperTrim(i)}`) : undefined;
    if (aliasI) i = aliasI;

    const pending = planDespesaSubcategories(known, r, d, i);
    if (pending.length === 0) return { rootId: r, despesa: d, item: i };
    if (pending.some((step) => rejected.has(stepKey(step)))) return null;

    const result = await confirmOne(known, r, d, i);
    if (!result) {
      pending.forEach((step) => rejected.add(stepKey(step)));
      return null;
    }
    if (result.rootId !== r || upperTrim(result.despesa) !== upperTrim(d)) {
      despesaAlias.set(`${r}|${upperTrim(d)}`, { rootId: result.rootId, despesa: result.despesa });
    }
    if (i && upperTrim(result.item) !== upperTrim(i)) {
      itemAlias.set(`${result.rootId}|${upperTrim(result.despesa)}|${upperTrim(i)}`, result.item);
    }
    let despesaCat = findChildByExactName(known, result.rootId, result.despesa);
    if (!despesaCat) {
      despesaCat = pendingCategory(`lote-${++seq}`, result.despesa, result.rootId);
      known.push(despesaCat);
    }
    if (result.item && !findChildByExactName(known, despesaCat.id, result.item)) {
      known.push(pendingCategory(`lote-${++seq}`, result.item, despesaCat.id));
    }
    return result;
  };
};

/** Subcategoria (o projeto avulso das receitas). */
export const createSubcategoryBatchConfirm = (categorias: Categoria[], confirmOne: SubcategoryNameConfirm): SubcategoryNameConfirm => {
  const known: Categoria[] = [...categorias];
  const alias = new Map<string, string>();
  const rejected = new Set<string>();
  let seq = 0;
  return async (_categorias, parentId, name) => {
    let n = name.trim();
    const aliased = alias.get(`${parentId}|${upperTrim(n)}`);
    if (aliased) n = aliased;
    const pending = planSubcategory(known, parentId, n);
    if (pending.length === 0) return n;
    if (pending.some((step) => rejected.has(stepKey(step)))) return null;
    const result = await confirmOne(known, parentId, n);
    if (result === null) {
      pending.forEach((step) => rejected.add(stepKey(step)));
      return null;
    }
    if (upperTrim(result) !== upperTrim(n)) alias.set(`${parentId}|${upperTrim(n)}`, result);
    if (!findChildByExactName(known, parentId, result)) known.push(pendingCategory(`lote-${++seq}`, result, parentId));
    return result;
  };
};
