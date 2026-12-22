import { useCallback, useRef, useState } from 'react';
import NewSubcategoryConfirmModal from '../components/finance/NewSubcategoryConfirmModal.tsx';
import type { Categoria } from '../services/categoryService';
import {
  planDespesaSubcategories,
  planSubcategory,
  type NewSubcategoryStep,
  type SubcategoryElsewhere,
} from '../utils/financeCategories.ts';
import {
  createDespesaBatchConfirm,
  createSubcategoryBatchConfirm,
  type DespesaNamesConfirm,
  type SubcategoryNameConfirm,
} from '../utils/subcategoryBatch.ts';

// Item 278.3-b: os tipos da pergunta em lote (as telas importam daqui)
export type { DespesaNamesConfirm, SubcategoryNameConfirm };

// Item 272.26: pergunta antes de um lançamento criar uma subcategoria nova (Despesa, Item ou o projeto avulso das
// receitas). Nada novo = devolve na hora, sem janela. "Usar 'X'" troca o nome pelo que já existe e confere de novo.
// Só para o que o usuário digita — as categorias da Equipe (gatilho do banco) e as dos projetos não passam por aqui.

type Decision =
  | { action: 'create' }
  | { action: 'back' }
  | { action: 'use'; step: NewSubcategoryStep }
  // Item 272.33: usar o parecido que já existe em outra categoria
  | { action: 'useElsewhere'; step: NewSubcategoryStep; target: SubcategoryElsewhere };

const MAX_ROUNDS = 4;

export const useNewSubcategoryConfirm = () => {
  const [steps, setSteps] = useState<NewSubcategoryStep[] | null>(null);
  const resolverRef = useRef<((decision: Decision) => void) | null>(null);

  const ask = useCallback(
    (next: NewSubcategoryStep[]) =>
      new Promise<Decision>((resolve) => {
        resolverRef.current = resolve;
        setSteps(next);
      }),
    [],
  );

  const finish = useCallback((decision: Decision) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setSteps(null);
    resolve?.(decision);
  }, []);

  /**
   * Despesa e Item de uma despesa: a categoria e os nomes a gravar, ou null se o usuário escolheu "Voltar e corrigir".
   * Item 272.33: "Usar o existente" leva o lançamento para a categoria onde o parecido já está (a categoria devolvida
   * pode ser outra), mantendo o Item digitado quando o parecido é a Despesa.
   */
  const confirmDespesaNames = useCallback(
    async (
      categorias: Categoria[],
      rootId: string,
      despesa: string,
      item: string,
    ): Promise<{ rootId: string; despesa: string; item: string } | null> => {
      let r = rootId;
      let d = despesa.trim();
      let i = item.trim();
      for (let round = 0; round < MAX_ROUNDS; round++) {
        const pending = planDespesaSubcategories(categorias, r, d, i);
        if (pending.length === 0) return { rootId: r, despesa: d, item: i };
        const decision = await ask(pending);
        if (decision.action === 'back') return null;
        if (decision.action === 'create') return { rootId: r, despesa: d, item: i };
        if (decision.action === 'useElsewhere') {
          r = decision.target.rootId;
          d = decision.target.despesa;
          if (decision.step.kind === 'item' && decision.target.item) i = decision.target.item;
          continue;
        }
        if (decision.step.kind === 'despesa') d = decision.step.similar || d;
        else i = decision.step.similar || i;
      }
      return { rootId: r, despesa: d, item: i };
    },
    [ask],
  );

  /** Uma subcategoria com este nome dentro de parentId: o nome a gravar, ou null se o usuário voltou para corrigir. */
  const confirmSubcategoryName = useCallback(
    async (categorias: Categoria[], parentId: string, name: string): Promise<string | null> => {
      let n = name.trim();
      for (let round = 0; round < MAX_ROUNDS; round++) {
        const pending = planSubcategory(categorias, parentId, n);
        if (pending.length === 0) return n;
        const decision = await ask(pending);
        if (decision.action === 'back') return null;
        if (decision.action === 'create') return n;
        n = decision.step.similar || n;
      }
      return n;
    },
    [ask],
  );

  /**
   * Item 278.3-b — "um Enter grava todas as linhas": as perguntas de nome novo de várias linhas, antes de gravar qualquer
   * uma (regra em utils/subcategoryBatch.ts). Uma janela por nome novo; "Voltar e corrigir" tira do lote as linhas daquele nome.
   */
  const startDespesaBatch = useCallback(
    (categorias: Categoria[]): DespesaNamesConfirm => createDespesaBatchConfirm(categorias, confirmDespesaNames),
    [confirmDespesaNames],
  );
  /** Item 278.3-b — o mesmo, para a subcategoria do projeto avulso das receitas. */
  const startSubcategoryBatch = useCallback(
    (categorias: Categoria[]): SubcategoryNameConfirm => createSubcategoryBatchConfirm(categorias, confirmSubcategoryName),
    [confirmSubcategoryName],
  );

  const dialog = steps ? (
    <NewSubcategoryConfirmModal
      steps={steps}
      onCreate={() => finish({ action: 'create' })}
      onBack={() => finish({ action: 'back' })}
      onUseExisting={(step) => finish({ action: 'use', step })}
      onUseElsewhere={(step, target) => finish({ action: 'useElsewhere', step, target })}
    />
  ) : null;

  return { confirmDespesaNames, confirmSubcategoryName, startDespesaBatch, startSubcategoryBatch, dialog };
};
