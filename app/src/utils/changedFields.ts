// Item 274.12: ao salvar uma edição, mandar só os campos que mudaram — duas pessoas editando o mesmo projeto ou a mesma
// tarefa ao mesmo tempo não apagam o trabalho uma da outra (D3/D4 da varredura).

const isDateLike = (s: string) => /^\d{4}-\d{2}-\d{2}/.test(s);

/** Compara dois valores de formulário/banco: vazio = nulo; números por valor; datas ISO pelo instante; objetos pelo conteúdo. */
export const sameValue = (a: unknown, b: unknown): boolean => {
  const na = a === undefined || a === null || a === '' ? null : a;
  const nb = b === undefined || b === null || b === '' ? null : b;
  if (na === null || nb === null) return na === nb;
  if (typeof na === 'number' || typeof nb === 'number') return Number(na) === Number(nb);
  if (typeof na === 'string' && typeof nb === 'string') {
    if (isDateLike(na) && isDateLike(nb)) {
      const da = Date.parse(na);
      const db = Date.parse(nb);
      if (!Number.isNaN(da) && !Number.isNaN(db)) return da === db;
    }
    return na === nb;
  }
  if (typeof na === 'object' && typeof nb === 'object') return JSON.stringify(na) === JSON.stringify(nb);
  return na === nb;
};

/**
 * Os campos de `next` que diferem de `current` (o que está gravado). `always` força a ida de certos campos
 * (ex.: um par que o banco espera junto, como status + task_status).
 */
export const changedFields = <T extends Record<string, unknown>>(
  next: T,
  current: Record<string, unknown> | null | undefined,
  always: (keyof T)[] = [],
): Partial<T> => {
  const out: Partial<T> = {};
  for (const key of Object.keys(next) as (keyof T)[]) {
    if (always.includes(key) || !sameValue(next[key], current ? current[key as string] : undefined)) out[key] = next[key];
  }
  return out;
};
