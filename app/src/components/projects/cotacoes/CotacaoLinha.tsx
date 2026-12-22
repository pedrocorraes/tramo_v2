import React, { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, FileSpreadsheet, FileText, File as FileIcon, Image as ImageIcon, Paperclip, Pencil, Trash2, Undo2, PlusCircle, Hourglass, MailCheck } from 'lucide-react';
import { formatCurrency } from '../../../utils/currency.ts';
import { dataBR, fechamentoDaCotacao, formatQtd, itensOrdenados, situacaoCotacao, tamanhoArquivo, textoFechamento, textoPedidoHa, valorCotacao } from '../../../utils/cotacoes.ts';
import type { Cotacao, CotacaoArquivo, CotacaoFechamentoParcial, CotacaoItem } from '../../../types/cotacoes.ts';

// Cotações do projeto (Item 305, Bloco 43): UMA cotação dentro do cartão do setor. A linha (fornecedor, a situação —
// Aguardando resposta / Recebida / Fechada —, valor — a soma dos itens quando há itens —, as datas, o arquivo, prazo de
// entrega, condição de pagamento e frete, observações, ações) e, aberta, a lista dos ITENS com "Fechar" / "Desfazer" em
// cada um, ou os FECHAMENTOS PARCIAIS (cotação sem itens). A aguardando resposta não fecha: o botão é "Registrar
// resposta" (abre a edição). Componente burro: quem grava é a aba.

interface Props {
  cotacao: Cotacao;
  ehMenor: boolean;
  /** há outra cotação do setor fechada inteira (para o texto do botão) */
  outraInteira: Cotacao | null;
  onEditar: () => void;
  onExcluir: () => void;
  /** "Fechar com este": a cotação inteira (sem itens) ou todos os itens */
  onFecharInteira: () => void;
  /** desfaz a inteira, ou todos os itens fechados */
  onDesfazerInteira: () => void;
  onFecharItem: (item: CotacaoItem) => void;
  onDesfazerItem: (item: CotacaoItem) => void;
  onFecharParte: () => void;
  onDesfazerParcial: (parcial: CotacaoFechamentoParcial) => void;
  onVerArquivo: () => void;
}

const IconeArquivo: React.FC<{ file: CotacaoArquivo; size?: number }> = ({ file, size = 14 }) => {
  if (file.type === 'pdf' || file.type === 'documento') return <FileText size={size} />;
  if (file.type === 'imagem') return <ImageIcon size={size} />;
  if (file.type === 'planilha') return <FileSpreadsheet size={size} />;
  return <FileIcon size={size} />;
};

const botaoFechar = 'flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-green-700 bg-green-50 border border-green-200 rounded-lg hover:bg-green-100 transition-colors whitespace-nowrap';
const botaoDesfazer = 'flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors whitespace-nowrap';

const CotacaoLinha: React.FC<Props> = ({
  cotacao: c, ehMenor, outraInteira, onEditar, onExcluir, onFecharInteira, onDesfazerInteira, onFecharItem, onDesfazerItem, onFecharParte, onDesfazerParcial, onVerArquivo,
}) => {
  const [aberta, setAberta] = useState(false);
  const f = fechamentoDaCotacao(c);
  const valor = valorCotacao(c);
  const temItens = c.itens.length > 0;
  const temFechamento = f.tipo !== 'nenhum';
  const selo = textoFechamento(f, formatCurrency);
  const situacao = situacaoCotacao(c);
  const aguardando = situacao === 'aguardando';
  const podeAbrir = !aguardando && (temItens || c.parciais.length > 0 || (!temItens && !c.closed_at));
  const condicoes: [string, string | null][] = [['Prazo', c.prazo_entrega], ['Pagamento', c.condicao_pagamento], ['Frete', c.frete]];
  // a cotação com fechamento ganha o fundo bg-green-50 (o index.css troca essa classe no escuro; as variantes /40 não)
  return (
    <li className={`px-4 sm:px-5 py-3 ${temFechamento ? 'bg-green-50' : ''}`}>
      <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4">
        {/* fornecedor + selos */}
        <div className="sm:w-56 min-w-0 shrink-0">
          <p className="text-sm font-semibold text-gray-900 truncate" title={c.supplier_name}>{c.supplier_name}</p>
          <div className="flex flex-wrap items-center gap-1 mt-0.5">
            {aguardando && <span className="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200"><Hourglass size={11} /> Aguardando resposta</span>}
            {situacao === 'recebida' && <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-500"><MailCheck size={11} /> Recebida</span>}
            {selo && <span className="inline-flex items-center gap-1 text-[11px] font-medium text-green-700"><CheckCircle2 size={11} /> {selo}</span>}
            {ehMenor && <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-green-100 text-green-800">menor valor</span>}
          </div>
        </div>
        {/* valor + as datas */}
        <div className="sm:w-40 shrink-0">
          {aguardando ? (
            <>
              <p className="text-sm text-amber-800 font-medium">sem resposta</p>
              <p className="text-xs text-gray-500">{c.requested_on ? `Pedido em ${dataBR(c.requested_on)} · ${textoPedidoHa(c.requested_on)}` : 'sem a data do pedido'}</p>
            </>
          ) : (
            <>
              <p className={`text-sm tabular-nums ${valor !== null ? 'font-bold text-gray-900' : 'text-gray-400 italic'}`}>
                {valor !== null ? formatCurrency(valor) : temItens ? 'itens sem valor' : 'só o arquivo'}
              </p>
              <p className="text-xs text-gray-500">{temItens ? `${c.itens.length} ${c.itens.length === 1 ? 'item' : 'itens'} · ` : ''}Recebida em {dataBR(c.received_on)}</p>
            </>
          )}
        </div>
        {/* arquivo + prazo, pagamento e frete */}
        <div className="flex-1 min-w-0">
          {c.file ? (
            <button type="button" onClick={onVerArquivo} title={`${c.file.name}${c.file.size ? ` · ${tamanhoArquivo(c.file.size)}` : ''} — abrir o arquivo`} className="inline-flex items-center gap-1 max-w-full text-xs text-primary-700 hover:underline">
              <IconeArquivo file={c.file} /> <span className="truncate">{c.file.name}</span>
            </button>
          ) : (
            <p className="inline-flex items-center gap-1 text-xs text-gray-400"><Paperclip size={12} /> sem arquivo</p>
          )}
          {condicoes.some(([, v]) => !!v) && (
            <dl className="mt-1 space-y-0.5">
              {condicoes.filter(([, v]) => !!v).map(([rotulo, v]) => (
                <div key={rotulo} className="flex gap-1 text-xs min-w-0">
                  <dt className="text-gray-400 shrink-0">{rotulo}:</dt>
                  <dd className="text-gray-700 truncate" title={v!}>{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        {/* ações */}
        <div className="flex flex-wrap items-center gap-1 shrink-0 sm:ml-2">
          {aguardando ? (
            <button type="button" onClick={onEditar} className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors whitespace-nowrap" title="Lançar o valor, os itens ou o arquivo que o fornecedor mandou">
              <MailCheck size={13} /> Registrar resposta
            </button>
          ) : f.completa ? (
            <button type="button" onClick={onDesfazerInteira} className={botaoDesfazer} title={temItens ? 'Desfaz o fechamento de todos os itens' : 'A cotação deixa de ser a fechada'}>
              <Undo2 size={13} /> Desfazer
            </button>
          ) : (
            <button
              type="button"
              onClick={onFecharInteira}
              className={botaoFechar}
              title={temItens ? `Fecha todos os ${c.itens.length} itens com ${c.supplier_name}` : outraInteira ? `Troca a fechada (hoje ${outraInteira.supplier_name}) por esta` : 'Marcar como a cotação fechada deste setor'}
            >
              <CheckCircle2 size={13} /> Fechar com este
            </button>
          )}
          {podeAbrir && (
            <button type="button" onClick={() => setAberta((v) => !v)} className="flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100 rounded-lg" aria-expanded={aberta} title={temItens ? 'Os itens desta cotação' : 'Fechar uma parte desta cotação'}>
              {aberta ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              {temItens ? `Itens (${c.itens.length})` : c.parciais.length > 0 ? `Partes (${c.parciais.length})` : 'Partes'}
            </button>
          )}
          <button type="button" onClick={onEditar} title="Editar cotação" aria-label="Editar cotação" className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"><Pencil size={14} /></button>
          <button type="button" onClick={onExcluir} title="Excluir cotação" aria-label="Excluir cotação" className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"><Trash2 size={14} /></button>
        </div>
      </div>

      {/* as observações, na largura toda (no meio da linha ficavam espremidas) */}
      {c.notes && <p className="mt-1.5 text-xs text-gray-600 line-clamp-2" title={c.notes}><span className="text-gray-400">Obs.:</span> {c.notes}</p>}

      {/* os itens, com o fechamento item a item */}
      {aberta && temItens && (
        <div className="mt-2 rounded-lg border border-gray-200 bg-white overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-gray-50 text-[10px] uppercase tracking-wider text-gray-500">
                <th className="text-left px-3 py-1.5 font-semibold">Item</th>
                <th className="text-right px-2 py-1.5 font-semibold whitespace-nowrap hidden sm:table-cell">Qtd</th>
                <th className="text-right px-2 py-1.5 font-semibold whitespace-nowrap hidden sm:table-cell">Vl. unit.</th>
                <th className="text-right px-2 py-1.5 font-semibold whitespace-nowrap">Total</th>
                <th className="px-2 py-1.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {itensOrdenados(c).map((it) => (
                <tr key={it.id} className={it.closed_at ? 'bg-green-50' : ''}>
                  <td className="px-3 py-1.5 text-gray-800">
                    <span className="font-medium">{it.description}</span>
                    <span className="sm:hidden text-gray-500"> · {formatQtd(it.quantity) || '—'}{it.unit ? ` ${it.unit}` : ''}{it.unit_price !== null ? ` × ${formatCurrency(it.unit_price)}` : ''}</span>
                    {it.closed_at && <span className="ml-1.5 inline-flex items-center gap-0.5 text-[10px] font-medium text-green-700"><CheckCircle2 size={10} /> fechado</span>}
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-gray-600 whitespace-nowrap hidden sm:table-cell">{formatQtd(it.quantity) || '—'}{it.unit ? ` ${it.unit}` : ''}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-gray-600 whitespace-nowrap hidden sm:table-cell">{it.unit_price !== null ? formatCurrency(it.unit_price) : '—'}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums font-medium text-gray-900 whitespace-nowrap">{it.total !== null ? formatCurrency(it.total) : <span className="text-gray-400 italic font-normal">sem valor</span>}</td>
                  <td className="px-2 py-1 text-right whitespace-nowrap">
                    {it.closed_at ? (
                      <button type="button" onClick={() => onDesfazerItem(it)} className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50" title="Desfaz o fechamento deste item"><Undo2 size={11} /> Desfazer</button>
                    ) : (
                      <button type="button" onClick={() => onFecharItem(it)} className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-green-700 bg-green-50 border border-green-200 rounded-lg hover:bg-green-100" title={`Fecha "${it.description}" com ${c.supplier_name}`}><CheckCircle2 size={11} /> Fechar</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* os fechamentos parciais (cotação sem itens) */}
      {aberta && !temItens && (
        <div className="mt-2 rounded-lg border border-gray-200 bg-white p-2.5">
          {c.parciais.length === 0 ? (
            <p className="text-xs text-gray-500">Nenhuma parte fechada. Sem itens lançados, dá para fechar só uma parte desta cotação (ex.: "Bancada da cozinha — R$ 8.000") — e outra parte com outro fornecedor.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {c.parciais.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                  <span className="min-w-0 truncate text-gray-800"><CheckCircle2 size={11} className="inline text-green-700 mr-1" />{p.description}</span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span className="tabular-nums font-medium text-gray-900">{formatCurrency(p.amount)}</span>
                    <button type="button" onClick={() => onDesfazerParcial(p)} className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50" title="Desfaz este fechamento parcial"><Undo2 size={11} /> Desfazer</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {!c.closed_at && (
            <button type="button" onClick={onFecharParte} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-green-700 hover:text-green-800"><PlusCircle size={13} /> Fechar uma parte com {c.supplier_name}</button>
          )}
        </div>
      )}
    </li>
  );
};

export default CotacaoLinha;
