import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, Loader2, ListChecks } from 'lucide-react';
import { projectTemplateService } from '../../../services/projectTemplateService.ts';
import EstimateHoursInput from '../EstimateHoursInput.tsx';
import LoadErrorBanner from '../../ui/LoadErrorBanner.tsx';
import { systemDialogs } from '../../../utils/systemDialogs.ts';

interface ChecklistItem {
    id?: string;
    content: string;
    order_index: number;
}

interface TemplateTask {
    id?: string;
    content: string;
    template_column_id: string;
    order_index: number;
    description?: string;
    estimated_hours?: number;
}

interface TemplateTaskModalProps {
    isOpen: boolean;
    onClose: () => void;
    task?: TemplateTask;
    columnId: string;
    onSave: () => void;
}

const TemplateTaskModal: React.FC<TemplateTaskModalProps> = ({
    isOpen,
    onClose,
    task,
    columnId,
    onSave
}) => {
    const [taskContent, setTaskContent] = useState('');
    const [taskDescription, setTaskDescription] = useState('');
    const [taskEstimatedHours, setTaskEstimatedHours] = useState<number | null>(null);
    const [checklistItems, setChecklistItems] = useState<ChecklistItem[]>([]);
    const [newItemContent, setNewItemContent] = useState('');
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    // Item 284 (acerto 3b): o "Salvar" apaga o checklist do modelo e grava o da janela — sem o checklist lido de verdade,
    // não salva (antes, leitura que falhava = "Nenhum item" e salvar apagava os itens; e o da tarefa aberta antes ficava
    // na tela até a leitura chegar)
    const [checklistLoadFailed, setChecklistLoadFailed] = useState(false);

    useEffect(() => {
        if (isOpen) {
            if (task) {
                setTaskContent(task.content ?? '');
                setTaskDescription(task.description ?? '');
                setTaskEstimatedHours(task.estimated_hours ?? null);
                setChecklistItems([]);
                loadChecklistItems();
            } else {
                setTaskContent('');
                setTaskDescription('');
                setTaskEstimatedHours(null);
                setChecklistItems([]);
                setChecklistLoadFailed(false);
            }
        }
    }, [isOpen, task]);

    const loadChecklistItems = async () => {
        if (!task?.id) return;

        setLoading(true);
        setChecklistLoadFailed(false);
        try {
            const res = await projectTemplateService.getTaskChecklist(task.id);
            if (!res.success) throw new Error(res.error);
            setChecklistItems(res.data || []);
        } catch (error) {
            console.error('Error loading checklist:', error);
            setChecklistLoadFailed(true);
        } finally {
            setLoading(false);
        }
    };

    const handleAddChecklistItem = () => {
        if (!newItemContent.trim()) return;

        setChecklistItems([
            ...checklistItems,
            {
                content: newItemContent.trim(),
                order_index: checklistItems.length
            }
        ]);
        setNewItemContent('');
    };

    const handleRemoveChecklistItem = (index: number) => {
        setChecklistItems(checklistItems.filter((_, i) => i !== index));
    };

    const handleUpdateChecklistItem = (index: number, content: string) => {
        const updated = [...checklistItems];
        updated[index].content = content;
        setChecklistItems(updated);
    };

    const handleSave = async () => {
        if (loading || checklistLoadFailed) return;
        if (!taskContent.trim()) {
            void systemDialogs.alert('Por favor, insira um título para a tarefa');
            return;
        }

        setSaving(true);
        try {
            let taskId = task?.id;

            // 1. Save or update task
            if (task?.id) {
                // Update existing task
                const { error } = await projectTemplateService.updateTemplateTaskRaw(task.id, {
                        content: taskContent.trim(),
                        description: taskDescription.trim() || null,
                        estimated_hours: taskEstimatedHours
                    });

                if (error) throw error;
            } else {
                // Create new task
                // order_index correto: task é sempre undefined neste fluxo (só é
                // preenchido ao editar tarefa existente), então precisa buscar o
                // maior order_index já usado na coluna e somar 1 — mesmo padrão
                // já usado em projectTaskService.createTask() (projeto real).
                const nextOrderIndex = await projectTemplateService.getNextTemplateTaskOrder(columnId);

                const { data, error } = await projectTemplateService.insertTemplateTaskRaw({
                        template_column_id: columnId,
                        content: taskContent.trim(),
                        order_index: nextOrderIndex,
                        description: taskDescription.trim() || null,
                        estimated_hours: taskEstimatedHours
                    });

                if (error) throw error;
                taskId = data.id;
            }

            // 2. Sync checklist items
            if (taskId) {
                // Delete all existing checklist items (Item 284, acerto 3b: se apagar falhar, não insere — duplicaria)
                const { error: deleteError } = await projectTemplateService.deleteTemplateTaskChecklistRaw(taskId);
                if (deleteError) throw deleteError;

                // Insert new checklist items
                if (checklistItems.length > 0) {
                    const itemsToInsert = checklistItems.map((item, index) => ({
                        template_task_id: taskId,
                        content: item.content,
                        order_index: index
                    }));

                    const { error } = await projectTemplateService.insertTemplateTaskChecklistRaw(itemsToInsert);

                    if (error) throw error;
                }
            }

            onSave();
            onClose();
        } catch (error: any) {
            console.error('Error saving task:', error);
            void systemDialogs.alert('Erro ao salvar tarefa: ' + error.message);
        } finally {
            setSaving(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-gray-200">
                    <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                        <ListChecks className="text-primary-600" />
                        {task ? 'Editar Tarefa Padrão' : 'Nova Tarefa Padrão'}
                    </h2>
                    <button
                        onClick={onClose}
                        className="text-gray-400 hover:text-gray-600 transition-colors"
                        disabled={saving}
                    >
                        <X size={24} />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    {/* Task Title */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                            Título da Tarefa <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="text"
                            value={taskContent}
                            onChange={(e) => setTaskContent(e.target.value)}
                            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none text-lg"
                            placeholder="Ex: Levantamento de Medidas"
                            autoFocus
                            disabled={saving}
                        />
                    </div>

                    {/* Task Description */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                            Descrição do serviço (opcional)
                        </label>
                        <textarea
                            value={taskDescription}
                            onChange={(e) => setTaskDescription(e.target.value)}
                            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none text-sm"
                            placeholder="Detalhes do que essa tarefa envolve..."
                            rows={3}
                            disabled={saving}
                        />
                    </div>

                    {/* Task Estimated Hours */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                            Meta/Estimativa
                        </label>
                        {/* Horas e minutos (ex.: 1 h 50 min), igual ao modal da tarefa. Salva em horas decimais; 0 h 0 min = sem estimativa (null). */}
                        <EstimateHoursInput
                            value={taskEstimatedHours ?? 0}
                            onChange={(decimal) => setTaskEstimatedHours(decimal > 0 ? decimal : null)}
                            disabled={saving}
                            idPrefix="template-task-estimate"
                            className="flex items-center gap-2"
                            hoursInputClassName="w-24 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none text-lg text-right"
                            minutesInputClassName="w-24 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none text-lg text-right ml-2"
                            labelClassName="text-sm font-medium text-gray-500"
                        />
                    </div>

                    {/* Checklist Section */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                            Checklist Padrão
                        </label>
                        <p className="text-xs text-gray-500 mb-3">
                            Defina os itens que aparecerão automaticamente quando esta tarefa for criada em um projeto.
                        </p>

                        {/* Add New Item */}
                        <div className="flex gap-2 mb-4">
                            <input
                                type="text"
                                value={newItemContent}
                                onChange={(e) => setNewItemContent(e.target.value)}
                                onKeyPress={(e) => e.key === 'Enter' && handleAddChecklistItem()}
                                className="flex-1 min-w-0 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                                placeholder="Adicionar item do checklist..."
                                disabled={saving || loading || checklistLoadFailed}
                            />
                            <button
                                onClick={handleAddChecklistItem}
                                className="shrink-0 px-3 sm:px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors flex items-center gap-2"
                                disabled={saving || loading || checklistLoadFailed || !newItemContent.trim()}
                                aria-label="Adicionar item"
                            >
                                <Plus size={18} />
                                {/* Item 284.7: no celular só o ícone (o botão passava da borda da janela) */}
                                <span className="hidden sm:inline">Adicionar</span>
                            </button>
                        </div>

                        {/* Checklist Items List */}
                        {loading ? (
                            <div className="flex items-center justify-center py-8">
                                <Loader2 className="w-6 h-6 animate-spin text-primary-600" />
                            </div>
                        ) : checklistLoadFailed ? (
                            <LoadErrorBanner what="o checklist desta tarefa" onRetry={loadChecklistItems} />
                        ) : checklistItems.length > 0 ? (
                            <div className="space-y-2 max-h-64 overflow-y-auto">
                                {checklistItems.map((item, index) => (
                                    <div
                                        key={index}
                                        className="flex items-center gap-2 p-3 bg-gray-50 rounded-lg border border-gray-200 group"
                                    >
                                        <div className="flex-shrink-0 w-6 h-6 rounded border-2 border-gray-300 bg-white" />
                                        <input
                                            type="text"
                                            value={item.content}
                                            onChange={(e) => handleUpdateChecklistItem(index, e.target.value)}
                                            className="flex-1 bg-transparent outline-none text-gray-700"
                                            disabled={saving}
                                        />
                                        <button
                                            onClick={() => handleRemoveChecklistItem(index)}
                                            className="text-gray-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                            disabled={saving}
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="text-center py-8 text-gray-400 border-2 border-dashed border-gray-200 rounded-lg">
                                <ListChecks className="w-12 h-12 mx-auto mb-2 opacity-50" />
                                <p className="text-sm">Nenhum item no checklist</p>
                                <p className="text-xs">Adicione itens que devem ser verificados ao executar esta tarefa</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end gap-3 p-6 border-t border-gray-200 bg-gray-50">
                    <button
                        onClick={onClose}
                        className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium"
                        disabled={saving}
                    >
                        Cancelar
                    </button>
                    <button
                        onClick={handleSave}
                        className="px-6 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                        disabled={saving || loading || checklistLoadFailed || !taskContent.trim()}
                    >
                        {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                        {saving ? 'Salvando...' : 'Salvar Tarefa'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default TemplateTaskModal;
