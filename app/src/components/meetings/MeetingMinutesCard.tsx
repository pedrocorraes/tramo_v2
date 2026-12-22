import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSearchParamsKeepingOrigin } from '../../hooks/useBackNavigation.ts';
import { Plus, FileText, Calendar, Trash2, X, Edit3, Eye, Lock, Loader2, History } from 'lucide-react';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { useDraft } from '../../hooks/useDraft.ts';
import { localISODate, storedDayISO, formatStoredDay } from '../../utils/dateOnly.ts';
import { draftKey, draftKeyPrefix, findDraftKeys, removeDraft } from '../../utils/drafts.ts';
import DraftRecoveredBanner from '../ui/DraftRecoveredBanner.tsx';
import UnsavedChangesModal from '../ui/UnsavedChangesModal.tsx';
import { systemDialogs } from '../../utils/systemDialogs.ts';
import type { MeetingFields, MeetingMinute, MeetingMinutesAccess, MeetingMinutesSource } from '../../types/meetings.ts';

// ============================================================================
// MeetingMinutesCard — o card "Atas de Reunião" (a lista, a leitura, a escrita com rascunho no aparelho, "Salvar sem
// fechar"). Saiu do ProjectMeetingMinutes (Item 270/284) para servir também às atas dos setores do Escritório (pedido do
// Pedro, 12/11/2026 — protótipo). Quem usa diz de onde vêm as atas (source), quem pode o quê (access) e onde guardar o
// rascunho (draftScope). O card não lê o banco: o source é um service (ou, no protótipo, a memória).
// ============================================================================

interface MeetingMinutesCardProps {
    /** precisa ser estável (useMemo): trocar o source recarrega a lista */
    source: MeetingMinutesSource;
    access: MeetingMinutesAccess;
    /** as partes da chave do rascunho, depois da pessoa — ex.: ['ata', projectId]; a ata (ou "nova") vem no fim */
    draftScope: string[];
    /** o parâmetro do endereço da ata aberta (reabre ao recarregar); null = não vai para o endereço */
    urlParam?: string | null;
    title?: string;
    /** ao lado do título (uma etiqueta, se precisar) */
    badge?: React.ReactNode;
    className?: string;
    id?: string;
    /** a lista carregada (ex.: para mostrar quantas atas há fora do card) */
    onLoaded?: (meetings: MeetingMinute[]) => void;
}

// Item 271.24 (Item 270, futuro): a leitura da ata passa pelo editor em modo leitura (o Quill só monta os formatos
// que conhece), como no portal (MeetingReadModal) — sem HTML direto na página
const READ_ONLY_MODULES = { toolbar: false };

// Item 284.2 — a ata aberta para escrever fica na URL (?ata=nova ou ?ata=<id>): se a página recarregar (o Safari do
// iPhone descarta a aba em segundo plano), ela reabre sozinha, com o rascunho guardado no aparelho (urlParam, padrão "ata")

type AtaFields = MeetingFields;

// O editor guarda o vazio como "<p><br></p>" — conta como vazio
const normalizeAtaContent = (html: string): string =>
    !html || (html.replace(/<[^>]*>/g, '').trim() === '' && !/<img/i.test(html)) ? '' : html;

const MeetingMinutesCard: React.FC<MeetingMinutesCardProps> = ({
    source, access, draftScope, urlParam = 'ata', title: cardTitle = 'Atas de Reunião', badge, className = 'mt-6', id: anchorId, onLoaded,
}) => {
    const { canCreate: canCreateMeeting, canEdit: canEditMeeting, canDelete: canDeleteMeeting, isLoading: accessLoading } = access;
    const ATA_PARAM = urlParam;
    const draftScopeKey = draftScope.join(':');
    const isReadOnly = !canCreateMeeting;
    const { user } = useAuth();
    const [searchParams, setSearchParams] = useSearchParamsKeepingOrigin(); // Item 304: a ata no endereço não apaga a origem
    const navigate = useNavigate();
    const ataParam = ATA_PARAM ? searchParams.get(ATA_PARAM) : null;

    const [meetings, setMeetings] = useState<MeetingMinute[]>([]);
    const [meetingsLoaded, setMeetingsLoaded] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [loading, setLoading] = useState(false);

    // Estados do Formulário
    const [currentId, setCurrentId] = useState<string | null>(null);
    const [currentCreatedBy, setCurrentCreatedBy] = useState<string | null>(null);
    const [title, setTitle] = useState('');
    // Item 283.3: o dia da ata é o dia LOCAL (toISOString era o dia em UTC — depois das 21h sugeria amanhã)
    const [date, setDate] = useState(localISODate());
    const [content, setContent] = useState('');
    const [isViewMode, setIsViewMode] = useState(false);

    // Item 284.2 — rascunho no aparelho. `baseline` = o que está salvo (ou a ata em branco); `touched` = a pessoa mexeu
    // (o editor reescreve o HTML sozinho ao abrir — isso não conta como mudança).
    const [baseline, setBaseline] = useState<AtaFields>(() => ({ title: '', date: localISODate(), content: '' }));
    const [touched, setTouched] = useState(false);
    const [confirmClose, setConfirmClose] = useState(false);
    // Item 284 (acerto 2): "Salvar sem fechar" — a hora da última gravação nesta janela
    const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
    const [draftHint, setDraftHint] = useState<{ ataId: string; label: string } | null>(null);
    const pushedParamRef = useRef(false); // a ata entrou no histórico (?ata=…) por um clique daqui — fechar volta uma casa

    // Configuração do Editor (Memorizada para evitar re-render)
    const modules = useMemo(() => ({
        toolbar: [
            [{ 'header': [1, 2, 3, false] }],
            ['bold', 'italic', 'underline', 'strike'],
            [{ 'list': 'ordered' }, { 'list': 'bullet' }],
            ['clean']
        ],
    }), []);

    useEffect(() => {
        loadMeetings();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [source]);

    const loadMeetings = async () => {
        const res = await source.list();
        if (res.success && res.data) { setMeetings(res.data); onLoaded?.(res.data); }
        else console.error('Erro ao carregar atas:', res.error);
        setMeetingsLoaded(true);
    };

    // ata nova: quem cria; ata aberta: quem pode mudar aquela ata
    const canEditCurrent = currentId ? canEditMeeting(currentCreatedBy) : canCreateMeeting;
    const editing = isModalOpen && !isViewMode && canEditCurrent;

    const fields: AtaFields = { title, date, content: normalizeAtaContent(content) };
    const draft = useDraft<AtaFields>({
        key: editing && user ? draftKey(user.id, ...draftScope, currentId || 'nova') : null,
        value: touched ? fields : baseline,
        baseline,
    });
    const isDirty = editing && draft.isDirty;

    // refs para os efeitos da URL (o "voltar" do navegador)
    const isModalOpenRef = useRef(isModalOpen);
    isModalOpenRef.current = isModalOpen;
    const isViewModeRef = useRef(isViewMode);
    isViewModeRef.current = isViewMode;
    const isDirtyRef = useRef(isDirty);
    isDirtyRef.current = isDirty;

    const setAtaParam = useCallback((value: string | null, push: boolean) => {
        if (!ATA_PARAM) return;
        setSearchParams(prev => {
            const next = new URLSearchParams(prev);
            if (value) next.set(ATA_PARAM, value);
            else next.delete(ATA_PARAM);
            return next;
        }, { replace: !push });
    }, [setSearchParams, ATA_PARAM]);

    // Abre a ata para escrever (nova ou existente). viaUrl = a página recarregou com a ata aberta (o ?ata= já está lá).
    const openForm = (meeting: MeetingMinute | null, viaUrl = false) => {
        const saved: AtaFields = meeting
            ? { title: meeting.title, date: storedDayISO(meeting.date), content: normalizeAtaContent(meeting.content || '') }
            : { title: '', date: localISODate(), content: '' };
        setCurrentId(meeting ? meeting.id : null);
        setCurrentCreatedBy(meeting ? meeting.created_by : null);
        setTitle(saved.title);
        setDate(saved.date);
        setContent(meeting ? meeting.content : '');
        setBaseline(saved);
        setTouched(false);
        setIsViewMode(false);
        setConfirmClose(false);
        setLastSavedAt(null);
        setIsModalOpen(true);
        if (viaUrl) {
            pushedParamRef.current = false;
        } else {
            setAtaParam(meeting ? meeting.id : 'nova', true);
            pushedParamRef.current = true;
        }
    };

    const handleOpenCreate = () => {
        if (isReadOnly) return;
        openForm(null);
    };

    const handleOpenEdit = (meeting: MeetingMinute) => {
        if (!canEditMeeting(meeting.created_by)) return;
        openForm(meeting);
    };

    const handleOpenView = (meeting: MeetingMinute) => {
        setCurrentId(meeting.id);
        setCurrentCreatedBy(meeting.created_by);
        setTitle(meeting.title);
        setDate(storedDayISO(meeting.date));
        setContent(meeting.content);
        setTouched(false);
        setConfirmClose(false);
        setLastSavedAt(null);
        setIsViewMode(true);
        setIsModalOpen(true);
    };

    // "Editar" dentro da leitura: passa a escrever (com rascunho e ?ata= na URL)
    const startEditFromView = () => {
        setBaseline({ title, date, content: normalizeAtaContent(content) });
        setTouched(false);
        setIsViewMode(false);
        if (currentId) {
            setAtaParam(currentId, true);
            pushedParamRef.current = true;
        }
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setConfirmClose(false);
        setTouched(false);
        if (ATA_PARAM && new URLSearchParams(window.location.search).get(ATA_PARAM)) {
            if (pushedParamRef.current) {
                pushedParamRef.current = false;
                navigate(-1); // tira o ?ata= que o clique tinha posto no histórico
            } else {
                setAtaParam(null, false);
            }
        }
    };

    // ✕ e Cancelar: com texto não salvo, pergunta antes
    const requestClose = () => {
        if (isDirty) setConfirmClose(true);
        else closeModal();
    };

    const discardAndClose = () => {
        draft.clear();
        closeModal();
    };

    // Item 284.2: a página recarregou com a ata aberta (o Safari descartou a aba, puxar para recarregar, F5) — reabre
    // a mesma ata; o rascunho guardado aparece como "Recuperamos…"
    const reopenCheckedRef = useRef(false);
    useEffect(() => {
        if (reopenCheckedRef.current || !meetingsLoaded || accessLoading) return;
        reopenCheckedRef.current = true;
        const param = ATA_PARAM ? new URLSearchParams(window.location.search).get(ATA_PARAM) : null;
        if (!param || isModalOpenRef.current) return;
        if (param === 'nova') {
            if (!isReadOnly) openForm(null, true);
            else setAtaParam(null, false);
            return;
        }
        const meeting = meetings.find(m => m.id === param);
        if (meeting && canEditMeeting(meeting.created_by)) openForm(meeting, true);
        else setAtaParam(null, false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [meetingsLoaded, accessLoading]);

    // Item 284.2: "voltar" (gesto do iPhone, botão do navegador) com a ata aberta — com texto não salvo, a ata fica e
    // pergunta (o ?ata= volta para o histórico); sem mudança, só fecha
    const lastAtaParamRef = useRef(ataParam);
    useEffect(() => {
        const previous = lastAtaParamRef.current;
        lastAtaParamRef.current = ataParam;
        if (ataParam || !previous) return;
        if (!isModalOpenRef.current || isViewModeRef.current) return;
        if (isDirtyRef.current) {
            setAtaParam(previous, true);
            pushedParamRef.current = true;
            setConfirmClose(true);
        } else {
            pushedParamRef.current = false;
            setIsModalOpen(false);
            setTouched(false);
        }
    }, [ataParam, setAtaParam]);

    // Item 284.2: rascunho de ata guardado neste aparelho para este projeto (janela fechada) — aviso com "Abrir"
    useEffect(() => {
        if (isModalOpen || !user || !meetingsLoaded) return;
        const keys = findDraftKeys(draftKeyPrefix(user.id, ...draftScope));
        const found = keys
            .map(k => k.slice(k.lastIndexOf(':') + 1))
            .map(ataId => {
                if (ataId === 'nova') return canCreateMeeting ? { ataId, label: 'uma ata nova' } : null;
                const meeting = meetings.find(m => m.id === ataId);
                return meeting && canEditMeeting(meeting.created_by) ? { ataId, label: `a ata "${meeting.title}"` } : null;
            })
            .find(Boolean) || null;
        setDraftHint(found);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isModalOpen, user, meetingsLoaded, meetings, draftScopeKey, canCreateMeeting, canEditMeeting]);

    const openDraftHint = () => {
        if (!draftHint) return;
        if (draftHint.ataId === 'nova') handleOpenCreate();
        else {
            const meeting = meetings.find(m => m.id === draftHint.ataId);
            if (meeting) handleOpenEdit(meeting);
        }
    };

    const applyRecoveredDraft = () => {
        const value = draft.acceptRecovered();
        if (!value) return;
        setTitle(value.title);
        setDate(value.date);
        setContent(value.content);
        setTouched(true);
    };

    const handleSave = async () => {
        if (!canEditCurrent) return;

        if (!title.trim()) return void systemDialogs.alert('Dê um título para a ata.');
        setLoading(true);

        const res = await source.save(currentId, { title, date, content });
        setLoading(false);
        if (!res.success) {
            // o texto continua na tela e no aparelho (Item 284.2: sem conexão, a mensagem diz isso)
            setConfirmClose(false);
            void systemDialogs.alert(res.error || 'Erro ao salvar a ata.');
            return;
        }
        draft.clear();
        await loadMeetings();
        closeModal();
    };

    // Item 284 (acerto 2): grava e a janela continua aberta para seguir escrevendo. A primeira gravação de uma ata nova a
    // transforma em ata existente (as seguintes alteram a mesma); o rascunho do aparelho é limpo a cada gravação.
    const handleSaveKeepOpen = async () => {
        if (!canEditCurrent || loading) return;
        if (!title.trim()) return void systemDialogs.alert('Dê um título para a ata.');
        setLoading(true);
        const res = await source.save(currentId, { title, date, content });
        setLoading(false);
        if (!res.success) {
            void systemDialogs.alert(res.error || 'Erro ao salvar a ata.');
            return;
        }
        draft.clear();
        if (!currentId && res.id) {
            setCurrentId(res.id);
            setCurrentCreatedBy(user?.id ?? null);
            setAtaParam(res.id, false); // ?ata=nova → ?ata=<id>: se a página recarregar, reabre esta mesma ata
        }
        setBaseline({ title, date, content: normalizeAtaContent(content) });
        setTouched(false);
        setLastSavedAt(new Date());
        void loadMeetings();
    };

    const handleDelete = async (id: string) => {
        const meeting = meetings.find(m => m.id === id);
        if (!meeting || !canDeleteMeeting) return;
        if (!(await systemDialogs.confirm('Excluir esta ata?', { danger: true, confirmLabel: 'Excluir' }))) return;
        const res = await source.remove(id);
        if (!res.success) void systemDialogs.alert(res.error || 'Erro ao excluir a ata.');
        else if (user) removeDraft(draftKey(user.id, ...draftScope, id));
        loadMeetings();
    };

    return (
        <div id={anchorId} className={`bg-white rounded-xl shadow-sm border border-gray-200 p-6 animate-in fade-in slide-in-from-bottom-4 duration-500 ${className}`}>

            <div className="flex justify-between items-center mb-6">
                <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2">
                        <FileText className="text-primary-600" size={14} /> {cardTitle}
                    </h3>
                    {badge}
                </div>
                {!isReadOnly && (
                    <button
                        onClick={handleOpenCreate}
                        className="flex items-center gap-2 px-3 py-1.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors text-xs font-bold shadow-sm"
                    >
                        <Plus size={14} /> Nova Ata
                    </button>
                )}
            </div>

            {draftHint && (
                <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
                    <p className="flex items-start gap-2 text-sm text-amber-900">
                        <History size={16} className="mt-0.5 shrink-0 text-amber-700" />
                        <span>Há um rascunho de {draftHint.label} guardado neste aparelho, ainda não salvo.</span>
                    </p>
                    <button type="button" onClick={openDraftHint} className="self-end sm:self-auto shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700">
                        Abrir
                    </button>
                </div>
            )}

            <div className="flex flex-col space-y-3">
                {/* Item 270 (R2b): clicar no card (ou no título) abre a leitura; o olho, o lápis e a lixeira continuam */}
                {meetings.map(meeting => (
                    <div
                        key={meeting.id}
                        onClick={() => handleOpenView(meeting)}
                        className="bg-gray-50 border border-gray-100 rounded-xl p-4 hover:border-primary-200 hover:shadow-sm transition-all group relative w-full cursor-pointer"
                    >
                        <div className="flex justify-between items-start mb-2">
                            <div className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase">
                                <Calendar size={12} /> {formatStoredDay(meeting.date)}
                            </div>
                            <div className="flex gap-1" onClick={e => e.stopPropagation()}>
                                <button onClick={() => handleOpenView(meeting)} className="p-1 hover:bg-white text-gray-400 hover:text-primary-600 rounded transition-colors" title="Visualizar">
                                    <Eye size={14} />
                                </button>
                                {(canEditMeeting(meeting.created_by) || canDeleteMeeting) && (
                                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                        {canEditMeeting(meeting.created_by) && <button onClick={() => handleOpenEdit(meeting)} className="p-1 hover:bg-white text-primary-400 hover:text-primary-600 rounded transition-colors" title="Editar"><Edit3 size={14} /></button>}
                                        {canDeleteMeeting && <button onClick={() => handleDelete(meeting.id)} className="p-1 hover:bg-white text-red-400 hover:text-red-600 rounded transition-colors" title="Excluir"><Trash2 size={14} /></button>}
                                    </div>
                                )}
                            </div>
                        </div>

                        <h4 className="font-bold text-gray-800 mb-1 text-sm group-hover:text-primary-600">
                            {meeting.title}
                        </h4>

                        <div className="text-xs text-gray-500 line-clamp-2">
                            {/* Renderiza texto puro para preview, removendo HTML */}
                            {meeting.content?.replace(/<[^>]+>/g, ' ').substring(0, 150) || 'Sem conteúdo...'}
                        </div>
                    </div>
                ))}

                {meetings.length === 0 && (
                    <div className="py-8 text-center text-gray-400 border border-dashed border-gray-200 rounded-xl bg-gray-50/50">
                        <p className="text-xs">Nenhuma ata registrada.</p>
                    </div>
                )}
            </div>

            {isModalOpen && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white w-full max-w-4xl h-[85vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                            <div className="flex items-center gap-2 text-gray-800 font-bold text-lg">
                                <FileText size={20} className="text-primary-600" />
                                {isViewMode ? 'Visualizar Ata' : (currentId ? 'Editar Ata' : 'Nova Ata')}
                                {!canEditCurrent && <span className="ml-2 bg-orange-100 text-orange-700 text-xs px-2 py-0.5 rounded-full font-normal border border-orange-200 flex items-center gap-1"><Lock size={10} /> Leitura</span>}
                            </div>
                            <div className="flex items-center gap-2">
                                {isViewMode && canEditCurrent && (
                                    <button onClick={startEditFromView} className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-primary-600 bg-primary-50 hover:bg-primary-100 rounded-lg transition-colors">
                                        <Edit3 size={14} /> Editar
                                    </button>
                                )}
                                <button onClick={isViewMode ? closeModal : requestClose} aria-label="Fechar" className="p-2 hover:bg-gray-200 rounded-full text-gray-500"><X size={20} /></button>
                            </div>
                        </div>

                        <div className="flex-1 overflow-hidden flex flex-col p-4 sm:p-6 space-y-4">
                            {editing && draft.recovered && (
                                <DraftRecoveredBanner
                                    className="shrink-0"
                                    savedAt={draft.recovered.savedAt}
                                    onUse={applyRecoveredDraft}
                                    onDiscard={draft.discardRecovered}
                                />
                            )}
                            {/* Item 283.7: no celular Título e Data um embaixo do outro — o campo de data do iPhone tem largura
                                mínima própria e vazava da janela na coluna estreita */}
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4 shrink-0">
                                <div className="sm:col-span-2">
                                    <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Título</label>
                                    {isViewMode || !canEditCurrent ?
                                        <h2 className="text-lg font-bold text-gray-900">{title}</h2> :
                                        <input type="text" value={title} onChange={e => { setTitle(e.target.value); setTouched(true); }} className="w-full p-2 border border-gray-300 rounded-lg outline-none focus:border-primary-500" placeholder="Título da reunião" />
                                    }
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Data</label>
                                    {isViewMode || !canEditCurrent ?
                                        <div className="text-sm text-gray-700 font-medium flex items-center gap-2"><Calendar size={14} className="text-gray-400" />{formatStoredDay(date)}</div> :
                                        <input type="date" value={date} onChange={e => { setDate(e.target.value); setTouched(true); }} className="w-full p-2 border border-gray-300 rounded-lg outline-none focus:border-primary-500" />
                                    }
                                </div>
                            </div>

                            <div className="flex-1 flex flex-col min-h-0">
                                <label className="block text-xs font-bold text-gray-400 uppercase mb-2">Conteúdo</label>
                                {isViewMode || !canEditCurrent ? (
                                    <div className="flex-1 bg-gray-50 rounded-xl border border-gray-100 text-gray-700 overflow-y-auto text-sm leading-relaxed [&_.ql-container]:!border-0 [&_.ql-container]:!text-sm [&_.ql-editor]:p-6">
                                        {content ? (
                                            <ReactQuill theme="snow" value={content} readOnly modules={READ_ONLY_MODULES} />
                                        ) : (
                                            <p className="p-6 text-sm text-gray-400 italic">Sem conteúdo.</p>
                                        )}
                                    </div>
                                ) : (
                                    <div className="flex-1 overflow-hidden flex flex-col rounded-lg border border-gray-300">
                                        {/* KEY força o componente a remontar quando muda de modo, evitando problemas de estado */}
                                        <ReactQuill
                                            key={isViewMode ? 'view' : 'edit'}
                                            theme="snow"
                                            value={content}
                                            onChange={(html, _delta, source) => {
                                                setContent(html);
                                                // só a digitação da pessoa conta como mudança (o editor reescreve o HTML ao abrir)
                                                if (source === 'user') setTouched(true);
                                            }}
                                            modules={modules}
                                            className="h-full flex flex-col [&>.ql-container]:flex-1 [&>.ql-container]:overflow-y-auto [&>.ql-container]:text-base"
                                        />
                                    </div>
                                )}
                            </div>
                        </div>

                        {!isViewMode && canEditCurrent && (
                            <div className="px-4 sm:px-6 py-4 border-t border-gray-100 bg-gray-50 flex flex-wrap items-center justify-end gap-2 sm:gap-3 shrink-0">
                                {lastSavedAt && (
                                    <span className="basis-full sm:basis-auto sm:mr-auto text-xs text-gray-500" role="status">
                                        Salvo às {lastSavedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                        {isDirty ? ' · há alterações depois disso' : ''}
                                    </span>
                                )}
                                {/* no celular o Cancelar fica no ✕ do topo (faz o mesmo, inclusive a pergunta) — os dois "Salvar" cabem numa linha */}
                                <button onClick={requestClose} className="hidden sm:inline-flex px-4 py-2 text-gray-600 font-medium hover:bg-gray-200 rounded-lg text-sm">Cancelar</button>
                                <button
                                    onClick={handleSaveKeepOpen}
                                    disabled={loading}
                                    className="flex-1 sm:flex-none px-3 sm:px-4 py-2 border border-primary-200 bg-white text-primary-700 font-semibold rounded-lg hover:bg-primary-50 text-sm disabled:opacity-50"
                                >
                                    Salvar sem fechar
                                </button>
                                <button
                                    onClick={handleSave}
                                    disabled={loading}
                                    className="flex-1 sm:flex-none justify-center px-4 sm:px-6 py-2 bg-primary-600 text-white font-bold rounded-lg hover:bg-primary-700 flex items-center gap-2 text-sm disabled:opacity-50"
                                >
                                    {loading ? <Loader2 size={16} className="animate-spin" /> : 'Salvar'}
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Item 284.2: fechar (✕, Cancelar, voltar) com texto não salvo pergunta antes */}
            {isModalOpen && confirmClose && (
                <UnsavedChangesModal
                    message="Esta ata tem texto que ainda não foi salvo."
                    saving={loading}
                    onStay={() => setConfirmClose(false)}
                    onDiscard={discardAndClose}
                    onSave={handleSave}
                />
            )}
        </div>
    );
};

export default MeetingMinutesCard;