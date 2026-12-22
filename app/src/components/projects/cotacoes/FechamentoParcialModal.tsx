import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, X } from 'lucide-react';
import ValorInput from '../../finance/ValorInput.tsx';
import { systemDialogs } from '../../../utils/systemDialogs.ts';

// Cotações do projeto (Item 305, Bloco 43): o FECHAMENTO PARCIAL de uma cotação sem itens lançados — "fechou só a bancada da
// cozinha, por R$ 8.000" (pode haver vários por cotação). Descrição e valor pelo ValorInput. Quem grava é a aba (onSave).

interface Props {
  isOpen: boolean;
  fornecedor: string;
  setorNome: string;
  onClose: () => void;
  onSave: (dados: { description: string; amount: number }) => Promise<boolean>;
}

const campo = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white text-gray-900 focus:ring-2 focus:ring-primary-500 outline-none';

const FechamentoParcialModal: React.FC<Props> = ({ isOpen, fornecedor, setorNome, onClose, onSave }) => {
  const [descricao, setDescricao] = useState('');
  const [valor, setValor] = useState<number | undefined>(undefined);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => { if (isOpen) { setDescricao(''); setValor(undefined); setSalvando(false); } }, [isOpen]);
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvando) return;
    if (!descricao.trim()) { await systemDialogs.alert('Diga o que fechou com este fornecedor (ex.: "Bancada da cozinha").'); return; }
    if (!(typeof valor === 'number' && valor > 0)) { await systemDialogs.alert('Digite o valor do que fechou.'); return; }
    setSalvando(true);
    try {
      const ok = await onSave({ description: descricao.trim(), amount: valor });
      if (ok) onClose();
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[10010] p-4" onClick={onClose}>
      <div className="bg-white border border-gray-200 rounded-2xl shadow-2xl w-full max-w-md flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 bg-green-50 rounded-lg text-green-700 shrink-0"><CheckCircle2 size={18} /></div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-gray-800 truncate">Fechar uma parte · {setorNome}</h2>
              <p className="text-xs text-gray-400 truncate">com {fornecedor} — a cotação não tem itens lançados</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-all"><X size={18} /></button>
        </div>
        <form onSubmit={salvar} className="px-5 py-4 space-y-3">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">O que fechou *</label>
            <input type="text" value={descricao} onChange={(e) => setDescricao(e.target.value)} className={campo} placeholder="ex.: Bancada da cozinha" maxLength={200} autoFocus aria-label="O que fechou" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Valor (R$) *</label>
            <ValorInput value={valor} onChange={setValor} className={`${campo} tabular-nums`} placeholder="0,00" />
          </div>
          <p className="text-[11px] text-gray-400">O valor entra no Total fechado do setor e do projeto. Outra parte da mesma cotação, ou de outro fornecedor, pode ser fechada depois.</p>
        </form>
        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-gray-100 bg-gray-50/50">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-gray-600 font-medium hover:bg-gray-100 rounded-lg transition-colors">Cancelar</button>
          <button type="button" onClick={salvar} disabled={salvando} className="flex items-center gap-2 px-5 py-2 bg-green-600 text-white text-sm font-bold rounded-lg hover:bg-green-700 transition-colors disabled:opacity-60">
            {salvando && <Loader2 size={14} className="animate-spin" />} Fechar esta parte
          </button>
        </div>
      </div>
    </div>
  );
};

export default FechamentoParcialModal;
