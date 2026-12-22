import React, { useRef, useState } from 'react';
import { ArrowLeft, Save, MapPin, User, FileText, Phone, Calendar } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { useDraft } from '../../hooks/useDraft.ts';
import { useStuckHeader } from '../../hooks/useStuckHeader.ts';
import { draftKey } from '../../utils/drafts.ts';
import DraftRecoveredBanner from '../ui/DraftRecoveredBanner.tsx';
import UnsavedChangesModal from '../ui/UnsavedChangesModal.tsx';
import { systemDialogs } from '../../utils/systemDialogs.ts';

// Interfaces para tipagem correta
interface Address {
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  estado: string;
  uf?: string; // Compatibilidade
}

export interface ClientFormData {
  nomeCompleto: string;
  email: string;
  telefone: string;
  tipoPessoa: 'fisica' | 'juridica';
  cpf: string;
  cnpj: string;
  rg: string;
  inscricaoEstadual: string;
  dataNascimento: string;
  ocupacao: string; // ou cargo/ramo de atividade
  endereco: Address;
  observacoes: string;
}

interface ClientFormProps {
  initialData?: any; // Para edição futura
  onBack: () => void;
  /** Item 284.2: devolve false quando não gravou (o rascunho continua) */
  onSave: (data: ClientFormData) => Promise<boolean | void>;
}

const ClientForm: React.FC<ClientFormProps> = ({ initialData, onBack, onSave }) => {
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Estado inicial robusto
  const [formData, setFormData] = useState<ClientFormData>(() => ({
    nomeCompleto: initialData?.name || initialData?.nomeCompleto || '',
    email: initialData?.email || '',
    telefone: initialData?.phone || initialData?.telefone || '',
    tipoPessoa: initialData?.tipoPessoa || (initialData?.cnpj ? 'juridica' : 'fisica'),
    cpf: initialData?.cpf || initialData?.document || '',
    cnpj: initialData?.cnpj || initialData?.document || '',
    rg: initialData?.rg || '',
    inscricaoEstadual: initialData?.inscricaoEstadual || '',
    dataNascimento: initialData?.dataNascimento || '',
    ocupacao: initialData?.ocupacao || initialData?.observacoes || '',
    endereco: {
      cep: initialData?.endereco?.cep || initialData?.cep || '',
      logradouro: initialData?.endereco?.logradouro || initialData?.rua || '',
      numero: initialData?.endereco?.numero || initialData?.numero || '',
      complemento: initialData?.endereco?.complemento || initialData?.complemento || '',
      bairro: initialData?.endereco?.bairro || initialData?.bairro || '',
      cidade: initialData?.endereco?.cidade || initialData?.cidade || '',
      estado: initialData?.endereco?.estado || initialData?.estado || initialData?.uf || '',
    },
    observacoes: initialData?.observacoes || ''
  }));

  // Item 284.2 — rascunho no aparelho do cadastro NOVO (a página recarregar ou sair da tela não perde o que foi
  // digitado) e pergunta ao sair (← e Cancelar) com dados não salvos
  const { user } = useAuth();
  const [initialForm] = useState<ClientFormData>(() => formData);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const draft = useDraft<ClientFormData>({
    key: user && !initialData ? draftKey(user.id, 'cliente', 'novo') : null,
    value: formData,
    baseline: initialForm,
  });
  const requestBack = () => {
    if (draft.isDirty) setConfirmLeave(true);
    else onBack();
  };

  // R2 (ajustes do Ralph, 09/11/2026): o cabeçalho (Voltar, título, Cancelar e Salvar) acompanha a rolagem
  const headerRef = useRef<HTMLDivElement>(null);
  const headerStuck = useStuckHeader(headerRef);

  // --- MÁSCARAS E FORMATAÇÃO ---
  const masks = {
    cpf: (value: string) => {
      return value
        .replace(/\D/g, '')
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d{1,2})/, '$1-$2')
        .replace(/(-\d{2})\d+?$/, '$1');
    },
    cnpj: (value: string) => {
      return value
        .replace(/\D/g, '')
        .replace(/(\d{2})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d)/, '$1.$2')
        .replace(/(\d{3})(\d)/, '$1/$2')
        .replace(/(\d{4})(\d)/, '$1-$2')
        .replace(/(-\d{2})\d+?$/, '$1');
    },
    phone: (value: string) => {
      return value
        .replace(/\D/g, '')
        .replace(/(\d{2})(\d)/, '($1) $2')
        .replace(/(\d{5})(\d)/, '$1-$2')
        .replace(/(-\d{4})\d+?$/, '$1');
    },
    cep: (value: string) => {
      return value
        .replace(/\D/g, '')
        .replace(/(\d{5})(\d)/, '$1-$2')
        .replace(/(-\d{3})\d+?$/, '$1');
    },
    data: (value: string) => {
      return value
        .replace(/\D/g, '')
        .replace(/(\d{2})(\d)/, '$1/$2')
        .replace(/(\d{2})(\d)/, '$1/$2')
        .replace(/(\d{4})\d+?$/, '$1');
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    let finalValue = value;

    // Aplica máscaras
    if (name === 'cpf') finalValue = masks.cpf(value);
    if (name === 'cnpj') finalValue = masks.cnpj(value);
    if (name === 'telefone') finalValue = masks.phone(value);
    if (name === 'dataNascimento') finalValue = masks.data(value);

    setFormData(prev => ({ ...prev, [name]: finalValue }));
  };

  const handleAddressChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    let finalValue = value;

    if (name === 'cep') finalValue = masks.cep(value);

    setFormData(prev => ({
      ...prev,
      endereco: { ...prev.endereco, [name]: finalValue }
    }));
  };

  // Busca CEP automático
  const handleBlurCep = async () => {
    const cleanCep = formData.endereco.cep.replace(/\D/g, '');
    if (cleanCep.length === 8) {
      try {
        const response = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`);
        const data = await response.json();
        if (!data.erro) {
          setFormData(prev => ({
            ...prev,
            endereco: {
              ...prev.endereco,
              logradouro: data.logradouro,
              bairro: data.bairro,
              cidade: data.localidade,
              estado: data.uf
            }
          }));
        }
      } catch (error) {
        console.error("Erro ao buscar CEP", error);
      }
    }
  };

  const doSave = async () => {
    if (!formData.nomeCompleto) return void systemDialogs.alert("Nome é obrigatório");

    setIsSubmitting(true);
    const saved = await onSave(formData);
    setIsSubmitting(false);
    if (saved !== false) draft.clear(); // Item 284.2: gravado — o rascunho sai do aparelho
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await doSave();
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-clip">
      {/* Header */}
      {/* Item 283.11: no celular o título e os botões ficam um embaixo do outro (o "Salvar Cliente" saía da tela) */}
      {/* R2 (ajustes do Ralph, 09/11/2026): o cabeçalho fica grudado no topo da área de rolagem — também no celular
          (decisão do Pedro) —, com a sombra discreta só quando a página rolou. O `overflow-hidden` do formulário virou
          `overflow-clip`: o hidden fazia o sticky grudar no próprio formulário, que não rola (os cantos continuam recortados) */}
      <div ref={headerRef} className={`sticky top-0 z-10 border-b border-gray-200 px-4 md:px-6 py-3 md:py-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between bg-gray-50 transition-shadow ${headerStuck ? 'shadow-md' : ''}`}>
        <div className="flex items-center gap-3">
          <button type="button" onClick={requestBack} aria-label="Voltar" className="p-2 hover:bg-white rounded-full transition-colors border border-transparent hover:border-gray-200">
            <ArrowLeft size={20} className="text-gray-500" />
          </button>
          <h2 className="text-lg font-bold text-gray-800">
            {initialData ? 'Editar Cliente' : 'Novo Cliente'}
          </h2>
        </div>
        <div className="flex gap-3 justify-end">
          <button type="button" onClick={requestBack} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors font-medium">
            Cancelar
          </button>
          <button type="submit" disabled={isSubmitting} className="px-6 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors shadow-sm flex items-center gap-2 font-medium disabled:opacity-70">
            <Save size={18} /> {isSubmitting ? 'Salvando...' : 'Salvar Cliente'}
          </button>
        </div>
      </div>

      <div className="p-4 md:p-8 space-y-6 md:space-y-8">
        {draft.recovered && (
          <DraftRecoveredBanner
            savedAt={draft.recovered.savedAt}
            what="o cadastro que você estava preenchendo"
            onUse={() => { const v = draft.acceptRecovered(); if (v) setFormData(v); }}
            onDiscard={draft.discardRecovered}
          />
        )}

        {/* Seção 1: Dados Pessoais */}
        <div>
          <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-2">
            <User size={16} /> Dados Cadastrais
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">

            {/* Tipo de Pessoa */}
            <div className="md:col-span-12 flex gap-6">
              <label className="flex items-center gap-2 cursor-pointer p-3 border rounded-lg hover:bg-gray-50 transition-colors w-full md:w-auto">
                <input type="radio" name="tipoPessoa" value="fisica" checked={formData.tipoPessoa === 'fisica'} onChange={handleChange} className="text-primary-600 focus:ring-primary-500" />
                <span className="font-medium text-gray-700">Pessoa Física</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer p-3 border rounded-lg hover:bg-gray-50 transition-colors w-full md:w-auto">
                <input type="radio" name="tipoPessoa" value="juridica" checked={formData.tipoPessoa === 'juridica'} onChange={handleChange} className="text-primary-600 focus:ring-primary-500" />
                <span className="font-medium text-gray-700">Pessoa Jurídica</span>
              </label>
            </div>

            <div className="md:col-span-8">
              <label className="block text-sm font-medium text-gray-700 mb-1">Nome Completo / Razão Social *</label>
              <input name="nomeCompleto" value={formData.nomeCompleto} onChange={handleChange} className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all" placeholder="Ex: João da Silva ou Empresa LTDA" required />
            </div>

            <div className="md:col-span-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">{formData.tipoPessoa === 'fisica' ? 'Ocupação' : 'Ramo de Atividade'}</label>
              <input name="ocupacao" value={formData.ocupacao} onChange={handleChange} className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none" placeholder={formData.tipoPessoa === 'fisica' ? "Ex: Arquiteto" : "Ex: Construção Civil"} />
            </div>

            {formData.tipoPessoa === 'fisica' ? (
              <>
                <div className="md:col-span-4">
                  <label className="block text-sm font-medium text-gray-700 mb-1">CPF</label>
                  <input name="cpf" value={formData.cpf} onChange={handleChange} maxLength={14} className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none" placeholder="000.000.000-00" />
                </div>
                <div className="md:col-span-4">
                  <label className="block text-sm font-medium text-gray-700 mb-1">RG</label>
                  <input name="rg" value={formData.rg} onChange={handleChange} className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none" placeholder="00.000.000-0" />
                </div>
                <div className="md:col-span-4">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Data de Nascimento</label>
                  <div className="relative">
                    <input name="dataNascimento" value={formData.dataNascimento} onChange={handleChange} maxLength={10} className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none pl-10" placeholder="DD/MM/AAAA" />
                    <Calendar size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="md:col-span-6">
                  <label className="block text-sm font-medium text-gray-700 mb-1">CNPJ</label>
                  <input name="cnpj" value={formData.cnpj} onChange={handleChange} maxLength={18} className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none" placeholder="00.000.000/0000-00" />
                </div>
                <div className="md:col-span-6">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Inscrição Estadual</label>
                  <input name="inscricaoEstadual" value={formData.inscricaoEstadual} onChange={handleChange} className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none" />
                </div>
              </>
            )}
          </div>
        </div>

        <hr className="border-gray-100" />

        {/* Seção 2: Contato */}
        <div>
          <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-2">
            <Phone size={16} /> Contato
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">E-mail</label>
              <input type="email" name="email" value={formData.email} onChange={handleChange} className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none" placeholder="cliente@email.com" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Telefone / WhatsApp</label>
              <input name="telefone" value={formData.telefone} onChange={handleChange} maxLength={15} className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none" placeholder="(00) 00000-0000" />
            </div>
          </div>
        </div>

        <hr className="border-gray-100" />

        {/* Seção 3: Endereço */}
        <div>
          <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-2">
            <MapPin size={16} /> Endereço
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-3">
              <label className="block text-sm font-medium text-gray-700 mb-1">CEP</label>
              <input name="cep" value={formData.endereco.cep} onChange={handleAddressChange} onBlur={handleBlurCep} maxLength={9} className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none" placeholder="00000-000" />
            </div>
            <div className="md:col-span-6">
              <label className="block text-sm font-medium text-gray-700 mb-1">Rua / Logradouro</label>
              <input name="logradouro" value={formData.endereco.logradouro} onChange={handleAddressChange} className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none" />
            </div>
            <div className="md:col-span-3">
              <label className="block text-sm font-medium text-gray-700 mb-1">Número</label>
              <input name="numero" value={formData.endereco.numero} onChange={handleAddressChange} className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none" />
            </div>

            <div className="md:col-span-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Bairro</label>
              <input name="bairro" value={formData.endereco.bairro} onChange={handleAddressChange} className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none" />
            </div>
            <div className="md:col-span-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Cidade</label>
              <input name="cidade" value={formData.endereco.cidade} onChange={handleAddressChange} className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none" />
            </div>
            <div className="md:col-span-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Estado (UF)</label>
              <input name="estado" value={formData.endereco.estado} onChange={handleAddressChange} maxLength={2} className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none uppercase" placeholder="UF" />
            </div>
            <div className="md:col-span-12">
              <label className="block text-sm font-medium text-gray-700 mb-1">Complemento</label>
              <input name="complemento" value={formData.endereco.complemento} onChange={handleAddressChange} className="w-full p-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none" placeholder="Apto, Bloco, Sala..." />
            </div>
          </div>
        </div>

        <hr className="border-gray-100" />

        {/* Seção 4: Observações */}
        <div>
          <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-2">
            <FileText size={16} /> Observações
          </h3>
          <textarea name="observacoes" value={formData.observacoes} onChange={handleChange} rows={4} className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none resize-none" placeholder="Informações adicionais sobre o cliente..."></textarea>
        </div>
      </div>
      {/* Item 284.2: sair (← e Cancelar) com dados não salvos pergunta antes */}
      {confirmLeave && (
        <UnsavedChangesModal
          message="O cadastro deste cliente ainda não foi salvo."
          saving={isSubmitting}
          onStay={() => setConfirmLeave(false)}
          onDiscard={() => { setConfirmLeave(false); draft.clear(); onBack(); }}
          onSave={() => { setConfirmLeave(false); void doSave(); }}
        />
      )}
    </form>
  );
};

export default ClientForm;