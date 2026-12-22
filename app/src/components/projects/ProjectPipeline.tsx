import { useState, useEffect, useCallback, useMemo, useRef, useImperativeHandle, forwardRef } from 'react';
import { sessionService } from '../../services/sessionService.ts';
import { projectService } from '../../services/projectService.ts';
import { projectTemplateService } from '../../services/projectTemplateService.ts';
import { useSystemDialog } from '../../hooks/useSystemDialog.tsx';
import { useOpenFromHere } from '../../hooks/useBackNavigation.ts';
import { MapPin, AlertCircle, ArrowRight, Loader2, CheckCircle2, GripVertical, ChevronDown, HardHat, XCircle } from 'lucide-react';
import { format } from 'date-fns';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { templateOrderService } from '../../services/templateOrderService.ts';
import { useUserRole } from '../../hooks/useUserRole.ts';
import { sortProjectsBy, ProjectSortOption } from '../../utils/projectSort.ts';
import { pluralize } from '../../utils/plural.ts';
import { AcompanhamentoPlacement, readAcompanhamentoPlacement, saveAcompanhamentoPlacement } from '../../utils/acompanhamentoPlacement.ts';
// Item 272.3: propostas no topo do Pipeline, por etapa do funil, pela regra única de proposta aberta (Item 269)
import { useCrmFunnel } from '../../contexts/CrmFunnelContext';
import { usePlan } from '../../contexts/PlanContext.tsx';
import { proposalService } from '../../services/proposalService.ts';
import { isOpenProposalProject } from '../../utils/proposalAccess.ts';

interface Column { id: string; title: string; order_index: number; }
interface Template { id: string; name: string; columns: Column[]; }

// Estrutura complexa da tarefa vinda do Join
interface TaskWithColumn {
    status: string;
    completed: boolean;
    project_columns: { title: string } | null;
}

interface Project {
    id: string;
    nomeProject: string;
    clienteName: string;
    templateId: string | null;
    status: string;
    /** Item 272.3: etapa do funil (ProposalStepper) e marca de perdida */
    stage: string | null;
    lost: boolean;
    createdAt: string | null;
    tasks: TaskWithColumn[];
}
interface TemplateGroup { template: Template; projects: Project[]; }

// Item 272.3: em que etapa do funil a proposta está — pela etapa gravada (`stage`), depois pelo status (que também pode
// ser uma etapa, Item 269); vazia ou desconhecida cai na primeira etapa, a mesma reserva do ProposalStepper
const normStage = (s?: string | null) => (s || '').toLowerCase().trim();
const stageIndexOf = (p: { stage: string | null; status: string }, stages: string[]): number => {
    const byStage = stages.findIndex(s => normStage(s) === normStage(p.stage));
    if (byStage >= 0) return byStage;
    const byStatus = stages.findIndex(s => normStage(s) === normStage(p.status));
    return byStatus >= 0 ? byStatus : 0;
};
const formatCreated = (iso: string | null) => {
    if (!iso) return '';
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : format(d, 'dd/MM/yyyy');
};

export interface PipelineImperativeHandle {
    enterOrganize: () => void;
    saveOrder: () => void;
    setSort: (option: ProjectSortOption) => void;
    /** Item 266 (R6, D7): projetos em acompanhamento "no fim" ou "junto do template" */
    setPlacement: (value: AcompanhamentoPlacement) => void;
}

interface Props {
    onOrganizeModeChange?: (v: boolean) => void;
    onOrganizeAvailableChange?: (v: boolean) => void;
    onSortChange?: (sortBy: ProjectSortOption) => void;
    onPlacementChange?: (value: AcompanhamentoPlacement) => void;
}

const ProjectPipeline = forwardRef<PipelineImperativeHandle, Props>(
  ({ onOrganizeModeChange, onOrganizeAvailableChange, onSortChange, onPlacementChange }, ref) => {
    const openFromHere = useOpenFromHere(); // Item 304: a proposta aberta daqui volta para o Pipeline
    const userRole = useUserRole();
    const { stages: crmStages, ready: funnelReady, loadFailed: funnelLoadFailed, loading: funnelLoading, reload: reloadFunnel } = useCrmFunnel(); // Item 272.3
    // Item 291.3: o grupo "Propostas" confere o plano, como a lista de Projetos (funil e propostas = crm_funnel, Premium).
    // Fora do plano a proposta aberta não aparece aqui (nem nos grupos de modelo) — o dado fica e volta no upgrade.
    const { has: planHas } = usePlan();
    const funnelEnabled = planHas('crm_funnel');
    const [templatesData, setTemplatesData] = useState<TemplateGroup[]>([]);
    // Item 274.14 (A13): aviso pela janela do sistema
    const { alert: systemAlert, dialog: systemDialog } = useSystemDialog();
    const [emObraProjects, setEmObraProjects] = useState<Project[]>([]);
    // Item 272.3: todos os projetos não arquivados e a linha da proposta de cada um — a classificação (proposta aberta,
    // perdida, produção) é derivada daqui com as etapas do funil, por isso fica em memo e não no carregamento
    const [allProjectsState, setAllProjectsState] = useState<Project[]>([]);
    const [proposalByProject, setProposalByProject] = useState<Map<string, { closed_at: string | null }>>(new Map());
    const [proposalsOpen, setProposalsOpen] = useState(true);
    const [showLostProposals, setShowLostProposals] = useState(false);
    const [expandedGroups, setExpandedGroups] = useState<string[]>([]);
    const [sortBy, setSortBy] = useState<ProjectSortOption>('date');
    const [placement, setPlacement] = useState<AcompanhamentoPlacement>('fim'); // Item 266 (R6, D7)
    const [isOrganizeMode, setIsOrganizeMode] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const currentOfficeIdRef = useRef<string | null>(null);
    const currentUserIdRef = useRef<string | null>(null);
    const previousExpandedRef = useRef<string[]>([]);

    // Item 197 — persistência de ordenação/grupos recolhidos, chave por
    // escritório + usuário, leitura/escrita sempre em try/catch.
    const getSortStorageKey = () => currentOfficeIdRef.current && currentUserIdRef.current
        ? `tramo:pipeline:sortBy:${currentOfficeIdRef.current}_${currentUserIdRef.current}` : null;
    const getCollapsedStorageKey = () => currentOfficeIdRef.current && currentUserIdRef.current
        ? `tramo:pipeline:collapsedGroups:${currentOfficeIdRef.current}_${currentUserIdRef.current}` : null;

    const canOrganize = ['owner', 'admin', 'manager'].includes(userRole || '');

    useEffect(() => { loadMatrixData(); }, []);

    const loadMatrixData = async () => {
        setLoading(true);
        setError(null);
        try {
            const userId = await sessionService.getUserId();
            if (!userId) throw new Error('Usuário não autenticado');

            const officeId = await sessionService.getOfficeId(userId);
            currentOfficeIdRef.current = officeId;
            currentUserIdRef.current = userId;
            let resolvedSort: ProjectSortOption = 'date';
            try {
                const sortKey = getSortStorageKey();
                const savedSort = sortKey ? localStorage.getItem(sortKey) : null;
                if (savedSort && ['date', 'status', 'name'].includes(savedSort)) resolvedSort = savedSort as ProjectSortOption;
            } catch (e) { console.error('Erro ao ler ordenação salva:', e); }
            setSortBy(resolvedSort);
            onSortChange?.(resolvedSort);
            // Item 266 (R6, D7): a mesma preferência da tela Projetos
            const resolvedPlacement = readAcompanhamentoPlacement(officeId, userId);
            setPlacement(resolvedPlacement);
            onPlacementChange?.(resolvedPlacement);

            // 1. Modelos ativos que o escritório não escondeu ("Modelos ocultos"): do sistema OU do escritório
            const tplRes = await projectService.getProjectTemplates();
            if (!tplRes.success) throw new Error(tplRes.error || 'Erro ao carregar os modelos');
            const templates: Array<{ id: string; name: string }> = tplRes.data || [];

            // 2. Projetos + Tarefas + nome do cliente (do escritório, não arquivados) — Item 272.3: antes da checagem de modelos, para as
            // propostas aparecerem mesmo num escritório sem modelo ativo
            const pipeRes = await projectService.getPipelineProjects();
            if (!pipeRes.success || !pipeRes.data) throw new Error(pipeRes.error || 'Erro ao carregar os projetos');
            const projectsRaw = pipeRes.data;

            // 4. Formatação Inicial
            const allProjects: Project[] = (projectsRaw || []).map(p => ({
                id: p.id,
                nomeProject: p.title || 'Sem título',
                clienteName: p.client_id ? (p.client_name || 'Cliente') : 'Interno',
                templateId: p.template_id,
                status: p.status || '',
                stage: p.stage ?? null,
                lost: p.lost === true,
                createdAt: p.created_at || null,
                tasks: (p.project_tasks as any[]) || []
            }));

            // Item 272.3: a linha da proposta decide aberta × fechada (com mais de uma, a fechada prevalece, como em Meus Projetos)
            const proposalRows = await proposalService.listByProjectIds(allProjects.map(p => p.id));
            const byProject = new Map<string, { closed_at: string | null }>();
            for (const r of proposalRows) {
                const cur = byProject.get(r.project_id);
                if (!cur || r.closed_at) byProject.set(r.project_id, r);
            }
            setProposalByProject(byProject);
            setAllProjectsState(allProjects);

            const emObraProjectsList = allProjects.filter(p => p.status === 'Em Obra' && !p.lost);
            setEmObraProjects(emObraProjectsList);

            if (!templates?.length) { setTemplatesData([]); setLoading(false); return; }

            // 5. Montagem da Matriz
            const matrix: TemplateGroup[] = [];

            for (const t of templates) {
                // Busca colunas do TEMPLATE
                const tCols = await projectTemplateService.getTemplateColumns(t.id);

                if (!tCols || tCols.length === 0) continue;

                // Filtra projetos que pertencem a este template — inclusive os em acompanhamento: quem decide se
                // eles aparecem aqui ou no grupo "Acompanhamento" é a preferência (sortedTemplatesData, Item 266 R6)
                const templateProjects = allProjects.filter(p => {
                    if (p.templateId) return p.templateId === t.id;

                    // Fallback: Se alguma tarefa do projeto está numa coluna com nome igual
                    const hasMatchingTask = p.tasks.some(task =>
                        tCols.some(tc => tc.title.trim().toLowerCase() === task.project_columns?.title?.trim().toLowerCase())
                    );
                    return hasMatchingTask;
                });

                matrix.push({ template: { id: t.id, name: t.name, columns: tCols }, projects: templateProjects });
            }

            // Aplica ordem salva do banco, se existir
            // Item 284 (acerto 3b): leitura da ordem que falhou → sem "Organizar" (salvar regravaria a ordem de todos os
            // grupos a partir da ordem padrão)
            let templateOrderLoaded = true;
            if (officeId && matrix.length > 1) {
                const savedOrderRes = await templateOrderService.getTemplateOrder(officeId);
                templateOrderLoaded = savedOrderRes !== null;
                const savedOrder = savedOrderRes ?? {};
                if (Object.keys(savedOrder).length > 0) {
                    matrix.sort((a, b) =>
                        (savedOrder[a.template.id] ?? 999) - (savedOrder[b.template.id] ?? 999)
                    );
                }
            }

            // Item 197 — restaura o que o usuário já tinha ajustado, sem mudar o
            // padrão de hoje pra quem nunca ajustou nada: grupos de template nascem
            // abertos (só saem daqui se já tiverem sido recolhidos antes); "Em Obra"
            // nasce recolhida (só entra aqui se já tiver sido expandida antes) —
            // mesma assimetria de comportamento que já existia, agora persistida
            // nos dois sentidos via um único set "difere do padrão".
            let toggledFromDefault = new Set<string>();
            try {
                const key = getCollapsedStorageKey();
                const saved = key ? localStorage.getItem(key) : null;
                if (saved) toggledFromDefault = new Set(JSON.parse(saved));
            } catch (e) { console.error('Erro ao ler estado recolhido salvo:', e); }
            const defaultExpandedIds = matrix.map(g => g.template.id);
            setExpandedGroups([
                ...defaultExpandedIds.filter(id => !toggledFromDefault.has(id)),
                ...(toggledFromDefault.has('__em_obra__') ? ['__em_obra__'] : []),
            ]);
            setTemplatesData(matrix);
            onOrganizeAvailableChange?.(canOrganize && matrix.length > 1 && templateOrderLoaded);
        } catch (err: any) {
            console.error('Pipeline Error:', err);
            setError('Erro ao carregar Pipeline.');
        } finally {
            setLoading(false);
        }
    };

    // LÓGICA DE PROGRESSO CORRIGIDA
    const calculateActiveColumnId = (project: Project, templateColumns: Column[]) => {
        for (let i = 0; i < templateColumns.length; i++) {
            const templateCol = templateColumns[i];
            const tasksInThisStage = project.tasks.filter(t =>
                t.project_columns?.title?.trim().toLowerCase() === templateCol.title.trim().toLowerCase()
            );

            if (tasksInThisStage.length > 0) {
                const allDone = tasksInThisStage.every(t => t.completed || t.status === 'done');
                if (!allDone) {
                    return templateCol.id;
                }
            } else {
                const futureTemplateCols = templateColumns.slice(i + 1);
                const hasFutureTasks = project.tasks.some(t =>
                    futureTemplateCols.some(fc => fc.title.trim().toLowerCase() === t.project_columns?.title?.trim().toLowerCase())
                );

                if (!hasFutureTasks) {
                    return templateCol.id;
                }
            }
        }
        return templateColumns[templateColumns.length - 1]?.id;
    };

    // Item 272.3: propostas abertas (regra única do Item 269), perdidas e o que sobra para os grupos de modelo
    const openProposalIds = useMemo(() => {
        const ids = new Set<string>();
        for (const p of allProjectsState) {
            if (!p.lost && isOpenProposalProject(p, proposalByProject.get(p.id) ?? null, crmStages)) ids.add(p.id);
        }
        return ids;
    }, [allProjectsState, proposalByProject, crmStages]);

    const byCreatedDesc = (a: Project, b: Project) => (b.createdAt || '').localeCompare(a.createdAt || '');
    // Item 272.9: as propostas abertas em linhas, como os projetos nos grupos de modelo — a mesma ordenação
    // (sortProjectsBy); "Etapa" = posição no funil
    const openProposals = useMemo(() => sortProjectsBy(
        allProjectsState.filter(p => openProposalIds.has(p.id)),
        sortBy,
        (p) => ({ name: p.nomeProject, createdAt: p.createdAt, status: stageIndexOf(p, crmStages) }),
    ), [allProjectsState, openProposalIds, crmStages, sortBy]);
    const openProposalsCount = openProposalIds.size;
    // Item 272.9: com propostas ativas o grupo nasce aberto; só com perdidas (no fim da página) nasce recolhido
    const hasOpenProposals = openProposalsCount > 0;
    useEffect(() => { setProposalsOpen(hasOpenProposals); }, [hasOpenProposals]);

    const lostProposals = useMemo(
        () => allProjectsState.filter(p => p.lost).sort(sortBy === 'name' ? (a, b) => a.nomeProject.localeCompare(b.nomeProject) : byCreatedDesc),
        [allProjectsState, sortBy],
    );

    // Item 272.3: nos grupos de modelo ficam só os projetos de produção — proposta aberta vai para o bloco "Propostas"
    // e a perdida fica fora (mesma regra de Meus Projetos)
    const isProductionProject = useCallback((p: Project) => !p.lost && !openProposalIds.has(p.id), [openProposalIds]);

    const toggleGroup = useCallback((templateId: string) => {
        setExpandedGroups(prev => {
            const wasExpanded = prev.includes(templateId);
            const next = wasExpanded ? prev.filter(id => id !== templateId) : [...prev, templateId];
            try {
                const key = getCollapsedStorageKey();
                if (key) {
                    const saved = localStorage.getItem(key);
                    const toggled = new Set<string>(saved ? JSON.parse(saved) : []);
                    const nowExpanded = !wasExpanded;
                    const isDefaultExpanded = templateId !== '__em_obra__';
                    if (nowExpanded === isDefaultExpanded) toggled.delete(templateId); else toggled.add(templateId);
                    localStorage.setItem(key, JSON.stringify([...toggled]));
                }
            } catch (e) { console.error('Erro ao salvar estado recolhido:', e); }
            return next;
        });
    }, []);

    const handleSortChange = useCallback((next: ProjectSortOption) => {
        setSortBy(next);
        onSortChange?.(next);
        try {
            const key = getSortStorageKey();
            if (key) localStorage.setItem(key, next);
        } catch (e) { console.error('Erro ao salvar ordenação:', e); }
    }, [onSortChange]);

    const handleOrganizeDragEnd = useCallback((result: DropResult) => {
        if (!result.destination) return;
        const src = result.source.index;
        const dst = result.destination.index;
        if (src === dst) return;
        setTemplatesData(prev => {
            const reordered = [...prev];
            const [moved] = reordered.splice(src, 1);
            reordered.splice(dst, 0, moved);
            return reordered;
        });
    }, []);

    const handleEnterOrganize = useCallback(() => {
        previousExpandedRef.current = [...expandedGroups];
        setExpandedGroups([]);
        setIsOrganizeMode(true);
        onOrganizeModeChange?.(true);
    }, [expandedGroups, onOrganizeModeChange]);

    const handleSaveOrder = useCallback(async () => {
        const officeId = currentOfficeIdRef.current;
        if (officeId && templatesData.length > 0) {
            const orders = templatesData.map((group, index) => ({
                templateId: group.template.id,
                displayOrder: index,
            }));
            // Item 274.14 (A13): recusa → aviso e continua no modo de organizar
            const saved = await templateOrderService.saveTemplateOrder(officeId, orders);
            if (!saved.success) {
                await systemAlert(saved.error || 'Não foi possível salvar a ordem dos grupos.');
                return;
            }
        }
        setExpandedGroups(previousExpandedRef.current);
        setIsOrganizeMode(false);
        onOrganizeModeChange?.(false);
    }, [templatesData, onOrganizeModeChange, systemAlert]);

    // Item 266 (R6, D7): muda na hora (sem nova busca) e guarda a escolha
    const handlePlacementChange = useCallback((next: AcompanhamentoPlacement) => {
        setPlacement(next);
        onPlacementChange?.(next);
        saveAcompanhamentoPlacement(currentOfficeIdRef.current, currentUserIdRef.current, next);
    }, [onPlacementChange]);

    useImperativeHandle(ref, () => ({
        enterOrganize: handleEnterOrganize,
        saveOrder: handleSaveOrder,
        setSort: handleSortChange,
        setPlacement: handlePlacementChange,
    }), [handleEnterOrganize, handleSaveOrder, handleSortChange, handlePlacementChange]);

    // Item 197 — ordenação aplicada aqui, não em loadMatrixData: trocar o critério
    // não deve disparar um novo fetch. "Etapa" reaproveita calculateActiveColumnId
    // (mesmo cálculo já usado pra destacar a célula da matriz) — sem buscar campo
    // novo de tarefa, decisão do Pedro. emObraProjects fica fora (Etapa não tem
    // significado ali, sem coluna de template associada).
    const sortedTemplatesData = useMemo(() => {
        return templatesData.map(group => ({
            ...group,
            // Item 266 (R6, D7): "no fim" tira os em acompanhamento do grupo do template
            // Item 272.3: proposta aberta e perdida ficam fora do grupo do modelo
            projects: sortProjectsBy((placement === 'fim' ? group.projects.filter(p => p.status !== 'Em Obra') : group.projects).filter(isProductionProject), sortBy, (p) => {
                const activeColId = calculateActiveColumnId(p, group.template.columns);
                const stagePosition = group.template.columns.findIndex(c => c.id === activeColId);
                return { name: p.nomeProject, createdAt: p.createdAt, status: stagePosition };
            }),
        }));
    }, [templatesData, sortBy, placement, isProductionProject]);

    // Item 266 (R6, D7): o grupo "Acompanhamento" — "no fim", todos; "junto do template", só os que não caíram em
    // nenhum template (grupo de reserva, para não sumirem)
    const emObraDisplay = useMemo(() => {
        if (placement === 'fim') return emObraProjects;
        const inTemplate = new Set(templatesData.flatMap(g => g.projects.map(p => p.id)));
        return emObraProjects.filter(p => !inTemplate.has(p.id));
    }, [emObraProjects, templatesData, placement]);

    if (loading) return <div className="p-20 text-center"><Loader2 className="animate-spin w-8 h-8 mx-auto text-primary-600" /><p className="text-gray-500 mt-2">Calculando progresso...</p></div>;
    if (error) return <div className="p-10 text-red-600 text-center"><AlertCircle className="mx-auto" /> {error}</div>;

    // Item 272.9: o grupo "Propostas" no MESMO desenho dos grupos de modelo — as etapas do funil são as colunas, uma linha
    // por proposta, marcador vermelho na etapa atual e checks verdes nas anteriores; cabeçalho com contador e seta de
    // recolher; filtro Ativas/Perdidas; clicar no nome abre a proposta. Regra única do Item 269 (openProposalIds).
    const renderProposalsGroup = () => {
        const rows = showLostProposals ? lostProposals : openProposals;
        return (
            <div key="__propostas__" className={`bg-white rounded-xl shadow-sm border overflow-hidden ${showLostProposals ? 'border-red-200' : 'border-gray-200'}`}>
                <div
                    className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex justify-between items-center cursor-pointer select-none hover:bg-gray-100 transition-colors"
                    onClick={() => setProposalsOpen(o => !o)}
                >
                    <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                        <span className="w-2 h-6 bg-primary-500 rounded-full"></span>Propostas
                    </h2>
                    <div className="flex items-center gap-3">
                        <span className={`text-xs font-bold bg-white px-3 py-1 rounded-full border shadow-sm ${showLostProposals ? 'text-red-600 border-red-200' : 'text-gray-500 border-gray-200'}`}>
                            {showLostProposals ? pluralize(lostProposals.length, 'RECUSADA', 'RECUSADAS') : pluralize(openProposalsCount, 'PROPOSTA', 'PROPOSTAS')}
                        </span>
                        <ChevronDown
                            size={18}
                            className={`text-gray-400 transition-transform duration-200 ${proposalsOpen ? 'rotate-180' : ''}`}
                        />
                    </div>
                </div>

                {proposalsOpen && (
                    <>
                        {/* filtro Ativas / Recusadas — mesmo padrão de Meus Projetos. R5 (ajustes do Ralph, 09/11/2026): "Recusada" só na tela; o banco grava projects.lost */}
                        <div className="flex items-center gap-1 px-5 py-2.5 border-b border-gray-100 bg-gray-50/60">
                            <button type="button" onClick={() => setShowLostProposals(false)} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${!showLostProposals ? 'bg-white text-gray-900 shadow-sm border border-gray-200' : 'text-gray-500 hover:text-gray-700'}`}>Ativas</button>
                            <button type="button" onClick={() => setShowLostProposals(true)} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${showLostProposals ? 'bg-red-50 text-red-600 shadow-sm border border-red-200' : 'text-gray-500 hover:text-gray-700'}`}><XCircle size={11} className="shrink-0" /> Recusadas</button>
                            {showLostProposals && (
                                <button type="button" onClick={() => setShowLostProposals(false)} className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-all">
                                    ← Voltar para Ativas
                                </button>
                            )}
                        </div>
                        {/* Item 284.3: a coluna do nome (sticky) fica em z-20 — as marcas das etapas são z-10 e, rolando de lado, passavam por cima do nome.
                            Item 284 (correção 3): o fundo dela é sólido em todos os estados (pipeline-name-cell, index.css) */}
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm text-left border-collapse">
                                <thead>
                                    <tr className="bg-gray-50/50 border-b border-gray-100 text-xs text-gray-500 uppercase">
                                        <th className="px-6 py-3 font-bold w-[250px] sticky left-0 bg-gray-50 border-r border-gray-200 z-20 shadow-sm">Proposta</th>
                                        {crmStages.map((label, idx) => (
                                            <th key={`${idx}-${label}`} className="px-2 py-3 text-center min-w-[120px] border-r border-gray-100 last:border-0 font-semibold text-gray-600">
                                                {label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-50">
                                    {/* Item 284 (acerto 3): sem as etapas do escritório, nem as padrão no lugar delas nem "o funil não tem etapas" */}
                                    {!funnelReady && funnelLoadFailed && !funnelLoading ? (
                                        <tr><td className="px-6 py-12 text-center text-sm text-red-700 bg-white">
                                            Não foi possível carregar as etapas do funil.{' '}
                                            <button type="button" onClick={reloadFunnel} className="font-semibold underline hover:text-red-800">Tentar de novo</button>
                                        </td></tr>
                                    ) : !funnelReady ? (
                                        <tr><td className="px-6 py-12 text-center text-gray-400 italic bg-white">Carregando as etapas do funil…</td></tr>
                                    ) : crmStages.length === 0 ? (
                                        <tr><td className="px-6 py-12 text-center text-gray-400 italic bg-white">O funil do escritório não tem etapas. Configure em Processos e Templates → Funil de Vendas.</td></tr>
                                    ) : rows.length === 0 ? (
                                        <tr><td colSpan={crmStages.length + 1} className="px-6 py-12 text-center text-gray-400 italic bg-white">{showLostProposals ? 'Nenhuma proposta recusada.' : 'Nenhuma proposta aberta.'}</td></tr>
                                    ) : (
                                        rows.map(p => {
                                            const activeIndex = stageIndexOf(p, crmStages);
                                            return (
                                                <tr key={p.id} className={`hover:bg-primary-50/40 transition-colors group h-16 bg-white ${p.lost ? 'opacity-75' : ''}`}>
                                                    <td
                                                        className="px-6 py-3 font-medium text-gray-800 sticky left-0 pipeline-name-cell border-r border-gray-200 z-20 cursor-pointer shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)]"
                                                        onClick={() => openFromHere(`/projects/${p.id}`)}
                                                    >
                                                        <div className="flex flex-col justify-center">
                                                            <span className="text-gray-900 font-bold text-sm flex items-center gap-2 group-hover:text-primary-700 transition-colors">
                                                                {p.nomeProject}
                                                                <ArrowRight size={14} className="opacity-0 group-hover:opacity-100 text-primary-500 -ml-1 transition-all group-hover:ml-0" />
                                                            </span>
                                                            {p.lost && (
                                                                <span className="self-start mt-1 text-[10px] font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-full border border-red-200">Recusada</span>
                                                            )}
                                                            {p.clienteName !== p.nomeProject && <span className="text-[11px] text-gray-400 font-normal truncate max-w-[200px] mt-0.5">{p.clienteName}</span>}
                                                            {p.createdAt && <span className="text-[10px] text-gray-400 font-normal mt-0.5">Criada em {formatCreated(p.createdAt)}</span>}
                                                        </div>
                                                    </td>
                                                    {crmStages.map((label, index) => {
                                                        const isCurrent = index === activeIndex;
                                                        const isPast = index < activeIndex;
                                                        return (
                                                            <td key={`${index}-${label}`} className={`px-2 py-0 text-center border-r border-gray-100 last:border-0 relative ${isCurrent ? 'bg-primary-50/30' : ''}`}>
                                                                {isPast && (
                                                                    <div className="absolute inset-0 top-1/2 -translate-y-1/2 h-0.5 bg-green-200 w-full z-0"></div>
                                                                )}
                                                                {isPast && (
                                                                    <div className="flex justify-center items-center relative z-10">
                                                                        <div className="w-5 h-5 bg-green-100 rounded-full flex items-center justify-center border border-green-300 shadow-sm">
                                                                            <CheckCircle2 size={12} className="text-green-600" />
                                                                        </div>
                                                                    </div>
                                                                )}
                                                                {isCurrent && (
                                                                    <div className="flex justify-center items-center animate-in zoom-in duration-300 relative z-10">
                                                                        <div className="relative cursor-help group/pin" title={`Etapa Atual: ${label}`}>
                                                                            <MapPin className="text-red-500 fill-red-500 drop-shadow-lg hover:scale-110 transition-transform filter" size={28} />
                                                                            <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1 w-3 h-1.5 bg-black/20 rounded-full blur-[2px]"></div>
                                                                        </div>
                                                                    </div>
                                                                )}
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </div>
        );
    };

    return (
        <div className="pb-20">
            {systemDialog}
            {templatesData.length === 0 && (
                <div className="text-center py-20 bg-gray-50 rounded-xl border border-dashed border-gray-300">
                    <p className="text-gray-400">Nenhum template ativo encontrado.</p>
                </div>
            )}

            <div className="flex flex-col gap-8">

            {isOrganizeMode ? (
                <DragDropContext onDragEnd={handleOrganizeDragEnd}>
                    <Droppable droppableId="pipeline-groups">
                        {(provided) => (
                            <div
                                ref={provided.innerRef}
                                {...provided.droppableProps}
                                className="flex flex-col gap-3"
                            >
                                {templatesData.map((group, index) => (
                                    <Draggable key={group.template.id} draggableId={group.template.id} index={index}>
                                        {(provided, snapshot) => (
                                            <div
                                                ref={provided.innerRef}
                                                {...provided.draggableProps}
                                                className={`bg-white rounded-xl border transition-shadow ${snapshot.isDragging ? 'shadow-lg border-primary-300' : 'shadow-sm border-gray-200'}`}
                                            >
                                                <div className="px-6 py-4 flex items-center gap-3">
                                                    <div
                                                        {...provided.dragHandleProps}
                                                        className="cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-500 transition-colors flex-shrink-0"
                                                    >
                                                        <GripVertical size={18} />
                                                    </div>
                                                    <span className="w-2 h-6 bg-primary-500 rounded-full flex-shrink-0"></span>
                                                    <h2 className="text-base font-bold text-gray-800 flex-1">{group.template.name}</h2>
                                                    <span className="text-xs font-bold text-gray-400 bg-gray-50 px-3 py-1 rounded-full border border-gray-100">
                                                        {/* Item 266 (R6): a contagem segue a preferência "no fim | junto do template" */}
                                                        {pluralize((placement === 'fim' ? group.projects.filter(p => p.status !== 'Em Obra') : group.projects).filter(isProductionProject).length, 'PROJETO', 'PROJETOS')}
                                                    </span>
                                                </div>
                                            </div>
                                        )}
                                    </Draggable>
                                ))}
                                {provided.placeholder}
                            </div>
                        )}
                    </Droppable>
                </DragDropContext>
            ) : (
                <div className="flex flex-col gap-8">
                    {/* Item 272.9: com propostas ativas o grupo "Propostas" fica no topo, no mesmo desenho dos grupos de modelo */}
                    {funnelEnabled && openProposalsCount > 0 && renderProposalsGroup()}

                    {sortedTemplatesData.map((group) => {
                        const isExpanded = expandedGroups.includes(group.template.id);
                        return (
                            <div key={group.template.id} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                                <div
                                    className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex justify-between items-center cursor-pointer select-none hover:bg-gray-100 transition-colors"
                                    onClick={() => toggleGroup(group.template.id)}
                                >
                                    <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                                        <span className="w-2 h-6 bg-primary-500 rounded-full"></span>{group.template.name}
                                    </h2>
                                    <div className="flex items-center gap-3">
                                        <span className="text-xs font-bold text-gray-500 bg-white px-3 py-1 rounded-full border border-gray-200 shadow-sm">{pluralize(group.projects.length, 'PROJETO', 'PROJETOS')}</span>
                                        <ChevronDown
                                            size={18}
                                            className={`text-gray-400 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                                        />
                                    </div>
                                </div>

                                {isExpanded && (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-sm text-left border-collapse">
                                            <thead>
                                                <tr className="bg-gray-50/50 border-b border-gray-100 text-xs text-gray-500 uppercase">
                                                    <th className="px-6 py-3 font-bold w-[250px] sticky left-0 bg-gray-50 border-r border-gray-200 z-20 shadow-sm">Projeto</th>
                                                    {group.template.columns.map(col => (
                                                        <th key={col.id} className="px-2 py-3 text-center min-w-[120px] border-r border-gray-100 last:border-0 font-semibold text-gray-600">
                                                            {col.title}
                                                        </th>
                                                    ))}
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-50">
                                                {group.projects.length === 0 ? (
                                                    <tr><td colSpan={group.template.columns.length + 1} className="px-6 py-12 text-center text-gray-400 italic bg-white">Nenhum projeto neste fluxo.</td></tr>
                                                ) : (
                                                    group.projects.map(project => {
                                                        const activeTemplateColId = calculateActiveColumnId(project, group.template.columns);
                                                        const activeIndex = group.template.columns.findIndex(c => c.id === activeTemplateColId);

                                                        return (
                                                            <tr key={project.id} className="hover:bg-primary-50/40 transition-colors group h-16 bg-white">
                                                                <td
                                                                    className="px-6 py-3 font-medium text-gray-800 sticky left-0 pipeline-name-cell border-r border-gray-200 z-20 cursor-pointer shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)]"
                                                                    onClick={() => openFromHere(`/projects/${project.id}`)}
                                                                >
                                                                    <div className="flex flex-col justify-center">
                                                                        <span className="text-gray-900 font-bold text-sm flex items-center gap-2 group-hover:text-primary-700 transition-colors">
                                                                            {project.nomeProject}
                                                                            <ArrowRight size={14} className="opacity-0 group-hover:opacity-100 text-primary-500 -ml-1 transition-all group-hover:ml-0" />
                                                                        </span>
                                                                        {/* Item 266 (R6): em acompanhamento, dentro do grupo do template */}
                                                                        {project.status === 'Em Obra' && (
                                                                            <span className="self-start mt-1 text-[10px] font-bold text-primary-600 bg-primary-50 px-2 py-0.5 rounded-full border border-primary-200">Acompanhamento</span>
                                                                        )}
                                                                        {project.clienteName !== project.nomeProject && <span className="text-[11px] text-gray-400 font-normal truncate max-w-[200px] mt-0.5">{project.clienteName}</span>}
                                                                    </div>
                                                                </td>
                                                                {group.template.columns.map((col, index) => {
                                                                    const isCurrent = col.id === activeTemplateColId;
                                                                    const isPast = index < activeIndex;

                                                                    return (
                                                                        <td key={col.id} className={`px-2 py-0 text-center border-r border-gray-100 last:border-0 relative ${isCurrent ? 'bg-primary-50/30' : ''}`}>
                                                                            {isPast && (
                                                                                <div className="absolute inset-0 top-1/2 -translate-y-1/2 h-0.5 bg-green-200 w-full z-0"></div>
                                                                            )}
                                                                            {isPast && (
                                                                                <div className="flex justify-center items-center relative z-10">
                                                                                    <div className="w-5 h-5 bg-green-100 rounded-full flex items-center justify-center border border-green-300 shadow-sm">
                                                                                        <CheckCircle2 size={12} className="text-green-600" />
                                                                                    </div>
                                                                                </div>
                                                                            )}
                                                                            {isCurrent && (
                                                                                <div className="flex justify-center items-center animate-in zoom-in duration-300 relative z-10">
                                                                                    <div className="relative cursor-help group/pin" title={`Etapa Atual: ${col.title}`}>
                                                                                        <MapPin className="text-red-500 fill-red-500 drop-shadow-lg hover:scale-110 transition-transform filter" size={28} />
                                                                                        <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1 w-3 h-1.5 bg-black/20 rounded-full blur-[2px]"></div>
                                                                                    </div>
                                                                                </div>
                                                                            )}
                                                                        </td>
                                                                    );
                                                                })}
                                                            </tr>
                                                        );
                                                    })
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        );
                    })}

                    {emObraDisplay.length > 0 && (
                        <div className="bg-white rounded-xl shadow-sm border border-primary-200 overflow-hidden">
                            <div
                                className="bg-primary-50/30 px-6 py-4 border-b border-primary-100 flex justify-between items-center cursor-pointer select-none hover:bg-primary-50 transition-colors"
                                onClick={() => toggleGroup('__em_obra__')}
                            >
                                <h2 className="text-lg font-bold text-primary-700 flex items-center gap-2">
                                    <HardHat size={20} className="text-primary-600" />
                                    {/* Item 266 (R4): rótulo "Acompanhamento"; o status gravado continua 'Em Obra' */}
                                    {/* Item 266 (R6): "junto do template", fica só a reserva dos que não têm template */}
                                    {placement === 'fim' ? 'Acompanhamento' : 'Acompanhamento — sem template'}
                                </h2>
                                <div className="flex items-center gap-3">
                                    <span className="text-xs font-bold text-primary-600 bg-white px-3 py-1 rounded-full border border-primary-200 shadow-sm">{pluralize(emObraDisplay.length, 'PROJETO', 'PROJETOS')}</span>
                                    <ChevronDown
                                        size={18}
                                        className={`text-primary-400 transition-transform duration-200 ${expandedGroups.includes('__em_obra__') ? 'rotate-180' : ''}`}
                                    />
                                </div>
                            </div>
                            {expandedGroups.includes('__em_obra__') && (
                                <div className="divide-y divide-gray-50">
                                    {emObraDisplay.map(project => (
                                        <div
                                            key={project.id}
                                            className="px-6 py-4 flex items-center justify-between hover:bg-primary-50/20 transition-colors cursor-pointer group"
                                            onClick={() => openFromHere(`/projects/${project.id}`)}
                                        >
                                            <div className="flex flex-col">
                                                <span className="text-sm font-bold text-gray-900 group-hover:text-primary-700 transition-colors flex items-center gap-2">
                                                    {project.nomeProject}
                                                    <ArrowRight size={14} className="opacity-0 group-hover:opacity-100 text-primary-500 transition-all" />
                                                </span>
                                                {project.clienteName !== project.nomeProject && (
                                                    <span className="text-[11px] text-gray-400 mt-0.5">{project.clienteName}</span>
                                                )}
                                            </div>
                                            <span className="text-xs font-bold text-primary-600 bg-primary-50 px-3 py-1 rounded-full border border-primary-200">Acompanhamento</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Item 272.9: sem propostas ativas mas com perdidas, o grupo vai para o fim, já recolhido (Perdidas continuam acessíveis);
                        sem nenhuma proposta, não aparece */}
                    {funnelEnabled && openProposalsCount === 0 && lostProposals.length > 0 && renderProposalsGroup()}
                </div>
            )}

            </div>
        </div>
    );
});

export default ProjectPipeline;