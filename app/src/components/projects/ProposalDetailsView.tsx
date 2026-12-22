import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    ArrowLeft, Sparkles, X, Loader2,
    CheckCircle2, Users, Phone, Mail, MapPin, AlertTriangle
} from 'lucide-react';
import { projectService } from '../../services/projectService';
import { proposalService, type ClosePreview } from '../../services/proposalService.ts';
import { formatCurrency } from '../../utils/currency.ts';
import { clientService } from '../../services/clientService.ts';
import { useTheme } from '../../contexts/ThemeContext';
import { useUserRole } from '../../hooks/useUserRole.ts';
import { useSystemDialog } from '../../hooks/useSystemDialog.tsx';
import { injectDraftIntoBriefing } from '../../utils/briefingZipper';
import ProposalBudgetCard from './proposal/ProposalBudgetCard';
import ProposalStepper from './proposal/ProposalStepper';
import ProposalBriefingCard from './proposal/ProposalBriefingCard';
import ProposalGeneralBoard from './proposal/ProposalGeneralBoard.tsx'; // B3: o Quadro Geral na proposta
import { Protect } from '../auth/Protect.tsx';
import ProjectMeetingMinutes from './ProjectMeetingMinutes';
import { useBackOriginState } from '../../hooks/useBackNavigation.ts';
import PageLink from '../ui/PageLink.tsx';
import { canOpenClientPageRule } from '../../utils/projectAccess.ts';

// Item 265 (#54): opção "Sem template" do modal (Q-54.4), como na criação de projeto do zero
const NO_TEMPLATE = '__sem_template__';

const formatDateBR = (iso: string): string =>
    new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

const formatDateTimeBR = (iso: string): string =>
    new Date(iso).toLocaleString('pt-BR', {
        timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// ============================================================================
// MODAL: Fechar Contrato
// O template de Briefing é capturado no Momento Zero (Nova Proposta Rápida).
// Aqui perguntamos o template de processo Kanban (ou "Sem template") e mostramos,
// antes de confirmar, tudo o que o fechamento vai fazer (Item 265, Q-54.4).
// ============================================================================
interface CloseContractModalProps {
    isOpen: boolean;
    projectName: string;
    clientName: string;
    /** projects.start_date atual (timestamptz) — mantido se já preenchido */
    currentStartDate: string | null;
    preview: ClosePreview | null;
    previewLoading: boolean;
    previewError: string | null;
    /** Item 274.3: o banco recusou o fechamento — a janela fica aberta e mostra o motivo */
    applyError: string | null;
    applying: boolean;
    onClose: () => void;
    onReload: () => void;
    /** null = sem template (ou projeto com estrutura, em que o template não é aplicado) */
    onConfirm: (kanbanTemplateId: string | null) => void;
}

const CloseContractModal: React.FC<CloseContractModalProps> = ({
    isOpen, projectName, clientName, currentStartDate, preview, previewLoading, previewError,
    applyError, applying, onClose, onReload, onConfirm,
}) => {
    const [templates, setTemplates] = useState<any[]>([]);
    const [selected, setSelected] = useState('');
    const [loading, setLoading] = useState(false);
    const [phaseCount, setPhaseCount] = useState<number | null>(null);

    React.useEffect(() => {
        if (isOpen) {
            setLoading(true);
            setSelected('');
            projectService.getProjectTemplates().then(res => {
                if (res.data) setTemplates(res.data);
                setLoading(false);
            });
        }
    }, [isOpen]);

    // quantas fases o template escolhido cria (resumo)
    React.useEffect(() => {
        setPhaseCount(null);
        if (!selected || selected === NO_TEMPLATE) return;
        let cancelled = false;
        projectService.getTemplatePhaseCount(selected).then(res => {
            if (!cancelled && res.success) setPhaseCount(res.data ?? 0);
        });
        return () => { cancelled = true; };
    }, [selected]);

    if (!isOpen) return null;

    // Q-54.3: projeto com fases além de "Geral" ou com tarefas fora da Geral — o template não é aplicado
    // (B3: as tarefas do Quadro Geral da proposta não contam — getStructureSummary já as deixa de fora)
    const hasStructure = !!preview && (preview.structure.phases > 0 || preview.structure.tasks > 0);
    const selectedTemplate = templates.find(t => t.id === selected);
    const canConfirm = !applying && !loading && !previewLoading && !previewError && !!preview && !preview.isClosed
        && (hasStructure || selected !== '');

    const handleConfirm = () => {
        if (!canConfirm) return;
        onConfirm(hasStructure || selected === NO_TEMPLATE ? null : selected);
    };

    const today = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

    const templateLine = hasStructure
        ? 'não será aplicado (o projeto já tem fases ou tarefas fora da Geral)'
        : selected === NO_TEMPLATE
            ? 'sem template — nenhuma fase nova'
            : selectedTemplate
                ? `${selectedTemplate.name} — ${phaseCount === null ? '…' : plural(phaseCount, 'fase', 'fases')} e as tarefas do template`
                : 'escolha acima';

    // Item 295.3: o Valor Total Estimado da proposta vai para o Valor Contratado (só se o projeto ainda não tiver um)
    let valueLine = '';
    if (preview) {
        if (preview.currentBudget !== null) {
            valueLine = `mantém ${formatCurrency(preview.currentBudget)} (o projeto já tem Valor Contratado)`;
        } else if (preview.valor !== null) {
            valueLine = `${formatCurrency(preview.valor)}, o Valor Total Estimado da proposta — dá para mudar depois em Financeiro › Editar Orçamento`;
        } else {
            valueLine = 'fica em branco — a proposta não tem Valor Total Estimado; informe depois em Financeiro › Editar Orçamento';
        }
    }

    let briefingLine = '';
    if (preview) {
        if (!preview.hasDraft) {
            briefingLine = 'sem rascunho do pré-dimensionamento — nenhum briefing é criado';
        } else if (preview.briefingCount === 0) {
            briefingLine = `será criado com o modelo ${preview.briefingTemplateName ? `"${preview.briefingTemplateName}"` : 'padrão'} e os ambientes da proposta`;
        } else if (preview.briefingCount === 1) {
            briefingLine = 'o projeto já tem um briefing — será completado só nos campos vazios (nada é apagado nem trocado)';
        } else {
            // Item 302 (Parte 1): um briefing por projeto — com 2 ou mais, nenhum é criado nem alterado
            briefingLine = `o projeto tem ${preview.briefingCount} briefings — nenhum briefing será criado nem alterado (deixe um só)`;
        }
    }

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[9999] p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
                {/* Header */}
                <div className="bg-white border-b border-gray-100 px-6 py-5 flex justify-between items-center shrink-0">
                    <div>
                        <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                            <Sparkles size={20} className="text-primary-600" /> Fechar Contrato
                        </h3>
                        <p className="text-gray-500 text-xs mt-0.5">
                            Confira o que vai acontecer antes de ativar o projeto.
                        </p>
                    </div>
                    <button onClick={onClose} disabled={applying} className="p-1.5 rounded-full text-gray-400 hover:text-gray-600 transition-colors disabled:opacity-40">
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 overflow-y-auto">
                    <div className="mb-5 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm">
                        <p className="font-semibold text-gray-900">{projectName}</p>
                        <p className="text-gray-500">Cliente: {clientName}</p>
                    </div>

                    {/* Item 274.3: recusa do banco ao fechar — o contrato NÃO foi fechado */}
                    {applyError && (
                        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                            <p className="font-semibold">O contrato não foi fechado.</p>
                            <p className="mt-0.5">{applyError}</p>
                        </div>
                    )}
                    {previewLoading || loading ? (
                        <div className="flex items-center justify-center py-8">
                            <Loader2 className="animate-spin text-primary-600" size={28} />
                        </div>
                    ) : previewError ? (
                        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{previewError}</p>
                    ) : preview?.isClosed ? (
                        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                            Este contrato já foi fechado{preview.closedAt ? ` em ${formatDateTimeBR(preview.closedAt)}` : ''}. Recarregue para ver o projeto.
                        </div>
                    ) : (
                        <>
                            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-400">Template de processos</p>
                            {hasStructure && preview ? (
                                <div className="mb-5 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                                    <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                                    <span>
                                        O projeto já tem {plural(preview.structure.phases, 'fase', 'fases')} além de "Geral" e {plural(preview.structure.tasks, 'tarefa', 'tarefas')} fora da Geral: o template não será aplicado (as tarefas do Quadro Geral não contam). Se precisar, use "Adicionar template" na tela do projeto.
                                    </span>
                                </div>
                            ) : (
                                <div className="mb-5 space-y-2">
                                    {[{ id: NO_TEMPLATE, name: 'Sem template', hint: 'nenhuma fase nova' }, ...templates].map((t: any) => (
                                        <label
                                            key={t.id}
                                            className={`flex items-center gap-3 p-3.5 border-2 rounded-xl cursor-pointer transition-all ${selected === t.id ? 'border-primary-500 bg-primary-50' : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'}`}
                                        >
                                            <input type="radio" name="template" value={t.id} checked={selected === t.id} onChange={() => setSelected(t.id)} className="hidden" />
                                            <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${selected === t.id ? 'border-primary-500 bg-primary-500' : 'border-gray-300'}`}>
                                                {selected === t.id && <div className="w-2.5 h-2.5 rounded-full bg-white" />}
                                            </div>
                                            <span className="text-sm font-medium text-gray-800">{t.name}</span>
                                            {t.hint && <span className="text-xs text-gray-400">{t.hint}</span>}
                                        </label>
                                    ))}
                                    {templates.length === 0 && (
                                        <p className="text-xs text-gray-400 italic">
                                            Nenhum template cadastrado. Crie um em Configurações → Processos e Templates.
                                        </p>
                                    )}
                                </div>
                            )}

                            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-400">O que vai acontecer</p>
                            <ul className="space-y-1.5 rounded-xl border border-gray-200 px-4 py-3 text-sm text-gray-700">
                                <li><span className="font-medium text-gray-900">Status do projeto:</span> Em Andamento</li>
                                <li>
                                    <span className="font-medium text-gray-900">Início do projeto:</span>{' '}
                                    {currentStartDate ? `mantém ${formatDateBR(currentStartDate)}` : `hoje (${today})`}
                                </li>
                                <li><span className="font-medium text-gray-900">Valor Contratado:</span> {valueLine}</li>
                                <li><span className="font-medium text-gray-900">Template:</span> {templateLine}</li>
                                <li><span className="font-medium text-gray-900">Briefing:</span> {briefingLine}</li>
                            </ul>
                        </>
                    )}

                    <div className="mt-6 flex justify-end gap-3">
                        <button onClick={onClose} disabled={applying} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-xl text-sm font-medium transition-colors disabled:opacity-40">
                            Cancelar
                        </button>
                        {preview?.isClosed ? (
                            <button
                                onClick={onReload}
                                className="flex items-center gap-2 px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-sm font-bold transition-colors shadow-md shadow-primary-200"
                            >
                                Recarregar
                            </button>
                        ) : (
                            <button
                                onClick={handleConfirm}
                                disabled={!canConfirm}
                                className="flex items-center gap-2 px-6 py-2.5 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-xl text-sm font-bold transition-colors shadow-md shadow-primary-200"
                            >
                                {applying ? (
                                    <><Loader2 size={16} className="animate-spin" /> Ativando...</>
                                ) : (
                                    <><CheckCircle2 size={16} /> Ativar Projeto</>
                                )}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

// ============================================================================
// MAIN COMPONENT
// ============================================================================
interface ProposalDetailsViewProps {
    project: any;
    client: any;
    onBack?: () => void;
    onUpdate: () => void;
    /** Item 274.15: contrato fechado — a página põe o projeto na aba Processos antes de recarregar */
    onContractClosed?: () => void;
}

const maskPhone = (v: string) => v ? v.replace(/\D/g, '').replace(/^(\d{2})(\d)/g, '($1) $2').replace(/(\d)(\d{4})$/, '$1-$2') : '';

const ProposalDetailsView: React.FC<ProposalDetailsViewProps> = ({
    project, client, onBack, onUpdate, onContractClosed
}) => {
    const { primaryColor } = useTheme();
    const role = useUserRole();
    const originState = useBackOriginState(); // Item 304: a ficha do cliente aberta daqui volta para a proposta
    // Q-D.2/Q-D.3: fechar contrato é owner/admin/manager (o banco recusa os demais — Item 265, Bloco B)
    const canClose = role === 'owner' || role === 'admin' || role === 'manager';
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [preview, setPreview] = useState<ClosePreview | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewError, setPreviewError] = useState<string | null>(null);
    // Item 274.3: recusa do banco ao fechar (fica na janela) e avisos pela janela do sistema
    const [applyError, setApplyError] = useState<string | null>(null);
    const { alert: systemAlert, confirm: systemConfirm, dialog: systemDialog } = useSystemDialog();
    // Item 275.12: o cliente arquivado foi reativado nesta tela (a página só relê o cliente depois)
    const [clientReactivated, setClientReactivated] = useState(false);
    const [isClosing, setIsClosing] = useState(false);
    // fechou nesta tela: o botão do cabeçalho some até a página recarregar
    const [closedHere, setClosedHere] = useState(false);
    // trava de reentrância (Q-54.5): o disabled do botão só vale depois do próximo render
    const closingRef = useRef(false);

    const openCloseModal = async () => {
        // Item 275.12: cliente arquivado não fecha contrato — reativar primeiro (o banco confere)
        if (client?.archived === true && !clientReactivated) {
            const ok = await systemConfirm('Este cliente está arquivado. Reative-o para usar.', {
                title: 'Fechar Contrato', confirmLabel: 'Reativar e continuar', cancelLabel: 'Cancelar',
            });
            if (!ok) return;
            const res = await clientService.setArchived(client.id, false);
            if (!res.success) { await systemAlert(`Não foi possível reativar o cliente: ${res.error}`, { title: 'Fechar Contrato' }); return; }
            setClientReactivated(true);
        }
        setIsModalOpen(true);
        setPreview(null);
        setPreviewError(null);
        setPreviewLoading(true);
        const res = await proposalService.getClosePreview(project.id);
        if (res.success && res.data) setPreview(res.data);
        else setPreviewError(res.error || 'Não foi possível preparar o fechamento do contrato.');
        setPreviewLoading(false);
    };

    const handleReload = () => {
        setIsModalOpen(false);
        onUpdate();
    };

    // Item 265 (#54 / BUG-29, Q-54.5): 1) fecha — o banco grava a hora, o autor, o status "Em Andamento"
    // e o início do projeto no mesmo comando; se falhar, para. 2) template, só se escolhido e se o
    // projeto ainda não tem estrutura. 3) briefing pelo zíper (cria, completa só o vazio ou não mexe).
    // Falha em 2 ou 3 não desfaz o contrato: a mensagem diz o que faltou.
    const handleConvert = async (kanbanTemplateId: string | null) => {
        if (closingRef.current) return;
        closingRef.current = true;
        setIsClosing(true);
        setApplyError(null);
        let contractClosed = false; // Item 275.6: o contrato já fechou? (um erro depois disso não pode dizer que não fechou)
        try {
            const closeRes = await proposalService.closeProposal(project.id);
            if (!closeRes.success) {
                // Item 274.3: o banco recusou — a janela continua aberta com o motivo; nada parece fechado
                if (closeRes.alreadyClosed) {
                    setClosedHere(true);
                    setIsModalOpen(false);
                    await systemAlert(closeRes.error || 'Este contrato já tinha sido fechado.');
                    onContractClosed?.(); // Item 274.15
                    onUpdate();
                    return;
                }
                setApplyError(closeRes.error || 'Não foi possível fechar o contrato. Tente de novo.');
                return;
            }
            setClosedHere(true);
            contractClosed = true;

            const problems: string[] = [];

            // Item 295.3: o valor da proposta vira o Valor Contratado (falhar aqui não desfaz o contrato)
            const valueRes = await proposalService.copyValueToContract(project.id);
            if (!valueRes.success) {
                // Item 296: o aviso diz o valor que faltou e onde informar (antes saía só o texto técnico do banco)
                const amount = preview?.valor ? ` (${formatCurrency(preview.valor)})` : '';
                problems.push(`o Valor Total Estimado${amount} não foi levado para o Valor Contratado do projeto — informe em Financeiro › Editar Orçamento (detalhe: ${valueRes.error})`);
            }

            if (kanbanTemplateId) {
                // conferido de novo agora: outra aba pode ter criado fases depois do resumo
                const structureRes = await projectService.getStructureSummary(project.id);
                const structure = structureRes.data;
                if (!structureRes.success || !structure) {
                    problems.push('o template não foi aplicado (não foi possível conferir as fases do projeto) — use "Adicionar template" na tela do projeto');
                } else if (structure.phases > 0 || structure.tasks > 0) {
                    problems.push(`o template não foi aplicado: o projeto já tem ${plural(structure.phases, 'fase', 'fases')} e ${plural(structure.tasks, 'tarefa', 'tarefas')} fora da Geral`);
                } else {
                    const templateRes = await projectService.addTemplateToProject(project.id, kanbanTemplateId);
                    if (!templateRes.success) {
                        problems.push(`o template não foi aplicado (${templateRes.error || 'erro desconhecido'}) — use "Adicionar template" na tela do projeto`);
                    }
                }
            }

            const zipper = await injectDraftIntoBriefing(project.id);
            if (zipper.outcome === 'error') {
                problems.push(`o briefing não foi criado nem completado (${zipper.error})`);
            } else if (zipper.outcome === 'multiple') {
                // Item 302 (Parte 1): um briefing por projeto — com 2 ou mais, nada é criado nem alterado
                problems.push(`o projeto tem ${zipper.briefingCount} briefings — nenhum foi criado nem alterado (deixe um só)`);
            }

            setIsModalOpen(false);
            if (problems.length > 0) await systemAlert(`Contrato fechado, mas ${problems.join('; ')}.`, { title: 'Fechar Contrato' });
            onContractClosed?.(); // Item 274.15: abre na aba Processos
            onUpdate();
        } catch (e: any) {
            console.error('[Fechar Contrato]', e);
            if (contractClosed) {
                // Item 275.6: o contrato JÁ fechou e o erro veio depois (modelo ou briefing) — dizer a verdade e abrir o projeto
                setIsModalOpen(false);
                await systemAlert(`Contrato fechado, mas houve um erro depois: ${e?.message || 'erro inesperado'}. Confira o modelo e o briefing na tela do projeto.`, { title: 'Fechar Contrato' });
                onContractClosed?.();
                onUpdate();
                return;
            }
            // Item 274.3: erro inesperado (rede) antes de fechar — fica na janela
            setApplyError(e?.message || 'Não foi possível fechar o contrato. Tente de novo.');
        } finally {
            closingRef.current = false;
            setIsClosing(false);
        }
    };

    const clientName = client?.name || project.clienteName || 'Sem cliente';
    const clientEmail = client?.email || '';
    const clientPhone = client?.phone || '';

    return (
        <div className="flex flex-col h-full bg-gray-50/50">

            {/* ── HEADER ── */}
            <div className="bg-white border-b border-gray-200 px-6 py-4 sticky top-0 z-20 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                        {onBack && (
                            <button onClick={onBack} className="p-2 hover:bg-gray-100 rounded-full text-gray-500 transition-colors flex-shrink-0">
                                <ArrowLeft size={20} />
                            </button>
                        )}
                        <div className="min-w-0">
                            {/* Item 297: como na página do projeto, o nome em no máximo 2 linhas (inteiro no title) */}
                            <h1 className="text-xl font-bold text-gray-900 leading-tight line-clamp-2 break-words" title={project.nome_project || project.title}>
                                {project.nome_project || project.title}
                            </h1>
                            <p className="text-sm text-gray-500 mt-0.5">
                                Cliente:{' '}
                                {/* Item 304: o cliente abre a ficha dele (a proposta já é só da gestão) */}
                                {client?.id && canOpenClientPageRule(role)
                                    ? <PageLink to={`/clients/${client.id}`} title="Abrir a ficha do cliente" className="font-medium text-gray-700">{clientName}</PageLink>
                                    : <span className="font-medium text-gray-700">{clientName}</span>}
                            </p>
                        </div>
                    </div>

                    {/* CTA — só owner/admin/manager; some enquanto fecha e depois de fechar (até recarregar) */}
                    {canClose && !closedHere && !isClosing && (
                        <button
                            onClick={openCloseModal}
                            className="flex items-center gap-2 px-5 py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-bold rounded-xl shadow-sm transition-colors whitespace-nowrap text-sm shrink-0"
                        >
                            <Sparkles size={17} />
                            Fechar Contrato
                        </button>
                    )}
                </div>
            </div>

            {/* ── CONTENT ── */}
            <div className="flex-1 overflow-y-auto pb-20">
                <div className="p-6 space-y-6 max-w-5xl mx-auto">

                    {/* 0. Pipeline Stepper — Bússola Comercial */}
                    <div className="bg-white px-6 pt-6 pb-12 rounded-xl border border-gray-200 shadow-sm">
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-5">Etapa da Negociação</p>
                        <ProposalStepper
                            currentStage={project.stage || project.status}
                            projectId={project.id}
                            onUpdate={onUpdate}
                        />
                    </div>

                    {/* 0b. Quadro Geral — B3 (decisão do Pedro de 11/11/2026): as tarefas da fase Geral da proposta, em lista,
                        com "+ Nova tarefa"; cada tarefa abre a janela de sempre */}
                    <ProposalGeneralBoard projectId={project.id} projectLost={project.lost === true} />

                    {/* 1. Ficha do Cliente */}
                    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                        <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex items-center gap-2">
                            <Users size={16} style={{ color: primaryColor }} />
                            <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider">Ficha do Cliente</h3>
                        </div>
                        <div className="p-6">
                            <div className="flex items-center gap-4 mb-5">
                                <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center text-gray-600 font-bold text-xl flex-shrink-0 border border-gray-200">
                                    {clientName.charAt(0).toUpperCase()}
                                </div>
                                <div>
                                    <h2 className="text-lg font-bold text-gray-900">{clientName}</h2>
                                    {client?.ocupacao && <p className="text-sm text-gray-500">{client.ocupacao}</p>}
                                </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                                {clientEmail && (
                                    <div className="flex items-center gap-2 text-gray-600">
                                        <Mail size={14} className="text-gray-400 flex-shrink-0" />
                                        <span className="truncate">{clientEmail}</span>
                                    </div>
                                )}
                                {clientPhone && (
                                    <div className="flex items-center gap-2 text-gray-600">
                                        <Phone size={14} className="text-gray-400 flex-shrink-0" />
                                        <span>{maskPhone(clientPhone)}</span>
                                    </div>
                                )}
                                {(client?.rua || client?.cidade) && (
                                    <div className="flex items-center gap-2 text-gray-600">
                                        <MapPin size={14} className="text-gray-400 flex-shrink-0" />
                                        <span className="truncate">
                                            {[client.rua, client.numero, client.cidade, client.estado].filter(Boolean).join(', ')}
                                        </span>
                                    </div>
                                )}
                                {!clientEmail && !clientPhone && !client?.cidade && (
                                    // Item 304 (R6-1): o contato é o da ficha do cliente — a proposta não tem "Editar Projeto"
                                    <p className="text-gray-400 italic text-xs col-span-3">
                                        Dados de contato não preenchidos. Complete na ficha do cliente (Clientes › Editar Dados).
                                        {client?.id && (
                                            <>
                                                {' '}
                                                <Link to={`/clients/${client.id}`} state={originState} className="not-italic font-semibold text-primary-600 hover:underline">
                                                    Abrir a ficha do cliente
                                                </Link>
                                            </>
                                        )}
                                    </p>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* 2. Grid: Pré-dimensionamento (esq.) + Coluna direita (dir.) */}
                    <div className="grid grid-cols-1 xl:grid-cols-[1.2fr_1fr] gap-6 max-w-7xl">
                        {/* Coluna esquerda — Rascunho de Briefing */}
                        {/* Item 276.3: pré-dimensionamento é Premium — fora do plano, o cadeado */}
                        <Protect feature="pre_sizing" hintVariant="block" hintLabel="Pré-dimensionamento">
                            <ProposalBriefingCard projectId={project.id} />
                        </Protect>

                        {/* Coluna direita — Orçamento + Atas de Reunião empilhados */}
                        <div className="flex flex-col gap-6">
                            <ProposalBudgetCard projectId={project.id} />
                            <ProjectMeetingMinutes projectId={project.id} />
                        </div>
                    </div>

                </div>
            </div>

            {/* ── MODAL ── */}
            {systemDialog}
            <CloseContractModal
                applyError={applyError}
                isOpen={isModalOpen}
                projectName={project.nome_project || project.title || 'Projeto'}
                clientName={clientName}
                currentStartDate={project.start_date ?? null}
                preview={preview}
                previewLoading={previewLoading}
                previewError={previewError}
                applying={isClosing}
                onClose={() => { if (!isClosing) setIsModalOpen(false); }}
                onReload={handleReload}
                onConfirm={handleConvert}
            />
        </div>
    );
};

export default ProposalDetailsView;
