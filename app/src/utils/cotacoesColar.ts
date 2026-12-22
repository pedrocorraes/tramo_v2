// PROTÓTIPO v2 — Cotações do projeto (10/11/2026): COLAR os itens de uma planilha. A pessoa copia as linhas do Excel,
// do Google Planilhas ou de um PDF (texto separado por tabulação, ponto-e-vírgula ou vírgula) e cola; aqui o texto vira
// linhas com descrição, quantidade, unidade, valor unitário e total. A primeira linha pode ser cabeçalho — é detectada
// pelos nomes das colunas (descrição, qtd, un, valor unitário, total…) e, sem cabeçalho, as colunas são adivinhadas pela
// posição e pelo que é número. A tela mostra a prévia (e deixa trocar o papel de cada coluna) ANTES de inserir. Puro,
// sem React e sem banco.

export type PapelColuna = 'description' | 'quantity' | 'unit' | 'unit_price' | 'total' | 'ignorar';

export const PAPEIS_COLUNA: { value: PapelColuna; label: string }[] = [
  { value: 'description', label: 'Descrição' },
  { value: 'quantity', label: 'Quantidade' },
  { value: 'unit', label: 'Unidade' },
  { value: 'unit_price', label: 'Valor unitário' },
  { value: 'total', label: 'Total' },
  { value: 'ignorar', label: '(ignorar)' },
];

export type SeparadorColagem = 'tab' | ';' | ',';

export interface LinhaColada {
  description: string;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
  total: number | null;
}

export interface ColagemInterpretada {
  separador: SeparadorColagem;
  /** as células de cada linha (sem o cabeçalho) */
  celulas: string[][];
  /** a primeira linha, quando é cabeçalho */
  cabecalho: string[] | null;
  /** o papel adivinhado de cada coluna */
  papeis: PapelColuna[];
  avisos: string[];
}

const RE_NUMERO = /^\s*(?:r\$)?\s*-?\d[\d.,]*\s*%?\s*$/i;

/** "1.234,56" → 1234.56 · "1234.56" → 1234.56 · "R$ 49,90" → 49.9 · "42 un" → 42 · "1.234" → 1234 · "" → null */
export const parseNumeroColado = (texto: string | null | undefined): number | null => {
  const m = (texto || '').replace(/\s/g, '').match(/-?\d[\d.,]*/);
  if (!m) return null;
  let s = m[0];
  const temVirgula = s.includes(',');
  const temPonto = s.includes('.');
  if (temVirgula && temPonto) {
    // o último separador é o decimal ("1.234,56" ou "1,234.56")
    const decimal = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.';
    const milhar = decimal === ',' ? '.' : ',';
    s = s.split(milhar).join('').replace(decimal, '.');
  } else if (temVirgula) {
    const partes = s.split(',');
    s = `${partes[0]}.${partes.slice(1).join('')}`;
  } else if (temPonto) {
    const partes = s.split('.');
    const ultima = partes[partes.length - 1];
    // "1.234" e "1.234.567" são milhar (pt-BR); "12.5" e "1234.56" são decimal
    s = partes.length === 2 && ultima.length <= 2 ? s : partes.join('');
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
};

const ehNumero = (c: string) => RE_NUMERO.test(c) && parseNumeroColado(c) !== null;

const detectarSeparador = (linhas: string[]): SeparadorColagem => {
  if (linhas.some((l) => l.includes('\t'))) return 'tab';
  const comPv = linhas.filter((l) => l.includes(';')).length;
  if (comPv >= Math.max(1, Math.ceil(linhas.length / 2))) return ';';
  return ',';
};

const dividir = (linha: string, sep: SeparadorColagem): string[] => {
  const s = sep === 'tab' ? '\t' : sep;
  // respeita aspas: "1,5 m" numa célula de CSV
  const out: string[] = [];
  let atual = '';
  let aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i];
    if (ch === '"') { aspas = !aspas; continue; }
    if (ch === s && !aspas) { out.push(atual); atual = ''; continue; }
    atual += ch;
  }
  out.push(atual);
  return out.map((c) => c.trim());
};

const papelPeloNome = (nome: string): PapelColuna | null => {
  const n = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  if (!n) return null;
  if (/^(un|und|unid|unidade|u\.?m\.?|medida)\.?$/.test(n) || /^unid(ade)?\b/.test(n)) return 'unit';
  if (/unitari|v\.? ?unit|p\.? ?unit|preco unit|valor unit|^unit\.?$|^vl\.? ?unit/.test(n)) return 'unit_price';
  if (/total|subtotal|^valor total/.test(n)) return 'total';
  if (/^qtd|quant|^qt\.?$|^q\.?$/.test(n)) return 'quantity';
  if (/descri|^item|produto|servic|material|especifica|^ambiente|^nome/.test(n)) return 'description';
  if (/^valor$|^preco$|^vlr\.?$|^r\$$/.test(n)) return 'total'; // decidido depois: vira unitário quando há quantidade e nada mais
  return null;
};

/** Adivinha o papel de cada coluna: pelo cabeçalho, quando há; senão pela posição e pelo que é número. */
const adivinharPapeis = (cabecalho: string[] | null, celulas: string[][], nCols: number): PapelColuna[] => {
  const papeis: PapelColuna[] = new Array(nCols).fill('ignorar');
  const usados = new Set<PapelColuna>();
  const marcar = (i: number, p: PapelColuna) => { if (!usados.has(p) && papeis[i] === 'ignorar') { papeis[i] = p; usados.add(p); } };
  if (cabecalho) {
    cabecalho.forEach((nome, i) => { const p = papelPeloNome(nome); if (p) marcar(i, p); });
    // "Valor" sozinho, com quantidade e sem unitário: é o unitário
    if (usados.has('total') && usados.has('quantity') && !usados.has('unit_price')) {
      const iTotal = papeis.indexOf('total');
      if (cabecalho[iTotal] && /^(valor|preco|vlr\.?|r\$)$/.test(cabecalho[iTotal].normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim())) { papeis[iTotal] = 'unit_price'; usados.delete('total'); usados.add('unit_price'); }
    }
  }
  // o que faltou: pela posição e pelo conteúdo
  const numerica = (i: number) => { const col = celulas.map((l) => l[i] ?? '').filter((c) => c !== ''); return col.length > 0 && col.filter(ehNumero).length >= Math.ceil(col.length * 0.6); };
  const curta = (i: number) => { const col = celulas.map((l) => l[i] ?? '').filter((c) => c !== ''); return col.length > 0 && col.every((c) => c.length <= 6 && !ehNumero(c)); };
  if (!usados.has('description')) {
    const i = papeis.findIndex((p, idx) => p === 'ignorar' && !numerica(idx));
    if (i >= 0) marcar(i, 'description');
  }
  const livresNumericas = papeis.map((p, i) => (p === 'ignorar' && numerica(i) ? i : -1)).filter((i) => i >= 0);
  const livresTexto = papeis.map((p, i) => (p === 'ignorar' && !numerica(i) && curta(i) ? i : -1)).filter((i) => i >= 0);
  if (!usados.has('unit') && livresTexto.length > 0) marcar(livresTexto[0], 'unit');
  const faltam: PapelColuna[] = [];
  if (livresNumericas.length >= 3) faltam.push('quantity', 'unit_price', 'total');
  else if (livresNumericas.length === 2) faltam.push('quantity', usados.has('unit_price') ? 'total' : 'unit_price');
  else if (livresNumericas.length === 1) faltam.push(usados.has('quantity') ? (usados.has('unit_price') ? 'total' : 'unit_price') : 'total');
  let k = 0;
  for (const i of livresNumericas) {
    while (k < faltam.length && usados.has(faltam[k])) k++;
    if (k >= faltam.length) break;
    marcar(i, faltam[k]);
    k++;
  }
  return papeis;
};

/** Interpreta o texto colado: separador, cabecalho, células e o papel adivinhado de cada coluna. null = nada útil. */
export const interpretarColagem = (texto: string): ColagemInterpretada | null => {
  const linhas = (texto || '').split(/\r?\n/).map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim() !== '');
  if (linhas.length === 0) return null;
  const separador = detectarSeparador(linhas);
  let celulas = linhas.map((l) => dividir(l, separador));
  const nCols = Math.max(...celulas.map((c) => c.length));
  celulas = celulas.map((c) => { const out = [...c]; while (out.length < nCols) out.push(''); return out; });
  const avisos: string[] = [];
  // cabeçalho: a primeira linha sem número e com algum nome conhecido
  const primeira = celulas[0];
  const ehCabecalho = celulas.length > 1 && primeira.every((c) => !ehNumero(c)) && primeira.some((c) => papelPeloNome(c) !== null);
  const cabecalho = ehCabecalho ? primeira : null;
  if (ehCabecalho) celulas = celulas.slice(1);
  const papeis = adivinharPapeis(cabecalho, celulas, nCols);
  if (separador === ',' && celulas.some((l) => l.some((c) => /^\d+$/.test(c) && c.length <= 2))) {
    avisos.push('O texto foi dividido pela vírgula — se os valores usam vírgula decimal ("1.234,56"), eles podem ter sido partidos. Confira a prévia.');
  }
  if (!papeis.includes('description')) avisos.push('Nenhuma coluna parece ser a descrição — escolha o papel de cada coluna na prévia.');
  return { separador, celulas, cabecalho, papeis, avisos };
};

/** Monta as linhas a inserir a partir das células e dos papéis escolhidos (pula as sem descrição e os rodapés "Total"). */
export const montarLinhasColadas = (celulas: string[][], papeis: PapelColuna[]): { linhas: LinhaColada[]; ignoradas: number } => {
  const linhas: LinhaColada[] = [];
  let ignoradas = 0;
  const col = (l: string[], p: PapelColuna): string => { const i = papeis.indexOf(p); return i >= 0 ? (l[i] ?? '') : ''; };
  for (const l of celulas) {
    const description = col(l, 'description').trim();
    if (!description) { ignoradas += 1; continue; }
    const quantity = parseNumeroColado(col(l, 'quantity'));
    const unit_price = parseNumeroColado(col(l, 'unit_price'));
    const total = parseNumeroColado(col(l, 'total'));
    // rodapé "Total", "Subtotal", "Valor total": só o total preenchido
    if (/^(sub)?total\b/i.test(description) && quantity === null && unit_price === null) { ignoradas += 1; continue; }
    const unit = col(l, 'unit').trim() || null;
    linhas.push({
      description,
      quantity: quantity !== null && quantity > 0 ? quantity : null,
      unit,
      unit_price: unit_price !== null && unit_price > 0 ? unit_price : null,
      total: total !== null && total > 0 ? total : null,
    });
  }
  return { linhas, ignoradas };
};
