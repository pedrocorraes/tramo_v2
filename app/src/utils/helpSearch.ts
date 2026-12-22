// Central de Ajuda (Fase 2) — a busca no navegador (planta, seção 3.3). Sem servidor e sem biblioteca: um índice em
// memória com título, resumo, palavras-chave, os `##` e o texto sem formatação de cada artigo. Sem acento e sem
// maiúsculas, por palavra e por começo de palavra. Peso: título > palavras-chave > `##` > resumo > texto.

export interface HelpSearchDoc {
  id: string;
  titulo: string;
  resumo: string;
  palavras_chave: string[];
  /** os `##` do artigo, com a âncora */
  secoes: { text: string; id: string }[];
  /** o corpo sem formatação */
  texto: string;
}

export interface HelpSearchHit {
  id: string;
  /** maior = melhor */
  pontos: number;
  /** a seção em que a palavra apareceu (quando foi no `##` ou no texto dela), para a seta levar até lá */
  secaoId: string | null;
  /** o trecho do texto com a palavra, para mostrar embaixo do título */
  trecho: string;
}

const WEIGHTS = { titulo: 10, palavras_chave: 8, secao: 6, resumo: 4, texto: 2 } as const;

/** Sem acento, minúsculas, só letras e números separados por espaço */
export const normalizeSearch = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** O corpo do artigo sem a formatação do Markdown (para o índice e os trechos) */
export const plainText = (body: string): string =>
  body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^>\s*\[![A-Z-]+\]\s*$/gm, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/[*_`|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

interface IndexedDoc {
  doc: HelpSearchDoc;
  titulo: string;
  palavras: string;
  resumo: string;
  secoes: { id: string; norm: string }[];
  /** o texto por seção (a parte antes do primeiro `##` fica com id null) */
  partes: { secaoId: string | null; norm: string; original: string }[];
}

/** Divide o corpo (Markdown) pelas seções `##`, guardando o texto sem formatação de cada uma */
const splitSections = (body: string, secoes: { text: string; id: string }[]): IndexedDoc['partes'] => {
  const chunks = body.split(/^##\s+/m);
  const partes: IndexedDoc['partes'] = [];
  chunks.forEach((chunk, i) => {
    const original = plainText(i === 0 ? chunk : chunk.replace(/^.*\n/, ''));
    const secaoId = i === 0 ? null : (secoes[i - 1]?.id ?? null);
    partes.push({ secaoId, norm: normalizeSearch(original), original });
  });
  return partes;
};

export class HelpSearchIndex {
  private docs: IndexedDoc[] = [];

  constructor(docs: HelpSearchDoc[]) {
    this.docs = docs.map((doc) => ({
      doc,
      titulo: normalizeSearch(doc.titulo),
      palavras: normalizeSearch(doc.palavras_chave.join(' ')),
      resumo: normalizeSearch(doc.resumo),
      secoes: doc.secoes.map((s) => ({ id: s.id, norm: normalizeSearch(s.text) })),
      partes: splitSections(doc.texto, doc.secoes),
    }));
  }

  /** Os artigos que batem com a consulta, do melhor para o pior (no máximo `limit`) */
  search(query: string, limit = 12): HelpSearchHit[] {
    const terms = normalizeSearch(query).split(' ').filter((t) => t.length >= 2);
    if (terms.length === 0) return [];
    const hits: HelpSearchHit[] = [];
    for (const d of this.docs) {
      let pontos = 0;
      let secaoId: string | null = null;
      let trecho = '';
      let allTermsFound = true;
      for (const term of terms) {
        let found = false;
        if (matchIn(d.titulo, term)) { pontos += WEIGHTS.titulo; found = true; }
        if (matchIn(d.palavras, term)) { pontos += WEIGHTS.palavras_chave; found = true; }
        const sec = d.secoes.find((s) => matchIn(s.norm, term));
        if (sec) { pontos += WEIGHTS.secao; found = true; if (!secaoId) secaoId = sec.id; }
        if (matchIn(d.resumo, term)) { pontos += WEIGHTS.resumo; found = true; }
        const parte = d.partes.find((p) => matchIn(p.norm, term));
        if (parte) {
          pontos += WEIGHTS.texto;
          found = true;
          if (!secaoId && parte.secaoId) secaoId = parte.secaoId;
          if (!trecho) trecho = snippet(parte.original, term);
        }
        if (!found) allTermsFound = false;
      }
      if (pontos === 0) continue;
      // todas as palavras no mesmo artigo valem mais do que uma só
      if (allTermsFound && terms.length > 1) pontos *= 2;
      hits.push({ id: d.doc.id, pontos, secaoId, trecho: trecho || d.doc.resumo });
    }
    hits.sort((a, b) => b.pontos - a.pontos);
    return hits.slice(0, limit);
  }
}

/** A palavra inteira ou o começo de uma palavra ("cron" acha "cronometro") */
const matchIn = (haystack: string, term: string): boolean => {
  if (!haystack) return false;
  if (haystack === term) return true;
  return haystack.startsWith(term + ' ') || haystack.includes(' ' + term) || haystack.startsWith(term);
};

/** Um pedaço do texto original em volta da primeira palavra que bate (sem acento na comparação) */
const snippet = (original: string, term: string): string => {
  const norm = normalizeSearch(original);
  // o texto normalizado e o original têm comprimentos diferentes (acentos somem; pontuação vira espaço) — procura
  // a posição no normalizado e usa a proporção para achar a vizinhança no original
  const i = norm.indexOf(term);
  if (i < 0) return original.slice(0, 140);
  const ratio = original.length / Math.max(norm.length, 1);
  const center = Math.round(i * ratio);
  const start = Math.max(0, center - 60);
  const end = Math.min(original.length, center + 100);
  return (start > 0 ? '…' : '') + original.slice(start, end).trim() + (end < original.length ? '…' : '');
};
