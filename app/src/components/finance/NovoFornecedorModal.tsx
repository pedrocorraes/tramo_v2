import React from 'react';
import { X } from 'lucide-react';
import NovoFornecedorForm from '../projects/cotacoes/NovoFornecedorForm.tsx';

// O fornecedor único no Financeiro (decisão do Pedro, 13/11/2026): o atalho "+ Novo fornecedor" da Despesa (e da
// programação) numa categoria vinculada a fornecedor — o mesmo formulário curto das Cotações (nome, telefone e tipos; o resto
// se completa depois no cadastro), numa janela. Componente burro: quem cria é a tela (onCriar) e devolve se criou.

interface Props {
  isOpen: boolean;
  nomeInicial: string;
  /** os nomes da lista de setores do escritório (os tipos do fornecedor) */
  sugestoes: string[];
  onCriar: (dados: { name: string; tipos: string[]; telefone: string | null }) => Promise<boolean>;
  onFechar: () => void;
}

const NovoFornecedorModal: React.FC<Props> = ({ isOpen, nomeInicial, sugestoes, onCriar, onFechar }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="w-full max-w-lg rounded-xl bg-white shadow-xl" role="dialog" aria-modal="true" aria-label="Novo fornecedor">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3">
          <h2 className="text-base font-semibold text-gray-900">Novo fornecedor</h2>
          <button type="button" onClick={onFechar} className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600" aria-label="Fechar">
            <X size={18} />
          </button>
        </div>
        <div className="p-5">
          <NovoFornecedorForm setorNome="" sugestoes={sugestoes} nomeInicial={nomeInicial} onCriar={onCriar} onCancelar={onFechar} />
        </div>
      </div>
    </div>
  );
};

export default NovoFornecedorModal;
