import React from 'react';
import { JA_POSSUI_TEXT, linkStateFor, useBriefingRead } from './BriefingReadContext.tsx';
import type { ItemLinkState } from '../../../utils/projectItemsView.ts';
import { labelFor } from '../../../utils/briefingLabels.ts';

export const renderFieldValue = (value: any): string => {
  if (value === null || value === undefined || value === '') {
    return 'Não informado';
  }
  if (typeof value === 'boolean') {
    return value ? 'Sim' : 'Não';
  }
  if (Array.isArray(value)) {
    return value.length > 0 ? value.join(', ') : 'Não informado';
  }
  if (typeof value === 'object') {
    return JSON.stringify(value, null, 2);
  }
  return String(value);
};

export const BooleanBadge: React.FC<{ value: boolean }> = ({ value }) => {
  return (
    <span className={`v-badge inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
      value ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
    }`}>
      {value ? 'Sim' : 'Não'}
    </span>
  );
};

/**
 * Item 302 (Parte 9): o texto de um item da leitura que tem (ou vai ter) item em "Eletros e mobiliário" — sublinhado
 * pontilhado discreto, a mãozinha e o clique abre a janela do item; "pendente" avisa. Sem clique no contexto (impressão),
 * é texto puro.
 */
export const ItemLinkText: React.FC<{ text: string; link: ItemLinkState; chave: string }> = ({ text, link, chave }) => {
  const ctx = useBriefingRead();
  if (!link || !ctx.onOpenItem) return <>{text}</>;
  const open = () => (link.kind === 'item' ? ctx.onOpenItem!(link.itemIds, chave) : ctx.onPendingItem?.(chave));
  return (
    <span
      role="button"
      tabIndex={0}
      data-item-link={link.kind}
      title={link.kind === 'item' ? 'Ver em Eletros e mobiliário' : 'Ainda não está em Eletros e mobiliário — vai ao sair da edição'}
      onClick={(e) => {
        e.stopPropagation();
        open();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      }}
      className={`cursor-pointer underline decoration-dotted underline-offset-2 ${link.kind === 'item' ? 'decoration-gray-400 hover:decoration-primary-500 hover:text-primary-700' : 'decoration-gray-300'}`}
    >
      {text}
    </span>
  );
};

/** uma etiqueta da leitura: texto puro, ou texto com o clique do item (Item 302) */
export type TagItemLike = string | { text: string; node?: React.ReactNode };
const tagText = (t: TagItemLike) => (typeof t === 'string' ? t : t.text);
const tagNode = (t: TagItemLike) => (typeof t === 'string' ? t : t.node ?? t.text);

export const TagList: React.FC<{ items: TagItemLike[]; title?: string }> = ({ items, title }) => {
  if (!items || items.length === 0) return null;

  return (
    <div className="v-tags py-1.5">
      {title && <span className="v-tags-title text-xs font-medium text-gray-600 block mb-1.5">{title}:</span>}
      <div className="v-tags-list flex flex-wrap gap-1.5">
        {items.map((item, index) => (
          <span
            key={`${tagText(item)}-${index}`}
            className="v-tag inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-primary-50 text-primary-700 border border-primary-200"
          >
            {tagNode(item)}
          </span>
        ))}
      </div>
    </div>
  );
};

export const CompactFieldGroup: React.FC<{ fields: { label: string; value: any }[] }> = ({ fields }) => {
  const validFields = fields.filter(f => f.value !== null && f.value !== undefined && f.value !== '');
  if (validFields.length === 0) return null;

  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 py-2">
      {validFields.map((field, index) => (
        <div key={index} className="v-row flex items-start">
          <span className="v-label text-xs font-medium text-gray-600 mr-1.5">{field.label}:</span>
          <span className="v-value text-xs text-gray-800">{renderFieldValue(field.value)}</span>
        </div>
      ))}
    </div>
  );
};

/**
 * Par rótulo/valor. Na tela, lado a lado; na impressão (CSS `.print-wrapper .v-row`), rótulo
 * em cima e valor embaixo, e um valor longo (`v-row-wide`) ocupa a linha inteira da grade.
 */
export const FieldRow: React.FC<{ label: string; value: any; isBadge?: boolean; compact?: boolean; /** Item 302: rótulo e valor como nós (texto com o clique do item); `label`/`value` continuam os textos */ labelNode?: React.ReactNode; valueNode?: React.ReactNode }> = ({ label, value, isBadge, compact = false, labelNode, valueNode }) => {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  if (isBadge && typeof value === 'boolean') {
    if (!value) {
      return null;
    }
    return (
      <div className={compact ? "v-row flex items-center py-1" : "v-row flex items-center py-1.5 border-b border-gray-100 last:border-0"}>
        <span className="v-label text-xs font-medium text-gray-600 mr-2">{label}<span className="v-colon">:</span></span>
        <BooleanBadge value={value} />
      </div>
    );
  }

  const text = renderFieldValue(value);
  const wide = text.length > 40 ? ' v-row-wide' : '';

  const shown = valueNode ?? text;
  const shownLabel = labelNode ?? label;
  if (compact) {
    return (
      <div className={`v-row flex items-start py-1${wide}`}>
        <span className="v-label text-xs font-medium text-gray-600 mr-2">{shownLabel}<span className="v-colon">:</span></span>
        <span className="v-value text-xs text-gray-800 flex-1">{shown}</span>
      </div>
    );
  }

  return (
    <div className={`v-row flex items-start py-1.5 border-b border-gray-100 last:border-0${wide}`}>
      <span className="v-label text-xs font-medium text-gray-600 mr-2">{shownLabel}<span className="v-colon">:</span></span>
      <span className="v-value text-xs text-gray-800 flex-1">{shown}</span>
    </div>
  );
};

export const SectionTitle: React.FC<{ icon: React.ReactNode; title: string }> = ({ icon, title }) => {
  return (
    <div className="v-title flex items-center space-x-2 mb-3">
      <div className="v-title-icon w-8 h-8 bg-primary-100 rounded-lg flex items-center justify-center flex-shrink-0">
        {icon}
      </div>
      <h3 className="text-base font-bold text-gray-900">{title}</h3>
    </div>
  );
};

/** `chaveBase` (Item 302): chave do objeto dono da lista — o item que o cliente já possui ganha "(já possui)". */
export const CustomItemsList: React.FC<{ items: any[]; title?: string; chaveBase?: string }> = ({ items, title = 'Itens personalizados', chaveBase }) => {
  const ctx = useBriefingRead();
  const { jaPossui } = ctx;
  if (!items || items.length === 0) return null;

  const activeItems = items.filter(item => item.ativo !== false);

  if (activeItems.length === 0) return null;

  return (
    <div className="v-custom mt-3 pt-3 border-t border-gray-200">
      <h4 className="v-tags-title text-xs font-semibold text-gray-700 mb-1.5">{title}</h4>
      <ul className="v-tags-list flex flex-wrap gap-1.5">
        {activeItems.map((item, index) => (
          <li
            key={item.id || index}
            className="v-tag v-tag-custom inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-gray-50 text-gray-700 border border-gray-200"
            title="Item personalizado"
          >
            <span>
              {chaveBase && item.id ? <ItemLinkText text={item.nome} link={linkStateFor(ctx, `${chaveBase}.customItems#${item.id}`)} chave={`${chaveBase}.customItems#${item.id}`} /> : item.nome}
              {item.quantidade && item.quantidade > 1 && <span className="text-gray-500"> ×{item.quantidade}</span>}
              {item.opcaoSelecionada && <span className="text-gray-500"> · {item.opcaoSelecionada}</span>}
              {item.textoDetalhe && <span className="font-normal text-gray-500"> — {item.textoDetalhe}</span>}
              {chaveBase && item.id && jaPossui[`${chaveBase}.customItems#${item.id}`] && <span className="font-normal text-gray-500"> {JA_POSSUI_TEXT}</span>}
            </span>
            <span className="v-custom-mark text-gray-400" aria-label="personalizado">*</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const ObservacoesSection: React.FC<{ observacoes: string }> = ({ observacoes }) => {
  if (!observacoes || observacoes.trim() === '') return null;

  return (
    <div className="v-obs mt-3 pt-3 border-t border-gray-200">
      <h4 className="v-obs-title text-xs font-semibold text-gray-700 mb-1.5"><span className="v-obs-long">Observações</span><span className="v-obs-short">Obs.:</span></h4>
      <p className="v-obs-text text-xs text-gray-600 whitespace-pre-wrap bg-gray-50 p-2 rounded">{observacoes}</p>
    </div>
  );
};

export const getBooleanItems = (data: Record<string, any>, keys: string[]): string[] => {
  if (!data) return [];
  return keys.filter(key => data[key] === true).map(key => labelFor(key));
};

export const hasFilledFields = (data: Record<string, any>, fieldNames: string[]): boolean => {
  return fieldNames.some(field => {
    const value = data[field];
    if (value === null || value === undefined || value === '') return false;
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') return value.trim() !== '';
    if (typeof value === 'number') return true;
    return true;
  });
};

export const hasActiveCheckboxes = (obj: Record<string, boolean> | undefined): boolean => {
  if (!obj) return false;
  return Object.values(obj).some(value => value === true);
};

export const hasArrayItems = (arr: any[] | undefined): boolean => {
  if (!arr || !Array.isArray(arr)) return false;
  return arr.length > 0;
};
