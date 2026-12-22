import React from 'react';
import { X, Loader2 } from 'lucide-react';
import type { ResumoFornecedorProjeto } from '../../services/lancamentoService.ts';
import { formatCurrency } from '../../utils/currency.ts';

// Item 305 (o fornecedor único no Financeiro, 13/11/2026, f): a ficha do fornecedor — o que o escritório pagou e ainda vai
// pagar (despesas) e o que recebeu e ainda vai receber de comissão (receitas da categoria vinculada), por projeto. Só
// consulta; só o Titular e os Sócios-administradores (quem lê o Financeiro). Componente burro: a página lê e passa.

interface Props {
  isOpen: boolean;
  fornecedorNome: string;
  linhas: ResumoFornecedorProjeto[];
  carregando: boolean;
  erro: string | null;
  onClose: () => void;
}

const FornecedorResumoModal: React.FC<Props> = ({ isOpen, fornecedorNome, linhas, carregando, erro, onClose }) => {
  if (!isOpen) return null;
  const total = linhas.reduce((t, l) => ({ pago: t.pago + l.pago, aPagar: t.aPagar + l.aPagar, recebido: t.recebido + l.recebido, aReceber: t.aReceber + l.aReceber }), { pago: 0, aPagar: 0, recebido: 0, aReceber: 0 });
  const valor = (v: number) => (v ? formatCurrency(v) : '—');
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-full max-w-3xl rounded-xl bg-white shadow-xl" role="dialog" aria-modal="true" aria-label={`O financeiro de ${fornecedorNome}`}>
        <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-5 py-3">
          <div>
            <h2 className="text-base font-semibold text-gray-900">{fornecedorNome}</h2>
            <p className="text-xs text-gray-500">O que o escritório pagou e o que recebeu de comissão, por projeto (os lançamentos com este fornecedor).</p>
          </div>
          <button type="button" onClick={onClose} className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600" aria-label="Fechar">
            <X size={18} />
          </button>
        </div>
        <div className="max-h-[70vh] overflow-auto p-5">
          {carregando ? (
            <div className="flex items-center justify-center py-10 text-sm text-gray-500"><Loader2 size={18} className="mr-2 animate-spin" /> Lendo os lançamentos…</div>
          ) : erro ? (
            <p className="py-6 text-center text-sm text-red-600">{erro}</p>
          ) : linhas.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-500">Nenhum lançamento com este fornecedor ainda.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500">
                  <th className="py-2 pr-3 text-left font-semibold">Projeto</th>
                  <th className="px-3 py-2 text-right font-semibold" title="Despesas pagas a este fornecedor">Pago</th>
                  <th className="px-3 py-2 text-right font-semibold" title="Despesas pendentes">A pagar</th>
                  <th className="px-3 py-2 text-right font-semibold" title="Comissões recebidas deste fornecedor">Comissão recebida</th>
                  <th className="py-2 pl-3 text-right font-semibold" title="Comissões pendentes">A receber</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((l) => (
                  <tr key={l.projetoId || l.projetoNome} className="border-b border-gray-100">
                    <td className={`py-2 pr-3 ${l.projetoId ? 'text-gray-900' : 'italic text-gray-500'}`}>{l.projetoNome}</td>
                    <td className={`px-3 py-2 text-right ${l.pago ? 'text-red-600' : 'text-gray-400'}`}>{valor(l.pago)}</td>
                    <td className={`px-3 py-2 text-right ${l.aPagar ? 'text-gray-600' : 'text-gray-400'}`}>{valor(l.aPagar)}</td>
                    <td className={`px-3 py-2 text-right ${l.recebido ? 'text-green-600' : 'text-gray-400'}`}>{valor(l.recebido)}</td>
                    <td className={`py-2 pl-3 text-right ${l.aReceber ? 'text-gray-600' : 'text-gray-400'}`}>{valor(l.aReceber)}</td>
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td className="py-2 pr-3 text-gray-900">Total</td>
                  <td className={`px-3 py-2 text-right ${total.pago ? 'text-red-600' : 'text-gray-400'}`}>{valor(total.pago)}</td>
                  <td className="px-3 py-2 text-right text-gray-700">{valor(total.aPagar)}</td>
                  <td className={`px-3 py-2 text-right ${total.recebido ? 'text-green-600' : 'text-gray-400'}`}>{valor(total.recebido)}</td>
                  <td className="py-2 pl-3 text-right text-gray-700">{valor(total.aReceber)}</td>
                </tr>
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

export default FornecedorResumoModal;
