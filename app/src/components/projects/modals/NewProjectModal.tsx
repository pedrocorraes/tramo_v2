import React, { useState, useEffect, useRef } from 'react';
import { projectService, ProjectTemplate } from '../../../services/projectService';
import { clientService } from '../../../services/clientService';
import { X, User, Layout, AlertCircle, Search, ChevronDown, Check, Plus, Loader2, Lock } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { findSimilarName } from '../../../utils/similarName.ts';
import { joinWithE } from '../../../utils/plural.ts';
import { useCategoriasReceita } from '../../../hooks/useCategoriasReceita.ts';
import NovaCategoriaInline from '../../finance/NovaCategoriaInline.tsx';
import type { Categoria } from '../../../services/categoryService.ts';

interface NewProjectModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    /** Item 274.15: chamado com o id do projeto criado — quem chama abre o projeto (aba Processos) */
    onCreated?: (projectId: string) => void;
    /** Aberto a partir da ficha de um cliente: o campo Cliente já vem com ele (dá para trocar) */
    initialClientId?: string;
}

interface Client {
    id: string;
    name?: string;
    nome?: string;
    archived?: boolean | null; // Item 275.7: o aviso de nome parecido olha também os arquivados
}

const NewProjectModal: React.FC<NewProjectModalProps> = ({ isOpen, onClose, onSuccess, onCreated, initialClientId }) => {
    const { user } = useAuth();
    // Item 274.16: cliente novo sem sair da janela — só quem pode cadastrar cliente (manager+, Q-D.2)
    const canCreateClient = ['owner', 'admin', 'manager'].includes(user?.role || '');
    const [newClientOpen, setNewClientOpen] = useState(false);
    const [newClient, setNewClient] = useState({ nome: '', telefone: '', email: '' });
    const [newClientSaving, setNewClientSaving] = useState(false);
    const [newClientError, setNewClientError] = useState<string | null>(null);
    const [similarClient, setSimilarClient] = useState<Client | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Dados
    const [templates, setTemplates] = useState<ProjectTemplate[]>([]);
    const [clients, setClients] = useState<Client[]>([]);
    // R3 (ajustes do Ralph, 09/11/2026): as categorias de receita vêm do FinanceContext (regra única em useCategoriasReceita):
    // a lista espera a criação das padrão terminar e se atualiza sozinha — antes era lida direto aqui e podia vir pela
    // metade; a criação quando lê zero (Item 298, D6) continua, pela mesma promessa única da aba
    const categoriasReceita = useCategoriasReceita({ ativo: isOpen, semearSeVazio: true });
    const categories = categoriasReceita.principais;
    // R1 (ajustes do Ralph, 09/11/2026): "+ Nova categoria" sem sair da janela, como o "Novo cliente" — só para quem o
    // banco deixa gravar categoria (owner e admin, pelo hook); a criada entra na lista já selecionada
    const [newCategoryOpen, setNewCategoryOpen] = useState(false);
    const handleCategoriaCriada = async (categoria: Categoria) => {
        setFormData(prev => ({ ...prev, categoryId: categoria.id }));
        setNewCategoryOpen(false);
        await categoriasReceita.registrarCriada(categoria);
    };

    // Form Data
    // Item 272.15: data de início (oficial) já vem com hoje, editável — quem cadastra projeto antigo põe a data certa
    const todayInput = () => new Date().toLocaleDateString('en-CA');
    const [formData, setFormData] = useState({
        name: '',
        clientId: '',
        categoryId: '',
        templateId: '',
        startDate: todayInput()
    });

    // Estados para o AutoComplete de Clientes
    const [isClientDropdownOpen, setIsClientDropdownOpen] = useState(false);
    const [clientSearchTerm, setClientSearchTerm] = useState('');
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (isOpen) {
            loadInitialData();
            setClientSearchTerm('');
            setIsClientDropdownOpen(false);
            setNewClientOpen(false); // Item 274.16
            setNewCategoryOpen(false); // R1
            setSimilarClient(null);
            if (initialClientId) setFormData(prev => ({ ...prev, clientId: initialClientId })); // Item 300 (R4-16)
        }
    }, [isOpen, initialClientId]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsClientDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const loadInitialData = async () => {
        setLoading(true);
        setError(null);
        try {
            const clientsRes = await clientService.getClientsByUser(); // R3: as categorias vêm do FinanceContext

            // Modelos ativos que o escritório não escondeu (reversível em "Modelos ocultos"), os mais novos primeiro
            const templatesRes = await projectService.getProjectTemplates();
            if (templatesRes.success && templatesRes.data) {
                setTemplates([...templatesRes.data].sort((a: any, b: any) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0)));
            }
            if (clientsRes.success) setClients((clientsRes.data || []) as Client[]);

        } catch (err) {
            console.error('Error loading modal data:', err);
            setError('Erro ao carregar dados iniciais');
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // Item 275.12: cliente arquivado escolhido (por qualquer caminho) não serve — antes caía na mensagem genérica
        if (formData.clientId && !clients.some(c => c.id === formData.clientId && !c.archived)) {
            const allRes = await clientService.getClientsByUser(true);
            const chosen = (allRes.data as unknown as Client[] | undefined)?.find(c => c.id === formData.clientId);
            if (chosen?.archived) { setError('Este cliente está arquivado. Reative-o para usar.'); return; }
            if (allRes.success && !chosen) { setError('O cliente escolhido não existe mais. Escolha outro.'); return; }
        }

        // Item 275.12: a mensagem diz só o que falta (antes pedia os três mesmo com o Cliente preenchido)
        const missing = [!formData.name && 'Nome', !formData.clientId && 'Cliente', !formData.categoryId && 'Categoria'].filter(Boolean) as string[];
        if (missing.length > 0) {
            setError(`Por favor, preencha ${joinWithE(missing)}.`);
            return;
        }

        setLoading(true);
        setError(null);

        try {
            // Item 271.14 (#56): nome de projeto repetido no escritório bloqueia
            const dup = await projectService.titleExists(formData.name.trim());
            if (!dup.success) throw new Error(dup.error || 'Erro ao conferir o nome do projeto.');
            if (dup.exists) throw new Error('Já existe um projeto com esse nome no escritório. Escolha outro nome.');

            const result = await projectService.createProject({
                nomeProject: formData.name,
                clienteId: formData.clientId,
                categoriaId: formData.categoryId,
                templateId: formData.templateId || undefined,
                status: 'Em Andamento', // Item 266 (R1): projeto novo nasce em produção; o progresso nasce vazio
                startDate: formData.startDate || null // Item 272.15
            });

            if (!result.success) {
                throw new Error(result.error || 'Erro desconhecido ao criar projeto');
            }

            onSuccess();
            onClose();
            // Item 274.15: abre o projeto novo em vez de voltar para a lista
            if (onCreated && result.data?.id) onCreated(String(result.data.id));

            setFormData({ name: '', clientId: '', categoryId: '', templateId: '', startDate: todayInput() });
            setClientSearchTerm('');

        } catch (err: any) {
            console.error('Erro ao criar projeto:', err);
            setError(err.message || 'Ocorreu um erro ao salvar o projeto.');
        } finally {
            setLoading(false);
        }
    };

    const clientName = (client: Client) => client.name || client.nome || '';

    // Item 274.16: abre o formulário curto, já com o que foi digitado na busca
    const openNewClientForm = () => {
        setNewClient({ nome: clientSearchTerm.trim(), telefone: '', email: '' });
        setNewClientError(null);
        setSimilarClient(null);
        setIsClientDropdownOpen(false);
        setNewClientOpen(true);
    };

    const closeNewClientForm = () => {
        setNewClientOpen(false);
        setSimilarClient(null);
        setNewClientError(null);
    };

    const selectClient = (client: Client) => {
        setFormData(prev => ({ ...prev, clientId: client.id }));
        setClientSearchTerm('');
        setIsClientDropdownOpen(false);
    };

    // Item 275.12: o parecido encontrado está arquivado → reativa (o banco confere) e já seleciona
    const reactivateAndUse = async (client: Client) => {
        setNewClientSaving(true);
        setNewClientError(null);
        try {
            const res = await clientService.setArchived(client.id, false);
            if (!res.success) { setNewClientError(`Não foi possível reativar o cliente: ${res.error}`); return; }
            const reactivated = { ...client, archived: false };
            setClients(prev => (prev.some(c => c.id === client.id)
                ? prev.map(c => (c.id === client.id ? reactivated : c))
                : [...prev, reactivated].sort((a, b) => clientName(a).localeCompare(clientName(b), 'pt-BR'))));
            selectClient(reactivated);
            closeNewClientForm();
        } finally {
            setNewClientSaving(false);
        }
    };

    // Salva o cliente com os mesmos campos obrigatórios do cadastro (só o nome); nome parecido com um cliente
    // que já existe (maiúsculas, acentos, espaços, pontuação — Item 272.29) oferece usar o existente antes de criar
    const saveNewClient = async (force = false) => {
        const nome = newClient.nome.trim();
        if (!nome) { setNewClientError('Informe o nome do cliente.'); return; }
        if (!force) {
            // Item 275.7: compara também com os clientes arquivados (a lista do seletor só tem os ativos)
            const allRes = await clientService.getClientsByUser(true);
            const pool = (allRes.success && allRes.data ? (allRes.data as unknown as Client[]) : clients);
            const similar = findSimilarName(pool, clientName, nome);
            if (similar) { setSimilarClient(similar); return; }
        }
        setNewClientSaving(true);
        setNewClientError(null);
        try {
            const res = await clientService.createClient({
                nomeCompleto: nome,
                telefone: newClient.telefone.trim() || undefined,
                email: newClient.email.trim() || null,
                tipoPessoa: 'fisica'
            });
            if (!res.success || !res.data) { setNewClientError(res.error || 'Não foi possível salvar o cliente.'); return; }
            const created = res.data as unknown as Client;
            setClients(prev => [...prev, created].sort((a, b) => clientName(a).localeCompare(clientName(b), 'pt-BR')));
            selectClient(created);
            closeNewClientForm();
        } catch (err: any) {
            setNewClientError(err?.message || 'Não foi possível salvar o cliente.');
        } finally {
            setNewClientSaving(false);
        }
    };

    const filteredClients = clients.filter(client => {
        const name = client.name || client.nome || '';
        return name.toLowerCase().includes(clientSearchTerm.toLowerCase());
    });

    const selectedClient = clients.find(c => c.id === formData.clientId);
    // R4 (ajustes do Ralph; decisão do Pedro de 10/11/2026): aberto pela ficha do cliente, o cliente é fixo — não troca
    const clientLocked = Boolean(initialClientId);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50/50">
                    <div className="flex items-center space-x-2">
                        <Layout className="w-5 h-5 text-primary-600" />
                        <h2 className="text-xl font-bold text-gray-800">Novo Projeto</h2>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors p-1 rounded-full hover:bg-gray-100">
                        <X className="w-6 h-6" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
                    {error && (
                        <div className="flex items-center space-x-2 p-3 bg-red-50 text-red-700 rounded-lg text-sm border border-red-100">
                            <AlertCircle className="w-4 h-4 flex-shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    <div className="space-y-4">
                        {/* NOME DO PROJETO */}
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Nome do Projeto *</label>
                            <input
                                type="text"
                                required
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                className="w-full px-4 py-2.5 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
                                placeholder="Ex: Reforma Apartamento 402"
                            />
                        </div>

                        {/* CLIENTE - AUTOCOMPLETE COM LUPA DINÂMICA */}
                        <div ref={dropdownRef}>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Cliente *</label>
                            {/* R4 (ajustes do Ralph; decisão do Pedro de 10/11/2026): pela ficha do cliente, a caixa mostra o nome, travada,
                                e a dica diz por onde criar para outro cliente; pelos outros caminhos (Meus Projetos, Pipeline…), o seletor de sempre */}
                            {clientLocked ? (
                                <div>
                                    <div
                                        className="w-full px-4 py-2.5 bg-white border border-gray-300 rounded-lg flex items-center gap-2 cursor-default"
                                        aria-disabled="true"
                                        title="Projeto deste cliente. Para outro cliente, abra pela ficha dele ou por Meus Projetos."
                                    >
                                        <User className="w-4 h-4 text-gray-400 flex-shrink-0" />
                                        <span className="text-gray-900 flex-1 truncate">{selectedClient?.name || selectedClient?.nome || 'Carregando o cliente…'}</span>
                                        <Lock className="w-4 h-4 text-gray-400 flex-shrink-0" aria-hidden="true" />
                                    </div>
                                    <p className="text-xs text-gray-500 mt-1">Projeto deste cliente. Para outro cliente, abra pela ficha dele ou por Meus Projetos.</p>
                                </div>
                            ) : (
                            <div className="relative">
                                {/* Botão/Input que abre o dropdown */}
                                <div
                                    className={`w-full px-4 py-2.5 bg-white border rounded-lg flex items-center justify-between cursor-pointer focus-within:ring-2 focus-within:ring-primary-500 focus-within:border-primary-500 ${isClientDropdownOpen ? 'border-primary-500 ring-2 ring-primary-500' : 'border-gray-300'}`}
                                    onClick={() => {
                                        // UX: Clicar na caixa (branco) sempre abre a lista
                                        setIsClientDropdownOpen(true);
                                    }}
                                >
                                    <div className="flex items-center gap-2 flex-1">
                                        {/* Lupa ou Ícone de Usuário */}
                                        {isClientDropdownOpen ? (
                                            <Search className="w-4 h-4 text-primary-500 flex-shrink-0 animate-in fade-in" />
                                        ) : (
                                            <User className="w-4 h-4 text-gray-400 flex-shrink-0" />
                                        )}

                                        {!isClientDropdownOpen && formData.clientId ? (
                                            <span
                                                className="text-gray-900 w-full"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setIsClientDropdownOpen(true);
                                                }}
                                            >
                                                {selectedClient?.name || selectedClient?.nome}
                                            </span>
                                        ) : (
                                            <input
                                                type="text"
                                                className="w-full outline-none text-gray-900 placeholder-gray-400 bg-transparent"
                                                placeholder={formData.clientId ? "Alterar cliente..." : "Buscar cliente..."}
                                                value={clientSearchTerm}
                                                onChange={(e) => {
                                                    setClientSearchTerm(e.target.value);
                                                    setIsClientDropdownOpen(true);
                                                }}
                                                autoFocus={isClientDropdownOpen}
                                                onClick={(e) => {
                                                    // UX FIX: Clicar no texto AGORA ABRE A LISTA
                                                    e.stopPropagation();
                                                    setIsClientDropdownOpen(true);
                                                }}
                                            />
                                        )}
                                    </div>

                                    {/* Setinha: Clicar nela ainda permite alternar (abrir/fechar) */}
                                    <div
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setIsClientDropdownOpen(!isClientDropdownOpen);
                                        }}
                                        className="p-1"
                                    >
                                        <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${isClientDropdownOpen ? 'rotate-180' : ''}`} />
                                    </div>
                                </div>

                                {/* Lista Dropdown */}
                                {isClientDropdownOpen && (
                                    <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                                        {canCreateClient && (
                                            <button
                                                type="button"
                                                onClick={openNewClientForm}
                                                className="w-full px-4 py-2.5 text-left text-sm font-semibold text-primary-700 hover:bg-primary-50 flex items-center gap-2 border-b border-gray-100"
                                            >
                                                <Plus className="w-4 h-4" />
                                                Novo cliente{clientSearchTerm.trim() ? ` "${clientSearchTerm.trim()}"` : ''}
                                            </button>
                                        )}
                                        {filteredClients.length > 0 ? (
                                            filteredClients.map(client => (
                                                <div
                                                    key={client.id}
                                                    className={`px-4 py-2.5 hover:bg-primary-50 cursor-pointer flex items-center justify-between group ${formData.clientId === client.id ? 'bg-primary-50' : ''}`}
                                                    onClick={() => {
                                                        setFormData({ ...formData, clientId: client.id });
                                                        setClientSearchTerm('');
                                                        setIsClientDropdownOpen(false);
                                                    }}
                                                >
                                                    <span className={`text-sm ${formData.clientId === client.id ? 'text-primary-700 font-medium' : 'text-gray-700 group-hover:text-primary-700'}`}>
                                                        {client.name || client.nome}
                                                    </span>
                                                    {formData.clientId === client.id && (
                                                        <Check className="w-4 h-4 text-primary-600" />
                                                    )}
                                                </div>
                                            ))
                                        ) : (
                                            <div className="px-4 py-3 text-sm text-gray-500 text-center">
                                                Nenhum cliente encontrado.
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                            )}

                            {/* Item 274.16: cliente novo sem sair da janela (nome obrigatório, como no cadastro) */}
                            {newClientOpen && (
                                <div className="mt-2 p-4 border border-primary-200 bg-primary-50/40 rounded-lg space-y-3">
                                    <p className="text-sm font-semibold text-gray-800">Novo cliente</p>
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-600 mb-1">Nome completo *</label>
                                        <input
                                            type="text"
                                            autoFocus
                                            value={newClient.nome}
                                            onChange={(e) => { setNewClient({ ...newClient, nome: e.target.value }); setSimilarClient(null); }}
                                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!similarClient) saveNewClient(); } }}
                                            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none text-sm"
                                            placeholder="Nome do cliente"
                                        />
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-600 mb-1">Telefone</label>
                                            <input
                                                type="tel"
                                                value={newClient.telefone}
                                                onChange={(e) => setNewClient({ ...newClient, telefone: e.target.value })}
                                                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!similarClient) saveNewClient(); } }}
                                                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none text-sm"
                                                placeholder="(00) 00000-0000"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-600 mb-1">E-mail</label>
                                            <input
                                                type="email"
                                                value={newClient.email}
                                                onChange={(e) => setNewClient({ ...newClient, email: e.target.value })}
                                                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!similarClient) saveNewClient(); } }}
                                                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none text-sm"
                                                placeholder="email@exemplo.com"
                                            />
                                        </div>
                                    </div>
                                    {newClientError && <p className="text-xs text-red-600 font-medium">{newClientError}</p>}
                                    {similarClient ? (
                                        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-2">
                                            {similarClient.archived ? (
                                                <p className="text-sm text-amber-800">
                                                    Já existe um cliente <strong>arquivado</strong> com nome parecido: <strong>{clientName(similarClient)}</strong>. Reativar e usar esse cliente, ou criar um novo?
                                                </p>
                                            ) : (
                                                <p className="text-sm text-amber-800">
                                                    Já existe um cliente com nome parecido: <strong>{clientName(similarClient)}</strong>. Usar o existente?
                                                </p>
                                            )}
                                            <div className="flex flex-wrap gap-2">
                                                {similarClient.archived ? (
                                                    <button
                                                        type="button"
                                                        disabled={newClientSaving}
                                                        onClick={() => reactivateAndUse(similarClient)}
                                                        className="px-3 py-1.5 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50"
                                                    >
                                                        Reativar e usar
                                                    </button>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => { selectClient(similarClient); closeNewClientForm(); }}
                                                        className="px-3 py-1.5 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700"
                                                    >
                                                        Usar o existente
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    disabled={newClientSaving}
                                                    onClick={() => saveNewClient(true)}
                                                    className="px-3 py-1.5 text-sm font-medium border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                                                >
                                                    {similarClient.archived ? 'Criar novo' : 'Criar mesmo assim'}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setSimilarClient(null)}
                                                    className="px-3 py-1.5 text-sm font-medium text-gray-500 hover:text-gray-700"
                                                >
                                                    Voltar
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex justify-end gap-2">
                                            <button
                                                type="button"
                                                disabled={newClientSaving}
                                                onClick={closeNewClientForm}
                                                className="px-3 py-1.5 text-sm font-medium border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                                            >
                                                Cancelar
                                            </button>
                                            <button
                                                type="button"
                                                disabled={newClientSaving || !newClient.nome.trim()}
                                                onClick={() => saveNewClient()}
                                                className="px-3 py-1.5 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 flex items-center gap-2"
                                            >
                                                {newClientSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                                                Salvar cliente
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* DATA DE INÍCIO — Item 272.15 */}
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Data de início *</label>
                            <input
                                type="date"
                                required
                                value={formData.startDate}
                                onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                                className="w-full px-4 py-2.5 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
                            />
                            <p className="text-xs text-gray-400 mt-1">Data oficial do projeto — para um projeto antigo, coloque quando ele começou de verdade (Métricas usam esta data).</p>
                        </div>

                        {/* CATEGORIA — R3: a lista do FinanceContext; enquanto as padrão nascem, "Carregando"; vazia, diz o que fazer.
                            R1: "+ Nova categoria" ao lado do rótulo, só para quem pode criar */}
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label className="block text-sm font-semibold text-gray-700">Categoria de Receita *</label>
                                {categoriasReceita.podeCriar && !newCategoryOpen && (
                                    <button
                                        type="button"
                                        onClick={() => setNewCategoryOpen(true)}
                                        className="text-xs font-semibold text-primary-700 hover:text-primary-800 flex items-center gap-1"
                                    >
                                        <Plus className="w-3.5 h-3.5" />
                                        Nova categoria
                                    </button>
                                )}
                            </div>
                            <select
                                required
                                value={formData.categoryId}
                                onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                                disabled={!categoriasReceita.prontas}
                                className="w-full px-4 py-2.5 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <option value="">
                                    {!categoriasReceita.prontas ? 'Carregando categorias...' : categories.length === 0 ? 'Nenhuma categoria de receita' : 'Selecionar Categoria'}
                                </option>
                                {categories.map(cat => (
                                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                                ))}
                            </select>
                            {categoriasReceita.avisoVazio && (
                                <p className="mt-1.5 text-xs text-amber-700 flex flex-wrap items-center gap-x-2">
                                    <span>{categoriasReceita.avisoVazio}</span>
                                    {categoriasReceita.erroDeLeitura && (
                                        <button type="button" onClick={() => void categoriasReceita.refreshCategorias()} className="font-semibold underline">
                                            Tentar de novo
                                        </button>
                                    )}
                                </p>
                            )}
                            {/* R1: a caixinha da categoria nova (nome; o resto com os padrões de Financeiro › Categorias) */}
                            {newCategoryOpen && (
                                <NovaCategoriaInline
                                    existentes={categories}
                                    onCreated={handleCategoriaCriada}
                                    onCancel={() => setNewCategoryOpen(false)}
                                />
                            )}
                        </div>

                        {/* TEMPLATE */}
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Modelo de Processo (Template)</label>
                            <select
                                value={formData.templateId}
                                onChange={(e) => setFormData({ ...formData, templateId: e.target.value })}
                                className="w-full px-4 py-2.5 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
                                disabled={loading}
                            >
                                <option value="">
                                    {loading ? "Carregando templates..." : "Selecionar Template (Opcional)"}
                                </option>
                                {templates.map(template => (
                                    <option key={template.id} value={template.id}>
                                        {template.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="flex items-center justify-end space-x-3 pt-2 border-t border-gray-100">
                        <button type="button" onClick={onClose} className="px-6 py-2.5 text-sm font-semibold text-gray-600 hover:text-gray-800">Cancelar</button>
                        <button type="submit" disabled={loading} className="px-8 py-2.5 bg-primary-600 text-white text-sm font-bold rounded-lg hover:bg-primary-700 flex items-center space-x-2">
                            {loading ? <span>Criando...</span> : <span>Criar Projeto</span>}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default NewProjectModal;