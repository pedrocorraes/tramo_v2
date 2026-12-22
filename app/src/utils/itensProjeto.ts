/**
 * itensProjeto.ts — Item 302 (Parte 6): o mapa `data.itensProjeto` do briefing (chave do item → o que está no card
 * "Eletros e mobiliário") e a regra PURA da sincronia briefing → card. Quem grava o mapa é a sincronia (ao sair da
 * edição) e o "Dividir" do card (Parte 8); o formulário nunca o escreve por conta própria (relê do servidor antes de
 * cada gravação — seção 2.7 do plano).
 *
 * Entrada do mapa: { nome: nome com que nasceu, qtd: quantidade do briefing no último acerto, itens: [{ itemId, qtd }]
 * (a DIVISÃO — uma linha de project_items por parte), mantido?: ficou no card depois de sair do briefing }.
 * Item cujo id já não existe em project_items = "removido do card": não volta, não soma (regra 7 do Pedro).
 *
 * `itensProjeto` AUSENTE = sincronia DESLIGADA (Parte 10): nada nasce sozinho ao sair da edição até alguém usar
 * "Importar itens do briefing". Desde o Item 5 de 12/2026, o briefing novo também nasce sem o mapa (antes nascia com `{}`).
 */
import { normalizeItemName, type BriefingItemRef } from './briefingItems.ts';

export const ITENS_PROJETO_KEY = 'itensProjeto';

export interface ItensProjetoPart {
  itemId: string;
  qtd: number;
}
export interface ItensProjetoEntry {
  nome: string;
  qtd: number;
  itens: ItensProjetoPart[];
  /** a pessoa escolheu "Manter" quando o item saiu do briefing (não perguntar de novo; o card mostra "fora do briefing") */
  mantido?: boolean;
  /** item do kit com a quantidade definida à mão no lápis do card: a sincronia não acerta mais a quantidade ("Voltar ao
   *  automático" tira a marca) — ajuste de 02/11/2026 */
  qtdManual?: boolean;
}
export type ItensProjetoMap = Record<string, ItensProjetoEntry>;

/** o que a sincronia precisa saber de cada linha de project_items */
export interface ExistingItemLite {
  id: string;
  name: string;
  dimensions: string | null;
  notes: string | null;
  link_url: string | null;
  image_url: string | null;
}

export const isItensProjetoMap = (v: unknown): v is ItensProjetoMap => !!v && typeof v === 'object' && !Array.isArray(v);
/** a sincronia está ligada neste briefing? (`itensProjeto` existe, mesmo vazio) */
export const syncIsOn = (data: any): boolean => isItensProjetoMap(data?.[ITENS_PROJETO_KEY]);
export const readItensProjeto = (data: any): ItensProjetoMap => (isItensProjetoMap(data?.[ITENS_PROJETO_KEY]) ? data[ITENS_PROJETO_KEY] : {});

const txt = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());

/** o item do card não tem nada além do nome com que nasceu (foto, medidas, observação, link, nome mudado) */
export const isItemEmpty = (item: ExistingItemLite, nomeOriginal: string): boolean =>
  !txt(item.image_url) && !txt(item.dimensions) && !txt(item.notes) && !txt(item.link_url) && normalizeItemName(item.name) === normalizeItemName(nomeOriginal);

/** o que o item tem a mais (para a janela "Remover também?") */
export const describeItemExtra = (item: ExistingItemLite, nomeOriginal: string): string => {
  const parts: string[] = [];
  if (txt(item.image_url)) parts.push('foto');
  if (txt(item.dimensions)) parts.push('medidas');
  if (txt(item.notes)) parts.push('observação');
  if (txt(item.link_url)) parts.push('link');
  if (normalizeItemName(item.name) !== normalizeItemName(nomeOriginal)) parts.push(`nome mudado para "${item.name}"`);
  return parts.join(', ');
};

export interface SyncPlan {
  /** itens a criar: um por cômodo + nome (regra 8: nome igual no mesmo cômodo junta), com as chaves que apontam para ele */
  create: { nome: string; comodo: string; comodoKey: string; refs: { chave: string; qtd: number }[] }[];
  /** chave nova que se liga a um item que já existe pelo briefing (mesmo cômodo e nome, de outra chave) */
  link: { chave: string; itemId: string; qtd: number; nome: string }[];
  /** acerto da quantidade (entrada com uma parte só, sem divisão) */
  adjust: { chave: string; itemId: string; qtd: number }[];
  /** chave que saiu do briefing e o item está vazio: sai sem perguntar */
  remove: { chave: string; itemId: string; nome: string }[];
  /** chave que saiu do briefing e o item tem informação: perguntar "Remover também?" */
  ask: { chave: string; itemId: string; nome: string; detalhe: string }[];
  /** chaves que saem do mapa (item já apagado no card, ou item compartilhado com outra chave que continua) */
  drop: string[];
  /** chaves que continuam como estão (inclusive as com todos os itens apagados no card: não voltam) */
  keep: string[];
}

const slotKey = (comodoKey: string, nome: string) => `${comodoKey}|${normalizeItemName(nome)}`;

/**
 * O plano da sincronia — sem gravar nada.
 * `reativar` (ajuste 5 dos testes do Pedro, 02/11/2026): chaves cujo item foi apagado no card e que devem voltar — as que
 * a pessoa desmarcou e marcou de novo na mesma edição (o formulário acompanha) ou pediu "Trazer de volta" no card. Sem
 * isso, a entrada com todos os itens apagados fica como está ("não volta").
 */
export const planItemsSync = (items: BriefingItemRef[], map: ItensProjetoMap, existing: ExistingItemLite[], reativar?: Set<string>): SyncPlan => {
  const plan: SyncPlan = { create: [], link: [], adjust: [], remove: [], ask: [], drop: [], keep: [] };
  const existingById = new Map(existing.map((i) => [i.id, i]));
  const wanted = new Map(items.map((i) => [i.chave, i]));
  const liveParts = (entry: ItensProjetoEntry) => (Array.isArray(entry?.itens) ? entry.itens.filter((p) => p && existingById.has(p.itemId)) : []);
  // item vivo por cômodo + nome, entre as chaves que continuam no briefing (para as novas se ligarem a ele)
  const slotItem = new Map<string, string>();

  // 1. entradas cujas chaves continuam no briefing — na ordem do briefing
  // Ajustes 3 e 4 (02/11/2026): um item ligado a chaves de cômodos DIFERENTES (o ar-condicionado do quarto e o do
  // closet; o kit do banheiro e da suíte de serviço — ligações de antes das sub-áreas) se separa: a chave que vem antes
  // no briefing fica com o item, as outras ganham item próprio (nascem vazias, pelo passo 2)
  const claimedBy = new Map<string, string>(); // itemId → cômodo da chave que ficou com ele
  const unshare = new Set<string>();
  Object.entries(map)
    .filter(([chave, entry]) => !!entry && wanted.has(chave))
    .sort(([a], [b]) => wanted.get(a)!.ordem - wanted.get(b)!.ordem)
    .forEach(([chave, entry]) => {
      const ref = wanted.get(chave)!;
      const live = liveParts(entry);
      if (live.length === 0) {
        if (reativar?.has(chave)) unshare.add(chave); // desmarcou e marcou de novo (ou "Trazer de volta"): nasce de novo
        else plan.keep.push(chave); // tudo apagado no card: não volta
        return;
      }
      if (live.some((p) => claimedBy.has(p.itemId) && claimedBy.get(p.itemId) !== ref.comodoKey)) {
        unshare.add(chave);
        return;
      }
      live.forEach((p) => claimedBy.set(p.itemId, ref.comodoKey));
      if (!slotItem.has(slotKey(ref.comodoKey, ref.nome))) slotItem.set(slotKey(ref.comodoKey, ref.nome), live[0].itemId);
      // a quantidade definida à mão (item do kit) não se acerta; o dividido também não (aviso de soma no card)
      if (entry.itens.length === 1 && live[0].qtd !== ref.qtd && !entry.qtdManual) plan.adjust.push({ chave, itemId: live[0].itemId, qtd: ref.qtd });
      else plan.keep.push(chave);
    });

  // 2. chaves do briefing sem entrada (ou que se separam de um item de outro cômodo): ligam-se ao item do mesmo cômodo e
  //    nome, ou nascem (uma linha por cômodo + nome)
  const newBySlot = new Map<string, SyncPlan['create'][number]>();
  items.forEach((ref) => {
    if (map[ref.chave] && !unshare.has(ref.chave)) return;
    const sk = slotKey(ref.comodoKey, ref.nome);
    const liveId = slotItem.get(sk);
    if (liveId) {
      plan.link.push({ chave: ref.chave, itemId: liveId, qtd: ref.qtd, nome: ref.nome });
      return;
    }
    const slot = newBySlot.get(sk) || { nome: ref.nome, comodo: ref.comodo, comodoKey: ref.comodoKey, refs: [] };
    slot.refs.push({ chave: ref.chave, qtd: ref.qtd });
    newBySlot.set(sk, slot);
  });
  plan.create = Array.from(newBySlot.values());

  // 3. entradas cujas chaves saíram do briefing (desmarcado, dormitório apagado, escondido, "só se já possui" sem a marca)
  Object.entries(map).forEach(([chave, entry]) => {
    if (wanted.has(chave) || !entry) return;
    if (entry.mantido) {
      plan.keep.push(chave);
      return;
    }
    const live = liveParts(entry);
    if (live.length === 0) {
      plan.drop.push(chave);
      return;
    }
    let anyAsked = false;
    live.forEach((part) => {
      // o mesmo item continua ligado a outra chave que fica no briefing (nome igual no mesmo cômodo): só solta esta chave
      const shared = Object.entries(map).some(([c2, e2]) => c2 !== chave && wanted.has(c2) && Array.isArray(e2?.itens) && e2.itens.some((p2) => p2.itemId === part.itemId));
      if (shared) return;
      const item = existingById.get(part.itemId)!;
      if (isItemEmpty(item, entry.nome)) plan.remove.push({ chave, itemId: part.itemId, nome: item.name });
      else {
        plan.ask.push({ chave, itemId: part.itemId, nome: item.name, detalhe: describeItemExtra(item, entry.nome) });
        anyAsked = true;
      }
    });
    if (!anyAsked && !plan.remove.some((r) => r.chave === chave)) plan.drop.push(chave);
  });

  return plan;
};

export interface SyncSummary {
  criados: number;
  ligados: number;
  acertados: number;
  removidos: number;
  mantidos: number;
}

/** o texto do aviso discreto ao sair ("3 itens foram para Eletros e mobiliário · 1 saiu") — vazio quando nada mudou */
export const syncSummaryText = (s: SyncSummary): string => {
  const parts: string[] = [];
  const foram = s.criados + s.ligados;
  if (foram) parts.push(`${foram} ${foram === 1 ? 'item foi' : 'itens foram'} para Eletros e mobiliário`);
  if (s.removidos) parts.push(`${s.removidos} ${s.removidos === 1 ? 'saiu' : 'saíram'}`);
  if (s.acertados) parts.push(`${s.acertados} ${s.acertados === 1 ? 'quantidade acertada' : 'quantidades acertadas'}`);
  if (s.mantidos) parts.push(`${s.mantidos} ${s.mantidos === 1 ? 'ficou fora do briefing' : 'ficaram fora do briefing'}`);
  return parts.join(' · ');
};

/**
 * Ajuste 6 dos testes do Pedro (02/11/2026): cópia do mapa com a quantidade da parte `itemId` da chave trocada por `qtd`
 * (o lápis do card num item dividido — o aviso "o briefing diz X, os itens somam Y" some quando a soma bate).
 */
export const setPartQtyInMap = (map: ItensProjetoMap, chave: string, itemId: string, qtd: number): ItensProjetoMap => {
  const entry = map[chave];
  if (!entry || !Array.isArray(entry.itens) || !entry.itens.some((p) => p.itemId === itemId)) return map;
  return { ...map, [chave]: { ...entry, itens: entry.itens.map((p) => (p.itemId === itemId ? { ...p, qtd } : p)) } };
};

/**
 * Ajuste de 02/11/2026: a quantidade de um item do KIT definida à mão no lápis do card — a parte única recebe `qtd` e a
 * entrada ganha `qtdManual` (a sincronia deixa de acertar). Item dividido ou de várias partes não passa por aqui.
 */
export const setKitQtdManualInMap = (map: ItensProjetoMap, chave: string, itemId: string, qtd: number): ItensProjetoMap => {
  const entry = map[chave];
  if (!entry || !Array.isArray(entry.itens) || entry.itens.length !== 1 || entry.itens[0].itemId !== itemId) return map;
  return { ...map, [chave]: { ...entry, qtdManual: true, itens: [{ ...entry.itens[0], qtd }] } };
};

/** "Voltar ao automático": tira a marca e, quando o card sabe o número do briefing, já acerta a parte para ele */
export const clearKitQtdManualInMap = (map: ItensProjetoMap, chave: string, itemId: string, qtdBriefing?: number): ItensProjetoMap => {
  const entry = map[chave];
  if (!entry || !Array.isArray(entry.itens) || !entry.itens.some((p) => p.itemId === itemId)) return map;
  const { qtdManual: _m, ...rest } = entry;
  if (!qtdBriefing || entry.itens.length !== 1) return { ...map, [chave]: rest };
  return { ...map, [chave]: { ...rest, qtd: qtdBriefing, itens: [{ ...entry.itens[0], qtd: qtdBriefing }] } };
};

/** cópia do mapa com a parte `itemId` da chave trocada por `partes` (o "Dividir" da Parte 8) */
export const replacePartInMap = (map: ItensProjetoMap, chave: string, itemId: string, partes: ItensProjetoPart[]): ItensProjetoMap => {
  const entry = map[chave];
  if (!entry) return map;
  const idx = entry.itens.findIndex((p) => p.itemId === itemId);
  if (idx < 0) return map;
  const itens = [...entry.itens.slice(0, idx), ...partes, ...entry.itens.slice(idx + 1)];
  return { ...map, [chave]: { ...entry, itens } };
};
