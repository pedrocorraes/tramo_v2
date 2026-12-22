import React, { useEffect, useState } from 'react';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { CheckSquare, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import type { PersonalChecklistItem } from '../../types/personalKanban.ts';

// "Meu Kanban" (ajustes do Pedro, 12/11/2026): o checklist dentro do cartão pessoal — marcar, adicionar, renomear,
// reordenar (arrastando pela alça; no teclado, Espaço e as setas) e excluir. Grava na hora, como o checklist da tarefa.
// No cartão da coluna, o contador "2/5".

interface ItemRowProps {
    item: PersonalChecklistItem;
    editing: boolean;
    onStartEdit: () => void;
    onRename: (text: string) => void;
    onCancelEdit: () => void;
    onToggle: () => void;
    onDelete: () => void;
    dragHandleProps?: React.HTMLAttributes<HTMLDivElement> | null;
}

const ItemRow: React.FC<ItemRowProps> = ({ item, editing, onStartEdit, onRename, onCancelEdit, onToggle, onDelete, dragHandleProps }) => {
    const [texto, setTexto] = useState(item.text);
    useEffect(() => { if (editing) setTexto(item.text); }, [editing, item.text]);
    const confirmar = () => (texto.trim() && texto.trim() !== item.text ? onRename(texto) : onCancelEdit());
    return (
        <>
            <div {...(dragHandleProps || {})} className="shrink-0 cursor-grab text-gray-300 hover:text-gray-500 active:cursor-grabbing" aria-label={`Mover o item ${item.text}`}>
                <GripVertical size={14} />
            </div>
            <input type="checkbox" checked={item.done} onChange={onToggle} aria-label={item.text}
                className="h-4 w-4 shrink-0 cursor-pointer rounded border-gray-300 text-primary-600 focus:ring-primary-500" />
            {editing ? (
                <input
                    autoFocus
                    value={texto}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => setTexto(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') { e.preventDefault(); confirmar(); }
                        if (e.key === 'Escape') { e.stopPropagation(); onCancelEdit(); }
                    }}
                    onBlur={confirmar}
                    maxLength={300}
                    aria-label="Texto do item"
                    className="min-w-0 flex-1 rounded border border-primary-300 px-2 py-0.5 text-sm text-gray-900 outline-none"
                />
            ) : (
                <span onDoubleClick={onStartEdit} className={`min-w-0 flex-1 break-words text-sm ${item.done ? 'text-gray-400 line-through' : 'text-gray-700'}`}>{item.text}</span>
            )}
            {!editing && (
                <button type="button" onClick={onStartEdit} title="Renomear" aria-label={`Renomear o item ${item.text}`} className="shrink-0 rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-primary-600">
                    <Pencil size={13} />
                </button>
            )}
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onDelete} title="Excluir" aria-label={`Excluir o item ${item.text}`} className="shrink-0 rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-500">
                <Trash2 size={13} />
            </button>
        </>
    );
};

interface Props {
    items: PersonalChecklistItem[];
    onAdd: (text: string) => void;
    onRename: (itemId: string, text: string) => void;
    onToggle: (itemId: string) => void;
    onMove: (from: number, to: number) => void;
    onDelete: (itemId: string) => void;
}

const PersonalCardChecklist: React.FC<Props> = ({ items, onAdd, onRename, onToggle, onMove, onDelete }) => {
    const [novo, setNovo] = useState('');
    const [editando, setEditando] = useState<string | null>(null);
    const feitos = items.filter((i) => i.done).length;
    const adicionar = () => { if (novo.trim()) { onAdd(novo); setNovo(''); } };
    const onDragEnd = (r: DropResult) => {
        if (r.destination && r.destination.index !== r.source.index) onMove(r.source.index, r.destination.index);
    };

    return (
        <div>
            <div className="mb-1 flex items-center gap-2">
                <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-gray-400"><CheckSquare size={12} /> Checklist</label>
                {items.length > 0 && (
                    <>
                        <span className="text-xs font-semibold text-gray-500">{feitos}/{items.length}</span>
                        <span className="h-1 flex-1 overflow-hidden rounded-full bg-gray-100">
                            <span className="block h-full rounded-full bg-green-500 transition-all" style={{ width: `${(feitos / items.length) * 100}%` }} />
                        </span>
                    </>
                )}
            </div>
            {items.length > 0 && (
                <DragDropContext onDragEnd={onDragEnd}>
                    <Droppable droppableId="checklist-cartao-pessoal">
                        {(provided) => (
                            <div ref={provided.innerRef} {...provided.droppableProps} className="mb-1.5 space-y-1">
                                {items.map((it, idx) => (
                                    <Draggable key={it.id} draggableId={it.id} index={idx} isDragDisabled={editando === it.id}>
                                        {(drag, snap) => (
                                            <div ref={drag.innerRef} {...drag.draggableProps}
                                                className={`flex min-h-[2rem] items-center gap-2 rounded-lg border bg-white px-2 py-0.5 ${snap.isDragging ? 'border-primary-200 shadow-lg' : 'border-gray-100'}`}>
                                                <ItemRow
                                                    item={it}
                                                    editing={editando === it.id}
                                                    onStartEdit={() => setEditando(it.id)}
                                                    onRename={(t) => { onRename(it.id, t); setEditando(null); }}
                                                    onCancelEdit={() => setEditando(null)}
                                                    onToggle={() => onToggle(it.id)}
                                                    onDelete={() => onDelete(it.id)}
                                                    dragHandleProps={drag.dragHandleProps}
                                                />
                                            </div>
                                        )}
                                    </Draggable>
                                ))}
                                {provided.placeholder}
                            </div>
                        )}
                    </Droppable>
                </DragDropContext>
            )}
            <div className="flex items-center gap-1.5">
                <input
                    value={novo}
                    onChange={(e) => setNovo(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); adicionar(); } }}
                    placeholder="Novo item…"
                    maxLength={300}
                    aria-label="Novo item do checklist"
                    className="h-8 min-w-0 flex-1 rounded-lg border border-gray-200 px-2.5 text-sm text-gray-900 outline-none focus:border-primary-500"
                />
                <button type="button" onClick={adicionar} aria-label="Adicionar item" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-600 hover:bg-primary-100 hover:text-primary-600">
                    <Plus size={16} />
                </button>
            </div>
        </div>
    );
};

export default PersonalCardChecklist;
