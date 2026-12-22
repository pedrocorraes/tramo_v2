import React from 'react';
import { Repeat, Trash2 } from 'lucide-react';
import type { ProgramacaoResumo } from '../../services/lancamentoPrevistoService.ts';
import type { Categoria } from '../../services/categoryService.ts';
import { formatCurrency } from '../../utils/currency.ts';
import { situacaoProgramacao, SITUACAO_LABEL, resumoLancamentosProgramacao, type SituacaoProgramacao } from '../../utils/programacaoSituacao.ts';

// Item 299 (D5): a lista "Programações" do Orçamento — as regras que geram os lançamentos programados, ativas e
// encerradas, com quantos lançamentos pagos e pendentes cada uma tem. É o único lugar em que aparece uma programação
// sem lançamento. O "Excluir programação" é decidido pela página (a regra está em lancamentoPrevistoService).

interface ProgramacoesListProps {
  tipo: 'receita' | 'despesa';
  programacoes: ProgramacaoResumo[];
  categorias: Categoria[];
  loadFailed: boolean;
  onExcluir: (programacao: ProgramacaoResumo) => void;
}

/** "Raiz › … › Item" da categoria da programação */
const caminhoCategoria = (id: string | null | undefined, categorias: Categoria[]): string => {
  const nomes: string[] = [];
  let atual = categorias.find((c) => c.id === id);
  for (let i = 0; atual && i < 5; i++) {
    nomes.unshift(atual.name);
    const paiId = atual.parent_id;
    atual = paiId ? categorias.find((c) => c.id === paiId) : undefined;
  }
  return nomes.length ? nomes.join(' › ') : 'Sem categoria';
};

const mesAno = (iso: string | null | undefined): string => (iso ? `${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

const regra = (p: ProgramacaoResumo): string =>
  p.recorrente
    ? `Recorrente · dia ${p.dia_vencimento} · desde ${mesAno(p.data_inicio)}`
    : `Parcelado em ${p.parcelas ?? '?'}× · dia ${p.dia_vencimento} · desde ${mesAno(p.data_inicio)}`;

// Item 301 (parte 2): cor da situação
const SITUACAO_CLASSE: Record<SituacaoProgramacao, string> = {
  em_andamento: 'bg-emerald-100 text-emerald-800',
  concluida: 'bg-primary-100 text-primary-800',
  encerrada: 'bg-gray-100 text-gray-600',
};

const ProgramacoesList: React.FC<ProgramacoesListProps> = ({ tipo, programacoes, categorias, loadFailed, onExcluir }) => {
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6">
      <div className="flex items-center gap-3 mb-4">
        <Repeat size={24} className={tipo === 'receita' ? 'text-green-600' : 'text-red-600'} />
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Programações</h2>
          <p className="text-sm text-gray-600">As regras que geram os lançamentos programados — em andamento, concluídas e encerradas</p>
        </div>
      </div>
      {loadFailed ? (
        <p className="text-sm text-gray-500">Não foi possível carregar as programações.</p>
      ) : programacoes.length === 0 ? (
        <p className="text-sm text-gray-500">Nenhuma programação de {tipo === 'receita' ? 'receitas' : 'despesas'}.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border border-gray-200 rounded-lg overflow-hidden">
            <thead>
              <tr className="bg-gray-100">
                <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Programação</th>
                <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Categoria</th>
                <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Valor</th>
                <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Situação</th>
                <th className="px-4 py-3 text-left text-sm font-semibold text-gray-700">Lançamentos</th>
                <th className="px-4 py-3" aria-label="Ações" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {programacoes.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <p className="text-sm font-medium text-gray-900">{p.item}</p>
                    <p className="text-xs text-gray-500">{regra(p)}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-600">{caminhoCategoria(p.categoria_id, categorias)}</td>
                  <td className="px-4 py-3 text-sm font-medium text-gray-900 whitespace-nowrap">{formatCurrency(p.valor_previsto)}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${SITUACAO_CLASSE[situacaoProgramacao(p)]}`}>
                      {SITUACAO_LABEL[situacaoProgramacao(p)]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-600 whitespace-nowrap">
                    {resumoLancamentosProgramacao(p, tipo)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => onExcluir(p)}
                      className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      title="Excluir programação"
                      aria-label={`Excluir a programação ${p.item}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default ProgramacoesList;
