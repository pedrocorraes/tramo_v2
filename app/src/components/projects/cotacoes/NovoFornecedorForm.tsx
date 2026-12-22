import React, { useState } from 'react';
import { Loader2, UserPlus } from 'lucide-react';
import TiposFornecedorPicker from '../../clients/TiposFornecedorPicker.tsx';
import { SUPPLIERS_MENU_PATH } from '../../../utils/clientsMenuLabel.ts';

// Cotações (decisão 3 do Pedro de 11/11 e 5 de 12/11/2026): o atalho "Novo fornecedor" dentro da cotação — nome, tipos e
// telefone; o resto (CNPJ, contato, e-mail, observações) se completa depois em Clientes › Fornecedores. Cria no cadastro do
// escritório, com as regras de sempre (só a gestão grava fornecedor; Fornecedores no plano). Os tipos são os setores da
// lista do escritório; o setor da cotação já vem marcado. Componente burro: quem cria é a aba (onCriar), que devolve o
// fornecedor criado (ou null, com a mensagem já mostrada).

interface Props {
  /** o setor da cotação: já vem marcado como tipo */
  setorNome: string;
  sugestoes: string[];
  /** 13/11/2026 (o fornecedor único no Financeiro): o nome já digitado (a Despesa da linha) vem preenchido */
  nomeInicial?: string;
  onCriar: (dados: { name: string; tipos: string[]; telefone: string | null }) => Promise<boolean>;
  onCancelar: () => void;
}

const campo = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white text-gray-900 focus:ring-2 focus:ring-primary-500 outline-none';

const NovoFornecedorForm: React.FC<Props> = ({ setorNome, sugestoes, nomeInicial, onCriar, onCancelar }) => {
  const [nome, setNome] = useState(nomeInicial || '');
  const [tipos, setTipos] = useState<string[]>(setorNome ? [setorNome] : []);
  const [telefone, setTelefone] = useState('');
  const [salvando, setSalvando] = useState(false);

  const criar = async () => {
    if (!nome.trim() || salvando) return;
    setSalvando(true);
    try {
      await onCriar({ name: nome.trim(), tipos, telefone: telefone.trim() || null });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="p-3 border border-primary-200 bg-primary-50/40 rounded-lg space-y-3">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-gray-700"><UserPlus size={14} /> Novo fornecedor no cadastro do escritório</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1" htmlFor="novo-fornecedor-nome">Nome *</label>
          <input id="novo-fornecedor-nome" type="text" value={nome} onChange={(e) => setNome(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); criar(); } }}
            className={campo} maxLength={120} placeholder="ex.: Marcenaria Alto da Serra" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1" htmlFor="novo-fornecedor-telefone">Telefone</label>
          <input id="novo-fornecedor-telefone" type="tel" value={telefone} onChange={(e) => setTelefone(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
            className={campo} maxLength={30} placeholder="(11) 99999-0000" />
        </div>
      </div>
      <div>
        <p className="block text-xs font-medium text-gray-500 mb-1">Tipos</p>
        <TiposFornecedorPicker sugestoes={sugestoes} value={tipos} onChange={setTipos} idPrefix="novo-fornecedor" />
      </div>
      <p className="text-[11px] text-gray-400">CNPJ, contato, e-mail e observações se completam depois, em {SUPPLIERS_MENU_PATH}.</p>
      <div className="flex items-center justify-end gap-2">
        <button type="button" onClick={onCancelar} className="px-3 py-1.5 text-xs text-gray-600 font-medium hover:bg-gray-100 rounded-lg">Cancelar</button>
        <button type="button" onClick={criar} disabled={!nome.trim() || salvando} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-60">
          {salvando && <Loader2 size={12} className="animate-spin" />} Criar fornecedor
        </button>
      </div>
    </div>
  );
};

export default NovoFornecedorForm;
