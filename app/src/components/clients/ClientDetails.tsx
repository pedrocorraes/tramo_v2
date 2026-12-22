import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Edit, Save, User, FolderOpen, DollarSign, MapPin, Calendar, Phone, Mail, FileText } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useStuckHeader } from '../../hooks/useStuckHeader.ts';
import { Link } from 'react-router-dom';
// 1. CORREÇÃO DO CAMINHO DO IMPORT (Aponta para o modal novo)
import ProjectFinanceModal from '../projects/modals/ProjectFinanceModal';
import NewProjectModal from '../projects/modals/NewProjectModal';
import { useBackOriginState, useOpenFromHere } from '../../hooks/useBackNavigation.ts';

interface ClientDetailsProps {
  client: any;
  projects: any[];
  onBack: () => void;
  onSave: (data: any) => Promise<boolean | void>;
}

// Funções de Máscara
const maskCPF = (v: string) => v.replace(/\D/g, '').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})/, '$1-$2').replace(/(-\d{2})\d+?$/, '$1');
const maskCNPJ = (v: string) => v.replace(/\D/g, '').replace(/(\d{2})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1/$2').replace(/(\d{4})(\d)/, '$1-$2').replace(/(-\d{2})\d+?$/, '$1');
const maskPhone = (v: string) => v.replace(/\D/g, '').replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2').replace(/(-\d{4})\d+?$/, '$1');
const maskDate = (v: string) => v.replace(/\D/g, '').replace(/(\d{2})(\d)/, '$1/$2').replace(/(\d{2})(\d)/, '$1/$2').replace(/(\d{4})\d+?$/, '$1');
const maskCEP = (v: string) => v.replace(/\D/g, '').replace(/(\d{5})(\d)/, '$1-$2').replace(/(-\d{3})\d+?$/, '$1');

const ClientDetails: React.FC<ClientDetailsProps> = ({ client, projects, onBack, onSave }) => {
  const { user } = useAuth();
  // Item 274.15: o projeto novo abre na aba Processos. Item 304: o projeto aberto daqui volta para a ficha
  const openFromHere = useOpenFromHere();
  const originState = useBackOriginState();
  const [isEditing, setIsEditing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // R2 (ajustes do Ralph, 09/11/2026): o cabeçalho (Voltar, nome, Editar Dados / Cancelar e Salvar) acompanha a rolagem
  const headerRef = useRef<HTMLDivElement>(null);
  const headerStuck = useStuckHeader(headerRef);

  // ESTADOS DOS MODAIS
  const [showFinanceModal, setShowFinanceModal] = useState(false);
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [selectedProject, setSelectedProject] = useState<any>(null);

  // --- SEGURANÇA FINANCEIRA ---
  // Apenas 'owner' ou 'admin' podem ver o botão financeiro.
  const canViewFinance = user?.role === 'owner' || user?.role === 'admin';

  // Estado do Formulário
  const [formData, setFormData] = useState<any>({
    nomeCompleto: '', email: '', telefone: '', tipoPessoa: 'fisica', cpf: '', cnpj: '', rg: '', inscricaoEstadual: '',
    ocupacao: '', dataNascimento: '', endereco: { cep: '', logradouro: '', numero: '', bairro: '', cidade: '', estado: '', complemento: '' }
  });

  // Inicializa dados
  useEffect(() => {
    const full = client.fullData || client || {};

    let tipoCalculado = full.tipoPessoa || 'fisica';
    if (!full.tipoPessoa && full.cnpj && full.cnpj.length > 10) {
      tipoCalculado = 'juridica';
    }

    setFormData({
      nomeCompleto: full.nomeCompleto || full.name || client.name || '',
      email: full.email || client.email || '',
      telefone: maskPhone(full.telefone || client.phone || ''),
      tipoPessoa: tipoCalculado,
      cpf: maskCPF(full.cpf || ''),
      cnpj: maskCNPJ(full.cnpj || ''),
      rg: full.rg || '',
      inscricaoEstadual: full.inscricaoEstadual || '',
      razaoSocial: full.razaoSocial || '',
      ocupacao: full.ocupacao || '', // Item 300 (R4-16): ocupação vazia mostrava (e gravaria) as observações
      dataNascimento: maskDate(full.dataNascimento || ''),
      endereco: {
        cep: maskCEP(full.endereco?.cep || ''),
        logradouro: full.endereco?.logradouro || '',
        numero: full.endereco?.numero || '',
        bairro: full.endereco?.bairro || '',
        cidade: full.endereco?.cidade || '',
        estado: full.endereco?.estado || '',
        complemento: full.endereco?.complemento || ''
      }
    });
  }, [client]);

  const handleInputChange = (field: string, value: string) => {
    if (field.startsWith('endereco.')) {
      const sub = field.split('.')[1];
      setFormData((prev: any) => ({ ...prev, endereco: { ...prev.endereco, [sub]: value } }));
    } else {
      setFormData((prev: any) => ({ ...prev, [field]: value }));
    }
  };

  const handleMaskedInput = (field: string, value: string, maskFunc: (v: string) => string) => {
    const masked = maskFunc(value);
    setFormData((prev: any) => ({ ...prev, [field]: masked }));
  };

  const handleAddressMasked = (field: string, value: string, maskFunc: (v: string) => string) => {
    const masked = maskFunc(value);
    setFormData((prev: any) => ({ ...prev, endereco: { ...prev.endereco, [field]: masked } }));
  };

  const handleTipoPessoaChange = (tipo: 'fisica' | 'juridica') => {
    setFormData((prev: any) => ({
      ...prev,
      tipoPessoa: tipo,
      cpf: tipo === 'fisica' ? prev.cpf : '',
      cnpj: tipo === 'juridica' ? prev.cnpj : ''
    }));
  };

  const handleSaveClick = async () => {
    setIsSubmitting(true);
    const success = await onSave(formData);
    setIsSubmitting(false);
    if (success === true) {
      setIsEditing(false);
    }
  };

  const formatAddress = (end: any) => {
    if (!end) return 'Endereço não informado';
    const parts = [];
    if (end.logradouro) parts.push(end.logradouro);
    if (end.numero) parts.push(end.numero);
    if (end.complemento) parts.push(end.complemento);
    if (end.bairro) parts.push(end.bairro);
    if (end.cidade) parts.push(end.cidade);
    if (end.estado) parts.push(end.estado);
    if (end.cep) parts.push(`CEP: ${end.cep}`);
    if (parts.length === 0) return 'Endereço não informado';
    return parts.join(', ');
  };

  const handleProjectCreated = () => {
    setShowNewProjectModal(false);
  };

  return (
    <div className="p-6 space-y-6 w-full min-h-screen bg-gray-50 flex flex-col">
      {/* HEADER — R2 (ajustes do Ralph, 09/11/2026): grudado no topo da área de rolagem, também no celular (decisão do
          Pedro). A faixa tem o fundo da página e anula o recuo do topo (-mt-6/-mx-6 + pt-6/px-6), para o cartão continuar
          no mesmo lugar e o que rola por baixo sumir atrás dela; a sombra discreta aparece só quando a página rolou */}
      <div ref={headerRef} className={`sticky top-0 z-10 -mx-6 -mt-6 px-6 pt-6 bg-gray-50 transition-shadow ${headerStuck ? 'shadow-[0_8px_10px_-8px_rgba(0,0,0,0.18)]' : ''}`}>
        <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-gray-100">
          <div className="flex items-center gap-4">
            <button onClick={onBack} className="p-2 rounded-lg hover:bg-gray-100 transition-colors"><ArrowLeft size={20} className="text-gray-600" /></button>
            <div>
              <h1 className="text-2xl font-bold text-gray-800">{isEditing ? 'Editando Cliente' : formData.nomeCompleto}</h1>
              {/* Item 266 (R7): a classificação pelos projetos (a coluna status do banco é sempre 'Ativo') */}
              <p className="text-gray-500 text-sm">{client.phaseLabel || client.status || 'Ativo'}</p>
            </div>
          </div>
          {!isEditing ? (
            <button onClick={() => setIsEditing(true)} className="bg-primary-600 text-white px-4 py-2 rounded-lg hover:bg-primary-700 flex gap-2 items-center font-medium shadow-sm transition-all hover:shadow-md">
              <Edit size={18} /> Editar Dados
            </button>
          ) : (
            <div className="flex gap-3">
              <button onClick={() => setIsEditing(false)} className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 font-medium">Cancelar</button>
              <button onClick={handleSaveClick} disabled={isSubmitting} className="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700 flex gap-2 items-center font-medium shadow-sm">
                {isSubmitting ? 'Salvando...' : <><Save size={18} /> Salvar</>}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* CONTEÚDO PRINCIPAL */}
      <div className="flex flex-col lg:flex-row gap-6 items-start flex-1">

        {/* ESQUERDA: DADOS DO CLIENTE */}
        <div className={`w-full bg-white p-6 rounded-xl shadow-sm border border-gray-200 transition-all duration-300 ${isEditing ? 'lg:w-full' : 'lg:w-[450px] flex-shrink-0'}`}>
          <h3 className="font-bold text-gray-800 border-b pb-3 mb-5 flex gap-2 items-center text-lg">
            <User size={20} className="text-primary-500" /> Dados Cadastrais
          </h3>

          {isEditing ? (
            /* --- MODO EDIÇÃO --- */
            <div className="space-y-4">
              <div className="flex gap-6 p-4 bg-gray-50 rounded-lg border border-gray-200">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" name="tipoPessoaEdit" checked={formData.tipoPessoa === 'fisica'} onChange={() => handleTipoPessoaChange('fisica')} className="text-primary-600 w-4 h-4" />
                  <span className="font-medium text-gray-700">Pessoa Física</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" name="tipoPessoaEdit" checked={formData.tipoPessoa === 'juridica'} onChange={() => handleTipoPessoaChange('juridica')} className="text-primary-600 w-4 h-4" />
                  <span className="font-medium text-gray-700">Pessoa Jurídica</span>
                </label>
              </div>
              <div><label className="text-xs font-bold text-gray-500 uppercase">Nome Completo / Razão Social</label><input className="w-full p-2.5 border rounded-lg focus:ring-2 focus:ring-primary-500 outline-none" value={formData.nomeCompleto} onChange={e => handleInputChange('nomeCompleto', e.target.value)} /></div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="text-xs font-bold text-gray-500 uppercase">Email</label><input className="w-full p-2.5 border rounded-lg" value={formData.email} onChange={e => handleInputChange('email', e.target.value)} /></div>
                <div><label className="text-xs font-bold text-gray-500 uppercase">Telefone</label><input className="w-full p-2.5 border rounded-lg" value={formData.telefone} onChange={e => handleMaskedInput('telefone', e.target.value, maskPhone)} placeholder="(00) 00000-0000" maxLength={15} /></div>
              </div>
              {formData.tipoPessoa === 'fisica' ? (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div><label className="text-xs font-bold text-gray-500 uppercase">CPF</label><input className="w-full p-2.5 border rounded-lg" value={formData.cpf} onChange={e => handleMaskedInput('cpf', e.target.value, maskCPF)} placeholder="000.000.000-00" maxLength={14} /></div>
                    <div><label className="text-xs font-bold text-gray-500 uppercase">RG</label><input className="w-full p-2.5 border rounded-lg" value={formData.rg} onChange={e => handleInputChange('rg', e.target.value)} /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div><label className="text-xs font-bold text-gray-500 uppercase">Nascimento</label><input className="w-full p-2.5 border rounded-lg" placeholder="DD/MM/AAAA" value={formData.dataNascimento} onChange={e => handleMaskedInput('dataNascimento', e.target.value, maskDate)} maxLength={10} /></div>
                    <div><label className="text-xs font-bold text-gray-500 uppercase">Ocupação</label><input className="w-full p-2.5 border rounded-lg" value={formData.ocupacao} onChange={e => handleInputChange('ocupacao', e.target.value)} /></div>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div><label className="text-xs font-bold text-gray-500 uppercase">CNPJ</label><input className="w-full p-2.5 border rounded-lg" value={formData.cnpj} onChange={e => handleMaskedInput('cnpj', e.target.value, maskCNPJ)} placeholder="00.000.000/0000-00" maxLength={18} /></div>
                    <div><label className="text-xs font-bold text-gray-500 uppercase">Insc. Estadual</label><input className="w-full p-2.5 border rounded-lg" value={formData.inscricaoEstadual} onChange={e => handleInputChange('inscricaoEstadual', e.target.value)} /></div>
                  </div>
                  <div><label className="text-xs font-bold text-gray-500 uppercase">Ramo Atividade</label><input className="w-full p-2.5 border rounded-lg" value={formData.ocupacao} onChange={e => handleInputChange('ocupacao', e.target.value)} /></div>
                </>
              )}
              <div className="pt-4 border-t mt-4">
                <h4 className="font-bold text-gray-700 mb-3 flex items-center gap-2"><MapPin size={18} className="text-primary-500" /> Endereço</h4>
                <div className="grid grid-cols-12 gap-3">
                  <div className="col-span-4"><input placeholder="CEP" className="w-full p-2.5 border rounded-lg" value={formData.endereco.cep} onChange={e => handleAddressMasked('cep', e.target.value, maskCEP)} maxLength={9} /></div>
                  <div className="col-span-8"><input placeholder="Cidade" className="w-full p-2.5 border rounded-lg" value={formData.endereco.cidade} onChange={e => handleInputChange('endereco.cidade', e.target.value)} /></div>
                  <div className="col-span-12"><input placeholder="Logradouro" className="w-full p-2.5 border rounded-lg" value={formData.endereco.logradouro} onChange={e => handleInputChange('endereco.logradouro', e.target.value)} /></div>
                  <div className="col-span-4"><input placeholder="Nº" className="w-full p-2.5 border rounded-lg" value={formData.endereco.numero} onChange={e => handleInputChange('endereco.numero', e.target.value)} /></div>
                  <div className="col-span-8"><input placeholder="Bairro" className="w-full p-2.5 border rounded-lg" value={formData.endereco.bairro} onChange={e => handleInputChange('endereco.bairro', e.target.value)} /></div>
                  <div className="col-span-12"><input placeholder="Complemento" className="w-full p-2.5 border rounded-lg" value={formData.endereco.complemento} onChange={e => handleInputChange('endereco.complemento', e.target.value)} /></div>
                </div>
              </div>
            </div>
          ) : (
            /* --- MODO VISUALIZAÇÃO --- */
            <div className="space-y-6">
              <div>
                <span className="block text-xs font-bold text-gray-400 uppercase mb-1">Nome / Razão Social</span>
                <p className="text-lg font-medium text-gray-900">{formData.nomeCompleto}</p>
                {formData.ocupacao && <p className="text-sm text-gray-500 mt-1">{formData.ocupacao}</p>}
              </div>
              <div className="grid grid-cols-2 gap-y-5 gap-x-4">
                <div><span className="block text-xs font-bold text-gray-400 uppercase mb-1 flex items-center gap-1"><FileText size={12} /> {formData.tipoPessoa === 'fisica' ? 'CPF' : 'CNPJ'}</span><p className="text-gray-700 font-medium">{formData.tipoPessoa === 'fisica' ? formData.cpf : formData.cnpj}</p></div>
                {formData.tipoPessoa === 'fisica' && formData.rg && (<div><span className="block text-xs font-bold text-gray-400 uppercase mb-1">RG</span><p className="text-gray-700">{formData.rg}</p></div>)}
                {formData.tipoPessoa === 'juridica' && formData.inscricaoEstadual && (<div><span className="block text-xs font-bold text-gray-400 uppercase mb-1">Insc. Estadual</span><p className="text-gray-700">{formData.inscricaoEstadual}</p></div>)}
                <div className="col-span-2"><span className="block text-xs font-bold text-gray-400 uppercase mb-1 flex items-center gap-1"><Mail size={12} /> Email</span><p className="text-gray-700 font-medium">{formData.email || '-'}</p></div>
                <div><span className="block text-xs font-bold text-gray-400 uppercase mb-1 flex items-center gap-1"><Phone size={12} /> Telefone</span><p className="text-gray-700 font-medium">{formData.telefone}</p></div>
                {formData.dataNascimento && (<div><span className="block text-xs font-bold text-gray-400 uppercase mb-1 flex items-center gap-1"><Calendar size={12} /> Nascimento</span><p className="text-gray-700">{formData.dataNascimento}</p></div>)}
              </div>
              <div className="pt-4 border-t border-gray-100">
                <span className="block text-xs font-bold text-gray-400 uppercase mb-2 flex items-center gap-1"><MapPin size={14} /> Endereço</span>
                <p className="text-gray-700 leading-relaxed bg-gray-50 p-3 rounded-lg border border-gray-100 text-sm">{formatAddress(formData.endereco)}</p>
              </div>
            </div>
          )}
        </div>

        {/* DIREITA: LISTA DE PROJETOS */}
        {!isEditing && (
          <div className="flex-1 w-full flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden min-h-[500px]">
            <div className="p-5 border-b bg-gray-50 flex justify-between items-center">
              <h3 className="font-bold text-gray-800 flex gap-2 items-center text-lg">
                <FolderOpen size={20} className="text-primary-500" /> Projetos
                <span className="bg-primary-100 text-primary-700 px-2 py-0.5 rounded-full text-sm">{projects.length}</span>
              </h3>

              {/* BOTÃO ATUALIZADO: ABRE O MODAL */}
              <button
                onClick={() => setShowNewProjectModal(true)}
                className="text-sm font-bold text-primary-600 hover:text-primary-800 hover:underline flex items-center gap-1"
              >
                + Novo Projeto
              </button>
            </div>

            <div className="p-6 flex-1 overflow-y-auto space-y-4 bg-gray-50/30">
              {projects.length === 0 ? (
                <div className="h-64 flex flex-col items-center justify-center text-gray-400 border-2 border-dashed border-gray-200 rounded-xl m-4 bg-white">
                  <FolderOpen size={48} strokeWidth={1.5} className="mb-2 opacity-50" />
                  <p>Nenhum projeto cadastrado.</p>
                </div>
              ) : projects.map(proj => (
                <div key={proj.id} className="bg-white border border-gray-200 rounded-xl p-5 hover:shadow-md transition-all hover:border-primary-200 group">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <Link to={`/projects/${proj.id}`} state={originState} className="font-bold text-xl text-gray-800 hover:text-primary-600 transition-colors block mb-1">{proj.nome_project}</Link>
                      <div className="flex gap-2">
                        <span className="text-xs bg-primary-50 text-primary-700 px-2 py-1 rounded border border-primary-100 font-bold uppercase tracking-wide">
                          {proj.displayStatus || proj.status?.replace('_', ' ')}
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      {/* Item 266 (R3): sem progresso (NULL — sem tarefa fora da Geral) não mostra "0%" nem barra */}
                      {proj.progress == null ? (
                        <span className="block text-sm font-bold text-gray-300" title="Sem tarefas fora da Geral">—</span>
                      ) : (
                        <span className="block text-3xl font-black text-primary-600">{proj.progress}%</span>
                      )}
                    </div>
                  </div>

                  {proj.progress != null && (
                    <div className="w-full bg-gray-100 h-2 rounded-full mb-4 overflow-hidden">
                      <div className="bg-gradient-to-r from-primary-400 to-primary-600 h-2 rounded-full" style={{ width: `${proj.progress}%` }}></div>
                    </div>
                  )}

                  <div className="flex justify-between items-center pt-3 border-t border-gray-100">
                    {/* Item 300 (R4-16): saiu "N Membros na equipe" — lia uma coluna que não existe (sempre 0) */}
                    <span />
                    {/* BOTÃO FINANCEIRO: SÓ APARECE PARA ADMIN/OWNER */}
                    {canViewFinance && (
                      <button onClick={() => { setSelectedProject(proj); setShowFinanceModal(true); }} className="text-xs font-bold text-green-700 bg-green-50 px-3 py-1.5 rounded-lg hover:bg-green-100 flex items-center gap-1 transition-colors border border-green-100">
                        <DollarSign size={14} /> FINANCEIRO
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 2. RENDERIZAÇÃO CORRETA DO MODAL NOVO */}
      {showFinanceModal && selectedProject && (
        <ProjectFinanceModal
          isOpen={showFinanceModal} // Prop correta
          projectId={selectedProject.id} // Prop correta
          onClose={() => setShowFinanceModal(false)} // Prop correta
        />
      )}

      <NewProjectModal
        isOpen={showNewProjectModal}
        onClose={() => setShowNewProjectModal(false)}
        onSuccess={handleProjectCreated}
        onCreated={(id) => openFromHere(`/projects/${id}?tab=processos`)}
        initialClientId={client.archived ? undefined : client.id} // o arquivado não está na lista do modal
      />
    </div>
  );
};

export default ClientDetails;