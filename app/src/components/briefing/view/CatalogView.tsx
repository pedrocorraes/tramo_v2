import React from 'react';
import type { CatalogCard, CatalogField, CatalogOption, CatalogSection } from '../../../utils/briefingCatalog.ts';
import { valueLabel } from '../../../utils/briefingCatalog.ts';
import { labelFor as t } from '../../../utils/briefingLabels.ts';
import { formatMeasure, getFuncoes } from '../../../utils/briefingCompat.ts';
import { SectionTitle, FieldRow, TagList, CustomItemsList, ObservacoesSection, ItemLinkText, type TagItemLike } from './ViewHelpers';
import { JA_POSSUI_TEXT, linkStateFor, useBriefingRead, type BriefingReadCtx } from './BriefingReadContext.tsx';
import type { ItemLinkState } from '../../../utils/projectItemsView.ts';
import { cubaLavatorio } from '../../../utils/lavatorioExterno.ts';

/*
 * Renderização de LEITURA e IMPRESSÃO a partir do catálogo: percorre exatamente
 * os campos que o formulário grava (utils/briefingCatalog.ts). Campo vazio não
 * aparece; card sem nada preenchido não aparece.
 */

interface Row {
  label: string;
  value: string;
  /** Item 302 (Parte 9): a chave e o estado do item — rótulo e valor ganham o clique (quando a chave tem item no card) */
  chave?: string;
  link?: ItemLinkState;
  /** valor já montado com cliques por parte (sofás, camas) */
  node?: React.ReactNode;
}
interface Tags {
  title?: string;
  items: TagItemLike[];
}
interface Rendered {
  rows: Row[];
  tags: Tags[];
  blocks: React.ReactNode[];
  /** valores na ordem dos campos (para resumir um grupo numa linha "a · b · c") */
  parts: string[];
}

const txt = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());
/** booleano gravado como `true` ou como objeto `{ ativo: true }` (dados antigos). */
const isOn = (v: any) => v === true || (!!v && typeof v === 'object' && (v.ativo === true || v.ativa === true));
const fieldLabel = (f: CatalogField) => f.label ?? t(f.key);
const optionLabel = (options: CatalogOption[] | undefined, value: unknown) => {
  const text = txt(value);
  if (!text) return '';
  const hit = options?.find((o) => (typeof o === 'string' ? o : o.value) === text);
  if (hit) return typeof hit === 'string' ? hit : hit.label;
  return valueLabel(text);
};
const activeCustomItems = (items: any) => (Array.isArray(items) ? items.filter((i) => i && i.ativo !== false) : []);

/**
 * Resume os campos de um objeto (card, seção ou grupo). `base` é a chave do item deste objeto (Item 302, seção 2.3 do
 * plano) e `ctx` o contexto da leitura: o item que o cliente já possui ganha o texto "(já possui)" — na leitura e na
 * impressão — e a chave que tem item em "Eletros e mobiliário" ganha o clique (Parte 9; a impressão não tem o clique).
 */
function summarize(fields: CatalogField[], obj: any, base: string, ctx: BriefingReadCtx): Rendered {
  const rows: Row[] = [];
  const tagItems: TagItemLike[] = [];
  const tags: Tags[] = [];
  const blocks: React.ReactNode[] = [];
  const parts: string[] = [];
  const o = obj || {};
  const ja = ctx.jaPossui;
  const jp = (chave: string) => (ja[chave] ? ` ${JA_POSSUI_TEXT}` : '');
  /** texto com o clique do item, se a chave tiver item (ou estiver pendente) */
  const linked = (text: string, chave: string): React.ReactNode | undefined => {
    const link = linkStateFor(ctx, chave);
    return link ? <ItemLinkText text={text} link={link} chave={chave} /> : undefined;
  };
  const addLinkedRow = (label: string, value: string, chave: string) => {
    const link = linkStateFor(ctx, chave);
    rows.push(link ? { label, value, chave, link } : { label, value });
    parts.push(value);
  };
  const addLinkedTag = (text: string, chave: string) => {
    const node = linked(text, chave);
    tagItems.push(node ? { text, node } : text);
    parts.push(text);
  };
  const addRow = (label: string, value: string) => {
    rows.push({ label, value });
    parts.push(value);
  };

  fields.forEach((field) => {
    const v = o[field.key];
    const label = fieldLabel(field);
    const chave = `${base}.${field.key}`;
    switch (field.kind) {
      case 'bool': {
        if (!isOn(v)) return;
        if (field.cubaExterna) {
          // Item 302: a resposta da cuba do lavatório externo como texto ("cuba no lavatório externo" / "2 cubas: …")
          const leitura = cubaLavatorio(o).leitura;
          if (leitura) addLinkedRow(label, leitura + jp(chave), chave);
          else addLinkedTag(label + jp(chave), chave);
          return;
        }
        const sib = field.siblingSelect ? optionLabel(field.siblingSelect.options, o[field.siblingSelect.key]) : '';
        if (sib) addLinkedRow(label, sib + jp(chave), chave);
        else addLinkedTag(label + jp(chave), chave);
        return;
      }
      case 'qty': {
        if (!v?.ativo) return;
        const q = v[field.qtyField || 'quantidade'];
        const parts = [txt(q) ? `${q}${field.unit ? ` ${field.unit}` : ''}` : ''];
        if (field.select) parts.push(optionLabel(field.select.options, v[field.select.field]));
        if (field.children) parts.push(...summarize(field.children, v, chave, ctx).parts); // ex.: vaso → "1 · Cabine reservada"
        addLinkedRow(label, (parts.filter(Boolean).join(' · ') || 'Sim') + jp(chave), chave);
        return;
      }
      case 'row': {
        // linha de apresentação: os campos ficam no mesmo objeto
        const inner = summarize(field.fields, o, base, ctx);
        rows.push(...inner.rows);
        inner.tags.forEach((tg) => (tg.title ? tags.push(tg) : tagItems.push(...tg.items)));
        blocks.push(...inner.blocks);
        parts.push(...inner.parts);
        return;
      }
      case 'select': {
        if (!v?.ativo) return;
        const raw = v[field.field || 'tipo'] ?? v.tipo ?? v.polegadas ?? v.tamanho ?? v.formato;
        const parts = [optionLabel(field.options, raw)];
        if (field.select2) parts.push(optionLabel(field.select2.options, v[field.select2.field]));
        addLinkedRow(label, (parts.filter(Boolean).join(' · ') || 'Sim') + jp(chave), chave);
        return;
      }
      case 'text': {
        if (!v?.ativo) return;
        const raw = v[field.field || 'texto'] ?? v.texto ?? v.observacao ?? v.funcao ?? v.especificacao ?? v.modelo;
        addLinkedRow(label, (txt(raw) || 'Sim') + jp(chave), chave);
        return;
      }
      case 'measure': {
        if (!txt(v)) return;
        addRow(label, field.unit ? formatMeasure(v, field.unit) : txt(v));
        return;
      }
      case 'choice': {
        if (field.multiple) {
          if (Array.isArray(v) && v.length) addRow(label, v.map((x) => optionLabel(field.options, x)).join(' · '));
          return;
        }
        if (!txt(v)) return;
        const outro = field.outroKey && txt(v) === 'Outro' ? txt(o[field.outroKey]) : '';
        addRow(label, outro || optionLabel(field.options, v));
        return;
      }
      case 'input': {
        if (!txt(v)) return;
        addRow(label, txt(v));
        return;
      }
      case 'group': {
        if (!isOn(v)) return;
        const inner = summarize(field.fields, v, chave, ctx);
        const custom = field.customItems ? activeCustomItems(v.customItems) : [];
        const notes = field.notes ? txt(v.observacoes) : '';
        // Bloco próprio só quando o grupo tem itens personalizados ou observações junto de outros campos
        // (Closet, Banheiro). Grupo pequeno (Cama, Vaso, Torre quente, Varanda) vira uma linha "Rótulo: a · b".
        const isBlock = !!field.customItems || (!!field.notes && field.fields.length > 0);
        if (isBlock) {
          blocks.push(<SubBlock key={field.key} title={label} rendered={inner} customItems={custom} notes={notes} chaveBase={chave} />);
        } else {
          addLinkedRow(label, ([...inner.parts, notes].filter(Boolean).join(' · ') || 'Sim') + jp(chave), chave);
        }
        return;
      }
      case 'ilha': {
        if (!v?.ativo) return;
        const parts = [getFuncoes(v).join(' · ')];
        if (v.incluirMesaBalcao) {
          if (txt(v.lugares)) parts.push(formatMeasure(v.lugares, 'lugares'));
          if (txt(v.altura)) parts.push(formatMeasure(v.altura, 'cm'));
        }
        addRow(label, parts.filter(Boolean).join(' · ') || 'Sim');
        return;
      }
      case 'sofas': {
        const itens = Array.isArray(v?.itens) ? v.itens : [];
        if (!itens.length) return;
        // cada sofá com o próprio clique (um item do card por sofá)
        const texts = itens.map((s: any) => (txt(s.tamanho) || 'Sofá') + jp(`${chave}.itens#${s.id}`));
        const nodes = itens.map((s: any, i: number) => linked(texts[i], `${chave}.itens#${s.id}`));
        const value = texts.join(' · ') || `${itens.length}`;
        rows.push({ label: field.label ?? 'Sofás', value, node: nodes.some(Boolean) ? joinNodes(texts, nodes) : undefined });
        parts.push(value);
        return;
      }
      case 'camas': {
        const itens = Array.isArray(v?.itens) ? v.itens : [];
        if (itens.length) {
          const texts = itens.map((c: any) => [txt(c.tipo), txt(c.detalhes) ? `(${txt(c.detalhes)})` : ''].filter(Boolean).join(' ') + jp(`${chave}.itens#${c.id}`));
          const nodes = itens.map((c: any, i: number) => linked(texts[i], `${chave}.itens#${c.id}`));
          rows.push({ label: field.label ?? t('camas'), value: texts.join(' · '), node: nodes.some(Boolean) ? joinNodes(texts, nodes) : undefined });
          parts.push(texts.join(' · '));
        }
        // Dado antigo: `cama` no singular ({ ativo, tipo, outrasInformacoes })
        const antiga = o.cama;
        if (antiga?.ativo) addRow(t('cama'), [txt(antiga.tipo), txt(antiga.outrasInformacoes)].filter(Boolean).join(' · ') || 'Sim');
        return;
      }
      case 'customItems':
        return; // posição de edição; a leitura lista pelos flags `customItems`
      case 'aguaQuente': {
        const items = ['cuba', 'duchaHigienica'].filter((k) => isOn(v?.[k])).map((k) => t(k));
        if (items.length) {
          tags.push({ title: field.label ?? t('aguaQuente'), items });
          parts.push(...items);
        }
        return;
      }
      default:
        return;
    }
  });

  if (tagItems.length) tags.unshift({ items: tagItems });
  return { rows, tags, blocks, parts };
}

/** "a · b · c" com os nós clicáveis onde houver */
const joinNodes = (texts: string[], nodes: (React.ReactNode | undefined)[]): React.ReactNode => (
  <>
    {texts.map((t, i) => (
      <React.Fragment key={i}>
        {i > 0 && ' · '}
        {nodes[i] ?? t}
      </React.Fragment>
    ))}
  </>
);

const hasContent = (r: Rendered, custom: any[], notes: string) =>
  r.rows.length > 0 || r.tags.some((tg) => tg.items.length > 0) || r.blocks.length > 0 || custom.length > 0 || !!notes;

const Rows: React.FC<{ rows: Row[]; compact?: boolean; cols?: 2 | 3 }> = ({ rows, compact, cols = 2 }) => {
  if (!rows.length) return null;
  return (
    <div className={cols === 3 ? 'grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-1' : 'grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1'}>
      {rows.map((r, i) => (
        <FieldRow
          key={`${r.label}-${i}`}
          label={r.label}
          value={r.value}
          labelNode={r.link && r.chave ? <ItemLinkText text={r.label} link={r.link} chave={r.chave} /> : undefined}
          valueNode={r.node ?? (r.link && r.chave ? <ItemLinkText text={r.value} link={r.link} chave={r.chave} /> : undefined)}
          compact={compact}
        />
      ))}
    </div>
  );
};

const RenderedBody: React.FC<{ rendered: Rendered; tagsTitle?: string; compact?: boolean; cols?: 2 | 3 }> = ({ rendered, tagsTitle, compact, cols }) => (
  <>
    <Rows rows={rendered.rows} compact={compact} cols={cols} />
    {rendered.tags.map((tg, i) => (
      <TagList key={i} items={tg.items} title={tg.title ?? tagsTitle} />
    ))}
    {rendered.blocks}
  </>
);

/** Sub-bloco (grupo com itens/observações, ou seção de um card com abas). `chaveBase`: chave do objeto (Item 302). */
const SubBlock: React.FC<{ title: string; rendered: Rendered; customItems: any[]; notes: string; chaveBase?: string }> = ({ title, rendered, customItems, notes, chaveBase }) => (
  <div className="bg-white rounded border border-gray-200 p-2.5 h-fit print-subcard">
    <h4 className="text-xs font-bold text-gray-800 mb-2">{title}</h4>
    <div className="space-y-1">
      <RenderedBody rendered={rendered} compact />
      <CustomItemsList items={customItems} title="Itens personalizados" chaveBase={chaveBase} />
    </div>
    {notes && <p className="mt-2 text-xs text-gray-600 italic border-t border-gray-100 pt-2">{notes}</p>}
  </div>
);

export interface CatalogCardViewProps {
  card: CatalogCard;
  data: any;
  icon: React.ReactNode;
  title?: string;
  /** Linhas extras no topo (ex.: pavimento do dormitório). */
  extraRows?: Row[];
  /** Item 302: chave do item deste card quando não é `card.path` (dormitório: `privativo.dormitoriosAdicionais#<id>`). */
  chaveBase?: string;
}

/** Um card de leitura/impressão gerado do catálogo. Devolve null quando não há nada preenchido. */
export const CatalogCardView: React.FC<CatalogCardViewProps> = ({ card, data, icon, title, extraRows = [], chaveBase }) => {
  const readCtx = useBriefingRead();
  if (!data) return null;
  if (card.toggle !== false && !data.ativo) return null;
  const base = chaveBase ?? card.path;

  const sections = card.sections
    .filter((s) => !s.when || txt(data[s.when.key]) === s.when.equals)
    .map((s: CatalogSection) => {
      const obj = s.key ? data[s.key] : data;
      const sectionBase = s.key ? `${base}.${s.key}` : base;
      const rendered = summarize([...(s.intro || []), ...s.fields], obj, sectionBase, readCtx);
      const custom = s.customItems ? activeCustomItems(obj?.customItems) : [];
      const notesKey = s.notes === false ? '' : s.notes || '';
      const notes = notesKey ? txt(obj?.[notesKey]) : '';
      return { section: s, sectionBase, rendered, custom, notes, has: hasContent(rendered, custom, notes) };
    });

  const cardCustom = card.customItems ? activeCustomItems(data.customItems) : [];
  const cardNotes = card.notes ? txt(data[card.notes]) : '';
  // Item 271.15 (#55): a área do ambiente entra como primeira linha; ambiente ativo sem itens aparece mesmo assim (item 5)
  const areaValue = data.area !== undefined && data.area !== null && data.area !== '' ? `${data.area} m²` : '';
  const topRows: Row[] = [...(areaValue ? [{ label: 'Área', value: areaValue }] : []), ...extraRows.filter((r) => txt(r.value))];
  const anything = sections.some((s) => s.has) || cardCustom.length > 0 || !!cardNotes || topRows.length > 0;
  const activeButEmpty = card.toggle !== false && !!data.ativo && !anything;
  if (!anything && !activeButEmpty) return null;

  const lg = card.size === 'lg';
  const before = sections.filter((s) => s.section.beforeTabs && s.has);
  const main = sections.filter((s) => !s.section.beforeTabs && s.has);
  const asSubcards = card.tabs;

  return (
    <div
      className={`read-card ${lg ? 'read-card-lg col-span-full ' : ''}bg-white rounded-lg shadow-sm border border-gray-200 p-4 min-h-[160px] ${lg ? 'large-card' : 'avoid-page-break'}`}
    >
      <SectionTitle icon={icon} title={title ?? card.title} />
      <Rows rows={topRows} cols={lg ? 3 : 2} />
      {activeButEmpty && <p className="text-xs text-gray-400 italic">Sem itens informados.</p>}
      {before.map((s, i) => (
        <RenderedBody key={`b${i}`} rendered={s.rendered} cols={lg ? 3 : 2} />
      ))}
      {asSubcards ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 mt-3">
          {main.map((s, i) => {
            // Aba cujo único conteúdo é um grupo com bloco próprio (Closet, Banheiro da suíte): usa o bloco direto, sem título duplicado
            const onlyBlock = s.rendered.rows.length === 0 && s.rendered.tags.length === 0 && s.rendered.blocks.length === 1 && s.custom.length === 0 && !s.notes;
            if (onlyBlock) return <React.Fragment key={s.section.key || i}>{s.rendered.blocks[0]}</React.Fragment>;
            return <SubBlock key={s.section.key || i} title={s.section.label || s.section.key || ''} rendered={s.rendered} customItems={s.custom} notes={s.notes} chaveBase={s.sectionBase} />;
          })}
        </div>
      ) : (
        main.map((s, i) => (
          <div key={s.section.key || s.section.label || i} className={i > 0 ? 'mt-2' : ''}>
            <RenderedBody rendered={s.rendered} tagsTitle={s.section.label || 'Recursos'} cols={lg ? 3 : 2} />
            <CustomItemsList items={s.custom} chaveBase={s.sectionBase} />
            {s.notes && <ObservacoesSection observacoes={s.notes} />}
          </div>
        ))
      )}
      <CustomItemsList items={cardCustom} title={card.customItemsLabel || 'Itens personalizados'} chaveBase={base} />
      <ObservacoesSection observacoes={cardNotes} />
    </div>
  );
};

export default CatalogCardView;
