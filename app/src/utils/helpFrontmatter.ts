// Central de Ajuda (Fase 2) — o cabeçalho de cada artigo (o bloco entre `---` no começo do arquivo .md).
// Lê só o que a planta pede (seção 2.1): `chave: valor` e listas `[a, b]`; sem biblioteca de YAML.
// Qualquer campo faltando vira string vazia ou lista vazia — quem recusa o artigo incompleto é o `ajuda:conferir`.

export type HelpPublic = 'sim' | 'nao' | 'depois';

export interface HelpFrontmatter {
  id: string;
  titulo: string;
  resumo: string;
  modulo: string;
  ordem: number;
  papeis: string[];
  plano: string;
  rotas: string[];
  palavras_chave: string[];
  relacionados: string[];
  arquivos: string[];
  publico: HelpPublic | '';
  atualizado_em: string;
  /** decisão 23 (26/10/2026): interno, nunca mostrado na tela; vazio por enquanto */
  aula: string;
  /** papéis que só valem nos projetos em que a pessoa está na equipe — a caixa "Quem pode" diz isso (revisão da Rodada 3) */
  so_na_equipe: string[];
}

export interface ParsedHelpFile {
  meta: HelpFrontmatter;
  body: string;
}

const LIST_FIELDS = new Set(['papeis', 'rotas', 'palavras_chave', 'relacionados', 'arquivos', 'so_na_equipe']);

const stripComment = (value: string): string => {
  // um `#` fora de aspas começa um comentário (ex.: `plano:   # vazio = todos os planos`)
  const i = value.indexOf('#');
  return (i >= 0 ? value.slice(0, i) : value).trim();
};

const parseList = (value: string): string[] => {
  const inner = value.trim().replace(/^\[/, '').replace(/\]$/, '');
  return inner
    .split(',')
    .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean);
};

const emptyMeta = (): HelpFrontmatter => ({
  id: '', titulo: '', resumo: '', modulo: '', ordem: 0, papeis: [], plano: '', rotas: [], palavras_chave: [],
  relacionados: [], arquivos: [], publico: '', atualizado_em: '', aula: '', so_na_equipe: [],
});

/** Separa o cabeçalho do corpo. Sem cabeçalho, devolve o cabeçalho vazio e o texto inteiro como corpo. */
export const parseHelpFile = (raw: string): ParsedHelpFile => {
  const meta = emptyMeta();
  const text = raw.replace(/^﻿/, '');
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta, body: text };
  const lines = m[1].split(/\r?\n/);
  for (const line of lines) {
    const kv = line.match(/^([a-z_]+):\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1];
    const value = stripComment(kv[2]);
    if (LIST_FIELDS.has(key)) {
      (meta as unknown as Record<string, unknown>)[key] = parseList(value);
    } else if (key === 'ordem') {
      meta.ordem = Number.parseInt(value, 10) || 0;
    } else if (key === 'publico') {
      meta.publico = value === 'sim' || value === 'nao' || value === 'depois' ? value : '';
    } else if (key in meta) {
      (meta as unknown as Record<string, unknown>)[key] = value.replace(/^['"]|['"]$/g, '');
    }
  }
  return { meta, body: text.slice(m[0].length) };
};

/** Os títulos `##` do corpo, na ordem — o "Nesta página" e as âncoras da busca. */
export const headingsOf = (body: string): { text: string; id: string }[] => {
  const out: { text: string; id: string }[] = [];
  const seen = new Map<string, number>();
  for (const line of body.split(/\r?\n/)) {
    const m = line.match(/^##\s+(.+?)\s*$/);
    if (!m) continue;
    const text = m[1].replace(/\*\*/g, '').trim();
    let id = slugify(text);
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    if (n > 0) id = `${id}-${n + 1}`;
    out.push({ text, id });
  }
  return out;
};

/** Sem acento, minúsculas, hífens — a mesma regra para os ids das seções e para a busca. */
export const slugify = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
