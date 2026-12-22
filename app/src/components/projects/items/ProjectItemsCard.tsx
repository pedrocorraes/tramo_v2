import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useSearchParamsKeepingOrigin } from '../../../hooks/useBackNavigation.ts';
import { Package, Plus, ExternalLink, Edit2, Trash2, Loader2, X, Upload, ChevronDown, ChevronUp, AlertTriangle, Scissors, Import, ImagePlus } from 'lucide-react';
import { projectItemService, ProjectItem } from '../../../services/projectItemService';
import { briefingService } from '../../../services/briefingService';
import { useTheme } from '../../../contexts/ThemeContext';
import { useProjectAccess } from '../../../hooks/useProjectAccess.ts';
import { extractStoragePath, resolveSignedUrl, resolveSignedUrls } from '../../../services/storageUrls';
import { systemDialogs } from '../../../utils/systemDialogs.ts';
import { DISPLAY_FAMILIES, familiaLabel } from '../../../utils/briefingItems.ts';
import { buildItemsView, filterViews, groupHeader, isFamilyFilter, itemPreviewLine, SEM_COMODO_KEY, type BriefingForItems, type FamilyFilter, type ItemView } from '../../../utils/projectItemsView.ts';
import { clearKitQtdManualInMap, replacePartInMap, setKitQtdManualInMap, setPartQtyInMap, syncIsOn, type ItensProjetoMap } from '../../../utils/itensProjeto.ts';
import { useAuth } from '../../../contexts/AuthContext.tsx';
import { briefingItemsSyncService, type ImportChoices, type ImportPreview } from '../../../services/briefingItemsSyncService.ts';
import { templateService } from '../../../services/templateService.ts';
import { kitFromBriefing, kitFromTemplate, type KitItem } from '../../../utils/kitBanheiro.ts';
import { acceptAttribute, acceptedTypesLabel, checkUploadFile } from '../../../utils/fileAcceptance.ts';
import { PROJECT_FILES_MAX_BYTES } from '../../../utils/projectFileTypes.ts';
import ProjectItemPreview from './ProjectItemPreview.tsx';

// ============================================================================
// ProjectItemsCard — "Eletros e mobiliário" (Item 302, Parte 7; antes "Eletrodomésticos e Mobiliário")
//
// Collaborative: BOTH Owner and Guest with role === 'client' can add/edit/delete.
// No isGuest restriction on mutations — this is intentional by design.
// Props:
//   projectId — the project UUID
//
// Item 302: o card lê também o briefing do projeto (um por projeto) e mostra os itens AGRUPADOS POR CÔMODO, fechados
// ("Cozinha · 8 itens · 2 já possui"), com o filtro por família no topo (Todos / Eletro / Mobiliário / Louças e metais),
// a família em cada item, o selo "Já possui", "do briefing" / "fora do briefing", o detalhe do briefing e o aviso
// "o briefing diz X, os itens somam Y" nos divididos. Os criados à mão ficam em "Sem cômodo" (só em "Todos" — o cômodo e
// a família deles são coluna do banco, com o Ralph). Sem briefing com a sincronia ligada (projeto sem briefing, briefing
// antigo, convidado construtor que não lê briefing): a lista corrida de sempre. A montagem é pura (utils/projectItemsView.ts).
//
// Etapa 6 da migração de leitura sem autenticação (Item 1 da auditoria de
// segurança) — ⚠️ primeira etapa com dado real (8 linhas hoje). 3 pontos de
// <img src> (thumbnail, pré-visualização — antes lightbox —, preview do modal) migrados pra signed URL,
// mesmo padrão de cache + onError + renovação proativa das Etapas 2/4.
//
// Item 302 (ajuste 9 dos testes do Pedro, 02/11/2026): VÁRIAS FOTOS por item (pasta <projeto>/itens/<item>/ no bucket,
// sem banco — projectItemService). No lápis, a grade de fotos: as que o item tem (listadas ao abrir, URL assinada em
// lote), as novas (prévia local "blob:", nunca passam por resolveSignedUrl) e o × em cada uma; a PRIMEIRA é a capa
// (`image_url`). Entram por "Adicionar fotos" (vários arquivos) ou colando uma imagem (Ctrl+V / Cmd+V) com o modal
// aberto. A janela do item mostra todas (ProjectItemPreview).
// ============================================================================

const BUCKET_NAME = 'project-files';

// Mesmos valores das Etapas 2/4 — expiresIn de resolveSignedUrl é 1h (storageUrls.ts).
const PROACTIVE_REFRESH_INTERVAL_MS = 50 * 60 * 1000;
const MAX_RETRY_ATTEMPTS = 2;

/** Item 302 (ajuste 9): uma foto no lápis — a que o item já tem (path do bucket) ou uma nova (arquivo + prévia local) */
type PhotoDraft = { kind: 'existing'; path: string; url?: string } | { kind: 'new'; file: File; preview: string };

/** Item 302 (ajuste 9): as imagens de um evento de colar (Ctrl+V / Cmd+V) — do site da loja, de um print… */
const imagesFromClipboard = (e: ClipboardEvent): File[] => {
    const dt = e.clipboardData;
    if (!dt) return [];
    const out: File[] = [];
    Array.from(dt.items || []).forEach((it) => {
        if (it.kind !== 'file' || !it.type.startsWith('image/')) return;
        const f = it.getAsFile();
        if (f) out.push(f);
    });
    if (out.length === 0) Array.from(dt.files || []).forEach((f) => { if (f.type.startsWith('image/')) out.push(f); });
    return out;
};

// Item 270 (R2b): link do item só vira link clicável se for http(s) — o campo é texto livre (inclusive do cliente do portal)
const safeHttpUrl = (url: string | null | undefined): string | null => {
    const trimmed = (url || '').trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : null;
};

interface Props {
    projectId: string;
}

interface FormState {
    name: string;
    dimensions: string;
    notes: string;
    linkUrl: string;
    /** Item 302 (ajuste 9): as fotos, na ordem — a primeira é a capa */
    photos: PhotoDraft[];
    /** as fotos que o item tinha ao abrir (paths, capa primeiro) — o service decide a capa nova por esta lista */
    existingPaths: string[];
    /** paths das fotos tiradas no lápis (saem do bucket ao salvar) */
    removed: string[];
    /** Item 302 (ajuste 6): a quantidade DESTA PARTE de um item dividido — ou, num item do kit, a quantidade dele (texto digitado; '' = não mexer) */
    qtd: string;
    /** item do kit com a quantidade à mão: "Voltar ao automático" escolhido (vale ao salvar) */
    qtdAuto: boolean;
}

const emptyForm = (): FormState => ({
    name: '',
    dimensions: '',
    notes: '',
    linkUrl: '',
    photos: [],
    existingPaths: [],
    removed: [],
    qtd: '',
    qtdAuto: false,
});

const revokeDrafts = (photos: PhotoDraft[]) => photos.forEach((p) => { if (p.kind === 'new') URL.revokeObjectURL(p.preview); });

/** a linha cinza do item: detalhe do briefing · do briefing / fora do briefing (com a divisão) · quantidade definida à mão (só a equipe vê) */
const briefingLine = (v: ItemView<ProjectItem>, manualHint: boolean): string => {
    if (v.chaves.length === 0) return '';
    const parts: string[] = [];
    if (v.detalhe) parts.push(v.detalhe);
    if (v.foraDoBriefing) parts.push('fora do briefing');
    else parts.push(v.divisaoTexto ? `do briefing: ${v.divisaoTexto}` : 'do briefing');
    if (manualHint && v.qtdManual) parts.push('quantidade definida à mão');
    return parts.join(' · ');
};

/** o nome com a quantidade ("Poltrona · 2 un.") */
const nameWithQty = (v: ItemView<ProjectItem>): string => (v.qtd > 1 ? `${v.item.name} · ${v.qtd} un.` : v.item.name);

interface RowProps {
    view: ItemView<ProjectItem>;
    url: string | undefined;
    agrupado: boolean;
    /** alterar (lápis): quem cadastrou o item ou a gestão */
    canEdit: boolean;
    /** Item 306 (Bloco 21): remover — só a gestão (o cliente do portal, os eletros que ele cadastrou) */
    canDelete: boolean;
    /** Item 302 (Parte 8): pode dividir este item (veio do briefing, uma chave só, quantidade ≥ 2 ou já dividido; quem pode gravar o briefing) */
    canDivide: boolean;
    /** Item 302 (ajuste 6): a quantidade desta parte se ajusta pelo lápis — a dica junto do aviso de soma */
    partsHint: boolean;
    /** a nota "quantidade definida à mão" (a equipe; o cliente do portal não vê) */
    manualHint: boolean;
    onPreview: () => void;
    onEdit: () => void;
    onDelete: () => void;
    onDivide: () => void;
    onImageError: () => void;
}

/** Uma linha do card (fora do componente principal — regra 3 do CLAUDE.md). */
const ItemRow: React.FC<RowProps> = ({ view, url, agrupado, canEdit, canDelete, canDivide, partsHint, manualHint, onPreview, onEdit, onDelete, onDivide, onImageError }) => {
    const { item } = view;
    const line = agrupado ? briefingLine(view, manualHint) : '';
    return (
        <div
            className="flex flex-row items-center p-3 gap-4 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors shadow-sm cursor-pointer"
            onClick={onPreview}
            title="Ver item"
            data-item-id={item.id}
        >
            {/* Col 1: Thumbnail */}
            <div className="w-16 h-16 flex-shrink-0 rounded-md border border-gray-200 overflow-hidden bg-gray-100 flex items-center justify-center">
                {item.image_url ? (
                    url ? (
                        <img src={url} alt={item.name} className="w-full h-full object-cover" onError={onImageError} />
                    ) : (
                        <Loader2 size={14} className="animate-spin text-gray-300" />
                    )
                ) : (
                    <Package size={22} className="text-gray-300" />
                )}
            </div>

            {/* Col 2: Data */}
            <div className="flex-1 min-w-0 flex flex-col justify-center">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <p className="text-sm font-semibold text-gray-900 truncate">{agrupado ? nameWithQty(view) : item.name}</p>
                    {agrupado && view.familia && <span className="text-[11px] text-gray-400" data-familia={view.familia}>{familiaLabel(view.familia)}</span>}
                    {agrupado && view.jaPossui && (
                        <span className="rounded-full border border-gray-200 bg-gray-50 px-1.5 py-px text-[10px] font-medium text-gray-600" data-ja-possui-selo>
                            Já possui
                        </span>
                    )}
                </div>
                {line && <p className={`text-xs mt-0.5 truncate ${view.foraDoBriefing ? 'italic text-gray-400' : 'text-gray-500'}`}>{line}</p>}
                {view.aviso && (
                    <p className="text-xs mt-0.5 flex items-center gap-1 text-amber-700" data-aviso-soma>
                        <AlertTriangle size={12} className="shrink-0" /> {view.aviso}
                        {partsHint && <span className="text-amber-600/80">Ajuste as partes pelo lápis.</span>}
                    </p>
                )}
                {item.dimensions && <p className="text-xs font-medium text-gray-600 mt-0.5 font-mono">{item.dimensions}</p>}
                {item.notes && <p className="text-xs text-gray-400 mt-0.5 truncate">{item.notes}</p>}
            </div>

            {/* Col 3: Actions */}
            <div className="flex items-center gap-1 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                {safeHttpUrl(item.link_url) && (
                    <a
                        href={safeHttpUrl(item.link_url) as string}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-md transition-colors"
                        title="Abrir link"
                    >
                        <ExternalLink size={15} />
                    </a>
                )}
                {canDivide && (
                    <button onClick={onDivide} className="flex items-center gap-1 px-1.5 py-1 text-xs text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-md transition-colors" title={`Dividir "${item.name}" em itens diferentes`}>
                        <Scissors size={14} /> <span className="hidden sm:inline">Dividir</span>
                    </button>
                )}
                {canEdit && (
                    <button onClick={onEdit} className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-md transition-colors" title="Editar">
                        <Edit2 size={15} />
                    </button>
                )}
                {canDelete && (
                    <button onClick={onDelete} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-md transition-colors" title="Remover">
                        <Trash2 size={15} />
                    </button>
                )}
            </div>
        </div>
    );
};

const ProjectItemsCard: React.FC<Props> = ({ projectId }) => {
    const { primaryColor } = useTheme();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [items, setItems] = useState<ProjectItem[]>([]);
    const [briefing, setBriefing] = useState<BriefingForItems | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [uploadingImage, setUploadingImage] = useState(false);

    // Item 302: o filtro por família fica na aba (?familia=eletro), não no banco; os grupos abrem a um clique
    const [searchParams, setSearchParams] = useSearchParamsKeepingOrigin(); // Item 304: o filtro não apaga a origem
    const familiaParam = searchParams.get('familia');
    const filter: FamilyFilter = isFamilyFilter(familiaParam) ? familiaParam : 'todos';
    const setFilter = (f: FamilyFilter) => {
        setSearchParams(
            (prev) => {
                const next = new URLSearchParams(prev);
                if (f === 'todos') next.delete('familia');
                else next.set('familia', f);
                return next;
            },
            { replace: true },
        );
    };
    const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set());
    const toggleGroup = (key: string) =>
        setOpenGroups((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });

    // Item 302 (Parte 8): "Dividir" — separa um item do briefing em itens diferentes (2 + 2; 2 + 1 + 1), todos ligados à mesma
    // chave; a divisão fica no mapa data.itensProjeto do briefing (gravado com trava otimista pelo briefingService)
    const [divideView, setDivideView] = useState<ItemView<ProjectItem> | null>(null);
    const [divideParts, setDivideParts] = useState<number[]>([]);
    const [dividing, setDividing] = useState(false);

    // Item 302 (Parte 10) e Item 5 (12/2026): "Importar itens do briefing" — o briefing sem itensProjeto (todo briefing novo e os antigos) não cria nada sozinho;
    // a janela de conferência mostra o que o briefing criaria, liga aos itens à mão de mesmo nome e grava o mapa (a
    // sincronia passa a ficar ligada). Só para quem pode gravar o briefing.
    const [importOpen, setImportOpen] = useState(false);
    const [importLoading, setImportLoading] = useState(false);
    const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
    const [importKit, setImportKit] = useState<KitItem[]>([]);
    const [importChoices, setImportChoices] = useState<ImportChoices>({ lines: {}, bathrooms: {} });
    const [importing, setImporting] = useState(false);
    // Item 302 (ajuste 5b dos testes do Pedro): "Apagados aqui e ainda no briefing: … · Trazer de volta"
    const [restoring, setRestoring] = useState(false);

    // Pré-visualização (Item 270, R2b; antes só o lightbox da foto) — guarda o id do item, não a URL direto
    // (a URL exibida vem sempre de resolvedUrls, resolvida sob demanda).
    const [previewItemId, setPreviewItemId] = useState<string | null>(null);

    // Modal state
    const [modalOpen, setModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<ProjectItem | null>(null);
    const [form, setForm] = useState<FormState>(emptyForm());
    const [errors, setErrors] = useState<{ name?: string }>({});
    // Item 302 (ajuste 9): a lista das fotos do item é lida ao abrir o lápis
    const [photosLoading, setPhotosLoading] = useState(false);

    // Cache de signed URLs já resolvidas, por item.id — evita re-resolver a
    // mesma imagem a cada render.
    const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});
    // Contador de tentativas de re-resolução via onError, por item.id — não
    // precisa disparar re-render, então fica em ref, não em state.
    const retryCountRef = useRef<Record<string, number>>({});

    // ── Resolução de signed URL ─────────────────────────────────────────────────
    const resolveItemUrls = useCallback(async (itemsToResolve: ProjectItem[]) => {
        const withImages = itemsToResolve.filter(i => i.image_url);
        if (withImages.length === 0) return;
        const entries = await Promise.all(
            withImages.map(async (item) => {
                const path = extractStoragePath(item.image_url as string, BUCKET_NAME);
                if (!path) return [item.id, null] as const;
                const result = await resolveSignedUrl(BUCKET_NAME, path);
                return [item.id, result.success ? result.url ?? null : null] as const;
            })
        );
        setResolvedUrls(prev => {
            const next = { ...prev };
            for (const [id, url] of entries) {
                if (url) next[id] = url;
            }
            return next;
        });
    }, []);

    // Item 270 (#65): só quem cadastrou o item (ou manager+) altera — na equipe interna e no portal (Q-270.7: o cliente
    // convidado altera e apaga só os eletros que ele criou; os do escritório ficam só para ver).
    // acrescentar: todos com acesso ao projeto e o cliente do portal; alterar: quem colocou ou a gestão (Item 295, ajuste 4);
    // Item 306 (Bloco 21): REMOVER é só da gestão (abaixo dela ninguém apaga eletro, nem o que cadastrou)
    const projectAccess = useProjectAccess(projectId);
    const canAddItem = projectAccess.canAddContent;
    const canEditItem = (item: ProjectItem) => projectAccess.canEditOwn(item.created_by);
    const canDeleteItem = (item: ProjectItem) => projectAccess.canDeleteContent(item.created_by);
    // Item 302 (Parte 8): dividir grava no briefing — só quem pode gravar o briefing (gestão; Coordenador — Item 306); o
    // cliente do portal não (resposta 7: entra com a saída B). Um item com duas chaves (mesmo nome no mesmo cômodo) não se divide.
    const canDivideView = (v: ItemView<ProjectItem>) => projectAccess.canEditBriefing && !!briefing && v.chaves.length === 1 && !v.foraDoBriefing && v.qtd >= 2; // uma parte de 1 un. não se divide
    // Item 302 (ajuste 6): num item DIVIDIDO, a quantidade de cada parte se ajusta pelo lápis (grava no mapa do briefing:
    // quem pode gravar o briefing e alterar o item); o item não dividido continua acompanhando o briefing sozinho
    const canEditParts = (v: ItemView<ProjectItem> | undefined) => !!v && !!briefing && v.dividido && v.chaves.length === 1 && projectAccess.canEditBriefing && projectAccess.canEditOwn(v.item.created_by);
    // Ajuste de 02/11/2026: num item do KIT (não dividido), a quantidade se define à mão pelo lápis — grava no mapa do
    // briefing (`qtdManual`) e a sincronia deixa de acertar; os outros itens do briefing seguem o campo. O cliente do portal não edita.
    const canEditKitQty = (v: ItemView<ProjectItem> | undefined) =>
        !!v && !!briefing && v.origem === 'kit' && !v.dividido && v.chaves.length === 1 && !v.foraDoBriefing && projectAccess.canEditBriefing && projectAccess.canEditOwn(v.item.created_by);
    const { user } = useAuth();
    const manualHint = !user?.is_guest;

    // Fallback reativo: dispara quando uma <img> falha ao carregar (signed URL
    // expirada). Re-resolve, até MAX_RETRY_ATTEMPTS — depois disso, desiste.
    const handleImageError = useCallback((item: ProjectItem) => {
        const attempts = retryCountRef.current[item.id] ?? 0;
        if (attempts >= MAX_RETRY_ATTEMPTS) return;
        retryCountRef.current[item.id] = attempts + 1;
        resolveItemUrls([item]);
    }, [resolveItemUrls]);

    // ── Load ───────────────────────────────────────────────────────────────────
    // Item 302: os itens e o briefing do projeto, juntos (o briefing dá cômodo, família, detalhe e "já possui"); quem não
    // lê briefing (construtor do portal) recebe nulo e a lista corrida
    const load = async () => {
        const [res, bRes] = await Promise.all([projectItemService.getItems(projectId), briefingService.getProjectBriefingForItems(projectId)]);
        if (res.success && res.data) {
            setItems(res.data);
            await resolveItemUrls(res.data);
        }
        // Item 2 (12/2026): a leitura do briefing que FALHOU não vira "não há briefing" em silêncio — fica no Console (a tela
        // continua com a lista corrida, como antes)
        if (!bRes.success) console.warn('⚠️ Eletros e mobiliário: não foi possível ler o briefing do projeto', projectId, bRes.error);
        setBriefing(bRes.success && bRes.data ? bRes.data : null);
        setLoading(false);
    };

    useEffect(() => { load(); }, [projectId]);

    // Renovação proativa: re-resolve todas as imagens visíveis periodicamente,
    // com margem antes da expiração de 1h.
    useEffect(() => {
        const withImages = items.filter(i => i.image_url);
        if (withImages.length === 0) return;
        const interval = setInterval(() => {
            resolveItemUrls(withImages);
        }, PROACTIVE_REFRESH_INTERVAL_MS);
        return () => clearInterval(interval);
    }, [items, resolveItemUrls]);

    // ── A montagem do card (pura) ───────────────────────────────────────────────
    const vm = useMemo(() => buildItemsView(items, briefing), [items, briefing]);
    const viewById = useMemo(() => new Map(vm.views.map((v) => [v.item.id, v])), [vm]);

    // ── Modal helpers ──────────────────────────────────────────────────────────
    const openAdd = () => {
        setEditingItem(null);
        setForm(emptyForm());
        setErrors({});
        setModalOpen(true);
    };

    const openEdit = (item: ProjectItem) => {
        const view = viewById.get(item.id);
        setEditingItem(item);
        const capaPath = extractStoragePath(item.image_url, BUCKET_NAME) || null;
        setForm({
            name: item.name,
            dimensions: item.dimensions ?? '',
            notes: item.notes ?? '',
            linkUrl: item.link_url ?? '',
            photos: capaPath ? [{ kind: 'existing', path: capaPath, url: resolvedUrls[item.id] }] : [],
            existingPaths: capaPath ? [capaPath] : [],
            removed: [],
            qtd: canEditParts(view) || canEditKitQty(view) ? String(view!.qtd) : '',
            qtdAuto: false,
        });
        setErrors({});
        setModalOpen(true);
        // Item 302 (ajuste 9): as outras fotos da pasta do item, com as URLs assinadas num lote só
        setPhotosLoading(true);
        void (async () => {
            const res = await projectItemService.listPhotos(item);
            const rest = res.paths.filter((p) => p !== capaPath);
            const urls = await resolveSignedUrls(BUCKET_NAME, rest);
            setForm((f) => {
                if (f.existingPaths.length > 0 && f.existingPaths[0] !== capaPath) return f; // o lápis já é de outro item
                const known = new Set(f.photos.filter((p): p is Extract<PhotoDraft, { kind: 'existing' }> => p.kind === 'existing').map((p) => p.path));
                const extra: PhotoDraft[] = rest.filter((p) => !known.has(p)).map((p) => ({ kind: 'existing', path: p, url: urls[p] }));
                // as existentes primeiro (capa, pasta), depois as novas que a pessoa já tenha colado enquanto a lista chegava
                const news = f.photos.filter((p) => p.kind === 'new');
                const olds = f.photos.filter((p) => p.kind === 'existing');
                return { ...f, photos: [...olds, ...extra, ...news], existingPaths: [...f.existingPaths, ...rest.filter((p) => !f.existingPaths.includes(p))] };
            });
            setPhotosLoading(false);
        })();
    };

    const closeModal = () => {
        setModalOpen(false);
        setEditingItem(null);
        setPhotosLoading(false);
        setForm((f) => {
            revokeDrafts(f.photos);
            return emptyForm();
        });
    };

    // Item 302 (ajuste 9): fotos novas — pelo botão (vários arquivos) ou coladas. Regra de arquivos (10/11/2026): cada uma é
    // conferida pelo CONTEÚDO antes de entrar na grade (perfil "imagens", limite do bucket) — a colada pode vir sem nome e a
    // regra decide pelo conteúdo; as recusadas ficam numa janela, com o nome na frente, e as aceitas entram
    const addPhotoFiles = async (files: File[]) => {
        const imgs: File[] = [];
        const rejected: string[] = [];
        for (const file of files.filter(Boolean)) {
            const check = await checkUploadFile(file, 'imagens', { maxBytes: PROJECT_FILES_MAX_BYTES });
            if (check.ok) imgs.push(file);
            else rejected.push(`${file.name || 'Imagem colada'}: ${check.message}`);
        }
        if (imgs.length > 0) {
            setForm((f) => ({ ...f, photos: [...f.photos, ...imgs.map((file): PhotoDraft => ({ kind: 'new', file, preview: URL.createObjectURL(file) }))] }));
        }
        if (rejected.length > 0) {
            void systemDialogs.alert(`${rejected.length === 1 ? 'Esta foto não pôde ser adicionada' : 'Algumas fotos não puderam ser adicionadas'}:\n\n${rejected.join('\n')}\n\nAceitas: ${acceptedTypesLabel('imagens')}, até 25 MB cada.`);
        }
    };
    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        void addPhotoFiles(Array.from(e.target.files ?? []));
        e.target.value = ''; // o mesmo arquivo pode ser escolhido de novo
    };
    const removePhoto = (index: number) => {
        setForm((f) => {
            const photo = f.photos[index];
            if (!photo) return f;
            if (photo.kind === 'new') URL.revokeObjectURL(photo.preview);
            return { ...f, photos: f.photos.filter((_, i) => i !== index), removed: photo.kind === 'existing' ? [...f.removed, photo.path] : f.removed };
        });
    };
    // colar uma imagem (Ctrl+V / Cmd+V) com o lápis aberto: só imagens; texto colado nos campos segue normal
    useEffect(() => {
        if (!modalOpen) return;
        const onPaste = (e: ClipboardEvent) => {
            const imgs = imagesFromClipboard(e);
            if (imgs.length === 0) return;
            e.preventDefault();
            void addPhotoFiles(imgs);
        };
        document.addEventListener('paste', onPaste);
        return () => document.removeEventListener('paste', onPaste);
    }, [modalOpen]);

    const validate = () => {
        const e: { name?: string } = {};
        if (!form.name.trim()) e.name = 'Nome é obrigatório';
        setErrors(e);
        return Object.keys(e).length === 0;
    };

    // ── Save ───────────────────────────────────────────────────────────────────
    const handleSave = async () => {
        if (!validate()) return;
        setSaving(true);
        const newFiles = form.photos.filter((p): p is Extract<PhotoDraft, { kind: 'new' }> => p.kind === 'new').map((p) => p.file);
        if (newFiles.length > 0) setUploadingImage(true);

        let res: { success: boolean; error?: string; warning?: string };
        if (editingItem) {
            res = await projectItemService.updateItem(editingItem.id, {
                name: form.name.trim(),
                dimensions: form.dimensions.trim() || undefined,
                notes: form.notes.trim() || undefined,
                linkUrl: form.linkUrl.trim() || undefined,
                addPhotos: newFiles,
                removePhotos: form.removed,
                existingPhotos: form.existingPaths,
                existingImageUrl: editingItem.image_url,
                projectId,
            });
        } else {
            res = await projectItemService.createItem({
                projectId,
                name: form.name.trim(),
                dimensions: form.dimensions.trim() || undefined,
                notes: form.notes.trim() || undefined,
                linkUrl: form.linkUrl.trim() || undefined,
                imageFiles: newFiles,
            });
        }

        setUploadingImage(false);
        setSaving(false);
        // Item 270: recusado → o modal continua aberto, a lista fica como estava e o aviso explica
        if (!res.success) {
            void systemDialogs.alert(res.error || 'Não foi possível salvar o item.');
            return;
        }
        // Item 302 (ajuste 6): a quantidade desta parte vai para o mapa do briefing (trava otimista) — o item já foi gravado
        let qtdError: string | undefined;
        if (editingItem && briefing) {
            const view = viewById.get(editingItem.id);
            const n = parseInt(form.qtd, 10);
            if (canEditParts(view) && Number.isFinite(n) && n >= 1 && n !== view!.qtd) {
                const patched = await briefingService.patchItensProjeto(briefing.id, (map) => setPartQtyInMap(map as ItensProjetoMap, view!.chaves[0], editingItem.id, n) as Record<string, unknown>);
                if (!patched.success) qtdError = patched.error || 'Não foi possível gravar a quantidade desta parte.';
            } else if (canEditKitQty(view)) {
                // item do kit: "Voltar ao automático" tira a marca (e já volta ao número do briefing); um número novo fica à mão
                let patch: ((map: Record<string, unknown>) => Record<string, unknown>) | null = null;
                if (form.qtdAuto && view!.qtdManual) patch = (map) => clearKitQtdManualInMap(map as ItensProjetoMap, view!.chaves[0], editingItem.id, view!.qtdBriefing) as Record<string, unknown>;
                else if (!form.qtdAuto && Number.isFinite(n) && n >= 1 && n !== view!.qtd) patch = (map) => setKitQtdManualInMap(map as ItensProjetoMap, view!.chaves[0], editingItem.id, n) as Record<string, unknown>;
                if (patch) {
                    const patched = await briefingService.patchItensProjeto(briefing.id, patch);
                    if (!patched.success) qtdError = patched.error || 'Não foi possível gravar a quantidade.';
                }
            }
        }
        closeModal();
        await load();
        // Item 270 (R2b): o item foi gravado, mas o Storage recusou a foto — a pessoa fica sabendo
        if (res.warning) void systemDialogs.alert(res.warning);
        if (qtdError) void systemDialogs.alert(`As alterações foram salvas, mas a quantidade não: ${qtdError}`);
    };

    // ── Delete ─────────────────────────────────────────────────────────────────
    // Item 302: apagar no card um item que veio do briefing não o traz de volta (a entrada do mapa fica com o id solto;
    // para voltar, desmarcar e marcar de novo no briefing) — por isso a janela avisa
    const handleDelete = async (item: ProjectItem) => {
        const view = viewById.get(item.id);
        const fromBriefing = !!view && view.chaves.length > 0 && !view.foraDoBriefing;
        const msg = fromBriefing
            ? `Remover "${item.name}"? Ele veio do briefing e não volta sozinho — para voltar, desmarque e marque de novo o item no briefing.`
            : `Remover "${item.name}"?`;
        if (!(await systemDialogs.confirm(msg, { danger: true, confirmLabel: 'Remover' }))) return;
        const res = await projectItemService.deleteItem(item.id, item.image_url, projectId);
        if (!res.success) {
            void systemDialogs.alert(res.error || 'Não foi possível remover o item.');
            return;
        }
        setItems(prev => prev.filter(i => i.id !== item.id));
        setResolvedUrls(prev => {
            const { [item.id]: _removed, ...rest } = prev;
            return rest;
        });
        delete retryCountRef.current[item.id];
    };

    // ── Trazer itens do briefing (Item 302, Parte 10) ──────────────────────────
    const canImport = !!briefing && !syncIsOn(briefing.data) && projectAccess.canEditBriefing;

    const openImport = async () => {
        if (!briefing) return;
        setImportOpen(true);
        setImportLoading(true);
        setImportPreview(null);
        // Item 5 (12/2026): o kit da CÓPIA guardada no briefing quando ela existe (o briefing novo nasce com ela); só o
        // briefing antigo, sem a cópia, usa o kit do MODELO (sistema sem a chave = sugerido; do escritório sem a chave = vazio)
        const ownKit = kitFromBriefing(briefing.data);
        let kit: KitItem[] = ownKit ? ownKit.map((k) => ({ ...k })) : [];
        if (!ownKit && briefing.template_id) {
            const tpl = await templateService.getTemplateById(briefing.template_id);
            if (tpl.success && tpl.data) kit = kitFromTemplate(tpl.data.default_values, !!tpl.data.is_system_template);
        }
        setImportKit(kit);
        const res = await briefingItemsSyncService.importPreview({ projectId, data: briefing.data, visibility: briefing.visibility, kit });
        setImportLoading(false);
        if (!res.success || !res.preview) {
            setImportOpen(false);
            void systemDialogs.alert(res.error || 'Não foi possível montar a lista do briefing.');
            return;
        }
        setImportPreview(res.preview);
        // tudo marcado; "Usar o existente" onde há item à mão com o mesmo nome; o kit por banheiro: marcado quando vem da
        // cópia do briefing (o que a sincronia automática lançava), desmarcado no briefing antigo (Item 5, 12/2026)
        const lines: ImportChoices['lines'] = {};
        res.preview.lines.forEach((l) => { lines[l.ref.chave] = l.existing ? 'usar' : 'criar'; });
        const bathrooms: ImportChoices['bathrooms'] = {};
        res.preview.bathrooms.forEach((b) => { bathrooms[b.chaveBase] = !!ownKit; });
        setImportChoices({ lines, bathrooms });
    };
    const closeImport = () => {
        if (importing) return;
        setImportOpen(false);
        setImportPreview(null);
    };
    const importCount = importPreview
        ? importPreview.lines.filter((l) => importChoices.lines[l.ref.chave] !== 'nao').length + importPreview.bathrooms.filter((b) => importChoices.bathrooms[b.chaveBase]).reduce((s, b) => s + b.refs.length, 0)
        : 0;
    const handleImport = async () => {
        if (!briefing || !importPreview) return;
        setImporting(true);
        const res = await briefingItemsSyncService.importRun({ projectId, briefingId: briefing.id, preview: importPreview, kit: importKit, choices: importChoices });
        setImporting(false);
        if (!res.success) {
            void systemDialogs.alert(res.error || 'Não foi possível importar os itens.');
            return;
        }
        setImportOpen(false);
        setImportPreview(null);
        await load();
        const criados = res.criados || 0;
        const ligados = res.ligados || 0;
        const parts = [`${criados} ${criados === 1 ? 'item importado' : 'itens importados'}`];
        if (ligados) parts.push(`${ligados} ${ligados === 1 ? 'ligado ao que já existia' : 'ligados aos que já existiam'}`);
        void systemDialogs.alert(`${parts.join(', ')}. Daqui em diante o briefing cria e tira os itens sozinho ao sair da edição.`, { title: 'Eletros e mobiliário' });
    };
    // linhas por cômodo, na ordem do briefing
    const importGroups = useMemo(() => {
        const groups = new Map<string, { comodo: string; lines: ImportPreview['lines'] }>();
        (importPreview?.lines || []).forEach((l) => {
            const g = groups.get(l.ref.comodoKey) || { comodo: l.ref.comodo, lines: [] };
            g.lines.push(l);
            groups.set(l.ref.comodoKey, g);
        });
        return Array.from(groups.values());
    }, [importPreview]);

    // ── Trazer de volta (Item 302, ajuste 5b) ──────────────────────────────────
    // itens apagados no card cuja chave continua marcada no briefing — só para quem pode gravar o briefing (não no portal)
    const canRestore = !!briefing && vm.agrupado && projectAccess.canEditBriefing && vm.apagados.length > 0;
    const handleRestore = async () => {
        if (!briefing || restoring) return;
        setRestoring(true);
        const res = await briefingItemsSyncService.restore({ projectId, briefingId: briefing.id, data: briefing.data, visibility: briefing.visibility, chaves: vm.apagados.map((a) => a.chave) });
        setRestoring(false);
        if (!res.success) {
            void systemDialogs.alert(res.error || 'Não foi possível trazer os itens de volta.');
            return;
        }
        await load();
    };

    // ── Dividir (Item 302, Parte 8) ────────────────────────────────────────────
    const openDivide = (v: ItemView<ProjectItem>) => {
        const total = Math.max(1, v.qtd);
        setDivideView(v);
        setDivideParts(total >= 2 ? [Math.ceil(total / 2), total - Math.ceil(total / 2)] : [total]);
    };
    const closeDivide = () => {
        setDivideView(null);
        setDivideParts([]);
    };
    const divideSum = divideParts.reduce((s, n) => s + (Number.isFinite(n) && n > 0 ? n : 0), 0);
    const divideTotal = divideView ? Math.max(1, divideView.qtd) : 0;
    const divideOk = !!divideView && divideParts.length >= 2 && divideParts.every((n) => Number.isFinite(n) && n >= 1) && divideSum === divideTotal;

    const handleDivide = async () => {
        if (!divideView || !briefing || !divideOk) return;
        const chave = divideView.chaves[0];
        const item = divideView.item;
        setDividing(true);
        // 1. as partes novas nascem como linhas comuns (mesmo nome; foto, medidas, observação e link vazios)
        const created = await projectItemService.createItems(projectId, divideParts.slice(1).map(() => ({ name: item.name })));
        if (!created.success || !created.data || created.data.length !== divideParts.length - 1) {
            setDividing(false);
            void systemDialogs.alert(created.error || 'Não foi possível criar as partes.');
            return;
        }
        const newIds = created.data.map((d) => d.id);
        // 2. a divisão no mapa do briefing (trava otimista: alguém gravou no meio → relê e tenta uma vez)
        const patched = await briefingService.patchItensProjeto(briefing.id, (map) =>
            replacePartInMap(map as ItensProjetoMap, chave, item.id, [{ itemId: item.id, qtd: divideParts[0] }, ...newIds.map((id, i) => ({ itemId: id, qtd: divideParts[i + 1] }))]) as Record<string, unknown>,
        );
        if (!patched.success) {
            // desfaz as partes que nasceram (o item original continua inteiro)
            for (const id of newIds) await projectItemService.deleteItem(id);
            setDividing(false);
            void systemDialogs.alert(patched.error || 'Não foi possível gravar a divisão no briefing.');
            return;
        }
        setDividing(false);
        closeDivide();
        await load();
    };

    // ── Pré-visualização ───────────────────────────────────────────────────────
    // Item 270 (R2b): clicar no item (ou na foto) abre a foto grande e os dados, só para ver — todos, inclusive o
    // cliente do portal. Navega entre os itens com as setas, como o lightbox das referências.
    const previewIndex = previewItemId ? items.findIndex(i => i.id === previewItemId) : -1;
    const previewItem = previewIndex >= 0 ? items[previewIndex] : null;
    const previewView = previewItem ? viewById.get(previewItem.id) : undefined;
    // Item 302: "Cozinha · do briefing · 2 un. · Já possui"
    const previewBriefingLine = itemPreviewLine(previewView, vm.agrupado, manualHint);

    const closePreview = () => setPreviewItemId(null);

    const goPreview = (step: number) => {
        if (items.length === 0 || previewIndex < 0) return;
        setPreviewItemId(items[(previewIndex + step + items.length) % items.length].id);
    };

    const renderRow = (view: ItemView<ProjectItem>) => (
        <ItemRow
            key={view.item.id}
            view={view}
            url={resolvedUrls[view.item.id]}
            agrupado={vm.agrupado}
            canEdit={canEditItem(view.item)}
            canDelete={canDeleteItem(view.item)}
            canDivide={canDivideView(view)}
            partsHint={!!view.aviso && canEditParts(view)}
            manualHint={manualHint}
            onPreview={() => setPreviewItemId(view.item.id)}
            onEdit={() => openEdit(view.item)}
            onDelete={() => handleDelete(view.item)}
            onDivide={() => openDivide(view)}
            onImageError={() => handleImageError(view.item)}
        />
    );

    // grupos visíveis com o filtro (um grupo sem itens no filtro não aparece); "Sem cômodo" só em "Todos" (resposta 5)
    const visibleGroups = vm.groups.map((g) => ({ group: g, items: filterViews(g.items, filter) })).filter((g) => g.items.length > 0);
    const semComodoVisible = filter === 'todos' ? vm.semComodo : [];
    const nothingInFilter = vm.agrupado && items.length > 0 && visibleGroups.length === 0 && semComodoVisible.length === 0;

    // ── Render ─────────────────────────────────────────────────────────────────
    return (
        <>
            {/* ── Card ── */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 w-full" data-eletros-card>

                {/* Header */}
                <div className="flex items-center justify-between mb-5">
                    <div className="flex items-center gap-2">
                        <Package size={18} style={{ color: primaryColor }} />
                        <h4 className="text-sm font-bold text-gray-700 uppercase tracking-wider">
                            Eletros e mobiliário
                        </h4>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                        {!loading && canImport && (
                            <button
                                onClick={() => void openImport()}
                                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors"
                                title="Traga para o card os itens que o briefing marca. Depois disso, a lista acompanha o briefing."
                            >
                                <Import size={14} />
                                Importar itens do briefing
                            </button>
                        )}
                        {canAddItem && (
                            <button
                                onClick={openAdd}
                                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition-all hover:opacity-80"
                                style={{ color: primaryColor, borderColor: primaryColor, background: `${primaryColor}10` }}
                            >
                                <Plus size={14} />
                                Adicionar Item
                            </button>
                        )}
                    </div>
                </div>

                {/* Item 302: filtro por família (só quando há briefing com a sincronia ligada) */}
                {!loading && vm.agrupado && items.length > 0 && (
                    <div className="mb-4 -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Filtrar por família" data-familia-filtro>
                        {(['todos', ...DISPLAY_FAMILIES] as FamilyFilter[]).map((f) => {
                            const on = filter === f;
                            return (
                                <button
                                    key={f}
                                    type="button"
                                    role="tab"
                                    aria-selected={on}
                                    onClick={() => setFilter(f)}
                                    className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${on ? 'border-primary-500 bg-primary-50 text-primary-800' : 'border-gray-300 bg-white text-gray-600 hover:border-gray-400'}`}
                                >
                                    {f === 'todos' ? 'Todos' : familiaLabel(f)} · {vm.counts[f]}
                                </button>
                            );
                        })}
                    </div>
                )}

                {/* Content */}
                {loading ? (
                    <div className="flex items-center justify-center py-10">
                        <Loader2 size={24} className="animate-spin text-gray-300" />
                    </div>
                ) : items.length === 0 ? (
                    <div className="py-10 flex flex-col items-center gap-2 border border-dashed border-gray-200 rounded-xl bg-gray-50/50">
                        <Package size={28} className="text-gray-300" />
                        <p className="text-sm text-gray-400">Nenhum item cadastrado.</p>
                        {canAddItem && <p className="text-xs text-gray-300">Clique em "+ Adicionar Item" para começar.</p>}
                    </div>
                ) : !vm.agrupado ? (
                    <div className="flex flex-col gap-3">{vm.views.map(renderRow)}</div>
                ) : nothingInFilter ? (
                    <p className="py-6 text-center text-sm text-gray-400">Nenhum item de {filter === 'todos' ? 'nenhuma família' : familiaLabel(filter as Exclude<FamilyFilter, 'todos'>).toLowerCase()} neste projeto.</p>
                ) : (
                    <div className="flex flex-col gap-2">
                        {visibleGroups.map(({ group, items: gItems }) => {
                            const open = openGroups.has(group.key);
                            return (
                                <div key={group.key} className="rounded-lg border border-gray-200" data-comodo={group.key}>
                                    <button
                                        type="button"
                                        onClick={() => toggleGroup(group.key)}
                                        aria-expanded={open}
                                        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm font-semibold text-gray-800 hover:bg-gray-50 rounded-lg"
                                    >
                                        <span className="truncate">{groupHeader(group, gItems.length)}</span>
                                        {open ? <ChevronUp size={16} className="shrink-0 text-gray-400" /> : <ChevronDown size={16} className="shrink-0 text-gray-400" />}
                                    </button>
                                    {open && <div className="flex flex-col gap-2 border-t border-gray-100 p-2">{gItems.map(renderRow)}</div>}
                                </div>
                            );
                        })}
                        {semComodoVisible.length > 0 && (
                            <div className="rounded-lg border border-dashed border-gray-200" data-comodo={SEM_COMODO_KEY}>
                                <button
                                    type="button"
                                    onClick={() => toggleGroup(SEM_COMODO_KEY)}
                                    aria-expanded={openGroups.has(SEM_COMODO_KEY)}
                                    className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm font-semibold text-gray-600 hover:bg-gray-50 rounded-lg"
                                >
                                    <span className="truncate">Sem cômodo · {semComodoVisible.length} {semComodoVisible.length === 1 ? 'item' : 'itens'}</span>
                                    {openGroups.has(SEM_COMODO_KEY) ? <ChevronUp size={16} className="shrink-0 text-gray-400" /> : <ChevronDown size={16} className="shrink-0 text-gray-400" />}
                                </button>
                                {openGroups.has(SEM_COMODO_KEY) && (
                                    <div className="flex flex-col gap-2 border-t border-gray-100 p-2">{semComodoVisible.map(renderRow)}</div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* Item 302 (ajuste 5b): apagados no card e ainda marcados no briefing — uma linha discreta, só para quem grava o briefing */}
                {!loading && canRestore && (
                    <p className="mt-3 px-1 text-xs text-gray-400" data-apagados-briefing>
                        Fora do card e ainda no briefing: <span className="text-gray-500">{vm.apagados.map((a) => a.nome).join(', ')}</span>
                        {' · '}
                        <button type="button" onClick={() => void handleRestore()} disabled={restoring} className="font-medium text-gray-500 underline decoration-dotted underline-offset-2 hover:text-primary-700 disabled:opacity-60" title={vm.apagados.map((a) => `${a.comodo}: ${a.nome}`).join('\n')}>
                            {restoring ? 'Trazendo…' : 'Trazer de volta'}
                        </button>
                    </p>
                )}
            </div>

            {/* ── Pré-visualização (só leitura) — Item 302 (Parte 9): componente próprio, também usado pela leitura do briefing ── */}
            {previewItem && (
                <ProjectItemPreview
                    item={previewItem}
                    url={resolvedUrls[previewItem.id]}
                    briefingLine={previewBriefingLine}
                    index={previewIndex}
                    total={items.length}
                    onPrev={() => goPreview(-1)}
                    onNext={() => goPreview(1)}
                    onImageError={() => handleImageError(previewItem)}
                    onClose={closePreview}
                />
            )}

            {/* ── Trazer itens do briefing (Item 302, Parte 10) ── */}
            {importOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={closeImport}>
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[90vh]" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Importar itens do briefing" data-trazer>
                        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-gray-100">
                            <div className="min-w-0">
                                <h3 className="font-bold text-gray-800 flex items-center gap-2"><Import size={16} style={{ color: primaryColor }} /> Importar itens do briefing</h3>
                                <p className="mt-0.5 text-xs text-gray-500">O que o briefing marca, por cômodo. Desmarque o que não deve vir — o que ficar desmarcado não nasce sozinho depois.</p>
                            </div>
                            <button onClick={closeImport} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100" aria-label="Fechar"><X size={18} /></button>
                        </div>
                        <div className="px-6 py-4 space-y-4 overflow-y-auto min-h-0">
                            {importLoading || !importPreview ? (
                                <div className="flex items-center justify-center py-10"><Loader2 size={24} className="animate-spin text-gray-300" /></div>
                            ) : (
                                <>
                                    {importGroups.length === 0 && <p className="text-sm text-gray-500">O briefing não marca nenhum item que vá para Eletros e mobiliário.</p>}
                                    {importGroups.map((g) => (
                                        <div key={g.comodo} className="rounded-lg border border-gray-200">
                                            <p className="px-3 py-2 text-sm font-semibold text-gray-800 border-b border-gray-100">{g.comodo}</p>
                                            <ul className="divide-y divide-gray-100">
                                                {g.lines.map((l) => {
                                                    const choice = importChoices.lines[l.ref.chave] || (l.existing ? 'usar' : 'criar');
                                                    const on = choice !== 'nao';
                                                    return (
                                                        <li key={l.ref.chave} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm" data-trazer-linha={l.ref.chave}>
                                                            <label className="inline-flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={on}
                                                                    onChange={(e) => setImportChoices((prev) => ({ ...prev, lines: { ...prev.lines, [l.ref.chave]: e.target.checked ? (l.existing ? 'usar' : 'criar') : 'nao' } }))}
                                                                    className="h-4 w-4 rounded border-gray-300"
                                                                />
                                                                <span className={`min-w-0 truncate ${on ? 'text-gray-800' : 'text-gray-400 line-through'}`}>
                                                                    {l.ref.nome}{l.ref.qtd > 1 ? ` · ${l.ref.qtd} un.` : ''}
                                                                    <span className="ml-1.5 text-[11px] text-gray-400">{familiaLabel(l.ref.familia)}{l.ref.detalhe ? ` · ${l.ref.detalhe}` : ''}{l.ref.jaPossui ? ' · já possui' : ''}</span>
                                                                </span>
                                                            </label>
                                                            {l.existing && on && (
                                                                <select
                                                                    value={choice}
                                                                    onChange={(e) => setImportChoices((prev) => ({ ...prev, lines: { ...prev.lines, [l.ref.chave]: e.target.value as 'criar' | 'usar' } }))}
                                                                    className="h-7 rounded border border-gray-300 bg-white px-1.5 text-xs text-gray-700"
                                                                    aria-label="Usar o existente ou criar novo"
                                                                >
                                                                    <option value="usar">Usar o existente: {l.existing.name}</option>
                                                                    <option value="criar">Criar novo</option>
                                                                </select>
                                                            )}
                                                        </li>
                                                    );
                                                })}
                                            </ul>
                                        </div>
                                    ))}
                                    <div className="rounded-lg border border-dashed border-gray-300 p-3">
                                        <p className="text-sm font-semibold text-gray-800">Kit banheiro</p>
                                        <p className="mt-0.5 text-xs text-gray-500">
                                            {importKit.length === 0
                                                ? 'Este briefing não tem kit banheiro — nada a pré-lançar.'
                                                : importPreview.bathrooms.length === 0
                                                    ? 'O briefing não marca nenhum banheiro — nada a pré-lançar.'
                                                    : 'Marque os banheiros que recebem o kit (em cada um, os itens de louças e metais que valem para o que ele tem marcado, sem repetir o que o briefing já detalha).'}
                                        </p>
                                        {importKit.length > 0 && importPreview.bathrooms.length > 0 && (
                                            <ul className="mt-2 space-y-1">
                                                {importPreview.bathrooms.map((b) => (
                                                    <li key={b.chaveBase} data-trazer-banheiro={b.chaveBase}>
                                                        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                                                            <input type="checkbox" checked={!!importChoices.bathrooms[b.chaveBase]} onChange={(e) => setImportChoices((prev) => ({ ...prev, bathrooms: { ...prev.bathrooms, [b.chaveBase]: e.target.checked } }))} className="h-4 w-4 rounded border-gray-300" />
                                                            {b.comodo} <span className="text-xs text-gray-400">· {b.refs.length} itens</span>
                                                        </label>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>
                        <div className="px-6 py-4 border-t border-gray-100 flex gap-3">
                            <button onClick={closeImport} disabled={importing} className="flex-1 py-2.5 border border-gray-300 text-gray-600 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors disabled:opacity-60">Cancelar</button>
                            <button onClick={handleImport} disabled={importing || importLoading || !importPreview} className="flex-1 py-2.5 rounded-lg text-sm font-bold text-white transition-all flex items-center justify-center gap-2 disabled:opacity-60" style={{ background: primaryColor }}>
                                {importing ? <><Loader2 size={14} className="animate-spin" /> Importando...</> : `Importar ${importCount} ${importCount === 1 ? 'item' : 'itens'}`}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Dividir (Item 302, Parte 8) ── */}
            {divideView && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={closeDivide}>
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg flex flex-col max-h-[90vh]" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Dividir item" data-dividir>
                        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-gray-100">
                            <div className="min-w-0">
                                <h3 className="font-bold text-gray-800 flex items-center gap-2"><Scissors size={16} style={{ color: primaryColor }} /> Dividir "{divideView.item.name}"</h3>
                                <p className="mt-0.5 text-xs text-gray-500">{[divideView.comodo, `${divideTotal} un.${divideView.dividido ? ' nesta parte' : ' no briefing'}`].filter(Boolean).join(' · ')}</p>
                            </div>
                            <button onClick={closeDivide} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100" aria-label="Fechar"><X size={18} /></button>
                        </div>
                        <div className="px-6 py-5 space-y-4 overflow-y-auto">
                            <p className="text-sm text-gray-600">Separe em itens diferentes — cada um com foto, medida e observação próprias. Todos continuam ligados ao mesmo campo do briefing; o primeiro fica neste item (com a foto), os outros nascem vazios.</p>
                            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                                {divideParts.map((n, i) => (
                                    <span key={i} className="inline-flex items-center gap-1.5">
                                        <input
                                            type="number"
                                            min={1}
                                            max={999}
                                            inputMode="numeric"
                                            value={Number.isFinite(n) ? n : ''}
                                            onChange={(e) => {
                                                const v = parseInt(e.target.value, 10);
                                                setDivideParts((prev) => prev.map((x, j) => (j === i ? (Number.isNaN(v) ? 0 : v) : x)));
                                            }}
                                            aria-label={`Parte ${i + 1}`}
                                            className="w-20 rounded-lg border border-gray-300 px-2.5 py-2 text-sm text-center focus:outline-none focus:ring-2 focus:ring-primary-300"
                                        />
                                        <span className="text-xs text-gray-500">un.</span>
                                        {divideParts.length > 2 && (
                                            <button type="button" onClick={() => setDivideParts((prev) => prev.filter((_, j) => j !== i))} className="p-1 text-gray-300 hover:text-red-500" aria-label={`Tirar a parte ${i + 1}`}><X size={14} /></button>
                                        )}
                                        {i < divideParts.length - 1 && <span className="hidden sm:inline text-gray-400">+</span>}
                                    </span>
                                ))}
                                <button type="button" onClick={() => setDivideParts((prev) => [...prev, 1])} className="inline-flex items-center gap-1 rounded-full border border-dashed border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-500 hover:border-primary-400 hover:text-primary-700">
                                    <Plus size={12} /> outra parte
                                </button>
                            </div>
                            <p className={`text-sm font-medium ${divideOk ? 'text-green-700' : 'text-amber-700'}`} data-dividir-soma>
                                soma {divideSum} de {divideTotal} {divideOk ? '✓' : divideParts.length < 2 ? '— precisa de pelo menos duas partes' : '— as partes têm de somar a quantidade'}
                            </p>
                        </div>
                        <div className="px-6 py-4 border-t border-gray-100 flex gap-3">
                            <button onClick={closeDivide} className="flex-1 py-2.5 border border-gray-300 text-gray-600 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors">Cancelar</button>
                            <button onClick={handleDivide} disabled={!divideOk || dividing} className="flex-1 py-2.5 rounded-lg text-sm font-bold text-white transition-all flex items-center justify-center gap-2 disabled:opacity-60" style={{ background: primaryColor }}>
                                {dividing ? <><Loader2 size={14} className="animate-spin" /> Dividindo...</> : 'Dividir'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Modal ── */}
            {modalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md flex flex-col max-h-[90vh]">

                        {/* Modal header */}
                        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                            <div className="flex items-center gap-2">
                                <Package size={18} style={{ color: primaryColor }} />
                                <h3 className="font-bold text-gray-800">
                                    {editingItem ? 'Editar Item' : 'Novo Item'}
                                </h3>
                            </div>
                            <button onClick={closeModal} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100">
                                <X size={18} />
                            </button>
                        </div>

                        {/* Modal body */}
                        <div className="overflow-y-auto flex-1 px-6 py-5 space-y-4">

                            {/* Fotos — Item 302 (ajuste 9): várias por item; a primeira é a capa; × em cada uma; colar imagem */}
                            <div data-fotos-item>
                                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                                    Fotos{form.photos.length > 0 ? ` · ${form.photos.length}` : ''}
                                    {photosLoading && <Loader2 size={12} className="ml-1.5 inline animate-spin text-gray-300" />}
                                </label>
                                <div className="grid grid-cols-3 gap-2">
                                    {form.photos.map((photo, i) => {
                                        const src = photo.kind === 'new' ? photo.preview : photo.url;
                                        return (
                                            <div key={photo.kind === 'new' ? photo.preview : photo.path} className="relative aspect-square overflow-hidden rounded-lg border border-gray-200 bg-gray-100" data-foto={photo.kind}>
                                                {src ? (
                                                    <img src={src} alt={`Foto ${i + 1}`} className="h-full w-full object-cover" onError={photo.kind === 'existing' && editingItem && i === 0 ? () => handleImageError(editingItem) : undefined} />
                                                ) : (
                                                    <div className="flex h-full w-full items-center justify-center"><Loader2 size={16} className="animate-spin text-gray-300" /></div>
                                                )}
                                                {i === 0 && <span className="absolute left-1 top-1 rounded bg-black/60 px-1.5 py-px text-[10px] font-medium text-white">Capa</span>}
                                                <button
                                                    type="button"
                                                    onClick={() => removePhoto(i)}
                                                    className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white hover:bg-red-600"
                                                    title="Tirar esta foto"
                                                    aria-label={`Tirar a foto ${i + 1}`}
                                                >
                                                    <X size={12} />
                                                </button>
                                            </div>
                                        );
                                    })}
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-gray-300 text-gray-400 transition-colors hover:border-gray-400 hover:text-gray-600"
                                        data-adicionar-fotos
                                    >
                                        <ImagePlus size={20} />
                                        <span className="text-[11px] font-medium">{form.photos.length === 0 ? 'Adicionar fotos' : 'Mais fotos'}</span>
                                    </button>
                                </div>
                                <p className="mt-1.5 text-[11px] text-gray-400">
                                    <Upload size={11} className="mr-1 inline align-[-1px]" />
                                    Escolha os arquivos ou cole uma imagem copiada (Ctrl+V / Cmd+V). A primeira foto é a capa. Aceitas: {acceptedTypesLabel('imagens')}.
                                </p>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept={acceptAttribute('imagens')}
                                    multiple
                                    className="hidden"
                                    onChange={handleFileChange}
                                />
                            </div>

                            {/* Nome */}
                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                                    Nome <span className="text-red-400">*</span>
                                </label>
                                <input
                                    type="text"
                                    value={form.name}
                                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                                    placeholder="Ex: Geladeira Brastemp 400L"
                                    className={`w-full p-2.5 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-300 ${errors.name ? 'border-red-300 bg-red-50' : 'border-gray-300'}`}
                                />
                                {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name}</p>}
                            </div>

                            {/* Dimensões */}
                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Dimensões</label>
                                <input
                                    type="text"
                                    value={form.dimensions}
                                    onChange={e => setForm(f => ({ ...f, dimensions: e.target.value }))}
                                    placeholder="Ex: L: 60 × A: 180 × P: 70 cm"
                                    className="w-full p-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-300 font-mono"
                                />
                            </div>

                            {/* Item 302 (ajuste 6): a quantidade desta parte de um item dividido */}
                            {editingItem && canEditParts(viewById.get(editingItem.id)) && (
                                <div data-qtd-parte>
                                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Quantidade desta parte</label>
                                    <div className="flex items-center gap-3">
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            pattern="[0-9]*"
                                            maxLength={3}
                                            value={form.qtd}
                                            onChange={e => setForm(f => ({ ...f, qtd: e.target.value.replace(/\D/g, '').slice(0, 3) }))}
                                            aria-label="Quantidade desta parte"
                                            className="w-20 p-2.5 border border-gray-300 rounded-lg text-sm text-center focus:outline-none focus:ring-2 focus:ring-primary-300"
                                        />
                                        <span className="text-xs text-gray-500">un. · {viewById.get(editingItem.id)?.divisaoTexto ? `do briefing: ${viewById.get(editingItem.id)!.divisaoTexto}` : 'item dividido'}</span>
                                    </div>
                                    {viewById.get(editingItem.id)?.aviso && <p className="mt-1 text-xs text-amber-700">{viewById.get(editingItem.id)!.aviso} — ajuste as partes até a soma bater.</p>}
                                </div>
                            )}

                            {/* Ajuste de 02/11/2026: a quantidade de um item do kit — à mão, ou "Voltar ao automático" */}
                            {editingItem && canEditKitQty(viewById.get(editingItem.id)) && (() => {
                                const kv = viewById.get(editingItem.id)!;
                                return (
                                    <div data-qtd-kit>
                                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Quantidade</label>
                                        <div className="flex flex-wrap items-center gap-3">
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                pattern="[0-9]*"
                                                maxLength={3}
                                                value={form.qtdAuto ? String(kv.qtdBriefing ?? kv.qtd) : form.qtd}
                                                onChange={e => setForm(f => ({ ...f, qtd: e.target.value.replace(/\D/g, '').slice(0, 3) }))}
                                                disabled={form.qtdAuto}
                                                aria-label="Quantidade do item do kit"
                                                className="w-20 p-2.5 border border-gray-300 rounded-lg text-sm text-center focus:outline-none focus:ring-2 focus:ring-primary-300 disabled:bg-gray-50 disabled:text-gray-500"
                                            />
                                            <span className="text-xs text-gray-500">
                                                {form.qtdAuto
                                                    ? 'un. · volta a seguir o briefing ao salvar'
                                                    : kv.qtdManual
                                                        ? `un. · definida à mão${kv.qtdBriefing ? ` (o briefing diz ${kv.qtdBriefing})` : ''}`
                                                        : 'un. · do kit banheiro, pelo briefing — mudar aqui deixa à mão'}
                                            </span>
                                            {kv.qtdManual && (
                                                <button
                                                    type="button"
                                                    onClick={() => setForm(f => ({ ...f, qtdAuto: !f.qtdAuto }))}
                                                    className="text-xs font-medium text-primary-700 hover:underline"
                                                    data-qtd-auto
                                                >
                                                    {form.qtdAuto ? 'Manter à mão' : 'Voltar ao automático'}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })()}

                            {/* Link */}
                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Link de Compra / Referência</label>
                                <input
                                    type="url"
                                    value={form.linkUrl}
                                    onChange={e => setForm(f => ({ ...f, linkUrl: e.target.value }))}
                                    placeholder="https://..."
                                    className="w-full p-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
                                />
                            </div>

                            {/* Observações */}
                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Observações</label>
                                <textarea
                                    value={form.notes}
                                    onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                                    placeholder="Cor, modelo, fornecedor, etc."
                                    rows={3}
                                    className="w-full p-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-300 resize-none"
                                />
                            </div>
                        </div>

                        {/* Modal footer */}
                        <div className="px-6 py-4 border-t border-gray-100 flex gap-3">
                            <button
                                onClick={closeModal}
                                className="flex-1 py-2.5 border border-gray-300 text-gray-600 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={handleSave}
                                disabled={saving}
                                className="flex-1 py-2.5 rounded-lg text-sm font-bold text-white transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                                style={{ background: primaryColor }}
                            >
                                {saving ? (
                                    <>
                                        {uploadingImage && <Upload size={14} className="animate-bounce" />}
                                        <Loader2 size={14} className="animate-spin" />
                                        {uploadingImage ? 'Enviando foto...' : 'Salvando...'}
                                    </>
                                ) : (
                                    editingItem ? 'Salvar Alterações' : 'Adicionar Item'
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default ProjectItemsCard;
