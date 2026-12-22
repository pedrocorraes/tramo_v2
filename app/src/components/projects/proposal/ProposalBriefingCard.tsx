import React, { useState, useEffect } from 'react';
import { computeGrossArea, formatAreaComposition, readDraftRates, stripRatesSector, withRatesSector, DEFAULT_CIRCULATION_PCT, DEFAULT_WALLS_PCT } from '../../../utils/areaTotal.ts';
import { Ruler, Save, Plus, BedDouble, Minus, Loader2, Check, AlertCircle } from 'lucide-react';
import { applyTemplateMask } from '../../../utils/briefingTemplates';
import { templateService } from '../../../services/templateService';
import { proposalService } from '../../../services/proposalService.ts';
import LoadErrorBanner from '../../ui/LoadErrorBanner.tsx';

// ============================================================================
// TYPES
// ============================================================================
interface BriefingDraftRoom {
    id: string;
    canonicalKey?: string;    // Chave real do BriefingForm — essencial para o merge (Fase 4)
    label: string;
    area: number | '';
    _included: boolean;
    isCustom?: boolean;
    subRooms?: BriefingDraftRoom[];
}

interface BriefingDraftSector {
    sectorKey: 'servico' | 'social' | 'privativo';
    label: string;
    rooms: BriefingDraftRoom[];
}
// Item 272.16: as taxas de circulação e paredes viajam no mesmo JSON do rascunho (elemento '__taxas', ver
// utils/areaTotal.ts) — o estado `draft` guarda só os setores; as taxas ficam nos dois useState abaixo

// ============================================================================
// FACTORY HELPERS
// ============================================================================
const mkRoom = (
    label: string,
    canonicalKey?: string,
    opts: Partial<BriefingDraftRoom> = {}
): BriefingDraftRoom => ({
    id: crypto.randomUUID(),
    canonicalKey,
    label,
    area: '',
    _included: false,
    ...opts,
});

const mkSubRooms = (): BriefingDraftRoom[] => [
    mkRoom('Banheiro', 'banheiro'),
    mkRoom('Closet', 'closet'),
];

// ============================================================================
// SMART DEFAULT — Matriz Canônica Tramo
// Espelha exatamente o formData de src/pages/settings/BriefingForm.tsx
// Zero fetch. Zero async. Renderização 100% síncrona.
// ============================================================================
const generateSmartDraft = (): BriefingDraftSector[] => [
    {
        sectorKey: 'servico',
        label: 'SERVIÇO',
        rooms: [
            mkRoom('Garagem', 'garagem'),
            mkRoom('Depósito', 'deposito'),
            mkRoom('Lavanderia', 'lavanderia'),
            mkRoom('Cozinha', 'cozinha'),
            mkRoom('Despensa', 'despensa'),
            mkRoom('Pátio de Serviço', 'patioServico'),
            mkRoom('Dependência de Serviço', 'dependenciaServico'),
        ],
    },
    {
        sectorKey: 'social',
        label: 'SOCIAL',
        rooms: [
            mkRoom('Hall de Entrada', 'hallEntrada'),
            mkRoom('Sala de Estar', 'salaEstar'),
            mkRoom('Sala de Jantar', 'salaJantar'),
            mkRoom('Home Theater', 'homeTheater'),
            mkRoom('Escritório', 'escritorio'),
            mkRoom('Banheiro Social', 'banheiroSocial'),
            mkRoom('Escada', 'escada'),
            mkRoom('Espaço Gourmet', 'gourmet'),
            mkRoom('Área de Lazer', 'areaLazer'),
        ],
    },
    {
        sectorKey: 'privativo',
        label: 'PRIVATIVO',
        rooms: [
            mkRoom('Mezanino', 'mezanino'),
            mkRoom('Estar Íntimo', 'estarIntimo'),
            mkRoom('Rouparia', 'rouparia'),
            mkRoom('Banheiro', 'banheiro'),
            mkRoom('Suíte Principal', 'suitePrincipal', {
                subRooms: mkSubRooms(),
            }),
        ],
    },
];

// ============================================================================
// IMMUTABLE UPDATERS — módulo puro, fora de qualquer componente
// ============================================================================
const toggleRoom = (d: BriefingDraftSector[], sk: string, rid: string): BriefingDraftSector[] =>
    d.map(s => s.sectorKey !== sk ? s : {
        ...s, rooms: s.rooms.map(r => r.id !== rid ? r : { ...r, _included: !r._included }),
    });

const toggleSub = (d: BriefingDraftSector[], sk: string, rid: string, sid: string): BriefingDraftSector[] =>
    d.map(s => s.sectorKey !== sk ? s : {
        ...s, rooms: s.rooms.map(r => r.id !== rid ? r : {
            ...r,
            subRooms: (r.subRooms ?? []).map(sr => sr.id !== sid ? sr : { ...sr, _included: !sr._included }),
        }),
    });

const setRoomArea = (d: BriefingDraftSector[], sk: string, rid: string, area: number | ''): BriefingDraftSector[] =>
    d.map(s => s.sectorKey !== sk ? s : {
        ...s, rooms: s.rooms.map(r => r.id !== rid ? r : { ...r, area }),
    });

const setSubArea = (d: BriefingDraftSector[], sk: string, rid: string, sid: string, area: number | ''): BriefingDraftSector[] =>
    d.map(s => s.sectorKey !== sk ? s : {
        ...s, rooms: s.rooms.map(r => r.id !== rid ? r : {
            ...r,
            subRooms: (r.subRooms ?? []).map(sr => sr.id !== sid ? sr : { ...sr, area }),
        }),
    });

const setRoomLabel = (d: BriefingDraftSector[], sk: string, rid: string, label: string): BriefingDraftSector[] =>
    d.map(s => s.sectorKey !== sk ? s : {
        ...s, rooms: s.rooms.map(r => r.id !== rid ? r : { ...r, label }),
    });

const addCustom = (d: BriefingDraftSector[], sk: string): BriefingDraftSector[] =>
    d.map(s => s.sectorKey !== sk ? s : {
        ...s, rooms: [...s.rooms, mkRoom('', undefined, { _included: true, isCustom: true })],
    });

const addDormitorio = (d: BriefingDraftSector[]): BriefingDraftSector[] => {
    const count = d.find(s => s.sectorKey === 'privativo')?.rooms
        .filter(r => r.canonicalKey === 'dormitoriosAdicionais').length ?? 0;
    return d.map(s => s.sectorKey !== 'privativo' ? s : {
        ...s, rooms: [...s.rooms, mkRoom(`Dormitório ${count + 1}`, 'dormitoriosAdicionais', {
            _included: true,
            subRooms: mkSubRooms(),
        })],
    });
};

// ============================================================================
// SUB-COMPONENTS — definidos FORA do pai (regra anti-flicker + React.memo)
// ============================================================================
interface SubRoomRowProps {
    sub: BriefingDraftRoom;
    sk: string;
    parentId: string;
    onToggle: (sk: string, rid: string, sid: string) => void;
    onArea: (sk: string, rid: string, sid: string, v: string) => void;
}
const SubRoomRow: React.FC<SubRoomRowProps> = React.memo(({ sub, sk, parentId, onToggle, onArea }) => {
    const cid = `sub-${sub.id}`;
    return (
        <div className={`pl-6 border-l-2 pr-2 py-1.5 transition-colors ${sub._included ? 'border-primary-300 bg-primary-50/40' : 'border-gray-200 hover:bg-gray-50'}`}>
            <label htmlFor={cid} className="flex items-center gap-2.5 cursor-pointer">
                <input id={cid} type="checkbox" checked={sub._included}
                    onChange={() => onToggle(sk, parentId, sub.id)}
                    className="w-3.5 h-3.5 rounded accent-primary-600 cursor-pointer flex-shrink-0" />
                <span className={`text-xs flex-1 ${sub._included ? 'text-gray-800 font-medium' : 'text-gray-500'}`}>
                    {sub.label}
                </span>
                {sub._included && (
                    <div className="flex items-center gap-1 flex-shrink-0">
                        <input type="number" min={0} step={0.5} placeholder="Ex: 6"
                            value={sub.area}
                            onChange={e => onArea(sk, parentId, sub.id, e.target.value)}
                            className="w-14 text-xs text-right border border-gray-200 rounded px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-primary-400 bg-white" />
                        <span className="text-[10px] text-gray-400">m²</span>
                    </div>
                )}
            </label>
        </div>
    );
});

interface RoomRowProps {
    room: BriefingDraftRoom;
    sk: string;
    onToggle: (sk: string, rid: string) => void;
    onToggleSub: (sk: string, rid: string, sid: string) => void;
    onArea: (sk: string, rid: string, v: string) => void;
    onSubArea: (sk: string, rid: string, sid: string, v: string) => void;
    onLabel: (sk: string, rid: string, label: string) => void;
}
const RoomRow: React.FC<RoomRowProps> = React.memo(({ room, sk, onToggle, onToggleSub, onArea, onSubArea, onLabel }) => {
    const cid = `room-${room.id}`;
    const hasSubRooms = (room.subRooms?.length ?? 0) > 0;
    return (
        <div className="space-y-0.5">
            <div className={`rounded-lg transition-colors ${room._included ? 'bg-primary-50/50' : 'hover:bg-gray-50'}`}>
                <label htmlFor={cid} className="flex items-center gap-3 px-3 py-2 cursor-pointer">
                    <input id={cid} type="checkbox" checked={room._included}
                        onChange={() => onToggle(sk, room.id)}
                        className="w-4 h-4 rounded accent-primary-600 cursor-pointer flex-shrink-0" />
                    {room.isCustom ? (
                        <input type="text" placeholder="Nome do ambiente..."
                            value={room.label}
                            onChange={e => onLabel(sk, room.id, e.target.value)}
                            onClick={e => e.preventDefault()}
                            className="flex-1 text-sm bg-transparent border-b border-dashed border-gray-300 focus:outline-none focus:border-primary-400 placeholder:text-gray-300 text-gray-800" />
                    ) : (
                        <span className={`text-sm flex-1 ${room._included ? 'text-gray-900 font-medium' : 'text-gray-600'}`}>
                            {room.label}
                        </span>
                    )}
                    {room._included && (
                        <div className="flex items-center gap-1 flex-shrink-0">
                            <input type="number" min={0} step={0.5} placeholder="Ex: 15"
                                value={room.area}
                                onChange={e => onArea(sk, room.id, e.target.value)}
                                className="w-16 text-xs font-medium text-right border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-primary-400 bg-white" />
                            <span className="text-[10px] text-gray-400">m²</span>
                        </div>
                    )}
                </label>
            </div>
            {/* subRooms — visíveis apenas se o pai estiver marcado */}
            {hasSubRooms && room._included && (
                <div className="ml-3 space-y-0.5">
                    {(room.subRooms ?? []).map(sub => (
                        <SubRoomRow key={sub.id} sub={sub} sk={sk} parentId={room.id}
                            onToggle={onToggleSub} onArea={onSubArea} />
                    ))}
                </div>
            )}
        </div>
    );
});

interface SectorBlockProps {
    sector: BriefingDraftSector;
    onToggle: (sk: string, rid: string) => void;
    onToggleSub: (sk: string, rid: string, sid: string) => void;
    onArea: (sk: string, rid: string, v: string) => void;
    onSubArea: (sk: string, rid: string, sid: string, v: string) => void;
    onLabel: (sk: string, rid: string, label: string) => void;
    onAddCustom: (sk: string) => void;
    onAddDorm: () => void;
}
const SectorBlock: React.FC<SectorBlockProps> = React.memo(({
    sector, onToggle, onToggleSub, onArea, onSubArea, onLabel, onAddCustom, onAddDorm,
}) => {
    const count = sector.rooms.reduce((n, r) =>
        n + (r._included ? 1 : 0) + (r.subRooms ?? []).filter(sr => sr._included).length, 0);

    return (
        <div className="border-b border-gray-100 last:border-b-0">
            {/* Setor header */}
            <div className="flex items-center gap-2 px-5 pt-3 pb-1.5">
                <span className="text-[10px] font-bold text-gray-400 tracking-widest">{sector.label}</span>
                {count > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-primary-100 text-primary-700">{count}</span>
                )}
            </div>
            {/* Rooms */}
            <div className="px-3 pb-1 space-y-0.5">
                {sector.rooms.map(room => (
                    <RoomRow key={room.id} room={room} sk={sector.sectorKey}
                        onToggle={onToggle} onToggleSub={onToggleSub}
                        onArea={onArea} onSubArea={onSubArea} onLabel={onLabel} />
                ))}
            </div>
            {/* Setor footer */}
            <div className="px-5 pb-3 pt-1.5 flex items-center gap-3 flex-wrap">
                {sector.sectorKey === 'privativo' && (
                    <button onClick={onAddDorm}
                        className="flex items-center gap-1.5 text-xs font-semibold text-primary-600 border border-primary-200 bg-primary-50 hover:bg-primary-100 px-3 py-1.5 rounded-lg transition-colors">
                        <BedDouble size={13} />
                        Adicionar Dormitório
                    </button>
                )}
                <button onClick={() => onAddCustom(sector.sectorKey)}
                    className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-600 transition-colors py-1">
                    <Plus size={12} />
                    Novo Ambiente
                </button>
            </div>
        </div>
    );
});

// ============================================================================
// MAIN COMPONENT
// ============================================================================
interface ProposalBriefingCardProps {
    projectId: string;
}

const ProposalBriefingCard: React.FC<ProposalBriefingCardProps> = ({ projectId }) => {
    // Estado inicializado de forma 100% síncrona — o load do BD substitui se houver rascunho salvo
    const [draft, setDraft] = useState<BriefingDraftSector[]>(generateSmartDraft);
    const [circulationRate, setCirculationRate] = useState<number | ''>(DEFAULT_CIRCULATION_PCT);
    const [masonryRate, setMasonryRate] = useState<number | ''>(DEFAULT_WALLS_PCT);

    // ── Fase 3: estados de persistência ─────────────────────────────────────
    const [isSaving, setIsSaving] = useState(false);
    const [isLoadingDraft, setIsLoadingDraft] = useState(true);
    const [saveStatus, setSaveStatus] = useState<'idle' | 'success' | 'error'>('idle');
    // Item 284 (acerto 3b): a leitura do rascunho falhou — aviso com "Tentar de novo" e sem salvar (antes caía no
    // rascunho virgem e "Salvar Rascunho" gravava ele, com as taxas padrão, por cima do salvo)
    const [loadFailed, setLoadFailed] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);

    // ── Fase 3: Load do rascunho no mount (project_proposals.briefing_draft) ─
    useEffect(() => {
        if (!projectId) { setIsLoadingDraft(false); return; }
        let cancelled = false;
        setIsLoadingDraft(true);
        setLoadFailed(false);

        (async () => {
            try {
                const { data, error } = await proposalService.getBriefingDraftState(projectId);

                if (cancelled) return;
                if (error) {
                    console.error('❌ ProposalBriefingCard: leitura do rascunho falhou:', error);
                    setLoadFailed(true);
                    return;
                }

                // ── REGRA DE OURO: bifurcação lógica ──────────────────────────────────
                if (data?.briefing_draft && Array.isArray(data.briefing_draft) && data.briefing_draft.length > 0) {
                    // CAMINHO A — Draft salvo encontrado: respeitar o histórico, nunca reaplicar máscara
                    // Item 272.16: as taxas gravadas voltam com o rascunho (antes voltavam sempre a 15/5)
                    const saved = data.briefing_draft as BriefingDraftSector[];
                    const rates = readDraftRates(saved);
                    setCirculationRate(rates.circulationPct);
                    setMasonryRate(rates.wallsPct);
                    setDraft(stripRatesSector(saved));
                } else {
                    // CAMINHO B — Rascunho virgem: gerar smart draft e aplicar máscara do template.
                    // Etapa 9 da migração de templates de briefing (ver tramo_roadmap.md, Item
                    // "6 (briefing_templates)", e tramo_db_changelog.md, Item 139) — antes lia de
                    // loadFullBriefingTemplate() (localStorage/fallback hardcoded, podia ficar
                    // desatualizado assim que alguém editasse o template pelo editor migrado em
                    // Briefings.tsx). Agora busca do banco via templateService.getTemplateById(),
                    // sempre refletindo a edição real mais recente.
                    const templateId: string = data?.briefing_template_id ?? '';

                    if (templateId) {
                        const result = await templateService.getTemplateById(templateId);
                        if (cancelled) return;

                        if (result.success && result.data) {
                            setDraft(applyTemplateMask(generateSmartDraft(), result.data) as BriefingDraftSector[]);
                        } else {
                            // Template não encontrado (id inválido, ou excluído entre o Momento
                            // Zero e agora) — mesmo fallback seguro de antes: smart draft completo,
                            // sem máscara nenhuma. Não trava a tela, só loga.
                            console.error('❌ ProposalBriefingCard: Template não encontrado no banco:', templateId, result.error);
                            setDraft(generateSmartDraft());
                        }
                    } else {
                        // Nenhum template escolhido no Momento Zero — smart draft completo.
                        setDraft(generateSmartDraft());
                    }
                }
            } catch (err) {
                console.error('❌ ProposalBriefingCard: leitura do rascunho falhou:', err);
                if (!cancelled) setLoadFailed(true);
            } finally {
                if (!cancelled) setIsLoadingDraft(false);
            }
        })();

        return () => { cancelled = true; };
    }, [projectId, reloadKey]);


    // ── Fase 3: Save manual com Upsert Lógico (Insert ou Update) ────────────
    // REGRA: nunca usar somente .update() — um UPDATE devolve sucesso mesmo alterando 0 linhas.
    const handleSaveDraft = async () => {
        if (!projectId || isLoadingDraft || loadFailed) return;
        setIsSaving(true);
        setSaveStatus('idle');
        try {
            // 1. Verifica se já existe uma linha para este projeto
            const { data: existing, error: fetchError } = await proposalService.getBriefingDraftState(projectId);

            if (fetchError) throw fetchError;

            // Item 272.16: as taxas vão junto com o rascunho — o zíper usa as mesmas no briefing
            const draftToSave = withRatesSector(draft, {
                circulationPct: typeof circulationRate === 'number' ? circulationRate : DEFAULT_CIRCULATION_PCT,
                wallsPct: typeof masonryRate === 'number' ? masonryRate : DEFAULT_WALLS_PCT,
            });
            if (existing) {
                // 2a. Linha existe → UPDATE seguro pelo id da proposta
                const { error: updateError } = await proposalService.updateBriefingDraftRaw(existing.id, draftToSave, projectId);
                if (updateError) throw updateError;
            } else {
                // 2b. Linha não existe → INSERT criando a proposta
                const { error: insertError } = await proposalService.insertBriefingDraftRaw(projectId, draftToSave);
                if (insertError) throw insertError;
            }

            setSaveStatus('success');
            setTimeout(() => setSaveStatus('idle'), 3000);
        } catch (err) {
            console.error('[ERRO_SAVE] Falha ao salvar rascunho:', err);
            setSaveStatus('error');
            setTimeout(() => setSaveStatus('idle'), 3000);
        } finally {
            setIsSaving(false);
        }
    };

    // ── Cálculos inline no render (zero useEffect) ────────────────────────────
    const netArea = draft.reduce((total, s) =>
        total + s.rooms.reduce((sum, r) => {
            const root = r._included && typeof r.area === 'number' ? r.area : 0;
            const subs = (r.subRooms ?? [])
                .filter(sr => sr._included && typeof sr.area === 'number')
                .reduce((a, sr) => a + (sr.area as number), 0);
            return sum + root + subs;
        }, 0), 0);

    const cr = typeof circulationRate === 'number' ? circulationRate : 0;
    const mr = typeof masonryRate === 'number' ? masonryRate : 0;
    // Item 272.16: regra única em cascata — soma × (1 + circulação) × (1 + paredes) (utils/areaTotal.ts)
    const grossArea = computeGrossArea(netArea, cr, mr);

    const totalIncluded = draft.reduce((n, s) =>
        n + s.rooms.reduce((m, r) =>
            m + (r._included ? 1 : 0) + (r.subRooms ?? []).filter(sr => sr._included).length, 0), 0);

    // ── Handlers ─────────────────────────────────────────────────────────────
    const hToggle = (sk: string, rid: string) => setDraft(p => toggleRoom(p, sk, rid));
    const hToggleSub = (sk: string, rid: string, sid: string) => setDraft(p => toggleSub(p, sk, rid, sid));
    const hArea = (sk: string, rid: string, v: string) => setDraft(p => setRoomArea(p, sk, rid, v === '' ? '' : parseFloat(v)));
    const hSubArea = (sk: string, rid: string, sid: string, v: string) => setDraft(p => setSubArea(p, sk, rid, sid, v === '' ? '' : parseFloat(v)));
    const hLabel = (sk: string, rid: string, label: string) => setDraft(p => setRoomLabel(p, sk, rid, label));
    const hAddCustom = (sk: string) => setDraft(p => addCustom(p, sk));
    const hAddDorm = () => setDraft(p => addDormitorio(p));
    const hSave = () => { void handleSaveDraft(); };

    return (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col">

            {/* Header */}
            <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3 flex-shrink-0">
                <Ruler size={16} className="text-gray-400 flex-shrink-0" />
                <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider">Pré-dimensionamento</h3>
                <span className="ml-auto text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 border border-amber-200 flex-shrink-0">
                    Rascunho
                </span>
            </div>

            {loadFailed && (
                <div className="px-5 pt-4">
                    <LoadErrorBanner what="o rascunho salvo" onRetry={() => setReloadKey(k => k + 1)} />
                </div>
            )}

            {/* Setores — bloqueio visual durante load para evitar edição prematura (Item 284, acerto 3b: e se a leitura falhou) */}
            <div className={`flex-1 overflow-y-auto transition-opacity ${isLoadingDraft || loadFailed ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
                {draft.map(sector => (
                    <SectorBlock key={sector.sectorKey} sector={sector}
                        onToggle={hToggle} onToggleSub={hToggleSub}
                        onArea={hArea} onSubArea={hSubArea} onLabel={hLabel}
                        onAddCustom={hAddCustom} onAddDorm={hAddDorm} />
                ))}
            </div>

            {/* Rodapé — Resumo + Taxas + Salvar */}
            <div className="border-t border-gray-100 bg-gray-50/70 px-5 py-4 rounded-b-xl space-y-3 flex-shrink-0">
                <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Resumo de Áreas</p>

                {totalIncluded === 0 ? (
                    <p className="text-xs text-gray-400 italic">Selecione ambientes acima para calcular.</p>
                ) : (
                    <div className="grid grid-cols-2 gap-3">
                        <div className="bg-white rounded-lg border border-gray-200 px-3 py-2.5">
                            <p className="text-[10px] text-gray-400 uppercase tracking-wide mb-0.5">Área Útil</p>
                            <p className="text-lg font-bold text-gray-800">
                                {netArea.toFixed(1)}<span className="text-xs font-normal text-gray-400 ml-0.5">m²</span>
                            </p>
                            <p className="text-[10px] text-gray-400">{totalIncluded} ambiente{totalIncluded !== 1 ? 's' : ''}</p>
                        </div>
                        <div className="bg-white rounded-lg border border-primary-200 px-3 py-2.5">
                            <p className="text-[10px] text-primary-500 uppercase tracking-wide mb-0.5">Área Bruta Est.</p>
                            <p className="text-lg font-bold text-primary-700">
                                {grossArea.toFixed(1)}<span className="text-xs font-normal text-primary-400 ml-0.5">m²</span>
                            </p>
                            <p className="text-[10px] text-gray-400">circulação e paredes em cascata</p>
                        </div>
                    </div>
                )}
                {/* Item 272.16: a conta por extenso — a mesma frase do briefing, da leitura e da impressão */}
                {totalIncluded > 0 && (
                    <p className="text-[11px] text-gray-500">{formatAreaComposition(netArea, cr, mr)}</p>
                )}

                {/* Taxas editáveis */}
                <div className="flex items-center gap-4 flex-wrap">
                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Taxas:</span>
                    <label className="flex items-center gap-1.5 text-xs text-gray-500">
                        Circulação
                        <div className="flex items-center gap-0.5">
                            <button onClick={() => setCirculationRate(v => typeof v === 'number' ? Math.max(0, v - 1) : 0)}
                                className="w-5 h-5 rounded border border-gray-200 flex items-center justify-center hover:bg-gray-100 text-gray-400">
                                <Minus size={9} />
                            </button>
                            <input type="number" min={0} max={50} value={circulationRate}
                                onChange={e => setCirculationRate(e.target.value === '' ? '' : parseFloat(e.target.value))}
                                className="w-10 text-xs text-center border border-gray-200 rounded px-1 py-0.5 focus:outline-none focus:ring-1 focus:ring-primary-400 bg-white" />
                            <button onClick={() => setCirculationRate(v => typeof v === 'number' ? Math.min(50, v + 1) : 1)}
                                className="w-5 h-5 rounded border border-gray-200 flex items-center justify-center hover:bg-gray-100 text-gray-400">
                                <Plus size={9} />
                            </button>
                        </div>
                        <span className="text-gray-400">%</span>
                    </label>
                    <label className="flex items-center gap-1.5 text-xs text-gray-500">
                        Paredes
                        <div className="flex items-center gap-0.5">
                            <button onClick={() => setMasonryRate(v => typeof v === 'number' ? Math.max(0, v - 1) : 0)}
                                className="w-5 h-5 rounded border border-gray-200 flex items-center justify-center hover:bg-gray-100 text-gray-400">
                                <Minus size={9} />
                            </button>
                            <input type="number" min={0} max={20} value={masonryRate}
                                onChange={e => setMasonryRate(e.target.value === '' ? '' : parseFloat(e.target.value))}
                                className="w-10 text-xs text-center border border-gray-200 rounded px-1 py-0.5 focus:outline-none focus:ring-1 focus:ring-primary-400 bg-white" />
                            <button onClick={() => setMasonryRate(v => typeof v === 'number' ? Math.min(20, v + 1) : 1)}
                                className="w-5 h-5 rounded border border-gray-200 flex items-center justify-center hover:bg-gray-100 text-gray-400">
                                <Plus size={9} />
                            </button>
                        </div>
                        <span className="text-gray-400">%</span>
                    </label>
                </div>

                {/* Feedback de save */}
                {saveStatus === 'success' && (
                    <div className="flex items-center gap-2 text-xs text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2">
                        <Check size={13} className="flex-shrink-0" />
                        Rascunho salvo com sucesso!
                    </div>
                )}
                {saveStatus === 'error' && (
                    <div className="flex items-center gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                        <AlertCircle size={13} className="flex-shrink-0" />
                        Erro ao salvar. Tente novamente.
                    </div>
                )}

                <button
                    onClick={hSave}
                    disabled={isSaving || isLoadingDraft || loadFailed}
                    className="w-full flex items-center justify-center gap-2 py-2.5 bg-primary-600 hover:bg-primary-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-bold rounded-xl transition-colors shadow-sm"
                >
                    {isSaving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                    {isSaving ? 'Salvando...' : 'Salvar Rascunho'}
                </button>
            </div>
        </div>
    );
};

export default ProposalBriefingCard;
