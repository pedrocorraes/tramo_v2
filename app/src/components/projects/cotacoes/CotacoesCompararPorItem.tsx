import React from 'react';
import { CheckCircle2, Undo2 } from 'lucide-react';
import { formatCurrency } from '../../../utils/currency.ts';
import { formatQtd, textoFechamento, fechamentoDaCotacao, totalDaCelula, type ComparacaoPorItem } from '../../../utils/cotacoes.ts';
import type { Cotacao, CotacaoItem } from '../../../types/cotacoes.ts';

// Cotações do projeto (Item 305, Bloco 43; parte E do protótipo v2): a comparação lado a lado POR ITEM. Linhas = a união dos itens de todas
// as cotações do setor no projeto (casados pela descrição normalizada); colunas = os fornecedores
// (do menor total para o maior). Em cada célula, o que aquele fornecedor cotou na linha — ou "—", quando deixou de fora;
// o menor de cada linha em verde; o item fechado marcado, com "Desfazer"; "Fechar" em cada célula aberta. No fim, o
// total de cada coluna, a soma só do que todos cotaram e o que já fechou. Componente burro: recebe a comparação pronta
// (utils/cotacoes.ts, comparacaoPorItem) e as ações; quem grava é a aba. As linhas a mais (prazo, pagamento e frete) vêm
// por `renderRodape`, com as classes desta tabela, para as duas comparações mostrarem as mesmas. A cotação aguardando
// resposta aparece como coluna ("aguardando") — dá para ver quem ainda não respondeu.

interface Props {
  comparacao: ComparacaoPorItem;
  onFecharItens: (cotacao: Cotacao, itens: CotacaoItem[], descricao: string) => void;
  onDesfazerItens: (cotacao: Cotacao, itens: CotacaoItem[]) => void;
  /** linhas a mais no fim da tabela (prazo de entrega, condição de pagamento, frete), com as classes desta tabela */
  renderRodape?: (thClassName: string, tdClassName: string) => React.ReactNode;
}

const th = 'text-left text-xs font-semibold text-gray-600 px-3 py-2 bg-gray-50 sticky left-0 z-10 align-top w-40 min-w-[9rem] max-w-[11rem] sm:w-56 sm:max-w-[16rem] border-r border-gray-100';
const td = 'px-3 py-2 text-sm text-gray-800 align-top min-w-[10rem]';
const qtdTexto = (it: CotacaoItem): string => {
  const q = formatQtd(it.quantity);
  const partes = [q ? `${q}${it.unit ? ` ${it.unit}` : ''}` : it.unit || ''];
  if (it.unit_price !== null) partes.push(`× ${formatCurrency(it.unit_price)}`);
  return partes.filter(Boolean).join(' ');
};

const CotacoesCompararPorItem: React.FC<Props> = ({ comparacao, onFecharItens, onDesfazerItens, renderRodape }) => {
  const { colunas, linhas, linhasDeTodos, somaDeTodos } = comparacao;
  const comItens = colunas.filter((c) => c.comItens);
  const totaisComValor = colunas.map((c) => c.total).filter((v): v is number => v !== null);
  const menorTotal = totaisComValor.length >= 2 ? Math.min(...totaisComValor) : null;
  const somasDeTodos = comItens.map((c) => somaDeTodos[c.cotacao.id]);
  const menorDeTodos = linhasDeTodos.length > 0 && somasDeTodos.length >= 2 ? Math.min(...somasDeTodos) : null;

  return (
    <table className="border-collapse w-full">
      <thead>
        <tr className="border-b border-gray-200">
          <th className={th}>Item</th>
          {colunas.map((col) => {
            const selo = textoFechamento(fechamentoDaCotacao(col.cotacao), formatCurrency);
            return (
              <th key={col.cotacao.id} className="px-3 py-2 text-left align-top min-w-[10rem]">
                <p className="text-sm font-bold text-gray-900">{col.cotacao.supplier_name}</p>
                <p className="text-[11px] font-normal text-gray-500 mt-0.5">
                  {col.aguardando ? <span className="text-amber-800">aguardando resposta</span> : col.comItens ? `${col.linhasCotadas} de ${linhas.length} ${linhas.length === 1 ? 'item' : 'itens'}` : 'só o total — sem itens'}
                </p>
                {selo && <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded bg-green-100 text-green-800"><CheckCircle2 size={11} /> {selo}</span>}
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {linhas.map((l) => (
          <tr key={l.chave}>
            <th scope="row" className={th}>
              <span className="block text-sm font-medium text-gray-900 break-words">{l.descricao}</span>
            </th>
            {colunas.map((col) => {
              const c = col.cotacao;
              if (col.aguardando) {
                return <td key={c.id} className={`${td} text-xs text-amber-800 italic`}>aguardando</td>;
              }
              if (!col.comItens) {
                return <td key={c.id} className={`${td} text-xs text-gray-400 italic`}>sem itens</td>;
              }
              const itens = l.celulas[c.id] ?? [];
              if (itens.length === 0) {
                return <td key={c.id} className={`${td} text-gray-400`} title={`${c.supplier_name} não cotou este item`}><span aria-hidden="true">—</span><span className="sr-only">não cotou</span></td>;
              }
              const total = totalDaCelula(itens);
              const fechado = itens.some((i) => !!i.closed_at);
              const ehMenor = l.menores.includes(c.id);
              return (
                <td key={c.id} className={`${td} ${fechado ? 'bg-green-100 ring-2 ring-inset ring-green-500' : ehMenor ? 'bg-green-50' : ''}`}>
                  <span className={`block tabular-nums ${total === null ? 'italic text-gray-400' : ehMenor ? 'font-bold text-green-800' : 'font-semibold text-gray-900'}`}>
                    {total === null ? 'sem valor' : formatCurrency(total)}
                  </span>
                  {itens.length === 1 ? (
                    qtdTexto(itens[0]) && <span className="block text-[11px] text-gray-500 tabular-nums">{qtdTexto(itens[0])}</span>
                  ) : (
                    <span className="block text-[11px] text-gray-500">{itens.length} linhas com esta descrição (somadas)</span>
                  )}
                  <span className="flex flex-wrap items-center gap-1 mt-1">
                    {ehMenor && !fechado && <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-green-100 text-green-800">menor</span>}
                    {fechado ? (
                      <>
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-green-800"><CheckCircle2 size={11} /> fechado</span>
                        <button type="button" onClick={() => onDesfazerItens(c, itens.filter((i) => !!i.closed_at))} className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] font-medium text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50" title={`Desfaz o fechamento de "${l.descricao}" com ${c.supplier_name}`}><Undo2 size={10} /> Desfazer</button>
                      </>
                    ) : (
                      <button type="button" onClick={() => onFecharItens(c, itens, l.descricao)} className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] font-medium text-green-700 bg-green-50 border border-green-200 rounded hover:bg-green-100" title={`Fecha "${l.descricao}" com ${c.supplier_name}`}><CheckCircle2 size={10} /> Fechar</button>
                    )}
                  </span>
                </td>
              );
            })}
          </tr>
        ))}

        {/* os totais */}
        <tr className="border-t-2 border-gray-200">
          <th scope="row" className={th}>Total da cotação</th>
          {colunas.map((col) => (
            <td key={col.cotacao.id} className={`${td} ${menorTotal !== null && col.total === menorTotal ? 'bg-green-50' : ''}`}>
              <span className={`block tabular-nums ${col.total === null ? 'italic text-gray-400' : 'text-base font-bold text-gray-900'}`}>{col.total === null ? (col.aguardando ? 'sem resposta' : 'sem valor') : formatCurrency(col.total)}</span>
              {!col.aguardando && <span className="block text-[11px] text-gray-500">{col.comItens ? `soma de ${col.cotacao.itens.length} ${col.cotacao.itens.length === 1 ? 'item' : 'itens'}` : col.total === null ? 'só o arquivo' : 'o valor digitado'}</span>}
            </td>
          ))}
        </tr>
        {linhasDeTodos.length > 0 && comItens.length >= 2 && (
          <tr>
            <th scope="row" className={th}>
              <span className="block">Só o que todos cotaram</span>
              <span className="block text-[11px] font-normal text-gray-500">{linhasDeTodos.length} de {linhas.length} {linhas.length === 1 ? 'item' : 'itens'} — a comparação justa</span>
            </th>
            {colunas.map((col) => (
              col.comItens ? (
                <td key={col.cotacao.id} className={`${td} ${menorDeTodos !== null && somaDeTodos[col.cotacao.id] === menorDeTodos ? 'bg-green-50' : ''}`}>
                  <span className={`tabular-nums font-semibold ${menorDeTodos !== null && somaDeTodos[col.cotacao.id] === menorDeTodos ? 'text-green-800' : 'text-gray-900'}`}>{formatCurrency(somaDeTodos[col.cotacao.id])}</span>
                </td>
              ) : (
                <td key={col.cotacao.id} className={`${td} text-xs text-gray-400 italic`}>—</td>
              )
            ))}
          </tr>
        )}
        <tr>
          <th scope="row" className={th}>Já fechado com este</th>
          {colunas.map((col) => (
            <td key={col.cotacao.id} className={td}>
              {col.fechado > 0 ? <span className="tabular-nums font-semibold text-green-800">{formatCurrency(col.fechado)}</span> : <span className="text-gray-400">—</span>}
            </td>
          ))}
        </tr>
        {renderRodape?.(th, td)}
      </tbody>
    </table>
  );
};

export default CotacoesCompararPorItem;
