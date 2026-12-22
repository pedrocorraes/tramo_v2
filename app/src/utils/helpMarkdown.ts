// Central de Ajuda (Fase 2) — do Markdown do artigo para a página (planta, seção 3.4). A única biblioteca nova é a
// `marked` (18.1.1, versão fixa), configurada aqui:
//   - HTML escrito no artigo é recusado (vira texto);
//   - os `##` ganham a âncora do "Nesta página" (a mesma regra de utils/helpFrontmatter.headingsOf);
//   - as caixas `> [!DICA]`, `> [!ATENCAO]`, `> [!QUEM-PODE]` e `> [!CELULAR]` viram blocos com título;
//   - `![legenda](print:artigo/nn-nome)` vira <picture> com o print de 1280 no computador e o de 390 no celular; a
//     legenda em itálico logo abaixo entra na figura. O print que só existe em 390 (tela de celular) aparece no tamanho
//     de um celular, centralizado, e dois seguidos ficam lado a lado (revisão da Rodada 3, 28/10/2026);
//   - links para fora abrem em outra aba; links para /ajuda/... são tratados pela tela (ArticleView).

import { Marked, Tokens, RendererThis } from 'marked';
import { slugify } from './helpFrontmatter.ts';
import { PrintSources } from '../services/helpContent.ts';

const CALLOUTS: Record<string, { titulo: string; classe: string }> = {
  DICA: { titulo: 'Dica', classe: 'dica' },
  ATENCAO: { titulo: 'Atenção', classe: 'atencao' },
  'QUEM-PODE': { titulo: 'Quem pode', classe: 'quem-pode' },
  CELULAR: { titulo: 'No celular', classe: 'celular' },
};

export const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

interface RenderOptions {
  /** resolve `print:<artigo>/<nome>` para os endereços dos dois tamanhos */
  printSources: (ref: string) => PrintSources | null;
}

/** O HTML do corpo de um artigo */
export const renderHelpMarkdown = (body: string, options: RenderOptions): string => {
  const seen = new Map<string, number>();
  const md = new Marked({
    gfm: true,
    breaks: false,
    renderer: {
      html({ text }: Tokens.HTML | Tokens.Tag) {
        return escapeHtml(text);
      },
      heading(this: RendererThis, { tokens, depth, text }: Tokens.Heading) {
        const inner = this.parser.parseInline(tokens);
        if (depth !== 2) return `<h${depth}>${inner}</h${depth}>\n`;
        let id = slugify(text.replace(/\*\*/g, ''));
        const n = seen.get(id) ?? 0;
        seen.set(id, n + 1);
        if (n > 0) id = `${id}-${n + 1}`;
        return `<h2 id="${id}">${inner}</h2>\n`;
      },
      blockquote(this: RendererThis, { tokens }: Tokens.Blockquote) {
        const first = tokens[0];
        if (first && first.type === 'paragraph') {
          const m = (first as Tokens.Paragraph).text.match(/^\[!([A-Z-]+)\]\s*/);
          const kind = m ? CALLOUTS[m[1]] : null;
          if (m && kind) {
            const inner = (first as Tokens.Paragraph).tokens;
            const t0 = inner[0];
            if (t0 && (t0.type === 'text' || t0.type === 'escape')) {
              (t0 as Tokens.Text).text = (t0 as Tokens.Text).text.replace(/^\[!([A-Z-]+)\]\s*/, '');
              if (!(t0 as Tokens.Text).text) inner.shift();
            }
            const html = this.parser.parse(tokens);
            return `<div class="ajuda-caixa ajuda-caixa--${kind.classe}"><p class="ajuda-caixa__titulo">${kind.titulo}</p><div class="ajuda-caixa__corpo">${html}</div></div>\n`;
          }
        }
        return `<blockquote>${this.parser.parse(tokens)}</blockquote>\n`;
      },
      paragraph(this: RendererThis, { tokens }: Tokens.Paragraph) {
        // o print (com a legenda em itálico na linha de baixo, no mesmo parágrafo) vira só a figura, com a legenda dentro:
        // <figure> dentro de <p> o navegador quebrava em <p> vazios e a legenda ficava solta
        const significant = tokens.filter((t) => !((t.type === 'text' && !t.raw.trim()) || t.type === 'br'));
        const first = significant[0];
        const caption = significant.length === 2 && significant[1].type === 'em' ? (significant[1] as Tokens.Em) : null;
        if (first && first.type === 'image' && (first as Tokens.Image).href.startsWith('print:') && (significant.length === 1 || caption)) {
          const figure = this.parser.parseInline([first]);
          const figcaption = caption ? `<figcaption>${this.parser.parseInline(caption.tokens)}</figcaption>` : '';
          return `${figure.replace(/<\/figure>$/, `${figcaption}</figure>`)}\n`;
        }
        return `<p>${this.parser.parseInline(tokens)}</p>\n`;
      },
      image({ href, text }: Tokens.Image) {
        if (!href.startsWith('print:')) {
          return `<img src="${escapeHtml(href)}" alt="${escapeHtml(text)}" loading="lazy">`;
        }
        const src = options.printSources(href);
        if (!src) {
          return `<div class="ajuda-print ajuda-print--falta" role="img" aria-label="${escapeHtml(text)}">Print ainda não tirado: ${escapeHtml(href.replace(/^print:/, ''))}</div>`;
        }
        const big = src.d1280 ?? src.d390 ?? '';
        const small = src.d390 ?? src.d1280 ?? '';
        // só a versão de celular (390): o computador também a mostra no tamanho de um celular
        const phoneOnly = !src.d1280;
        return (
          `<figure class="ajuda-print${phoneOnly ? ' ajuda-print--celular' : ''}"><picture>` +
          `<source media="(max-width: 767px)" srcset="${escapeHtml(small)}">` +
          `<img src="${escapeHtml(big)}" alt="${escapeHtml(text)}" loading="lazy" data-ampliar="${escapeHtml(big)}" title="Clique para ampliar">` +
          `</picture></figure>`
        );
      },
      link(this: RendererThis, { href, title, tokens }: Tokens.Link) {
        const inner = this.parser.parseInline(tokens);
        const t = title ? ` title="${escapeHtml(title)}"` : '';
        if (/^https?:\/\//.test(href)) {
          return `<a href="${escapeHtml(href)}"${t} target="_blank" rel="noopener noreferrer">${inner}</a>`;
        }
        return `<a href="${escapeHtml(href)}"${t}>${inner}</a>`;
      },
    },
  });
  return pairPhonePrints(withCaptions(md.parse(body, { async: false }) as string));
};

// A legenda (o parágrafo só com itálico logo depois do print) entra na figura, como <figcaption>
const withCaptions = (html: string): string =>
  html.replace(
    /(<figure class="ajuda-print[^"]*">[\s\S]*?)<\/figure>\s*<p><em>((?:(?!<\/p>|<\/em>)[\s\S])*)<\/em><\/p>/g,
    (_m, figure: string, caption: string) => `${figure}<figcaption>${caption}</figcaption></figure>`,
  );

// Dois prints de celular seguidos ficam lado a lado (no celular, um embaixo do outro)
const pairPhonePrints = (html: string): string =>
  html.replace(
    /(<figure class="ajuda-print ajuda-print--celular">[\s\S]*?<\/figure>)\s*(<figure class="ajuda-print ajuda-print--celular">[\s\S]*?<\/figure>)/g,
    (_m, a: string, b: string) => `<div class="ajuda-prints-par">${a}${b}</div>`,
  );
