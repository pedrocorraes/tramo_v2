import React from 'react';
import { ClipboardPaste, Lock, Plus, Trash2 } from 'lucide-react';
import ValorInput from '../../finance/ValorInput.tsx';
import { formatCurrency } from '../../../utils/currency.ts';
import { formatQtd } from '../../../utils/cotacoes.ts';
import { parseNumeroColado } from '../../../utils/cotacoesColar.ts';
import { totalDoItemInput } from '../../../utils/cotacoes.ts';
import type { CotacaoItem, CotacaoItemInput } from '../../../types/cotacoes.ts';

// Cotações do projeto (Item 305, Bloco 43): os ITENS de uma cotação, linha a linha (descrição, quantidade, unidade, valor
// unitário → total). Componente burro, usado dentro da janela da cotação: recebe o rascunho das linhas e devolve as
// mudanças (onChange); "Colar de uma planilha" abre a janela de colagem (onColar). O total de cada linha é quantidade ×
// valor unitário; sem valor unitário, o total pode ser digitado (uma planilha colada só com o total).

export interface ItemDraft {
  /** chave estável para o React (os itens novos ainda não têm id) */
  key: string;
  id?: string;
  description: string;
  qtdTexto: string;
  quantity: number | null;
  unit: string;
  unit_price: number | undefined;
  total: number | undefined;
  /** o item já está fechado com este fornecedor (mudar o valor muda o total fechado) */
  fechado: boolean;
}

let chaveSeq = 0;
export const novaChave = () => `d${++chaveSeq}`;

export const draftVazio = (): ItemDraft => ({ key: novaChave(), description: '', qtdTexto: '1', quantity: 1, unit: 'un', unit_price: undefined, total: undefined, fechado: false });

export const draftDeItem = (it: CotacaoItem): ItemDraft => ({
  key: it.id, id: it.id, description: it.description, qtdTexto: formatQtd(it.quantity), quantity: it.quantity, unit: it.unit || '',
  unit_price: it.unit_price ?? undefined, total: it.unit_price === null ? (it.total ?? undefined) : undefined, fechado: !!it.closed_at,
});

export const draftParaInput = (d: ItemDraft): CotacaoItemInput => ({
  id: d.id,
  description: d.description.trim(),
  quantity: d.quantity,
  unit: d.unit.trim() || null,
  unit_price: typeof d.unit_price === 'number' && d.unit_price > 0 ? d.unit_price : null,
  total: typeof d.unit_price === 'number' && d.unit_price > 0 ? null : (typeof d.total === 'number' && d.total > 0 ? d.total : null),
});

/** o total da linha como o service vai calcular */
export const totalDoDraft = (d: ItemDraft): number | null => totalDoItemInput(draftParaInput(d));

interface Props {
  itens: ItemDraft[];
  onChange: (itens: ItemDraft[]) => void;
  onColar: () => void;
}

const campo = 'w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm bg-white text-gray-900 focus:ring-2 focus:ring-primary-500 outline-none';

const CotacaoItensEditor: React.FC<Props> = ({ itens, onChange, onColar }) => {
  const mudar = (key: string, patch: Partial<ItemDraft>) => onChange(itens.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  const tirar = (key: string) => onChange(itens.filter((d) => d.key !== key));
  // a quantidade é lida a cada tecla (o total da linha acompanha) e formatada ao sair do campo; "2,375" = 2,375 (sem
  // arredondar para centavos); vazio ou zero = sem quantidade (o total conta 1)
  const qtdDoTexto = (texto: string): number | null => {
    const n = texto.trim() ? parseNumeroColado(texto) : null;
    return n !== null && n > 0 ? n : null;
  };
  const digitarQtd = (d: ItemDraft, texto: string) => mudar(d.key, { qtdTexto: texto, quantity: qtdDoTexto(texto) });
  const lerQtd = (d: ItemDraft, texto: string) => {
    const n = qtdDoTexto(texto);
    mudar(d.key, { quantity: n, qtdTexto: n === null ? '' : formatQtd(n) });
  };
  const soma = itens.reduce((s, d) => s + (totalDoDraft(d) ?? 0), 0);
  const semValor = itens.filter((d) => totalDoDraft(d) === null).length;

  return (
    <div className="rounded-lg border border-gray-200 bg-gray-50/50 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Itens cotados {itens.length > 0 && `(${itens.length})`}</p>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={onColar} className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"><ClipboardPaste size={13} /> Colar de uma planilha</button>
          <button type="button" onClick={() => onChange([...itens, draftVazio()])} className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-primary-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"><Plus size={13} /> Linha</button>
        </div>
      </div>

      {itens.length === 0 ? (
        <p className="text-xs text-gray-400 italic">Sem itens: o valor da cotação é o digitado acima. Com itens, o valor passa a ser a soma deles — e o fechamento pode ser item a item.</p>
      ) : (
        <>
          <div className="hidden sm:grid grid-cols-[1fr_4.5rem_4rem_7rem_7rem_1.75rem] gap-1.5 px-0.5 mb-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
            <span>Descrição</span><span>Qtd</span><span>Un</span><span>Vl. unitário</span><span>Total</span><span />
          </div>
          <ul className="space-y-1.5">
            {itens.map((d) => {
              const total = totalDoDraft(d);
              const temUnit = typeof d.unit_price === 'number' && d.unit_price > 0;
              return (
                <li key={d.key} className="grid grid-cols-[1fr_1.75rem] sm:grid-cols-[1fr_4.5rem_4rem_7rem_7rem_1.75rem] gap-1.5 items-center">
                  <div className="relative min-w-0">
                    <input type="text" value={d.description} onChange={(e) => mudar(d.key, { description: e.target.value })} placeholder="Descrição do item" className={`${campo} ${d.fechado ? 'pr-7' : ''}`} maxLength={200} aria-label="Descrição do item" />
                    {d.fechado && <Lock size={12} className="absolute right-2 top-1/2 -translate-y-1/2 text-green-600" aria-label="Item fechado com este fornecedor" />}
                  </div>
                  <button type="button" onClick={() => tirar(d.key)} className="p-1.5 rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 sm:hidden justify-self-end" title="Tirar o item" aria-label="Tirar o item"><Trash2 size={13} /></button>
                  <div className="col-span-2 sm:col-span-1 grid grid-cols-[4.5rem_4rem_1fr_1fr] sm:grid-cols-1 sm:contents gap-1.5">
                    <input type="text" inputMode="decimal" value={d.qtdTexto} onChange={(e) => digitarQtd(d, e.target.value)} onBlur={(e) => lerQtd(d, e.target.value)} placeholder="Qtd" className={`${campo} tabular-nums`} aria-label="Quantidade" />
                    <input type="text" value={d.unit} onChange={(e) => mudar(d.key, { unit: e.target.value })} placeholder="un" className={campo} maxLength={12} aria-label="Unidade" />
                    <ValorInput value={d.unit_price} onChange={(v) => mudar(d.key, { unit_price: v })} className={`${campo} tabular-nums`} placeholder="unit." title="Valor unitário" />
                    {temUnit ? (
                      <p className="px-2 py-1.5 text-sm tabular-nums font-medium text-gray-800 truncate" title="quantidade × valor unitário">{total === null ? '—' : formatCurrency(total)}</p>
                    ) : (
                      <ValorInput value={d.total} onChange={(v) => mudar(d.key, { total: v })} className={`${campo} tabular-nums`} placeholder="total" title="Total do item (sem valor unitário)" />
                    )}
                  </div>
                  <button type="button" onClick={() => tirar(d.key)} className="p-1.5 rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 hidden sm:block" title="Tirar o item" aria-label="Tirar o item"><Trash2 size={13} /></button>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-2 mt-2 pt-2 border-t border-gray-200 text-xs">
            <span className="text-gray-500">{semValor > 0 ? `${semValor} ${semValor === 1 ? 'item sem valor (fora da soma)' : 'itens sem valor (fora da soma)'}` : 'Todos os itens com valor.'}</span>
            <span className="font-semibold text-gray-800 tabular-nums">Total dos itens: {formatCurrency(soma)}</span>
          </div>
        </>
      )}
    </div>
  );
};

export default CotacaoItensEditor;
