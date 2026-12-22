import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Image as ImageIcon, Trash2, X, ChevronLeft, ChevronRight, Loader2, Upload } from 'lucide-react';
import { useTheme } from '../../../contexts/ThemeContext';
import { projectReferencesService, ProjectReference } from '../../../services/projectReferencesService';
import { extractStoragePath, resolveSignedUrl } from '../../../services/storageUrls';
import { useProjectAccess } from '../../../hooks/useProjectAccess.ts';
import { systemDialogs } from '../../../utils/systemDialogs.ts';
import { acceptAttribute, acceptedTypesLabel, checkUploadFile } from '../../../utils/fileAcceptance.ts';
import { PROJECT_FILES_MAX_BYTES } from '../../../utils/projectFileTypes.ts';

// ============================================================================
// ProjectReferencesCard
// Grid de referências visuais (imagens) de um projeto com upload múltiplo,
// lightbox de navegação e deleção por hover e dentro do modal.
//
// Etapa 2 da migração de leitura sem autenticação (Item 1 da auditoria de
// segurança) — imagens não são mais lidas direto de `ref.url` (URL pública
// permanente); toda exibição passa por signed URL resolvida sob demanda
// (storageUrls.resolveSignedUrl) e cacheada em `resolvedUrls`.
// `extractStoragePath` aceita tanto o formato antigo (URL pública completa,
// gravado por projectReferencesService.ts até a Etapa 3) quanto o novo
// (path puro, pós-Etapa 3) — o componente funciona com os dois sem mudança.
// ============================================================================

const BUCKET_NAME = 'project-files';

// expiresIn de resolveSignedUrl é 1h (ver storageUrls.ts) — renovação
// proativa a cada 50min, com margem antes da expiração real.
const PROACTIVE_REFRESH_INTERVAL_MS = 50 * 60 * 1000;

// Limite de novas tentativas de re-resolução por imagem via onError —
// evita loop infinito se o objeto realmente não existir mais no Storage
// (nesse caso, depois do limite, a imagem fica quebrada mesmo, não é bug).
const MAX_RETRY_ATTEMPTS = 2;

interface Props {
    projectId: string;
    isGuest?: boolean;
}

const ProjectReferencesCard: React.FC<Props> = ({ projectId, isGuest = false }) => {
    const { primaryColor } = useTheme();
    // Item 270 (#65): todos anexam, dentro ou fora da equipe do projeto (Item 295, ajuste 4); o convidado só vê.
    // Item 306 (Bloco 21): apagar referência é só da gestão (antes, quem anexou também)
    const projectAccess = useProjectAccess(isGuest ? null : projectId);
    const canAddRef = !isGuest && projectAccess.canAddContent;
    const canDeleteRef = !isGuest && projectAccess.canDeleteContent();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [references, setReferences] = useState<ProjectReference[]>([]);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    // Cache de signed URLs já resolvidas, por reference.id — evita re-resolver
    // a mesma imagem a cada render.
    const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});
    // Contador de tentativas de re-resolução via onError, por reference.id —
    // não precisa disparar re-render, então fica em ref, não em state.
    const retryCountRef = useRef<Record<string, number>>({});

    // Lightbox state
    const [lightboxOpen, setLightboxOpen] = useState(false);
    const [lightboxIndex, setLightboxIndex] = useState(0);

    // ── Resolução de signed URL ─────────────────────────────────────────────────
    // Resolve (ou re-resolve) a signed URL de uma lista de referências e funde
    // no cache. Usada no load inicial, após upload, na renovação proativa por
    // timer, e no fallback de onError (re-resolução reativa).
    const resolveReferenceUrls = useCallback(async (refs: ProjectReference[]) => {
        if (refs.length === 0) return;
        const entries = await Promise.all(
            refs.map(async (ref) => {
                const path = extractStoragePath(ref.url, BUCKET_NAME);
                if (!path) return [ref.id, null] as const;
                const result = await resolveSignedUrl(BUCKET_NAME, path);
                return [ref.id, result.success ? result.url ?? null : null] as const;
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
    // expirada, por exemplo). Re-resolve uma URL nova, até MAX_RETRY_ATTEMPTS —
    // depois disso, desiste (evita loop infinito se o arquivo não existir mais).
    const handleImageError = useCallback((ref: ProjectReference) => {
        const attempts = retryCountRef.current[ref.id] ?? 0;
        if (attempts >= MAX_RETRY_ATTEMPTS) return;
        retryCountRef.current[ref.id] = attempts + 1;
        resolveReferenceUrls([ref]);
    }, [resolveReferenceUrls]);

    // ── Carregamento inicial ──────────────────────────────────────────────────
    const loadReferences = useCallback(async () => {
        const res = await projectReferencesService.getReferences(projectId);
        if (res.success && res.data) {
            setReferences(res.data);
            await resolveReferenceUrls(res.data);
        }
        setLoading(false);
    }, [projectId, resolveReferenceUrls]);

    useEffect(() => { loadReferences(); }, [loadReferences]);

    // Renovação proativa: re-resolve todas as URLs visíveis periodicamente,
    // com margem antes da expiração de 1h — reduz a chance de alguém ver o
    // fallback de onError na prática, mas não substitui ele.
    useEffect(() => {
        if (references.length === 0) return;
        const interval = setInterval(() => {
            resolveReferenceUrls(references);
        }, PROACTIVE_REFRESH_INTERVAL_MS);
        return () => clearInterval(interval);
    }, [references, resolveReferenceUrls]);

    // ── Upload de múltiplos arquivos ──────────────────────────────────────────
    // Regra de arquivos (10/11/2026): cada arquivo conferido pelo CONTEÚDO antes do envio (perfil "imagens", limite do
    // bucket) — os recusados ficam na lista da janela, com o nome na frente; os aceitos são enviados
    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;

        setUploading(true);
        const errors: string[] = [];
        const accepted: File[] = [];
        for (const f of files) {
            const check = await checkUploadFile(f, 'imagens', { maxBytes: PROJECT_FILES_MAX_BYTES });
            if (check.ok) accepted.push(f);
            else errors.push(`${f.name}: ${check.message}`);
        }
        const results = await Promise.all(
            accepted.map(f => projectReferencesService.uploadReference(projectId, f))
        );
        const newRefs = results
            .filter(r => r.success && r.data)
            .map(r => r.data as ProjectReference);
        results.forEach((r, i) => { if (!r.success) errors.push(`${accepted[i].name}: ${r.error || 'não pôde ser anexada.'}`); });
        if (errors.length > 0) {
            void systemDialogs.alert(`${errors.length === 1 && files.length === 1 ? 'A referência não pôde ser anexada' : 'Algumas referências não puderam ser anexadas'}:\n\n${errors.join('\n')}\n\nAceitas: ${acceptedTypesLabel('imagens')}, até 25 MB cada.`);
        }
        setReferences(prev => [...prev, ...newRefs]);
        await resolveReferenceUrls(newRefs);
        setUploading(false);

        // Reseta input para permitir re-seleção dos mesmos ficheiros
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    // ── Deleção ───────────────────────────────────────────────────────────────
    const handleDelete = async (ref: ProjectReference, e?: React.MouseEvent) => {
        e?.stopPropagation();
        // Item 299 (D7, resposta 11): antes apagava no clique, sem perguntar (com a imagem)
        const ok = await systemDialogs.confirm(
            `Remover a referência "${ref.name}"? A imagem sai do projeto e não dá para desfazer.`,
            { title: 'Remover referência', confirmLabel: 'Remover', danger: true }
        );
        if (!ok) return;
        setDeletingId(ref.id);
        const res = await projectReferencesService.deleteReference(ref.id, ref.url);
        if (res.success) {
            setReferences(prev => {
                const next = prev.filter(r => r.id !== ref.id);
                // Ajusta índice do lightbox se necessário
                if (lightboxOpen) {
                    if (next.length === 0) setLightboxOpen(false);
                    else if (lightboxIndex >= next.length) setLightboxIndex(next.length - 1);
                }
                return next;
            });
            setResolvedUrls(prev => {
                const { [ref.id]: _removed, ...rest } = prev;
                return rest;
            });
            delete retryCountRef.current[ref.id];
        } else {
            void systemDialogs.alert(res.error || 'Não foi possível apagar a referência.');
        }
        setDeletingId(null);
    };

    // ── Lightbox ──────────────────────────────────────────────────────────────
    const openLightbox = (index: number) => {
        setLightboxIndex(index);
        setLightboxOpen(true);
    };

    const closeLightbox = () => setLightboxOpen(false);

    const goPrev = (e: React.MouseEvent) => {
        e.stopPropagation();
        setLightboxIndex(i => (i > 0 ? i - 1 : references.length - 1));
    };

    const goNext = (e: React.MouseEvent) => {
        e.stopPropagation();
        setLightboxIndex(i => (i < references.length - 1 ? i + 1 : 0));
    };

    // Fechar com Escape e navegar com teclas
    useEffect(() => {
        if (!lightboxOpen) return;
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') closeLightbox();
            if (e.key === 'ArrowLeft') setLightboxIndex(i => (i > 0 ? i - 1 : references.length - 1));
            if (e.key === 'ArrowRight') setLightboxIndex(i => (i < references.length - 1 ? i + 1 : 0));
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [lightboxOpen, references.length]);

    // ── Render ────────────────────────────────────────────────────────────────
    return (
        <>
            {/* ── CARD ──────────────────────────────────────────────────────────── */}
            <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">

                {/* Header */}
                <div className="flex items-center justify-between mb-4">
                    <h4 className="text-sm font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2">
                        <ImageIcon size={14} style={{ color: primaryColor }} />
                        Referências
                    </h4>

                    {canAddRef && (
                        <>
                            <button
                                onClick={() => fileInputRef.current?.click()}
                                disabled={uploading}
                                className="flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-gray-600 bg-gray-50 border border-gray-200 rounded-lg hover:bg-gray-100 transition-colors disabled:opacity-50"
                            >
                                {uploading ? (
                                    <Loader2 size={12} className="animate-spin" />
                                ) : (
                                    <Upload size={12} />
                                )}
                                {uploading ? 'Enviando...' : 'Anexar'}
                            </button>

                            {/* Input escondido */}
                            <input
                                ref={fileInputRef}
                                type="file"
                                multiple
                                accept={acceptAttribute('imagens')}
                                className="hidden"
                                onChange={handleFileChange}
                            />
                        </>
                    )}
                </div>

                {/* Grid de thumbnails */}
                {loading ? (
                    <div className="flex items-center justify-center h-24">
                        <Loader2 size={20} className="animate-spin text-gray-300" />
                    </div>
                ) : references.length === 0 ? (
                    <p className="text-sm text-gray-400 italic text-center py-4">
                        Nenhuma referência adicionada.
                    </p>
                ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
                        {references.map((ref, idx) => (
                            <div
                                key={ref.id}
                                className="relative group aspect-square cursor-pointer rounded-lg overflow-hidden border border-gray-100"
                                onClick={() => openLightbox(idx)}
                            >
                                {resolvedUrls[ref.id] ? (
                                    <img
                                        src={resolvedUrls[ref.id]}
                                        alt={ref.name}
                                        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                                        loading="lazy"
                                        onError={() => handleImageError(ref)}
                                    />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center bg-gray-50">
                                        <Loader2 size={16} className="animate-spin text-gray-300" />
                                    </div>
                                )}

                                {/* Botão de deletar — oculto para convidados */}
                                {canDeleteRef && (
                                    <button
                                        onClick={(e) => handleDelete(ref, e)}
                                        disabled={deletingId === ref.id}
                                        className="absolute top-1 right-1 p-0.5 bg-black/60 hover:bg-red-600 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                                        title="Remover referência"
                                    >
                                        {deletingId === ref.id
                                            ? <Loader2 size={11} className="animate-spin" />
                                            : <Trash2 size={11} />
                                        }
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* ── LIGHTBOX MODAL ────────────────────────────────────────────────── */}
            {lightboxOpen && references[lightboxIndex] && (
                <div
                    className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center"
                    onClick={closeLightbox}
                >
                    {/* Botão fechar */}
                    <button
                        onClick={closeLightbox}
                        className="absolute top-4 right-4 p-2 text-white/70 hover:text-white transition-colors"
                    >
                        <X size={28} />
                    </button>

                    {/* Contador */}
                    <div className="absolute top-5 left-1/2 -translate-x-1/2 text-white/50 text-sm">
                        {lightboxIndex + 1} / {references.length}
                    </div>

                    {/* Imagem principal */}
                    <div
                        className="relative max-w-5xl max-h-[80vh] w-full px-16 flex items-center justify-center"
                        onClick={e => e.stopPropagation()}
                    >
                        {resolvedUrls[references[lightboxIndex].id] ? (
                            <img
                                src={resolvedUrls[references[lightboxIndex].id]}
                                alt={references[lightboxIndex].name}
                                className="max-h-[80vh] max-w-full object-contain rounded-lg shadow-2xl"
                                onError={() => handleImageError(references[lightboxIndex])}
                            />
                        ) : (
                            <Loader2 size={28} className="animate-spin text-white/50" />
                        )}
                    </div>

                    {/* Navegação lateral */}
                    {references.length > 1 && (
                        <>
                            <button
                                onClick={goPrev}
                                className="absolute left-4 top-1/2 -translate-y-1/2 p-2 text-white/70 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-colors"
                            >
                                <ChevronLeft size={28} />
                            </button>
                            <button
                                onClick={goNext}
                                className="absolute right-4 top-1/2 -translate-y-1/2 p-2 text-white/70 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-colors"
                            >
                                <ChevronRight size={28} />
                            </button>
                        </>
                    )}

                    {/* Footer: nome [+ botão delete se não for convidado] */}
                    <div
                        className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-4"
                        onClick={e => e.stopPropagation()}
                    >
                        <span className="text-white/60 text-sm truncate max-w-xs">
                            {references[lightboxIndex].name}
                        </span>
                        {references[lightboxIndex] && canDeleteRef && (
                            <button
                                onClick={(e) => handleDelete(references[lightboxIndex], e)}
                                disabled={deletingId === references[lightboxIndex]?.id}
                                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-400 hover:text-red-300 bg-white/10 hover:bg-white/20 rounded-lg transition-colors"
                            >
                                {deletingId === references[lightboxIndex]?.id
                                    ? <Loader2 size={12} className="animate-spin" />
                                    : <Trash2 size={12} />
                                }
                                Remover
                            </button>
                        )}
                    </div>
                </div>
            )}
        </>
    );
};

export default ProjectReferencesCard;
