import React from 'react';
import type { CatalogCard, CatalogField, CatalogSection } from '../../../utils/briefingCatalog.ts';
import { catalogSectionHasValue } from '../../../utils/briefingCatalog.ts';
import { labelFor as t } from '../../../utils/briefingLabels.ts';
import { useBriefingField } from './BriefingFieldContext.tsx';
import { Check, CheckQty, CheckSelect, CheckText, CheckGroup, Choice, Group, TextField, Measure, Notes, MiniSelect } from './fields.tsx';
import { CustomItems } from './CustomItems.tsx';
import { SofaList } from './SofaList.tsx';
import { InnerTabs } from './InnerTabs.tsx';
import { FieldCard } from './FieldCard.tsx';
import { IlhaPeninsula, AguaQuenteGroup, BedList, CubaLavatorioPergunta } from './composites.tsx';
import { JaPossuiToggle } from './JaPossuiToggle.tsx';

/*
 * Renderização de EDIÇÃO a partir do catálogo (utils/briefingCatalog.ts).
 * A leitura/impressão usa o mesmo catálogo em view/CatalogView.tsx.
 */

/** Junta segmentos de path ignorando os vazios (card sem path, seção sem key). */
export const joinPath = (base: string, key: string) => [base, key].filter(Boolean).join('.');

const fieldLabel = (f: CatalogField) => f.label ?? t(f.key);

/** Há um marcador de posição dos itens personalizados nesta lista (inclusive dentro de uma `row`)? */
const hasCustomMarker = (fields: CatalogField[]): boolean =>
  fields.some((c) => c.kind === 'customItems' || (c.kind === 'row' && hasCustomMarker(c.fields)));

/** Sub-bloco em linha própria dentro de um grupo (escolha em bloco, `row`, Água quente): rótulo em cima, mesmo espaçamento entre eles. */
const BLOCK_CLASS = 'basis-full mt-2 first:mt-0';

/** Escolha com "Outro" + texto livre. */
const ChoiceWithOutro: React.FC<{ path: string; field: Extract<CatalogField, { kind: 'choice' }>; base: string }> = ({ path, field, base }) => {
  const f = useBriefingField();
  const current = f.read(path);
  return (
    <div className={field.block ? `${BLOCK_CLASS} space-y-2` : 'space-y-2'}>
      <Choice label={fieldLabel(field)} path={path} options={field.options} multiple={field.multiple} />
      {field.outroKey && current === 'Outro' && (
        <TextField label={`Qual ${fieldLabel(field).toLowerCase()}?`} path={joinPath(base, field.outroKey)} widthClass="w-56" />
      )}
    </div>
  );
};

/** Um campo do catálogo, ligado a `base` (path do card ou da seção). */
export const CatalogFieldInput: React.FC<{ base: string; field: CatalogField; hookBase?: string }> = ({ base, field, hookBase }) => {
  const f = useBriefingField();
  const path = joinPath(base, field.key);
  const label = fieldLabel(field);
  // Item 302 (Parte 3): a marca "já possui" só nos campos com família (a chave do item é a do path, pelo provider)
  const tail = field.item ? <JaPossuiToggle path={path} soSe={field.item === 'soSeJaPossui'} /> : undefined;
  switch (field.kind) {
    case 'bool': {
      const chip = (
        <Check label={label} path={path} tail={tail}>
          {field.siblingSelect && (
            <MiniSelect
              path={joinPath(base, field.siblingSelect.key)}
              options={field.siblingSelect.options}
              placeholder={field.siblingSelect.placeholder}
              ariaLabel={field.siblingSelect.placeholder}
            />
          )}
        </Check>
      );
      if (!field.cubaExterna) return chip;
      // Item 302: Lavatório externo + Cuba no mesmo banheiro → a pergunta da cuba logo abaixo
      return (
        <>
          {chip}
          <CubaLavatorioPergunta base={base} />
        </>
      );
    }
    case 'qty': {
      // Item 302 (ajuste 2): os campos de lugares são digitados (1–99), sem setas
      const chip = (
        <CheckQty label={label} path={path} min={field.min} max={field.max} qtyField={field.qtyField} unit={field.unit} typed={field.qtyField === 'lugares'} tail={tail}>
          {field.select && (
            <MiniSelect path={`${path}.${field.select.field}`} options={field.select.options} placeholder={field.select.placeholder} ariaLabel={field.select.placeholder} />
          )}
        </CheckQty>
      );
      if (!field.children) return chip;
      // filhos (ex.: "Cabine reservada" do vaso) em linha, logo depois do chip, só quando ativo
      return (
        <>
          {chip}
          {!!f.read(path)?.ativo && field.children.map((child) => <CatalogFieldInput key={child.key} base={path} field={child} hookBase={hookBase ? joinPath(hookBase, field.key) : undefined} />)}
        </>
      );
    }
    case 'select':
      return (
        <CheckSelect label={label} path={path} field={field.field} options={field.options} placeholder={field.placeholder} numeric={field.numeric} tail={tail}>
          {field.select2 && (
            <MiniSelect
              path={`${path}.${field.select2.field}`}
              options={field.select2.options}
              placeholder={field.select2.placeholder}
              numeric={field.select2.numeric}
              ariaLabel={field.select2.placeholder}
            />
          )}
        </CheckSelect>
      );
    case 'text':
      return <CheckText label={label} path={path} field={field.field} placeholder={field.placeholder} widthClass={field.widthClass} tail={tail} />;
    case 'measure':
      return (
        <Measure
          inline
          label={label}
          path={path}
          unit={field.unit}
          numeric={field.numeric}
          placeholder={field.placeholder}
          min={field.min}
          max={field.max}
          widthClass={field.widthClass}
          compatUnit={field.compatUnit}
          seats={field.unit === 'lugares'}
        />
      );
    case 'choice':
      return <ChoiceWithOutro path={path} field={field} base={base} />;
    case 'input':
      return <TextField label={label} path={path} placeholder={field.placeholder} multiline={field.multiline} rows={field.rows} widthClass={field.widthClass} />;
    case 'customItems':
      // marcador de posição: quem renderiza é o grupo/seção pai (precisa do hookBase do pai)
      return <CustomItems path={joinPath(base, 'customItems')} hookPath={hookBase ? joinPath(hookBase, 'customItems') : undefined} />;
    case 'row':
      // sub-linha com rótulo próprio; os campos continuam em `base`
      return (
        <Group label={field.label} className={BLOCK_CLASS}>
          {field.fields.map((child) => (
            <CatalogFieldInput key={child.key} base={base} field={child} hookBase={hookBase} />
          ))}
        </Group>
      );
    case 'group': {
      const hasMarker = hasCustomMarker(field.fields);
      const groupHook = hookBase ? joinPath(hookBase, field.key) : undefined;
      const children = (
        <>
          {field.fields.map((child) => (
            <CatalogFieldInput key={child.key} base={path} field={child} hookBase={groupHook} />
          ))}
          {field.customItems && !hasMarker && <CustomItems path={`${path}.customItems`} hookPath={groupHook ? `${groupHook}.customItems` : undefined} />}
        </>
      );
      return (
        <CheckGroup label={label} path={path} tail={tail}>
          {field.innerLabel ? (
            <Group label={field.innerLabel} className="basis-full">
              {children}
            </Group>
          ) : (
            children
          )}
          {field.notes && <Notes path={`${path}.observacoes`} label={field.notesLabel} className="basis-full" />}
        </CheckGroup>
      );
    }
    case 'ilha':
      return <IlhaPeninsula label={label} path={path} />;
    case 'sofas':
      return field.withToggle ? (
        <CheckGroup label={field.label ?? 'Sofás'} path={path}>
          <SofaList path={`${path}.itens`} label={undefined} className="basis-full" marcaJaPossui={!!field.item} />
        </CheckGroup>
      ) : (
        <SofaList path={`${path}.itens`} label={field.label ?? 'Sofás'} className="basis-full" marcaJaPossui={!!field.item} />
      );
    case 'camas':
      return (
        <CheckGroup label={field.label ?? t('camas')} path={path}>
          <BedList path={`${path}.itens`} marcaJaPossui={!!field.item} />
        </CheckGroup>
      );
    case 'aguaQuente':
      return <AguaQuenteGroup path={path} className={BLOCK_CLASS} />;
    default:
      return null;
  }
};

/** Uma seção do catálogo (grupo de chips, grade de escolhas, itens personalizados e observações). */
export const CatalogSectionBody: React.FC<{ card: CatalogCard; section: CatalogSection; hookBase?: string }> = ({ card, section, hookBase }) => {
  const f = useBriefingField();
  const base = joinPath(card.path, section.key || '');
  if (section.when && f.read(joinPath(card.path, section.when.key)) !== section.when.equals) return null;

  const sectionHook = hookBase ? joinPath(hookBase, section.key || '') : undefined;
  const hasMarker = hasCustomMarker(section.fields);
  const fields = section.fields.map((field) => <CatalogFieldInput key={field.key} base={base} field={field} hookBase={sectionHook} />);
  const customItems = section.customItems && !hasMarker ? <CustomItems path={`${base}.customItems`} hookPath={sectionHook ? `${sectionHook}.customItems` : undefined} /> : null;
  const notesKey = section.notes === undefined ? null : section.notes === false ? null : section.notes;
  // Em cards com abas o título da seção já é o nome da aba; o grupo de chips só ganha rótulo se `groupLabel` pedir
  const groupLabel = card.tabs ? section.groupLabel : section.groupLabel ?? section.label;
  const hasGroup = section.fields.length > 0 || !!customItems;
  // indicador "ligado" do sub-grupo: algum campo, item personalizado ou observação preenchido
  const filled = catalogSectionHasValue(section, card.path ? f.read(card.path) : f.formData);

  return (
    <>
      {section.intro && section.intro.length > 0 && (
        <div className="flex flex-col gap-3">
          {section.intro.map((field) => (
            <CatalogFieldInput key={field.key} base={base} field={field} hookBase={sectionHook} />
          ))}
        </div>
      )}
      {hasGroup &&
        (section.layout === 'grid' ? (
          <>
            {groupLabel && (
              <p className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide ${filled ? 'text-primary-700' : 'text-gray-500'}`} data-filled={filled ? 'true' : undefined}>
                {filled && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary-500" aria-hidden />}
                {groupLabel}
              </p>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{fields}</div>
            {customItems && <Group>{customItems}</Group>}
          </>
        ) : (
          <Group label={groupLabel} path={section.key ? base : undefined} filled={filled}>
            {fields}
            {customItems}
          </Group>
        ))}
      {notesKey && <Notes path={`${base}.${notesKey}`} placeholder={`Observações sobre ${(section.label || card.title).toLowerCase()}…`} />}
    </>
  );
};

export interface CatalogCardFormProps {
  card: CatalogCard;
  icon?: React.ReactNode;
  /** Prefixo absoluto para os itens personalizados quando o provider é aninhado (dormitórios). */
  hookBase?: string;
  title?: React.ReactNode;
  titleInput?: React.ReactNode;
  headerExtra?: React.ReactNode;
  /** Dados do card quando o provider é aninhado e `card.path` é vazio. */
  value?: any;
}

/** O card inteiro de edição a partir do catálogo: FieldCard + seções (ou sub-abas) + itens personalizados + observações. */
export const CatalogCardForm: React.FC<CatalogCardFormProps> = ({ card, icon, hookBase, title, titleInput, headerExtra, value: valueProp }) => {
  const f = useBriefingField();
  const value = valueProp ?? (card.path ? f.read(card.path) : f.formData);
  const hasToggle = card.toggle !== false;

  const before = card.sections.filter((s) => s.beforeTabs);
  const main = card.sections.filter((s) => !s.beforeTabs);

  const body = card.tabs ? (
    <InnerTabs
      tabs={main.map((s, i) => ({
        key: s.key || s.label || String(i),
        label: s.label || s.key || '',
        filled: catalogSectionHasValue(s, value),
        content: <CatalogSectionBody card={card} section={s} hookBase={hookBase} />,
      }))}
    />
  ) : (
    main.map((s, i) => <CatalogSectionBody key={s.key || s.label || i} card={card} section={s} hookBase={hookBase} />)
  );

  return (
    <FieldCard
      title={title ?? card.title}
      icon={icon}
      size={card.size}
      active={hasToggle ? !!value?.ativo : undefined}
      onToggleActive={hasToggle ? (c) => f.updateFormData(joinPath(card.path, 'ativo'), c) : undefined}
      value={value}
      titleInput={titleInput}
      headerExtra={headerExtra}
    >
      {/* Item 271.15 (#55): área do ambiente (m²) — chave `<card>.area`, a mesma que o "Fechar Contrato" já grava */}
      {hasToggle && !f.isTemplateBuilder && (
        <Measure inline label="Área" path={joinPath(card.path, 'area')} unit="m²" numeric placeholder="0" widthClass="w-24" />
      )}
      {before.map((s, i) => (
        <CatalogSectionBody key={`b${i}`} card={card} section={s} hookBase={hookBase} />
      ))}
      {body}
      {card.customItems && (
        <Group label={card.customItemsLabel}>
          <CustomItems path={joinPath(card.path, 'customItems')} hookPath={hookBase ? joinPath(hookBase, 'customItems') : undefined} />
        </Group>
      )}
      {card.notes && <Notes path={joinPath(card.path, card.notes)} label={card.notesLabel} placeholder={`Observações sobre ${card.title.toLowerCase()}…`} />}
    </FieldCard>
  );
};
