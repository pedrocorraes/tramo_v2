import React, { useState } from 'react';
import { X, Save } from 'lucide-react';
import { Supplier } from '../../services/supplierService';
import { maskCNPJ } from '../../utils/documentMask.ts';
import { maskPhoneBR } from '../../utils/phone.ts';
import { nomesMarcadosDoFornecedor, semTiposEscolhidos } from '../../utils/cotacoesTipos.ts';
import type { CotacaoSetor } from '../../types/cotacoes.ts';
import TiposFornecedorPicker from './TiposFornecedorPicker.tsx';

export interface SupplierFormData {
  name: string;
  cnpj: string;
  contato_nome: string;
  contato_telefone: string;
  contato_email: string;
  /**
   * Item 305, Bloco 43 (decisões 2 e 6 do Pedro, 12/11/2026): os tipos, múltipla escolha — os nomes dos setores da lista das
   * Cotações (o serviço grava pelo id). undefined = não mexer (o fornecedor de antes guarda o texto dele até alguém escolher)
   */
  tipos?: string[];
  observacoes: string;
}

interface SupplierFormProps {
  initialData?: Supplier | null;
  /** a lista de setores das Cotações do escritório (os tipos), na ordem dela */
  setores: CotacaoSetor[];
  onClose: () => void;
  onSave: (data: SupplierFormData) => Promise<{ success: boolean; error?: string; duplicateArchived?: Supplier }>;
  onUnarchiveDuplicate: (id: string) => Promise<{ success: boolean; error?: string }>;
}

const SupplierForm: React.FC<SupplierFormProps> = ({ initialData, setores, onClose, onSave, onUnarchiveDuplicate }) => {
  const [formData, setFormData] = useState<SupplierFormData>({
    name: initialData?.name || '',
    // Item 300 (R4-16): o que já estava gravado aparece com a máscara (só quando tem o número de dígitos certo)
    cnpj: (initialData?.cnpj || '').replace(/\D/g, '').length === 14 ? maskCNPJ(initialData?.cnpj || '') : initialData?.cnpj || '',
    contato_nome: initialData?.contato_nome || '',
    contato_telefone: [10, 11].includes((initialData?.contato_telefone || '').replace(/\D/g, '').length) ? maskPhoneBR(initialData?.contato_telefone || '') : initialData?.contato_telefone || '',
    contato_email: initialData?.contato_email || '',
    // os tipos escolhidos; sem eles (fornecedor de antes), as partes do texto de antes que têm um setor com o mesmo nome
    tipos: initialData ? nomesMarcadosDoFornecedor({ setor_ids: initialData.quote_sector_ids, tipo_produto: initialData.tipo_produto }, setores) : [],
    observacoes: initialData?.observacoes || ''
  });
  const [isSaving, setIsSaving] = useState(false);
  const [isUnarchiving, setIsUnarchiving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicateArchived, setDuplicateArchived] = useState<Supplier | null>(null);
  // os tipos só vão no salvar quando mexidos (ou no fornecedor novo): editar o telefone de um fornecedor de antes não troca
  // o texto de antes dele
  const [tiposAlterados, setTiposAlterados] = useState(false);
  // (antes do Bloco 43 a lista é a de partida, sem ids de verdade: os tipos ficam no texto de antes e a nota não aparece)
  const comListaDeVerdade = !setores.some((s) => s.id.startsWith('partida:'));
  const textoDeAntes = comListaDeVerdade && initialData && semTiposEscolhidos({ setor_ids: initialData.quote_sector_ids }) ? (initialData.tipo_produto || '').trim() : '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    setIsSaving(true);
    setError(null);
    setDuplicateArchived(null);
    try {
      const result = await onSave({ ...formData, tipos: tiposAlterados || !initialData ? formData.tipos : undefined });
      if (result.success) {
        onClose();
      } else {
        setError(result.error || 'Erro ao salvar fornecedor');
        if (result.duplicateArchived) setDuplicateArchived(result.duplicateArchived);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleUnarchiveClick = async () => {
    if (!duplicateArchived) return;
    setIsUnarchiving(true);
    try {
      const result = await onUnarchiveDuplicate(duplicateArchived.id);
      if (result.success) {
        onClose();
      } else {
        setError(result.error || 'Erro ao desarquivar fornecedor');
      }
    } finally {
      setIsUnarchiving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 pb-2">
          <h3 className="text-xl font-bold text-secondary-500">
            {initialData ? 'Editar Fornecedor' : 'Novo Fornecedor'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-full transition-colors border border-transparent hover:border-gray-200"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 pt-2 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nome *</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all"
              placeholder="Ex: Marcenaria Silva"
              autoFocus
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">CNPJ</label>
            <input
              type="text"
              value={formData.cnpj}
              onChange={(e) => setFormData({ ...formData, cnpj: maskCNPJ(e.target.value) })} // Item 300 (R4-16): máscara
              maxLength={18}
              className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
              placeholder="00.000.000/0000-00"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Contato — nome</label>
              <input
                type="text"
                value={formData.contato_nome}
                onChange={(e) => setFormData({ ...formData, contato_nome: e.target.value })}
                className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Telefone</label>
              <input
                type="text"
                value={formData.contato_telefone}
                onChange={(e) => setFormData({ ...formData, contato_telefone: maskPhoneBR(e.target.value) })} // Item 300 (R4-16): máscara
                className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">E-mail</label>
              <input
                type="email"
                value={formData.contato_email}
                onChange={(e) => setFormData({ ...formData, contato_email: e.target.value })}
                className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
              />
            </div>
          </div>

          <div>
            <p className="block text-sm font-medium text-gray-700 mb-1">Tipos</p>
            <TiposFornecedorPicker
              sugestoes={setores.map((s) => s.name)}
              value={formData.tipos || []}
              onChange={(tipos) => { setFormData({ ...formData, tipos }); setTiposAlterados(true); }}
              idPrefix="fornecedor"
              ajuda="A lista de setores das Cotações do escritório. Marque quantos quiser — na cotação de um setor, os fornecedores daquele tipo aparecem primeiro. Um tipo novo entra na lista de setores (e aparece em todos os projetos)."
            />
            {textoDeAntes && (
              <p className="text-xs text-gray-500 mt-1.5">Anotado antes: <span className="font-medium text-gray-700">{textoDeAntes}</span> — {tiposAlterados ? 'ao salvar, os tipos marcados acima tomam o lugar desse texto.' : 'fica como está até você marcar os tipos.'}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Observações</label>
            <textarea
              value={formData.observacoes}
              onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
              rows={3}
              className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
            />
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
              {error}
              {duplicateArchived && (
                <button
                  type="button"
                  onClick={handleUnarchiveClick}
                  disabled={isUnarchiving}
                  className="block mt-2 font-semibold underline disabled:opacity-50"
                >
                  {isUnarchiving ? 'Desarquivando...' : `Desarquivar "${duplicateArchived.name}" em vez de criar um novo`}
                </button>
              )}
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving || !formData.name.trim()}
              className="flex-1 px-6 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors shadow-sm flex items-center justify-center gap-2 font-medium disabled:opacity-70"
            >
              <Save size={16} />
              {isSaving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SupplierForm;
