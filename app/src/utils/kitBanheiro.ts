/**
 * kitBanheiro.ts — Item 302 (Parte 2/5): o "Kit banheiro" de um modelo de briefing.
 *
 * Cada MODELO de briefing tem uma lista de Louças e metais (`default_values.kitBanheiro`) que o escritório monta no
 * construtor. Quando o briefing nasce, ele recebe uma CÓPIA (`data.kitBanheiro` — decisão do Pedro, 01/11/2026,
 * resposta 1: como a visibilidade e o olho, o briefing não muda depois que o modelo muda). Ao sair da edição, a
 * sincronia pré-lança o kit no card "Eletros e mobiliário" para cada banheiro do briefing (`briefingItems.ts`).
 *
 * Regras (respostas 3 e 4 do Pedro):
 * - lista sugerida pelo Tramo = modelo de sistema e modelos NOVOS; modelos do escritório que já existem (sem a chave)
 *   nascem com o kit VAZIO e o botão "Usar a lista sugerida" no construtor;
 * - `[]` = kit vazio = nada nasce; chave ausente no briefing = briefing antigo (sem kit até "Trazer itens do briefing");
 * - o kit não repete o que o briefing já detalha: item do kit com o nome de um campo MARCADO daquele banheiro não nasce.
 *
 * Pelo que está marcado (ajuste de 02/11/2026, pedido do Pedro): cada item tem "Aparece quando" (`quando`) — Sempre, ou
 * só no banheiro que tem Cuba, Vaso sanitário, Chuveiro, Bidê ou Banheira (de imersão ou hidromassagem). Item sem
 * `quando` gravado (kits de antes, a lista sugerida e o que ninguém mudou no construtor): vale a condição do item da
 * lista sugerida com o mesmo nome, senão "Sempre" (`kitItemQuando`). Só a escolha feita no construtor é gravada — assim
 * uma mudança na lista sugerida (ex.: o Toalheiro de rosto passou a acompanhar a Cuba) vale também para os kits que já
 * existem. Nada é migrado.
 */

/** "Aparece quando": o campo do banheiro que o item pede (`sempre` = em todo banheiro do briefing) */
export type KitCondicao = 'sempre' | 'cuba' | 'vaso' | 'chuveiro' | 'bide' | 'banheira';

/** as opções do "Aparece quando", na ordem da tela — os nomes dos campos do banheiro no briefing */
export const KIT_CONDICOES: { value: KitCondicao; label: string }[] = [
  { value: 'sempre', label: 'Sempre' },
  { value: 'cuba', label: 'tem Cuba' },
  { value: 'vaso', label: 'tem Vaso sanitário' },
  { value: 'chuveiro', label: 'tem Chuveiro' },
  { value: 'bide', label: 'tem Bidê' },
  { value: 'banheira', label: 'tem Banheira de imersão ou Hidromassagem' },
];

export const isKitCondicao = (v: unknown): v is KitCondicao => KIT_CONDICOES.some((c) => c.value === v);

export interface KitItem {
  /** estável; vira parte da chave do item (`<banheiro>.kit#<id>`) */
  id: string;
  nome: string;
  /** padrão 1 */
  quantidade?: number;
  /** "Aparece quando"; ausente = kit de antes do ajuste (ver `kitItemQuando`) */
  quando?: KitCondicao;
}

/** chave do kit, no JSON do modelo (`default_values`) e do briefing (`data`) */
export const KIT_BANHEIRO_KEY = 'kitBanheiro';

/** A lista inicial sugerida pelo Tramo (o escritório corta ou acrescenta no construtor). */
export const KIT_BANHEIRO_PADRAO: KitItem[] = [
  { id: 'torneira_lavatorio', nome: 'Torneira do lavatório', quantidade: 1, quando: 'cuba' },
  { id: 'ducha_higienica', nome: 'Ducha higiênica', quantidade: 1, quando: 'vaso' },
  { id: 'registro_pressao', nome: 'Registro de pressão (chuveiro)', quantidade: 1, quando: 'chuveiro' },
  { id: 'registro_gaveta', nome: 'Registro de gaveta (geral)', quantidade: 1, quando: 'chuveiro' },
  { id: 'valvula_sifao_cuba', nome: 'Válvula e sifão da cuba', quantidade: 1, quando: 'cuba' },
  { id: 'acabamento_descarga', nome: 'Acabamento da válvula de descarga', quantidade: 1, quando: 'vaso' },
  { id: 'papeleira', nome: 'Papeleira', quantidade: 1, quando: 'vaso' },
  { id: 'toalheiro_rosto', nome: 'Toalheiro de rosto', quantidade: 1, quando: 'cuba' }, // ajuste de 02/11/2026: acompanha as cubas
  { id: 'toalheiro_corpo', nome: 'Toalheiro de corpo', quantidade: 1, quando: 'sempre' },
  { id: 'cabide', nome: 'Cabide (gancho)', quantidade: 1, quando: 'sempre' },
  { id: 'saboneteira', nome: 'Saboneteira / porta-sabonete líquido', quantidade: 1, quando: 'sempre' },
];

const normalizeKitName = (s: unknown): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const QUANDO_PADRAO_POR_NOME = new Map(KIT_BANHEIRO_PADRAO.map((k) => [normalizeKitName(k.nome), k.quando as KitCondicao]));

/**
 * O "Aparece quando" de um item: o gravado; sem ele (kit de antes do ajuste), o do item da lista sugerida com o mesmo
 * nome (sem acento, maiúsculas e pontuação); senão "Sempre".
 */
export const kitItemQuando = (k: KitItem): KitCondicao => {
  if (isKitCondicao(k?.quando)) return k.quando;
  return QUANDO_PADRAO_POR_NOME.get(normalizeKitName(k?.nome)) ?? 'sempre';
};

/** cópia da lista sugerida (para gravar num modelo sem compartilhar os objetos) — sem `quando`: a condição vem da lista pelo nome */
export const kitPadrao = (): KitItem[] => KIT_BANHEIRO_PADRAO.map(({ quando: _q, ...k }) => ({ ...k }));

const isKitList = (v: unknown): v is KitItem[] => Array.isArray(v) && v.every((k) => k && typeof k === 'object' && typeof (k as KitItem).id === 'string' && typeof (k as KitItem).nome === 'string');

/**
 * O kit de um MODELO: a lista gravada; sem a chave, o modelo de sistema usa a sugerida e o modelo do escritório que já
 * existia fica vazio (resposta 3 do Pedro — ele liga pelo botão "Usar a lista sugerida").
 */
export const kitFromTemplate = (defaultValues: any | null | undefined, isSystemTemplate: boolean): KitItem[] => {
  const raw = defaultValues?.[KIT_BANHEIRO_KEY];
  if (isKitList(raw)) return raw.map((k) => ({ ...k }));
  return isSystemTemplate ? kitPadrao() : [];
};

/** O kit de um BRIEFING: a cópia gravada ao nascer; nula = briefing antigo, sem kit (Parte 10 trata). */
export const kitFromBriefing = (data: any | null | undefined): KitItem[] | null => {
  const raw = data?.[KIT_BANHEIRO_KEY];
  return isKitList(raw) ? raw : null;
};

/** id novo para um item do kit acrescentado no construtor */
export const newKitItemId = (nome: string): string => {
  const slug = nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return `${slug || 'item'}_${Date.now().toString(36)}`;
};

/** quantidade válida de um item do kit (padrão 1) */
export const kitItemQty = (k: KitItem): number => (Number.isFinite(k.quantidade) && (k.quantidade as number) > 0 ? Math.floor(k.quantidade as number) : 1);
