import React, { useState } from 'react';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { ArrowDown, ArrowUp, GripVertical, Loader2, X } from 'lucide-react';

// Item 283.4c — "Ordem dos setores": a ordem das abas do Escritório. No computador arrasta pela alça (como o roteiro de
// obra) ou usa as setas; no celular, só as setas. "Concluir" grava (order_index que já existe); "Cancelar" não grava.
// Componente "burro": recebe os setores e devolve a nova ordem.

export interface SectorOrderItem {
  id: string;
  name: string;
  color: string | null;
}

interface SectorOrderModalProps {
  sectors: SectorOrderItem[];
  onClose: () => void;
  /** grava a nova ordem; devolve false se o banco recusou (a janela continua aberta) */
  onSave: (orderedIds: string[]) => Promise<boolean>;
}

const SectorOrderModal: React.FC<SectorOrderModalProps> = ({ sectors, onClose, onSave }) => {
  const [order, setOrder] = useState<SectorOrderItem[]>(sectors);
  const [saving, setSaving] = useState(false);
  const changed = order.some((s, i) => s.id !== sectors[i]?.id);

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    [next[index], next[target]] = [next[target], next[index]];
    setOrder(next);
  };

  const onDragEnd = (result: DropResult) => {
    if (!result.destination || result.destination.index === result.source.index) return;
    const next = [...order];
    const [moved] = next.splice(result.source.index, 1);
    next.splice(result.destination.index, 0, moved);
    setOrder(next);
  };

  const handleSave = async () => {
    if (!changed) { onClose(); return; }
    setSaving(true);
    const ok = await onSave(order.map((s) => s.id));
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 flex-shrink-0">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Ordem dos setores</h2>
            <p className="text-xs text-gray-500">
              <span className="hidden md:inline">Arraste pela alça ou use as setas. </span>
              <span className="md:hidden">Use as setas para mudar a posição. </span>
              A ordem vale para todo o escritório.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="p-2 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-600">
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3">
          <DragDropContext onDragEnd={onDragEnd}>
            <Droppable droppableId="sector-order">
              {(provided) => (
                <ul ref={provided.innerRef} {...provided.droppableProps} className="space-y-2">
                  {order.map((sector, index) => (
                    <Draggable key={sector.id} draggableId={sector.id} index={index}>
                      {(drag, snapshot) => (
                        <li
                          ref={drag.innerRef}
                          {...drag.draggableProps}
                          className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 bg-white ${snapshot.isDragging ? 'border-primary-300 shadow-lg' : 'border-gray-200'}`}
                        >
                          <span {...drag.dragHandleProps} className="hidden md:flex text-gray-300 hover:text-gray-500 cursor-grab" title="Arrastar">
                            <GripVertical size={16} />
                          </span>
                          <span className="w-3 h-3 rounded-full flex-shrink-0 border border-black/10" style={{ backgroundColor: sector.color || '#9ca3af' }} />
                          <span className="flex-1 min-w-0 truncate text-sm font-semibold text-gray-800">{sector.name}</span>
                          <button
                            type="button"
                            onClick={() => move(index, -1)}
                            disabled={index === 0}
                            aria-label={`Subir ${sector.name}`}
                            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed"
                          >
                            <ArrowUp size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => move(index, 1)}
                            disabled={index === order.length - 1}
                            aria-label={`Descer ${sector.name}`}
                            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed"
                          >
                            <ArrowDown size={16} />
                          </button>
                        </li>
                      )}
                    </Draggable>
                  ))}
                  {provided.placeholder}
                </ul>
              )}
            </Droppable>
          </DragDropContext>
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-100 flex-shrink-0">
          <button type="button" onClick={onClose} className="px-4 py-2 text-gray-600 font-medium hover:bg-gray-100 rounded-lg transition-colors">
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2 bg-primary-600 text-white font-semibold rounded-lg hover:bg-primary-700 disabled:opacity-60"
          >
            {saving && <Loader2 size={16} className="animate-spin" />} Concluir
          </button>
        </div>
      </div>
    </div>
  );
};

export default SectorOrderModal;
