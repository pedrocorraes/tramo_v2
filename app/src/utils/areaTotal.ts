// Item 272.16: a área total da construção com uma regra só — proposta (pré-dimensionamento), zíper do "Fechar
// Contrato", briefing, leitura e impressão. CASCATA (decisão do Pedro, 18/10/2026):
//   total = soma das áreas dos ambientes ativos × (1 + circulação) × (1 + paredes)
// ou seja, as paredes incidem sobre a área já com a circulação (40 m², 15% e 5% → 46,0 → 48,3 m²).
// Antes do 272.16 o briefing recebia só a soma, sem taxa nenhuma, e as taxas da proposta não eram gravadas.
export const DEFAULT_CIRCULATION_PCT = 15;
export const DEFAULT_WALLS_PCT = 5;

export interface AreaRates {
  circulationPct: number;
  wallsPct: number;
}

export const computeGrossArea = (netArea: number, circulationPct: number, wallsPct: number): number =>
  netArea > 0 ? netArea * (1 + circulationPct / 100) * (1 + wallsPct / 100) : 0;

const toNumber = (v: number | string): number => (typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.')));
const m2 = (n: number) => n.toFixed(1).replace('.', ',');
const pct = (n: number) => String(n).replace('.', ',');

/** "40,0 m² úteis + 15% circulação = 46,0 m² + 5% paredes = 48,3 m²" — a cascata escrita por extenso */
export const formatAreaComposition = (netArea: number | string, circulationPct: number | string, wallsPct: number | string): string => {
  const net = toNumber(netArea);
  if (!isFinite(net)) return '';
  const circ = isFinite(toNumber(circulationPct)) ? toNumber(circulationPct) : 0;
  const walls = isFinite(toNumber(wallsPct)) ? toNumber(wallsPct) : 0;
  const withCirculation = net * (1 + circ / 100);
  return `${m2(net)} m² úteis + ${pct(circ)}% circulação = ${m2(withCirculation)} m² + ${pct(walls)}% paredes = ${m2(computeGrossArea(net, circ, walls))} m²`;
};

/**
 * Item 272.20: a estimativa do pré-dimensionamento que veio da proposta no Fechar Contrato — uma referência FIXA, que não
 * acompanha a Metragem da Casa editada depois. Gravada em `estimativaPreDimensionamento`; os briefings fechados entre o
 * 272.16 e o 272.20 (sem esse campo) recalculam pela área útil e pelas taxas que ficaram gravadas. Sem nada disso
 * (briefing que não veio de proposta) → null.
 */
export const readPreDimEstimate = (info: Record<string, unknown> | null | undefined): number | null => {
  if (!info || typeof info !== 'object') return null;
  const saved = toNumber((info.estimativaPreDimensionamento as number | string | undefined) ?? '');
  if (isFinite(saved) && saved > 0) return saved;
  const net = toNumber((info.areaUtilAmbientes as number | string | undefined) ?? '');
  if (!isFinite(net) || net <= 0) return null;
  const circ = toNumber((info.taxaCirculacao as number | string | undefined) ?? '');
  const walls = toNumber((info.taxaParedes as number | string | undefined) ?? '');
  return computeGrossArea(net, isFinite(circ) ? circ : 0, isFinite(walls) ? walls : 0);
};

/** "48,3 m²" ou null */
export const formatPreDimEstimate = (info: Record<string, unknown> | null | undefined): string | null => {
  const value = readPreDimEstimate(info);
  return value === null ? null : `${m2(value)} m²`;
};

// As taxas viajam DENTRO do rascunho (project_proposals.briefing_draft), como um último elemento da lista com a
// chave abaixo — sem coluna nova no banco. Quem lê o rascunho tira esse elemento antes de tratar os setores.
export const RATES_SECTOR_KEY = '__taxas';

interface RatesSectorLike { sectorKey?: string; circulationRate?: unknown; wallsRate?: unknown }

const asPct = (v: unknown, fallback: number): number => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : fallback);

export const readDraftRates = (draft: unknown): AreaRates => {
  const meta = Array.isArray(draft) ? (draft as RatesSectorLike[]).find((s) => s?.sectorKey === RATES_SECTOR_KEY) : undefined;
  return {
    circulationPct: asPct(meta?.circulationRate, DEFAULT_CIRCULATION_PCT),
    wallsPct: asPct(meta?.wallsRate, DEFAULT_WALLS_PCT),
  };
};

export const stripRatesSector = <T extends { sectorKey: string }>(draft: T[]): T[] =>
  draft.filter((s) => s?.sectorKey !== RATES_SECTOR_KEY);

export const withRatesSector = <T extends { sectorKey: string }>(sectors: T[], rates: AreaRates): T[] =>
  [
    ...stripRatesSector(sectors),
    { sectorKey: RATES_SECTOR_KEY, label: '', rooms: [], circulationRate: rates.circulationPct, wallsRate: rates.wallsPct } as unknown as T,
  ];

/** O rascunho tem setores de verdade (fora o elemento das taxas)? */
export const draftHasSectors = (draft: unknown): boolean =>
  Array.isArray(draft) && (draft as RatesSectorLike[]).some((s) => s?.sectorKey !== RATES_SECTOR_KEY);
