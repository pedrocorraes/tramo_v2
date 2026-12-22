/**
 * briefingItems.ts — Item 302 (Parte 2): a lista do que DEVE estar no card "Eletros e mobiliário" de um projeto, lida
 * do briefing dele. Função pura: a sincronia (ao sair da edição), o card e a leitura usam a mesma lista.
 *
 * Regras (plano aprovado, docs/item302_plano_atualizado.md, seções 1–3, e as respostas do Pedro de 01/11/2026):
 * - a FAMÍLIA vem do catálogo (`item` do campo; `config.familia` do item personalizado; assentos = Mobiliário; kit =
 *   Louças e metais) e nunca é gravada no JSON; quem não tem família é "Não vai";
 * - "Só se já possui" (a marcenaria) só entra quando a chave está em `data.jaPossui`, e aí é Mobiliário;
 * - as MESMAS regras da leitura: card escondido pelo modelo (`visibility`), campo escondido pelo olho (`hiddenItems`)
 *   e ambiente desligado (card com `ativo: false`) não contam;
 * - ASSENTOS: a mesa (Cozinha, Área gourmet, Sala de jantar) cria as cadeiras × lugares; ilha, península e balcão com
 *   refeição criam as banquetas × lugares (a peça não vai);
 * - TORRE QUENTE é informação (resposta 9): forno e micro-ondas são os da cocção, e a torre vira o detalhe
 *   "na torre quente"; marcado só na torre → UM item, com o detalhe. Nunca dois;
 * - KIT BANHEIRO (`data.kitBanheiro`, cópia do modelo): um conjunto por banheiro do briefing, no cômodo do banheiro,
 *   sem repetir o nome de um campo marcado daquele banheiro; kit vazio ou ausente = nada; cada item só entra no
 *   banheiro que tem o que ele pede ("Aparece quando": Sempre, Cuba, Vaso sanitário, Chuveiro, Bidê, Banheira —
 *   `kitItemQuando`; ajuste de 02/11/2026), na QUANTIDADE do campo (Cuba 2 = 2 torneiras; "Sempre" = 1 por banheiro);
 * - LAVATÓRIO EXTERNO (Banheiro social, Banheiro de apoio e os banheiros do Privativo; utils/lavatorioExterno.ts): com a Cuba marcada, a resposta
 *   do formulário decide — "a mesma" = a Cuba com o detalhe "no lavatório externo"; "são duas" = mais "Cuba (lavatório
 *   externo)" e uma cuba a mais para os itens do kit da Cuba; sem resposta = uma cuba só. Sem a Cuba, o lavatório tem a
 *   cuba dele;
 * - a CHAVE do item (seção 2.3 do plano): caminho do campo; `#<id>` onde há lista (dormitório, sofá, cama, item
 *   personalizado, ambiente personalizado); `#assentos` nos derivados; `.kit#<id>` nos do kit; `.basico#<id>` nas
 *   louças básicas de um banheiro que o briefing marca sem detalhar (ajuste 3);
 * - SUB-ÁREAS (ajustes 3 e 4 dos testes do Pedro, 02/11/2026): o closet e o banheiro da Suíte principal e de cada
 *   dormitório são cômodos PRÓPRIOS no card ("Suíte principal · Closet", "Quarto da Laura · Banheiro"), o Banheiro
 *   de serviço e a Suíte de serviço também ("Banheiro de serviço", "Suíte de serviço"), e o Banheiro de apoio da Área
 *   gourmet ("Área gourmet · Banheiro de apoio", resposta do Pedro no fechamento) — o cômodo de um item é sempre
 *   decidido pela chave (`scopeForChave`), então o mesmo nome em sub-áreas diferentes vira itens diferentes
 *   (o ar-condicionado do quarto e o do closet) e o kit do banheiro cai no grupo do banheiro.
 */
import {
  BANHEIRO_FIELDS,
  CATALOG,
  catalogSectionHasValue,
  valueLabel,
  type CatalogCard,
  type CatalogField,
  type CatalogOption,
  type CatalogSection,
  type ItemFamily,
} from './briefingCatalog.ts';
import { labelFor } from './briefingLabels.ts';
import { stripHiddenSectionData } from './briefingHiddenItems.ts';
import { normalizeLegacySectionData } from './briefingCompat.ts';
import { kitFromBriefing, kitItemQty, kitItemQuando, type KitCondicao, type KitItem } from './kitBanheiro.ts';
import { CUBA_LAVATORIO_ITEM, cubaLavatorio } from './lavatorioExterno.ts';

/** a família mostrada no card ("Só se já possui" já virou Mobiliário) */
export type DisplayFamily = 'eletro' | 'mobiliario' | 'loucas';
export type ItemOrigin = 'campo' | 'lista' | 'assentos' | 'personalizado' | 'kit' | 'basico';

export interface BriefingItemRef {
  chave: string;
  /** nome com que o item nasce no card (rótulo do campo, do item personalizado ou do kit) */
  nome: string;
  familia: DisplayFamily;
  /** chave do cômodo para agrupar (`servico.cozinha`, `privativo.dormitoriosAdicionais#<id>`, `social.ambientesCustomizados#<id>`) */
  comodoKey: string;
  /** nome do cômodo na tela (título do card, nome do dormitório ou do ambiente) */
  comodo: string;
  /** ordem no briefing (setor → card → campo) */
  ordem: number;
  qtd: number;
  /** opção do campo: `55"`, `4 bocas`, `Queen · box`, `3 lugares`, `na torre quente`… */
  detalhe?: string;
  jaPossui: boolean;
  origem: ItemOrigin;
}

export const FAMILY_LABELS: Record<DisplayFamily, string> = { eletro: 'Eletro', mobiliario: 'Mobiliário', loucas: 'Louças e metais' };
export const DISPLAY_FAMILIES: DisplayFamily[] = ['eletro', 'mobiliario', 'loucas'];
export const familiaLabel = (f: DisplayFamily): string => FAMILY_LABELS[f];
export const displayFamily = (f: ItemFamily): DisplayFamily => (f === 'soSeJaPossui' ? 'mobiliario' : f);
export const isItemFamily = (v: unknown): v is ItemFamily => v === 'eletro' || v === 'mobiliario' || v === 'loucas' || v === 'soSeJaPossui';
/** a família de um item personalizado, com a opção "Não vai" (`config.familia` — Parte 4) */
export type ItemFamilyOrNone = ItemFamily | 'nao';
/** as opções da linha "Vai para Eletros e mobiliário como" do "Outro item", na ordem da tela */
export const CUSTOM_ITEM_FAMILY_OPTIONS: { value: ItemFamilyOrNone; label: string }[] = [
  { value: 'nao', label: 'Não' },
  { value: 'eletro', label: 'Eletro' },
  { value: 'mobiliario', label: 'Mobiliário' },
  { value: 'loucas', label: 'Louças e metais' },
  { value: 'soSeJaPossui', label: 'Só se já possui' },
];

/** nome normalizado para comparar ("Geladeira" = "geladeira " = "GELADEIRA") — sem acento, minúsculas, só letras e números */
export const normalizeItemName = (s: unknown): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const SECTORS = ['servico', 'social', 'privativo'] as const;
type Sector = (typeof SECTORS)[number];

const isOn = (v: any) => v === true || (!!v && typeof v === 'object' && (v.ativo === true || v.ativa === true));
const txt = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());
const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseInt(String(v ?? ''), 10);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};
const optionLabel = (options: readonly CatalogOption[] | undefined, value: unknown) => {
  const text = txt(value);
  if (!text) return '';
  const hit = options?.find((o) => (typeof o === 'string' ? o : o.value) === text);
  if (hit) return typeof hit === 'string' ? hit : hit.label;
  return valueLabel(text);
};
const fieldLabel = (f: CatalogField) => f.label ?? labelFor(f.key);
const join = (...parts: Array<string | undefined>) => parts.filter((p) => !!p && p.trim()).join(' · ');

/** a mesma regra de `briefingCardVisible` (BriefingSectionContent): nulo = tudo visível; só `false` esconde */
const cardVisible = (visibility: unknown, sector: string, card: string): boolean =>
  (visibility as Record<string, Record<string, boolean> | undefined> | null | undefined)?.[sector]?.[card] !== false;

export interface Scope {
  comodoKey: string;
  comodo: string;
}

/* ------------------------------------------------------------------ */
/* Sub-áreas: o cômodo de um item é decidido pela CHAVE (ajustes 3 e 4) */
/* ------------------------------------------------------------------ */

interface SubArea {
  /** chave do grupo/campo logo depois do cômodo (ex.: `closet` em `privativo.suitePrincipal.closet.arCondicionado`) */
  key: string;
  /** nome do grupo: `parent · label` (closet, banheiro) ou só `label` (`standalone`: banheiro e suíte de serviço) */
  label: string;
  standalone?: boolean;
}
const SUITE_SUBAREAS: SubArea[] = [
  { key: 'closet', label: labelFor('closet') },
  { key: 'banheiro', label: labelFor('banheiro') },
];
/** Item 302 (fechamento, resposta do Pedro): o Banheiro de apoio da Área gourmet é um grupo próprio, com o kit e as louças dele */
const GOURMET_SUBAREAS: SubArea[] = [{ key: 'banheiroApoio', label: labelFor('banheiroApoio') }];
const DEPENDENCIA_SUBAREAS: SubArea[] = [
  { key: 'banheiroServico', label: labelFor('banheiroServico'), standalone: true },
  { key: 'suiteServico', label: labelFor('suiteServico'), standalone: true },
];
const subAreasOf = (comodoKey: string): SubArea[] => {
  if (comodoKey === 'privativo.suitePrincipal' || comodoKey.startsWith('privativo.dormitoriosAdicionais#')) return SUITE_SUBAREAS;
  if (comodoKey === 'servico.dependenciaServico') return DEPENDENCIA_SUBAREAS;
  if (comodoKey === 'social.gourmet') return GOURMET_SUBAREAS;
  return [];
};
/** o nome do grupo de uma sub-área ("Suíte principal · Closet"; "Banheiro de serviço") */
const subAreaName = (parent: Scope, sub: SubArea) => (sub.standalone ? sub.label : `${parent.comodo} · ${sub.label}`);

/**
 * O cômodo (grupo do card) de uma chave, a partir do cômodo do card em que ela está: se o primeiro passo depois do
 * cômodo é uma sub-área daquele card, o grupo é a sub-área. `privativo.suitePrincipal.closet.arCondicionado` →
 * "Suíte principal · Closet"; `privativo.suitePrincipal.arCondicionado` → "Suíte principal";
 * `servico.dependenciaServico.suiteServico.kit#x` → "Suíte de serviço".
 */
export const scopeForChave = (cardScope: Scope, chave: string): Scope => {
  const prefix = `${cardScope.comodoKey}.`;
  if (!chave.startsWith(prefix)) return cardScope;
  const first = chave.slice(prefix.length).split('.')[0].split('#')[0];
  const sub = subAreasOf(cardScope.comodoKey).find((s) => s.key === first);
  if (!sub) return cardScope;
  return { comodoKey: `${cardScope.comodoKey}.${sub.key}`, comodo: subAreaName(cardScope, sub) };
};
/** as chaves de cômodo das sub-áreas de um cômodo, na ordem do card (para `comodoOrder`) */
const subAreaKeys = (comodoKey: string): string[] => subAreasOf(comodoKey).map((s) => `${comodoKey}.${s.key}`);

interface Ctx {
  jaPossui: Record<string, boolean>;
  items: BriefingItemRef[];
  ordem: number;
}

const addItem = (ctx: Ctx, cardScope: Scope, chave: string, nome: string, familia: ItemFamily, qtd: number, detalhe: string | undefined, origem: ItemOrigin): BriefingItemRef | null => {
  const jaPossui = !!ctx.jaPossui[chave];
  if (familia === 'soSeJaPossui' && !jaPossui) return null;
  const scope = scopeForChave(cardScope, chave); // a sub-área (closet, banheiro…) é o cômodo do item
  const ref: BriefingItemRef = {
    chave,
    nome,
    familia: displayFamily(familia),
    comodoKey: scope.comodoKey,
    comodo: scope.comodo,
    ordem: ctx.ordem++,
    qtd: qtd > 0 ? qtd : 1,
    detalhe: detalhe && detalhe.trim() ? detalhe.trim() : undefined,
    jaPossui,
    origem,
  };
  ctx.items.push(ref);
  return ref;
};

/** resumo dos campos simples de um grupo (cama: "Queen · box"; hidromassagem: "4 lugares · modelo") */
const summarizeDetail = (fields: CatalogField[], obj: any): string => {
  const parts: string[] = [];
  fields.forEach((f) => {
    const v = obj?.[f.key];
    switch (f.kind) {
      case 'choice':
        if (f.multiple) {
          if (Array.isArray(v) && v.length) parts.push(v.map((x) => optionLabel(f.options, x)).join(' · '));
        } else if (txt(v)) parts.push(f.outroKey && txt(v) === 'Outro' ? txt(obj?.[f.outroKey]) : optionLabel(f.options, v));
        return;
      case 'measure':
        if (txt(v)) parts.push(f.unit ? `${txt(v)} ${f.unit}` : txt(v));
        return;
      case 'input':
        if (txt(v)) parts.push(txt(v));
        return;
      case 'bool':
        if (isOn(v)) parts.push(fieldLabel(f));
        return;
      default:
        return;
    }
  });
  return parts.join(' · ');
};

const addSeats = (ctx: Ctx, scope: Scope, field: CatalogField, v: any, path: string) => {
  const seats = field.seats;
  if (!seats || !v || typeof v !== 'object') return;
  if (seats.when && !isOn(v[seats.when])) return;
  const lugares = num(v.lugares);
  if (!lugares) return;
  addItem(ctx, scope, `${path}#assentos`, labelFor(seats.name), 'mobiliario', lugares, fieldLabel(field), 'assentos');
};

const walkCustomItems = (ctx: Ctx, scope: Scope, list: unknown, base: string) => {
  if (!Array.isArray(list)) return;
  list.forEach((item: any) => {
    if (!item || item.ativo === false || !item.id) return;
    const familia = item.config?.familia;
    if (!isItemFamily(familia)) return; // sem família = "Não vai" (inclusive os itens personalizados de antes do Item 302)
    const qtd = item.config?.temQuantidade ? num(item.quantidade) || 1 : 1;
    addItem(ctx, scope, `${base}.customItems#${item.id}`, txt(item.nome) || 'Item', familia, qtd, join(txt(item.opcaoSelecionada), txt(item.textoDetalhe)), 'personalizado');
  });
};

/** Torre quente (resposta 9): detalhe do forno/micro-ondas da cocção; marcado só na torre → um item com o detalhe. */
const walkTorreQuente = (ctx: Ctx, scope: Scope, torre: any, base: string, sectionItems: Map<string, BriefingItemRef>) => {
  if (!isOn(torre)) return;
  const outros = txt(torre.outros);
  (['forno', 'microondas'] as const).forEach((key) => {
    if (!isOn(torre[key])) return;
    const det = join('na torre quente', outros);
    const existing = sectionItems.get(key);
    if (existing) existing.detalhe = join(existing.detalhe, det);
    else addItem(ctx, scope, `${base}.torreQuente.${key}`, labelFor(key), 'eletro', 1, det, 'campo');
  });
};

const walkFields = (ctx: Ctx, scope: Scope, fields: CatalogField[], obj: any, base: string, sectionItems: Map<string, BriefingItemRef>) => {
  if (!obj || typeof obj !== 'object') return;
  fields.forEach((f) => {
    const v = obj[f.key];
    const path = `${base}.${f.key}`;
    const label = fieldLabel(f);
    switch (f.kind) {
      case 'row':
        walkFields(ctx, scope, f.fields, obj, base, sectionItems);
        return;
      case 'bool': {
        if (!isOn(v) || !f.item) return;
        if (f.cubaExterna) {
          // o Lavatório externo vira a cuba dele (ou nada, quando é a mesma Cuba do banheiro)
          const c = cubaLavatorio(obj);
          if (c.itemLavatorio) {
            const ref = addItem(ctx, scope, path, CUBA_LAVATORIO_ITEM, f.item, 1, undefined, 'campo');
            if (ref) sectionItems.set(f.key, ref);
          }
          const cubaRef = sectionItems.get('cuba');
          if (c.detalheCuba && cubaRef) cubaRef.detalhe = join(cubaRef.detalhe, c.detalheCuba);
          return;
        }
        const sib = f.siblingSelect ? optionLabel(f.siblingSelect.options, obj[f.siblingSelect.key]) : '';
        const ref = addItem(ctx, scope, path, label, f.item, 1, sib, 'campo');
        if (ref) sectionItems.set(f.key, ref);
        return;
      }
      case 'qty': {
        if (!v?.ativo) return;
        if (f.item) {
          const sel = f.select ? optionLabel(f.select.options, v[f.select.field]) : '';
          const children = f.children ? summarizeDetail(f.children, v) : '';
          let qtd = 1;
          let detalhe = join(sel, children);
          if (f.qtyField === 'lugares') {
            // mesa, balcão, hidromassagem: a quantidade é de lugares — o item é um, com os lugares como detalhe
            const lugares = num(v.lugares);
            detalhe = join(lugares ? `${lugares} lugares` : '', sel, children);
          } else {
            qtd = num(v[f.qtyField || 'quantidade']) || 1;
          }
          const ref = addItem(ctx, scope, path, label, f.item, qtd, detalhe, 'campo');
          if (ref) sectionItems.set(f.key, ref);
        }
        addSeats(ctx, scope, f, v, path);
        return;
      }
      case 'select': {
        if (!v?.ativo || !f.item) return;
        const raw = v[f.field || 'tipo'] ?? v.tipo ?? v.polegadas ?? v.tamanho ?? v.formato;
        const det = join(optionLabel(f.options, raw), f.select2 ? optionLabel(f.select2.options, v[f.select2.field]) : '');
        const ref = addItem(ctx, scope, path, label, f.item, 1, det, 'campo');
        if (ref) sectionItems.set(f.key, ref);
        return;
      }
      case 'text': {
        if (!v?.ativo || !f.item) return;
        const raw = v[f.field || 'texto'] ?? v.texto ?? v.observacao ?? v.funcao ?? v.especificacao ?? v.modelo;
        const ref = addItem(ctx, scope, path, label, f.item, 1, txt(raw), 'campo');
        if (ref) sectionItems.set(f.key, ref);
        return;
      }
      case 'group': {
        if (f.key === 'torreQuente') {
          walkTorreQuente(ctx, scope, v, base, sectionItems);
          return;
        }
        if (!isOn(v)) return;
        if (f.item) {
          const ref = addItem(ctx, scope, path, label, f.item, 1, summarizeDetail(f.fields, v), 'campo');
          if (ref) sectionItems.set(f.key, ref);
        }
        addSeats(ctx, scope, f, v, path);
        walkFields(ctx, scope, f.fields, v, path, new Map());
        if (f.customItems) walkCustomItems(ctx, scope, v.customItems, path);
        return;
      }
      case 'ilha': {
        if (!v?.ativo) return;
        addSeats(ctx, scope, f, v, path); // a ilha/península em si é marcenaria: não vai
        return;
      }
      case 'sofas': {
        // o chip "Sofás" desmarcado (withToggle) = nenhum sofá vai, mesmo com a lista gravada
        if (f.withToggle && !v?.ativo) return;
        const itens: any[] = Array.isArray(v?.itens) ? v.itens : [];
        itens.forEach((s) => {
          if (!s?.id) return;
          addItem(ctx, scope, `${path}.itens#${s.id}`, labelFor('sofa'), f.item ?? 'mobiliario', 1, txt(s.tamanho), 'lista');
        });
        return;
      }
      case 'camas': {
        if (!v?.ativo) return;
        const itens: any[] = Array.isArray(v?.itens) ? v.itens : [];
        itens.forEach((c) => {
          if (!c?.id) return;
          addItem(ctx, scope, `${path}.itens#${c.id}`, labelFor('cama'), f.item ?? 'mobiliario', 1, join(txt(c.tipo), txt(c.detalhes)), 'lista');
        });
        return;
      }
      default:
        return; // measure, choice, input, aguaQuente, customItems (os personalizados entram pelas flags da seção/grupo)
    }
  });
};

const walkCard = (ctx: Ctx, scope: Scope, card: CatalogCard, cardData: any, basePath: string) => {
  card.sections.forEach((section: CatalogSection) => {
    if (section.when && txt(cardData?.[section.when.key]) !== section.when.equals) return;
    const obj = section.key ? cardData?.[section.key] : cardData;
    if (!obj || typeof obj !== 'object') return;
    const base = section.key ? `${basePath}.${section.key}` : basePath;
    const sectionItems = new Map<string, BriefingItemRef>();
    walkFields(ctx, scope, [...(section.intro || []), ...section.fields], obj, base, sectionItems);
    if (section.customItems) walkCustomItems(ctx, scope, obj.customItems, base);
  });
  if (card.customItems) walkCustomItems(ctx, scope, cardData?.customItems, basePath);
};

/** o dado de um setor como a leitura o vê: sem os campos do olho e com os dados antigos convertidos */
const sectorData = (data: any, sector: Sector): any => {
  const raw = data?.[sector];
  if (!raw) return null;
  return normalizeLegacySectionData(sector, stripHiddenSectionData(sector, raw, data?.hiddenItems));
};

const dormName = (d: any, index: number) => txt(d?.nomeDormitorio) || `Dormitório ${index + 1}`;

/* ------------------------------------------------------------------ */
/* Kit banheiro                                                         */
/* ------------------------------------------------------------------ */

interface BathroomRef {
  /** prefixo das chaves do kit (`<base>.kit#<id>`) */
  chaveBase: string;
  scope: Scope;
  /** campos daquele banheiro (para não repetir o que o briefing já detalha) */
  fields: CatalogField[];
  obj: any;
}

/**
 * Quanto o banheiro tem, para o "Aparece quando" do kit — pelos campos do banheiro no briefing (o Banheiro privativo, o da
 * suíte e o dos dormitórios gravam `vaso`; o Banheiro social e o de apoio, `vasoSanitario`; o Banheiro e a Suíte de
 * serviço entram com Cuba, Vaso e Chuveiro — `BASICO_OBJ`). 0 = o banheiro não tem: o item não entra.
 * Decisão do Pedro (02/11/2026): o item do kit acompanha a QUANTIDADE do campo — Cuba 2 = 2 torneiras. O campo com
 * quantidade (`{ ativo, quantidade }`: cuba, vaso e chuveiro do Banheiro privativo, da suíte e dos dormitórios) conta a
 * quantidade; o chip simples conta 1. Banheira: a de imersão e a hidromassagem contam 1 cada (a quantidade da
 * hidromassagem é de lugares, não de peças). "Sempre" = 1 por banheiro.
 */
const CONDICAO_CAMPOS: Record<Exclude<KitCondicao, 'sempre'>, { keys: string[]; porQuantidade: boolean }> = {
  cuba: { keys: ['cuba'], porQuantidade: true },
  vaso: { keys: ['vaso', 'vasoSanitario'], porQuantidade: true },
  chuveiro: { keys: ['chuveiro'], porQuantidade: true },
  bide: { keys: ['bide'], porQuantidade: true },
  banheira: { keys: ['banheiraImersao', 'hidromassagem'], porQuantidade: false },
};
/** quantas peças um campo marcado vale: a quantidade gravada (`{ ativo, quantidade }`) ou 1 */
const fieldCount = (v: any, porQuantidade: boolean): number => {
  if (!isOn(v)) return 0;
  if (porQuantidade && v && typeof v === 'object') return num(v.quantidade) || 1;
  return 1;
};
const bathroomCount = (obj: any, quando: KitCondicao): number => {
  if (quando === 'sempre') return 1;
  const { keys, porQuantidade } = CONDICAO_CAMPOS[quando];
  const n = keys.reduce((sum, key) => sum + fieldCount(obj?.[key], porQuantidade), 0);
  // a cuba do lavatório externo: "são duas" soma uma; marcado sem a Cuba, é a única (utils/lavatorioExterno.ts)
  if (quando === 'cuba' && cubaLavatorio(obj).itemLavatorio) return n + 1;
  return n;
};

const flatFields = (fields: CatalogField[]): CatalogField[] => fields.flatMap((f) => (f.kind === 'row' ? flatFields(f.fields) : [f]));

/** nomes (normalizados) dos campos marcados num objeto — o kit não repete esses */
const markedNames = (fields: CatalogField[], obj: any): Set<string> => {
  const out = new Set<string>();
  if (!obj) return out;
  flatFields(fields).forEach((f) => {
    const v = obj[f.key];
    if ((f.kind === 'bool' || f.kind === 'qty' || f.kind === 'select' || f.kind === 'text' || f.kind === 'group') && isOn(v)) out.add(normalizeItemName(fieldLabel(f)));
  });
  return out;
};

/** Os banheiros do briefing que recebem o kit (sete lugares — plano, seção 1, nota 2; a aba de apoio pela resposta 4). */
const listBathrooms = (data: any, visibility: unknown): BathroomRef[] => {
  const out: BathroomRef[] = [];
  const servico = sectorData(data, 'servico');
  const social = sectorData(data, 'social');
  const privativo = sectorData(data, 'privativo');

  // Banheiro de serviço e Suíte de serviço: o briefing marca o banheiro sem perguntar as louças — cada um é um grupo
  // próprio (ajuste 3), recebe o kit em 1 un. e as louças básicas (`walkBasicBathrooms`), que o kit não repete
  const dep = servico?.dependenciaServico;
  if (dep && cardVisible(visibility, 'servico', 'dependenciaServico') && isOn(dep)) {
    const card = { comodoKey: 'servico.dependenciaServico', comodo: CATALOG['servico.dependenciaServico'].title };
    DEPENDENCIA_SUBAREAS.forEach((sub) => {
      if (!isOn(dep[sub.key])) return;
      const chaveBase = `${card.comodoKey}.${sub.key}`;
      out.push({ chaveBase, scope: scopeForChave(card, `${chaveBase}.kit`), fields: BASICO_FIELDS, obj: BASICO_OBJ });
    });
  }

  const bs = social?.banheiroSocial;
  if (bs && cardVisible(visibility, 'social', 'banheiroSocial') && isOn(bs)) {
    const card = CATALOG['social.banheiroSocial'];
    out.push({ chaveBase: 'social.banheiroSocial', scope: { comodoKey: card.path, comodo: card.title }, fields: card.sections.flatMap((s) => s.fields), obj: bs });
  }

  const gourmet = social?.gourmet;
  if (gourmet && cardVisible(visibility, 'social', 'gourmet') && isOn(gourmet)) {
    const card = CATALOG['social.gourmet'];
    const apoio = card.sections.find((s) => s.key === 'banheiroApoio');
    // a aba não tem a caixa "ativo": o banheiro de apoio existe quando a aba tem algo marcado (resposta 4 do Pedro)
    if (apoio && catalogSectionHasValue(apoio, gourmet)) {
      const chaveBase = 'social.gourmet.banheiroApoio';
      out.push({ chaveBase, scope: scopeForChave({ comodoKey: card.path, comodo: card.title }, `${chaveBase}.kit`), fields: apoio.fields, obj: gourmet.banheiroApoio });
    }
  }

  const bp = privativo?.banheiro;
  if (bp && cardVisible(visibility, 'privativo', 'banheiro') && isOn(bp)) {
    const card = CATALOG['privativo.banheiro'];
    out.push({ chaveBase: 'privativo.banheiro', scope: { comodoKey: card.path, comodo: card.title }, fields: BANHEIRO_FIELDS, obj: bp });
  }

  const suite = privativo?.suitePrincipal;
  if (suite && cardVisible(visibility, 'privativo', 'suitePrincipal') && isOn(suite) && isOn(suite.banheiro)) {
    const card = CATALOG['privativo.suitePrincipal'];
    const chaveBase = 'privativo.suitePrincipal.banheiro';
    out.push({ chaveBase, scope: scopeForChave({ comodoKey: card.path, comodo: card.title }, `${chaveBase}.kit`), fields: BANHEIRO_FIELDS, obj: suite.banheiro });
  }

  if (cardVisible(visibility, 'privativo', 'dormitoriosAdicionais')) {
    const dorms: any[] = Array.isArray(privativo?.dormitoriosAdicionais) ? privativo.dormitoriosAdicionais : [];
    dorms.forEach((d, i) => {
      if (!d?.id || !isOn(d.banheiro)) return;
      const comodoKey = `privativo.dormitoriosAdicionais#${d.id}`;
      const chaveBase = `${comodoKey}.banheiro`;
      out.push({ chaveBase, scope: scopeForChave({ comodoKey, comodo: dormName(d, i) }, `${chaveBase}.kit`), fields: BANHEIRO_FIELDS, obj: d.banheiro });
    });
  }
  return out;
};

/**
 * Louças básicas de um banheiro que o briefing marca sem perguntar as louças (ajuste 3): Cuba, Vaso sanitário e
 * Chuveiro, sozinhos, em cada Banheiro de serviço e Suíte de serviço. Chave `<banheiro>.basico#<campo>`; para o kit
 * não repeti-los, o banheiro entra em `listBathrooms` com esses três como "marcados" (`BASICO_OBJ`).
 */
const BASICO_KEYS = ['cuba', 'vaso', 'chuveiro'] as const;
const BASICO_FIELDS: CatalogField[] = BANHEIRO_FIELDS.filter((f) => (BASICO_KEYS as readonly string[]).includes(f.key));
const BASICO_OBJ: Record<string, { ativo: true }> = { cuba: { ativo: true }, vaso: { ativo: true }, chuveiro: { ativo: true } };
/** os banheiros que recebem as louças básicas: hoje só os da Dependência de serviço */
const isBasicBathroom = (chaveBase: string) => chaveBase.startsWith('servico.dependenciaServico.');

const walkBasicBathrooms = (ctx: Ctx, bathrooms: BathroomRef[]) => {
  bathrooms.forEach((b) => {
    if (!isBasicBathroom(b.chaveBase)) return;
    BASICO_FIELDS.forEach((f) => addItem(ctx, b.scope, `${b.chaveBase}.basico#${f.key}`, fieldLabel(f), 'loucas', 1, undefined, 'basico'));
  });
};

const walkKit = (ctx: Ctx, bathrooms: BathroomRef[], kit: KitItem[] | null) => {
  if (!kit || kit.length === 0) return;
  bathrooms.forEach((b) => {
    const marked = markedNames(b.fields, b.obj);
    kit.forEach((k) => {
      if (!k?.id || !txt(k.nome)) return;
      const count = bathroomCount(b.obj, kitItemQuando(k)); // "Aparece quando": quantas peças o banheiro tem daquilo
      if (!count) return;
      if (marked.has(normalizeItemName(k.nome))) return; // o briefing já detalha (ex.: o escritório pôs "Cuba" no kit)
      addItem(ctx, b.scope, `${b.chaveBase}.kit#${k.id}`, txt(k.nome), 'loucas', kitItemQty(k) * count, undefined, 'kit');
    });
  });
};

/* ------------------------------------------------------------------ */
/* A lista                                                              */
/* ------------------------------------------------------------------ */

/**
 * Tudo o que o briefing manda para o card "Eletros e mobiliário", na ordem do briefing. `visibility` é o snapshot do
 * briefing (`briefings.visibility`; nulo = tudo visível). O kit é o do próprio briefing (`data.kitBanheiro`); para
 * conferir outro kit (ex.: a prévia do "Trazer itens do briefing"), passe-o em `kitOverride`.
 */
export const listBriefingItems = (data: any, visibility: unknown, kitOverride?: KitItem[] | null): BriefingItemRef[] => {
  const ctx: Ctx = { jaPossui: data?.jaPossui && typeof data.jaPossui === 'object' ? data.jaPossui : {}, items: [], ordem: 0 };
  if (!data) return ctx.items;

  SECTORS.forEach((sector) => {
    const sd = sectorData(data, sector);
    if (!sd) return;
    Object.values(CATALOG).forEach((card) => {
      if (!card.path.startsWith(`${sector}.`)) return; // o card do dormitório (path vazio) entra abaixo
      const cardKey = card.path.slice(sector.length + 1);
      if (!cardVisible(visibility, sector, cardKey)) return;
      const cardData = sd[cardKey];
      if (!cardData || typeof cardData !== 'object') return;
      if (card.toggle !== false && !isOn(cardData)) return; // ambiente desligado
      walkCard(ctx, { comodoKey: card.path, comodo: card.title }, card, cardData, card.path);
    });
    if (sector === 'privativo' && cardVisible(visibility, 'privativo', 'dormitoriosAdicionais')) {
      const dorms: any[] = Array.isArray(sd.dormitoriosAdicionais) ? sd.dormitoriosAdicionais : [];
      dorms.forEach((d, i) => {
        if (!d?.id) return;
        const comodoKey = `privativo.dormitoriosAdicionais#${d.id}`;
        walkCard(ctx, { comodoKey, comodo: dormName(d, i) }, CATALOG['privativo.dormitorio'], d, comodoKey);
      });
    }
    if (cardVisible(visibility, sector, 'ambientesCustomizados')) {
      const list: any[] = Array.isArray(sd.ambientesCustomizados) ? sd.ambientesCustomizados : [];
      list.forEach((a) => {
        if (!a?.id || a.ativo === false) return;
        const comodoKey = `${sector}.ambientesCustomizados#${a.id}`;
        walkCustomItems(ctx, { comodoKey, comodo: txt(a.nome) || 'Ambiente' }, a.customItems, comodoKey);
      });
    }
  });

  const bathrooms = listBathrooms(data, visibility);
  walkBasicBathrooms(ctx, bathrooms);
  walkKit(ctx, bathrooms, kitOverride === undefined ? kitFromBriefing(data) : kitOverride);
  return ctx.items;
};

/* ------------------------------------------------------------------ */
/* Pela chave — para o card (itens que ficaram "fora do briefing")      */
/* ------------------------------------------------------------------ */

export interface ChaveInfo {
  comodoKey: string;
  comodo: string;
  /** nulo quando o catálogo não conhece a chave (campo que saiu do catálogo) */
  familia: DisplayFamily | null;
  origem: ItemOrigin;
  /** o cômodo (dormitório ou ambiente personalizado) foi apagado do briefing */
  comodoRemovido: boolean;
}

const findCatalogField = (card: CatalogCard, keys: string[]): CatalogField | null => {
  const search = (fields: CatalogField[], rest: string[]): CatalogField | null => {
    for (const f of fields) {
      if (f.kind === 'row') {
        const hit = search(f.fields, rest);
        if (hit) return hit;
        continue;
      }
      if (f.key !== rest[0]) continue;
      if (rest.length === 1) return f;
      if (f.kind === 'group') return search(f.fields, rest.slice(1));
      if (f.kind === 'qty' && f.children) return search(f.children, rest.slice(1));
      return f; // sub-chave de um campo simples (ex.: `tv.tamanho`): o campo é a TV
    }
    return null;
  };
  for (const s of card.sections) {
    const fields = [...(s.intro || []), ...s.fields];
    if (s.key) {
      if (keys[0] === s.key) {
        const hit = search(fields, keys.slice(1));
        if (hit) return hit;
      }
    } else {
      const hit = search(fields, keys);
      if (hit) return hit;
    }
  }
  return null;
};

const customFamily = (data: any, chave: string): DisplayFamily | null => {
  // `<base>.customItems#<id>` — procura o item personalizado pelo id em qualquer lista do briefing (o id é único)
  const id = chave.split('customItems#')[1];
  if (!id) return null;
  let found: DisplayFamily | null = null;
  const visit = (node: any) => {
    if (found || !node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (Array.isArray(node.customItems)) {
      const hit = node.customItems.find((i: any) => i?.id === id);
      if (hit) {
        found = isItemFamily(hit.config?.familia) ? displayFamily(hit.config.familia) : null;
        return;
      }
    }
    Object.values(node).forEach(visit);
  };
  visit(data);
  return found;
};

/** O que uma chave diz, mesmo quando o item já não está na lista (desmarcado, dormitório apagado…). */
export const describeChave = (chave: string, data: any): ChaveInfo => {
  const tokens = chave.split('.');
  const sector = tokens[0];
  const second = tokens[1] || '';
  let comodoKey = `${sector}.${second}`;
  let comodo = second;
  let comodoRemovido = false;
  let card: CatalogCard | undefined;
  let rel: string[] = tokens.slice(2);

  if (second.startsWith('dormitoriosAdicionais#')) {
    const id = second.slice('dormitoriosAdicionais#'.length);
    const dorms: any[] = Array.isArray(data?.privativo?.dormitoriosAdicionais) ? data.privativo.dormitoriosAdicionais : [];
    const idx = dorms.findIndex((d) => d?.id === id);
    comodo = idx >= 0 ? dormName(dorms[idx], idx) : 'Dormitório (removido)';
    comodoRemovido = idx < 0;
    card = CATALOG['privativo.dormitorio'];
  } else if (second.startsWith('ambientesCustomizados#')) {
    const id = second.slice('ambientesCustomizados#'.length);
    const list: any[] = Array.isArray(data?.[sector]?.ambientesCustomizados) ? data[sector].ambientesCustomizados : [];
    const amb = list.find((a) => a?.id === id);
    comodo = amb ? txt(amb.nome) || 'Ambiente' : 'Ambiente (removido)';
    comodoRemovido = !amb;
  } else {
    card = CATALOG[comodoKey];
    comodo = card?.title || second;
    if (!card) rel = tokens.slice(2);
  }

  // ajustes 3 e 4: a sub-área (closet, banheiro, banheiro/suíte de serviço) é o cômodo do item
  const scope = scopeForChave({ comodoKey, comodo }, chave);
  comodoKey = scope.comodoKey;
  comodo = scope.comodo;

  const last = tokens[tokens.length - 1] || '';
  let origem: ItemOrigin = 'campo';
  let familia: DisplayFamily | null = null;
  if (last.endsWith('#assentos')) {
    origem = 'assentos';
    familia = 'mobiliario';
  } else if (last.startsWith('kit#')) {
    origem = 'kit';
    familia = 'loucas';
  } else if (last.startsWith('basico#')) {
    origem = 'basico';
    familia = 'loucas';
  } else if (chave.includes('customItems#')) {
    origem = 'personalizado';
    familia = customFamily(data, chave);
  } else if (last.startsWith('itens#')) {
    origem = 'lista';
    familia = 'mobiliario';
  } else if (chave.includes('.torreQuente.')) {
    familia = 'eletro';
  } else if (card) {
    const f = findCatalogField(card, rel);
    familia = f?.item ? displayFamily(f.item) : null;
  }
  return { comodoKey, comodo, familia, origem, comodoRemovido };
};

/**
 * A ordem dos cômodos no card: Serviço → Social → Privativo, cards na ordem do catálogo (cada um seguido das suas
 * sub-áreas — ajustes 3 e 4), dormitórios (com closet e banheiro logo depois de cada um), ambientes personalizados.
 */
export const comodoOrder = (data: any): string[] => {
  const out: string[] = [];
  SECTORS.forEach((sector) => {
    Object.values(CATALOG).forEach((card) => {
      if (card.path.startsWith(`${sector}.`)) out.push(card.path, ...subAreaKeys(card.path));
    });
    if (sector === 'privativo') {
      const dorms: any[] = Array.isArray(data?.privativo?.dormitoriosAdicionais) ? data.privativo.dormitoriosAdicionais : [];
      dorms.forEach((d) => {
        if (!d?.id) return;
        const key = `privativo.dormitoriosAdicionais#${d.id}`;
        out.push(key, ...subAreaKeys(key));
      });
    }
    const list: any[] = Array.isArray(data?.[sector]?.ambientesCustomizados) ? data[sector].ambientesCustomizados : [];
    list.forEach((a) => a?.id && out.push(`${sector}.ambientesCustomizados#${a.id}`));
  });
  return out;
};

/* ------------------------------------------------------------------ */
/* "Já possui" — o mapa na raiz do briefing (`data.jaPossui`), dono: o formulário (Parte 3) */
/* ------------------------------------------------------------------ */

export const JA_POSSUI_KEY = 'jaPossui';
export const EMPTY_JA_POSSUI: Record<string, boolean> = Object.freeze({}) as Record<string, boolean>;

/** O mapa com a chave ligada/desligada (a chave desligada sai do mapa, para o JSON ficar enxuto). Não altera `map`. */
export const toggleJaPossuiMap = (map: unknown, chave: string): Record<string, boolean> => {
  const cur: Record<string, boolean> = map && typeof map === 'object' ? { ...(map as Record<string, boolean>) } : {};
  if (cur[chave]) delete cur[chave];
  else cur[chave] = true;
  return cur;
};
