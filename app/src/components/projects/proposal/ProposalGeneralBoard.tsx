import React, { useCallback, useEffect, useState } from 'react';
import { ListTodo, Loader2, Plus } from 'lucide-react';
import { useTheme } from '../../../contexts/ThemeContext.tsx';
import { useProjectAccess } from '../../../hooks/useProjectAccess.ts';
import { proposalTasksService, type GeneralColumn } from '../../../services/proposalTasksService.ts';
import { projectTaskService } from '../../../services/projectTaskService.ts';
import ProjectTaskList from '../ProjectTaskList.tsx';
import TaskDetailsModal from '../modals/TaskDetailsModal.tsx';
import LoadErrorBanner from '../../ui/LoadErrorBanner.tsx';

// B3 — o Quadro Geral na proposta (decisões do Pedro de 11/11/2026): um cartão logo abaixo da Etapa da Negociação com a
// lista das tarefas da fase Geral do projeto (as mesmas peças da Lista do projeto: título, responsável, status,
// prioridade, prazo, o menu de cada linha) e "+ Nova tarefa" (cria na Geral). Cada tarefa abre a janela da tarefa de
// sempre. Só a gestão vê a proposta (a página já é dela); o Coordenador e o Colaborador chegam à tarefa só pela tarefa
// atribuída (Minhas Tarefas, Calendário, Dashboard), com o nome do projeto e sem o botão "Projeto" (B2).
// A Geral nasce com todo projeto (gatilho do banco, Item 273); numa proposta antiga sem Geral, ela é criada aqui pelo
// mesmo caminho do projectService (proposalTasksService.ensureGeneralColumn).

interface ProposalGeneralBoardProps {
    projectId: string;
    /** a proposta está marcada como Recusada (as tarefas abertas da Geral foram arquivadas com a recusa) */
    projectLost?: boolean;
}

const ProposalGeneralBoard: React.FC<ProposalGeneralBoardProps> = ({ projectId, projectLost = false }) => {
    const { primaryColor } = useTheme();
    const projectAccess = useProjectAccess(projectId);
    const [geral, setGeral] = useState<GeneralColumn | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [refreshKey, setRefreshKey] = useState(0);
    const [isNewTaskOpen, setIsNewTaskOpen] = useState(false);

    // a Geral do projeto (criada se a proposta antiga não tiver); leitura que falha = aviso com "Tentar de novo", nunca
    // "não há Geral"
    const loadGeral = useCallback(async () => {
        setLoading(true);
        setLoadError(null);
        const res = await proposalTasksService.ensureGeneralColumn(projectId);
        if (res.success) {
            setGeral(res.data);
        } else {
            setGeral(null);
            setLoadError(res.error);
        }
        setLoading(false);
    }, [projectId]);

    useEffect(() => { void loadGeral(); }, [loadGeral]);

    const openNewTask = () => { if (geral) setIsNewTaskOpen(true); };
    const closeNewTask = () => setIsNewTaskOpen(false);
    const handleTaskSaved = () => { closeNewTask(); setRefreshKey((k) => k + 1); };

    return (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-visible" data-testid="proposal-general-board">
            <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2 min-w-0">
                    <ListTodo size={16} style={{ color: primaryColor }} />
                    <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wider">Quadro Geral</h3>
                </div>
                {projectAccess.canWorkOnProject && geral && (
                    <button
                        type="button"
                        onClick={openNewTask}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold rounded-lg shadow-sm transition-colors whitespace-nowrap"
                    >
                        <Plus size={14} /> Nova tarefa
                    </button>
                )}
            </div>

            <p className="px-6 pt-3 pb-1 text-xs text-gray-500">
                As tarefas desta proposta (visitas, levantamento, a própria proposta) ficam na fase Geral e seguem com o projeto quando o contrato fechar.
                {projectLost && ' Proposta recusada: as tarefas que estavam abertas foram arquivadas e voltam se a proposta for restaurada.'}
            </p>

            {loading ? (
                <div className="flex items-center justify-center py-8 text-gray-400">
                    <Loader2 className="animate-spin" size={22} />
                </div>
            ) : loadError ? (
                <div className="px-6 pb-5 pt-2">
                    <LoadErrorBanner what="o Quadro Geral" onRetry={loadGeral} />
                </div>
            ) : geral ? (
                <div className="pb-2">
                    <ProjectTaskList
                        projectId={projectId}
                        onlyGeneral
                        onAddTask={openNewTask}
                        refreshKey={refreshKey}
                        projectStatus="Proposta"
                    />
                </div>
            ) : null}

            {isNewTaskOpen && geral && (
                <TaskDetailsModal
                    isOpen={isNewTaskOpen}
                    task={null}
                    fixedProjectId={projectId}
                    fixedColumnId={geral.id}
                    onClose={closeNewTask}
                    onSave={handleTaskSaved}
                    onUpdate={(taskId, updates) => projectTaskService.updateTask(taskId, updates)}
                    onDelete={async (taskId) => {
                        const r = await projectTaskService.deleteTask(taskId);
                        if (r.success) handleTaskSaved();
                        return r;
                    }}
                />
            )}
        </div>
    );
};

export default ProposalGeneralBoard;
