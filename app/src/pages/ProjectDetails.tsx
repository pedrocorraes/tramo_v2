import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Navigate } from 'react-router-dom';
import { Loader2, AlertCircle, Layout, X, HardHat } from 'lucide-react';
import ProjectDetailsView from '../components/projects/ProjectDetailsView';
import ProposalDetailsView from '../components/projects/ProposalDetailsView';
import { projectService } from '../services/projectService';
import { useAuth } from '../contexts/AuthContext';
import { constructionTemplateService } from '../services/constructionTemplateService';
import { clientService } from '../services/clientService';
import { projectConstructionTrackerService } from '../services/projectConstructionTrackerService';
import { useCrmFunnel } from '../contexts/CrmFunnelContext';
import { proposalService, type Proposal } from '../services/proposalService.ts';
import { canSeeProposals, isOpenProposalProject } from '../utils/proposalAccess.ts';
import { useSystemDialog } from '../hooks/useSystemDialog.tsx';
import { usePlan } from '../contexts/PlanContext.tsx';
import UpgradeNotice, { canSeeUpgradeNotice } from '../components/plans/UpgradeNotice.tsx';
import { useHeaderBack, useOpenFromHere, useSearchParamsKeepingOrigin } from '../hooks/useBackNavigation.ts';

// ============================================================================
// MODAL: Select Task Template (existing)
// ============================================================================
const SelectTemplateModal = ({ isOpen, onClose, onConfirm }: { isOpen: boolean, onClose: () => void, onConfirm: (id: string) => Promise<void> }) => {
    const [templates, setTemplates] = useState<any[]>([]);
    const [selected, setSelected] = useState('');
    const [loading, setLoading] = useState(false);
    // Estado separado do `loading` do fetch da lista — protege contra duplo clique
    // enquanto addTemplateToProject() está em andamento (Item novo da auditoria,
    // relacionado ao Item 5, mesmo padrão de CloseContractModal em ProposalDetailsView.tsx).
    const [applying, setApplying] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setLoading(true);
            projectService.getProjectTemplates().then(res => {
                if (res.data) setTemplates(res.data);
                setLoading(false);
            });
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const handleConfirm = async () => {
        setApplying(true);
        try {
            await onConfirm(selected);
        } finally {
            setApplying(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999] p-4">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
                <div className="flex justify-between items-center px-6 py-4 border-b bg-gray-50">
                    <h3 className="text-lg font-bold flex items-center gap-2 text-gray-800">
                        <Layout className="text-primary-600" size={20} /> Aplicar Template
                    </h3>
                    <button onClick={onClose}><X className="text-gray-400 hover:text-gray-600" size={20} /></button>
                </div>
                <div className="p-6">
                    <p className="text-sm text-gray-500 mb-4">
                        Selecione um modelo para adicionar fases e tarefas a este projeto automaticamente.
                        Isso não apagará as tarefas existentes.
                    </p>
                    <select
                        className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-primary-500 bg-white"
                        value={selected}
                        onChange={(e) => setSelected(e.target.value)}
                    >
                        <option value="">Selecione um modelo...</option>
                        {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                    <div className="mt-6 flex justify-end gap-2">
                        <button onClick={onClose} className="px-4 py-2 text-gray-600 hover:bg-gray-50 rounded-lg text-sm font-medium">Cancelar</button>
                        <button
                            onClick={handleConfirm}
                            disabled={!selected || loading || applying}
                            className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 text-sm font-medium flex items-center gap-2"
                        >
                            {(loading || applying) && <Loader2 className="animate-spin" size={14} />}
                            {applying ? 'Aplicando...' : loading ? 'Carregando...' : 'Aplicar Template'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

// ============================================================================
// MODAL: Select Construction Template (new)
// ============================================================================
const SelectConstructionTemplateModal = ({ isOpen, onClose, onConfirm }: { isOpen: boolean, onClose: () => void, onConfirm: (id: string) => void }) => {
    const [templates, setTemplates] = useState<any[]>([]);
    const [selected, setSelected] = useState('');
    const [loading, setLoading] = useState(false);
    const [applying, setApplying] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setLoading(true);
            setSelected('');
            constructionTemplateService.getTemplates().then(res => {
                if (res.data) setTemplates(res.data);
                setLoading(false);
            });
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const handleConfirm = async () => {
        if (!selected) return;
        setApplying(true);
        await onConfirm(selected);
        setApplying(false);
    };

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999] p-4">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
                <div className="flex justify-between items-center px-6 py-4 border-b bg-primary-50">
                    <h3 className="text-lg font-bold flex items-center gap-2 text-gray-800">
                        <HardHat className="text-primary-600" size={20} /> Aplicar Roteiro de Obra
                    </h3>
                    <button onClick={onClose}><X className="text-gray-400 hover:text-gray-600" size={20} /></button>
                </div>
                <div className="p-6">
                    <p className="text-sm text-gray-500 mb-4">
                        {/* Item 300 (R4-5): os nomes da tela de hoje (antes "instanciar" e "Configurações → Templates") */}
                        Escolha um roteiro de obra: as etapas dele são criadas neste projeto.
                        Depois dá para acrescentar, reordenar ou remover etapas.
                    </p>
                    {loading ? (
                        <div className="flex items-center justify-center py-6">
                            <Loader2 className="animate-spin text-amber-500" size={24} />
                        </div>
                    ) : templates.length === 0 ? (
                        <p className="text-sm text-gray-400 italic text-center py-4">
                            Nenhum roteiro de obra cadastrado. Crie um em Processos e Templates › Roteiros de Obra — ou crie as etapas à mão na aba Obra.
                        </p>
                    ) : (
                        <select
                            className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-primary-400 bg-white"
                            value={selected}
                            onChange={(e) => setSelected(e.target.value)}
                        >
                            <option value="">Selecione um roteiro...</option>
                            {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                    )}
                    <div className="mt-6 flex justify-end gap-2">
                        <button onClick={onClose} className="px-4 py-2 text-gray-600 hover:bg-gray-50 rounded-lg text-sm font-medium">Cancelar</button>
                        <button
                            onClick={handleConfirm}
                            disabled={!selected || applying || loading}
                            className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 text-sm font-medium flex items-center gap-2"
                        >
                            {applying && <Loader2 className="animate-spin" size={14} />}
                            {applying ? 'Aplicando...' : 'Aplicar Roteiro'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

// ============================================================================
// PAGE
// ============================================================================
const ProjectDetailsPage: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { user } = useAuth();
    const plan = usePlan(); // Item 276.3
    // Item 304: a aba e a visão no endereço mudam sem perder de onde o projeto foi aberto (o voltar do cabeçalho)
    const [searchParams, setSearchParams] = useSearchParamsKeepingOrigin();
    // Item 274.9: avisos pela janela do sistema
    const { alert: systemAlert, dialog: systemDialog } = useSystemDialog();
    const { stages: crmStages } = useCrmFunnel();

    const [project, setProject] = useState<any>(null);
    const [client, setClient] = useState<any>(null);
    // Item 265 (#54) / Item 269: a linha de project_proposals (aberta ou com closed_at) — decide, com o status,
    // se a página é de proposta (isOpenProposalProject)
    const [proposal, setProposal] = useState<Proposal | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    // V1-16 (Item 305, Bloco 31): o banco não devolveu o projeto a quem é Coordenador ou Colaborador — volta ao Dashboard
    const [unreadable, setUnreadable] = useState(false);
    const [isEditMode, setIsEditMode] = useState(false);
    const [previousTab, setPreviousTab] = useState<string | null>(null);

    // Task template modal
    const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);

    // Construction template modal + refreshKey for tracker
    const [isConstructionTemplateModalOpen, setIsConstructionTemplateModalOpen] = useState(false);
    const [trackerRefreshKey, setTrackerRefreshKey] = useState(0);

    // Permissions
    const showFinancials = user?.role === 'owner' || user?.role === 'admin';
    const showBackButton = !['member', 'team'].includes(user?.role || '');
    const canAddTemplate = !project?.template_id && (user?.role === 'owner' || user?.role === 'admin' || user?.role === 'manager');

    const loadProjectData = useCallback(async () => {
        if (!id) return;
        setLoading(true);
        setError(null);
        setUnreadable(false);

        try {
            const projectRes = await projectService.getProjectById(id);
            if (!projectRes.success || !projectRes.data) {
                // V1-16 (Item 305, Bloco 31): o Colaborador só lê os projetos da equipe dele e os das tarefas dele. Sem a linha
                // (a API responde 404), o Coordenador e o Colaborador voltam ao Dashboard; a gestão vê "Projeto não encontrado."
                if (projectRes.error === 'Project not found' && (user?.role === 'team' || user?.role === 'member')) {
                    setUnreadable(true);
                    return;
                }
                throw new Error(projectRes.error && projectRes.error !== 'Project not found' ? projectRes.error : 'Projeto não encontrado.');
            }
            const projectData = projectRes.data;

            let clientData = null;
            if (projectData.client_id) {
                const { data: cli } = await clientService.getClientRowRaw(projectData.client_id);
                clientData = cli;
            }

            const finalProject = {
                ...projectData,
                nome_project: projectData.title,
                categoria: projectData.categoria ?? null,
                clienteName: clientData?.name || 'Sem cliente'
            };

            setProject(finalProject);
            setClient(clientData);

            // Item 265 (#54): só a proposta ABERTA leva à tela de proposta
            setProposal(await proposalService.getByProjectId(id));

        } catch (err: any) {
            console.error('Erro ao carregar projeto:', err);
            setError(err.message || 'Erro ao carregar projeto.');
        } finally {
            setLoading(false);
        }
    }, [id, user?.role]);

    useEffect(() => { loadProjectData(); }, [loadProjectData]);

    const handleSaveProject = async (updatedData: any) => {
        if (!id) return;
        try {
            // Sanitizar o payload antes do update removendo campos de join / dados não atualizáveis na tabela projects
            const {
                categoria,
                cliente,
                clienteName,
                templateName,
                clientUpdate,
                created_at,
                updated_at,
                ...sanitizedData
            } = updatedData;

            // Item 274.12: chega só o que mudou; sem mudança no projeto, não há o que gravar nele
            const hasProjectChanges = Object.keys(sanitizedData).length > 0;
            const result: { success: boolean; error?: string } = hasProjectChanges
                ? await projectService.updateProject(id, sanitizedData)
                : { success: true };
            if (result.success) {
                // Bidirectional client sync — Item 274.9: lê o resultado; recusa → aviso e os dados do cliente na tela
                // continuam os de antes (A12 / achado nº 8 da varredura)
                let clientSynced = false;
                if (clientUpdate && project?.client_id) {
                    const clientRes = await clientService.updateClient(project.client_id, clientUpdate);
                    clientSynced = clientRes.success;
                    if (!clientRes.success) {
                        await systemAlert(`O projeto foi salvo, mas os dados do cliente não foram atualizados: ${clientRes.error || 'o banco recusou a alteração'}.`);
                    }
                }
                if (clientSynced && clientUpdate) {
                    setClient((prev: any) => {
                        if (!prev) return prev;
                        return {
                            ...prev,
                            name: clientUpdate.name || prev.name,
                            email: clientUpdate.email || prev.email,
                            phone: clientUpdate.telefone || prev.phone,
                            cpf: clientUpdate.cpf || prev.cpf,
                            rg: clientUpdate.rg || prev.rg,
                            data_nascimento: clientUpdate.dataNascimento ? clientUpdate.dataNascimento.split('/').reverse().join('-') : prev.data_nascimento,
                            ocupacao: clientUpdate.ocupacao || prev.ocupacao,
                            rua: clientUpdate.endereco?.logradouro || prev.rua,
                            numero: clientUpdate.endereco?.numero || prev.numero,
                            complemento: clientUpdate.endereco?.complemento || prev.complemento,
                            bairro: clientUpdate.endereco?.bairro || prev.bairro,
                            cidade: clientUpdate.endereco?.cidade || prev.cidade,
                            estado: clientUpdate.endereco?.estado || prev.estado,
                            cep: clientUpdate.endereco?.cep || prev.cep,
                        };
                    });
                }

                // Atualizar o estado local imediatamente para atualizar o título no cabeçalho sem piscar ou recarregar
                setProject((prev: any) => {
                    if (!prev) return prev;
                    return {
                        ...prev,
                        nome_project: sanitizedData.nome_project || prev.nome_project,
                        title: sanitizedData.nome_project || prev.title,
                        clienteName: clientSynced && clientUpdate?.name ? clientUpdate.name : prev.clienteName,
                        status: sanitizedData.status !== undefined ? sanitizedData.status : prev.status,
                        progress: sanitizedData.progress !== undefined ? sanitizedData.progress : prev.progress,
                        budget: sanitizedData.budget !== undefined ? sanitizedData.budget : prev.budget,
                        observacoes_contratante: sanitizedData.observacoes_contratante !== undefined ? sanitizedData.observacoes_contratante : prev.observacoes_contratante,
                        team_members: sanitizedData.teamMembers !== undefined ? sanitizedData.teamMembers : prev.team_members,
                        pets: sanitizedData.pets !== undefined ? sanitizedData.pets : prev.pets,
                        endereco_obra: sanitizedData.enderecoObra !== undefined ? sanitizedData.enderecoObra : prev.endereco_obra,
                    };
                });

                setIsEditMode(false);
                if (previousTab) {
                    setSearchParams(prev => {
                        const next = new URLSearchParams(prev);
                        next.set('tab', previousTab);
                        return next;
                    }, { replace: true });
                }
                loadProjectData();
            } else {
                await systemAlert('Não foi possível salvar o projeto: ' + (result.error || 'erro desconhecido')); // Item 274.9
            }
        } catch (err: any) {
            await systemAlert('Não foi possível salvar o projeto: ' + (err?.message || 'erro inesperado')); // Item 274.9
        }
    };

    // Item 304: aberto de dentro do Tramo (Calendário, Central, janela da tarefa, sino, cliente, Pipeline…), o voltar
    // do cabeçalho volta para lá, como estava; aberto pelo menu, por endereço ou depois de um F5, vai para Projetos.
    // Antes era o voltar do navegador (sem histórico, Projetos) — que depois de um F5 ou de um endereço digitado
    // levava para qualquer página anterior, até fora do Tramo.
    const handleBack = useHeaderBack('/projects');
    const openFromHere = useOpenFromHere();

    // Item 300 (R4-31): o briefing é aberto pelos Documentos — o Voltar volta para lá (antes caía em Processos).
    // Item 304: volta para onde estava (a aba e a visão do endereço), pela regra única do voltar
    const handleViewBriefing = (briefingId: string) => {
        openFromHere(`/briefings/${briefingId}`);
    };

    // Item 270 (Q-270.12): "Criar briefing" de dentro do projeto — mesmo caminho da página Briefings (/briefings/new →
    // BriefingForm → briefingService.createBriefing com office_id e project_id); ao fechar, volta para os Documentos
    const handleCreateBriefing = (templateId: string, templateName: string) => {
        if (!id) return;
        openFromHere(`/briefings/new?templateId=${templateId}&projectId=${id}&templateName=${encodeURIComponent(templateName)}`);
    };

    // Task template handler (existing)
    const handleApplyTemplate = async (templateId: string) => {
        if (!id) return;
        try {
            const result = await projectService.addTemplateToProject(id, templateId);
            if (result.success) {
                setIsTemplateModalOpen(false);
                await loadProjectData();
                window.location.reload();
            } else {
                await systemAlert('Erro ao aplicar template: ' + result.error);
            }
        } catch (error: any) {
            await systemAlert('Erro inesperado: ' + error.message);
        }
    };

    // Construction template handler (new — no reload needed, tracker is self-contained)
    const handleApplyConstructionTemplate = async (templateId: string) => {
        if (!id) return;
        const result = await projectConstructionTrackerService.instantiateTemplate(id, templateId);
        if (result.success && (result.data || []).length === 0) {
            // Item 300 (R4-6): roteiro sem etapas — antes a janela fechava como se tivesse dado certo e nada mudava
            await systemAlert('Este roteiro não tem etapas — nada foi aplicado. Acrescente etapas a ele em Processos e Templates › Roteiros de Obra, ou crie as etapas à mão na aba Obra.', { title: 'Roteiro sem etapas' });
            return;
        }
        if (result.success) {
            setIsConstructionTemplateModalOpen(false);
            setTrackerRefreshKey(k => k + 1); // Signal tracker to reload
        } else {
            await systemAlert('Erro ao aplicar roteiro: ' + result.error);
        }
    };

    if (unreadable) return <Navigate to="/dashboard" replace />;

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-screen bg-gray-50">
                <Loader2 className="w-10 h-10 text-primary-600 animate-spin mb-4" />
                <p className="text-gray-500">Carregando projeto...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex flex-col items-center justify-center h-screen bg-gray-50">
                <div className="bg-white p-8 rounded-xl shadow-sm text-center">
                    <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
                    <h2 className="text-xl font-bold text-gray-800 mb-2">Erro</h2>
                    <p className="text-gray-600 mb-6">{error}</p>
                    <button onClick={() => navigate('/')} className="px-4 py-2 border rounded hover:bg-gray-50">Voltar ao Início</button>
                </div>
            </div>
        );
    }

    if (!project) return null;

    // ── Routing Pivot: Pré-Venda vs Produção ──────────────────────────────────
    // BLINDAGEM PRIMÁRIA: 'Em Andamento' é a autoridade final.
    // Se o status for 'Em Andamento', o projeto VAI para a visão de produção,
    // independente de qualquer stage CRM. Apenas o botão 'Fechar Contrato' pode
    // colocar o projeto neste status.
    //
    // BLINDAGEM SECUNDÁRIA: Verifica se o status OU o stage atual está na lista
    // dinâmica do funil CRM, com match case-insensitive para suportar acentos.
    //
    // Item 265 (#54 / BUG-29): proposta FECHADA (closed_at) nunca volta para a tela de proposta —
    // nem com status "Ativo", "Concluído" ou outro futuro —, então o "Fechar Contrato" não reaparece.
    // A regra fica em utils/proposalAccess.ts (a mesma do quadro, do Gantt e do modal de tarefa — Item 269).
    const isPreSale = isOpenProposalProject(project, proposal, crmStages);

    if (isPreSale) {
        // Item 269 (#64, decisão do Pedro em 16/10/2026): proposta só para owner, admin e manager
        if (!canSeeProposals(user?.role)) return <Navigate to="/dashboard" replace />;
        // Item 276.3 / 276.4 (E6): sem o funil no plano a proposta não abre (nada é apagado; volta no upgrade)
        if (plan.isLoading) return <div className="flex items-center justify-center h-64"><Loader2 className="animate-spin text-primary-600" size={32} /></div>;
        if (!plan.has('crm_funnel')) {
            return canSeeUpgradeNotice(user?.role) ? <UpgradeNotice feature="crm_funnel" variant="page" /> : <Navigate to="/dashboard" replace />;
        }
        return (
            <ProposalDetailsView
                project={project}
                client={client}
                onBack={showBackButton ? handleBack : undefined}
                onUpdate={loadProjectData}
                onContractClosed={() => setSearchParams(prev => {
                    // Item 274.15: a URL podia trazer outra aba (ex.: Proposta Rápida da tela de Clientes manda ?tab=documentos)
                    const next = new URLSearchParams(prev);
                    next.set('tab', 'processos');
                    return next;
                }, { replace: true })}
            />
        );
    }

    return (
        <>
            {systemDialog}
            <ProjectDetailsView
                project={project}
                client={client}
                isEditMode={isEditMode}
                onBack={showBackButton ? handleBack : undefined}
                onEdit={() => {
                    const currentTab = searchParams.get('tab') || 'processos';
                    setPreviousTab(currentTab);
                    setIsEditMode(true);
                    setSearchParams(prev => {
                        const next = new URLSearchParams(prev);
                        next.set('tab', 'documentos');
                        return next;
                    }, { replace: true });
                }}
                onCancelEdit={() => {
                    setIsEditMode(false);
                    if (previousTab) {
                        setSearchParams(prev => {
                            const next = new URLSearchParams(prev);
                            next.set('tab', previousTab);
                            return next;
                        }, { replace: true });
                    }
                }}
                onSave={handleSaveProject}
                onViewBriefing={handleViewBriefing}
                onCreateBriefing={handleCreateBriefing}
                showFinancials={showFinancials}
                onApplyTemplate={canAddTemplate ? () => setIsTemplateModalOpen(true) : undefined}
                onApplyConstructionTemplate={() => setIsConstructionTemplateModalOpen(true)}
                trackerRefreshKey={trackerRefreshKey}
                projectStatus={project.status}
                onLifecycleChanged={loadProjectData} // Item 266 (R4): recolher/reabrir → recarrega status e progresso
                searchParams={searchParams}
                setSearchParams={setSearchParams}
                onMarginUpdated={(newValue: number | null) =>
                    setProject((prev: any) => prev ? { ...prev, expected_margin: newValue } : prev)
                }
            />

            <SelectTemplateModal
                isOpen={isTemplateModalOpen}
                onClose={() => setIsTemplateModalOpen(false)}
                onConfirm={handleApplyTemplate}
            />

            <SelectConstructionTemplateModal
                isOpen={isConstructionTemplateModalOpen}
                onClose={() => setIsConstructionTemplateModalOpen(false)}
                onConfirm={handleApplyConstructionTemplate}
            />
        </>
    );
};

export default ProjectDetailsPage;