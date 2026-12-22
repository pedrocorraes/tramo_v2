import LoadErrorBanner from '../components/ui/LoadErrorBanner.tsx';
import { useSystemDialog } from '../hooks/useSystemDialog.tsx';
import React, { useEffect, useMemo, useState } from 'react';
import { sectorService, OfficeSector } from '../services/sectorService';
import { Plus, Loader2, Trash2, LayoutGrid, Palette, MoreHorizontal, ArrowUpDown, FileText } from 'lucide-react';
import { confirmByTyping, systemDialogs } from '../utils/systemDialogs.ts';
import { textoHoras } from '../utils/horasLancadas.ts';
import { humanizeDbMessage } from '../utils/dbRoleMessage.ts';
import ActionSheet from '../components/ui/ActionSheet.tsx';
import SectorOrderModal from '../components/office/SectorOrderModal.tsx';
import SectorDot from '../components/ui/SectorDot.tsx';
import { useTheme } from '../contexts/ThemeContext.tsx';
import { THEME_COLOR_REFS, THEME_COLOR_LABELS, resolveSectorColor } from '../utils/sectorColor.ts';
import SectorBoard from './SectorBoard.tsx';
import SectorMeetingMinutes, { SECTOR_MEETINGS_ANCHOR } from '../components/office/SectorMeetingMinutes.tsx';
import { sectorMeetingService } from '../services/sectorMeetingService.ts';

const PRESET_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#14B8A6', '#6B7280'];

// ============================================================================
// HELPERS DE COR — hex simples (#RRGGBB), sem depender de lib externa.
// Duplicado (não compartilhado) em SectorBoard.tsx, mesmo padrão de
// "cópia estrutural" já usado no resto do projeto (ver getOfficeId).
// ============================================================================
const parseHexColor = (hex?: string | null): { r: number; g: number; b: number } | null => {
    if (!hex) return null;
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return null;
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    if ([r, g, b].some(Number.isNaN)) return null;
    return { r, g, b };
};

// Texto branco ou escuro sobre a cor do setor, conforme luminância percebida
// (fórmula ITU-R BT.601) — decide contraste sem precisar de lib externa.
const getContrastTextColor = (hex?: string | null): string => {
    const rgb = parseHexColor(hex);
    if (!rgb) return '#111827'; // gray-900, mesmo tom de texto padrão do resto da UI
    const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
    return luminance > 0.6 ? '#111827' : '#ffffff';
};

const hexToRgba = (hex?: string | null, alpha = 0.06): string | undefined => {
    const rgb = parseHexColor(hex);
    if (!rgb) return undefined;
    return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
};

const Escritorio: React.FC = () => {
    const [sectors, setSectors] = useState<OfficeSector[]>([]);
    // Item 274.17: a cor de cada aba resolvida agora (atalho do tema acompanha a cor do escritório)
    const { primaryColor } = useTheme();
    const resolvedColors = useMemo(() => {
        const map: Record<string, string | null> = {};
        sectors.forEach(sector => { map[sector.id] = resolveSectorColor(sector.color); });
        return map;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sectors, primaryColor]);
    // Item 274.13: avisos e confirmações pela janela do sistema (no lugar do alert/confirm do navegador)
    const { alert: systemAlert, dialog: systemDialog } = useSystemDialog();
    const [loadError, setLoadError] = useState<string | null>(null); // Item 274.11: o que não carregou
    const [loading, setLoading] = useState(true);
    const [activeSectorId, setActiveSectorId] = useState<string | null>(null);
    // As atas do setor (Bloco 44, 12/11/2026): quantas o setor ativo tem — o atalho "Atas de Reunião" na linha das abas
    const [atasCount, setAtasCount] = useState<number | null>(null);
    useEffect(() => { setAtasCount(null); }, [activeSectorId]);

    // Modal: Novo Setor / Editar Setor (Item 274.17: nome e cor de uma aba já criada)
    const [sectorModal, setSectorModal] = useState<{ mode: 'new' } | { mode: 'edit'; sector: OfficeSector } | null>(null);
    const [newName, setNewName] = useState('');
    const [newColor, setNewColor] = useState<string>(THEME_COLOR_REFS[0]);
    const [saving, setSaving] = useState(false);

    // Modal: Excluir Setor — contagem de tarefas buscada sob demanda, só do
    // setor clicado (não pré-carregada pra todos, igual ao quadro em si).
    const [deletingSectorId, setDeletingSectorId] = useState<string | null>(null);

    // Item 283.4c: trocar as abas de lugar (janela "Ordem dos setores") e, no celular, o menu "⋯" do setor ativo
    const [orderModalOpen, setOrderModalOpen] = useState(false);
    const [sectorActionsOpen, setSectorActionsOpen] = useState(false);

    const handleSaveSectorOrder = async (orderedIds: string[]): Promise<boolean> => {
        const byId = new Map(sectors.map(s => [s.id, s]));
        const ordered = orderedIds.map(id => byId.get(id)).filter(Boolean) as OfficeSector[];
        const result = await sectorService.reorderSectors(ordered.map(s => ({ id: s.id, order_index: s.order_index })));
        if (!result.success) {
            await systemAlert(result.error || 'Não foi possível mudar a ordem dos setores.');
            loadSectors(false);
            return false;
        }
        setSectors(ordered.map((s, idx) => ({ ...s, order_index: idx })));
        return true;
    };

    useEffect(() => {
        loadSectors(true);
    }, []);

    const loadSectors = async (selectFirst: boolean) => {
        setLoading(true);
        try {
            const result = await sectorService.getSectors();
            if (!result.success || !result.data) throw new Error(result.error);

            setSectors(result.data);
            setLoadError(null); // Item 274.11
            if (selectFirst && result.data.length > 0) {
                setActiveSectorId(result.data[0].id);
            }
        } catch (error) {
            console.error('Erro ao carregar setores:', error);
            setLoadError('os setores'); // Item 274.11
        } finally {
            setLoading(false);
        }
    };

    const openSectorModal = (sector?: OfficeSector) => {
        setNewName(sector ? sector.name : '');
        setNewColor(sector?.color || THEME_COLOR_REFS[0]);
        setSectorModal(sector ? { mode: 'edit', sector } : { mode: 'new' });
    };

    const closeSectorModal = () => {
        setSectorModal(null);
        setNewName('');
        setNewColor(THEME_COLOR_REFS[0]);
    };

    const handleSaveSector = async () => {
        if (!newName.trim() || !sectorModal) return;
        setSaving(true);
        try {
            if (sectorModal.mode === 'new') {
                const result = await sectorService.createSector(newName, newColor);
                if (!result.success || !result.data) throw new Error(result.error);
                setSectors(prev => [...prev, result.data!]);
                // A nova aba já nasce selecionada.
                setActiveSectorId(result.data.id);
            } else {
                // Item 274.17: trocar nome e cor de uma aba já criada
                const result = await sectorService.updateSector(sectorModal.sector.id, { name: newName, color: newColor });
                if (!result.success || !result.data) throw new Error(result.error);
                const updated = result.data;
                setSectors(prev => prev.map(s => (s.id === updated.id ? { ...s, name: updated.name, color: updated.color } : s)));
            }
            closeSectorModal();
        } catch (error: any) {
            await systemAlert((sectorModal.mode === 'new' ? 'Erro ao criar setor: ' : 'Não foi possível alterar o setor: ') + error.message);
        } finally {
            setSaving(false);
        }
    };

    // Item 299 (D1 + D7, R4-21): excluir setor pelas janelas do Tramo. Conta as tarefas e as horas só do setor clicado,
    // no momento do clique (pelo serviço — antes a página lia o banco direto). Depois, "excluir" digitado.
    // Item 309 (decisão de 07/11/2026): setor COM horas — nas tarefas ou as que ficaram no setor depois de excluídas as
    // tarefas — não se exclui: só o aviso, sem "Manter as tarefas" (que as tornaria avulsas, tirando as horas do
    // Escritório) nem "Excluir tudo". Sem horas, como antes.
    const openDeleteModal = async (sector: OfficeSector) => {
        setDeletingSectorId(sector.id);
        // as atas de reunião do setor saem junto (Bloco 44, decisão do Pedro de 12/11/2026) — a janela diz quantas
        const [impacto, nAtas] = await Promise.all([sectorService.getDeleteImpact(sector.id), sectorMeetingService.countBySector(sector.id)]);
        setDeletingSectorId(null);
        if (!impacto.success) {
            await systemAlert(`Não foi possível conferir o setor (${impacto.error}). Nada foi excluído.`);
            return;
        }
        if (nAtas === null) {
            await systemAlert('Não foi possível conferir as atas de reunião do setor. Nada foi excluído.');
            return;
        }
        const atasJunto = nAtas > 0 ? ` ${nAtas === 1 ? 'A ata de reunião do setor sai junto' : `As ${nAtas} atas de reunião do setor saem junto`}.` : '';
        const { taskCount, horas } = impacto.data;
        if (horas) {
            await systemAlert(`O setor "${sector.name}" tem horas lançadas (${textoHoras(horas)}). As horas são do Escritório e o setor fica.`, { title: 'Este setor não pode ser excluído' });
            return;
        }
        const nTarefas = taskCount === 1 ? '1 tarefa' : `${taskCount} tarefas`;
        let mode: 'keep_tasks' | 'cascade' = 'keep_tasks';
        if (taskCount > 0) {
            const escolha = await systemDialogs.choose(
                `O setor "${sector.name}" tem ${nTarefas}, sem horas lançadas.\n\nManter as tarefas: elas ficam avulsas (fora do setor), com o mesmo responsável.\nExcluir tudo: apaga também as tarefas.`,
                {
                    title: 'Excluir setor',
                    danger: true,
                    choices: [
                        { value: 'keep_tasks', label: 'Manter as tarefas', tone: 'primary' as const },
                        { value: 'cascade', label: 'Excluir tudo', tone: 'danger' as const },
                    ],
                },
            );
            if (!escolha) return;
            mode = escolha === 'cascade' ? 'cascade' : 'keep_tasks';
        }
        const ok = await confirmByTyping(
            mode === 'cascade'
                ? `Excluir o setor "${sector.name}", as colunas e ${taskCount === 1 ? 'a tarefa' : `as ${nTarefas}`}?${atasJunto}\n\nNão dá para desfazer.`
                : `Excluir o setor "${sector.name}" e as colunas dele?${taskCount ? ` ${taskCount === 1 ? 'A tarefa fica avulsa' : `As ${nTarefas} ficam avulsas`}, com o mesmo responsável.` : ''}${atasJunto}\n\nNão dá para desfazer.`,
            { title: 'Excluir setor' },
        );
        if (!ok) return;
        setDeletingSectorId(sector.id);
        try {
            const result = await sectorService.deleteSector(sector.id, mode);
            if (!result.success) throw new Error(result.error);
            const remaining = sectors.filter(s => s.id !== sector.id);
            setSectors(remaining);
            if (activeSectorId === sector.id) {
                setActiveSectorId(remaining.length > 0 ? remaining[0].id : null);
            }
        } catch (error: any) {
            await systemAlert('Não foi possível excluir o setor: ' + humanizeDbMessage(error.message));
        } finally {
            setDeletingSectorId(null);
        }
    };

    const activeSector = sectors.find(s => s.id === activeSectorId) || null;
    const activeColor = activeSector ? (resolvedColors[activeSector.id] ?? null) : null;

    if (loading) {
        return <div className="flex justify-center items-center h-64"><Loader2 className="animate-spin text-primary-600" /></div>;
    }

    return (<>{systemDialog}
        {/* Item 283.4a: no celular menos recuo e a altura da área (não da tela — a barra inferior também ocupa) */}
        <div className="p-3 md:p-6 flex flex-col h-full md:h-[calc(100vh-5rem)]">
            {loadError && <div className="mb-4"><LoadErrorBanner what={loadError} onRetry={() => loadSectors(false)} /></div>}
            <div className="flex-shrink-0 mb-4">
                <h1 className="text-2xl font-bold text-gray-900">Escritório</h1>
                <p className="text-sm text-gray-500">Setores e quadros internos, fora do contexto de projetos.</p>
            </div>

            {/* ABAS — cada setor é uma aba; a última é o "+" pra criar um novo,
                sem sair da página. Navegação 100% client-side via estado. */}
            <div className="flex-shrink-0 flex items-end gap-1 overflow-x-auto pb-px">
                {sectors.map((sector) => {
                    const isActive = sector.id === activeSectorId;
                    const isDeletingThis = deletingSectorId === sector.id;
                    const tabColor = resolvedColors[sector.id] ?? null;
                    return (
                        <div key={sector.id} className="relative flex-shrink-0 group/tab">
                            <button
                                onClick={() => setActiveSectorId(sector.id)}
                                className={`px-3 md:pl-4 md:pr-12 py-2.5 rounded-t-lg text-sm font-semibold whitespace-nowrap transition-colors border border-b-0 ${isActive ? 'border-transparent' : 'border-gray-200 bg-gray-50 text-gray-500 hover:bg-gray-100 hover:text-gray-700'
                                    }`}
                                style={isActive ? { backgroundColor: tabColor || '#4f46e5', color: getContrastTextColor(tabColor) } : undefined}
                            >
                                {/* Item 311: a cor do setor em todas as abas — a ativa fica pintada; as outras, com a bolinha */}
                                {!isActive && <SectorDot color={sector.color} className="mr-1.5 align-middle" />}
                                {sector.name}
                            </button>
                            {/* Posicionado inteiramente dentro dos limites da aba (sem offset
                                negativo) — a linha de abas tem overflow-x-auto, que por spec do
                                CSS força overflow-y a virar "auto" também, cortando qualquer coisa
                                que vaze pra fora da caixa. Espaço reservado via pr-7 no botão acima. */}
                            {/* Item 274.17: editar nome e cor da aba */}
                            <button
                                onClick={(e) => { e.stopPropagation(); openSectorModal(sector); }}
                                className="absolute top-1/2 -translate-y-1/2 right-6 z-10 w-4 h-4 rounded-full bg-white border border-gray-300 text-gray-400 hover:text-primary-600 hover:border-primary-300 opacity-0 group-hover/tab:opacity-100 transition-opacity hidden md:flex items-center justify-center"
                                title="Editar setor (nome e cor)"
                            >
                                <Palette size={9} />
                            </button>
                            <button
                                onClick={(e) => { e.stopPropagation(); openDeleteModal(sector); }}
                                disabled={isDeletingThis}
                                className="absolute top-1/2 -translate-y-1/2 right-1.5 z-10 w-4 h-4 rounded-full bg-white border border-gray-300 text-gray-400 hover:text-red-500 hover:border-red-300 opacity-0 group-hover/tab:opacity-100 transition-opacity hidden md:flex items-center justify-center shadow-sm"
                                title="Excluir Setor"
                            >
                                {isDeletingThis ? <Loader2 size={9} className="animate-spin" /> : <Trash2 size={9} />}
                            </button>
                        </div>
                    );
                })}
                <button
                    onClick={() => openSectorModal()}
                    className="flex-shrink-0 px-3 py-2.5 rounded-t-lg text-gray-400 hover:text-primary-600 hover:bg-gray-50 transition-colors"
                    title="Novo Setor"
                >
                    <Plus size={18} />
                </button>
                {/* Item 283.4c: ordem das abas — no computador um botão; no celular, o menu "⋯" do setor ativo */}
                {sectors.length > 1 && (
                    <button
                        onClick={() => setOrderModalOpen(true)}
                        className="hidden md:flex flex-shrink-0 px-3 py-2.5 rounded-t-lg text-gray-400 hover:text-primary-600 hover:bg-gray-50 transition-colors"
                        title="Ordenar setores"
                    >
                        <ArrowUpDown size={18} />
                    </button>
                )}
                {activeSector && (
                    <button
                        onClick={() => setSectorActionsOpen(true)}
                        className="md:hidden flex-shrink-0 px-3 py-2.5 rounded-t-lg text-gray-500 hover:text-gray-800"
                        aria-label={`Ações do setor ${activeSector.name}`}
                    >
                        <MoreHorizontal size={18} />
                    </button>
                )}
                {/* As atas do setor (12/11/2026): o atalho para o card das atas do setor, logo abaixo do quadro */}
                {activeSector && (
                    <button
                        onClick={() => document.getElementById(SECTOR_MEETINGS_ANCHOR)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                        className="ml-auto flex-shrink-0 flex items-center gap-1.5 px-3 py-2 mb-1 rounded-lg text-xs font-semibold text-gray-500 hover:text-primary-600 hover:bg-gray-50 transition-colors"
                        title="Ir para as atas de reunião deste setor"
                    >
                        <FileText size={14} />
                        <span className="hidden sm:inline">Atas de Reunião</span><span className="sm:hidden">Atas</span>
                        {atasCount !== null && <span className="rounded-full bg-gray-100 px-1.5 text-[11px] text-gray-600">{atasCount}</span>}
                    </button>
                )}
            </div>

            {/* QUADRO — fundo ganha um tom suave da cor do setor ativo. */}
            <div
                className={`flex-1 min-h-0 overflow-hidden rounded-b-xl rounded-tr-xl border border-gray-200 ${!activeColor ? 'bg-gray-50' : ''}`}
                style={activeColor ? { backgroundColor: hexToRgba(activeColor, 0.06) } : undefined}
            >
                <div className="h-full overflow-auto p-1.5 md:p-6">
                    {activeSectorId ? (
                        <>
                            <SectorBoard key={activeSectorId} sectorId={activeSectorId} />
                            {/* As atas de reunião do setor, na largura toda (office_sector_meetings, Bloco 44; só a gestão) */}
                            <SectorMeetingMinutes key={`atas-${activeSectorId}`} sectorId={activeSectorId} onLoaded={(m) => setAtasCount(m.length)} />
                        </>
                    ) : (
                        <div className="flex flex-col items-center justify-center text-center h-full bg-white rounded-xl border-2 border-dashed border-gray-200">
                            <LayoutGrid size={40} className="text-gray-300 mb-3" />
                            <p className="text-gray-500 font-medium mb-1">Nenhum setor criado ainda</p>
                            <p className="text-gray-400 text-sm mb-4">Crie o primeiro setor para organizar quadros internos do escritório.</p>
                            <button
                                onClick={() => openSectorModal()}
                                className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 shadow-sm transition-colors"
                            >
                                <Plus size={18} /> Novo Setor
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {sectorActionsOpen && activeSector && (
                <ActionSheet
                    title={activeSector.name}
                    subtitle="Setor"
                    onClose={() => setSectorActionsOpen(false)}
                    items={[
                        { label: 'Editar setor (nome e cor)', icon: Palette, onSelect: () => openSectorModal(activeSector) },
                        { label: 'Ordenar setores', icon: ArrowUpDown, onSelect: () => setOrderModalOpen(true), disabled: sectors.length < 2 },
                        { label: 'Excluir setor', icon: Trash2, onSelect: () => openDeleteModal(activeSector), danger: true },
                    ]}
                />
            )}

            {orderModalOpen && (
                <SectorOrderModal
                    sectors={sectors.map(s => ({ id: s.id, name: s.name, color: resolvedColors[s.id] ?? null }))}
                    onClose={() => setOrderModalOpen(false)}
                    onSave={handleSaveSectorOrder}
                />
            )}

            {/* MODAL: Novo Setor / Editar Setor */}
            {sectorModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
                        <h2 className="text-xl font-bold text-gray-900 mb-4">{sectorModal.mode === 'new' ? 'Novo Setor' : 'Editar Setor'}</h2>

                        <label className="block text-xs font-bold text-gray-500 uppercase mb-2">Nome</label>
                        <input
                            autoFocus
                            type="text"
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            placeholder="Ex: Financeiro, Comercial, RH..."
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg mb-4 outline-none focus:ring-2 focus:ring-primary-500"
                            onKeyPress={(e) => e.key === 'Enter' && handleSaveSector()}
                        />

                        <label className="block text-xs font-bold text-gray-500 uppercase mb-2">Cor</label>
                        {/* Item 274.17: atalhos do tema (os 4 tons da Prioridade das tarefas) — guardados como "cor do tema N",
                            mudam junto com o tema, inclusive nas abas já criadas; abaixo, as cores fixas e a escolha livre */}
                        <p className="text-[11px] text-gray-400 mb-1.5">Cores do tema (acompanham a cor do escritório)</p>
                        <div className="flex flex-wrap gap-2 mb-3">
                            {THEME_COLOR_REFS.map((ref) => (
                                <button
                                    key={ref}
                                    type="button"
                                    onClick={() => setNewColor(ref)}
                                    title={THEME_COLOR_LABELS[ref]}
                                    className={`w-8 h-8 rounded-full transition-all ${newColor === ref ? 'ring-2 ring-offset-2 ring-gray-400' : ''}`}
                                    style={{ backgroundColor: resolveSectorColor(ref) || '#4f46e5' }}
                                />
                            ))}
                        </div>
                        <p className="text-[11px] text-gray-400 mb-1.5">Cores fixas</p>
                        <div className="flex flex-wrap gap-2 mb-6">
                            {PRESET_COLORS.map((c) => (
                                <button
                                    key={c}
                                    type="button"
                                    onClick={() => setNewColor(c)}
                                    className={`w-8 h-8 rounded-full transition-all ${newColor === c ? 'ring-2 ring-offset-2 ring-gray-400' : ''}`}
                                    style={{ backgroundColor: c }}
                                />
                            ))}
                            <input
                                type="color"
                                value={newColor.startsWith('#') ? newColor : (resolveSectorColor(newColor) || '#4f46e5')}
                                onChange={(e) => setNewColor(e.target.value)}
                                className="w-8 h-8 rounded-full border border-gray-200 cursor-pointer"
                                title="Cor personalizada"
                            />
                        </div>

                        <div className="flex gap-3">
                            <button
                                onClick={closeSectorModal}
                                className="flex-1 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50"
                                disabled={saving}
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={handleSaveSector}
                                disabled={!newName.trim() || saving}
                                className="flex-1 py-2 bg-primary-600 text-white rounded-lg font-medium hover:bg-primary-700 disabled:opacity-50 flex items-center justify-center gap-2"
                            >
                                {saving ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                                {sectorModal.mode === 'new' ? 'Criar' : 'Salvar'}
                            </button>
                        </div>
                    </div>
                </div>
            )}


        </div>
    </>);
};

export default Escritorio;
