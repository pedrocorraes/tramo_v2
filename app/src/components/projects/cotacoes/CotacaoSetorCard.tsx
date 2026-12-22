import React from 'react';
import { Plus, Scale, EyeOff, CheckCircle2, Tag, CircleDot } from 'lucide-react';
import { formatCurrency } from '../../../utils/currency.ts';
import { fechamentoDaCotacao, menorCotacao, situacaoCotacao, valorCotacao, type FechamentoSetor } from '../../../utils/cotacoes.ts';
import type { Cotacao, CotacaoFechamentoParcial, CotacaoItem, CotacaoSetor } from '../../../types/cotacoes.ts';
import CotacaoLinha from './CotacaoLinha.tsx';

// Cotações do projeto (Item 305, Bloco 43): o cartão de UM setor da lista do escritório (Marcenaria/Modulado…) com as
// cotações do projeto nele. Componente burro: recebe o setor, as cotações dele, o fechamento do setor (utils/cotacoes.ts) e
// as ações; quem grava é a aba. O cabeçalho diz o estado do setor — A fechar / Fechado em parte / Fechado — e o total fechado
// nele, com qualquer fornecedor (inteira, por item ou em partes). "Ocultar" tira o setor só deste projeto (decisão 3 de
// 12/11; o setor com cotação não se oculta — a aba explica). Renomear e tirar da lista: em Processos e Templates › Cotações.

interface Props {
  setor: CotacaoSetor;
  cotacoes: Cotacao[];
  fechamento: FechamentoSetor;
  onNovaCotacao: () => void;
  onEditarCotacao: (cotacao: Cotacao) => void;
  onExcluirCotacao: (cotacao: Cotacao) => void;
  onComparar: () => void;
  onFecharInteira: (cotacao: Cotacao) => void;
  onDesfazerInteira: (cotacao: Cotacao) => void;
  onFecharItem: (cotacao: Cotacao, item: CotacaoItem) => void;
  onDesfazerItem: (cotacao: Cotacao, item: CotacaoItem) => void;
  onFecharParte: (cotacao: Cotacao) => void;
  onDesfazerParcial: (cotacao: Cotacao, parcial: CotacaoFechamentoParcial) => void;
  onOcultar: () => void;
  /** abre a prévia local da imagem (só nesta sessão) */
  onVerArquivo: (cotacao: Cotacao) => void;
}

const CotacaoSetorCard: React.FC<Props> = ({
  setor, cotacoes, fechamento, onNovaCotacao, onEditarCotacao, onExcluirCotacao, onComparar, onFecharInteira, onDesfazerInteira,
  onFecharItem, onDesfazerItem, onFecharParte, onDesfazerParcial, onOcultar, onVerArquivo,
}) => {
  const menor = menorCotacao(cotacoes);
  const comValores = cotacoes.filter((c) => valorCotacao(c) !== null).length;
  const inteira = cotacoes.find((c) => c.itens.length === 0 && !!c.closed_at) ?? null;
  const aguardando = cotacoes.filter((c) => situacaoCotacao(c) === 'aguardando').length;
  const ordenadas = [...cotacoes].sort((a, b) => {
    // as com fechamento em cima; as aguardando resposta no fim; depois por valor (sem valor por último); empate pelo fornecedor
    const af = fechamentoDaCotacao(a).tipo !== 'nenhum';
    const bf = fechamentoDaCotacao(b).tipo !== 'nenhum';
    if (af !== bf) return af ? -1 : 1;
    const aa = situacaoCotacao(a) === 'aguardando';
    const ba = situacaoCotacao(b) === 'aguardando';
    if (aa !== ba) return aa ? 1 : -1;
    const av = valorCotacao(a) ?? Number.POSITIVE_INFINITY;
    const bv = valorCotacao(b) ?? Number.POSITIVE_INFINITY;
    if (av !== bv) return av - bv;
    return a.supplier_name.localeCompare(b.supplier_name, 'pt-BR');
  });
  const fornecedoresFechados = fechamento.cotacoes.map((c) => c.supplier_name);

  return (
    <div className={`bg-white rounded-xl border shadow-sm overflow-hidden ${fechamento.estado !== 'aberto' ? 'border-green-200' : 'border-gray-200'}`}>
      {/* cabeçalho do setor */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-gray-100 bg-gray-50/50">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Tag size={16} className="text-primary-500 shrink-0" />
          <h3 className="text-base font-semibold text-gray-900 truncate" title={setor.name}>{setor.name}</h3>
          <span className="text-xs text-gray-400 shrink-0">{cotacoes.length} {cotacoes.length === 1 ? 'cotação' : 'cotações'}{aguardando > 0 ? ` · ${aguardando} aguardando` : ''}</span>
          {fechamento.estado === 'fechado' ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200 max-w-full sm:whitespace-nowrap" title={fornecedoresFechados.join(', ')}>
              <CheckCircle2 size={12} /> Fechado · {fornecedoresFechados.length === 1 ? fornecedoresFechados[0] : `${fornecedoresFechados.length} fornecedores`}{fechamento.total > 0 ? ` · ${formatCurrency(fechamento.total)}` : ''}
            </span>
          ) : fechamento.estado === 'parcial' ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200 max-w-full sm:whitespace-nowrap" title={fornecedoresFechados.join(', ')}>
              <CircleDot size={12} /> Fechado em parte · {formatCurrency(fechamento.total)}
            </span>
          ) : (
            <span className="inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">A fechar</span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
          <button
            type="button"
            onClick={onComparar}
            disabled={cotacoes.length < 2}
            title={cotacoes.length < 2 ? 'Comparar precisa de pelo menos duas cotações' : 'Comparar as cotações lado a lado'}
            aria-label={`Comparar as cotações de ${setor.name}`}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Scale size={14} /> <span className="hidden sm:inline">Comparar</span>
          </button>
          <button type="button" onClick={onNovaCotacao} title={`Nova cotação em ${setor.name}`} aria-label={`Nova cotação em ${setor.name}`} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 transition-colors">
            <Plus size={14} /> <span className="hidden sm:inline">Cotação</span>
          </button>
          <button
            type="button"
            onClick={onOcultar}
            title={cotacoes.length > 0 ? 'Setor com cotação não se oculta' : 'Ocultar neste projeto (o projeto não precisa deste setor)'}
            aria-label={`Ocultar ${setor.name} neste projeto`}
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <EyeOff size={14} />
          </button>
        </div>
      </div>

      {/* as cotações */}
      {ordenadas.length === 0 ? (
        <div className="px-5 py-6 text-sm text-gray-400 text-center">
          Nenhuma cotação ainda — registre o pedido feito ao fornecedor (fica "Aguardando resposta") ou lance a resposta: o valor, os itens cotados, o arquivo recebido, ou tudo isso. Se este projeto não precisa deste setor, oculte-o.
        </div>
      ) : (
        <ul className="divide-y divide-gray-100">
          {ordenadas.map((c) => (
            <CotacaoLinha
              key={c.id}
              cotacao={c}
              ehMenor={!!menor && menor.id === c.id && comValores > 1}
              outraInteira={inteira && inteira.id !== c.id ? inteira : null}
              onEditar={() => onEditarCotacao(c)}
              onExcluir={() => onExcluirCotacao(c)}
              onFecharInteira={() => onFecharInteira(c)}
              onDesfazerInteira={() => onDesfazerInteira(c)}
              onFecharItem={(it) => onFecharItem(c, it)}
              onDesfazerItem={(it) => onDesfazerItem(c, it)}
              onFecharParte={() => onFecharParte(c)}
              onDesfazerParcial={(p) => onDesfazerParcial(c, p)}
              onVerArquivo={() => onVerArquivo(c)}
            />
          ))}
        </ul>
      )}
    </div>
  );
};

export default CotacaoSetorCard;
