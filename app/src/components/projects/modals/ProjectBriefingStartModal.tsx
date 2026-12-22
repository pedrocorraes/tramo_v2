import React, { useState, useEffect } from 'react';
import { X, FileText, Check, Play, Copy, Loader2 } from 'lucide-react';
import type { BriefingTemplate } from '../../../services/templateService.ts';
import type { BriefingCopyCandidate } from '../../../utils/briefingCopy.ts';

// Item 270 (Q-270.12): "Criar briefing" de dentro do projeto — escolhe o modelo e inicia. O projeto (e por ele o
// cliente) já vem da página; o briefing nasce pelo mesmo caminho da página Briefings (/briefings/new →
// BriefingForm → briefingService.createBriefing, com office_id e project_id).
// Item 3 (12/2026): a segunda opção, "Copiar o briefing de outro projeto deste cliente" — a lista vem da página do
// projeto (a janela não lê nada); a cópia é exata (utils/briefingCopy.ts). Projeto sem cliente: só a primeira opção.

/** Item 3: a lista da opção de copiar — `null` = a opção não aparece (projeto sem cliente) */
export interface BriefingCopyOptions {
    loading: boolean;
    error: string | null;
    candidates: BriefingCopyCandidate[];
}

interface ProjectBriefingStartModalProps {
    isOpen: boolean;
    templates: BriefingTemplate[];
    onClose: () => void;
    onStart: (template: BriefingTemplate) => void;
    copyOptions?: BriefingCopyOptions | null;
    onCopy?: (candidate: BriefingCopyCandidate) => void;
    copying?: boolean;
}

type StartMode = 'modelo' | 'copiar';

const formatDay = (iso: string | null) => {
    if (!iso) return '';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

const ProjectBriefingStartModal: React.FC<ProjectBriefingStartModalProps> = ({ isOpen, templates, onClose, onStart, copyOptions, onCopy, copying = false }) => {
    const [selectedId, setSelectedId] = useState('');
    const [mode, setMode] = useState<StartMode>('modelo');
    const [selectedCopyId, setSelectedCopyId] = useState('');

    useEffect(() => {
        if (isOpen) {
            setSelectedId('');
            setSelectedCopyId('');
            setMode('modelo');
        }
    }, [isOpen]);

    if (!isOpen) return null;

    // modelos de sistema primeiro, depois os do escritório (mesma lista da página Briefings, sem os ocultos)
    const ordered = [...templates].sort((a, b) =>
        Number(b.is_system_template) - Number(a.is_system_template) || (a.name || '').localeCompare(b.name || '', 'pt-BR'));
    const selected = ordered.find(t => t.id === selectedId) || null;
    const canCopy = !!copyOptions && !!onCopy;
    const copyMode = canCopy && mode === 'copiar';
    const selectedCopy = copyOptions?.candidates.find(c => c.briefingId === selectedCopyId) || null;

    const modeButton = (value: StartMode, label: string) => (
        <button
            type="button"
            onClick={() => setMode(value)}
            disabled={copying}
            className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${mode === value
                ? 'border-primary-500 bg-primary-50 text-primary-700'
                : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
        >
            {label}
        </button>
    );

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999] p-4">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]">
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50/50">
                    <div className="flex items-center space-x-2">
                        <FileText className="w-5 h-5 text-primary-600" />
                        <h2 className="text-lg font-bold text-gray-800">Criar briefing</h2>
                    </div>
                    <button onClick={onClose} disabled={copying} className="text-gray-400 hover:text-gray-600 transition-colors p-1 rounded-full hover:bg-gray-100">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-6 overflow-y-auto">
                    {canCopy && (
                        <div className="flex gap-2 mb-4" role="group" aria-label="Como criar o briefing">
                            {modeButton('modelo', 'Novo a partir de um modelo')}
                            {modeButton('copiar', 'Copiar de outro projeto deste cliente')}
                        </div>
                    )}

                    {!copyMode ? (
                        <>
                            <p className="text-sm text-gray-500 mb-4">Escolha o modelo. O briefing fica ligado a este projeto e ao cliente dele.</p>
                            {ordered.length === 0 ? (
                                <p className="text-sm text-gray-400 italic">Nenhum modelo de briefing disponível.</p>
                            ) : (
                                <div className="space-y-2">
                                    {ordered.map(t => (
                                        <button
                                            key={t.id}
                                            type="button"
                                            onClick={() => setSelectedId(t.id)}
                                            className={`w-full text-left p-3 rounded-xl border transition-all flex items-start justify-between gap-3 ${selectedId === t.id
                                                ? 'border-primary-500 bg-primary-50'
                                                : 'border-gray-200 hover:border-primary-200 hover:bg-primary-50/40'
                                                }`}
                                        >
                                            <div className="min-w-0">
                                                <p className={`text-sm font-semibold truncate ${selectedId === t.id ? 'text-primary-700' : 'text-gray-800'}`}>{t.name}</p>
                                                {t.description && <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{t.description}</p>}
                                                {t.is_system_template && <p className="text-[10px] text-gray-400 mt-1 uppercase tracking-wide">Modelo padrão</p>}
                                            </div>
                                            {selectedId === t.id && <Check size={16} className="text-primary-600 flex-shrink-0 mt-0.5" />}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </>
                    ) : (
                        <>
                            <p className="text-sm text-gray-500 mb-4">
                                O briefing é copiado inteiro, com o mesmo modelo, e continua aqui. Os itens de Eletros e mobiliário não vêm: depois, use "Importar itens do briefing".
                            </p>
                            {copyOptions!.loading ? (
                                <div className="flex items-center justify-center py-6"><Loader2 size={20} className="animate-spin text-gray-300" /></div>
                            ) : copyOptions!.error ? (
                                <p className="text-sm text-red-600">{copyOptions!.error}</p>
                            ) : copyOptions!.candidates.length === 0 ? (
                                <p className="text-sm text-gray-400 italic">Nenhum outro projeto deste cliente tem briefing.</p>
                            ) : (
                                <div className="space-y-2">
                                    {copyOptions!.candidates.map(c => (
                                        <button
                                            key={c.briefingId}
                                            type="button"
                                            onClick={() => setSelectedCopyId(c.briefingId)}
                                            disabled={copying}
                                            className={`w-full text-left p-3 rounded-xl border transition-all flex items-start justify-between gap-3 ${selectedCopyId === c.briefingId
                                                ? 'border-primary-500 bg-primary-50'
                                                : 'border-gray-200 hover:border-primary-200 hover:bg-primary-50/40'
                                                }`}
                                        >
                                            <div className="min-w-0">
                                                <p className={`text-sm font-semibold truncate ${selectedCopyId === c.briefingId ? 'text-primary-700' : 'text-gray-800'}`}>{c.projectName}</p>
                                                <p className="text-xs text-gray-500 mt-0.5 truncate">{c.templateLabel}</p>
                                                {c.updatedAt && <p className="text-[10px] text-gray-400 mt-1">Alterado em {formatDay(c.updatedAt)}</p>}
                                            </div>
                                            {selectedCopyId === c.briefingId && <Check size={16} className="text-primary-600 flex-shrink-0 mt-0.5" />}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                </div>

                <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex justify-end gap-2">
                    <button onClick={onClose} disabled={copying} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm font-medium disabled:opacity-50">Cancelar</button>
                    {copyMode ? (
                        <button
                            onClick={() => selectedCopy && onCopy?.(selectedCopy)}
                            disabled={!selectedCopy || copying}
                            className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 text-sm font-medium flex items-center gap-2"
                        >
                            {copying ? <Loader2 size={14} className="animate-spin" /> : <Copy size={14} />} {copying ? 'Copiando…' : 'Copiar briefing'}
                        </button>
                    ) : (
                        <button
                            onClick={() => selected && onStart(selected)}
                            disabled={!selected}
                            className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 text-sm font-medium flex items-center gap-2"
                        >
                            <Play size={14} /> Iniciar briefing
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ProjectBriefingStartModal;
