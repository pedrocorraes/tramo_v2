import React, { useEffect, useMemo, useState } from 'react';
import { X, Scale, CheckCircle2, Undo2, Paperclip, ListOrdered, Rows3, Hourglass } from 'lucide-react';
import { formatCurrency } from '../../../utils/currency.ts';
import { comparacaoPorItem, dataBR, diferencaParaMenor, fechamentoDaCotacao, menorCotacao, ordenarParaComparar, situacaoCotacao, textoFechamento, textoPedidoHa, valorCotacao } from '../../../utils/cotacoes.ts';
import type { Cotacao, CotacaoItem, CotacaoSetor } from '../../../types/cotacoes.ts';
import CotacoesCompararPorItem from './CotacoesCompararPorItem.tsx';
import CotacoesCompararCondicoes from './CotacoesCompararCondicoes.tsx';

// Cotações do projeto (Item 305, Bloco 43): a comparação LADO A LADO das cotações de um setor do projeto, de dois jeitos (a
// escolha no topo da janela):
//   • POR ITEM (parte E; abre assim quando alguma cotação tem itens): uma linha por item — a união dos itens de todas as
//     cotações, casados pela descrição normalizada —, uma
//     coluna por fornecedor, o menor de cada linha em verde, "—" para quem deixou de fora, o fechado marcado, "Fechar"
//     em cada célula, e no fim o total, a soma só do que todos cotaram e o que já fechou (CotacoesCompararPorItem);
//   • POR COTAÇÃO (o total): uma coluna por fornecedor e as linhas Valor, Diferença para a menor, Situação (aguardando
//     resposta / recebida em), Arquivo, Observações, Prazo de entrega, Condição de pagamento, Frete e "Fechar com este".
// As linhas de prazo, pagamento e frete (decisão 18) entram no fim das duas. Sem validade (decisão 12).
// No celular a tabela rola na horizontal dentro da janela (a primeira coluna fica parada).

type Visao = 'item' | 'cotacao';

interface Props {
  isOpen: boolean;
  setor: CotacaoSetor | null;
  cotacoes: Cotacao[];
  onClose: () => void;
  onFechar: (cotacao: Cotacao) => void;
  onDesfazer: (cotacao: Cotacao) => void;
  onFecharItens: (cotacao: Cotacao, itens: CotacaoItem[], descricao: string) => void;
  onDesfazerItens: (cotacao: Cotacao, itens: CotacaoItem[]) => void;
}

const botaoVisao = (ativo: boolean) =>
  `flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${ativo ? 'bg-white text-gray-900 shadow-sm border border-gray-200' : 'text-gray-500 hover:text-gray-800'}`;

const CotacoesCompararModal: React.FC<Props> = ({ isOpen, setor, cotacoes, onClose, onFechar, onDesfazer, onFecharItens, onDesfazerItens }) => {
  const temItens = cotacoes.some((c) => c.itens.length > 0);
  const [visao, setVisao] = useState<Visao>('item');
  const setorId = setor?.id ?? null;
  // ao abrir (ou trocar de setor): por item quando há itens; senão por cotação
  useEffect(() => { if (isOpen) setVisao(temItens ? 'item' : 'cotacao'); }, [isOpen, setorId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen, onClose]);
  const porItem = useMemo(() => (setor ? comparacaoPorItem(setor, cotacoes) : null), [setor, cotacoes]);

  if (!isOpen || !setor || !porItem) return null;
  const ordenadas = ordenarParaComparar(cotacoes);
  const menor = menorCotacao(cotacoes);
  const th = 'text-left text-xs font-semibold uppercase tracking-wider text-gray-500 px-3 py-2 whitespace-nowrap bg-gray-50 sticky left-0 z-10';
  const td = 'px-3 py-2 text-sm text-gray-800 align-top min-w-[12rem]';

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[9999] p-2 sm:p-4" onClick={onClose}>
      <div className="bg-white border border-gray-200 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 bg-primary-50 rounded-lg text-primary-600 shrink-0"><Scale size={18} /></div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-gray-800 truncate">Comparar cotações · {setor.name}</h2>
              <p className="text-xs text-gray-400">{ordenadas.length} cotações · {visao === 'item' ? 'o menor de cada item em verde' : 'a de menor valor em verde'}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-all"><X size={18} /></button>
        </div>

        <div className="px-5 py-2 border-b border-gray-100 shrink-0 flex flex-wrap items-center gap-2">
          <div className="inline-flex p-0.5 bg-gray-100 rounded-lg" role="group" aria-label="Como comparar">
            <button type="button" onClick={() => setVisao('item')} aria-pressed={visao === 'item'} className={botaoVisao(visao === 'item')}><ListOrdered size={13} /> Por item</button>
            <button type="button" onClick={() => setVisao('cotacao')} aria-pressed={visao === 'cotacao'} className={botaoVisao(visao === 'cotacao')}><Rows3 size={13} /> Por cotação (o total)</button>
          </div>
          {visao === 'item' && !porItem.temItens && (
            <p className="text-xs text-gray-500">Nenhuma cotação deste setor tem itens. Lance os itens na cotação (ou cole de uma planilha) para comparar item a item.</p>
          )}
        </div>

        <div className="flex-1 overflow-auto">
          {visao === 'item' ? (
            <CotacoesCompararPorItem
              comparacao={porItem}
              onFecharItens={onFecharItens}
              onDesfazerItens={onDesfazerItens}
              renderRodape={(thClassName, tdClassName) => <CotacoesCompararCondicoes cotacoes={porItem.colunas.map((c) => c.cotacao)} thClassName={thClassName} tdClassName={tdClassName} />}
            />
          ) : (
          <table className="border-collapse w-full">
            <thead>
              <tr className="border-b border-gray-200">
                <th className={th}>Fornecedor</th>
                {ordenadas.map((c) => {
                  const ehMenor = !!menor && menor.id === c.id && cotacoes.filter((x) => valorCotacao(x) !== null).length > 1;
                  const selo = textoFechamento(fechamentoDaCotacao(c), formatCurrency);
                  return (
                    <th key={c.id} className={`px-3 py-2 text-left align-top min-w-[12rem] ${ehMenor ? 'bg-green-50' : ''}`}>
                      <p className="text-sm font-bold text-gray-900">{c.supplier_name}</p>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {selo && <span className="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded bg-green-100 text-green-800"><CheckCircle2 size={11} /> {selo}</span>}
                        {ehMenor && <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-green-100 text-green-800">menor valor</span>}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              <tr>
                <th className={th}>Valor</th>
                {ordenadas.map((c) => (
                  <td key={c.id} className={`${td} ${menor && menor.id === c.id ? 'bg-green-50' : ''}`}>
                    <span className={`tabular-nums ${valorCotacao(c) !== null ? 'text-base font-bold text-gray-900' : 'italic text-gray-400'}`}>{valorCotacao(c) !== null ? formatCurrency(valorCotacao(c)!) : situacaoCotacao(c) === 'aguardando' ? 'sem resposta' : 'só o arquivo'}</span>
                    {c.itens.length > 0 && <span className="block text-xs text-gray-500">soma de {c.itens.length} {c.itens.length === 1 ? 'item' : 'itens'}</span>}
                  </td>
                ))}
              </tr>
              <tr>
                <th className={th}>Diferença para a menor</th>
                {ordenadas.map((c) => {
                  const d = diferencaParaMenor(c, menor);
                  return (
                    <td key={c.id} className={`${td} ${menor && menor.id === c.id ? 'bg-green-50' : ''}`}>
                      {d === null ? <span className="text-gray-400">—</span> : d.valor === 0 ? <span className="text-green-700 font-medium">é a menor</span> : (
                        <span className="tabular-nums text-gray-700">+ {formatCurrency(d.valor)} <span className="text-xs text-gray-500">({d.pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} %)</span></span>
                      )}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <th className={th}>Situação</th>
                {ordenadas.map((c) => (
                  <td key={c.id} className={`${td} text-xs`}>
                    {situacaoCotacao(c) === 'aguardando' ? (
                      <span className="inline-flex items-start gap-1 text-amber-800 font-medium"><Hourglass size={12} className="shrink-0 mt-0.5" /> Aguardando resposta · {textoPedidoHa(c.requested_on)}</span>
                    ) : (
                      <span className="text-gray-700">Recebida em {dataBR(c.received_on)}{c.requested_on ? <span className="text-gray-400"> · pedida em {dataBR(c.requested_on)}</span> : null}</span>
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <th className={th}>Arquivo</th>
                {ordenadas.map((c) => (
                  <td key={c.id} className={td}>
                    {c.file ? <span className="inline-flex items-center gap-1 text-primary-700"><Paperclip size={13} /> <span className="break-all">{c.file.name}</span></span> : <span className="text-gray-400">sem arquivo</span>}
                  </td>
                ))}
              </tr>
              <tr>
                <th className={th}>Observações</th>
                {ordenadas.map((c) => <td key={c.id} className={`${td} text-xs text-gray-600 whitespace-pre-wrap`}>{c.notes || <span className="text-gray-400 italic">—</span>}</td>)}
              </tr>
              <CotacoesCompararCondicoes cotacoes={ordenadas} thClassName={th} tdClassName={td} />
              <tr>
                <th className={th}>Fechar</th>
                {ordenadas.map((c) => (
                  <td key={c.id} className={td}>
                    {situacaoCotacao(c) === 'aguardando' ? (
                      <span className="text-xs text-amber-800">aguardando resposta</span>
                    ) : fechamentoDaCotacao(c).completa ? (
                      <button type="button" onClick={() => onDesfazer(c)} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"><Undo2 size={13} /> Desfazer</button>
                    ) : (
                      <button type="button" onClick={() => onFechar(c)} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-green-700 bg-green-50 border border-green-200 rounded-lg hover:bg-green-100 whitespace-nowrap"><CheckCircle2 size={13} /> Fechar com este</button>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
          )}
        </div>

        <div className="px-5 py-3 border-t border-gray-100 bg-gray-50/50 text-xs text-gray-500 shrink-0">
          {visao === 'item'
            ? 'Os itens casam pela descrição, sem acento, maiúsculas nem espaços a mais ("Painel TV" = "painel  tv"). Descrições diferentes ficam em linhas separadas — acerte a descrição na cotação para casar.'
            : 'Com itens lançados, o valor de cada cotação é a soma deles; sem itens, o valor digitado.'}
        </div>
      </div>
    </div>
  );
};

export default CotacoesCompararModal;
