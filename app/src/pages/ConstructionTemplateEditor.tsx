import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    DragDropContext,
    Droppable,
    Draggable,
    DropResult,
} from '@hello-pangea/dnd';
import { constructionTemplateService } from '../services/constructionTemplateService';
import { ConstructionTemplateStage } from '../types/constructionTemplateTypes';
import Notification, { NotificationType } from '../components/ui/Notification';
import LoadErrorBanner from '../components/ui/LoadErrorBanner.tsx';
import UnsavedChangesModal from '../components/ui/UnsavedChangesModal.tsx';
import AutoGrowTextarea from '../components/ui/AutoGrowTextarea.tsx';
import {
    ArrowLeft,
    Save,
    Plus,
    Trash2,
    GripVertical,
    Loader2,
    Star,
} from 'lucide-react';

// ============================================================================
// LOCAL TYPE — Stage with a guaranteed string ID (may be a temp UUID)
// ============================================================================
interface LocalStage {
    id: string; // real UUID from DB or temp crypto.randomUUID()
    name: string;
    order_index: number;
    // Item 305, Bloco 53: o "Concluído quando" e o "Vale para" (só no roteiro; a aba Obra recebe o nome e a ordem)
    concluido_quando: string;
    vale_para: string;
    isTemp?: boolean; // true = not yet persisted
}

const toLocalStage = (s: ConstructionTemplateStage): LocalStage => ({
    id: s.id,
    name: s.name,
    order_index: s.order_index,
    concluido_quando: s.concluido_quando ?? '',
    vale_para: s.vale_para ?? '',
});

// ============================================================================
// COMPONENT
// ============================================================================
const ConstructionTemplateEditor: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();

    const [templateName, setTemplateName] = useState('');
    const [isDefault, setIsDefault] = useState(false);
    const [stages, setStages] = useState<LocalStage[]>([]);
    const [newStageName, setNewStageName] = useState('');
    const [loading, setLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [notification, setNotification] = useState<{ type: NotificationType; message: string } | null>(null);
    // Item 284 (acerto 3b): sem o roteiro lido de verdade, nada de editor — antes abria vazio e "Salvar" apagava todas as
    // etapas do roteiro (a gravação apaga e regrava a lista)
    const [loadProblem, setLoadProblem] = useState<'notFound' | 'failed' | null>(null);
    // Item 300 (R4-23): o que está gravado — sair com alteração pergunta (antes saía sem avisar)
    const [savedSnapshot, setSavedSnapshot] = useState('');
    const [leaveTarget, setLeaveTarget] = useState<string | null>(null);
    const snapshotOf = (name: string, list: LocalStage[]) => JSON.stringify({ name: name.trim(), stages: list.map((s) => [s.name.trim(), s.concluido_quando.trim(), s.vale_para.trim()]) });
    const isDirty = useMemo(() => !loading && !loadProblem && snapshotOf(templateName, stages) !== savedSnapshot, [loading, loadProblem, templateName, stages, savedSnapshot]);
    useEffect(() => {
        if (!isDirty) return;
        const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, [isDirty]);
    const requestLeave = (target: string) => { if (isDirty) setLeaveTarget(target); else navigate(target); };

    // ── Load ──────────────────────────────────────────────────────────────────
    const loadTemplate = useCallback(async () => {
        if (!id) return;
        setLoading(true);
        const result = await constructionTemplateService.getTemplateById(id);
        if (result.success && result.data) {
            setTemplateName(result.data.name);
            setIsDefault(!!result.data.is_default);
            setStages((result.data.stages || []).map(toLocalStage));
            setSavedSnapshot(snapshotOf(result.data.name, (result.data.stages || []).map(toLocalStage)));
            setLoadProblem(null);
        } else {
            setLoadProblem(result.notFound ? 'notFound' : 'failed');
        }
        setLoading(false);
    }, [id]);

    useEffect(() => {
        loadTemplate();
    }, [loadTemplate]);

    // ── Add Stage ─────────────────────────────────────────────────────────────
    const handleAddStage = (e: React.FormEvent) => {
        e.preventDefault();
        if (!newStageName.trim()) return;

        const newStage: LocalStage = {
            id: crypto.randomUUID(), // temp ID — garantia de draggableId único
            name: newStageName.trim(),
            order_index: stages.length,
            concluido_quando: '',
            vale_para: '',
            isTemp: true,
        };

        setStages(prev => [...prev, newStage]);
        setNewStageName('');
    };

    // ── Delete Stage (local only) ─────────────────────────────────────────────
    const handleDeleteStage = (stageId: string) => {
        setStages(prev =>
            prev
                .filter(s => s.id !== stageId)
                .map((s, i) => ({ ...s, order_index: i }))
        );
    };

    // ── Drag End ──────────────────────────────────────────────────────────────
    const handleDragEnd = (result: DropResult) => {
        if (!result.destination) return;
        if (result.destination.index === result.source.index) return;

        const reordered = Array.from(stages);
        const [moved] = reordered.splice(result.source.index, 1);
        reordered.splice(result.destination.index, 0, moved);

        // Recalculate order_index to match array position
        setStages(reordered.map((s, i) => ({ ...s, order_index: i })));
    };

    // ── Save ──────────────────────────────────────────────────────────────────
    // devolve se gravou (o "Salvar e sair" só sai se gravou)
    const handleSave = async (): Promise<boolean> => {
        if (!id || loadProblem) return false;
        if (!templateName.trim()) {
            setNotification({ type: 'warning', message: 'O nome do roteiro não pode estar vazio.' });
            return false;
        }
        // Item 300 (R4-23): etapa com o nome apagado não é gravada (antes ia uma etapa vazia para o roteiro)
        const comNome = stages.filter((s) => s.name.trim());
        const vazias = stages.length - comNome.length;

        setIsSaving(true);
        try {
            // 1. Update template name
            const nameResult = await constructionTemplateService.updateTemplate(id, {
                name: templateName.trim(),
            });
            if (!nameResult.success) throw new Error(nameResult.error);

            // 2. Sync stages (Update-by-Delete — service handles it)
            const stagesPayload = comNome.map((s, i) => ({
                id: s.isTemp ? undefined : s.id, // Item 300: etapas já gravadas são atualizadas, não recriadas
                name: s.name.trim(),
                order_index: i,
                concluido_quando: s.concluido_quando.trim() || null,
                vale_para: s.vale_para.trim() || null,
            }));
            const stagesResult = await constructionTemplateService.syncStages(id, stagesPayload);
            if (!stagesResult.success) throw new Error(stagesResult.error);

            // 3. Refresh from DB to replace temp IDs with real UUIDs
            const refreshed = await constructionTemplateService.getTemplateById(id);
            if (refreshed.success && refreshed.data) {
                const fresh = (refreshed.data.stages || []).map(toLocalStage);
                setStages(fresh);
                setSavedSnapshot(snapshotOf(templateName, fresh));
            }

            setNotification({ type: 'success', message: vazias > 0 ? `Roteiro salvo. ${vazias === 1 ? '1 etapa sem nome não foi gravada.' : `${vazias} etapas sem nome não foram gravadas.`}` : 'Roteiro salvo com sucesso!' });
            return true;
        } catch (err: any) {
            setNotification({ type: 'error', message: err.message || 'Erro ao salvar roteiro.' });
            return false;
        } finally {
            setIsSaving(false);
        }
    };

    // ── Render ────────────────────────────────────────────────────────────────
    if (loading) {
        return (
            <div className="flex justify-center items-center h-96">
                <Loader2 className="animate-spin text-primary-600" size={32} />
            </div>
        );
    }

    if (loadProblem) {
        return (
            <div className="p-3 md:p-6 space-y-4">
                <button
                    onClick={() => navigate('/projects/templates?tab=roteiros')}
                    className="flex items-center gap-2 p-2 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors text-sm"
                >
                    <ArrowLeft size={18} /> Roteiros de Obra
                </button>
                {loadProblem === 'notFound' ? (
                    <p className="text-sm text-gray-500">Roteiro não encontrado.</p>
                ) : (
                    <LoadErrorBanner what="o roteiro" onRetry={loadTemplate} />
                )}
            </div>
        );
    }

    return (
        <div className="p-3 md:p-6 space-y-4 md:space-y-6">

            {/* ── Header ── (Item 283.11: no celular o campo do nome encolhe e o botão fica só com o ícone — saía da tela) */}
            <div className="flex items-center gap-2 md:gap-4">
                <button
                    onClick={() => requestLeave('/projects/templates?tab=roteiros')}
                    className="p-2 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors"
                    title="Voltar"
                >
                    <ArrowLeft size={20} />
                </button>

                <input
                    type="text"
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                    className="flex-1 min-w-0 text-lg md:text-xl font-bold text-gray-900 bg-transparent border-b-2 border-transparent hover:border-gray-200 focus:border-primary-500 focus:outline-none px-1 py-1 transition-colors"
                    placeholder="Nome do Roteiro"
                />

                {/* Item 305, Bloco 53: a cópia padrão do escritório (veio do roteiro do sistema) — edita-se, não se exclui */}
                {isDefault && (
                    <span
                        className="hidden sm:inline-flex items-center gap-1 shrink-0 bg-primary-50 text-primary-700 text-xs font-semibold px-2 py-1 rounded-lg border border-primary-100"
                        title="O roteiro padrão do escritório: veio do roteiro do sistema. Pode ser editado à vontade, mas não excluído."
                    >
                        <Star size={12} /> Padrão
                    </span>
                )}

                <button
                    onClick={() => { void handleSave(); }}
                    disabled={isSaving}
                    title="Salvar Alterações"
                    className="flex items-center gap-2 px-3 md:px-5 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-medium transition-colors shadow-sm disabled:opacity-50 shrink-0"
                >
                    {isSaving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
                    <span className="hidden sm:inline">{isSaving ? 'Salvando...' : 'Salvar Alterações'}</span>
                </button>
            </div>

            {/* ── Stages List ── */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-100 bg-gray-50">
                    <h2 className="font-semibold text-gray-800">
                        Etapas do Roteiro
                        <span className="ml-2 text-sm font-normal text-gray-400">
                            ({stages.length} {stages.length === 1 ? 'etapa' : 'etapas'})
                        </span>
                    </h2>
                    <p className="text-xs text-gray-400 mt-0.5">Arraste para reordenar as etapas. O "Concluído quando" e o "Vale para" ficam só no roteiro: a aba Obra do projeto recebe o nome e a ordem das etapas.</p>
                </div>

                <DragDropContext onDragEnd={handleDragEnd}>
                    <Droppable droppableId="stages">
                        {(provided) => (
                            <ul
                                ref={provided.innerRef}
                                {...provided.droppableProps}
                                className="divide-y divide-gray-100"
                            >
                                {stages.length === 0 && (
                                    <li className="px-6 py-8 text-center text-sm text-gray-400 italic">
                                        Nenhuma etapa adicionada. Use o campo abaixo para começar.
                                    </li>
                                )}

                                {stages.map((stage, index) => (
                                    <Draggable
                                        key={stage.id}
                                        draggableId={stage.id}
                                        index={index}
                                    >
                                        {(provided, snapshot) => (
                                            <li
                                                ref={provided.innerRef}
                                                {...provided.draggableProps}
                                                className={`flex items-start gap-3 px-4 py-3 group transition-colors ${snapshot.isDragging
                                                    ? 'bg-primary-50 shadow-md rounded-lg'
                                                    : 'hover:bg-gray-50'
                                                    }`}
                                            >
                                                {/* Drag handle */}
                                                <div
                                                    {...provided.dragHandleProps}
                                                    className="text-gray-300 hover:text-gray-500 cursor-grab active:cursor-grabbing shrink-0 mt-1"
                                                >
                                                    <GripVertical size={18} />
                                                </div>

                                                {/* Order badge */}
                                                <span className="text-xs font-bold text-gray-400 w-5 text-center shrink-0 mt-1.5">
                                                    {index + 1}
                                                </span>

                                                {/* Stage name (inline edit) + Item 305, Bloco 53: o "Concluído quando" e o "Vale para" */}
                                                <div className="flex-1 min-w-0 space-y-2">
                                                    <input
                                                        type="text"
                                                        value={stage.name}
                                                        onChange={(e) =>
                                                            setStages(prev =>
                                                                prev.map(s =>
                                                                    s.id === stage.id
                                                                        ? { ...s, name: e.target.value }
                                                                        : s
                                                                )
                                                            )
                                                        }
                                                        aria-label={`Nome da etapa ${index + 1}`}
                                                        className="w-full bg-transparent text-sm text-gray-800 font-medium focus:outline-none focus:ring-1 focus:ring-primary-400 rounded px-1 py-0.5"
                                                    />
                                                    <div className="grid grid-cols-1 sm:grid-cols-[2fr_1fr] gap-2">
                                                        <label className="block">
                                                            <span className="block text-[11px] font-medium text-gray-400 px-1">Concluído quando</span>
                                                            <AutoGrowTextarea
                                                                value={stage.concluido_quando}
                                                                onValueChange={(v) =>
                                                                    setStages(prev => prev.map(s => (s.id === stage.id ? { ...s, concluido_quando: v } : s)))
                                                                }
                                                                placeholder="O que precisa estar pronto"
                                                                className="w-full text-sm text-gray-700 bg-white border border-gray-200 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none placeholder:text-gray-300"
                                                            />
                                                        </label>
                                                        <label className="block">
                                                            <span className="block text-[11px] font-medium text-gray-400 px-1">Vale para</span>
                                                            <AutoGrowTextarea
                                                                value={stage.vale_para}
                                                                onValueChange={(v) =>
                                                                    setStages(prev => prev.map(s => (s.id === stage.id ? { ...s, vale_para: v } : s)))
                                                                }
                                                                placeholder="Ex.: Todas, Reforma, Obra nova"
                                                                className="w-full text-sm text-gray-700 bg-white border border-gray-200 rounded-lg px-2 py-1.5 focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none placeholder:text-gray-300"
                                                            />
                                                        </label>
                                                    </div>
                                                </div>

                                                {/* Delete */}
                                                <button
                                                    onClick={() => handleDeleteStage(stage.id)}
                                                    className="p-1.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors md:opacity-0 md:group-hover:opacity-100 shrink-0 mt-0.5"
                                                    title="Remover etapa"
                                                >
                                                    <Trash2 size={15} />
                                                </button>
                                            </li>
                                        )}
                                    </Draggable>
                                ))}
                                {provided.placeholder}
                            </ul>
                        )}
                    </Droppable>
                </DragDropContext>

                {/* ── Add Stage Input ── */}
                <form
                    onSubmit={handleAddStage}
                    className="flex items-center gap-3 px-4 py-3 border-t border-gray-100 bg-gray-50"
                >
                    <div className="w-5 shrink-0" /> {/* spacer aligns with drag handle */}
                    <span className="text-xs font-bold text-gray-300 w-5 text-center shrink-0">
                        {stages.length + 1}
                    </span>
                    <input
                        type="text"
                        value={newStageName}
                        onChange={(e) => setNewStageName(e.target.value)}
                        className="flex-1 min-w-0 text-sm bg-white border border-gray-200 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all placeholder:text-gray-400"
                        placeholder="Nome da nova etapa..."
                    />
                    <button
                        type="submit"
                        disabled={!newStageName.trim()}
                        className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-primary-600 bg-primary-50 hover:bg-primary-100 rounded-lg transition-colors disabled:opacity-40 shrink-0"
                    >
                        <Plus size={16} /> Adicionar
                    </button>
                </form>
            </div>

            {/* Item 300 (R4-23): sair com alteração não salva */}
            {leaveTarget && (
                <UnsavedChangesModal
                    saving={isSaving}
                    onSave={async () => { if (await handleSave()) { const t = leaveTarget; setLeaveTarget(null); navigate(t); } }}
                    onDiscard={() => { const t = leaveTarget; setLeaveTarget(null); navigate(t); }}
                    onStay={() => setLeaveTarget(null)}
                />
            )}

            {/* ── Notification ── */}
            {notification && (
                <Notification
                    type={notification.type}
                    message={notification.message}
                    onClose={() => setNotification(null)}
                />
            )}
        </div>
    );
};

export default ConstructionTemplateEditor;
