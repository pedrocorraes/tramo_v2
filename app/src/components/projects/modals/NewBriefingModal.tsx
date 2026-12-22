import React, { useState, useEffect, useRef } from 'react';
import { X, Layout, User, Briefcase, Search, ChevronDown, Check, AlertCircle } from 'lucide-react';
import { clientService } from '../../../services/clientService';
import { projectService } from '../../../services/projectService';
import { briefingService } from '../../../services/briefingService';

interface NewBriefingModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: (projectId: string, templateId: string) => void;
    /** Item 302 (Parte 1): um briefing por projeto — "Abrir" no projeto que já tem briefing leva à leitura dele */
    onOpenExisting?: (briefingId: string) => void;
    selectedTemplateId: string;
    templateName: string;
}

interface Client {
    id: string;
    name?: string;
    nome?: string;
}

interface Project {
    id: string;
    nome_project: string;
    client_id: string;
}

const NewBriefingModal: React.FC<NewBriefingModalProps> = ({
    isOpen,
    onClose,
    onSuccess,
    onOpenExisting,
    selectedTemplateId,
    templateName
}) => {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Dados
    const [clients, setClients] = useState<Client[]>([]);
    const [projects, setProjects] = useState<Project[]>([]);
    // Item 302 (Parte 1): projeto → id do briefing que ele já tem (um por projeto; o mais recente, se houver mais de um)
    const [briefingByProject, setBriefingByProject] = useState<Map<string, string>>(new Map());

    // Form Data
    const [clientId, setClientId] = useState('');
    const [projectId, setProjectId] = useState('');

    // Estados de UI
    const [clientSearchTerm, setClientSearchTerm] = useState('');
    const [isClientDropdownOpen, setIsClientDropdownOpen] = useState(false);
    const [isProjectDropdownOpen, setIsProjectDropdownOpen] = useState(false); // Novo estado para Projeto

    // Refs para click outside
    const clientDropdownRef = useRef<HTMLDivElement>(null);
    const clientInputRef = useRef<HTMLInputElement>(null);
    const projectDropdownRef = useRef<HTMLDivElement>(null); // Novo ref para Projeto

    useEffect(() => {
        if (isOpen) {
            loadData();
            setClientId('');
            setProjectId('');
            setClientSearchTerm('');
            setError(null);
            setIsClientDropdownOpen(false);
            setIsProjectDropdownOpen(false);
        }
    }, [isOpen]);

    // Fecha dropdowns ao clicar fora
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (clientDropdownRef.current && !clientDropdownRef.current.contains(event.target as Node)) {
                setIsClientDropdownOpen(false);
            }
            if (projectDropdownRef.current && !projectDropdownRef.current.contains(event.target as Node)) {
                setIsProjectDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [clientsRes, projectsRes, briefingsRes] = await Promise.all([
                clientService.getClientsByUser(),
                projectService.getProjectsByUser(),
                briefingService.getBriefingsByUser(),
            ]);

            if (clientsRes.success) setClients((clientsRes.data || []) as Client[]);
            if (briefingsRes.success) {
                // a lista vem do mais recente para o mais antigo: o primeiro de cada projeto é o que "Abrir" abre
                const map = new Map<string, string>();
                (briefingsRes.data || []).forEach((b) => { if (b.project_id && !map.has(b.project_id)) map.set(b.project_id, b.id); });
                setBriefingByProject(map);
            }

            if (projectsRes.success && projectsRes.data) {
                const mappedProjects = projectsRes.data.map((p: any) => ({
                    id: p.id,
                    nome_project: p.nome_project || p.title,
                    client_id: p.client_id || p.cliente_id
                }));
                setProjects(mappedProjects);
            }

        } catch (err) {
            console.error('Erro ao carregar dados:', err);
            setError('Erro ao carregar lista de clientes e projetos.');
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!clientId || !projectId) {
            setError('Por favor, selecione um Cliente e um Projeto.');
            return;
        }
        if (briefingByProject.has(projectId)) {
            setError('Este projeto já tem um briefing. Abra o que existe.');
            return;
        }
        onSuccess(projectId, selectedTemplateId);
        onClose();
    };

    // Filtros e Seleções
    const filteredClients = clients.filter(c => {
        const name = c.name || c.nome || '';
        return name.toLowerCase().includes(clientSearchTerm.toLowerCase());
    });

    const clientProjects = projects.filter(p => p.client_id === clientId);
    const selectedClient = clients.find(c => c.id === clientId);
    const selectedProject = projects.find(p => p.id === projectId);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">

                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50/50">
                    <div className="flex items-center space-x-2">
                        <Layout className="w-5 h-5 text-primary-600" />
                        <h2 className="text-lg font-bold text-gray-800">Novo Briefing</h2>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors p-1 rounded-full hover:bg-gray-100">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-5">

                    {/* Template Info - CORES CORRIGIDAS (Primary) */}
                    <div className="bg-primary-50 p-3 rounded-lg border border-primary-100 flex items-center gap-3">
                        <div className="bg-primary-100 p-2 rounded-md">
                            <Layout className="w-4 h-4 text-primary-600" />
                        </div>
                        <div>
                            <p className="text-xs text-primary-600 font-semibold uppercase">Modelo Selecionado</p>
                            <p className="text-sm font-bold text-primary-900">{templateName}</p>
                        </div>
                    </div>

                    {error && (
                        <div className="flex items-center space-x-2 p-3 bg-red-50 text-red-700 rounded-lg text-sm border border-red-100">
                            <AlertCircle className="w-4 h-4 flex-shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    {/* --- CAMPO 1: CLIENTE (Custom Dropdown com Autocomplete) --- */}
                    <div ref={clientDropdownRef}>
                        <label className="block text-sm font-semibold text-gray-700 mb-1.5">Cliente</label>
                        <div className="relative">
                            <div
                                className={`w-full px-4 py-2.5 bg-white border rounded-lg flex items-center justify-between cursor-pointer focus-within:ring-2 focus-within:ring-primary-500 ${isClientDropdownOpen ? 'border-primary-500 ring-2 ring-primary-500' : 'border-gray-300'}`}
                                onClick={() => {
                                    setIsClientDropdownOpen(true);
                                    setTimeout(() => clientInputRef.current?.focus(), 0);
                                }}
                            >
                                <div className="flex items-center gap-2 flex-1">
                                    {isClientDropdownOpen ? (
                                        <Search className="w-4 h-4 text-primary-500 animate-in fade-in" />
                                    ) : (
                                        <User className="w-4 h-4 text-gray-400" />
                                    )}

                                    {!isClientDropdownOpen && clientId ? (
                                        <span className="text-gray-900 w-full">{selectedClient?.name || selectedClient?.nome}</span>
                                    ) : (
                                        <input
                                            ref={clientInputRef}
                                            type="text"
                                            className="w-full outline-none text-gray-900 placeholder-gray-400 bg-transparent"
                                            placeholder={clientId ? "Alterar cliente..." : "Buscar cliente..."}
                                            value={clientSearchTerm}
                                            onChange={(e) => {
                                                setClientSearchTerm(e.target.value);
                                                if (e.target.value === '') setClientId('');
                                            }}
                                        />
                                    )}
                                </div>
                                <ChevronDown
                                    className={`w-4 h-4 text-gray-400 transition-transform ${isClientDropdownOpen ? 'rotate-180' : ''}`}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setIsClientDropdownOpen(!isClientDropdownOpen);
                                    }}
                                />
                            </div>

                            {isClientDropdownOpen && (
                                <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                                    {filteredClients.length > 0 ? (
                                        filteredClients.map(client => (
                                            <div
                                                key={client.id}
                                                className={`px-4 py-2.5 hover:bg-primary-50 cursor-pointer flex items-center justify-between group ${clientId === client.id ? 'bg-primary-50' : ''}`}
                                                onClick={() => {
                                                    setClientId(client.id);
                                                    setProjectId('');
                                                    setClientSearchTerm('');
                                                    setIsClientDropdownOpen(false);
                                                }}
                                            >
                                                <span className={`text-sm ${clientId === client.id ? 'text-primary-700 font-medium' : 'text-gray-700'}`}>
                                                    {client.name || client.nome}
                                                </span>
                                                {clientId === client.id && <Check className="w-4 h-4 text-primary-600" />}
                                            </div>
                                        ))
                                    ) : (
                                        <div className="px-4 py-3 text-sm text-gray-500 text-center">Nenhum cliente encontrado.</div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* --- CAMPO 2: PROJETO (Custom Dropdown) --- */}
                    {/* Substituí o <select> nativo por um dropdown customizado igual ao de cliente para garantir as cores Primary */}
                    <div ref={projectDropdownRef}>
                        <label className="block text-sm font-semibold text-gray-700 mb-1.5">Projeto</label>
                        <div className="relative">
                            <div
                                className={`w-full px-4 py-2.5 bg-white border rounded-lg flex items-center justify-between cursor-pointer focus-within:ring-2 focus-within:ring-primary-500 
                                    ${!clientId ? 'bg-gray-50 cursor-not-allowed opacity-70' : ''}
                                    ${isProjectDropdownOpen ? 'border-primary-500 ring-2 ring-primary-500' : 'border-gray-300'}
                                `}
                                onClick={() => {
                                    if (clientId) setIsProjectDropdownOpen(!isProjectDropdownOpen);
                                }}
                            >
                                <div className="flex items-center gap-2 flex-1 overflow-hidden">
                                    <Briefcase className={`w-4 h-4 ${isProjectDropdownOpen ? 'text-primary-500' : 'text-gray-400'}`} />

                                    <span className={`text-sm block truncate ${projectId ? 'text-gray-900' : 'text-gray-400'}`}>
                                        {!clientId
                                            ? "Selecione um cliente primeiro"
                                            : selectedProject
                                                ? selectedProject.nome_project
                                                : clientProjects.length === 0
                                                    ? "Nenhum projeto encontrado"
                                                    : "Selecionar Projeto"}
                                    </span>
                                </div>
                                <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${isProjectDropdownOpen ? 'rotate-180' : ''}`} />
                            </div>

                            {/* Dropdown Menu do Projeto */}
                            {isProjectDropdownOpen && clientId && clientProjects.length > 0 && (
                                <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto animate-in fade-in zoom-in-95 duration-100">
                                    {clientProjects.map(p => {
                                        // Item 302 (Parte 1): um briefing por projeto — o que já tem aparece desligado, com "Abrir"
                                        const existingId = briefingByProject.get(p.id);
                                        if (existingId) {
                                            return (
                                                <div
                                                    key={p.id}
                                                    className="px-4 py-2.5 flex items-center justify-between gap-2 bg-gray-50 cursor-not-allowed"
                                                    title="Este projeto já tem um briefing"
                                                >
                                                    <span className="text-sm text-gray-400 truncate">
                                                        {p.nome_project}
                                                        <span className="ml-1.5 text-xs text-gray-400">· já tem briefing</span>
                                                    </span>
                                                    {onOpenExisting && (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => { e.stopPropagation(); onOpenExisting(existingId); }}
                                                            className="shrink-0 text-xs font-semibold text-primary-700 hover:underline"
                                                        >
                                                            Abrir
                                                        </button>
                                                    )}
                                                </div>
                                            );
                                        }
                                        return (
                                            <div
                                                key={p.id}
                                                className={`px-4 py-2.5 hover:bg-primary-50 cursor-pointer flex items-center justify-between group ${projectId === p.id ? 'bg-primary-50' : ''}`}
                                                onClick={() => {
                                                    setProjectId(p.id);
                                                    setIsProjectDropdownOpen(false);
                                                }}
                                            >
                                                <span className={`text-sm ${projectId === p.id ? 'text-primary-700 font-medium' : 'text-gray-700'}`}>
                                                    {p.nome_project}
                                                </span>
                                                {projectId === p.id && <Check className="w-4 h-4 text-primary-600" />}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center justify-end space-x-3 pt-2">
                        <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-semibold text-gray-600 hover:text-gray-800">Cancelar</button>
                        <button
                            type="submit"
                            disabled={!projectId || loading}
                            className="px-6 py-2 bg-primary-600 text-white text-sm font-bold rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                        >
                            {loading ? 'Iniciando...' : 'Iniciar Briefing'}
                        </button>
                    </div>

                </form>
            </div>
        </div>
    );
};

export default NewBriefingModal;