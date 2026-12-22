import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Loader2, Package, X } from 'lucide-react';
import { projectItemService, type ProjectItem } from '../../../services/projectItemService';
import { extractStoragePath, resolveSignedUrls } from '../../../services/storageUrls';
import { useTheme } from '../../../contexts/ThemeContext';

// Item 302 (Parte 9): a pré-visualização de um item de "Eletros e mobiliário" (foto grande, nome, dimensões, observações,
// link), só para ver — era um bloco do ProjectItemsCard (Item 270, R2b); agora também abre pela LEITURA do briefing (o
// item sublinhado) e pelo portal. A linha do briefing ("Cozinha · do briefing · 2 un. · Já possui") vem pronta de quem
// chama. A foto: quem já tem a URL assinada passa `url`; sem ela, o componente resolve (bucket project-files).
// Ajuste 8 dos testes do Pedro (02/11/2026): com `parts` (o clique da leitura num item DIVIDIDO), a janela mostra TODAS
// as partes — foto, quantidade e detalhe de cada uma —, não só a primeira.
// Ajuste 9: VÁRIAS FOTOS por item — a janela lista a pasta do item (projectItemService.listPhotos), mostra a capa grande e
// as miniaturas; o clique numa miniatura troca a foto grande. Cada parte tem a própria galeria.

const BUCKET_NAME = 'project-files';

const safeHttpUrl = (url: string | null | undefined): string | null => {
    const trimmed = (url || '').trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : null;
};

/** uma parte de um item dividido (ajuste 8) */
export interface ProjectItemPreviewPart {
    item: ProjectItem;
    /** a quantidade desta parte */
    qtd: number;
}

export interface ProjectItemPreviewProps {
    item: ProjectItem;
    /** as partes de um item dividido (2 ou mais) — a janela lista todas; sem isso, só `item` */
    parts?: ProjectItemPreviewPart[];
    /** URL assinada já resolvida (o card tem o cache); sem ela, resolve aqui */
    url?: string;
    /** "Cozinha · do briefing · 2 un. · Já possui" */
    briefingLine?: string;
    /** posição na lista ("2 / 7") e as setas — só quando há lista */
    index?: number;
    total?: number;
    onPrev?: () => void;
    onNext?: () => void;
    onImageError?: () => void;
    onClose: () => void;
}

/**
 * As fotos de um item (ajuste 9), capa primeiro: a capa pela URL que quem chama já tem (`url`) ou assinada aqui; as
 * outras lidas da pasta do item e assinadas num lote. `loading` enquanto a pasta não chegou.
 */
const useItemPhotos = (item: ProjectItem, url?: string): { urls: string[]; loading: boolean } => {
    const [urls, setUrls] = useState<string[]>(url ? [url] : []);
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        let cancelled = false;
        setUrls(url ? [url] : []);
        setLoading(true);
        (async () => {
            const res = await projectItemService.listPhotos(item);
            const capa = extractStoragePath(item.image_url, BUCKET_NAME) || null;
            const toSign = res.paths.filter((p) => !(url && p === capa));
            const signed = await resolveSignedUrls(BUCKET_NAME, toSign);
            if (cancelled) return;
            setUrls(res.paths.map((p) => (url && p === capa ? url : signed[p])).filter((u): u is string => !!u));
            setLoading(false);
        })();
        return () => {
            cancelled = true;
        };
    }, [item.id, item.image_url, url]);
    return { urls, loading };
};

/** a galeria de um item: a foto grande (ou a da parte) e as miniaturas quando há mais de uma (ajuste 9) */
const Gallery: React.FC<{ item: ProjectItem; url?: string; compact?: boolean; onImageError?: () => void }> = ({ item, url, compact, onImageError }) => {
    const { urls, loading } = useItemPhotos(item, url);
    const [current, setCurrent] = useState(0);
    useEffect(() => setCurrent(0), [item.id]);
    const main = urls[Math.min(current, Math.max(0, urls.length - 1))];
    const waiting = loading && urls.length === 0 && !!item.image_url;
    const empty = !waiting && urls.length === 0;
    const mainBox = compact ? 'w-28 h-28 sm:w-36 sm:h-36 shrink-0 rounded-lg bg-gray-900 flex items-center justify-center overflow-hidden' : 'bg-gray-900 flex items-center justify-center min-h-[12rem] shrink-0';
    return (
        <div className={compact ? 'shrink-0' : 'shrink-0'} data-galeria={urls.length}>
            <div className={mainBox}>
                {main ? (
                    <img src={main} alt={item.name} className={compact ? 'w-full h-full object-contain' : 'max-h-[55vh] max-w-full object-contain'} onError={current === 0 ? onImageError : undefined} />
                ) : waiting ? (
                    <Loader2 size={compact ? 20 : 28} className="animate-spin text-white/50" />
                ) : empty ? (
                    <div className={`flex flex-col items-center gap-1 text-gray-500 ${compact ? '' : 'py-12 gap-2'}`}>
                        <Package size={compact ? 24 : 40} />
                        <span className={compact ? 'text-[10px]' : 'text-xs'}>Sem foto</span>
                    </div>
                ) : null}
            </div>
            {urls.length > 1 && (
                <div className={`flex gap-1.5 overflow-x-auto ${compact ? 'mt-1.5 w-28 sm:w-36' : 'bg-gray-900 px-4 pb-3'}`} role="tablist" aria-label="Fotos do item">
                    {urls.map((u, i) => (
                        <button
                            key={u}
                            type="button"
                            role="tab"
                            aria-selected={i === current}
                            onClick={() => setCurrent(i)}
                            className={`shrink-0 overflow-hidden rounded border-2 ${compact ? 'h-8 w-8' : 'h-14 w-14'} ${i === current ? 'border-white' : 'border-transparent opacity-70 hover:opacity-100'}`}
                            title={i === 0 ? 'Capa' : `Foto ${i + 1}`}
                        >
                            <img src={u} alt={`Foto ${i + 1}`} className="h-full w-full object-cover" />
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

/** os dados de um item (dimensões, observações, link) — a janela de um item só e cada parte usam o mesmo bloco */
const ItemDetails: React.FC<{ item: ProjectItem; compact?: boolean }> = ({ item, compact }) => {
    const { primaryColor } = useTheme();
    const link = safeHttpUrl(item.link_url);
    const cls = compact ? 'space-y-2' : 'space-y-4';
    return (
        <div className={cls}>
            {item.dimensions && (
                <div>
                    <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Dimensões</p>
                    <p className="text-sm text-gray-700 font-mono break-words">{item.dimensions}</p>
                </div>
            )}
            {item.notes && (
                <div>
                    <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Observações</p>
                    <p className="text-sm text-gray-700 whitespace-pre-wrap break-words">{item.notes}</p>
                </div>
            )}
            {item.link_url && (
                <div>
                    <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Link de Compra / Referência</p>
                    {link ? (
                        <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium break-all hover:underline" style={{ color: primaryColor }}>
                            <ExternalLink size={14} className="shrink-0" /> {link}
                        </a>
                    ) : (
                        <p className="text-sm text-gray-700 break-all">{item.link_url}</p>
                    )}
                </div>
            )}
            {!compact && <p className="text-xs text-gray-400">Cadastrado em {new Date(item.created_at).toLocaleDateString('pt-BR')}</p>}
        </div>
    );
};

/** uma parte de um item dividido: foto à esquerda, "Parte N · X un." e os dados (ajuste 8) */
const PartBlock: React.FC<{ part: ProjectItemPreviewPart; index: number }> = ({ part, index }) => {
    const { item } = part;
    return (
        <div className="flex gap-4 rounded-xl border border-gray-200 p-3" data-preview-part={item.id}>
            <Gallery item={item} compact />
            <div className="min-w-0 flex-1 space-y-2">
                <p className="text-sm font-semibold text-gray-900 break-words">
                    Parte {index + 1} · {part.qtd} un.
                    {item.name && <span className="ml-1.5 text-xs font-normal text-gray-500">{item.name}</span>}
                </p>
                <ItemDetails item={item} compact />
                {!item.dimensions && !item.notes && !item.link_url && <p className="text-xs text-gray-400">Sem medidas, observações nem link ainda.</p>}
            </div>
        </div>
    );
};

export const ProjectItemPreview: React.FC<ProjectItemPreviewProps> = ({ item, parts, url, briefingLine, index, total, onPrev, onNext, onImageError, onClose }) => {
    const showParts = !!parts && parts.length >= 2;

    useEffect(() => {
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'ArrowLeft' && onPrev) onPrev();
            if (e.key === 'ArrowRight' && onNext) onNext();
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [onClose, onPrev, onNext]);

    const hasNav = !!onPrev && !!onNext && (total ?? 0) > 1;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label={item.name} data-item-preview>
            <button className="absolute top-4 right-4 p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-full transition-colors" onClick={onClose} title="Fechar" aria-label="Fechar">
                <X size={24} />
            </button>

            {hasNav && index !== undefined && (
                <div className="absolute top-5 left-1/2 -translate-x-1/2 text-white/50 text-sm">
                    {index + 1} / {total}
                </div>
            )}

            <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
                {showParts ? (
                    /* Ajuste 8: item dividido — todas as partes, cada uma com a própria foto, quantidade e detalhe */
                    <div className="p-6 overflow-y-auto min-h-0 space-y-4" data-preview-parts={parts!.length}>
                        <div>
                            <h3 className="text-lg font-bold text-gray-900 break-words">{item.name}</h3>
                            {briefingLine && <p className="mt-0.5 text-xs text-gray-500" data-preview-briefing>{briefingLine}</p>}
                            <p className="mt-0.5 text-xs text-gray-500">Dividido em {parts!.length} partes.</p>
                        </div>
                        <div className="space-y-3">
                            {parts!.map((p, i) => (
                                <PartBlock key={p.item.id} part={p} index={i} />
                            ))}
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Foto grande + as miniaturas das outras fotos (ajuste 9) */}
                        <Gallery item={item} url={url} onImageError={onImageError} />

                        {/* Dados do item */}
                        <div className="p-6 overflow-y-auto min-h-0 space-y-4">
                            <div>
                                <h3 className="text-lg font-bold text-gray-900 break-words">{item.name}</h3>
                                {briefingLine && <p className="mt-0.5 text-xs text-gray-500" data-preview-briefing>{briefingLine}</p>}
                            </div>
                            <ItemDetails item={item} />
                        </div>
                    </>
                )}
            </div>

            {hasNav && (
                <>
                    <button onClick={(e) => { e.stopPropagation(); onPrev!(); }} className="absolute left-4 top-1/2 -translate-y-1/2 p-2 text-white/70 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-colors" title="Anterior" aria-label="Anterior">
                        <ChevronLeft size={28} />
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); onNext!(); }} className="absolute right-4 top-1/2 -translate-y-1/2 p-2 text-white/70 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-colors" title="Próximo" aria-label="Próximo">
                        <ChevronRight size={28} />
                    </button>
                </>
            )}
        </div>
    );
};

export default ProjectItemPreview;
