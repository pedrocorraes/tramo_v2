import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Layers, HardHat, GitBranch, Plus, Trash2, GripVertical, Edit2, Check, X, Lock, AlertTriangle, ChevronUp, ChevronDown, Receipt } from 'lucide-react';
import { usePlan } from '../contexts/PlanContext.tsx';
import { FeatureKey } from '../config/plans.ts';
import UpgradeNotice from '../components/plans/UpgradeNotice.tsx';
import TaskTemplatesList from '../components/construction-templates/TaskTemplatesList';
import ConstructionTemplatesList from '../components/construction-templates/ConstructionTemplatesList';
import { useCrmFunnel } from '../contexts/CrmFunnelContext';
import { crmFunnelService } from '../services/crmFunnelService';
import { systemDialogs } from '../utils/systemDialogs.ts';
import SetoresDoEscritorioTab from '../components/projects/cotacoes/SetoresDoEscritorioTab.tsx';

// Item 305, Bloco 43: a aba 'cotacoes' — a lista de setores das Cotações do escritório (decisão do Pedro de 12/11/2026, no
// lugar dos modelos; SetoresDoEscritorioTab, que mostra o aviso calmo antes do bloco e o cadeado sem Cotações no plano)
type Tab = 'processos' | 'roteiros' | 'funil' | 'cotacoes';


// Item 300 (R4-24): cada etapa guarda o nome com que foi lida — renomear leva as propostas junto
interface FunnelItem { name: string; original: string | null }
const normStage = (s: string) => s.trim().toLowerCase();

// ─── Editor do Funil (Singleton) ──────────────────────────────────────────────
const CrmFunnelEditor: React.FC<{ onDirtyChange?: (dirty: boolean) => void }> = ({ onDirtyChange }) => {
    const { stages: ctxStages, loading: ctxLoading, ready, loadFailed, reload, saveStages } = useCrmFunnel();
    const [items, setItems] = useState<FunnelItem[]>(() => ctxStages.map(s => ({ name: s, original: s })));
    const stages = items.map(i => i.name);
    const [editingIndex, setEditingIndex] = useState<number | null>(null);
    const [editingValue, setEditingValue] = useState('');
    const [newStageName, setNewStageName] = useState('');
    const [isAdding, setIsAdding] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [savedAt, setSavedAt] = useState<string | null>(null);

    // Sync local state when context loads from storage (Item 284, acerto 3: só as etapas lidas de verdade do banco)
    useEffect(() => { if (ready) setItems(ctxStages.map(s => ({ name: s, original: s }))); }, [ctxStages, ready]);

    // Item 300 (R4-24): alteração não salva — aviso ao trocar de aba (a página pergunta) e ao fechar ou recarregar
    const isDirty = ready && JSON.stringify(stages) !== JSON.stringify(ctxStages);
    useEffect(() => { onDirtyChange?.(isDirty); }, [isDirty, onDirtyChange]);
    useEffect(() => {
        if (!isDirty) return;
        const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, [isDirty]);

    // nome repetido (sem diferenciar maiúsculas) — exceto a própria etapa
    const isTaken = (name: string, exceptIndex: number | null) =>
        items.some((it, i) => i !== exceptIndex && normStage(it.name) === normStage(name));

    // ── DnD state ─────────────────────────────────────────────────────────────
    const [dragIndex, setDragIndex] = useState<number | null>(null);
    const [dropIndex, setDropIndex] = useState<number | null>(null);

    // ── DnD handlers ──────────────────────────────────────────────────────────
    const handleDragStart = (index: number) => {
        setDragIndex(index);
    };

    const handleDragOver = (e: React.DragEvent, index: number) => {
        e.preventDefault(); // OBRIGATÓRIO — permite o drop
        setDropIndex(index);
    };

    const handleDragEnter = (index: number) => {
        setDropIndex(index);
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        if (dragIndex === null || dropIndex === null || dragIndex === dropIndex) {
            setDragIndex(null);
            setDropIndex(null);
            return;
        }
        setItems(prev => {
            const arr = [...prev];
            const [moved] = arr.splice(dragIndex, 1);
            arr.splice(dropIndex, 0, moved);
            return arr;
        });
        setDragIndex(null);
        setDropIndex(null);
    };

    const handleDragEnd = () => {
        setDragIndex(null);
        setDropIndex(null);
    };

    // ── Edit handlers ─────────────────────────────────────────────────────────
    const handleStartEdit = (index: number) => {
        setEditingIndex(index);
        setEditingValue(stages[index]);
    };

    const handleConfirmEdit = () => {
        if (editingIndex === null || !editingValue.trim()) return;
        if (isTaken(editingValue, editingIndex)) {
            void systemDialogs.alert(`Já existe a etapa "${editingValue.trim()}". Cada etapa precisa de um nome diferente.`, { title: 'Nome repetido' });
            return;
        }
        setItems(prev => prev.map((it, i) => i === editingIndex ? { ...it, name: editingValue.trim() } : it));
        setEditingIndex(null);
        setEditingValue('');
    };

    const handleCancelEdit = () => {
        setEditingIndex(null);
        setEditingValue('');
    };

    // Item 301 (parte 7, resposta 7 do Pedro): setas ↑↓ para reordenar — no celular (onde o arrasto do navegador não
    // funciona no toque) e no computador
    const moveStage = (index: number, direction: -1 | 1) => {
        const target = index + direction;
        if (target < 0 || target >= items.length) return;
        setItems(prev => {
            const arr = [...prev];
            const [moved] = arr.splice(index, 1);
            arr.splice(target, 0, moved);
            return arr;
        });
    };

    const handleDelete = (index: number) => {
        if (items.length <= 1) return;
        setItems(prev => prev.filter((_, i) => i !== index));
    };

    const handleAddStage = () => {
        const name = newStageName.trim();
        if (!name) return;
        if (isTaken(name, null)) {
            void systemDialogs.alert(`Já existe a etapa "${name}". Cada etapa precisa de um nome diferente.`, { title: 'Nome repetido' });
            return;
        }
        setItems(prev => [...prev, { name, original: null }]);
        setNewStageName('');
        setIsAdding(false);
    };

    // Grava as etapas (office_crm_funnel, pelo contexto) e leva as propostas junto — Item 300 (R4-24): renomear uma
    // etapa leva as propostas dela para o nome novo; tirar uma etapa com propostas em aberto pergunta para qual vão
    const handleSave = async () => {
        const renamed = items
            .filter(it => it.original && normStage(it.original) !== normStage(it.name))
            .map(it => ({ from: it.original as string, to: it.name }));
        // troca de nomes entre etapas (A→B e B→A) misturaria as propostas — pede para fazer em dois passos
        if (renamed.some(r => renamed.some(o => normStage(o.from) === normStage(r.to)))) {
            await systemDialogs.alert('Duas etapas trocaram de nome entre si. Para as propostas não se misturarem, renomeie uma de cada vez e salve entre uma e outra.', { title: 'Troca de nomes' });
            return;
        }
        const removed = ctxStages.filter(s => !items.some(it => it.original && normStage(it.original) === normStage(s)));
        setIsSaving(true);
        try {
            const moves: { from: string; to: string }[] = [...renamed];
            for (const r of removed) {
                const res = await crmFunnelService.countOpenProposalsInStage(r);
                if (!res.success) { await systemDialogs.alert(`Não foi possível conferir as propostas da etapa "${r}": ${res.error}. Nada foi salvo.`); return; }
                if ((res.count ?? 0) === 0) continue;
                const n = res.count ?? 0;
                const destino = await systemDialogs.choose(
                    `A etapa "${r}" tem ${n === 1 ? '1 proposta' : `${n} propostas`} em aberto. Para qual etapa ${n === 1 ? 'ela vai' : 'elas vão'}?`,
                    { title: 'Etapa com propostas', choices: stages.map(nm => ({ value: nm, label: nm })) }
                );
                if (destino === null) return; // desistiu: nada salvo
                moves.push({ from: r, to: destino });
            }
            const result = await saveStages(stages);
            if (!result.success) {
                void systemDialogs.alert(`Erro ao salvar: ${result.error}`);
                return;
            }
            const falhas: string[] = [];
            for (const m of moves) {
                const mv = await crmFunnelService.moveProposalsStage(m.from, m.to);
                if (!mv.success) falhas.push(`"${m.from}" → "${m.to}"`);
            }
            if (falhas.length > 0) {
                void systemDialogs.alert(`O funil foi salvo, mas as propostas não foram levadas em: ${falhas.join(', ')}. No Pipeline elas aparecem na primeira coluna; abra cada uma e escolha a etapa.`, { title: 'Funil salvo em parte' });
            }
            setSavedAt(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
        } finally {
            setIsSaving(false);
        }
    };

    // Item 284 (acerto 3): sem as etapas do escritório lidas do banco, nada de lista nem de "Salvar Funil" — antes, se a
    // leitura falhava, apareciam as etapas padrão como se fossem as do escritório e salvar gravava as padrão por cima
    if (!ready) {
        return (
            <div className="max-w-2xl">
                {loadFailed ? (
                    <div className="bg-red-50 border border-red-200 rounded-xl px-5 py-4 flex items-start gap-3">
                        <AlertTriangle size={18} className="text-red-500 mt-0.5 shrink-0" />
                        <div className="flex-1">
                            <p className="text-sm font-semibold text-red-800">Não foi possível carregar as etapas do funil do escritório.</p>
                            <p className="text-xs text-red-700 mt-1">Verifique a conexão e tente de novo. Nada foi alterado — o funil só pode ser editado depois que as etapas do escritório carregarem.</p>
                            <button
                                onClick={reload}
                                disabled={ctxLoading}
                                className="mt-3 px-4 py-2 bg-white border border-red-200 text-red-700 text-sm font-semibold rounded-lg hover:bg-red-100 disabled:opacity-50 transition-colors"
                            >
                                {ctxLoading ? 'Tentando…' : 'Tentar de novo'}
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="flex items-center gap-3 py-8 text-sm text-gray-500">
                        <div className="w-5 h-5 rounded-full border-2 border-gray-200 border-t-primary-500 animate-spin" />
                        Carregando as etapas do funil…
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className="max-w-2xl space-y-6">
            {/* Info do Singleton */}
            <div className="bg-primary-50 border border-primary-100 rounded-xl px-5 py-4 flex items-start gap-3">
                <GitBranch size={18} className="text-primary-500 mt-0.5 shrink-0" />
                <div>
                    <p className="text-sm font-semibold text-primary-800">Funil Único do Escritório</p>
                    <p className="text-xs text-primary-600 mt-0.5">
                        {/* Item 300 (R4-24): as propostas ficam agrupadas no Pipeline (antes dizia "na tela de Projetos") */}
                        Arraste as etapas para reordenar. Estas etapas são as colunas das propostas no Pipeline.
                        Renomear uma etapa leva as propostas dela junto; ao excluir uma etapa com propostas, o Tramo pergunta para onde elas vão.
                    </p>
                </div>
            </div>

            {/* Lista de Etapas com DnD */}
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
                <div className="px-5 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
                    <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Etapas do Funil</p>
                    <span className="text-xs text-gray-400">{stages.length} etapa{stages.length !== 1 ? 's' : ''}</span>
                </div>

                <ul className="divide-y divide-gray-100">
                    {stages.map((stage, index) => {
                        const isDragging = dragIndex === index;
                        const isDropTarget = dropIndex === index && dragIndex !== index;

                        return (
                            <li
                                key={index}
                                draggable
                                onDragStart={() => handleDragStart(index)}
                                onDragOver={(e) => handleDragOver(e, index)}
                                onDragEnter={() => handleDragEnter(index)}
                                onDrop={handleDrop}
                                onDragEnd={handleDragEnd}
                                className={[
                                    'flex items-center gap-3 px-4 py-3 group transition-all select-none',
                                    isDragging ? 'opacity-40 bg-gray-50' : '',
                                    isDropTarget ? 'bg-primary-50 border-l-4 border-primary-400' : '',
                                    !isDragging && !isDropTarget ? 'hover:bg-gray-50' : '',
                                ].join(' ')}
                            >
                                {/* Grip handle (arrastar, no computador) e as setas ↑↓ (Item 301) */}
                                <GripVertical
                                    size={16}
                                    className={`hidden md:block text-gray-300 shrink-0 hover:text-gray-500 transition-colors ${dragIndex === index ? 'cursor-grabbing' : 'cursor-grab'}`}
                                />
                                <div className="flex shrink-0 flex-col">
                                    <button
                                        type="button"
                                        onClick={() => moveStage(index, -1)}
                                        disabled={index === 0 || editingIndex !== null}
                                        className="rounded p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-25"
                                        title="Subir a etapa"
                                        aria-label={`Subir a etapa ${stage}`}
                                    >
                                        <ChevronUp size={14} />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => moveStage(index, 1)}
                                        disabled={index === stages.length - 1 || editingIndex !== null}
                                        className="rounded p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-25"
                                        title="Descer a etapa"
                                        aria-label={`Descer a etapa ${stage}`}
                                    >
                                        <ChevronDown size={14} />
                                    </button>
                                </div>

                                {/* Número */}
                                <span className="w-6 h-6 rounded-full bg-gray-100 text-gray-500 text-[10px] font-bold flex items-center justify-center shrink-0">
                                    {index + 1}
                                </span>

                                {/* Nome — editável inline */}
                                {editingIndex === index ? (
                                    <div className="flex-1 flex items-center gap-2">
                                        <input
                                            type="text"
                                            value={editingValue}
                                            onChange={e => setEditingValue(e.target.value)}
                                            onKeyDown={e => {
                                                // Item 300: o Enter fica no campo — senão a mesma tecla fechava o aviso de nome repetido
                                                if (e.key === 'Enter') { e.preventDefault(); handleConfirmEdit(); }
                                                if (e.key === 'Escape') handleCancelEdit();
                                            }}
                                            className="flex-1 px-3 py-1.5 text-sm border border-primary-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-200"
                                            autoFocus
                                        />
                                        <button onClick={handleConfirmEdit} className="p-1.5 rounded-lg bg-green-50 text-green-600 hover:bg-green-100 transition-colors">
                                            <Check size={14} />
                                        </button>
                                        <button onClick={handleCancelEdit} className="p-1.5 rounded-lg bg-gray-100 text-gray-500 hover:bg-gray-200 transition-colors">
                                            <X size={14} />
                                        </button>
                                    </div>
                                ) : (
                                    <span className="flex-1 text-sm font-medium text-gray-800">{stage}</span>
                                )}

                                {/* Ações hover — Editar e Excluir apenas (Item 284.7: no celular sempre visíveis — antes ficavam invisíveis e tocáveis) */}
                                {editingIndex !== index && (
                                    <div className="flex items-center gap-1 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                                        <button
                                            onClick={() => handleStartEdit(index)}
                                            className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-primary-600 transition-colors"
                                            title="Renomear etapa"
                                        >
                                            <Edit2 size={14} />
                                        </button>
                                        <button
                                            onClick={() => handleDelete(index)}
                                            disabled={stages.length <= 1}
                                            className="p-1.5 rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-500 disabled:opacity-20 transition-colors"
                                            title="Excluir etapa"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>

                {/* Adicionar etapa */}
                <div className="px-4 py-3 border-t border-gray-100 bg-gray-50/50">
                    {isAdding ? (
                        <div className="flex items-center gap-2">
                            <input
                                type="text"
                                value={newStageName}
                                onChange={e => setNewStageName(e.target.value)}
                                onKeyDown={e => {
                                    if (e.key === 'Enter') { e.preventDefault(); handleAddStage(); }
                                    if (e.key === 'Escape') setIsAdding(false);
                                }}
                                placeholder="Nome da nova etapa..."
                                className="flex-1 px-3 py-1.5 text-sm border border-primary-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-200"
                                autoFocus
                            />
                            <button onClick={handleAddStage} className="px-3 py-1.5 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors font-medium">
                                Adicionar
                            </button>
                            <button onClick={() => { setIsAdding(false); setNewStageName(''); }} className="px-3 py-1.5 text-sm border border-gray-200 text-gray-600 rounded-lg hover:bg-gray-100 transition-colors">
                                Cancelar
                            </button>
                        </div>
                    ) : (
                        <button
                            onClick={() => setIsAdding(true)}
                            className="flex items-center gap-2 text-sm text-primary-600 hover:text-primary-700 font-medium transition-colors"
                        >
                            <Plus size={15} /> Adicionar etapa
                        </button>
                    )}
                </div>
            </div>

            {/* Salvar */}
            <div className="flex items-center gap-4">
                <button
                    onClick={handleSave}
                    disabled={isSaving}
                    className="px-5 py-2.5 bg-primary-600 text-white text-sm font-semibold rounded-xl hover:bg-primary-700 disabled:opacity-50 transition-colors"
                >
                    {isSaving ? 'Salvando...' : 'Salvar Funil'}
                </button>
                {isDirty ? (
                    <span className="text-xs font-medium text-amber-700">Alterações não salvas</span>
                ) : savedAt && (
                    <span className="text-xs text-gray-400">✓ Salvo às {savedAt}</span>
                )}
            </div>
        </div>
    );
};

// ─── Página Principal ─────────────────────────────────────────────────────────
const ProjectTemplates: React.FC = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const activeTab = (searchParams.get('tab') as Tab) || 'processos';
    // Item 276.3: Roteiros de Obra é Pro+, Funil é Premium — fora do plano, a aba fica com cadeado e mostra o aviso
    const { has } = usePlan();
    const tabFeature: Partial<Record<Tab, FeatureKey>> = { roteiros: 'construction_templates', funil: 'crm_funnel' };
    const lockedFeature = (tab: Tab): FeatureKey | null => (tabFeature[tab] && !has(tabFeature[tab]!) ? tabFeature[tab]! : null);

    // Item 300 (R4-24): sair da aba do funil com alteração não salva pergunta
    const funnelDirtyRef = useRef(false);
    // o nome de um setor das cotações sendo editado também
    const cotacoesDirtyRef = useRef(false);
    const handleTabChange = async (tab: Tab) => {
        if (activeTab === 'funil' && tab !== 'funil' && funnelDirtyRef.current) {
            const sair = await systemDialogs.confirm('O funil tem alterações não salvas. Sair sem salvar?', { title: 'Alterações não salvas', confirmLabel: 'Sair sem salvar', danger: true });
            if (!sair) return;
            funnelDirtyRef.current = false;
        }
        if (activeTab === 'cotacoes' && tab !== 'cotacoes' && cotacoesDirtyRef.current) {
            const sair = await systemDialogs.confirm('O nome do setor tem alterações não salvas. Sair sem salvar?', { title: 'Alterações não salvas', confirmLabel: 'Sair sem salvar', danger: true });
            if (!sair) return;
            cotacoesDirtyRef.current = false;
        }
        setSearchParams({ tab }, { replace: true });
    };

    return (
        <div className="p-6 space-y-6">
            <div>
                <h1 className="text-2xl font-bold text-gray-800">Processos e Templates</h1>{/* Item 300 (R4-22): o nome do menu */}
                <p className="text-gray-500 mt-1">Gerencie os modelos de processos, roteiros de obra, o funil de vendas e os setores das cotações do escritório.</p>
            </div>

            <div className="border-b border-gray-200">
                <nav className="-mb-px flex gap-5 sm:gap-8 overflow-x-auto">
                    {[
                        // Item 284.7: no celular os nomes curtos (as três abas cabem; a do Funil ficava fora da tela)
                        { id: 'processos', label: 'Processos Internos', short: 'Processos', Icon: Layers },
                        { id: 'roteiros', label: 'Roteiros de Obra', short: 'Roteiros', Icon: HardHat },
                        { id: 'funil', label: 'Funil de Vendas (CRM)', short: 'Funil', Icon: GitBranch },
                        // Item 305, Bloco 43: a lista de setores das cotações
                        { id: 'cotacoes', label: 'Cotações', short: 'Cotações', Icon: Receipt },
                    ].map(({ id, label, short, Icon }) => (
                        <button
                            key={id}
                            onClick={() => { void handleTabChange(id as Tab); }}
                            className={`pb-4 px-1 border-b-2 font-medium text-sm flex items-center gap-2 whitespace-nowrap transition-colors ${activeTab === id
                                ? 'border-primary-500 text-primary-600'
                                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                                }`}
                        >
                            <Icon size={18} />
                            <span className="hidden sm:inline">{label}</span>
                            <span className="sm:hidden">{short}</span>
                            {lockedFeature(id as Tab) && <Lock size={13} className="text-gray-400" />}
                        </button>
                    ))}
                </nav>
            </div>

            <div className="animate-in fade-in slide-in-from-bottom-2 duration-200">
                {activeTab === 'processos' && <TaskTemplatesList />}
                {activeTab === 'roteiros' && (lockedFeature('roteiros') ? <UpgradeNotice feature="construction_templates" variant="block" /> : <ConstructionTemplatesList />)}
                {activeTab === 'funil' && (lockedFeature('funil') ? <UpgradeNotice feature="crm_funnel" variant="block" label="Funil de Vendas (CRM)" /> : <CrmFunnelEditor onDirtyChange={(d) => { funnelDirtyRef.current = d; }} />)}
                {activeTab === 'cotacoes' && <SetoresDoEscritorioTab onDirtyChange={(d) => { cotacoesDirtyRef.current = d; }} />}
            </div>
        </div>
    );
};

export default ProjectTemplates;