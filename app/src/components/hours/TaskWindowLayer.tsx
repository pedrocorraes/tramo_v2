import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { projectTaskService, ProjectTask } from '../../services/projectTaskService.ts';
import TaskDetailsModal from '../projects/modals/TaskDetailsModal.tsx';

// Item 287 (ajuste B) — abre a janela da tarefa (aba Tempo) a partir do detalhe das horas, pelo mesmo caminho da lista
// "Horas a conferir" (Item 285): lê a tarefa e abre o TaskDetailsModal, que aplica as próprias regras de quem pode o
// quê. A camada vem de quem chama (dentro do desempenho, que é z-[9999], a janela precisa ficar por cima dele).

interface Props {
  taskId: string | null;
  layerClassName?: string;
  /** a aba em que a janela abre — padrão "Tempo" (horas); null = como sempre (Item 288: a lista da carga, que mostra datas e estimativa) */
  initialTab?: 'time' | null;
  onClose: () => void;
}

const TaskWindowLayer: React.FC<Props> = ({ taskId, layerClassName = 'z-50', initialTab = 'time', onClose }) => {
  const [task, setTask] = useState<ProjectTask | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setTask(null);
    setError(null);
    if (!taskId) return;
    projectTaskService.getTaskById(taskId).then((res) => {
      if (!alive) return;
      if (!res.success || !res.data) setError('Não foi possível abrir a tarefa — tente de novo.');
      else setTask(res.data);
    });
    return () => { alive = false; };
  }, [taskId]);

  if (!taskId) return null;

  if (error) {
    return createPortal(
      <div className={`fixed inset-0 ${layerClassName} flex items-center justify-center bg-black/30 p-4`} onClick={onClose}>
        <div role="alert" className="flex items-center gap-3 rounded-xl bg-white px-4 py-3 text-sm text-gray-700 shadow-xl" onClick={(e) => e.stopPropagation()}>
          {error}
          <button type="button" onClick={onClose} className="rounded-lg border border-gray-200 px-3 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50">Fechar</button>
        </div>
      </div>,
      document.body,
    );
  }

  if (!task) {
    return createPortal(
      <div className={`fixed inset-0 ${layerClassName} flex items-center justify-center bg-black/20`}>
        <div className="rounded-lg bg-white px-4 py-2 text-sm text-gray-500 shadow">Abrindo a tarefa…</div>
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div className={`fixed inset-0 ${layerClassName}`}>
      <TaskDetailsModal
        isOpen
        onClose={onClose}
        task={task}
        hideDelete
        initialTab={initialTab ?? undefined}
        onUpdate={(id, updates) => projectTaskService.updateTask(id, updates)}
        onDelete={async (id) => { const r = await projectTaskService.deleteTask(id); if (r.success) onClose(); return r; }}
        onSave={onClose}
      />
    </div>,
    document.body,
  );
};

export default TaskWindowLayer;
