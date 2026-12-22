// Item 272.17: na tela de impressão do briefing, a tela usa exatamente as regras do papel (A4). As regras `@media`
// das folhas de estilo são reescritas para o que valeria na impressão — `print` liga, `screen` desliga e as larguras
// (sm/md/lg/xl do Tailwind) são avaliadas contra a largura do A4 — e a função devolvida desfaz tudo ao sair da tela.
// Assim a paginação medida na tela (utils/printPagination.ts) é a mesma que sai no papel, em qualquer navegador.
// Folhas com o atributo data-print-emulation="skip" ficam de fora (as regras só do papel ou só da tela da própria
// tela de impressão).
export const A4_WIDTH_PX = 793; // 210 mm a 96 px por polegada — a largura que as regras @media enxergam no A4

const SKIP_ATTR = 'data-print-emulation';

const featureMatches = (feature: string, widthPx: number): boolean | null => {
  const m = /^\(\s*(min|max)-(width|device-width)\s*:\s*([\d.]+)\s*(px|em|rem)?\s*\)$/.exec(feature);
  if (!m) return null;
  const value = parseFloat(m[3]) * (m[4] === 'em' || m[4] === 'rem' ? 16 : 1);
  return m[1] === 'min' ? widthPx >= value : widthPx <= value;
};

const queryMatchesPrint = (query: string, widthPx: number): boolean => {
  let q = query.trim().toLowerCase();
  if (!q) return true;
  let negate = false;
  if (q.startsWith('not ')) { negate = true; q = q.slice(4).trim(); }
  else if (q.startsWith('only ')) q = q.slice(5).trim();
  let ok = true;
  for (const raw of q.split(/\s+and\s+/)) {
    const part = raw.trim();
    if (part === 'all' || part === 'print') continue;
    if (part.startsWith('(')) {
      const known = featureMatches(part, widthPx);
      // recurso que não depende do papel (hover, movimento reduzido…): vale o do ambiente atual
      ok = ok && (known ?? window.matchMedia(part).matches);
    } else {
      ok = false; // screen, speech… não valem no papel
    }
  }
  return negate ? !ok : ok;
};

/** A lista de mídia valeria na impressão em A4? (vazia = vale sempre) */
export const mediaMatchesPrint = (mediaText: string, widthPx = A4_WIDTH_PX): boolean =>
  !mediaText.trim() || mediaText.split(',').some((q) => queryMatchesPrint(q, widthPx));

/** Liga na tela as regras do papel (e desliga as que não valem no papel). Devolve a função que desfaz. */
export const emulatePrintMedia = (widthPx = A4_WIDTH_PX): (() => void) => {
  const undo: Array<() => void> = [];
  const rewrite = (media: MediaList) => {
    const original = media.mediaText;
    media.mediaText = mediaMatchesPrint(original, widthPx) ? 'all' : 'not all';
    undo.push(() => { media.mediaText = original; });
  };
  const walk = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSMediaRule) rewrite(rule.media);
      const nested = (rule as CSSGroupingRule).cssRules;
      if (nested && nested.length) walk(nested);
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    const owner = sheet.ownerNode as Element | null;
    if (owner && typeof owner.getAttribute === 'function' && owner.getAttribute(SKIP_ATTR) === 'skip') continue;
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue; // folha de outro domínio (Google Fonts): só @font-face, nada a reescrever
    }
    if (sheet.media && sheet.media.mediaText) rewrite(sheet.media);
    walk(rules);
  }
  return () => {
    for (let i = undo.length - 1; i >= 0; i--) undo[i]();
  };
};
