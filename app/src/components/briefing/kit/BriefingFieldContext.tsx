import React, { createContext, useContext, useMemo } from 'react';

export type UpdateFormData = (path: string, value: any | ((prev: any) => any)) => void;

export interface BriefingFieldContextValue {
  /** Objeto de dados em que os `path`s dos campos são resolvidos. */
  formData: any;
  updateFormData: UpdateFormData;
  /** Construtor de modelo: mostra os "olhos" de ocultar. */
  isTemplateBuilder: boolean;
  /** Preenchimento por `member`: campos desabilitados. */
  readOnly: boolean;
  isItemHidden: (path: string) => boolean;
  toggleHiddenItem: (path: string) => void;
  /** Instância de `useCustomItems` do setor (formulários de item personalizado). */
  customItemsHook?: any;
  /**
   * Prefixo usado SÓ para o "oculto no modelo" quando os campos usam path
   * relativo (ex.: cada dormitório adicional: `privativo.dormitoriosAdicionais[0]`).
   */
  hiddenPrefix?: string;
  /** Prefixo dos ids HTML, para o mesmo path em instâncias diferentes. */
  idPrefix?: string;
  /**
   * Item 302 (Parte 3): a CHAVE do item (utils/briefingItems.ts, seção 2.3 do plano) quando os paths são relativos a um
   * provider aninhado — cada dormitório: `privativo.dormitoriosAdicionais#<id>` (pelo id, nunca pelo número da lista).
   */
  chavePrefix?: string;
  /** Item 302: o mapa `data.jaPossui` do briefing (chave do item → true) — dono: o formulário, pelo ícone do chip */
  jaPossui?: Record<string, boolean>;
  /** Item 302: liga/desliga o "já possui" de uma chave (grava `jaPossui` na raiz do briefing) */
  toggleJaPossui?: (chave: string) => void;
}

const noop = () => {};

const FALLBACK: BriefingFieldContextValue = {
  formData: {},
  updateFormData: () => console.warn('⚠️ BriefingFieldProvider ausente: campo sem onde gravar'),
  isTemplateBuilder: false,
  readOnly: false,
  isItemHidden: () => false,
  toggleHiddenItem: noop,
};

const Ctx = createContext<BriefingFieldContextValue | null>(null);

/** Lê um valor aninhado; aceita índices `lista[2].campo`. */
export const getNestedValue = (obj: any, path: string): any => {
  if (!obj || !path) return undefined;
  return path.split('.').reduce((cur: any, key: string) => {
    if (cur === undefined || cur === null) return undefined;
    const m = key.match(/^(.+)\[(\d+)\]$/);
    if (m) return cur[m[1]]?.[parseInt(m[2], 10)];
    return cur[key];
  }, obj);
};

type ProviderValue = Partial<BriefingFieldContextValue>;

/**
 * BriefingFieldProvider — dá aos campos do kit o `formData`, o `updateFormData`
 * e os ganchos do construtor. Pode ser aninhado: o filho sobrescreve só o que
 * passar (ex.: um dormitório adicional troca `formData`/`updateFormData` e
 * acrescenta `hiddenPrefix`).
 */
export const BriefingFieldProvider: React.FC<{ value: ProviderValue; children: React.ReactNode }> = ({
  value,
  children,
}) => {
  const parent = useContext(Ctx) || FALLBACK;
  const merged = useMemo<BriefingFieldContextValue>(
    () => ({
      ...parent,
      ...Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)),
    }),
    [parent, value],
  );
  return <Ctx.Provider value={merged}>{children}</Ctx.Provider>;
};

export interface BriefingFieldApi extends BriefingFieldContextValue {
  /** Valor atual em `path`. */
  read: (path: string) => any;
  /** Path usado no `hiddenItems` (com `hiddenPrefix`, se houver). */
  hiddenKey: (path: string) => string;
  isHidden: (path: string) => boolean;
  toggleHidden: (path: string) => void;
  /** `hidden && !builder` → o campo não aparece. */
  shouldHide: (path: string) => boolean;
  /** Campo desabilitado: leitura, ou oculto dentro do construtor. */
  isDisabled: (path: string) => boolean;
  htmlId: (prefix: string, path: string) => string;
  /** Item 302: a chave do item para um path do campo (prefixo do provider aninhado; listas por número viram por id). */
  chaveFor: (path: string) => string;
  isJaPossui: (chave: string) => boolean;
}

export const useBriefingField = (): BriefingFieldApi => {
  const ctx = useContext(Ctx) || FALLBACK;
  return useMemo(() => {
    const hiddenKey = (path: string) => (ctx.hiddenPrefix ? `${ctx.hiddenPrefix}.${path}` : path);
    const isHidden = (path: string) => ctx.isItemHidden(hiddenKey(path));
    return {
      ...ctx,
      read: (path: string) => getNestedValue(ctx.formData, path),
      hiddenKey,
      isHidden,
      toggleHidden: (path: string) => ctx.toggleHiddenItem(hiddenKey(path)),
      shouldHide: (path: string) => isHidden(path) && !ctx.isTemplateBuilder,
      isDisabled: (path: string) => ctx.readOnly || (ctx.isTemplateBuilder && isHidden(path)),
      htmlId: (prefix: string, path: string) =>
        `${prefix}-${ctx.idPrefix ? `${ctx.idPrefix}-` : ''}${path.replace(/[^a-zA-Z0-9_-]/g, '-')}`,
      chaveFor: (path: string) => {
        const abs = ctx.chavePrefix ? `${ctx.chavePrefix}.${path}` : path;
        // listas gravadas por número (ambientes personalizados; dormitórios fora do provider aninhado) → pelo id do item
        return abs.replace(/^((?:[^.]+\.)*)(ambientesCustomizados|dormitoriosAdicionais)\[(\d+)\]/, (_m, pre: string, list: string, n: string) => {
          const id = getNestedValue(ctx.formData, `${pre}${list}[${n}].id`);
          return `${pre}${list}${id ? `#${id}` : `[${n}]`}`;
        });
      },
      isJaPossui: (chave: string) => !!ctx.jaPossui?.[chave],
    };
  }, [ctx]);
};
