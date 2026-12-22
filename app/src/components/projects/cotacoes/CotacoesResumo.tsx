import React from 'react';
import { CheckCircle2, Hourglass, Calculator } from 'lucide-react';
import { formatCurrency } from '../../../utils/currency.ts';
import type { ResumoQuadro } from '../../../utils/cotacoes.ts';

// Cotações do projeto (Item 305, Bloco 43): o topo com os totais. Só recebe o resumo pronto (utils/cotacoes.ts, resumoQuadro).
// Três cartões: o Total fechado (tudo o que fechou no projeto — inteiras com valor + itens fechados + fechamentos
// parciais, com qualquer fornecedor; separado do Valor Contratado — decisão 10), os setores a fechar (com os nomes dos que
// faltam, os fechados em parte e as cotações aguardando resposta) e a Estimativa (o fechado + o menor valor de cada setor
// ainda aberto + nos fechados em parte por item, o menor de cada item que falta). Só os setores visíveis do projeto: o
// oculto não conta; o visível sem fechamento (com ou sem cotação) conta como pendente (decisão 3 de 12/11).

interface Props {
  resumo: ResumoQuadro;
}

const CotacoesResumo: React.FC<Props> = ({ resumo }) => {
  const aFechar = resumo.setoresAFechar.map((x) => (x.estado === 'parcial' ? `${x.setor.name} (em parte)` : x.setor.name));
  const foraDaEstimativa = [
    resumo.setoresAbertosSemValor > 0 ? `${resumo.setoresAbertosSemValor} ${resumo.setoresAbertosSemValor === 1 ? 'setor aberto' : 'setores abertos'} sem valor` : null,
    resumo.itensAbertosSemValor > 0 ? `${resumo.itensAbertosSemValor} ${resumo.itensAbertosSemValor === 1 ? 'item' : 'itens'} que ninguém cotou` : null,
    resumo.setoresEmParteSemItens > 0 ? `o que falta em ${resumo.setoresEmParteSemItens} ${resumo.setoresEmParteSemItens === 1 ? 'setor fechado em partes' : 'setores fechados em partes'}` : null,
  ].filter((x): x is string => !!x);
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 flex items-center gap-1.5"><CheckCircle2 size={14} className="text-green-600" /> Total fechado</p>
        <p className="text-2xl font-bold text-gray-900 mt-1 tabular-nums">{formatCurrency(resumo.totalFechado)}</p>
        <p className="text-xs text-gray-500 mt-1">
          {resumo.setoresFechados === 0 && resumo.setoresParciais === 0
            ? 'Nenhum fechamento ainda.'
            : `${resumo.setoresFechados} ${resumo.setoresFechados === 1 ? 'setor fechado' : 'setores fechados'}${resumo.setoresParciais > 0 ? ` · ${resumo.setoresParciais} em parte` : ''}${resumo.fechadasSemValor > 0 ? ` · ${resumo.fechadasSemValor} sem valor digitado (fora da soma)` : ''}`}
        </p>
      </div>
      <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 flex items-center gap-1.5"><Hourglass size={14} className="text-amber-600" /> A fechar</p>
        <p className="text-2xl font-bold text-gray-900 mt-1 tabular-nums">
          {aFechar.length} <span className="text-base font-medium text-gray-500">de {resumo.setoresTotal}</span>
        </p>
        <p className="text-xs text-gray-500 mt-1 truncate" title={aFechar.join(', ')}>
          {aFechar.length === 0 ? (resumo.setoresTotal === 0 ? 'Nenhum setor visível neste projeto.' : 'Todos os setores estão fechados.') : aFechar.join(' · ')}
        </p>
        {resumo.aguardando > 0 && (
          <p className="text-xs text-amber-800 mt-0.5">{resumo.aguardando} {resumo.aguardando === 1 ? 'cotação aguardando resposta' : 'cotações aguardando resposta'}</p>
        )}
      </div>
      <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 flex items-center gap-1.5"><Calculator size={14} className="text-primary-600" /> Estimativa</p>
        <p className="text-2xl font-bold text-gray-900 mt-1 tabular-nums">{resumo.estimativaMenor === null ? '—' : formatCurrency(resumo.estimativaMenor)}</p>
        <p className="text-xs text-gray-500 mt-1">
          O fechado + o menor valor de cada setor aberto{resumo.setoresParciais > 0 ? ' e, nos fechados em parte, o menor de cada item que falta' : ''}.
        </p>
        {foraDaEstimativa.length > 0 && <p className="text-xs text-gray-400 mt-0.5">Fora da conta: {foraDaEstimativa.join(' · ')}.</p>}
      </div>
    </div>
  );
};

export default CotacoesResumo;
