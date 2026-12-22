import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useBriefingField } from './BriefingFieldContext.tsx';
import { OptionChip } from './OptionChip.tsx';
import { MINI_CLASS, INPUT_CLASS } from './fields.tsx';
import { systemDialogs } from '../../../utils/systemDialogs.ts';
import { CUSTOM_ITEM_FAMILY_OPTIONS, isItemFamily } from '../../../utils/briefingItems.ts';
import { JaPossuiToggle } from './JaPossuiToggle.tsx';

/**
 * CustomItems — itens criados pelo usuário (ou pelo modelo) num card, como
 * chips, com lixeira sempre visível (BUG-2.4) e o formulário "Outro item".
 * Usar DENTRO de um <Group> (ou de outro flex-wrap).
 * Dado: lista em `path` (`{ id, nome, ativo, quantidade, opcaoSelecionada,
 * textoDetalhe, config }`), gerida pelo `useCustomItems` do setor.
 */
export const CustomItems: React.FC<{
  path: string;
  /** Path ABSOLUTO para o hook gravar, quando `path` é relativo a um provider aninhado (dormitórios). */
  hookPath?: string;
  className?: string;
}> = ({ path, hookPath, className }) => {
  const f = useBriefingField();
  const hook = f.customItemsHook;
  const items: any[] = f.read(path) || [];
  if (!hook) return null;

  const builder = f.isTemplateBuilder;
  const key = hookPath || path;
  const form = hook.newItemForm?.[key] || {};
  const isAdding = !!hook.showAddItemForm?.[key];

  // `contents`: os chips e o formulário entram no flex-wrap do <Group> pai.
  return (
    <div className={`contents ${className || ''}`}>
      {items.map((item) => (
        <span key={item.id} className="inline-flex items-center">
          {/* Item 301 (parte 7, resposta 5 do Pedro): no construtor o item também se marca — marcado no modelo, já vem
              marcado nos briefings dele (o padrão), como os outros campos (antes ficava travado no construtor) */}
          <OptionChip
            label={item.nome}
            checked={!!item.ativo}
            disabled={f.readOnly}
            onChange={(c) => hook.updateCustomItem(key, item.id, 'ativo', c)}
            title={builder ? 'Item do modelo — marcado aqui, já vem marcado nos briefings deste modelo' : 'Item personalizado'}
            tail={isItemFamily(item.config?.familia) ? <JaPossuiToggle path={`${path}#${item.id}`} soSe={item.config?.familia === 'soSeJaPossui'} /> : undefined}
          >
            {item.config?.temQuantidade && (
              <span className="inline-flex items-center gap-1">
                <span className="text-[10px] text-gray-400">×</span>
                <input
                  type="number"
                  min={1}
                  max={99}
                  inputMode="numeric"
                  aria-label="Quantidade"
                  value={item.quantidade ?? 1}
                  onChange={(e) => {
                    const n = parseInt(e.target.value, 10);
                    hook.updateCustomItem(key, item.id, 'quantidade', Number.isNaN(n) ? 1 : n);
                  }}
                  disabled={f.readOnly}
                  className={`${MINI_CLASS} w-12`}
                />
              </span>
            )}
            {item.config?.temSelecao && (
              <select
                value={item.opcaoSelecionada || ''}
                onChange={(e) => hook.updateCustomItem(key, item.id, 'opcaoSelecionada', e.target.value)}
                disabled={f.readOnly}
                aria-label="Opção"
                className={MINI_CLASS}
              >
                <option value="">Selecione…</option>
                {(item.config.opcoesSelecao || []).map((opt: string, i: number) => (
                  <option key={i} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            )}
            {item.config?.temCaixaTexto && (
              <input
                type="text"
                value={item.textoDetalhe || ''}
                onChange={(e) => hook.updateCustomItem(key, item.id, 'textoDetalhe', e.target.value)}
                placeholder="Detalhes…"
                disabled={f.readOnly}
                aria-label="Detalhes"
                className={`${MINI_CLASS} w-36`}
              />
            )}
          </OptionChip>
          {!f.readOnly && (
            <button
              type="button"
              onClick={async () => {
                const msg = builder
                  ? `Remover "${item.nome}" do modelo?`
                  : `Excluir o item "${item.nome}"? A resposta dada a ele será apagada.`;
                if (await systemDialogs.confirm(msg, { danger: true, confirmLabel: builder ? 'Remover' : 'Excluir' })) hook.removeCustomItem(key, item.id);
              }}
              className="ml-0.5 rounded-full p-1 text-gray-300 hover:bg-red-50 hover:text-red-500"
              title={builder ? 'Remover do modelo' : 'Excluir item'}
              aria-label={`Excluir ${item.nome}`}
            >
              <Trash2 size={13} />
            </button>
          )}
        </span>
      ))}

      {!f.readOnly && !isAdding && (
        <button
          type="button"
          onClick={() => hook.toggleAddItemForm(key)}
          className="inline-flex items-center gap-1 rounded-full border border-dashed border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-500 hover:border-primary-400 hover:text-primary-700"
        >
          <Plus size={12} /> {builder ? 'Item no modelo' : 'Outro item'}
        </button>
      )}

      {!f.readOnly && isAdding && (
        <div className="basis-full rounded-md border border-gray-200 bg-gray-50 p-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-[200px] flex-1 flex-col gap-1">
              <span className="text-xs font-medium text-gray-500">Nome do item</span>
              <input
                type="text"
                value={form.nome || ''}
                onChange={(e) => hook.updateItemForm(key, 'nome', e.target.value)}
                placeholder="Ex.: Adega climatizada"
                className={INPUT_CLASS}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && form.nome?.trim()) hook.addCustomItem(key);
                  if (e.key === 'Escape') hook.toggleAddItemForm(key);
                }}
              />
            </label>
            <div className="flex flex-wrap gap-3 text-xs text-gray-600">
              <label className="inline-flex cursor-pointer items-center gap-1">
                <input
                  type="checkbox"
                  checked={!!form.temQuantidade}
                  onChange={(e) => hook.updateItemForm(key, 'temQuantidade', e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-gray-300"
                />
                Quantidade
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1">
                <input
                  type="checkbox"
                  checked={!!form.temCaixaTexto}
                  onChange={(e) => hook.updateItemForm(key, 'temCaixaTexto', e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-gray-300"
                />
                Texto
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1">
                <input
                  type="checkbox"
                  checked={!!form.temSelecao}
                  onChange={(e) => hook.updateItemForm(key, 'temSelecao', e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-gray-300"
                />
                Lista de opções
              </label>
            </div>
          </div>
          {form.temSelecao && (
            <input
              type="text"
              value={form.opcoesSelecao || ''}
              onChange={(e) => hook.updateItemForm(key, 'opcoesSelecao', e.target.value)}
              placeholder="Opções separadas por vírgula (ex.: Aço, Madeira)"
              className={`${INPUT_CLASS} mt-2 w-full`}
            />
          )}
          {/* Item 302 (Parte 4): a família do item para o card "Eletros e mobiliário" (fica em config.familia; o item do
              modelo leva a família para os briefings novos; os itens de antes do Item 302 ficam "Não") */}
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-gray-600" role="radiogroup" aria-label="Vai para Eletros e mobiliário como">
            <span className="font-medium text-gray-500">Vai para Eletros e mobiliário como:</span>
            {CUSTOM_ITEM_FAMILY_OPTIONS.map((opt) => {
              const current = form.familia || 'nao';
              const on = current === opt.value;
              return (
                <label key={opt.value} className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 ${on ? 'border-primary-500 bg-primary-50 text-primary-800' : 'border-gray-300 bg-white text-gray-600 hover:border-gray-400'}`}>
                  <input type="radio" name={`familia-${key}`} className="sr-only" checked={on} onChange={() => hook.updateItemForm(key, 'familia', opt.value)} />
                  {opt.label}
                </label>
              );
            })}
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => hook.toggleAddItemForm(key)}
              className="rounded-md px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-200"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => hook.addCustomItem(key)}
              disabled={!form.nome?.trim()}
              className="rounded-md bg-primary-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-primary-700 disabled:opacity-50"
            >
              Adicionar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default CustomItems;
