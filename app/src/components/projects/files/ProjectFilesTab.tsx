import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSystemDialog } from '../../../hooks/useSystemDialog.tsx';
import {
    FolderOpen, FileText, Plus, Paperclip,
    X, ChevronLeft, ChevronRight, ZoomIn, Trash2, Loader2,
    FileSpreadsheet, Presentation, FileImage, PenTool, File as FileIcon, Download,
} from 'lucide-react';
import { format } from 'date-fns';
import { fileKind, isBrowserViewable, type FileKind } from '../../../utils/fileKind.ts';
import {
    projectFilesService,
    type ProjectFolder,
    type ProjectFile,
} from '../../../services/projectFilesService';
import { extractStoragePath, resolveSignedUrl } from '../../../services/storageUrls';
import { PROJECT_FILES_ACCEPT, PROJECT_FILES_HUMAN_TYPES, checkProjectFile } from '../../../utils/projectFileTypes.ts';
import { useProjectAccess } from '../../../hooks/useProjectAccess.ts';
import { systemDialogs, confirmByTyping } from '../../../utils/systemDialogs.ts';
import { managementLabels } from '../../../utils/roleLabels.ts';

// ============================================================================
// Etapa 4 da migração de leitura sem autenticação (Item 1 da auditoria de
// segurança) — dois padrões de consumo de file.file_path neste arquivo,
// migrados de formas diferentes:
// 1. <img src> (thumbnails, lightbox principal, tira de miniaturas) — signed
//    URL resolvida com antecedência e cacheada em `resolvedUrls` (estado do
//    componente principal, repassado via props), com fallback de onError e
//    renovação proativa — mesmo padrão de ProjectReferencesCard.tsx (Etapa 2).
// 2. window.open() para PDFs — padrão mais simples: resolve a signed URL de
//    forma síncrona dentro do próprio handler de clique (handleOpenFile), sem
//    cache nem estado persistente — é um disparo único, não uma renderização.
//
// projectFilesService.ts (Etapa 5, ainda não migrado) continua gravando
// getPublicUrl() completa — extractStoragePath aceita os dois formatos.
// ============================================================================

const BUCKET_NAME = 'project-files';

// Mesmos valores da Etapa 2 — expiresIn de resolveSignedUrl é 1h (storageUrls.ts).
const PROACTIVE_REFRESH_INTERVAL_MS = 50 * 60 * 1000;
const MAX_RETRY_ATTEMPTS = 2;

// ============================================================================
// HELPERS
// ============================================================================

const isImage = (f: ProjectFile) => f.file_type.startsWith('image/');

// Item 272.13: capa pelo tipo certo do arquivo (antes toda capa que não era imagem dizia "PDF")
const KIND_ICON: Record<FileKind, { Icon: React.ElementType; color: string }> = {
    pdf: { Icon: FileText, color: 'text-red-400' },
    image: { Icon: FileImage, color: 'text-primary-400' },
    word: { Icon: FileText, color: 'text-blue-500' },
    excel: { Icon: FileSpreadsheet, color: 'text-green-600' },
    powerpoint: { Icon: Presentation, color: 'text-orange-500' },
    dwg: { Icon: PenTool, color: 'text-gray-500' },
    other: { Icon: FileIcon, color: 'text-gray-300' },
};
const formatDateTime = (iso: string) => {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : format(d, 'dd/MM/yyyy HH:mm');
};


const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

// ============================================================================
// LIGHTBOX  — folder-scoped, images only
// ============================================================================

interface LightboxProps {
    images: ProjectFile[];   // already filtered to images from the folder
    startIndex: number;
    onClose: () => void;
    resolvedUrls: Record<string, string>;
    onImageError: (file: ProjectFile) => void;
}

const Lightbox: React.FC<LightboxProps> = ({ images, startIndex, onClose, resolvedUrls, onImageError }) => {
    const [idx, setIdx] = useState(startIndex);
    const total = images.length;
    const current = images[idx];

    const prev = useCallback(() => setIdx(i => (i - 1 + total) % total), [total]);
    const next = useCallback(() => setIdx(i => (i + 1) % total), [total]);

    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (e.key === 'ArrowLeft') prev();
            else if (e.key === 'ArrowRight') next();
            else if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, [prev, next, onClose]);

    useEffect(() => {
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = ''; };
    }, []);

    if (!current) return null;

    return (
        <div
            className="fixed inset-0 z-[200] bg-black/95 flex items-center justify-center"
            onClick={onClose}
        >
            {/* Close */}
            <button
                onClick={onClose}
                className="absolute top-4 right-4 p-2.5 text-white/70 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-all z-10"
            >
                <X size={22} />
            </button>

            {/* Counter */}
            {total > 1 && (
                <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10">
                    <span className="text-white/60 text-xs bg-black/50 px-3 py-1 rounded-full">
                        {idx + 1} / {total}
                    </span>
                </div>
            )}

            {/* Prev */}
            {total > 1 && (
                <button
                    onClick={e => { e.stopPropagation(); prev(); }}
                    className="absolute left-4 top-1/2 -translate-y-1/2 p-3 text-white/70 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-all z-10"
                >
                    <ChevronLeft size={28} />
                </button>
            )}

            {/* Main image */}
            {resolvedUrls[current.id] ? (
                <img
                    src={resolvedUrls[current.id]}
                    alt={current.name}
                    className="max-h-screen max-w-[calc(100vw-120px)] object-contain p-4 select-none rounded-lg"
                    onClick={e => e.stopPropagation()}
                    onError={() => onImageError(current)}
                />
            ) : (
                <div onClick={e => e.stopPropagation()}>
                    <Loader2 size={28} className="animate-spin text-white/50" />
                </div>
            )}

            {/* Next */}
            {total > 1 && (
                <button
                    onClick={e => { e.stopPropagation(); next(); }}
                    className="absolute right-4 top-1/2 -translate-y-1/2 p-3 text-white/70 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-all z-10"
                >
                    <ChevronRight size={28} />
                </button>
            )}

            {/* File name */}
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10">
                <span className="text-white/60 text-sm bg-black/50 px-4 py-1.5 rounded-full">
                    {current.name}
                </span>
            </div>

            {/* Thumbnail strip */}
            {total > 1 && (
                <div
                    className="absolute bottom-16 left-1/2 -translate-x-1/2 flex gap-2 z-10 max-w-[80vw] overflow-x-auto pb-1"
                    onClick={e => e.stopPropagation()}
                >
                    {images.map((img, i) => (
                        <button key={img.id} onClick={() => setIdx(i)} className="flex-shrink-0">
                            {resolvedUrls[img.id] ? (
                                <img
                                    src={resolvedUrls[img.id]}
                                    alt={img.name}
                                    className={`w-12 h-12 object-cover rounded-lg border-2 transition-all ${i === idx
                                        ? 'border-white opacity-100'
                                        : 'border-white/20 opacity-50 hover:opacity-80'
                                        }`}
                                    onError={() => onImageError(img)}
                                />
                            ) : (
                                <div className="w-12 h-12 rounded-lg border-2 border-white/20 bg-white/5 flex items-center justify-center">
                                    <Loader2 size={12} className="animate-spin text-white/40" />
                                </div>
                            )}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

// ============================================================================
// FILE THUMBNAIL
// ============================================================================

interface ThumbnailProps {
    file: ProjectFile;
    isGuest: boolean;
    /** Item 270: apaga quem enviou ou manager+ */
    canDelete: boolean;
    onImageClick: () => void;
    onDelete: () => void;
    resolvedUrls: Record<string, string>;
    onImageError: (file: ProjectFile) => void;
    onOpenFile: (file: ProjectFile) => void;
}

const FileThumbnail: React.FC<ThumbnailProps> = ({
    file, isGuest, canDelete, onImageClick, onDelete, resolvedUrls, onImageError, onOpenFile,
}) => {
    const kind = fileKind(file.file_type, file.name);
    const handleClick = () => {
        if (isImage(file)) {
            onImageClick();
        } else {
            // PDF: nova aba; os outros tipos (Word, Excel, PowerPoint, DWG…) abrem a janela de detalhes com "Baixar"
            // (Item 272.13) — ver handleOpenFile no componente principal.
            onOpenFile(file);
        }
    };

    return (
        <div
            onClick={handleClick}
            className="
                aspect-square bg-gray-100 rounded-xl border border-gray-200
                overflow-hidden relative cursor-pointer group
                hover:ring-2 hover:ring-primary-400 hover:border-primary-300
                transition-all duration-200 shadow-sm hover:shadow-md
            "
        >
            {isImage(file) ? (
                <>
                    {resolvedUrls[file.id] ? (
                        <img
                            src={resolvedUrls[file.id]}
                            alt={file.name}
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                            loading="lazy"
                            onError={() => onImageError(file)}
                        />
                    ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gray-50">
                            <Loader2 size={16} className="animate-spin text-gray-300" />
                        </div>
                    )}
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-all flex items-center justify-center">
                        <ZoomIn size={24} className="text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow-lg" />
                    </div>
                </>
            ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-3 gap-1.5">
                    {(() => { const { Icon, color } = KIND_ICON[kind.kind]; return <Icon size={32} className={color} />; })()}
                    <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wide">{kind.label}</span>
                </div>
            )}

            {/* Name + size strip */}
            <div className="
                absolute bottom-0 left-0 right-0
                bg-gradient-to-t from-black/70 via-black/40 to-transparent
                px-2 pt-4 pb-1.5
            ">
                <p className="text-white text-[10px] leading-tight font-medium truncate drop-shadow">
                    {file.name}
                </p>
                <p className="text-white/60 text-[9px]">{formatSize(file.file_size)}</p>
            </div>

            {/* Delete button — hidden for guests and, Item 270, for files someone else sent (revealed on group hover;
                Item 300 (R4-13): sempre visível em tela de toque, que não tem "passar o mouse") */}
            {!isGuest && canDelete && (
                <button
                    onClick={e => { e.stopPropagation(); onDelete(); }}
                    className="
                        absolute top-1.5 right-1.5 z-10
                        p-1 rounded-full bg-black/50 text-white/70
                        opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100
                        hover:bg-red-600 hover:text-white
                        transition-all
                    "
                    title="Excluir arquivo"
                >
                    <Trash2 size={12} />
                </button>
            )}
        </div>
    );
};

// ============================================================================
// FOLDER CARD
// ============================================================================

interface FolderCardProps {
    folder: ProjectFolder;
    isGuest: boolean;
    canAdd: boolean; // anexar: todos, menos o convidado do portal (Item 295, ajuste 4)
    canDeleteFile: (file: ProjectFile) => boolean;
    /** Item 306 (Bloco 21): a gestão qualquer pasta (com os arquivos — Item 301); abaixo dela, só a pasta que a pessoa criou
     *  e vazia */
    canDeleteFolder: boolean;
    onDeleteFolder: () => void;
    onUpload: (folderId: string, files: FileList) => void;
    onDelete: (file: ProjectFile) => void;
    onImageClick: (images: ProjectFile[], startIndex: number) => void;
    resolvedUrls: Record<string, string>;
    onImageError: (file: ProjectFile) => void;
    onOpenFile: (file: ProjectFile) => void;
}

const FolderCard: React.FC<FolderCardProps> = ({
    folder, isGuest, canAdd, canDeleteFile, canDeleteFolder, onDeleteFolder, onUpload, onDelete, onImageClick, resolvedUrls, onImageError, onOpenFile,
}) => {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const folderImages = folder.files.filter(isImage);

    const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            onUpload(folder.id, e.target.files);
            e.target.value = ''; // reset so same file can be re-uploaded if needed
        }
    };

    const handleImageClick = (file: ProjectFile) => {
        const imgIdx = folderImages.findIndex(f => f.id === file.id);
        onImageClick(folderImages, imgIdx >= 0 ? imgIdx : 0);
    };

    return (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm mb-6 w-full overflow-hidden">

            {/* Card header */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 bg-gray-50/50">
                <div className="flex items-center gap-2.5 min-w-0">
                    <FolderOpen size={18} className="text-primary-500 flex-shrink-0" />
                    <h3 className="text-base font-semibold text-gray-900 truncate">
                        {folder.name}
                    </h3>
                    <span className="text-xs text-gray-400 font-normal flex-shrink-0">
                        {folder.files.length} {folder.files.length === 1 ? 'arquivo' : 'arquivos'}
                    </span>
                </div>

                <div className="flex items-center flex-shrink-0">
                {/* Attach button — hidden for guests (Item 295, ajuste 4: dentro ou fora da equipe do projeto, todos anexam) */}
                {canAdd && (
                    <>
                        <button
                            onClick={() => fileInputRef.current?.click()}
                            className="
                                inline-flex items-center gap-1.5 px-3 py-1.5
                                text-xs font-medium text-gray-600
                                bg-white border border-gray-200 rounded-lg
                                hover:border-primary-300 hover:text-primary-700 hover:bg-primary-50
                                transition-all shadow-sm flex-shrink-0 ml-3
                            "
                        >
                            <Paperclip size={13} />
                            Anexar
                        </button>
                        <input
                            ref={fileInputRef}
                            type="file"
                            className="hidden"
                            accept={PROJECT_FILES_ACCEPT}
                            multiple
                            onChange={handleFileInput}
                        />
                    </>
                )}
                {/* Item 301 (parte 1): excluir a pasta com o que tiver dentro (a janela diz quantos arquivos e de quem) — só a
                    gestão; abaixo dela, a pasta vazia que a pessoa criou (Item 306) */}
                {!isGuest && canDeleteFolder && (
                    <button
                        onClick={onDeleteFolder}
                        className="ml-2 p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Excluir pasta"
                        aria-label={`Excluir a pasta ${folder.name}`}
                    >
                        <Trash2 size={14} />
                    </button>
                )}
                </div>
            </div>

            {/* File grid */}
            {folder.files.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 p-4">
                    {folder.files.map(file => (
                        <FileThumbnail
                            key={file.id}
                            file={file}
                            isGuest={isGuest}
                            canDelete={canDeleteFile(file)}
                            onImageClick={() => handleImageClick(file)}
                            onDelete={() => onDelete(file)}
                            resolvedUrls={resolvedUrls}
                            onImageError={onImageError}
                            onOpenFile={onOpenFile}
                        />
                    ))}

                    {/* Add slot — hidden for guests (Item 295, ajuste 4: dentro ou fora da equipe do projeto, todos anexam) */}
                    {canAdd && (
                        <button
                            onClick={() => fileInputRef.current?.click()}
                            className="
                                aspect-square rounded-xl border-2 border-dashed border-gray-200
                                flex flex-col items-center justify-center gap-1.5
                                text-gray-300 hover:text-primary-500 hover:border-primary-300
                                hover:bg-primary-50/50 transition-all cursor-pointer
                            "
                        >
                            <Plus size={22} />
                            <span className="text-[10px] font-medium">Adicionar</span>
                        </button>
                    )}
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center py-10 gap-2">
                    {canAdd ? (
                        <button
                            onClick={() => fileInputRef.current?.click()}
                            className="flex flex-col items-center gap-2 text-gray-300 hover:text-primary-400 transition-colors"
                        >
                            <Paperclip size={24} />
                            <span className="text-xs">Clique para anexar arquivos</span>
                        </button>
                    ) : (
                        <span className="text-sm text-gray-300 italic">Pasta vazia</span>
                    )}
                </div>
            )}
        </div>
    );
};

// ============================================================================
// MAIN COMPONENT
// ============================================================================

interface ProjectFilesTabProps {
    projectId: string;
    isGuest?: boolean;
}

const ProjectFilesTab: React.FC<ProjectFilesTabProps> = ({
    projectId,
    isGuest = false,
}) => {
    const [folders, setFolders] = useState<ProjectFolder[]>([]);
    // Item 274.13: avisos e confirmações pela janela do sistema (no lugar do alert/confirm do navegador)
    const { alert: systemAlert, confirm: systemConfirm, dialog: systemDialog } = useSystemDialog();
    const [loading, setLoading] = useState(true);
    // Item 270 (#65): todos criam pasta e enviam. Item 295 (ajuste 4): vale também fora da equipe do projeto (o Item 292 (c)
    // tinha tirado Nova Pasta, Anexar e Excluir de quem estava fora). Item 306 (Bloco 21): apagar arquivo é só da gestão; a
    // pasta, a gestão qualquer uma e os outros só a que criaram e vazia
    const projectAccess = useProjectAccess(isGuest ? null : projectId);
    const canAdd = !isGuest && projectAccess.canAddContent;
    const [uploading, setUploading] = useState(false);   // global upload indicator

    // Lightbox state
    const [lightbox, setLightbox] = useState<{
        images: ProjectFile[];
        startIndex: number;
    } | null>(null);

    // Cache de signed URLs já resolvidas, por file.id (só imagens — PDFs são
    // resolvidos sob demanda no clique, ver handleOpenFile).
    const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});
    // Contador de tentativas de re-resolução via onError, por file.id — não
    // precisa disparar re-render, então fica em ref, não em state.
    const retryCountRef = useRef<Record<string, number>>({});

    // ── Resolução de signed URL (só imagens) ────────────────────────────────────
    const resolveFileUrls = useCallback(async (files: ProjectFile[]) => {
        const images = files.filter(isImage);
        if (images.length === 0) return;
        const entries = await Promise.all(
            images.map(async (file) => {
                const path = extractStoragePath(file.file_path, BUCKET_NAME);
                if (!path) return [file.id, null] as const;
                const result = await resolveSignedUrl(BUCKET_NAME, path);
                return [file.id, result.success ? result.url ?? null : null] as const;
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

    // Fallback reativo: dispara quando uma <img> falha ao carregar (signed URL
    // expirada). Re-resolve, até MAX_RETRY_ATTEMPTS — depois disso, desiste.
    const handleImageError = useCallback((file: ProjectFile) => {
        const attempts = retryCountRef.current[file.id] ?? 0;
        if (attempts >= MAX_RETRY_ATTEMPTS) return;
        retryCountRef.current[file.id] = attempts + 1;
        resolveFileUrls([file]);
    }, [resolveFileUrls]);

    // Item 272.13: arquivo que o navegador não mostra (Word, Excel, PowerPoint, DWG…) abre a janela de detalhes
    const [fileInfo, setFileInfo] = useState<ProjectFile | null>(null);
    const [downloading, setDownloading] = useState(false);

    // PDFs: resolvidos sob demanda, de forma síncrona dentro do próprio clique
    // — sem cache, sem estado persistente, é um disparo único. Os outros tipos vão para a janela (Item 272.13).
    const handleOpenFile = useCallback(async (file: ProjectFile) => {
        const kind = fileKind(file.file_type, file.name);
        if (!isBrowserViewable(kind)) { setFileInfo(file); return; }
        const path = extractStoragePath(file.file_path, BUCKET_NAME);
        if (!path) {
            await systemAlert('Não foi possível localizar este arquivo no Storage.');
            return;
        }
        const result = await resolveSignedUrl(BUCKET_NAME, path);
        if (!result.success || !result.url) {
            await systemAlert(`Erro ao abrir arquivo: ${result.error || 'signed URL não gerada'}`);
            return;
        }
        window.open(result.url, '_blank', 'noopener,noreferrer');
    }, []);

    // Item 272.13: "Baixar" — URL assinada em modo download (Content-Disposition), só quando a pessoa pede
    const handleDownload = useCallback(async (file: ProjectFile) => {
        const path = extractStoragePath(file.file_path, BUCKET_NAME);
        if (!path) { await systemAlert('Não foi possível localizar este arquivo no Storage.'); return; }
        setDownloading(true);
        try {
            const result = await resolveSignedUrl(BUCKET_NAME, path, undefined, { download: file.name });
            if (!result.success || !result.url) { await systemAlert(`Erro ao baixar arquivo: ${result.error || 'signed URL não gerada'}`); return; }
            const a = document.createElement('a');
            a.href = result.url; a.download = file.name; a.rel = 'noopener';
            document.body.appendChild(a); a.click(); a.remove();
        } finally {
            setDownloading(false);
        }
    }, []);

    // ── Data loading ───────────────────────────────────────────────────────────
    const load = useCallback(async () => {
        setLoading(true);
        const data = await projectFilesService.getFoldersWithFiles(projectId);
        setFolders(data);
        await resolveFileUrls(data.flatMap(f => f.files));
        setLoading(false);
    }, [projectId, resolveFileUrls]);

    useEffect(() => { load(); }, [load]);

    // Renovação proativa: re-resolve todas as imagens visíveis periodicamente,
    // com margem antes da expiração de 1h — reduz a chance de alguém ver o
    // fallback de onError na prática, mas não substitui ele.
    useEffect(() => {
        const allImages = folders.flatMap(f => f.files).filter(isImage);
        if (allImages.length === 0) return;
        const interval = setInterval(() => {
            resolveFileUrls(allImages);
        }, PROACTIVE_REFRESH_INTERVAL_MS);
        return () => clearInterval(interval);
    }, [folders, resolveFileUrls]);

    // ── Actions ────────────────────────────────────────────────────────────────

    const handleCreateFolder = async () => {
        const name = await systemDialogs.prompt('Nome da nova pasta:', { title: 'Nova pasta', confirmLabel: 'Criar pasta', placeholder: 'Ex.: Levantamento' });
        if (!name?.trim()) return;
        const res = await projectFilesService.createFolder(projectId, name);
        if (res.success) {
            await load();
        } else {
            await systemAlert(`Erro ao criar pasta: ${res.error}`);
        }
    };

    const handleUpload = async (folderId: string, files: FileList) => {
        setUploading(true);
        const fileArray = Array.from(files);
        const errors: string[] = [];

        for (const file of fileArray) {
            // Item 271.21 (#48/#49): tipo e tamanho conferidos antes do envio (limites do bucket, Item 261). Regra de arquivos
            // (10/11/2026): o tipo é conferido pelo CONTEÚDO — os recusados ficam na lista da janela, os aceitos são enviados.
            const rejected = await checkProjectFile(file);
            if (rejected) { errors.push(rejected); continue; }
            const res = await projectFilesService.uploadFile(projectId, folderId, file);
            if (!res.success) errors.push(`${file.name}: ${res.error}`);
        }

        await load();
        setUploading(false);

        if (errors.length > 0) {
            await systemAlert(`Alguns arquivos não puderam ser enviados:\n\n${errors.join('\n')}\n\nAceitos: ${PROJECT_FILES_HUMAN_TYPES}`);
        }
    };

    const handleDelete = async (file: ProjectFile) => {
        // Item 299 (D7): janela vermelha "Excluir"
        const confirmed = await systemConfirm(
            `Excluir permanentemente "${file.name}"?\n\nEsta ação não pode ser desfeita.`,
            { title: 'Excluir arquivo', confirmLabel: 'Excluir', danger: true }
        );
        if (!confirmed) return;

        const res = await projectFilesService.deleteFile(file.id, file.file_path);
        if (res.success) {
            setResolvedUrls(prev => {
                const { [file.id]: _removed, ...rest } = prev;
                return rest;
            });
            delete retryCountRef.current[file.id];
            await load();
        } else {
            await systemAlert(`Erro ao excluir arquivo: ${res.error}`);
        }
    };

    // Item 301 (parte 1, muda a D6 do Item 299): a pasta sai com os arquivos dentro — janela vermelha com quantos e de quem
    // e "excluir" digitado; os arquivos saem também do armazenamento. Item 306 (Bloco 21, resposta 5): só a gestão exclui a
    // pasta com arquivos; Coordenador e Colaborador excluem só a pasta que criaram e vazia (confirmação simples).
    const handleDeleteFolder = async (folder: ProjectFolder) => {
        const title = 'Excluir pasta';
        const impact = await projectFilesService.getFolderDeleteImpact(folder.id);
        if (!impact.success || !impact.files || !impact.uploaders) {
            await systemAlert(`Não foi possível ler os arquivos da pasta: ${impact.error || 'erro desconhecido'}.`, { title });
            return;
        }
        const files = impact.files;
        if (files.length === 0) {
            const confirmed = await systemConfirm(
                `Excluir a pasta "${folder.name}"? Ela está vazia.`,
                { title, confirmLabel: 'Excluir', danger: true }
            );
            if (!confirmed) return;
            const res = await projectFilesService.deleteFolder(folder.id);
            if (!res.success) await systemAlert(res.error || 'Não foi possível excluir a pasta.', { title });
            await load();
            return;
        }
        const quem = impact.uploaders.map((u) => `${u.name} (${u.count})`).join(', ');
        const n = files.length;
        const nArq = n === 1 ? '1 arquivo' : `${n} arquivos`;
        if (!projectAccess.isManagerPlus) {
            await systemAlert(
                `A pasta "${folder.name}" tem ${nArq} — arquivos de: ${quem}.\n\nVocê só exclui uma pasta vazia, criada por você. A pasta com arquivos é excluída pela gestão (${managementLabels()}).`,
                { title }
            );
            return;
        }
        const ok = await confirmByTyping(
            `Excluir a pasta "${folder.name}" e ${n === 1 ? 'o arquivo' : `os ${n} arquivos`} dentro dela?\n\nArquivos de: ${quem}.\n\n${n === 1 ? 'Ele sai' : 'Eles saem'} do sistema e do armazenamento — não dá para desfazer.`,
            { title: `Excluir pasta com ${nArq}` }
        );
        if (!ok) return;
        const res = await projectFilesService.deleteFolderWithFiles(folder.id, files);
        if (!res.success) await systemAlert(res.error || 'Não foi possível excluir a pasta.', { title });
        else if (res.warning) await systemAlert(res.warning, { title });
        setResolvedUrls((prev) => {
            const next = { ...prev };
            files.forEach((f) => { delete next[f.id]; delete retryCountRef.current[f.id]; });
            return next;
        });
        await load();
    };

    // ── Render ─────────────────────────────────────────────────────────────────

    if (loading) {
        return (
            <div className="flex items-center justify-center py-24">
                <Loader2 size={28} className="animate-spin text-primary-400" />
            </div>
        );
    }

    return (<>{systemDialog}
        <div className="p-6">

            {/* Lightbox */}
            {lightbox && (
                <Lightbox
                    images={lightbox.images}
                    startIndex={lightbox.startIndex}
                    onClose={() => setLightbox(null)}
                    resolvedUrls={resolvedUrls}
                    onImageError={handleImageError}
                />
            )}

            {/* Item 272.13: detalhes do arquivo que o navegador não mostra — nome, tamanho, tipo, data; Baixar / Fechar */}
            {fileInfo && (() => {
                const kind = fileKind(fileInfo.file_type, fileInfo.name);
                const { Icon, color } = KIND_ICON[kind.kind];
                return (
                    <div className="fixed inset-0 z-[9999] bg-black/50 flex items-center justify-center p-4" onClick={() => setFileInfo(null)}>
                        <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden" onClick={e => e.stopPropagation()}>
                            <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-100 bg-gray-50/50">
                                <Icon size={22} className={color} />
                                <h2 className="text-base font-bold text-gray-800 truncate flex-1">{fileInfo.name}</h2>
                                <button type="button" onClick={() => setFileInfo(null)} className="p-1 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600" aria-label="Fechar"><X size={18} /></button>
                            </div>
                            <dl className="px-6 py-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                                <dt className="text-gray-400">Tipo</dt><dd className="text-gray-800 font-medium">{kind.label}</dd>
                                <dt className="text-gray-400">Tamanho</dt><dd className="text-gray-800 font-medium">{formatSize(fileInfo.file_size)}</dd>
                                <dt className="text-gray-400">Enviado em</dt><dd className="text-gray-800 font-medium">{formatDateTime(fileInfo.created_at)}</dd>
                            </dl>
                            <p className="px-6 pb-2 text-xs text-gray-400">Este tipo de arquivo não abre dentro do sistema — baixe para abrir no programa dele.</p>
                            <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex justify-end gap-2">
                                <button type="button" onClick={() => setFileInfo(null)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm font-medium">Fechar</button>
                                <button type="button" disabled={downloading} onClick={() => void handleDownload(fileInfo)} className="px-4 py-2 bg-primary-600 text-white hover:bg-primary-700 rounded-lg text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50">
                                    {downloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Baixar
                                </button>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* Global upload indicator */}
            {uploading && (
                <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 bg-white border border-gray-200 rounded-xl px-4 py-3 shadow-xl text-sm font-medium text-gray-700">
                    <Loader2 size={16} className="animate-spin text-primary-500" />
                    Enviando arquivos...
                </div>
            )}

            {/* Top action bar */}
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h2 className="text-base font-semibold text-gray-800">Arquivos do Projeto</h2>
                    <p className="text-sm text-gray-400 mt-0.5">
                        {isGuest
                            ? 'Visualize os arquivos compartilhados pelo escritório.'
                            : 'Organize renders, executivos e referências em pastas.'}
                    </p>
                </div>

                {/* + Nova Pasta — hidden for guests (Item 295, ajuste 4: dentro ou fora da equipe do projeto, todos anexam) */}
                {canAdd && (
                    <button
                        onClick={handleCreateFolder}
                        className="
                            inline-flex items-center gap-2 px-4 py-2
                            bg-primary-600 hover:bg-primary-700 text-white
                            text-sm font-semibold rounded-xl shadow-sm hover:shadow-md transition-all
                        "
                    >
                        <Plus size={16} />
                        Nova Pasta
                    </button>
                )}
            </div>

            {/* Folder list */}
            {folders.length > 0 ? (
                folders.map(folder => (
                    <FolderCard
                        key={folder.id}
                        folder={folder}
                        isGuest={isGuest}
                        canAdd={canAdd}
                        canDeleteFile={(file) => projectAccess.canDeleteContent(file.created_by)}
                        canDeleteFolder={projectAccess.canDeleteFolder(folder.created_by, folder.files.length === 0)}
                        onDeleteFolder={() => handleDeleteFolder(folder)}
                        onUpload={handleUpload}
                        onDelete={handleDelete}
                        onImageClick={(images, startIndex) => setLightbox({ images, startIndex })}
                        resolvedUrls={resolvedUrls}
                        onImageError={handleImageError}
                        onOpenFile={handleOpenFile}
                    />
                ))
            ) : (
                <div className="flex flex-col items-center justify-center py-24 text-center">
                    <div className="w-16 h-16 rounded-2xl bg-gray-100 flex items-center justify-center mb-4">
                        <FolderOpen size={28} className="text-gray-300" />
                    </div>
                    <h3 className="text-base font-medium text-gray-700 mb-1">Nenhuma pasta ainda</h3>
                    <p className="text-sm text-gray-400 mb-6">
                        {isGuest
                            ? 'O escritório ainda não compartilhou arquivos neste projeto.'
                            : canAdd
                                ? 'Crie sua primeira pasta para organizar os arquivos do projeto.'
                                : 'Ainda não há arquivos neste projeto.'}
                    </p>
                    {canAdd && (
                        <button
                            onClick={handleCreateFolder}
                            className="
                                inline-flex items-center gap-2 px-5 py-2.5
                                bg-primary-600 hover:bg-primary-700 text-white
                                text-sm font-semibold rounded-xl shadow-sm transition-all
                            "
                        >
                            <Plus size={16} />
                            Criar Primeira Pasta
                        </button>
                    )}
                </div>
            )}
        </div>
    </>);
};

export default ProjectFilesTab;
