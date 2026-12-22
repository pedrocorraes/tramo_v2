// Item 274.16 / 275.7: nome "parecido" — os critérios do Item 272.29 (categorias): sem diferença de maiúsculas, acentos,
// espaços nas pontas e repetidos, e pontuação. A pontuação vale dos dois jeitos: apagada ("Ana-Maria" = "AnaMaria", como no
// 272.29) e trocada por espaço ("Ana-Maria" = "Ana Maria"). Sem o plural simples do 272.29 — em nome de pessoa ele junta
// nomes diferentes ("Marcos" e "Marco"). Usado para oferecer o cliente existente antes de criar outro.

const base = (name: string): string =>
  (name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Pontuação trocada por espaço. */
export const similarNameKey = (name: string): string =>
  base(name).replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

/** Pontuação apagada (a regra do 272.29). */
const similarNameKeyJoined = (name: string): string =>
  base(name).replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();

/** Os dois nomes são parecidos? (vazio nunca combina) */
export const namesAreSimilar = (a: string, b: string): boolean => {
  const ka = similarNameKey(a);
  const kb = similarNameKey(b);
  if (!ka || !kb) return false;
  return ka === kb || similarNameKeyJoined(a) === similarNameKeyJoined(b);
};

/** O primeiro item cujo nome é parecido com `name` (vazio nunca combina). */
export const findSimilarName = <T>(items: T[], nameOf: (item: T) => string, name: string): T | undefined =>
  items.find((item) => namesAreSimilar(nameOf(item), name));
