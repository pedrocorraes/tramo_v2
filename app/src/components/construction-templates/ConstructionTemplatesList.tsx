import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { constructionTemplateService } from '../../services/constructionTemplateService';
import { ConstructionTemplate } from '../../types/constructionTemplateTypes';
import { HardHat, Plus, Edit, Trash2, Loader2, X, Copy, Star } from 'lucide-react';
import { systemDialogs } from '../../utils/systemDialogs.ts';
import { showToast } from '../../utils/toasts.ts';
import LoadErrorBanner from '../ui/LoadErrorBanner.tsx';

const ConstructionTemplatesList: React.FC = () => {
    const navigate = useNavigate();
    const [templates, setTemplates] = useState<ConstructionTemplate[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [newName, setNewName] = useState('');
    const [isCreating, setIsCreating] = useState(false);
    const [loadFailed, setLoadFailed] = useState(false);
    const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
    // Item 305, Bloco 53: a cópia padrão do roteiro do sistema é pedida uma vez por abertura da página (o banco faz só na primeira)
    const ensuredRef = useRef(false);

    const loadTemplates = useCallback(async () => {
        setLoading(true);
        try {
            if (!ensuredRef.current) {
                ensuredRef.current = true;
                // sem a cópia (o banco recusou ou ainda não tem o Bloco 53), a lista abre do mesmo jeito
                await constructionTemplateService.ensureDefaultTemplate();
            }
            const result = await constructionTemplateService.getTemplates();
            if (result.success && result.data) {
                setTemplates(result.data);
                setLoadFailed(false);
            } else {
                // a leitura que falhou não vira "nenhum roteiro": a lista de antes fica e o aviso oferece tentar de novo
                setLoadFailed(true);
            }
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadTemplates();
    }, [loadTemplates]);

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newName.trim()) return;

        setIsCreating(true);
        try {
            const result = await constructionTemplateService.createTemplate({
                name: newName.trim(),
                description: '',
            });

            if (result.success && result.data) {
                setIsModalOpen(false);
                setNewName('');
                navigate(`/construction-templates/${result.data.id}`);
            } else {
                void systemDialogs.alert(result.error || 'Erro ao criar roteiro.');
            }
        } finally {
            setIsCreating(false);
        }
    };

    const handleDelete = async (id: string, name: string) => {
        if (!(await systemDialogs.confirm(`Excluir o roteiro "${name}"? Esta ação não pode ser desfeita.`, { danger: true, confirmLabel: 'Excluir' }))) return;
        const result = await constructionTemplateService.deleteTemplate(id);
        if (result.success) {
            setTemplates(prev => prev.filter(t => t.id !== id));
        } else {
            void systemDialogs.alert(result.error || 'Erro ao excluir roteiro.');
        }
    };

    // Item 305, Bloco 53: duplicar (também a cópia padrão) — a cópia nasce comum, com as etapas e os dois campos
    const handleDuplicate = async (template: ConstructionTemplate) => {
        const newName = await systemDialogs.prompt('Nome do novo roteiro:', {
            title: 'Duplicar roteiro',
            confirmLabel: 'Duplicar',
            defaultValue: `Cópia de ${template.name}`,
        });
        if (!newName?.trim()) return;
        setDuplicatingId(template.id);
        try {
            const result = await constructionTemplateService.duplicateTemplate(template.id, newName.trim());
            if (!result.success) {
                void systemDialogs.alert(result.error || 'Erro ao duplicar o roteiro.');
                return;
            }
            showToast('Roteiro duplicado.');
            await loadTemplates();
        } finally {
            setDuplicatingId(null);
        }
    };

    const handleOpenModal = () => {
        setNewName('');
        setIsModalOpen(true);
    };

    if (loading) return <div className="flex justify-center h-64 items-center"><Loader2 className="animate-spin text-primary-600" /></div>;

    return (
        <div className="space-y-6">
            {/* Item 284.7: no celular o texto em cima e o botão embaixo, na largura toda */}
            <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
                <p className="text-sm text-gray-500">Defina as etapas padrão para suas obras.</p>
                <button
                    onClick={handleOpenModal}
                    className="flex items-center justify-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 shadow-sm transition-colors"
                >
                    <Plus size={20} /> Novo Roteiro
                </button>
            </div>

            {loadFailed && <LoadErrorBanner what="os roteiros" onRetry={loadTemplates} />}

            {templates.length === 0 && !loadFailed ? (
                <div className="flex flex-col items-center justify-center h-64 text-center bg-gray-50 rounded-xl border-2 border-dashed border-gray-200">
                    <HardHat size={40} className="text-gray-300 mb-3" />
                    <p className="font-medium text-gray-500">Nenhum roteiro de obra criado ainda.</p>
                    <p className="text-sm text-gray-400 mt-1">Clique em "Novo Roteiro" para começar.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {templates.map(template => (
                        <div key={template.id} className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 flex flex-col hover:shadow-md transition-all group relative overflow-hidden">
                            {template.is_default && (
                                <div
                                    className="absolute top-0 right-0 flex items-center gap-1 bg-primary-50 text-primary-700 text-[11px] font-semibold px-2 py-1 rounded-bl-lg border-b border-l border-primary-100"
                                    title="O roteiro padrão do escritório: veio do roteiro do sistema. Pode ser editado, não excluído."
                                >
                                    <Star size={11} /> Padrão
                                </div>
                            )}
                            <div className="flex-1">
                                <div className="flex items-start gap-3 mb-2">
                                    <div className="p-2 bg-primary-50 rounded-lg shrink-0">
                                        <HardHat size={18} className="text-primary-600" />
                                    </div>
                                    <h3 className="font-bold text-gray-900 truncate pt-1" title={template.name}>
                                        {template.name}
                                    </h3>
                                </div>
                                <p className="text-sm text-gray-400 mt-3">
                                    {/* Item 300 (R4-23): o número de etapas lido na lista (antes o texto era sempre o de "sem etapas") */}
                                    {(template.stage_count ?? template.stages?.length ?? 0) > 0
                                        ? `${template.stage_count ?? template.stages?.length} etapa${(template.stage_count ?? template.stages?.length) !== 1 ? 's' : ''}`
                                        : 'Sem etapas — clique em Editar para adicionar'}
                                </p>
                            </div>

                            <div className="flex gap-2 pt-4 border-t border-gray-50 mt-4">
                                <button
                                    onClick={() => navigate(`/construction-templates/${template.id}`)}
                                    className="flex-1 flex justify-center items-center gap-2 px-3 py-2 text-sm font-medium text-primary-600 bg-primary-50 hover:bg-primary-100 rounded-lg transition-colors"
                                >
                                    <Edit size={14} /> Editar
                                </button>
                                <button
                                    onClick={() => handleDuplicate(template)}
                                    disabled={!!duplicatingId}
                                    className="p-2 text-primary-400 hover:bg-primary-50 rounded-lg transition-colors border border-transparent hover:border-primary-100 disabled:opacity-50"
                                    title="Duplicar"
                                >
                                    {duplicatingId === template.id ? <Loader2 className="animate-spin" size={18} /> : <Copy size={18} />}
                                </button>
                                {/* Item 305, Bloco 53: a cópia padrão do escritório não se exclui (o banco também recusa) */}
                                {!template.is_default && (
                                    <button
                                        onClick={() => handleDelete(template.id, template.name)}
                                        className="p-2 text-red-400 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-100"
                                        title="Excluir"
                                    >
                                        <Trash2 size={18} />
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Modal de Criação */}
            {isModalOpen && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50">
                            <h2 className="text-lg font-bold text-gray-900">Novo Roteiro de Obra</h2>
                            <button
                                onClick={() => setIsModalOpen(false)}
                                className="text-gray-400 hover:text-gray-600 transition-colors rounded-full p-1 hover:bg-gray-200"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleCreate} className="p-6 space-y-5">
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-1">
                                    Nome do Roteiro <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    value={newName}
                                    onChange={(e) => setNewName(e.target.value)}
                                    className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all"
                                    placeholder="Ex: Obra Residencial Padrão, Reforma Comercial..."
                                    autoFocus
                                    required
                                />
                            </div>

                            <div className="flex justify-end gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={isCreating || !newName.trim()}
                                    className="px-6 py-2 text-sm font-bold text-white bg-primary-600 hover:bg-primary-700 rounded-lg shadow-sm transition-all hover:shadow-md disabled:opacity-50 flex items-center gap-2"
                                >
                                    {isCreating ? <Loader2 size={16} className="animate-spin" /> : null}
                                    {isCreating ? 'Criando...' : 'Criar e Editar →'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ConstructionTemplatesList;
