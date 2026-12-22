/** Item 272.10: contador com o plural certo — "1 PROJETO", "2 PROJETOS" (o singular vinha como "1 PROJETOS"). */
export const pluralize = (n: number, singular: string, plural: string): string => `${n} ${n === 1 ? singular : plural}`;

/**
 * Item 274.25: lista em português — "a", "a e b", "a, b e c" (sem repetir e sem itens vazios). Usada na faixa
 * "Não foi possível carregar …" quando mais de uma lista falha.
 */
export const joinWithE = (items: (string | null | undefined)[]): string => {
  const list = Array.from(new Set(items.map((i) => (i || '').trim()).filter(Boolean)));
  if (list.length <= 1) return list[0] || '';
  return `${list.slice(0, -1).join(', ')} e ${list[list.length - 1]}`;
};
