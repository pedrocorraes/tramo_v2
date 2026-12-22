import type { Categoria } from '../services/categoryService';

// Item 305 (Bloco 49, o modelo confirmado pelo Pedro, 13/11/2026): na despesa, a Despesa (o 2º nível) pode ser um fornecedor
// do cadastro — a subcategoria ligada a ele (supplier_id), com o nome do cadastro — ou um nome comum, na mesma categoria; os
// itens continuam subcategorias da Despesa. A regra única de "qual fornecedor é esta categoria" para as telas e os relatórios.

/** O fornecedor da Despesa de uma categoria de lançamento: a própria Despesa ou a Despesa do item (o pai). */
export const fornecedorDaCategoria = (categorias: Categoria[], categoriaId?: string | null): string | null => {
  const c = categoriaId ? categorias.find((x) => x.id === categoriaId) : undefined;
  if (!c) return null;
  if (c.supplier_id) return c.supplier_id;
  const pai = c.parent_id ? categorias.find((x) => x.id === c.parent_id) : undefined;
  return pai?.supplier_id || null;
};

/** A Despesa-fornecedor de uma categoria principal (a que já existe), ou undefined. */
export const despesaDoFornecedor = (categorias: Categoria[], rootId: string, supplierId: string): Categoria | undefined =>
  categorias.find((c) => c.parent_id === rootId && c.supplier_id === supplierId);

/** As categorias principais onde o fornecedor já é Despesa. */
export const raizesDoFornecedor = (categorias: Categoria[], supplierId: string): string[] =>
  [...new Set(categorias.filter((c) => c.parent_id && c.supplier_id === supplierId).map((c) => c.parent_id as string))];

/**
 * A Despesa-fornecedor que ainda vai nascer, só para a pergunta de nome novo (useNewSubcategoryConfirm) contá-la como
 * existente — o fornecedor é do cadastro, então a pergunta fica só para o item novo. Nunca é gravada.
 */
export const despesaFornecedorPrevista = (rootId: string, fornecedor: { id: string; name: string }): Categoria =>
  ({ id: `fornecedor-${rootId}-${fornecedor.id}`, name: fornecedor.name, parent_id: rootId, tipo: 'despesa', supplier_id: fornecedor.id } as unknown as Categoria);
