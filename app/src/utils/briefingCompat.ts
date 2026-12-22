/**
 * briefingCompat.ts — leitura compatível de campos que mudaram de formato no
 * briefing v2 (BUG-2.1/2.3). Nenhum briefing gravado precisa de migração:
 * o valor antigo é aceito e convertido só na leitura.
 */

/** Funções possíveis da Ilha e da Península (Cozinha e Área Gourmet). */
export const ILHA_FUNCOES = ['Cuba', 'Cooktop', 'Livre'] as const;

/**
 * Ilha/Península: o campo antigo `funcao` (texto único) vira a lista
 * `funcoes` (escolha múltipla). Texto antigo = lista com um item.
 */
export const getFuncoes = (item: any): string[] => {
  if (!item) return [];
  if (Array.isArray(item.funcoes)) return item.funcoes.filter(Boolean);
  if (typeof item.funcao === 'string' && item.funcao.trim() !== '') return [item.funcao];
  return [];
};

/**
 * Profundidade das piscinas: continua texto. Valores antigos vinham com a
 * unidade dentro ("1,40m"); os novos são só o número ("1,40"). Esta função
 * devolve o texto para exibição sempre com a unidade e um espaço.
 */
export const formatMeasure = (value: unknown, unit: string): string => {
  if (value === null || value === undefined) return '';
  const text = String(value).trim();
  if (text === '') return '';
  const normalized = text.replace(/\s+/g, '');
  const lowerUnit = unit.toLowerCase();
  if (normalized.toLowerCase().endsWith(lowerUnit)) {
    return `${normalized.slice(0, normalized.length - lowerUnit.length)} ${unit}`.trim();
  }
  // Já tem alguma unidade escrita ("0,90m", '55"', "80x60cm"): não inventa outra
  if (/[a-zA-Z"²]$/.test(normalized)) return text;
  return `${text} ${unit}`;
};

/**
 * Tira a unidade de um valor antigo ("1,40m" → "1,40") para preencher o
 * campo de medida, que agora mostra a unidade fixa ao lado.
 */
export const stripUnit = (value: unknown, unit: string): string => {
  if (value === null || value === undefined) return '';
  const text = String(value).trim();
  const normalized = text.replace(/\s+/g, '');
  const lowerUnit = unit.toLowerCase();
  if (normalized.toLowerCase().endsWith(lowerUnit)) {
    return normalized.slice(0, normalized.length - lowerUnit.length);
  }
  return text;
};

/**
 * Resumo de um card para o cabeçalho colapsado (FA-3.4): conta itens
 * marcados, campos de texto preenchidos e observações.
 * Regras: objeto com `ativo: true` conta 1 (sem descer nele); lista de textos
 * conta cada item; texto não vazio conta como preenchido, e os campos
 * `observacoes*`/`obs*` como observação.
 */
export const summarizeBriefingValue = (value: any): string => {
  let selected = 0;
  let filled = 0;
  let notes = 0;
  const SKIP = new Set(['id', 'hiddenItems', 'config', 'nome', 'nomeDormitorio']);

  const walk = (v: any, key: string, depth: number) => {
    if (v === null || v === undefined) return;
    if (SKIP.has(key)) return;
    if (typeof v === 'boolean') {
      if (v && !(depth === 0 && key === 'ativo')) selected += 1;
      return;
    }
    if (typeof v === 'number') {
      if (key !== 'quantidade' && key !== 'bocas') filled += 1;
      return;
    }
    if (typeof v === 'string') {
      if (v.trim() === '') return;
      if (/^(observac|obs)/i.test(key)) notes += 1;
      else filled += 1;
      return;
    }
    if (Array.isArray(v)) {
      v.forEach((item, i) => {
        if (typeof item === 'string') {
          if (item.trim() !== '') selected += 1;
        } else {
          walk(item, `${key}[${i}]`, depth + 1);
        }
      });
      return;
    }
    if (typeof v === 'object') {
      if (v.ativo === true && depth > 0) {
        selected += 1;
        if (typeof v.observacoes === 'string' && v.observacoes.trim() !== '') notes += 1;
        return;
      }
      if (v.ativo === false && depth > 0) return;
      Object.entries(v).forEach(([k, child]) => walk(child, k, depth + 1));
    }
  };

  walk(value, '', 0);

  const parts: string[] = [];
  if (selected) parts.push(`${selected} ${selected === 1 ? 'selecionado' : 'selecionados'}`);
  if (filled) parts.push(`${filled} ${filled === 1 ? 'preenchido' : 'preenchidos'}`);
  if (notes) parts.push(`${notes} obs.`);
  return parts.length ? parts.join(' · ') : 'Nada preenchido';
};

/** Polegadas de TV: '55' → '55"'; '55"' fica; vazio → '' (nada de aspas soltas na impressão). */
export const formatInches = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  const text = String(value).trim();
  if (text === '') return '';
  return text.endsWith('"') ? text : `${text}"`;
};

/** Há alguma coisa preenchida neste valor? (mesmas regras do resumo dos cards) */
export const hasBriefingValue = (value: any): boolean => summarizeBriefingValue(value) !== 'Nada preenchido';

/* ------------------------------------------------------------------ */
/* Item 302 (resposta 2 do Pedro): a Mesa da Sala de jantar gravava `quantidade` (nº de mesas); passou a gravar
   `lugares` (2–12), como a Mesa da cozinha, e gera as cadeiras. Dado antigo: valor ≥ 2 vira lugares; 1 fica vazio
   (ambíguo). A conversão é feita na leitura (formulário, leitura, impressão e lista de itens), nunca no banco por fora. */

const LEGACY_MESA_PATH = ['salaJantar', 'mesa'] as const;

/** Cópia do dado do setor com as conversões de dado antigo (hoje só a Mesa da Sala de jantar, no Social). */
export const normalizeLegacySectionData = (sectionId: string, sectionData: any): any => {
  if (sectionId !== 'social' || !sectionData) return sectionData;
  const mesa = sectionData?.[LEGACY_MESA_PATH[0]]?.[LEGACY_MESA_PATH[1]];
  if (!mesa || typeof mesa !== 'object' || !('quantidade' in mesa) || mesa.lugares !== undefined) return sectionData;
  const { quantidade, ...rest } = mesa;
  const n = typeof quantidade === 'number' ? quantidade : parseInt(String(quantidade ?? ''), 10);
  const lugares = Number.isFinite(n) && n >= 2 ? n : '';
  return { ...sectionData, salaJantar: { ...sectionData.salaJantar, mesa: { ...rest, lugares } } };
};

/**
 * Item 302 (ajuste 2 dos testes do Pedro): o que a pessoa digita num campo de LUGARES (mesa, balcão, ilha/península,
 * hidromassagem): só dígitos, inteiro de 1 a 99; vazio (ou 0) = sem valor (''). Sem setas e sem o limite de 12 por peça.
 */
export const parseSeatsInput = (raw: string): number | '' => {
  const digits = String(raw ?? '').replace(/\D/g, '').slice(0, 2);
  const n = parseInt(digits, 10);
  return digits === '' || !Number.isFinite(n) || n < 1 ? '' : n;
};

/** O briefing inteiro com as conversões de dado antigo (ao abrir a edição). Não altera `data`. */
export const normalizeLegacyBriefingData = (data: any): any => {
  if (!data?.social) return data;
  const social = normalizeLegacySectionData('social', data.social);
  return social === data.social ? data : { ...data, social };
};
